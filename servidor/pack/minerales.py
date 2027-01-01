#!/usr/bin/env python3
"""Cambia de sitio los minerales respecto a lo que dice la semilla. Lo lanza instalar.sh en la máquina.

La semilla del mundo está a la vista en este repositorio, y con ella hay programas que calculan dónde está
cada diamante sin mirar el mapa. Este paquete de datos hace que cada mineral gaste antes unos cuantos
números al azar, así que sale en otros sitios. Cuántos gasta se decide aquí y no sale de la máquina.
La cantidad de mineral no cambia, y solo afecta al terreno que se genere a partir de ahora.

  minerales.py DATA MUNDO     (carpetas del servidor y del mundo)
"""
import glob, io, json, os, re, secrets, sys, zipfile

data, mundo = sys.argv[1:]
destino = os.path.join(mundo, "datapacks", "minerales")
RUTA = re.compile(r"data/[a-z0-9_.-]+/worldgen/placed_feature/(?:[a-z0-9_./-]*/)?(?:ore|[a-z0-9_]+_ore)_?[a-z0-9_]*\.json")


def buscar(archivo, nivel=0):
    with zipfile.ZipFile(archivo) as z:
        for n in z.namelist():
            if RUTA.fullmatch(n):
                yield n, json.loads(z.read(n))
            elif n.endswith(".jar") and n.startswith("META-INF/") and nivel < 1:
                yield from buscar(io.BytesIO(z.read(n)), nivel + 1)


if os.path.exists(os.path.join(destino, "pack.mcmeta")):
    sys.exit()  # si cambiara en cada instalación, el terreno nuevo no seguiría una sola regla
minerales = {}
# Los mods van después porque pueden sustituir los minerales de Minecraft.
for jar in sorted(glob.glob(os.path.join(data, "libraries/net/minecraft/server/*/*-extra.jar"))) + sorted(glob.glob(os.path.join(data, "mods/*.jar"))):
    minerales.update(buscar(jar))
if "data/minecraft/worldgen/placed_feature/ore_diamond.json" not in minerales:
    sys.exit("no se han encontrado los minerales de Minecraft")
for ruta, mineral in minerales.items():
    relleno = [{"type": "minecraft:rarity_filter", "chance": 1}] * (1 + secrets.randbelow(500))
    mineral["placement"] = relleno + mineral["placement"]
    archivo = os.path.join(destino, ruta)
    os.makedirs(os.path.dirname(archivo), exist_ok=True)
    with open(archivo, "w") as f:
        json.dump(mineral, f)
# El último: su presencia indica que está completo.
with open(os.path.join(destino, "pack.mcmeta"), "w") as f:
    json.dump({"pack": {"pack_format": 48, "description": "Minerales en otros sitios"}}, f)
print(f"{len(minerales)} minerales cambiados de sitio en el terreno nuevo")
