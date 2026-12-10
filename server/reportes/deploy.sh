#!/usr/bin/env bash
# Publica el Worker de reportes en Cloudflare (workers.dev) con la API, sin instalar nada.
# Necesita un token de Cloudflare con permiso "Workers Scripts: Edit" (plantilla "Edit Cloudflare Workers") en
# CLOUDFLARE_API_TOKEN. Los secretos (RESEND_API_KEY, REPORT_TO) se cargan aparte en el panel y se conservan.
set -euo pipefail
cd "$(dirname "$0")"
NAME=truco-libre-reportes
API=https://api.cloudflare.com/client/v4
AUTH=(-H "Authorization: Bearer ${CLOUDFLARE_API_TOKEN:-}")

ACCOUNT=${CLOUDFLARE_ACCOUNT_ID:-$(curl -fsS "${AUTH[@]}" "$API/accounts" | jq -r '.result[0].id')}
echo "Cuenta: $ACCOUNT"

# Límite: 3 reportes por minuto por IP (Rate Limiting de Workers).
METADATA='{
  "main_module": "worker.js",
  "compatibility_date": "2026-12-01",
  "keep_bindings": ["secret_text"],
  "bindings": [{ "type": "ratelimit", "name": "LIMITER", "namespace_id": "1001", "simple": { "limit": 3, "period": 60 } }]
}'
curl -fsS "${AUTH[@]}" -X PUT "$API/accounts/$ACCOUNT/workers/scripts/$NAME" \
  -F "metadata=$METADATA;type=application/json" \
  -F "worker.js=@worker.js;type=application/javascript+module" | jq '{success, errors}'

# Que responda en <nombre>.<subdominio>.workers.dev
curl -fsS "${AUTH[@]}" -X POST "$API/accounts/$ACCOUNT/workers/scripts/$NAME/subdomain" \
  -H 'Content-Type: application/json' -d '{"enabled": true, "previews_enabled": false}' | jq '{success, errors}'
SUB=$(curl -fsS "${AUTH[@]}" "$API/accounts/$ACCOUNT/workers/subdomain" | jq -r '.result.subdomain')
echo "Listo: https://$NAME.$SUB.workers.dev/"
