#!/usr/bin/env python3
"""Gestiona los mods del servidor. Se ejecuta en la máquina, como root.

  mods.py aplicar          instala la petición pendiente (lo lanza systemd cuando llega una)
  mods.py lista            mods añadidos
  mods.py quitar MOD       retira un mod (solo el dueño del servidor, desde servidor.sh)
  mods.py clave NOMBRE     crea el código de acceso de una persona
  mods.py claves           personas con código
  mods.py anular NOMBRE    anula su código
  mods.py importar         pide de golpe la lista que llegue por la entrada (mod o mod:versión por línea)
  mods.py direccion        dirección de la lista de mods para los launchers

El servicio que se ve desde internet (mods-web.js) no puede tocar el servidor: solo deja una petición
en mods/cola. Este programa la vuelve a comprobar y la instala.
"""
import fcntl, hashlib, json, os, re, secrets, shutil, subprocess, sys, tempfile, time, urllib.parse, urllib.request

DIR = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(DIR, "data")
# Dentro de data/ para que entre en las copias: al restaurar una, la lista cuadra con sus mods.
LISTA = os.path.join(DATA, "fiscolauncher", "mods.json")
PETICION = os.path.join(DIR, "mods", "cola", "peticion.json")
CONFIG = os.path.join(DIR, "mods", "config")
ESTADO = os.path.join(CONFIG, "estado.json")
INSTALANDO = os.path.join(CONFIG, "instalando.json")
CLAVES = os.path.join(CONFIG, "claves.json")
UID_MINECRAFT = 1000
ESPERA_ARRANQUE = int(os.environ.get("ESPERA_ARRANQUE", 900))
ESPERA_JUGADORES = int(os.environ.get("ESPERA_JUGADORES", 60))
ESPACIO_MINIMO = 5 * 1024**3
TAMANO_MAXIMO = 300 * 1024**2


class Fallo(Exception):
    """Error con un mensaje que puede leer quien ha pedido el mod."""


def leer(ruta, defecto):
    try:
        with open(ruta, encoding="utf-8") as f:
            return json.load(f)
    except FileNotFoundError:
        return defecto


def guardar(ruta, datos):
    os.makedirs(os.path.dirname(ruta), exist_ok=True)
    with open(ruta + ".nuevo", "w", encoding="utf-8") as f:
        json.dump(datos, f, ensure_ascii=False, indent=2)
        f.flush()
        os.fsync(f.fileno())
    os.chmod(ruta + ".nuevo", 0o644)
    os.replace(ruta + ".nuevo", ruta)


def docker(*args, espera=120):
    return subprocess.run(["docker", *args], capture_output=True, text=True, timeout=espera)


def consola(*orden):
    return docker("exec", "minecraft", "rcon-cli", *orden).stdout


def salud():
    """(salud, veces que se ha reiniciado solo)"""
    r = docker("inspect", "-f", "{{.State.Status}} {{.State.Health.Status}} {{.RestartCount}}", "minecraft")
    partes = r.stdout.split()
    if len(partes) != 3:
        return "parado", 0
    return (partes[1] if partes[0] == "running" else partes[0]), int(partes[2])


def esperar_arranque():
    """True si Minecraft arranca y aguanta medio minuto. Docker lo relanza cuando se cae: eso cuenta como fallo."""
    limite = time.time() + ESPERA_ARRANQUE
    bien_desde = None
    while time.time() < limite:
        estado, caidas = salud()
        if caidas > 0:
            return False
        if estado != "healthy":
            bien_desde = None
        elif bien_desde is None:
            bien_desde = time.time()
        elif time.time() - bien_desde >= 30:
            return True
        time.sleep(3)
    return False


def comprobar_mod(m):
    """La petición viene del servicio expuesto a internet: aquí no se da nada por bueno."""
    ok = (
        isinstance(m, dict)
        and all(isinstance(m.get(k), str) for k in ("proyecto", "slug", "titulo", "version", "archivo", "url", "sha1", "sha512"))
        and re.fullmatch(r"[A-Za-z0-9]{8}", m["proyecto"])
        and re.fullmatch(r"[^\\/:*?\"<>|\x00-\x1f.-][^\\/:*?\"<>|\x00-\x1f]{0,180}\.jar", m["archivo"])
        and re.fullmatch(r"[0-9a-f]{40}", m["sha1"])
        and re.fullmatch(r"[0-9a-f]{128}", m["sha512"])
        and isinstance(m.get("tamano"), int) and 0 < m["tamano"] <= TAMANO_MAXIMO
        and isinstance(m.get("servidor"), bool) and isinstance(m.get("cliente"), bool)
        and isinstance(m.get("necesita"), list) and all(isinstance(x, str) for x in m["necesita"])
    )
    u = urllib.parse.urlsplit(m["url"]) if ok else None
    if not ok or u.scheme != "https" or u.netloc != "cdn.modrinth.com":
        raise Fallo("La petición no es válida.")
    return m


def descargar(m, carpeta):
    destino = os.path.join(carpeta, m["archivo"])
    suma, total = hashlib.sha512(), 0
    try:
        pet = urllib.request.Request(m["url"], headers={"User-Agent": "servidor-mods/1.0"})
        with urllib.request.urlopen(pet, timeout=60) as r, open(destino, "wb") as f:
            while bloque := r.read(1 << 20):
                total += len(bloque)
                if total > m["tamano"]:
                    break
                suma.update(bloque)
                f.write(bloque)
    except OSError as e:
        print(e, file=sys.stderr)
        raise Fallo(f"No se pudo descargar {m['titulo']} de Modrinth. Prueba más tarde.")
    if suma.hexdigest() != m["sha512"]:
        raise Fallo(f"La descarga de {m['titulo']} está dañada. Prueba otra vez.")


def nombres(mods):
    return ", ".join(re.sub(r"[§\x00-\x1f]", "", m["titulo"])[:60] for m in mods)


def copia_y_parada(aviso, fase):
    """Copia el mundo, avisa a quien esté jugando y para Minecraft."""
    if salud()[0] != "healthy":
        raise Fallo("El servidor de Minecraft no está en marcha ahora mismo. Prueba en unos minutos.")
    if shutil.disk_usage(DATA).free < ESPACIO_MINIMO:
        raise Fallo("Queda poco espacio en el servidor para hacer la copia del mundo. Avisa al dueño.")
    fase("copia", "Haciendo una copia del mundo")
    try:
        hecha = docker("exec", "minecraft-copias", "backup", "now", espera=1800).returncode == 0
    except subprocess.TimeoutExpired:
        hecha = False
    if not hecha:
        raise Fallo("No se pudo hacer la copia del mundo, así que no se ha cambiado nada.")
    jugando = re.search(r"There are (\d+)", consola("list"))
    if jugando and int(jugando[1]) > 0:
        fase("aviso", "Avisando a quien está jugando")
        consola("say", f"{aviso} El servidor se reinicia en {ESPERA_JUGADORES} segundos.")
        consola("say", "Cierra el juego y vuelve a abrirlo desde el launcher.")
        time.sleep(ESPERA_JUGADORES)
    fase("reinicio", "Reiniciando el servidor")
    parar()


def parar():
    r = docker("stop", "-t", "120", "minecraft", espera=180)
    if r.returncode:
        raise RuntimeError(r.stderr)


def arrancar():
    r = docker("start", "minecraft")
    if r.returncode:
        raise RuntimeError(r.stderr)


def instalar(peticion, fase):
    if deshacer():
        # La máquina se apagó a mitad de una instalación: se vuelve al punto de partida.
        arrancar()
        esperar_arranque()
    lista = leer(LISTA, [])
    if not isinstance(peticion, dict) or not isinstance(peticion.get("mods"), list) or not 0 < len(peticion["mods"]) <= 200:
        raise Fallo("La petición no es válida.")
    nuevos = [comprobar_mod(m) for m in peticion["mods"]]
    por = str(peticion.get("por", ""))[:40]
    carpeta = os.path.join(DATA, "mods")
    previos = {m["proyecto"]: m for m in lista}
    # Un mod ya añadido solo puede volver a entrar para llegar a donde no estaba (jugadores o servidor).
    al_servidor = [m for m in nuevos if m["servidor"] and not previos.get(m["proyecto"], {}).get("servidor")]
    archivos = [m["archivo"].lower() for m in nuevos]
    otros = {m["archivo"].lower() for m in lista if m["proyecto"] not in {n["proyecto"] for n in nuevos}}
    if len(set(archivos)) != len(archivos) or otros & set(archivos):
        raise Fallo("Ya hay un mod con ese mismo archivo.")

    for m in al_servidor:
        if os.path.exists(os.path.join(carpeta, m["archivo"])):
            raise Fallo(f"{m['titulo']} ya está en el servidor.")

    if al_servidor:
        with tempfile.TemporaryDirectory(dir=os.path.join(DIR, "mods")) as tmp:
            fase("descarga", "Descargando los mods")
            for m in al_servidor:
                descargar(m, tmp)
            copia_y_parada(f"Se van a añadir mods: {nombres(al_servidor)}.", fase)
            guardar(INSTALANDO, [m["archivo"] for m in al_servidor])
            os.makedirs(carpeta, exist_ok=True)
            for m in al_servidor:
                destino = os.path.join(carpeta, m["archivo"])
                shutil.copyfile(os.path.join(tmp, m["archivo"]), destino)
                os.chown(destino, UID_MINECRAFT, UID_MINECRAFT)
        arrancar()
        fase("arranque", "Comprobando que el servidor arranca con los mods nuevos")
        if not esperar_arranque():
            fase("vuelta", "El servidor no arranca con estos mods. Quitándolos")
            guardar_registro()
            deshacer()
            arrancar()
            if esperar_arranque():
                raise Fallo("El servidor no arranca con estos mods, así que se han quitado. Todo sigue como antes.")
            raise Fallo("El servidor no arranca con estos mods. Se han quitado, pero sigue sin arrancar: avisa al dueño.")

    for m in nuevos:
        previo = previos.get(m["proyecto"])
        if previo:
            previo.update(servidor=previo["servidor"] or m["servidor"], cliente=previo["cliente"] or m["cliente"])
        else:
            lista.append({**m, "por": por, "fecha": time.strftime("%Y-%m-%d")})
    guardar(LISTA, lista)
    if al_servidor:
        os.remove(INSTALANDO)
        # Las copias se suben cada 15 minutos; esta conviene tenerla fuera cuanto antes.
        subprocess.Popen([os.path.join(DIR, "subir-copias.sh"), "ahora"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def deshacer():
    """Para Minecraft y quita los mods que se estuvieran instalando. False si no había ninguno."""
    archivos = leer(INSTALANDO, None)
    if archivos is None:
        return False
    parar()
    for a in archivos:
        try:
            os.remove(os.path.join(DATA, "mods", os.path.basename(a)))
        except FileNotFoundError:
            pass
    os.remove(INSTALANDO)
    return True


def guardar_registro():
    """El registro del arranque fallido se pierde al reiniciar: se aparta para poder mirarlo."""
    r = docker("logs", "--tail", "400", "minecraft")
    with open(os.path.join(DIR, "mods", "ultimo-fallo.log"), "w") as f:
        f.write(r.stdout + r.stderr)


def aplicar():
    try:
        # Sin seguir enlaces: la carpeta la escribe el servicio web.
        fd = os.open(PETICION, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    except FileNotFoundError:
        return
    except OSError:
        os.remove(PETICION)
        return
    with os.fdopen(fd, "rb") as f:
        texto = f.read(1 << 20)
    try:
        peticion = json.loads(texto)
    except ValueError:
        peticion = None
    datos = peticion if isinstance(peticion, dict) else {}
    base = {"id": str(datos.get("id", ""))[:40], "por": str(datos.get("por", ""))[:40], "titulos": []}

    def fase(nombre, mensaje):
        print(f"{nombre}: {mensaje}", flush=True)
        guardar(ESTADO, {**base, "fase": nombre, "mensaje": mensaje})

    try:
        with cerrojo():
            base["titulos"] = [str(t)[:100] for t in datos.get("titulos", [])][:20]
            instalar(peticion, fase)
        fase("listo", "Mods añadidos.")
    except Fallo as e:
        fase("error", str(e))
    except Exception:
        fase("error", "Ha fallado algo en el servidor. Avisa al dueño.")
        deshacer()
        arrancar()
        raise
    finally:
        os.remove(PETICION)


def quitar(nombre):
    lista = leer(LISTA, [])
    mod = next((m for m in lista if nombre.lower() in (m["slug"].lower(), m["titulo"].lower())), None)
    if not mod:
        sys.exit(f"No hay ningún mod añadido que se llame {nombre}. Míralos con: ./servidor.sh mods")
    usan = [m for m in lista if mod["proyecto"] in m["necesita"]]
    if usan:
        sys.exit(f"{mod['titulo']} lo necesitan: {nombres(usan)}. Quita antes esos.")
    if mod["servidor"]:
        if salud()[0] == "healthy":
            copia_y_parada(f"Se va a quitar un mod: {nombres([mod])}.", lambda _, texto: print(texto, flush=True))
        else:
            # Puede que no arranque justo por culpa de este mod.
            print("Minecraft no está en marcha: se quita el mod sin hacer otra copia del mundo.")
            parar()
        try:
            os.remove(os.path.join(DATA, "mods", mod["archivo"]))
        except FileNotFoundError:
            pass
        arrancar()
    guardar(LISTA, [m for m in lista if m is not mod])
    print(f"{mod['titulo']} quitado.")
    if mod["servidor"] and not esperar_arranque():
        sys.exit("El servidor no arranca. Mira por qué con ./servidor.sh registro, o vuelve a la copia recién hecha.")


def importar():
    """El servicio web prepara la petición y systemd la instala, igual que las del launcher."""
    if subprocess.run(["docker", "exec", "-i", "minecraft-mods", "node", "/app/mods-web.js", "importar"]).returncode:
        sys.exit(1)
    pedido = (leer(PETICION, None) or {}).get("id")
    estado, anterior = {}, None
    while pedido and os.path.exists(PETICION):
        estado = leer(ESTADO, {})
        if estado.get("id") == pedido and estado["mensaje"] != anterior:
            anterior = estado["mensaje"]
            print(anterior, flush=True)
        time.sleep(1)
    if pedido:
        estado = leer(ESTADO, {})
        if estado["fase"] != "listo":
            sys.exit(estado["mensaje"])
        print(estado["mensaje"])


def cerrojo():
    """Para que no coincidan dos cambios, ni un cambio con restaurar.sh."""
    f = open(os.path.join(DIR, ".cambios.lock"), "w")
    fcntl.flock(f, fcntl.LOCK_EX)
    return f


def direccion():
    with open(os.path.join(CONFIG, "huella")) as f:
        huella = f.read().strip()
    with open(os.path.join(CONFIG, "ip")) as f:
        return f"https://{f.read().strip()}:8443", huella


def clave(nombre):
    if not re.fullmatch(r"[A-Za-z0-9_]{3,16}", nombre):
        sys.exit("Escribe un nombre de 3 a 16 letras, números o _")
    claves = leer(CLAVES, {})
    if any(n.lower() == nombre.lower() for n in claves):
        sys.exit(f"{nombre} ya tiene código. Para darle otro, anula antes el suyo: ./servidor.sh anular {nombre}")
    base, huella = direccion()
    secreto = secrets.token_urlsafe(32)
    # Solo se guarda el resumen: el código no se puede volver a consultar.
    claves[nombre] = hashlib.sha256(secreto.encode()).hexdigest()
    guardar(CLAVES, claves)
    print(f"Código de {nombre}. Pásaselo en privado, porque no se vuelve a mostrar:\n\n{base}/#sha256={huella}&clave={secreto}\n")


def anular(nombre):
    claves = leer(CLAVES, {})
    quedan = {n: h for n, h in claves.items() if n.lower() != nombre.lower()}
    if len(quedan) == len(claves):
        sys.exit(f"{nombre} no tiene código")
    guardar(CLAVES, quedan)
    print(f"El código de {nombre} ya no sirve.")


def main():
    orden, *args = sys.argv[1:] or [""]
    if orden == "aplicar":
        aplicar()
    elif orden == "lista":
        for m in leer(LISTA, []):
            donde = "servidor y jugadores" if m["servidor"] and m["cliente"] else "servidor" if m["servidor"] else "jugadores"
            print(f"{m['slug']}  {m['version']}  ({donde}, lo añadió {m['por']} el {m['fecha']})")
    elif orden == "quitar" and args:
        with cerrojo():
            try:
                quitar(args[0])
            except Fallo as e:
                sys.exit(str(e))
    elif orden == "importar":
        importar()
    elif orden == "clave" and args:
        clave(args[0])
    elif orden == "claves":
        print("\n".join(leer(CLAVES, {})) or "Nadie tiene código todavía.")
    elif orden == "anular" and args:
        anular(args[0])
    elif orden == "direccion":
        base, huella = direccion()
        print(f"{base}/pack.json#sha256={huella}")
    else:
        sys.exit(__doc__)


if __name__ == "__main__":
    main()
