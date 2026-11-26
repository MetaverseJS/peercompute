package main

import (
	"crypto/ed25519"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"
)

const (
	DelegationCertSchema = "exopute.supernode.delegation.v1"
	RevocationListSchema = "exopute.supernode.revocations.v1"
	SocketGrantSchema    = "exopute.socket-grant.v1"
	MaxCertLifetime      = 24 * time.Hour
	MaxClockSkew         = 2 * time.Minute
)

type SocketRelayCapability struct {
	Enabled           bool   `json:"enabled"`
	Scope             string `json:"scope"`
	AllowPublicEgress bool   `json:"allowPublicEgress"`
}

type SupernodeCapabilities struct {
	Libp2pCircuitRelay   bool                  `json:"libp2pCircuitRelay"`
	TurnRelay            bool                  `json:"turnRelay"`
	WireguardBridge      bool                  `json:"wireguardBridge"`
	ArbitrarySocketRelay SocketRelayCapability `json:"arbitrarySocketRelay"`
}

type SupernodeLimits struct {
	MaxReservations       int   `json:"maxReservations"`
	MaxCircuits           int   `json:"maxCircuits"`
	MaxCircuitBytesPerDir int64 `json:"maxCircuitBytesPerDir"`
	MaxTurnAllocations    int   `json:"maxTurnAllocations"`
	MaxBandwidthMbps      int   `json:"maxBandwidthMbps"`
}

type SupernodeDelegationBody struct {
	Schema              string                `json:"schema"`
	CertID              string                `json:"certId"`
	RootPeerID          string                `json:"rootPeerId"`
	RootPubKey          string                `json:"rootPubKey"`
	SupernodePeerID     string                `json:"supernodePeerId"`
	SupernodePubKey     string                `json:"supernodePubKey"`
	OwnerIdentityPubKey string                `json:"ownerIdentityPubKey,omitempty"`
	IssuedAt            int64                 `json:"issuedAt"`
	ExpiresAt           int64                 `json:"expiresAt"`
	PolicyEpoch         int64                 `json:"policyEpoch"`
	Tier                string                `json:"tier"`
	Capabilities        SupernodeCapabilities `json:"capabilities"`
	Limits              SupernodeLimits       `json:"limits"`
}

type SupernodeDelegationCert struct {
	SupernodeDelegationBody
	Signature string `json:"signature"`
}

type RevocationListBody struct {
	Schema           string   `json:"schema"`
	RootPubKey       string   `json:"rootPubKey"`
	PolicyEpoch      int64    `json:"policyEpoch"`
	IssuedAt         int64    `json:"issuedAt"`
	RevokedCertIDs   []string `json:"revokedCertIds"`
	RevokedPeerIDs   []string `json:"revokedPeerIds"`
	DrainPeerIDs     []string `json:"drainPeerIds,omitempty"`
}

type RevocationList struct {
	RevocationListBody
	Signature string `json:"signature"`
}

type SocketGrantBody struct {
	Schema          string `json:"schema"`
	GrantID         string `json:"grantId"`
	IssuerRole      string `json:"issuerRole"` // "root" or "owner"
	IssuerPubKey    string `json:"issuerPubKey"`
	SupernodePeerID string `json:"supernodePeerId"`
	ClientPeerID    string `json:"clientPeerId"`
	Proto           string `json:"proto"`  // "tcp", "udp", "unix"
	Target          string `json:"target"` // "host:port" or "/path/to.sock"
	MaxBytes        int64  `json:"maxBytes"`
	IssuedAt        int64  `json:"issuedAt"`
	ExpiresAt       int64  `json:"expiresAt"`
}

type SocketGrant struct {
	SocketGrantBody
	Signature string `json:"signature"`
}

func EncodeEd25519Pub(pub ed25519.PublicKey) string {
	return base64.StdEncoding.EncodeToString(pub)
}

func DecodeEd25519Pub(encoded string) (ed25519.PublicKey, error) {
	raw, err := base64.StdEncoding.DecodeString(strings.TrimSpace(encoded))
	if err != nil {
		return nil, fmt.Errorf("invalid base64 public key: %w", err)
	}
	if len(raw) != ed25519.PublicKeySize {
		return nil, fmt.Errorf("expected %d-byte Ed25519 public key, got %d", ed25519.PublicKeySize, len(raw))
	}
	return ed25519.PublicKey(raw), nil
}

func SignDelegationCert(body SupernodeDelegationBody, rootPriv ed25519.PrivateKey) (*SupernodeDelegationCert, error) {
	if len(rootPriv) != ed25519.PrivateKeySize {
		return nil, errors.New("invalid root Ed25519 private key")
	}
	body.Schema = DelegationCertSchema
	body.RootPubKey = EncodeEd25519Pub(rootPriv.Public().(ed25519.PublicKey))
	payload, err := json.Marshal(body)
	if err != nil {
		return nil, err
	}
	sig := ed25519.Sign(rootPriv, payload)
	return &SupernodeDelegationCert{
		SupernodeDelegationBody: body,
		Signature:               base64.StdEncoding.EncodeToString(sig),
	}, nil
}

func SignRevocationList(body RevocationListBody, rootPriv ed25519.PrivateKey) (*RevocationList, error) {
	if len(rootPriv) != ed25519.PrivateKeySize {
		return nil, errors.New("invalid root Ed25519 private key")
	}
	body.Schema = RevocationListSchema
	body.RootPubKey = EncodeEd25519Pub(rootPriv.Public().(ed25519.PublicKey))
	payload, err := json.Marshal(body)
	if err != nil {
		return nil, err
	}
	sig := ed25519.Sign(rootPriv, payload)
	return &RevocationList{
		RevocationListBody: body,
		Signature:          base64.StdEncoding.EncodeToString(sig),
	}, nil
}

func (rl *RevocationList) Verify(pinnedRootPub ed25519.PublicKey) error {
	if rl == nil {
		return nil
	}
	if rl.Schema != RevocationListSchema {
		return errors.New("invalid revocation list schema")
	}
	if rl.RootPubKey != EncodeEd25519Pub(pinnedRootPub) {
		return errors.New("revocation list root public key mismatch")
	}
	sig, err := base64.StdEncoding.DecodeString(rl.Signature)
	if err != nil || len(sig) != ed25519.SignatureSize {
		return errors.New("invalid revocation list signature encoding")
	}
	payload, err := json.Marshal(rl.RevocationListBody)
	if err != nil {
		return err
	}
	if !ed25519.Verify(pinnedRootPub, payload, sig) {
		return errors.New("revocation list signature verification failed")
	}
	return nil
}

func (c *SupernodeDelegationCert) Verify(pinnedRootPub ed25519.PublicKey, revocations *RevocationList, now time.Time) error {
	if c == nil {
		return errors.New("missing delegation cert")
	}
	if c.Schema != DelegationCertSchema {
		return fmt.Errorf("unexpected cert schema: %q", c.Schema)
	}
	if c.CertID == "" || c.SupernodePeerID == "" || c.RootPeerID == "" {
		return errors.New("delegation cert missing required identity fields")
	}
	if c.RootPubKey != EncodeEd25519Pub(pinnedRootPub) {
		return errors.New("delegation cert root public key does not match pinned root")
	}
	nowMs := now.UnixMilli()
	if c.ExpiresAt <= nowMs {
		return errors.New("delegation cert expired")
	}
	if c.IssuedAt > nowMs+MaxClockSkew.Milliseconds() {
		return errors.New("delegation cert issued in the future")
	}
	if c.ExpiresAt-c.IssuedAt > MaxCertLifetime.Milliseconds() || c.ExpiresAt <= c.IssuedAt {
		return errors.New("delegation cert lifetime out of bounds")
	}
	sig, err := base64.StdEncoding.DecodeString(c.Signature)
	if err != nil || len(sig) != ed25519.SignatureSize {
		return errors.New("invalid delegation cert signature encoding")
	}
	payload, err := json.Marshal(c.SupernodeDelegationBody)
	if err != nil {
		return err
	}
	if !ed25519.Verify(pinnedRootPub, payload, sig) {
		return errors.New("delegation cert signature verification failed")
	}
	if revocations != nil {
		if err := revocations.Verify(pinnedRootPub); err != nil {
			return fmt.Errorf("invalid revocation list: %w", err)
		}
		if c.PolicyEpoch < revocations.PolicyEpoch {
			return fmt.Errorf("delegation cert epoch %d superseded by revocation epoch %d", c.PolicyEpoch, revocations.PolicyEpoch)
		}
		for _, id := range revocations.RevokedCertIDs {
			if id == c.CertID {
				return fmt.Errorf("delegation cert %s is revoked", c.CertID)
			}
		}
		for _, peerID := range revocations.RevokedPeerIDs {
			if peerID == c.SupernodePeerID {
				return fmt.Errorf("supernode peer %s is revoked", c.SupernodePeerID)
			}
		}
	}
	return nil
}

func SignSocketGrant(body SocketGrantBody, issuerPriv ed25519.PrivateKey) (*SocketGrant, error) {
	if len(issuerPriv) != ed25519.PrivateKeySize {
		return nil, errors.New("invalid issuer Ed25519 private key")
	}
	body.Schema = SocketGrantSchema
	body.IssuerPubKey = EncodeEd25519Pub(issuerPriv.Public().(ed25519.PublicKey))
	payload, err := json.Marshal(body)
	if err != nil {
		return nil, err
	}
	sig := ed25519.Sign(issuerPriv, payload)
	return &SocketGrant{
		SocketGrantBody: body,
		Signature:       base64.StdEncoding.EncodeToString(sig),
	}, nil
}

func (g *SocketGrant) Verify(expectedSupernodePeerID, authenticatedClientPeerID string, rootPub, ownerPub ed25519.PublicKey, now time.Time) error {
	if g == nil {
		return errors.New("missing socket grant")
	}
	if g.Schema != SocketGrantSchema {
		return errors.New("invalid socket grant schema")
	}
	if g.SupernodePeerID != expectedSupernodePeerID {
		return errors.New("socket grant supernode peer mismatch")
	}
	if g.ClientPeerID != authenticatedClientPeerID {
		return errors.New("socket grant client peer does not match Noise authenticated peer")
	}
	if g.Proto != "tcp" && g.Proto != "udp" && g.Proto != "unix" {
		return fmt.Errorf("unsupported socket grant protocol %q", g.Proto)
	}
	if strings.TrimSpace(g.Target) == "" {
		return errors.New("socket grant missing target")
	}
	if g.MaxBytes <= 0 {
		return errors.New("socket grant maxBytes must be positive")
	}
	nowMs := now.UnixMilli()
	if g.ExpiresAt <= nowMs {
		return errors.New("socket grant expired")
	}
	if g.IssuedAt > nowMs+MaxClockSkew.Milliseconds() {
		return errors.New("socket grant issued in the future")
	}

	var trustedPub ed25519.PublicKey
	switch g.IssuerRole {
	case "root":
		if len(rootPub) == ed25519.PublicKeySize && g.IssuerPubKey == EncodeEd25519Pub(rootPub) {
			trustedPub = rootPub
		}
	case "owner":
		if len(ownerPub) == ed25519.PublicKeySize && g.IssuerPubKey == EncodeEd25519Pub(ownerPub) {
			trustedPub = ownerPub
		}
	default:
		return fmt.Errorf("unsupported grant issuer role %q", g.IssuerRole)
	}
	if len(trustedPub) == 0 {
		return errors.New("socket grant issuer public key is not trusted")
	}
	sig, err := base64.StdEncoding.DecodeString(g.Signature)
	if err != nil || len(sig) != ed25519.SignatureSize {
		return errors.New("invalid socket grant signature encoding")
	}
	payload, err := json.Marshal(g.SocketGrantBody)
	if err != nil {
		return err
	}
	if !ed25519.Verify(trustedPub, payload, sig) {
		return errors.New("socket grant signature verification failed")
	}
	return nil
}
