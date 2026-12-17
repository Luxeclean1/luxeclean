#!/usr/bin/env bash
# LuxeClean — instalação/atualização no VPS (Ubuntu). Rode como root:
#   curl -fsSL https://raw.githubusercontent.com/Luxeclean1/luxeclean/main/deploy/install.sh | bash
# Não mexe em nada que já está no servidor: tudo fica em /opt/luxeclean e em contêineres próprios.
set -euo pipefail
REPO="https://github.com/Luxeclean1/luxeclean.git"
DIR=/opt/luxeclean
say() { printf '\n\033[1;32m==> %s\033[0m\n' "$*"; }

[ "$(id -u)" = 0 ] || { echo "Rode como root."; exit 1; }

if ! command -v docker >/dev/null 2>&1; then
  say "Instalando o Docker (não existe neste servidor)"
  curl -fsSL https://get.docker.com | sh
fi
docker compose version >/dev/null 2>&1 || { apt-get update -y && apt-get install -y docker-compose-plugin; }
command -v git >/dev/null 2>&1 || { apt-get update -y && apt-get install -y git; }

if [ -d "$DIR/.git" ]; then
  say "Atualizando o código"
  git -C "$DIR" pull --ff-only
else
  say "Baixando o código"
  git clone "$REPO" "$DIR"
fi
cd "$DIR"

if [ ! -f .env ]; then
  say "Criando as senhas do servidor (.env)"
  rnd() { openssl rand -hex "$1"; }
  PORT=8080
  while ss -ltn "( sport = :$PORT )" | grep -q ":$PORT"; do PORT=$((PORT+1)); done
  ADMIN_PASSWORD=$(openssl rand -base64 12 | tr -d '/+=' | cut -c1-12)
  cat > .env <<ENV
APP_PORT=$PORT
ADMIN_PASSWORD=$ADMIN_PASSWORD
SESSION_SECRET=$(rnd 32)
POSTGRES_PASSWORD=$(rnd 24)
EVOLUTION_API_KEY=$(rnd 24)
WEBHOOK_TOKEN=$(rnd 24)
EVOLUTION_INSTANCE=luxeclean
COOKIE_SECURE=false
ENV
  chmod 600 .env
  NEW=1
fi
set -a; . ./.env; set +a

if command -v ufw >/dev/null 2>&1 && ufw status | grep -q "Status: active"; then
  ufw allow "$APP_PORT"/tcp >/dev/null || true
fi

say "Montando e ligando (a primeira vez leva alguns minutos)"
docker compose up -d --build

IP=$(curl -fsS https://api.ipify.org || hostname -I | awk '{print $1}')
say "Pronto!"
echo "  Endereço:  http://$IP:$APP_PORT"
if [ "${NEW:-0}" = 1 ]; then
  echo "  Senha:     $ADMIN_PASSWORD   (guarde! Para ver de novo: grep ADMIN_PASSWORD $DIR/.env)"
fi
echo "  Depois: Ajustes → salve seu WhatsApp → Conectar pelo QR code (com o celular REMETENTE)."
