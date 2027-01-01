#!/usr/bin/env bash
# Se ejecuta en la máquina, lanzado por aplicar.sh. Uso: instalar.sh ajustes|mundo-nuevo
set -euo pipefail
modo="$1"
archivos="$(cd "$(dirname "$0")" && pwd)/archivos"
cd "${DIR:-/opt/minecraft}"

# El pueblo es uno natural: sale siempre en el mismo sitio con esta semilla y la versión de
# epic-structures-villages de mods.txt. Las coordenadas de spawn.mcfunction dependen de las dos.
SEMILLA=20270101
PUEBLO="2735 -790 2905 -635"   # zona protegida: x z de una esquina y x z de la otra

error() { echo "ERROR: $*" >&2; exit 1; }
# La orden va en un solo argumento: si no, rcon-cli toma los números negativos por opciones.
consola() { timeout 120 docker exec minecraft rcon-cli "$1" 2>/dev/null || true; }
# Repite una orden hasta que responda lo que se espera.
esperar() { # segundos, respuesta, orden
  local fin=$((SECONDS + $1))
  until [[ "$(consola "$3")" == *"$2"* ]]; do
    [ "$SECONDS" -lt "$fin" ] || return 1
    sleep 5
  done
}

exec 9> .cambios.lock
flock 9

if [ "$modo" = mundo-nuevo ]; then
  compgen -G "data/mods/epic-structures-villages*.jar" > /dev/null \
    || error "faltan los mods. Instálalos antes con: ./servidor.sh importar pack/mods.txt"
fi

echo "==> Copia de seguridad"
docker exec minecraft-copias backup now

echo "==> Ajustes"
antes=""
# Pase lo que pase, Minecraft se vuelve a encender, y si algo falla a medias vuelve el mundo de antes.
al_salir() {
  local e=$?
  trap - EXIT
  if [ "$e" -ne 0 ] && [ -n "$antes" ] && [ -d "$antes" ]; then
    rm -rf data/world
    mv "$antes" data/world
    echo "Se ha dejado el mundo que había." >&2
  fi
  docker compose start minecraft || e=1
  exit "$e"
}
trap al_salir EXIT
# Minecraft se para antes de copiar, porque al apagarse vuelve a escribir algunos de estos archivos.
docker compose stop minecraft

if [ "$modo" = mundo-nuevo ]; then
  aparte="mundo.antes-$(date +%Y%m%d-%H%M%S)"
  mv data/world "$aparte"
  antes="$aparte"
  mkdir -p data/world/serverconfig
  # Las contraseñas de los jugadores están dentro del mundo.
  if [ -d "$antes/serverconfig/easylogin" ]; then
    cp -a "$antes/serverconfig/easylogin" data/world/serverconfig/
  fi
  sed -i '/^level-seed=/d' data/server.properties
  echo "level-seed=$SEMILLA" >> data/server.properties
fi
cp -r "$archivos/." data/
python3 -I "$archivos/../minerales.py" data data/world
chown -R 1000:1000 data/world data/config data/kubejs data/server.properties
trap - EXIT
docker compose start minecraft

if [ "$modo" = ajustes ]; then
  echo "Hecho. Minecraft tarda un par de minutos en volver."
  exit 0
fi

echo "==> Creando el mundo (unos minutos)"
volver="El mundo anterior está en $PWD/$antes"
esperar 900 "players online" "list" || error "Minecraft no responde. Mira ./servidor.sh registro. $volver"
echo "==> Preparando el pueblo"
consola "forceload add 2800 -704 2831 -689" > /dev/null
esperar 180 "passed" "execute if block 2818 69 -697 minecraft:dirt_path" \
  || error "el pueblo no ha salido donde se esperaba. $volver"
consola "function fisco:spawn" > /dev/null
esperar 30 "count: 8" "execute if entity @e[type=minecraft:villager,tag=fisco_mercader]" \
  || error "no se han podido colocar los mercaderes. $volver"
[[ "$(consola "oclaims server claim in minecraft:overworld $PUEBLO")" == *"Began claiming"* ]] \
  || error "no se ha podido proteger el pueblo. $volver"
consola "forceload remove 2800 -704 2831 -689" > /dev/null
echo "Hecho. Ya se puede entrar: se aparece en el mercado del pueblo."
echo "$volver. Cuando no lo quieras, se puede borrar."
