#!/usr/bin/env bash
# Se ejecuta en la máquina en cada arranque: instala lo que falte y pone el servidor en marcha.
set -euo pipefail
export PATH="$PATH:/snap/bin"
METADATOS="${METADATOS:-http://metadata.google.internal/computeMetadata/v1/instance/attributes}"
DIR="${DIR:-/opt/minecraft}"

dato() { curl -sf --retry 5 --retry-connrefused -H 'Metadata-Flavor: Google' "$METADATOS/$1"; }

if ! docker compose version >/dev/null 2>&1; then
  export DEBIAN_FRONTEND=noninteractive
  apt-get update
  apt-get install -y docker.io docker-compose-v2
fi
systemctl enable --now docker 2>/dev/null || true

mkdir -p "$DIR/data" "$DIR/copias"
chown 1000:1000 "$DIR/data" "$DIR/copias"
cd "$DIR"
dato fl-compose > compose.yml.nuevo && mv compose.yml.nuevo compose.yml
for s in subir:subir-copias restaurar:restaurar lista:lista-blanca; do
  dato "fl-${s%%:*}" > "${s##*:}.sh.nuevo"
  chmod 755 "${s##*:}.sh.nuevo"
  mv "${s##*:}.sh.nuevo" "${s##*:}.sh"
done

# La contraseña de la consola remota se crea una sola vez y no sale de la máquina.
[ -f rcon.env ] || (umask 077; echo "RCON_PASSWORD=$(od -An -N24 -tx1 /dev/urandom | tr -d ' \n')" > rcon.env)
total_mb=$(awk '/MemTotal/ {print int($2/1024)}' /proc/meminfo)
(
  umask 077
  rm -f .env
  exec > .env
  cat rcon.env
  echo "MEMORIA=$((total_mb * 65 / 100))M"
  echo "BUCKET=$(dato fl-bucket)"
)

echo "*/15 * * * * root $DIR/subir-copias.sh >> /var/log/fiscolauncher-copias.log 2>&1" > /etc/cron.d/fiscolauncher-copias

docker compose pull || true
docker compose up -d
