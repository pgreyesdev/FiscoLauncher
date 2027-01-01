#!/usr/bin/env bash
# Crea en Google Cloud todo lo que necesita el servidor. Se ejecuta desde Cloud Shell.
# Se puede repetir sin peligro: lo que ya existe se conserva.
set -euo pipefail
cd "$(dirname "$0")"
source ./config.sh

RED=fiscolauncher
IP_NOMBRE=fiscolauncher-ip
CUENTA="fiscolauncher-vm@${PROYECTO}.iam.gserviceaccount.com"

existe() { "$@" >/dev/null 2>&1; }

FICHEROS_VM="startup-script=vm/arranque.sh,fl-compose=vm/compose.yml,fl-subir=vm/subir-copias.sh,fl-restaurar=vm/restaurar.sh,fl-lista=vm/lista-blanca.sh,fl-mods=vm/mods.py,fl-mods-web=vm/mods-web.js"

[ "$(gcloud billing projects describe "$PROYECTO" --format='value(billingEnabled)')" = "True" ] ||
  fallo "el proyecto $PROYECTO no tiene la facturación activada: https://console.cloud.google.com/billing/linkedaccount?project=$PROYECTO"

cat <<TXT
Proyecto: $PROYECTO
Se creará una máquina de 4 núcleos y 16 GB en $REGION, con disco de $DISCO_GB GB e IP fija.
Gasta unos 165 \$ al mes del crédito de la prueba mientras esté encendida.
TXT
if [ "${1:-}" != "--si" ]; then
  read -r -p "¿Crear el servidor? [s/N] " r
  [[ "$r" =~ ^[sS] ]] || { echo "No se ha creado nada."; exit 0; }
fi

echo "==> Activando los servicios de Google Cloud (puede tardar un par de minutos)"
gcloud services enable compute.googleapis.com iap.googleapis.com iam.googleapis.com storage.googleapis.com

echo "==> Red: abiertos a internet solo los puertos del juego, del chat de voz y del servicio de mods"
existe gcloud compute networks describe "$RED" ||
  gcloud compute networks create "$RED" --subnet-mode=custom
existe gcloud compute networks subnets describe "$RED" --region="$REGION" ||
  gcloud compute networks subnets create "$RED" --network="$RED" --region="$REGION" --range=10.10.0.0/24
existe gcloud compute firewall-rules describe fiscolauncher-juego ||
  gcloud compute firewall-rules create fiscolauncher-juego --network="$RED" --allow=tcp:25565 --source-ranges=0.0.0.0/0
existe gcloud compute firewall-rules describe fiscolauncher-voz ||
  gcloud compute firewall-rules create fiscolauncher-voz --network="$RED" --allow=udp:24454 --source-ranges=0.0.0.0/0
existe gcloud compute firewall-rules describe fiscolauncher-mods ||
  gcloud compute firewall-rules create fiscolauncher-mods --network="$RED" --allow=tcp:8443 --source-ranges=0.0.0.0/0
# 35.235.240.0/20 son las direcciones del túnel de Google (IAP), que exige tu cuenta.
existe gcloud compute firewall-rules describe fiscolauncher-ssh ||
  gcloud compute firewall-rules create fiscolauncher-ssh --network="$RED" --allow=tcp:22 --source-ranges=35.235.240.0/20
existe gcloud compute addresses describe "$IP_NOMBRE" --region="$REGION" ||
  gcloud compute addresses create "$IP_NOMBRE" --region="$REGION"
IP="$(gcloud compute addresses describe "$IP_NOMBRE" --region="$REGION" --format='value(address)')"

echo "==> Bucket para las copias del mundo"
if ! existe gcloud storage buckets describe "gs://$BUCKET"; then
  gcloud storage buckets create "gs://$BUCKET" --location="$REGION" \
    --uniform-bucket-level-access --public-access-prevention
fi
caducidad="$(mktemp)"
echo "{\"rule\":[{\"action\":{\"type\":\"Delete\"},\"condition\":{\"age\":$DIAS_COPIAS}}]}" > "$caducidad"
gcloud storage buckets update "gs://$BUCKET" --lifecycle-file="$caducidad"
rm -f "$caducidad"

existe gcloud iam service-accounts describe "$CUENTA" ||
  gcloud iam service-accounts create fiscolauncher-vm --display-name="Servidor de Minecraft"
# La máquina puede añadir y leer copias, pero no borrarlas ni tocar nada más del proyecto.
for rol in roles/storage.objectCreator roles/storage.objectViewer; do
  for intento in 1 2 3 4 5 6; do
    # Una cuenta recién creada tarda unos segundos en poder recibir permisos.
    if gcloud storage buckets add-iam-policy-binding "gs://$BUCKET" \
      --member="serviceAccount:$CUENTA" --role="$rol" >/dev/null; then break; fi
    [ "$intento" -lt 6 ] || fallo "no se pudo dar a la máquina permiso para guardar copias"
    sleep 10
  done
done

ZONA="$(zona_vm)"
if [ -n "$ZONA" ]; then
  echo "==> La máquina ya existe: se actualiza su configuración"
  gcloud compute instances add-metadata "$VM" --zone="$ZONA" --metadata="fl-ip=$IP" --metadata-from-file="$FICHEROS_VM"
  if [ "$(gcloud compute instances describe "$VM" --zone="$ZONA" --format='value(status)')" = RUNNING ]; then
    en_vm "sudo google_metadata_script_runner startup"
  else
    gcloud compute instances start "$VM" --zone="$ZONA"
  fi
else
  errores="$(mktemp)"
  for tipo in $TIPOS; do
    for zona in $(gcloud compute machine-types list --filter="name=$tipo AND zone~^$REGION" --format='value(zone)'); do
      echo "==> Creando la máquina ($tipo en $zona)"
      if gcloud compute instances create "$VM" --zone="$zona" --machine-type="$tipo" \
        --image-family=ubuntu-2404-lts-amd64 --image-project=ubuntu-os-cloud \
        --boot-disk-size="${DISCO_GB}GB" --boot-disk-type=pd-balanced --no-boot-disk-auto-delete \
        --subnet="$RED" --address="$IP" --deletion-protection \
        --service-account="$CUENTA" --scopes=cloud-platform \
        --metadata="fl-bucket=$BUCKET,fl-ip=$IP" --metadata-from-file="$FICHEROS_VM" 2> "$errores"; then
        ZONA="$zona"
        break 2
      fi
      if grep -q -i 'quota' "$errores"; then
        echo "    La cuota de la cuenta no permite $tipo, pruebo con el siguiente tipo."
        break
      elif grep -q -i -E 'RESOURCE_POOL_EXHAUSTED|does not have enough resources|stockout|not available' "$errores"; then
        echo "    No quedan máquinas $tipo libres en $zona, pruebo otra zona."
      else
        cat "$errores" >&2
        fallo "no se pudo crear la máquina"
      fi
    done
  done
  if [ -z "$ZONA" ]; then
    cat "$errores" >&2
    fallo "ningún tipo de máquina está disponible en $REGION para tu cuenta"
  fi
  rm -f "$errores"
  [ "$tipo" = c2d-standard-4 ] || echo "    Aviso: es una $tipo, algo más lenta que la prevista y con otro precio."
fi

echo "==> Instalando Minecraft y NeoForge en la máquina (entre 5 y 10 minutos)"
for _ in $(seq 60); do
  estado="$(en_vm "sudo docker inspect -f '{{.State.Health.Status}}' minecraft" 2>/dev/null || true)"
  if [ "$estado" = healthy ]; then
    cat <<TXT

Servidor listo. Dirección: $IP:25565
Lista de mods, para los launchers: $(en_vm "sudo python3 /opt/minecraft/mods.py direccion")

Si es la primera vez, falta que puedas entrar tú. Con tu nombre de jugador:
  ./servidor.sh invitar TuNombre
Entra al juego, regístrate con /register y después hazte administrador:
  ./servidor.sh admin TuNombre
TXT
    exit 0
  fi
  sleep 15
done
echo "La máquina está creada pero Minecraft aún no responde. Mira qué pasa con: ./servidor.sh registro" >&2
exit 1
