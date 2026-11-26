# eXoPute Native Supernode (`services/supernode`)

User-installable native Go Supernode daemon implementing [plan/eXoPute/01-native-supernodes.md](../../plan/eXoPute/01-native-supernodes.md).

## Capabilities

- **Root-Subservient Delegation (`delegation.go`):** Refuses startup if a supplied `SupernodeDelegationCert` (`exopute.supernode.delegation.v1`) fails Ed25519 signature, pinned `rootPubKey`, expiry, or `RevocationList` verification.
- **Dual-Gate Arbitrary Socket Relay (`socket_relay.go`, `/exopute/socket-relay/1.0.0`):** Accepts libp2p Noise streams and relays **TCP, framed UDP, and Unix sockets** only when BOTH:
  1. The owner's local fail-closed `SocketPolicy` allows the target (permanently blocking cloud metadata `169.254.169.254`, SMTP/amplification ports, and private/loopback IPs unless explicitly opted in), AND
  2. A signed `SocketGrant` matches the Noise-authenticated `clientPeerId`, `supernodePeerId`, TTL, and enforces strict `maxBytes` metering.
- **Embedded STUN/TURN (`turn_bridge.go`):** Embedded `pion/turn/v4` UDP server authenticating RFC 8489 time-limited HMAC-SHA1 credentials (`use-auth-secret` compatible).
- **WireGuard Blind Frame Bridge (`wg_bridge.go`, `/exopute/wg-bridge/1.0.0`):** Forwards opaque encrypted WireGuard frames between browser WASM WireGuard peers and native UDP WireGuard endpoints keyed purely by 32-byte X25519 static public key — zero plaintext visibility.
- **Circuit-Relay v2 + Local Status HTTP (`main.go`):** Exposes `/health` and `/supernode-info.json` on `127.0.0.1:9099`.

## Build & Test

```bash
cd services/supernode
go test -v ./...
go build -o exopute-supernode .
./exopute-supernode keygen
```
