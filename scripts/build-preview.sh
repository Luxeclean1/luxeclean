#!/usr/bin/env bash
# Gera a prévia estática (sem servidor) para o artifact do Claude. As rotas /api ficam de fora.
set -euo pipefail
cd "$(dirname "$0")/.."
mv app/api /tmp/luxeclean-api.bak
trap 'mv /tmp/luxeclean-api.bak app/api' EXIT
rm -rf out
STATIC_EXPORT=1 NEXT_PUBLIC_HASH_ROUTER=1 NEXT_TELEMETRY_DISABLED=1 npx next build
