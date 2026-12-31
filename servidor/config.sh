# shellcheck shell=bash disable=SC2034
# Valores comunes de crear.sh y servidor.sh. Se pueden cambiar antes de crear el servidor.
REGION="${REGION:-europe-southwest1}"   # Madrid
VM="${VM:-fiscolauncher}"
DISCO_GB="${DISCO_GB:-50}"
DIAS_COPIAS="${DIAS_COPIAS:-14}"        # días que se guardan las copias en el bucket
# Se prueban en este orden: la cuota de la prueba gratuita puede no permitir la primera.
TIPOS="${TIPOS:-c2d-standard-4 n2d-standard-4 n2-standard-4 e2-standard-4}"

fallo() { echo "ERROR: $*" >&2; exit 1; }

PROYECTO="${PROYECTO:-$(gcloud config get-value project 2>/dev/null)}"
if [ -z "$PROYECTO" ] || [ "$PROYECTO" = "(unset)" ]; then
  mapfile -t _proyectos < <(gcloud projects list --filter='lifecycleState=ACTIVE' --format='value(projectId)')
  if [ "${#_proyectos[@]}" -eq 1 ]; then
    PROYECTO="${_proyectos[0]}"
  else
    printf 'Proyectos de tu cuenta:\n' >&2
    printf '  %s\n' "${_proyectos[@]}" >&2
    fallo "elige uno con: gcloud config set project ID_DEL_PROYECTO  y vuelve a ejecutar el comando"
  fi
fi
export CLOUDSDK_CORE_PROJECT="$PROYECTO"
BUCKET="fiscolauncher-copias-${PROYECTO//[:.]/-}"

zona_vm() {
  gcloud compute instances list --filter="name=$VM" --format='value(zone.basename())' | head -n1
}

# Ejecuta un comando en la máquina. La conexión va por IAP: el puerto 22 no está abierto a internet.
en_vm() {
  gcloud compute ssh "$VM" --zone="$ZONA" --tunnel-through-iap --quiet --command="$1" 2> >(grep -v -i -E 'numpy|increasing_the_tcp|^$' >&2)
}
