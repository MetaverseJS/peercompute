# eXoPute Cloud Run WSS Failover & Multi-Tier TURN Config

Scale-to-zero emergency signaling failover for `secretworkshop.net` (see [plan/eXoPute/04-relay-turn-scaling-and-failover.md](../../plan/eXoPute/04-relay-turn-scaling-and-failover.md)).

## What Lives Here

- [Dockerfile](Dockerfile): Minimal distroless Go container for `peercompute/src/relay-go` locked to `RELAY_CONTROL_ONLY_MODE=1`, `RELAY_CIRCUIT_DURATION_SEC=300`, `RELAY_CIRCUIT_DATA_MB=2`.
- [deploy.sh](deploy.sh): `gcloud run deploy` wrapper with `--min-instances=0` (`$0/mo` idle), `--timeout=3600`, `--concurrency=1000`, `--session-affinity`, and configurable `--max-instances` cap.
- [cloudflare-failover-worker.js](cloudflare-failover-worker.js): Cloudflare Worker that health-probes `secretworkshop.net`, promotes Root-signed Native Supernodes + Cloud Run WSS automatically on outage, and mints RFC 8489 ephemeral HMAC-SHA1 TURN credentials + Cloudflare Realtime TURN ICE servers.

## Quick Hardening on `secretworkshop.net`

Switch `scripts/start-turn-prod.sh` away from static `peer:compute` credentials by setting in `config/relay.env`:

```bash
PCSERVER_TURN_AUTH_SECRET="<32-byte-random-hex>"
PCSERVER_TURN_TOTAL_QUOTA=2000
PCSERVER_TURN_USER_QUOTA=16
PCSERVER_TURN_MAX_BPS=1500000
PCSERVER_TURN_DENY_PRIVATE_PEERS=1
```

## Deploy Cloud Run Failover

```bash
export GCP_PROJECT_ID="your-gcp-project"
export CLOUD_RUN_MAX_INSTANCES=1
export CLOUD_RUN_IDENTITY_SECRET="exopute-failover-relay-id"
bash deploy/cloud-run-relay/deploy.sh
```
