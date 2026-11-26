#!/usr/bin/env bash
set -euo pipefail

# Deploy scale-to-zero Cloud Run WSS signaling failover for PeerCompute / eXoPute.
# Costs $0.00/mo idle (min-instances=0). Always enforces control-only signaling mode
# and hard max-instances cap to prevent runaway GCP egress charges.

PROJECT_ID="${GCP_PROJECT_ID:?Set GCP_PROJECT_ID}"
REGION="${GCP_REGION:-us-central1}"
SERVICE_NAME="${CLOUD_RUN_SERVICE:-exopute-relay-failover}"
IMAGE="${CLOUD_RUN_IMAGE:-gcr.io/${PROJECT_ID}/${SERVICE_NAME}:latest}"
MAX_INSTANCES="${CLOUD_RUN_MAX_INSTANCES:-1}"
CONCURRENCY="${CLOUD_RUN_CONCURRENCY:-1000}"
CPU="${CLOUD_RUN_CPU:-2}"
MEMORY="${CLOUD_RUN_MEMORY:-2Gi}"
IDENTITY_SECRET="${CLOUD_RUN_IDENTITY_SECRET:-}"
PUBLIC_HOST="${RELAY_PUBLIC_HOST:-}"

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"

echo "[cloud-run-failover] Building image ${IMAGE} from ${repo_root}..."
gcloud builds submit "${repo_root}" \
  --project="${PROJECT_ID}" \
  --config=/dev/stdin <<EOF
steps:
  - name: 'gcr.io/cloud-builders/docker'
    args: ['build', '-f', 'deploy/cloud-run-relay/Dockerfile', '-t', '${IMAGE}', '.']
images:
  - '${IMAGE}'
EOF

deploy_args=(
  run deploy "${SERVICE_NAME}"
  --project="${PROJECT_ID}"
  --region="${REGION}"
  --image="${IMAGE}"
  --platform=managed
  --allow-unauthenticated
  --min-instances=0
  --max-instances="${MAX_INSTANCES}"
  --concurrency="${CONCURRENCY}"
  --cpu="${CPU}"
  --memory="${MEMORY}"
  --timeout=3600
  --session-affinity
  --port=8080
  --set-env-vars="RELAY_LISTEN_HOST=0.0.0.0,RELAY_LISTEN_PORT=8080,RELAY_PUBLIC_PROTOCOL=wss,RELAY_PUBLIC_PORT=443,RELAY_CONTROL_ONLY_MODE=1,RELAY_CIRCUIT_DURATION_SEC=300,RELAY_CIRCUIT_DATA_MB=2${PUBLIC_HOST:+,RELAY_PUBLIC_HOST=${PUBLIC_HOST}}"
)

if [[ -n "${IDENTITY_SECRET}" ]]; then
  deploy_args+=(
    --set-secrets="/secrets/relay-peer-id.json=${IDENTITY_SECRET}:latest"
    --set-env-vars="RELAY_IDENTITY_FILE=/secrets/relay-peer-id.json"
  )
fi

echo "[cloud-run-failover] Deploying ${SERVICE_NAME} (min=0, max=${MAX_INSTANCES}, timeout=3600s)..."
gcloud "${deploy_args[@]}"
echo "[cloud-run-failover] Done. Remember to configure a GCP billing alert budget on ${PROJECT_ID}."
