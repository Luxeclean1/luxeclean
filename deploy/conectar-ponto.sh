#!/usr/bin/env bash
# Liga o LuxeClean ao sistema de ponto (somente leitura). Pode rodar de novo sem problema.
set -euo pipefail
cd "$(dirname "$0")/.."
DB=${PONTO_DB_CONTAINER:-luxeclean-ponto-db-1}
docker inspect "$DB" >/dev/null
umask 077
SENHA=$(openssl rand -hex 24)
{ printf "\\\\set senha '%s'\n" "$SENHA"; cat deploy/ponto-leitura.sql; } |
  docker exec -i "$DB" sh -c 'PGPASSWORD="$POSTGRES_PASSWORD" psql -q -h 127.0.0.1 -U postgres -d "${POSTGRES_DB:-postgres}"'
BANCO=$(docker exec "$DB" sh -c 'echo "${POSTGRES_DB:-postgres}"')
sed -i '/^PONTO_DATABASE_URL=/d; /^COMPOSE_FILE=/d' .env
[ -z "$(tail -c1 .env)" ] || echo >> .env
printf 'PONTO_DATABASE_URL=postgresql://luxeclean_leitura:%s@ponto-leitura:5432/%s\n' "$SENHA" "$BANCO" >> .env
echo 'COMPOSE_FILE=docker-compose.yml:docker-compose.ponto.yml' >> .env
chmod 600 .env
echo "Ponto conectado (somente leitura)."
