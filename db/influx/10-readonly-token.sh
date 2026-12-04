#!/bin/sh
set -eu

ORG="${DOCKER_INFLUXDB_INIT_ORG:-ufrrj}"
BUCKET="${DOCKER_INFLUXDB_INIT_BUCKET:-horticultura}"
TOKEN_OUTPUT_DIR="${INFLUXDB_READ_TOKEN_DIR:-/tokens}"
TOKEN_OUTPUT_FILE="${TOKEN_OUTPUT_DIR}/read-token"

mkdir -p "$TOKEN_OUTPUT_DIR"

BUCKET_ID="$(influx bucket list --org "$ORG" --name "$BUCKET" --hide-headers | awk 'NR==1 { print $1 }')"

if [ -z "$BUCKET_ID" ]; then
  echo "Failed to resolve bucket ID for '${BUCKET}' in org '${ORG}'." >&2
  exit 1
fi

AUTH_JSON="$(influx auth create \
  --org "$ORG" \
  --read-bucket "$BUCKET_ID" \
  --description "readings-service-readonly" \
  --json)"

READ_TOKEN="$(printf '%s\n' "$AUTH_JSON" | sed -n 's/.*"token"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' | head -n 1)"

if [ -z "$READ_TOKEN" ]; then
  echo "Failed to extract read-only token from InfluxDB CLI output." >&2
  exit 1
fi

printf '%s' "$READ_TOKEN" > "$TOKEN_OUTPUT_FILE"
chmod 0644 "$TOKEN_OUTPUT_FILE"

echo "Read-only InfluxDB token provisioned for bucket '${BUCKET}' at '${TOKEN_OUTPUT_FILE}'."
