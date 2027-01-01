#!/usr/bin/env bash
# Maneja el servidor desde Cloud Shell. Sin argumentos muestra la ayuda.
set -euo pipefail
cd "$(dirname "$0")"

ayuda() {
  cat <<TXT
Uso: ./servidor.sh ORDEN

  estado               si está encendido, su dirección y quién juega
  invitar NOMBRE       deja entrar a un jugador
  expulsar NOMBRE      ya no le deja entrar
  admin NOMBRE         lo hace administrador (solo después de que se registre en el juego)
  consola ORDEN...     manda una orden a Minecraft, por ejemplo: consola say hola
  solicitudes          mods que han pedido los jugadores desde el launcher
  aceptar ID...        instala esos mods, con una copia antes y un reinicio
  rechazar ID [MOTIVO] no se instala, y quien lo pidió ve el motivo
  mods                 mods añadidos y dirección de la lista para los launchers
  importar ARCHIVO     añade de golpe una lista de mods (una línea "mod" o "mod:versión" por mod)
  quitar-mod MOD       retira un mod (sus bloques y objetos desaparecen del mundo)
  registro             últimas líneas del registro del servidor
  reiniciar            reinicia Minecraft
  copia                hace ahora una copia del mundo
  copias               lista las copias guardadas
  descargar            descarga a tu ordenador la copia más reciente
  restaurar ARCHIVO    vuelve a una copia (nombre tal como sale en "copias")
  apagar | encender    apaga o enciende la máquina (apagada casi no gasta crédito)
TXT
}

orden="${1:-}"
[ -n "$orden" ] || { ayuda; exit 0; }
shift

source ./config.sh
ZONA="$(zona_vm)"
[ -n "$ZONA" ] || fallo "no hay ninguna máquina llamada $VM en el proyecto $PROYECTO. Créala con ./crear.sh"

nombre_valido() {
  [[ "${1:-}" =~ ^[A-Za-z0-9_]{3,16}$ ]] || fallo "escribe un nombre de jugador válido (de 3 a 16 letras, números o _)"
}
minecraft() {
  local args
  args="$(printf '%q ' "$@")"
  en_vm "sudo docker exec minecraft rcon-cli $args"
}
ultima_copia() {
  gcloud storage ls "gs://$BUCKET/copias/" | grep '\.tar\.gz$' | sort | tail -n1
}

case "$orden" in
  estado)
    gcloud compute instances describe "$VM" --zone="$ZONA" \
      --format='table[box](status:label=MAQUINA,machineType.basename():label=TIPO,networkInterfaces[0].accessConfigs[0].natIP:label=IP)'
    minecraft list || echo "Minecraft no responde (apagado o arrancando)."
    ;;
  invitar) nombre_valido "${1:-}"; en_vm "sudo /opt/minecraft/lista-blanca.sh invitar $1" ;;
  expulsar)
    nombre_valido "${1:-}"
    minecraft deop "$1" || true
    en_vm "sudo /opt/minecraft/lista-blanca.sh expulsar $1"
    ;;
  admin)
    nombre_valido "${1:-}"
    read -r -p "¿$1 ya se ha registrado con /register dentro del juego? [s/N] " r
    [[ "$r" =~ ^[sS] ]] || fallo "que se registre antes: si no, otra persona podría entrar con su nombre y ser administrador"
    minecraft op "$1"
    ;;
  consola) [ $# -gt 0 ] || fallo "falta la orden"; minecraft "$@" ;;
  solicitudes) en_vm "sudo python3 /opt/minecraft/mods.py solicitudes" ;;
  aceptar|rechazar)
    [ $# -gt 0 ] || fallo "falta la solicitud. Míralas con: ./servidor.sh solicitudes"
    en_vm "sudo python3 /opt/minecraft/mods.py $orden $(printf '%q ' "$@")"
    ;;
  mods) en_vm "sudo python3 /opt/minecraft/mods.py lista; sudo python3 /opt/minecraft/mods.py direccion" ;;
  importar)
    [ -f "${1:-}" ] || fallo "no encuentro el archivo ${1:-}"
    en_vm "sudo python3 /opt/minecraft/mods.py importar" < "$1"
    ;;
  quitar-mod)
    [ $# -gt 0 ] || fallo "falta el mod. Míralos con: ./servidor.sh mods"
    read -r -p "Los bloques y objetos de $1 desaparecerán del mundo. ¿Seguir? [s/N] " r
    [[ "$r" =~ ^[sS] ]] || exit 0
    en_vm "sudo python3 /opt/minecraft/mods.py quitar $(printf '%q' "$1")"
    ;;
  registro) en_vm "sudo docker logs --tail 80 minecraft 2>&1 || sudo journalctl -u google-startup-scripts -n 80 --no-pager" ;;
  reiniciar) en_vm "cd /opt/minecraft && sudo docker compose restart minecraft" ;;
  copia) en_vm "sudo docker exec minecraft-copias backup now && sudo /opt/minecraft/subir-copias.sh ahora" ;;
  copias) gcloud storage ls -l "gs://$BUCKET/copias/" ;;
  descargar)
    ultima="$(ultima_copia)" || true
    [ -n "$ultima" ] || fallo "todavía no hay copias. Haz una con: ./servidor.sh copia"
    gcloud storage cp "$ultima" "$HOME/"
    if command -v cloudshell >/dev/null; then
      cloudshell download "$HOME/$(basename "$ultima")"
    else
      echo "Guardada en $HOME/$(basename "$ultima")"
    fi
    ;;
  restaurar)
    archivo="$(basename "${1:-}")"
    [[ "$archivo" =~ ^[A-Za-z0-9._-]+\.tar\.gz$ ]] || fallo "escribe el nombre de una copia. Las tienes con: ./servidor.sh copias"
    read -r -p "El mundo volverá a la copia $archivo. El actual se guarda aparte. ¿Seguir? [s/N] " r
    [[ "$r" =~ ^[sS] ]] || exit 0
    en_vm "sudo /opt/minecraft/restaurar.sh $archivo"
    ;;
  apagar) gcloud compute instances stop "$VM" --zone="$ZONA" ;;
  encender) gcloud compute instances start "$VM" --zone="$ZONA" ;;
  *) ayuda; exit 1 ;;
esac
