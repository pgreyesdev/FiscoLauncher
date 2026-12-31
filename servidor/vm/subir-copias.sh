#!/usr/bin/env bash
# Sube al bucket las copias nuevas. Con "ahora" sube también las recién hechas.
set -euo pipefail
export PATH="$PATH:/snap/bin"
cd "$(dirname "$0")"
BUCKET="$(sed -n 's/^BUCKET=//p' .env)"
exec 9> .subida.lock
flock 9

# Sin "ahora" se saltan las de hace menos de 10 minutos, que pueden estar a medio escribir.
edad=(-mmin +10)
[ "${1:-}" != ahora ] || edad=()
while read -r f; do
  [ ! -e "copias/$f.subida" ] || continue
  gcloud storage cp --no-clobber "copias/$f" "gs://$BUCKET/copias/$f" < /dev/null
  touch "copias/$f.subida"
done < <(find copias -maxdepth 1 -name '*.tar.gz' "${edad[@]}" -printf '%f\n' | sort)

for m in copias/*.subida; do
  [ -e "${m%.subida}" ] || rm -f "$m"
done
