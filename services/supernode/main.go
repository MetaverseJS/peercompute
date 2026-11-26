package main

import (
	"crypto/ed25519"
	"crypto/rand"
	"encoding/base64"
	"encoding/json"
	"flag"
	"fmt"
	"log"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	libp2p "github.com/libp2p/go-libp2p"
	"github.com/libp2p/go-libp2p/core/host"
	"github.com/libp2p/go-libp2p/core/network"
	"github.com/libp2p/go-libp2p/p2p/muxer/yamux"
	"github.com/libp2p/go-libp2p/p2p/protocol/circuitv2/relay"
	"github.com/libp2p/go-libp2p/p2p/security/noise"
	"github.com/libp2p/go-libp2p/p2p/transport/tcp"
	ws "github.com/libp2p/go-libp2p/p2p/transport/websocket"
)

const SupernodeHelloProtocol = "/exopute/supernode/hello/1.0.0"

type SupernodeConfig struct {
	ListenWSS        string
	ListenTCP        string
	StatusHTTP       string
	TurnListen       string
	TurnPublicIP     string
	TurnAuthSecret   string
	WGBridgeUDP      string
	RootPubKey       ed25519.PublicKey
	OwnerPubKey      ed25519.PublicKey
	DelegationCert   *SupernodeDelegationCert
	Revocations      *RevocationList
	SocketPolicy     *SocketPolicy
	MaxReservations  int
	MaxCircuits      int
}

type SupernodeDaemon struct {
	Host        host.Host
	Relay       *relay.Relay
	SocketRelay *SocketRelayServer
	WGBridge    *WireGuardBlindBridge
	Turn        *EmbeddedTurnServer
	Cert        *SupernodeDelegationCert
	httpServer  *http.Server
}

func StartSupernodeDaemon(cfg SupernodeConfig) (*SupernodeDaemon, error) {
	if cfg.DelegationCert != nil && len(cfg.RootPubKey) == ed25519.PublicKeySize {
		if err := cfg.DelegationCert.Verify(cfg.RootPubKey, cfg.Revocations, time.Now()); err != nil {
			return nil, fmt.Errorf("refusing to start with invalid Root delegation cert: %w", err)
		}
	}

	listenAddrs := []string{}
	if cfg.ListenWSS != "" {
		listenAddrs = append(listenAddrs, cfg.ListenWSS)
	}
	if cfg.ListenTCP != "" {
		listenAddrs = append(listenAddrs, cfg.ListenTCP)
	}
	if len(listenAddrs) == 0 {
		listenAddrs = []string{"/ip4/127.0.0.1/tcp/0/ws", "/ip4/127.0.0.1/tcp/0"}
	}

	h, err := libp2p.New(
		libp2p.ListenAddrStrings(listenAddrs...),
		libp2p.Security(noise.ID, noise.New),
		libp2p.Muxer("/yamux/1.0.0", yamux.DefaultTransport),
		libp2p.Transport(ws.New),
		libp2p.Transport(tcp.NewTCPTransport),
	)
	if err != nil {
		return nil, fmt.Errorf("create supernode libp2p host: %w", err)
	}

	res := relay.DefaultResources()
	res.MaxReservations = maxInt(cfg.MaxReservations, 256)
	res.MaxCircuits = maxInt(cfg.MaxCircuits, 256)
	res.ReservationTTL = 30 * time.Minute
	rSvc, err := relay.New(h, relay.WithResources(res))
	if err != nil {
		_ = h.Close()
		return nil, fmt.Errorf("start circuit-relay v2: %w", err)
	}

	socketSrv := &SocketRelayServer{
		SupernodePeerID: h.ID().String(),
		RootPubKey:      cfg.RootPubKey,
		OwnerPubKey:     cfg.OwnerPubKey,
		Policy:          cfg.SocketPolicy,
	}
	h.SetStreamHandler(SocketRelayProtocol, socketSrv.HandleStream)

	h.SetStreamHandler(SupernodeHelloProtocol, func(s network.Stream) {
		defer s.Close()
		_ = writeJSONLine(s, map[string]any{
			"peerId":         h.ID().String(),
			"delegationCert": cfg.DelegationCert,
			"capabilities":   []string{SocketRelayProtocol, WGBridgeProtocol},
		})
	})

	wgBridge, err := NewWireGuardBlindBridge(cfg.WGBridgeUDP)
	if err != nil {
		_ = rSvc.Close()
		_ = h.Close()
		return nil, fmt.Errorf("start WG blind bridge: %w", err)
	}
	h.SetStreamHandler(WGBridgeProtocol, wgBridge.HandleStream)

	var turnSrv *EmbeddedTurnServer
	if cfg.TurnListen != "" && cfg.TurnAuthSecret != "" {
		turnSrv, err = StartEmbeddedTurn(EmbeddedTurnConfig{
			ListenAddr: cfg.TurnListen,
			PublicIP:   cfg.TurnPublicIP,
			AuthSecret: cfg.TurnAuthSecret,
		})
		if err != nil {
			_ = wgBridge.Close()
			_ = rSvc.Close()
			_ = h.Close()
			return nil, err
		}
	}

	daemon := &SupernodeDaemon{
		Host:        h,
		Relay:       rSvc,
		SocketRelay: socketSrv,
		WGBridge:    wgBridge,
		Turn:        turnSrv,
		Cert:        cfg.DelegationCert,
	}

	if cfg.StatusHTTP != "" {
		mux := http.NewServeMux()
		mux.HandleFunc("/health", func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("Content-Type", "application/json")
			_ = json.NewEncoder(w).Encode(map[string]any{
				"ok":           true,
				"peerId":       h.ID().String(),
				"subservient":  cfg.DelegationCert != nil,
				"turnAddr":     turnSrv.Addr(),
				"wgBridgeAddr": wgBridge.UDPAddr(),
			})
		})
		mux.HandleFunc("/supernode-info.json", func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("Content-Type", "application/json")
			addrs := make([]string, 0, len(h.Addrs()))
			for _, a := range h.Addrs() {
				addrs = append(addrs, fmt.Sprintf("%s/p2p/%s", a.String(), h.ID().String()))
			}
			_ = json.NewEncoder(w).Encode(map[string]any{
				"peerId":         h.ID().String(),
				"multiaddrs":     addrs,
				"delegationCert": cfg.DelegationCert,
				"socketStats": map[string]int64{
					"activeStreams": socketSrv.activeStreams.Load(),
					"totalStreams":  socketSrv.totalStreams.Load(),
					"totalBytes":    socketSrv.totalBytes.Load(),
					"deniedCount":   socketSrv.deniedCount.Load(),
				},
				"wgStats": map[string]int64{
					"forwardedFrames": wgBridge.forwarded.Load(),
					"droppedFrames":   wgBridge.dropped.Load(),
				},
			})
		})
		daemon.httpServer = &http.Server{Addr: cfg.StatusHTTP, Handler: mux}
		go func() { _ = daemon.httpServer.ListenAndServe() }()
	}

	return daemon, nil
}

func (d *SupernodeDaemon) Close() error {
	if d.httpServer != nil {
		_ = d.httpServer.Close()
	}
	if d.Turn != nil {
		_ = d.Turn.Close()
	}
	if d.WGBridge != nil {
		_ = d.WGBridge.Close()
	}
	if d.Relay != nil {
		_ = d.Relay.Close()
	}
	if d.Host != nil {
		return d.Host.Close()
	}
	return nil
}

func maxInt(v, fallback int) int {
	if v > 0 {
		return v
	}
	return fallback
}

func main() {
	if len(os.Args) > 1 && os.Args[1] == "keygen" {
		pub, priv, err := ed25519.GenerateKey(rand.Reader)
		if err != nil {
			log.Fatal(err)
		}
		_ = json.NewEncoder(os.Stdout).Encode(map[string]string{
			"publicKey":  base64.StdEncoding.EncodeToString(pub),
			"privateKey": base64.StdEncoding.EncodeToString(priv),
		})
		return
	}

	listenWSS := flag.String("listen-ws", "/ip4/0.0.0.0/tcp/8443/ws", "libp2p WebSocket multiaddr")
	listenTCP := flag.String("listen-tcp", "/ip4/0.0.0.0/tcp/8444", "libp2p TCP multiaddr")
	statusHTTP := flag.String("status-http", "127.0.0.1:9099", "local status/metrics HTTP bind")
	wgUDP := flag.String("wg-udp", "0.0.0.0:51820", "WireGuard blind frame bridge UDP bind")
	turnListen := flag.String("turn-udp", "", "optional embedded TURN UDP bind (e.g. 0.0.0.0:3478)")
	turnPublicIP := flag.String("turn-public-ip", "127.0.0.1", "public IP advertised by embedded TURN")
	turnSecret := flag.String("turn-secret", "", "RFC 8489 shared secret for embedded TURN")
	rootPubB64 := flag.String("root-pubkey", "", "pinned Root Node Ed25519 public key (base64)")
	ownerPubB64 := flag.String("owner-pubkey", "", "supernode owner Ed25519 public key (base64)")
	certPath := flag.String("delegation-cert", "", "path to signed SupernodeDelegationCert JSON")
	policyPath := flag.String("socket-policy", "", "path to owner SocketPolicy JSON")
	flag.Parse()

	cfg := SupernodeConfig{
		ListenWSS:      *listenWSS,
		ListenTCP:      *listenTCP,
		StatusHTTP:     *statusHTTP,
		WGBridgeUDP:    *wgUDP,
		TurnListen:     *turnListen,
		TurnPublicIP:   *turnPublicIP,
		TurnAuthSecret: *turnSecret,
	}
	if *rootPubB64 != "" {
		pub, err := DecodeEd25519Pub(*rootPubB64)
		if err != nil {
			log.Fatalf("invalid --root-pubkey: %v", err)
		}
		cfg.RootPubKey = pub
	}
	if *ownerPubB64 != "" {
		pub, err := DecodeEd25519Pub(*ownerPubB64)
		if err != nil {
			log.Fatalf("invalid --owner-pubkey: %v", err)
		}
		cfg.OwnerPubKey = pub
	}
	if *certPath != "" {
		raw, err := os.ReadFile(*certPath)
		if err != nil {
			log.Fatalf("read --delegation-cert: %v", err)
		}
		var cert SupernodeDelegationCert
		if err := json.Unmarshal(raw, &cert); err != nil {
			log.Fatalf("parse --delegation-cert: %v", err)
		}
		cfg.DelegationCert = &cert
	}
	if *policyPath != "" {
		raw, err := os.ReadFile(*policyPath)
		if err != nil {
			log.Fatalf("read --socket-policy: %v", err)
		}
		var pol SocketPolicy
		if err := json.Unmarshal(raw, &pol); err != nil {
			log.Fatalf("parse --socket-policy: %v", err)
		}
		cfg.SocketPolicy = &pol
	}

	daemon, err := StartSupernodeDaemon(cfg)
	if err != nil {
		log.Fatalf("[supernode] startup failed: %v", err)
	}
	defer daemon.Close()

	log.Printf("[supernode] PeerID=%s status=http://%s wgUDP=%s", daemon.Host.ID().String(), *statusHTTP, daemon.WGBridge.UDPAddr())
	for _, a := range daemon.Host.Addrs() {
		log.Printf("[supernode] Listen: %s/p2p/%s", a.String(), daemon.Host.ID().String())
	}

	sigCh := make(chan os.Signal, 1)
	signal.Notify(sigCh, syscall.SIGINT, syscall.SIGTERM)
	<-sigCh
	log.Printf("[supernode] shutting down cleanly")
}
