#!/usr/bin/env bash
# Copia al servidor los ajustes de los mods y los mercaderes. Con --mundo-nuevo, además empieza un mundo
# nuevo con el pueblo del spawn; el actual se guarda aparte.
set -euo pipefail
cd "$(dirname "$0")"
source ../config.sh
case "${1:-}" in
  "") modo=ajustes ;;
  --mundo-nuevo) modo=mundo-nuevo ;;
  *) fallo "uso: ./pack/aplicar.sh [--mundo-nuevo]" ;;
esac
ZONA="$(zona_vm)"
[ -n "$ZONA" ] || fallo "no hay ninguna máquina llamada $VM en el proyecto $PROYECTO"

if [ "$modo" = mundo-nuevo ]; then
  echo "Se empieza un mundo nuevo: construcciones, inventarios y facciones se quedan en el actual,"
  echo "que se guarda aparte. Los jugadores invitados y sus contraseñas se mantienen."
  read -r -p "Escribe MUNDO NUEVO para seguir: " r
  [ "$r" = "MUNDO NUEVO" ] || { echo "No se ha cambiado nada."; exit 0; }
else
  read -r -p "Se guarda una copia, se cambian los ajustes de los mods y se reinicia Minecraft. ¿Seguir? [s/N] " r
  [[ "$r" =~ ^[sS] ]] || exit 0
fi

tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp/archivos/world/serverconfig" "$tmp/archivos/world/datapacks"
cp -r data/config data/kubejs "$tmp/archivos/"
cp data/serverconfig/*.toml "$tmp/archivos/world/serverconfig/"
cp -r datapack/fisco "$tmp/archivos/world/datapacks/"
cp instalar.sh minerales.py "$tmp/"
tar -C "$tmp" -cz . | en_vm "t=\$(mktemp -d) && tar -xz -C \$t && { sudo bash \$t/instalar.sh $modo; e=\$?; rm -rf \$t; exit \$e; }"
