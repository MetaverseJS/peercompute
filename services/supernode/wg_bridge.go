package main

import (
	"encoding/binary"
	"encoding/hex"
	"errors"
	"io"
	"net"
	"sync"
	"sync/atomic"

	"github.com/libp2p/go-libp2p/core/network"
)

const (
	WGBridgeProtocol  = "/exopute/wg-bridge/1.0.0"
	wgKeyLen          = 32
	wgMaxPacketBytes  = 4096
)

type wgStreamPeer struct {
	pubKey [wgKeyLen]byte
	stream network.Stream
	writeM sync.Mutex
}

func (p *wgStreamPeer) sendFrame(srcKey [wgKeyLen]byte, packet []byte) error {
	p.writeM.Lock()
	defer p.writeM.Unlock()
	var hdr [2]byte
	binary.BigEndian.PutUint16(hdr[:], uint16(len(packet)))
	if _, err := p.stream.Write(srcKey[:]); err != nil {
		return err
	}
	if _, err := p.stream.Write(hdr[:]); err != nil {
		return err
	}
	_, err := p.stream.Write(packet)
	return err
}

// WireGuardBlindBridge forwards opaque encrypted WireGuard frames between browser
// WASM WireGuard peers (over libp2p Noise streams) and native UDP WireGuard endpoints
// keyed purely by 32-byte X25519 static public key. It NEVER holds private keys.
type WireGuardBlindBridge struct {
	mu           sync.RWMutex
	streamPeers  map[string]*wgStreamPeer
	nativeRoutes map[string]*net.UDPAddr
	udpConn      *net.UDPConn
	forwarded    atomic.Int64
	dropped      atomic.Int64
	closed       atomic.Bool
}

func NewWireGuardBlindBridge(udpListenAddr string) (*WireGuardBlindBridge, error) {
	b := &WireGuardBlindBridge{
		streamPeers:  make(map[string]*wgStreamPeer),
		nativeRoutes: make(map[string]*net.UDPAddr),
	}
	if udpListenAddr != "" {
		addr, err := net.ResolveUDPAddr("udp", udpListenAddr)
		if err != nil {
			return nil, err
		}
		conn, err := net.ListenUDP("udp", addr)
		if err != nil {
			return nil, err
		}
		b.udpConn = conn
		go b.udpReadLoop()
	}
	return b, nil
}

func (b *WireGuardBlindBridge) UDPAddr() string {
	if b == nil || b.udpConn == nil {
		return ""
	}
	return b.udpConn.LocalAddr().String()
}

func (b *WireGuardBlindBridge) RegisterNativePeer(pubKey [wgKeyLen]byte, addr *net.UDPAddr) {
	b.mu.Lock()
	defer b.mu.Unlock()
	b.nativeRoutes[hex.EncodeToString(pubKey[:])] = addr
}

func (b *WireGuardBlindBridge) udpReadLoop() {
	buf := make([]byte, wgKeyLen+wgMaxPacketBytes)
	for !b.closed.Load() {
		n, remoteAddr, err := b.udpConn.ReadFromUDP(buf)
		if err != nil {
			if b.closed.Load() {
				return
			}
			continue
		}
		// Encapsulated UDP relay header: [32-byte dstPubKey][32-byte srcPubKey][encrypted WG packet]
		if n <= wgKeyLen*2 {
			b.dropped.Add(1)
			continue
		}
		var dstKey, srcKey [wgKeyLen]byte
		copy(dstKey[:], buf[:wgKeyLen])
		copy(srcKey[:], buf[wgKeyLen:wgKeyLen*2])
		packet := append([]byte(nil), buf[wgKeyLen*2:n]...)

		b.mu.Lock()
		b.nativeRoutes[hex.EncodeToString(srcKey[:])] = remoteAddr
		targetStream := b.streamPeers[hex.EncodeToString(dstKey[:])]
		b.mu.Unlock()

		if targetStream != nil {
			if err := targetStream.sendFrame(srcKey, packet); err == nil {
				b.forwarded.Add(1)
				continue
			}
		}
		b.dropped.Add(1)
	}
}

// HandleStream registers a browser WASM WireGuard peer on `/exopute/wg-bridge/1.0.0`.
// Handshake: client sends its 32-byte X25519 pubkey, then zero or more frames:
//   [32-byte dstPubKey][u16be packetLen][encrypted WireGuard UDP frame]
func (b *WireGuardBlindBridge) HandleStream(stream network.Stream) {
	defer stream.Close()
	var selfKey [wgKeyLen]byte
	if _, err := io.ReadFull(stream, selfKey[:]); err != nil {
		return
	}
	selfHex := hex.EncodeToString(selfKey[:])
	entry := &wgStreamPeer{pubKey: selfKey, stream: stream}

	b.mu.Lock()
	b.streamPeers[selfHex] = entry
	b.mu.Unlock()
	defer func() {
		b.mu.Lock()
		if b.streamPeers[selfHex] == entry {
			delete(b.streamPeers, selfHex)
		}
		b.mu.Unlock()
	}()

	var dstKey [wgKeyLen]byte
	var hdr [2]byte
	for !b.closed.Load() {
		if _, err := io.ReadFull(stream, dstKey[:]); err != nil {
			return
		}
		if _, err := io.ReadFull(stream, hdr[:]); err != nil {
			return
		}
		length := int(binary.BigEndian.Uint16(hdr[:]))
		if length == 0 || length > wgMaxPacketBytes {
			b.dropped.Add(1)
			return
		}
		packet := make([]byte, length)
		if _, err := io.ReadFull(stream, packet); err != nil {
			return
		}
		if err := b.routeFromStream(selfKey, dstKey, packet); err != nil {
			b.dropped.Add(1)
		} else {
			b.forwarded.Add(1)
		}
	}
}

func (b *WireGuardBlindBridge) routeFromStream(srcKey, dstKey [wgKeyLen]byte, packet []byte) error {
	dstHex := hex.EncodeToString(dstKey[:])
	b.mu.RLock()
	dstStream := b.streamPeers[dstHex]
	dstUDP := b.nativeRoutes[dstHex]
	b.mu.RUnlock()

	if dstStream != nil {
		return dstStream.sendFrame(srcKey, packet)
	}
	if dstUDP != nil && b.udpConn != nil {
		out := make([]byte, wgKeyLen*2+len(packet))
		copy(out[:wgKeyLen], dstKey[:])
		copy(out[wgKeyLen:wgKeyLen*2], srcKey[:])
		copy(out[wgKeyLen*2:], packet)
		_, err := b.udpConn.WriteToUDP(out, dstUDP)
		return err
	}
	return errors.New("destination WireGuard peer not registered")
}

func (b *WireGuardBlindBridge) Close() error {
	if b == nil {
		return nil
	}
	b.closed.Store(true)
	if b.udpConn != nil {
		return b.udpConn.Close()
	}
	return nil
}
