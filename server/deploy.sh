#!/usr/bin/env bash
# Publica el Worker (reportes + cuentas) en Cloudflare (workers.dev) con la API, sin instalar nada.
# Antes: npm run build:server (genera worker.js).
# Necesita un token de Cloudflare con permisos "Workers Scripts: Edit" y "D1: Read" en CLOUDFLARE_API_TOKEN.
# Los secretos (RESEND_API_KEY, REPORT_TO) se cargan aparte en el panel y se conservan. La base D1 "truco-libre"
# se crea en el panel (o con D1_DATABASE_ID=<id> se usa esa).
set -euo pipefail
cd "$(dirname "$0")"
NAME=truco-libre-reportes
API=https://api.cloudflare.com/client/v4
AUTH=(-H "Authorization: Bearer ${CLOUDFLARE_API_TOKEN:-}")

ACCOUNT=${CLOUDFLARE_ACCOUNT_ID:-$(curl -fsS "${AUTH[@]}" "$API/accounts" | jq -r '.result[0].id')}
echo "Cuenta: $ACCOUNT"

DB_ID=${D1_DATABASE_ID:-$(curl -fsS "${AUTH[@]}" "$API/accounts/$ACCOUNT/d1/database?name=truco-libre" | jq -r '.result[0].uuid // empty')}
[ -n "$DB_ID" ] || { echo "Falta la base D1 'truco-libre' (crearla en el panel)"; exit 1; }
echo "Base D1: $DB_ID"

# DB = cuentas; LIMITER = 3 reportes por minuto por IP (Rate Limiting de Workers).
METADATA='{
  "main_module": "worker.js",
  "compatibility_date": "2026-12-01",
  "keep_bindings": ["secret_text"],
  "bindings": [
    { "type": "d1", "name": "DB", "id": "'"$DB_ID"'" },
    { "type": "ratelimit", "name": "LIMITER", "namespace_id": "1001", "simple": { "limit": 3, "period": 60 } }
  ]
}'
curl -fsS "${AUTH[@]}" -X PUT "$API/accounts/$ACCOUNT/workers/scripts/$NAME" \
  -F "metadata=$METADATA;type=application/json" \
  -F "worker.js=@worker.js;type=application/javascript+module" | jq '{success, errors}'

# Que responda en <nombre>.<subdominio>.workers.dev
curl -fsS "${AUTH[@]}" -X POST "$API/accounts/$ACCOUNT/workers/scripts/$NAME/subdomain" \
  -H 'Content-Type: application/json' -d '{"enabled": true, "previews_enabled": false}' | jq '{success, errors}'
SUB=$(curl -fsS "${AUTH[@]}" "$API/accounts/$ACCOUNT/workers/subdomain" | jq -r '.result.subdomain')
echo "Listo: https://$NAME.$SUB.workers.dev/"
