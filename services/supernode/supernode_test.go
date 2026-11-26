package main

import (
	"bufio"
	"bytes"
	"context"
	"crypto/ed25519"
	"crypto/rand"
	"encoding/binary"
	"encoding/json"
	"io"
	"net"
	"testing"
	"time"

	libp2p "github.com/libp2p/go-libp2p"
	"github.com/libp2p/go-libp2p/core/peer"
	"github.com/libp2p/go-libp2p/p2p/muxer/yamux"
	"github.com/libp2p/go-libp2p/p2p/security/noise"
	"github.com/libp2p/go-libp2p/p2p/transport/tcp"
)

func TestDelegationCertVerifyTamperExpireAndRevoke(t *testing.T) {
	rootPub, rootPriv, err := ed25519.GenerateKey(rand.Reader)
	if err != nil {
		t.Fatal(err)
	}
	now := time.Now()
	cert, err := SignDelegationCert(SupernodeDelegationBody{
		CertID:          "sn-cert-001",
		RootPeerID:      "12D3KooWRoot",
		SupernodePeerID: "12D3KooWSuper1",
		SupernodePubKey: EncodeEd25519Pub(rootPub),
		IssuedAt:        now.Add(-time.Minute).UnixMilli(),
		ExpiresAt:       now.Add(time.Hour).UnixMilli(),
		PolicyEpoch:     3,
		Tier:            "community-verified",
		Capabilities: SupernodeCapabilities{
			Libp2pCircuitRelay: true,
			TurnRelay:          true,
			WireguardBridge:    true,
			ArbitrarySocketRelay: SocketRelayCapability{
				Enabled: true,
				Scope:   "owner-acl-and-signed-grant-only",
			},
		},
	}, rootPriv)
	if err != nil {
		t.Fatal(err)
	}

	if err := cert.Verify(rootPub, nil, now); err != nil {
		t.Fatalf("expected valid delegation cert, got: %v", err)
	}

	// Tampered capability escalation must fail closed
	tampered := *cert
	tampered.Capabilities.ArbitrarySocketRelay.AllowPublicEgress = true
	if err := tampered.Verify(rootPub, nil, now); err == nil {
		t.Fatal("expected tampered delegation cert to fail verification")
	}

	// Expired cert must fail closed
	if err := cert.Verify(rootPub, nil, now.Add(2*time.Hour)); err == nil {
		t.Fatal("expected expired delegation cert to fail verification")
	}

	// Root-signed revocation must immediately invalidate cert
	revList, err := SignRevocationList(RevocationListBody{
		PolicyEpoch:    3,
		IssuedAt:       now.UnixMilli(),
		RevokedCertIDs: []string{"sn-cert-001"},
	}, rootPriv)
	if err != nil {
		t.Fatal(err)
	}
	if err := cert.Verify(rootPub, revList, now); err == nil {
		t.Fatal("expected revoked delegation cert to fail verification")
	}
}

func TestSocketRelayTCPUDPQuotaAndSSRFDefense(t *testing.T) {
	rootPub, rootPriv, _ := ed25519.GenerateKey(rand.Reader)
	ownerPub, ownerPriv, _ := ed25519.GenerateKey(rand.Reader)

	// Start local TCP echo service
	tcpLn, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	defer tcpLn.Close()
	tcpAddr := tcpLn.Addr().(*net.TCPAddr)
	go func() {
		for {
			c, err := tcpLn.Accept()
			if err != nil {
				return
			}
			go func(conn net.Conn) {
				defer conn.Close()
				_, _ = io.Copy(conn, conn)
			}(c)
		}
	}()

	// Start local UDP echo service
	udpSrv, err := net.ListenPacket("udp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	defer udpSrv.Close()
	udpAddr := udpSrv.LocalAddr().(*net.UDPAddr)
	go func() {
		buf := make([]byte, 4096)
		for {
			n, addr, err := udpSrv.ReadFrom(buf)
			if err != nil {
				return
			}
			_, _ = udpSrv.WriteTo(buf[:n], addr)
		}
	}()

	policy := &SocketPolicy{
		Rules: []SocketACLRule{
			{Proto: "tcp", HostOrCIDR: "127.0.0.1", PortMin: tcpAddr.Port, PortMax: tcpAddr.Port, AllowPrivate: true},
			{Proto: "udp", HostOrCIDR: "127.0.0.1", PortMin: udpAddr.Port, PortMax: udpAddr.Port, AllowPrivate: true},
			// Wildcard without AllowPrivate must still reject loopback/RFC1918 & cloud metadata!
			{Proto: "tcp", HostOrCIDR: "*", PortMin: 80, PortMax: 80, AllowPrivate: false},
		},
		MaxConcurrent: 16,
		DefaultCap:    1024 * 1024,
	}

	// Verify SSRF / cloud metadata / abuse ports fail closed directly at policy layer
	if err := policy.Allow("tcp", "169.254.169.254:80", "peerA"); err == nil {
		t.Fatal("expected cloud metadata IP 169.254.169.254 to be permanently denied")
	}
	if err := policy.Allow("tcp", "127.0.0.1:80", "peerA"); err == nil {
		t.Fatal("expected loopback port 80 without AllowPrivate to be denied")
	}
	if err := policy.Allow("tcp", "203.0.113.5:25", "peerA"); err == nil {
		t.Fatal("expected SMTP port 25 to be permanently denied")
	}

	daemon, err := StartSupernodeDaemon(SupernodeConfig{
		ListenTCP:   "/ip4/127.0.0.1/tcp/0",
		RootPubKey:  rootPub,
		OwnerPubKey: ownerPub,
		SocketPolicy: policy,
		WGBridgeUDP: "127.0.0.1:0",
	})
	if err != nil {
		t.Fatal(err)
	}
	defer daemon.Close()

	client, err := libp2p.New(
		libp2p.NoListenAddrs,
		libp2p.Security(noise.ID, noise.New),
		libp2p.Muxer("/yamux/1.0.0", yamux.DefaultTransport),
		libp2p.Transport(tcp.NewTCPTransport),
	)
	if err != nil {
		t.Fatal(err)
	}
	defer client.Close()

	ctx := context.Background()
	if err := client.Connect(ctx, peer.AddrInfo{ID: daemon.Host.ID(), Addrs: daemon.Host.Addrs()}); err != nil {
		t.Fatal(err)
	}

	// 1. Authorized TCP relay over libp2p Noise stream
	now := time.Now()
	tcpGrant, err := SignSocketGrant(SocketGrantBody{
		GrantID:         "grant-tcp-1",
		IssuerRole:      "owner",
		SupernodePeerID: daemon.Host.ID().String(),
		ClientPeerID:    client.ID().String(),
		Proto:           "tcp",
		Target:          tcpAddr.String(),
		MaxBytes:        4096,
		IssuedAt:        now.Add(-time.Second).UnixMilli(),
		ExpiresAt:       now.Add(5 * time.Minute).UnixMilli(),
	}, ownerPriv)
	if err != nil {
		t.Fatal(err)
	}

	s, err := client.NewStream(ctx, daemon.Host.ID(), SocketRelayProtocol)
	if err != nil {
		t.Fatal(err)
	}
	if err := writeJSONLine(s, SocketRelayRequest{Grant: *tcpGrant}); err != nil {
		t.Fatal(err)
	}
	br := bufio.NewReader(s)
	respLine, err := readBoundedLine(br, maxHandshakeBytes)
	if err != nil {
		t.Fatal(err)
	}
	var resp SocketRelayResponse
	if err := json.Unmarshal(respLine, &resp); err != nil || !resp.OK {
		t.Fatalf("expected OK TCP relay handshake, got %s (%v)", string(respLine), err)
	}
	msg := []byte("hello-exopute-supernode-tcp-relay!")
	if _, err := s.Write(msg); err != nil {
		t.Fatal(err)
	}
	got := make([]byte, len(msg))
	if _, err := io.ReadFull(br, got); err != nil {
		t.Fatal(err)
	}
	if !bytes.Equal(got, msg) {
		t.Fatalf("TCP relay mismatch: got %q, want %q", got, msg)
	}
	_ = s.Close()

	// 2. Authorized framed UDP relay over libp2p Noise stream
	udpGrant, err := SignSocketGrant(SocketGrantBody{
		GrantID:         "grant-udp-1",
		IssuerRole:      "root",
		SupernodePeerID: daemon.Host.ID().String(),
		ClientPeerID:    client.ID().String(),
		Proto:           "udp",
		Target:          udpAddr.String(),
		MaxBytes:        4096,
		IssuedAt:        now.Add(-time.Second).UnixMilli(),
		ExpiresAt:       now.Add(5 * time.Minute).UnixMilli(),
	}, rootPriv)
	if err != nil {
		t.Fatal(err)
	}
	us, err := client.NewStream(ctx, daemon.Host.ID(), SocketRelayProtocol)
	if err != nil {
		t.Fatal(err)
	}
	_ = writeJSONLine(us, SocketRelayRequest{Grant: *udpGrant})
	ubr := bufio.NewReader(us)
	urespLine, _ := readBoundedLine(ubr, maxHandshakeBytes)
	var uresp SocketRelayResponse
	if err := json.Unmarshal(urespLine, &uresp); err != nil || !uresp.OK {
		t.Fatalf("expected OK UDP relay handshake, got %s", string(urespLine))
	}
	udpPayload := []byte("exopute-udp-datagram-01")
	var hdr [2]byte
	binary.BigEndian.PutUint16(hdr[:], uint16(len(udpPayload)))
	_, _ = us.Write(hdr[:])
	_, _ = us.Write(udpPayload)
	var rHdr [2]byte
	if _, err := io.ReadFull(ubr, rHdr[:]); err != nil {
		t.Fatal(err)
	}
	rBuf := make([]byte, binary.BigEndian.Uint16(rHdr[:]))
	if _, err := io.ReadFull(ubr, rBuf); err != nil {
		t.Fatal(err)
	}
	if !bytes.Equal(rBuf, udpPayload) {
		t.Fatalf("UDP relay mismatch: got %q, want %q", rBuf, udpPayload)
	}
	_ = us.Close()

	// 3. Spoofed ClientPeerID grant MUST be rejected!
	spoofGrant, _ := SignSocketGrant(SocketGrantBody{
		GrantID:         "grant-spoof",
		IssuerRole:      "owner",
		SupernodePeerID: daemon.Host.ID().String(),
		ClientPeerID:    "12D3KooWSomeOtherPeer",
		Proto:           "tcp",
		Target:          tcpAddr.String(),
		MaxBytes:        4096,
		IssuedAt:        now.Add(-time.Second).UnixMilli(),
		ExpiresAt:       now.Add(5 * time.Minute).UnixMilli(),
	}, ownerPriv)
	ss, err := client.NewStream(ctx, daemon.Host.ID(), SocketRelayProtocol)
	if err != nil {
		t.Fatal(err)
	}
	_ = writeJSONLine(ss, SocketRelayRequest{Grant: *spoofGrant})
	srespLine, _ := readBoundedLine(bufio.NewReader(ss), maxHandshakeBytes)
	var sresp SocketRelayResponse
	_ = json.Unmarshal(srespLine, &sresp)
	if sresp.OK {
		t.Fatal("expected spoofed ClientPeerID socket grant to be rejected")
	}
	_ = ss.Close()
}

func TestEmbeddedTurnEphemeralAuthAndWGBridge(t *testing.T) {
	secret := "exopute-embedded-turn-secret-99999"
	now := time.Now()
	user, _ := MintEphemeralTurnCredential(secret, "alice", 5*time.Minute, now)
	if key, ok := VerifyEphemeralTurnKey(user, "exopute.supernode", secret, now); !ok || len(key) == 0 {
		t.Fatal("expected valid ephemeral TURN credential to authenticate")
	}
	if _, ok := VerifyEphemeralTurnKey(user, "exopute.supernode", secret, now.Add(10*time.Minute)); ok {
		t.Fatal("expected expired ephemeral TURN credential to be rejected")
	}

	turnSrv, err := StartEmbeddedTurn(EmbeddedTurnConfig{
		ListenAddr: "127.0.0.1:0",
		PublicIP:   "127.0.0.1",
		AuthSecret: secret,
	})
	if err != nil {
		t.Fatal(err)
	}
	defer turnSrv.Close()
	if turnSrv.Addr() == "" {
		t.Fatal("expected non-empty embedded TURN listen address")
	}

	// Test blind WireGuard bridge: Browser libp2p stream <-> Native UDP endpoint
	daemon, err := StartSupernodeDaemon(SupernodeConfig{
		ListenTCP:   "/ip4/127.0.0.1/tcp/0",
		WGBridgeUDP: "127.0.0.1:0",
	})
	if err != nil {
		t.Fatal(err)
	}
	defer daemon.Close()

	// Simulated native WireGuard peer socket
	nativeConn, err := net.ListenUDP("udp", &net.UDPAddr{IP: net.ParseIP("127.0.0.1"), Port: 0})
	if err != nil {
		t.Fatal(err)
	}
	defer nativeConn.Close()

	var browserWGPub, nativeWGPub [wgKeyLen]byte
	_, _ = rand.Read(browserWGPub[:])
	_, _ = rand.Read(nativeWGPub[:])
	daemon.WGBridge.RegisterNativePeer(nativeWGPub, nativeConn.LocalAddr().(*net.UDPAddr))

	client, err := libp2p.New(
		libp2p.NoListenAddrs,
		libp2p.Security(noise.ID, noise.New),
		libp2p.Muxer("/yamux/1.0.0", yamux.DefaultTransport),
		libp2p.Transport(tcp.NewTCPTransport),
	)
	if err != nil {
		t.Fatal(err)
	}
	defer client.Close()

	ctx := context.Background()
	if err := client.Connect(ctx, peer.AddrInfo{ID: daemon.Host.ID(), Addrs: daemon.Host.Addrs()}); err != nil {
		t.Fatal(err)
	}
	stream, err := client.NewStream(ctx, daemon.Host.ID(), WGBridgeProtocol)
	if err != nil {
		t.Fatal(err)
	}
	defer stream.Close()

	// Register browser WG pubkey & send encrypted frame to native peer
	_, _ = stream.Write(browserWGPub[:])
	fakeCiphertext := []byte("\x04\x00\x00\x00opaque-wg-chacha20-poly1305-frame")
	var hdr [2]byte
	binary.BigEndian.PutUint16(hdr[:], uint16(len(fakeCiphertext)))
	_, _ = stream.Write(nativeWGPub[:])
	_, _ = stream.Write(hdr[:])
	_, _ = stream.Write(fakeCiphertext)

	// Native peer receives [dstPub][srcPub][ciphertext] and echoes a reply back to browser
	buf := make([]byte, 2048)
	_ = nativeConn.SetReadDeadline(time.Now().Add(3 * time.Second))
	n, bridgeAddr, err := nativeConn.ReadFromUDP(buf)
	if err != nil {
		t.Fatalf("native WG peer did not receive bridged frame: %v", err)
	}
	if !bytes.Equal(buf[wgKeyLen*2:n], fakeCiphertext) {
		t.Fatalf("bridged WG frame mismatch")
	}

	replyCipher := []byte("\x04\x00\x00\x00native-reply-wg-frame")
	replyOut := make([]byte, wgKeyLen*2+len(replyCipher))
	copy(replyOut[:wgKeyLen], browserWGPub[:])
	copy(replyOut[wgKeyLen:wgKeyLen*2], nativeWGPub[:])
	copy(replyOut[wgKeyLen*2:], replyCipher)
	_, _ = nativeConn.WriteToUDP(replyOut, bridgeAddr)

	var recvSrc [wgKeyLen]byte
	var recvHdr [2]byte
	if _, err := io.ReadFull(stream, recvSrc[:]); err != nil {
		t.Fatal(err)
	}
	if _, err := io.ReadFull(stream, recvHdr[:]); err != nil {
		t.Fatal(err)
	}
	recvBody := make([]byte, binary.BigEndian.Uint16(recvHdr[:]))
	if _, err := io.ReadFull(stream, recvBody); err != nil {
		t.Fatal(err)
	}
	if !bytes.Equal(recvSrc[:], nativeWGPub[:]) || !bytes.Equal(recvBody, replyCipher) {
		t.Fatalf("browser did not receive expected native WG reply frame")
	}
}
