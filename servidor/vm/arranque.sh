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

mkdir -p "$DIR/data/fiscolauncher" "$DIR/copias" "$DIR/mods/config" "$DIR/mods/cola"
chown 1000:1000 "$DIR/data" "$DIR/copias"
chown 1001:1001 "$DIR/mods/cola"
cd "$DIR"
dato fl-compose > compose.yml.nuevo && mv compose.yml.nuevo compose.yml
for s in subir:subir-copias restaurar:restaurar lista:lista-blanca; do
  dato "fl-${s%%:*}" > "${s##*:}.sh.nuevo"
  chmod 755 "${s##*:}.sh.nuevo"
  mv "${s##*:}.sh.nuevo" "${s##*:}.sh"
done

for f in fl-mods:mods.py fl-mods-web:mods-web.js; do
  dato "${f%%:*}" > "${f##*:}.nuevo"
  chmod 644 "${f##*:}.nuevo"
  mv "${f##*:}.nuevo" "${f##*:}"
done

# El servicio de mods no tiene dominio, así que usa un certificado propio. Los launchers comprueban su
# huella, que va en la dirección de la lista y en los códigos: si se borra, hay que repartirlos otra vez.
if [ ! -f mods/config/huella ]; then
  openssl req -x509 -newkey ec -pkeyopt ec_paramgen_curve:prime256v1 -nodes -days 7300 \
    -subj /CN=fiscolauncher -keyout mods/config/key.pem -out mods/config/cert.pem 2>/dev/null
  chown root:1001 mods/config/key.pem
  chmod 640 mods/config/key.pem
  openssl x509 -in mods/config/cert.pem -outform DER | sha256sum | cut -d' ' -f1 > mods/config/huella
fi
dato fl-ip > mods/config/ip.nuevo && mv mods/config/ip.nuevo mods/config/ip

# Los códigos para añadir mods sin permiso ya no existen: ahora se solicitan.
rm -f mods/config/claves.json

cat > /etc/systemd/system/fiscolauncher-mods.service <<TXT
[Unit]
Description=Instala los mods aceptados
After=docker.service
[Service]
Type=oneshot
ExecStart=/usr/bin/python3 $DIR/mods.py aplicar
TXT
cat > /etc/systemd/system/fiscolauncher-mods.path <<TXT
[Unit]
Description=Espera mods aceptados
[Path]
PathExists=$DIR/mods/peticion.json
[Install]
WantedBy=multi-user.target
TXT
cat > /etc/systemd/system/fiscolauncher-solicitudes.service <<TXT
[Unit]
Description=Busca solicitudes de mods aceptadas
After=docker.service
[Service]
Type=oneshot
ExecStart=/usr/bin/python3 $DIR/mods.py vigilar
TXT
cat > /etc/systemd/system/fiscolauncher-solicitudes.timer <<TXT
[Unit]
Description=Busca solicitudes de mods aceptadas cada dos minutos
[Timer]
OnActiveSec=10s
OnUnitInactiveSec=2min
AccuracySec=5s
[Install]
WantedBy=timers.target
TXT
systemctl daemon-reload
systemctl enable fiscolauncher-mods.path fiscolauncher-solicitudes.timer
systemctl restart fiscolauncher-mods.path fiscolauncher-solicitudes.timer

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
# Si se están añadiendo mods, espera a que termine.
exec 9> .cambios.lock
flock 9
docker compose up -d
# El código del servicio de mods puede haber cambiado, y eso Compose no lo ve.
docker compose up -d --force-recreate --no-deps mods
