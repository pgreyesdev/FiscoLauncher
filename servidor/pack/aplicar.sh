#!/usr/bin/env bash
# Copia al servidor los ajustes de los mods y la plaza del spawn. No instala mods ni toca lo construido.
set -euo pipefail
cd "$(dirname "$0")"
source ../config.sh
ZONA="$(zona_vm)"
[ -n "$ZONA" ] || fallo "no hay ninguna máquina llamada $VM en el proyecto $PROYECTO"

read -r -p "Se guarda una copia, se cambian los ajustes de los mods y se reinicia Minecraft. ¿Seguir? [s/N] " r
[[ "$r" =~ ^[sS] ]] || exit 0

echo "==> Copia de seguridad"
en_vm "sudo docker exec minecraft-copias backup now"

echo "==> Ajustes"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp/world/serverconfig" "$tmp/world/datapacks"
cp -r data/config data/kubejs "$tmp/"
cp data/serverconfig/*.toml "$tmp/world/serverconfig/"
cp -r datapack/fisco "$tmp/world/datapacks/"
# Minecraft se para antes de copiar, porque al apagarse vuelve a escribir algunos de estos archivos.
# Pase lo que pase con la copia, se vuelve a encender.
tar -C "$tmp" --owner=1000 --group=1000 -cz . | en_vm "cd /opt/minecraft && cat > /tmp/pack.tgz \
  && sudo docker compose stop minecraft && { sudo tar -xzf /tmp/pack.tgz --no-overwrite-dir -C data; e=\$?; \
  sudo docker compose start minecraft; rm -f /tmp/pack.tgz; exit \$e; }"
echo "Hecho. Minecraft tarda un par de minutos en volver."
