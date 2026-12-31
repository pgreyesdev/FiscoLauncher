#!/usr/bin/env bash
# Añade o quita un jugador de la lista blanca: lista-blanca.sh invitar|expulsar NOMBRE
# "whitelist add" no sirve sin cuentas de Minecraft: pasa el nombre a minúsculas, calcula
# otro UUID y el jugador no puede entrar. Aquí se calcula igual que en el launcher (src/core/auth.ts).
set -euo pipefail
cd "$(dirname "$0")"
python3 - "$1" "$2" <<'PY'
import hashlib, json, os, sys, uuid

accion, nombre = sys.argv[1:3]
ruta = "data/whitelist.json"
lista = []
if os.path.exists(ruta) and os.path.getsize(ruta):
    with open(ruta) as f:
        lista = json.load(f)
if accion == "expulsar":
    quedan = [j for j in lista if j["name"].lower() != nombre.lower()]
    if len(quedan) == len(lista):
        sys.exit(f"{nombre} no estaba en la lista")
    lista = quedan
elif any(j["name"].lower() == nombre.lower() for j in lista):
    sys.exit(f"{nombre} ya estaba en la lista (o alguien con el mismo nombre y otras mayúsculas)")
else:
    ident = uuid.UUID(bytes=hashlib.md5(f"OfflinePlayer:{nombre}".encode()).digest(), version=3)
    lista.append({"uuid": str(ident), "name": nombre})
with open(ruta + ".nuevo", "w") as f:
    json.dump(lista, f, indent=2)
os.chown(ruta + ".nuevo", 1000, 1000)
os.replace(ruta + ".nuevo", ruta)
PY
docker exec minecraft rcon-cli whitelist reload
docker exec minecraft rcon-cli whitelist list
