package main

import (
	"bufio"
	"crypto/ed25519"
	"encoding/binary"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"github.com/libp2p/go-libp2p/core/network"
)

const (
	SocketRelayProtocol = "/exopute/socket-relay/1.0.0"
	maxHandshakeBytes   = 16 * 1024
	maxUDPDatagramBytes = 64 * 1024
)

var (
	hardBlockedPorts = map[int]bool{
		25:    true, // SMTP
		53:    true, // DNS amplification
		123:   true, // NTP amplification
		465:   true, // SMTPS
		587:   true, // SMTP submission
		1900:  true, // SSDP amplification
		11211: true, // Memcached amplification
	}
	cloudMetadataIPs = []string{
		"169.254.169.254",
		"169.254.170.2",
		"fd00:ec2::254",
	}
)

type SocketACLRule struct {
	Proto          string   `json:"proto"`                    // "tcp", "udp", "unix"
	HostOrCIDR     string   `json:"hostOrCidr,omitempty"`     // e.g. "127.0.0.1", "10.0.0.0/24", "*"
	PortMin        int      `json:"portMin,omitempty"`        // inclusive
	PortMax        int      `json:"portMax,omitempty"`        // inclusive
	UnixPathPrefix string   `json:"unixPathPrefix,omitempty"` // for proto=="unix"
	AllowedPeers   []string `json:"allowedPeers,omitempty"`   // empty or "*" means any grant-holder
	AllowPrivate   bool     `json:"allowPrivate,omitempty"`   // explicit owner opt-in for loopback/RFC1918
}

type SocketPolicy struct {
	Rules         []SocketACLRule
	MaxConcurrent int
	DefaultCap    int64
}

func isCloudMetadataIP(ip net.IP) bool {
	if ip == nil {
		return false
	}
	for _, blocked := range cloudMetadataIPs {
		if ip.Equal(net.ParseIP(blocked)) {
			return true
		}
	}
	return false
}

func isPrivateOrLoopbackIP(ip net.IP) bool {
	if ip == nil {
		return false
	}
	return ip.IsLoopback() || ip.IsPrivate() || ip.IsLinkLocalUnicast() || ip.IsLinkLocalMulticast() || ip.IsMulticast() || ip.IsUnspecified()
}

func (p *SocketPolicy) Allow(proto, target, clientPeerID string) error {
	if p == nil || len(p.Rules) == 0 {
		return errors.New("socket relay denied: owner ACL has no allow rules (fail-closed)")
	}
	if proto == "unix" {
		clean := filepath.Clean(target)
		if !filepath.IsAbs(clean) || strings.Contains(clean, "..") {
			return errors.New("socket relay denied: invalid unix socket path")
		}
		for _, rule := range p.Rules {
			if rule.Proto != "unix" || rule.UnixPathPrefix == "" {
				continue
			}
			if !peerMatches(rule.AllowedPeers, clientPeerID) {
				continue
			}
			prefix := filepath.Clean(rule.UnixPathPrefix)
			if clean == prefix || strings.HasPrefix(clean, prefix+string(filepath.Separator)) {
				return nil
			}
		}
		return fmt.Errorf("socket relay denied: unix target %q not permitted by owner ACL", clean)
	}

	host, portStr, err := net.SplitHostPort(target)
	if err != nil {
		return fmt.Errorf("socket relay denied: invalid target %q: %w", target, err)
	}
	port, err := strconv.Atoi(portStr)
	if err != nil || port < 1 || port > 65535 {
		return fmt.Errorf("socket relay denied: invalid port %q", portStr)
	}
	if hardBlockedPorts[port] {
		return fmt.Errorf("socket relay denied: port %d is on hardcoded abuse/amplification denylist", port)
	}

	resolvedIPs, err := resolveTargetIPs(host)
	if err != nil {
		return fmt.Errorf("socket relay denied: resolve %q: %w", host, err)
	}
	for _, ip := range resolvedIPs {
		if isCloudMetadataIP(ip) {
			return fmt.Errorf("socket relay denied: cloud metadata IP %s is permanently blocked", ip.String())
		}
	}

	for _, rule := range p.Rules {
		if rule.Proto != proto {
			continue
		}
		if !peerMatches(rule.AllowedPeers, clientPeerID) {
			continue
		}
		if port < rule.PortMin || port > rule.PortMax {
			continue
		}
		if !hostRuleMatches(rule.HostOrCIDR, host, resolvedIPs) {
			continue
		}
		// Even if HostOrCIDR is "*", private/loopback IPs require explicit AllowPrivate=true
		if !rule.AllowPrivate {
			privateFound := false
			for _, ip := range resolvedIPs {
				if isPrivateOrLoopbackIP(ip) {
					privateFound = true
					break
				}
			}
			if privateFound {
				continue
			}
		}
		return nil
	}
	return fmt.Errorf("socket relay denied: %s %s not permitted by owner ACL", proto, target)
}

func peerMatches(allowed []string, peerID string) bool {
	if len(allowed) == 0 {
		return true
	}
	for _, item := range allowed {
		if item == "*" || item == peerID {
			return true
		}
	}
	return false
}

func resolveTargetIPs(host string) ([]net.IP, error) {
	if ip := net.ParseIP(host); ip != nil {
		return []net.IP{ip}, nil
	}
	ips, err := net.LookupIP(host)
	if err != nil || len(ips) == 0 {
		return nil, fmt.Errorf("cannot resolve host %q", host)
	}
	return ips, nil
}

func hostRuleMatches(ruleHost, targetHost string, resolvedIPs []net.IP) bool {
	ruleHost = strings.TrimSpace(ruleHost)
	if ruleHost == "*" {
		return true
	}
	if strings.EqualFold(ruleHost, targetHost) {
		return true
	}
	if _, cidr, err := net.ParseCIDR(ruleHost); err == nil {
		for _, ip := range resolvedIPs {
			if !cidr.Contains(ip) {
				return false
			}
		}
		return len(resolvedIPs) > 0
	}
	if ruleIP := net.ParseIP(ruleHost); ruleIP != nil {
		for _, ip := range resolvedIPs {
			if !ip.Equal(ruleIP) {
				return false
			}
		}
		return len(resolvedIPs) > 0
	}
	return false
}

type SocketRelayRequest struct {
	Grant SocketGrant `json:"grant"`
}

type SocketRelayResponse struct {
	OK        bool   `json:"ok"`
	Error     string `json:"error,omitempty"`
	QuotaMax  int64  `json:"quotaMax,omitempty"`
	Proto     string `json:"proto,omitempty"`
	Target    string `json:"target,omitempty"`
}

type SocketRelayServer struct {
	SupernodePeerID string
	RootPubKey      ed25519.PublicKey
	OwnerPubKey     ed25519.PublicKey
	Policy          *SocketPolicy
	Now             func() time.Time

	activeStreams atomic.Int64
	totalStreams  atomic.Int64
	totalBytes    atomic.Int64
	deniedCount   atomic.Int64
}

func (s *SocketRelayServer) now() time.Time {
	if s.Now != nil {
		return s.Now()
	}
	return time.Now()
}

func (s *SocketRelayServer) HandleStream(stream network.Stream) {
	defer stream.Close()

	maxConcurrent := 64
	if s.Policy != nil && s.Policy.MaxConcurrent > 0 {
		maxConcurrent = s.Policy.MaxConcurrent
	}
	if int(s.activeStreams.Add(1)) > maxConcurrent {
		s.activeStreams.Add(-1)
		s.deniedCount.Add(1)
		_ = writeJSONLine(stream, SocketRelayResponse{OK: false, Error: "ERR_SOCKET_CAPACITY_EXCEEDED"})
		return
	}
	defer s.activeStreams.Add(-1)
	s.totalStreams.Add(1)

	clientPeerID := stream.Conn().RemotePeer().String()
	reader := bufio.NewReaderSize(stream, 8192)
	_ = stream.SetReadDeadline(time.Now().Add(10 * time.Second))
	line, err := readBoundedLine(reader, maxHandshakeBytes)
	_ = stream.SetReadDeadline(time.Time{})
	if err != nil {
		s.deniedCount.Add(1)
		_ = writeJSONLine(stream, SocketRelayResponse{OK: false, Error: "ERR_BAD_HANDSHAKE"})
		return
	}

	var req SocketRelayRequest
	if err := json.Unmarshal(line, &req); err != nil {
		s.deniedCount.Add(1)
		_ = writeJSONLine(stream, SocketRelayResponse{OK: false, Error: "ERR_INVALID_JSON"})
		return
	}

	if err := req.Grant.Verify(s.SupernodePeerID, clientPeerID, s.RootPubKey, s.OwnerPubKey, s.now()); err != nil {
		s.deniedCount.Add(1)
		_ = writeJSONLine(stream, SocketRelayResponse{OK: false, Error: "ERR_GRANT_INVALID: " + err.Error()})
		return
	}
	if err := s.Policy.Allow(req.Grant.Proto, req.Grant.Target, clientPeerID); err != nil {
		s.deniedCount.Add(1)
		_ = writeJSONLine(stream, SocketRelayResponse{OK: false, Error: "ERR_SOCKET_POLICY_DENIED: " + err.Error()})
		return
	}

	quota := req.Grant.MaxBytes
	if s.Policy != nil && s.Policy.DefaultCap > 0 && quota > s.Policy.DefaultCap {
		quota = s.Policy.DefaultCap
	}

	conn, err := net.DialTimeout(req.Grant.Proto, req.Grant.Target, 5*time.Second)
	if err != nil {
		_ = writeJSONLine(stream, SocketRelayResponse{OK: false, Error: "ERR_DIAL_FAILED: " + err.Error()})
		return
	}
	defer conn.Close()

	if err := writeJSONLine(stream, SocketRelayResponse{
		OK:       true,
		QuotaMax: quota,
		Proto:    req.Grant.Proto,
		Target:   req.Grant.Target,
	}); err != nil {
		return
	}

	if req.Grant.Proto == "udp" {
		s.pipeFramedUDP(reader, stream, conn, quota)
		return
	}
	s.pipeMeteredStream(reader, stream, conn, quota)
}

func (s *SocketRelayServer) pipeMeteredStream(clientReader io.Reader, clientWriter io.Writer, target net.Conn, maxBytes int64) {
	var used atomic.Int64
	var wg sync.WaitGroup
	wg.Add(2)

	copyMetered := func(dst io.Writer, src io.Reader, closeAfter func()) {
		defer wg.Done()
		defer closeAfter()
		buf := make([]byte, 32*1024)
		for {
			n, err := src.Read(buf)
			if n > 0 {
				next := used.Add(int64(n))
				if next > maxBytes {
					allowed := int64(n) - (next - maxBytes)
					if allowed > 0 {
						_, _ = dst.Write(buf[:allowed])
						s.totalBytes.Add(allowed)
					}
					return
				}
				if _, wErr := dst.Write(buf[:n]); wErr != nil {
					return
				}
				s.totalBytes.Add(int64(n))
			}
			if err != nil {
				return
			}
		}
	}

	go copyMetered(target, clientReader, func() {
		if tc, ok := target.(*net.TCPConn); ok {
			_ = tc.CloseWrite()
		} else {
			_ = target.Close()
		}
	})
	go copyMetered(clientWriter, target, func() {
		if cw, ok := clientWriter.(interface{ CloseWrite() error }); ok {
			_ = cw.CloseWrite()
		}
	})
	wg.Wait()
}

func (s *SocketRelayServer) pipeFramedUDP(clientReader io.Reader, clientWriter io.Writer, udpConn net.Conn, maxBytes int64) {
	var used atomic.Int64
	var wg sync.WaitGroup
	wg.Add(2)

	go func() {
		defer wg.Done()
		defer udpConn.Close()
		var hdr [2]byte
		for {
			if _, err := io.ReadFull(clientReader, hdr[:]); err != nil {
				return
			}
			length := int(binary.BigEndian.Uint16(hdr[:]))
			if length == 0 || length > maxUDPDatagramBytes {
				return
			}
			payload := make([]byte, length)
			if _, err := io.ReadFull(clientReader, payload); err != nil {
				return
			}
			if used.Add(int64(length)) > maxBytes {
				return
			}
			if _, err := udpConn.Write(payload); err != nil {
				return
			}
			s.totalBytes.Add(int64(length))
		}
	}()

	go func() {
		defer wg.Done()
		buf := make([]byte, maxUDPDatagramBytes)
		var hdr [2]byte
		for {
			_ = udpConn.SetReadDeadline(time.Now().Add(30 * time.Second))
			n, err := udpConn.Read(buf)
			if err != nil {
				return
			}
			if n == 0 || n > maxUDPDatagramBytes {
				continue
			}
			if used.Add(int64(n)) > maxBytes {
				return
			}
			binary.BigEndian.PutUint16(hdr[:], uint16(n))
			if _, err := clientWriter.Write(hdr[:]); err != nil {
				return
			}
			if _, err := clientWriter.Write(buf[:n]); err != nil {
				return
			}
			s.totalBytes.Add(int64(n))
		}
	}()

	wg.Wait()
}

func readBoundedLine(r *bufio.Reader, limit int) ([]byte, error) {
	var out []byte
	for len(out) < limit {
		b, err := r.ReadByte()
		if err != nil {
			return nil, err
		}
		if b == '\n' {
			return out, nil
		}
		out = append(out, b)
	}
	return nil, errors.New("handshake line exceeds limit")
}

func writeJSONLine(w io.Writer, value any) error {
	raw, err := json.Marshal(value)
	if err != nil {
		return err
	}
	raw = append(raw, '\n')
	_, err = w.Write(raw)
	return err
}
