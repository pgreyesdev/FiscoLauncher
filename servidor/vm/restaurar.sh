#!/usr/bin/env bash
# Vuelve a una copia. Lo que había se guarda en data.antes-FECHA.
set -euo pipefail
export PATH="$PATH:/snap/bin"
cd "$(dirname "$0")"
archivo="$(basename "$1")"
BUCKET="$(sed -n 's/^BUCKET=//p' .env)"
tgz="copias/$archivo"
if [ ! -f "$tgz" ]; then
  tgz="$(mktemp --suffix=.tar.gz)"
  trap 'rm -f "$tgz"' EXIT
  gcloud storage cp "gs://$BUCKET/copias/$archivo" "$tgz"
fi
rm -rf data.nueva
mkdir data.nueva
# Se extrae antes de parar nada: si la copia está dañada, el servidor sigue como estaba.
tar -xzf "$tgz" -C data.nueva
chown -R 1000:1000 data.nueva

exec 9> .cambios.lock
flock 9
docker compose down
antes="data.antes-$(date +%Y%m%d-%H%M%S)"
mv data "$antes"
mv data.nueva data
docker compose up -d minecraft
echo "Copia restaurada. Lo anterior está en $PWD/$antes. Minecraft tarda un par de minutos en arrancar."
docker compose up -d
