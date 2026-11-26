# Scale-to-zero GCP Cloud Run WSS signaling failover image for PeerCompute / eXoPute.
# Enforces RELAY_CONTROL_ONLY_MODE=1 and tight circuit byte caps so GCP's $0.12/GiB
# egress stays signaling-only while bulk data rides P2P WebRTC, Supernodes, or Cloudflare TURN.
# Build from repository root:
#   docker build -f deploy/cloud-run-relay/Dockerfile -t exopute-cloud-run-relay .

FROM golang:1.24-alpine AS builder
WORKDIR /src
COPY peercompute/src/relay-go/go.mod peercompute/src/relay-go/go.sum ./
RUN go mod download
COPY peercompute/src/relay-go/ ./
RUN CGO_ENABLED=0 GOOS=linux GOARCH=amd64 go build -trimpath -ldflags="-s -w" -o /out/relay-go .

FROM gcr.io/distroless/static-debian12:nonroot
COPY --from=builder /out/relay-go /relay-go

ENV PORT=8080 \
    RELAY_LISTEN_HOST=0.0.0.0 \
    RELAY_LISTEN_PORT=8080 \
    RELAY_PUBLIC_PROTOCOL=wss \
    RELAY_PUBLIC_PORT=443 \
    RELAY_PUBSUB_TYPE=gossipsub \
    RELAY_CONTROL_ONLY_MODE=1 \
    RELAY_CIRCUIT_DURATION_SEC=300 \
    RELAY_CIRCUIT_DATA_MB=2 \
    RELAY_MAX_RESERVATIONS_PER_IP=32 \
    RELAY_MAX_RESERVATIONS_PER_ASN=128

EXPOSE 8080
ENTRYPOINT ["/relay-go"]
