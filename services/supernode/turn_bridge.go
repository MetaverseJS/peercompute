package main

import (
	"crypto/hmac"
	"crypto/sha1"
	"encoding/base64"
	"errors"
	"fmt"
	"net"
	"strconv"
	"strings"
	"time"

	"github.com/pion/turn/v4"
)

type EmbeddedTurnConfig struct {
	ListenAddr   string
	PublicIP     string
	Realm        string
	AuthSecret   string
	MinPort      uint16
	MaxPort      uint16
	AllowPrivate bool
}

type EmbeddedTurnServer struct {
	server *turn.Server
	conn   net.PacketConn
	addr   string
}

// VerifyEphemeralTurnKey implements RFC 8489 / coturn use-auth-secret HMAC-SHA1 verification.
func VerifyEphemeralTurnKey(username, realm, secret string, now time.Time) ([]byte, bool) {
	if secret == "" || !strings.Contains(username, ":") {
		return nil, false
	}
	parts := strings.SplitN(username, ":", 2)
	expirySec, err := strconv.ParseInt(parts[0], 10, 64)
	if err != nil || expirySec <= now.Unix() {
		return nil, false
	}
	mac := hmac.New(sha1.New, []byte(secret))
	mac.Write([]byte(username))
	password := base64.StdEncoding.EncodeToString(mac.Sum(nil))
	return turn.GenerateAuthKey(username, realm, password), true
}

// MintEphemeralTurnCredential generates a coturn / pion-turn compatible ephemeral username + password.
func MintEphemeralTurnCredential(secret, subject string, ttl time.Duration, now time.Time) (string, string) {
	expiry := now.Add(ttl).Unix()
	username := fmt.Sprintf("%d:%s", expiry, subject)
	mac := hmac.New(sha1.New, []byte(secret))
	mac.Write([]byte(username))
	password := base64.StdEncoding.EncodeToString(mac.Sum(nil))
	return username, password
}

func StartEmbeddedTurn(cfg EmbeddedTurnConfig) (*EmbeddedTurnServer, error) {
	if cfg.AuthSecret == "" || len(cfg.AuthSecret) < 16 {
		return nil, errors.New("embedded TURN requires AuthSecret >= 16 bytes")
	}
	if cfg.Realm == "" {
		cfg.Realm = "exopute.supernode"
	}
	if cfg.ListenAddr == "" {
		cfg.ListenAddr = "0.0.0.0:3478"
	}
	if cfg.PublicIP == "" {
		cfg.PublicIP = "127.0.0.1"
	}
	if cfg.MinPort == 0 {
		cfg.MinPort = 49152
	}
	if cfg.MaxPort == 0 {
		cfg.MaxPort = 65535
	}

	udpListener, err := net.ListenPacket("udp4", cfg.ListenAddr)
	if err != nil {
		return nil, fmt.Errorf("listen TURN UDP %s: %w", cfg.ListenAddr, err)
	}

	relayGen := &turn.RelayAddressGeneratorPortRange{
		RelayAddress: net.ParseIP(cfg.PublicIP),
		Address:      "0.0.0.0",
		MinPort:      cfg.MinPort,
		MaxPort:      cfg.MaxPort,
	}

	srv, err := turn.NewServer(turn.ServerConfig{
		Realm: cfg.Realm,
		AuthHandler: func(username, realm string, srcAddr net.Addr) ([]byte, bool) {
			return VerifyEphemeralTurnKey(username, realm, cfg.AuthSecret, time.Now())
		},
		PacketConnConfigs: []turn.PacketConnConfig{
			{
				PacketConn:            udpListener,
				RelayAddressGenerator: relayGen,
			},
		},
	})
	if err != nil {
		_ = udpListener.Close()
		return nil, fmt.Errorf("start embedded TURN server: %w", err)
	}

	return &EmbeddedTurnServer{
		server: srv,
		conn:   udpListener,
		addr:   udpListener.LocalAddr().String(),
	}, nil
}

func (e *EmbeddedTurnServer) Addr() string {
	if e == nil {
		return ""
	}
	return e.addr
}

func (e *EmbeddedTurnServer) Close() error {
	if e == nil {
		return nil
	}
	err := e.server.Close()
	_ = e.conn.Close()
	return err
}
