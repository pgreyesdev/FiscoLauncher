#!/usr/bin/env python3
"""Prepara el servidor de Discord: roles, canales, permisos, moderación y textos.

Se puede repetir: lo que ya existe se reutiliza y los textos se actualizan.
No borra canales con contenido ni mensajes de nadie. El token no se guarda.
"""
import base64
import getpass
import json
import re
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

API = "https://discord.com/api/v10"
AQUI = Path(__file__).resolve().parent
TEXTOS = AQUI / "textos"
ICONO = AQUI.parent / "build" / "icon.png"
MAX_ICONO = 256 * 1024

CATEGORIA, TEXTO, VOZ = 4, 0, 2

PERMISOS = {
    "KICK_MEMBERS": 1 << 1, "BAN_MEMBERS": 1 << 2, "ADMINISTRATOR": 1 << 3,
    "VIEW_AUDIT_LOG": 1 << 7, "VIEW_CHANNEL": 1 << 10, "SEND_MESSAGES": 1 << 11,
    "MANAGE_MESSAGES": 1 << 13, "MENTION_EVERYONE": 1 << 17, "MUTE_MEMBERS": 1 << 22,
    "DEAFEN_MEMBERS": 1 << 23, "MOVE_MEMBERS": 1 << 24, "MANAGE_NICKNAMES": 1 << 27,
    "MANAGE_THREADS": 1 << 34, "CREATE_PUBLIC_THREADS": 1 << 35,
    "CREATE_PRIVATE_THREADS": 1 << 36, "SEND_MESSAGES_IN_THREADS": 1 << 38,
    "MODERATE_MEMBERS": 1 << 40, "PIN_MESSAGES": 1 << 51,
}


def permisos(*nombres):
    return sum(PERMISOS[n] for n in nombres)


ESCRIBIR = permisos("SEND_MESSAGES", "SEND_MESSAGES_IN_THREADS",
                    "CREATE_PUBLIC_THREADS", "CREATE_PRIVATE_THREADS")

# El primero queda por encima del segundo.
ROLES = [
    {"name": "Moderador", "color": 0xE67E22, "hoist": True, "permissions": permisos(
        "KICK_MEMBERS", "BAN_MEMBERS", "VIEW_AUDIT_LOG", "MANAGE_MESSAGES", "MUTE_MEMBERS",
        "DEAFEN_MEMBERS", "MOVE_MEMBERS", "MANAGE_NICKNAMES", "MANAGE_THREADS",
        "MODERATE_MEMBERS", "PIN_MESSAGES", "MENTION_EVERYONE")},
    {"name": "Jugador", "color": 0x2ECC71, "hoist": True, "permissions": 0},
]

# acceso: "todos", "lectura" (solo escribe el equipo) o "equipo" (solo lo ve el equipo).
# texto: archivo de textos/ que se publica. Una línea «---» separa dos mensajes.
CANALES = [
    ("📌 Información", "lectura", [
        {"name": "📜・reglas", "topic": "Léelas antes de jugar.", "texto": "reglas.md"},
        {"name": "📢・anuncios", "topic": "Novedades del servidor."},
        {"name": "🚀・cómo-entrar", "topic": "De cero a estar jugando.", "texto": "como-entrar.md"},
        {"name": "📖・guía", "topic": "Facciones, asaltos, monedas y comandos.", "texto": "guia.md"},
    ]),
    ("💬 Comunidad", "todos", [
        {"name": "💬・general", "topic": "Para hablar de lo que sea."},
        {"name": "📸・capturas", "topic": "Tus bases, tus botines y tus muertes más tontas."},
        {"name": "💡・sugerencias", "topic": "Mods, cambios e ideas para el servidor."},
    ]),
    ("⚔️ Facciones", "todos", [
        {"name": "🤝・busco-dúo", "topic": "Las facciones son de dos personas como máximo."},
        {"name": "💰・mercado", "topic": "Compra, vende y queda para intercambiar con /lctrade."},
        {"name": "🔥・guerras", "topic": "Retos, asaltos y quién ha reventado a quién."},
    ]),
    ("🛟 Ayuda", "todos", [
        {"name": "🎫・pedir-acceso", "topic": "Pide aquí que te inviten. Nunca escribas tu contraseña.",
         "texto": "pedir-acceso.md"},
        {"name": "🔧・soporte", "topic": "Problemas con el launcher o el servidor. Nunca escribas tu contraseña."},
    ]),
    ("🔊 Voz", "todos", [
        {"name": "🔊 General", "type": VOZ},
        {"name": "⚔️ Dúo 1", "type": VOZ, "user_limit": 2},
        {"name": "⚔️ Dúo 2", "type": VOZ, "user_limit": 2},
        {"name": "⚔️ Dúo 3", "type": VOZ, "user_limit": 2},
        {"name": "💤 Ausente", "type": VOZ},
    ]),
    ("🛡️ Equipo", "equipo", [
        {"name": "🛡️・equipo", "topic": "Solo lo ve el equipo."},
        {"name": "🚨・avisos-automáticos", "topic": "Mensajes que ha bloqueado el filtro."},
    ]),
]

CATEGORIAS_DE_SERIE = {"canales de texto", "canales de voz", "text channels", "voice channels"}


class ErrorDiscord(Exception):
    def __init__(self, estado, detalle):
        super().__init__(f"Discord respondió {estado}: {detalle}")
        self.estado = estado


class Discord:
    def __init__(self, token):
        self.token = token

    def __call__(self, metodo, ruta, datos=None):
        cuerpo = None if datos is None else json.dumps(datos).encode()
        cabeceras = {
            "Authorization": f"Bot {self.token}",
            "User-Agent": "DiscordBot (https://github.com/pgreyesdev/FiscoLauncher, 1.0)",
        }
        if cuerpo is not None:
            cabeceras["Content-Type"] = "application/json"
        for _ in range(8):
            peticion = urllib.request.Request(API + ruta, cuerpo, cabeceras, method=metodo)
            try:
                with urllib.request.urlopen(peticion, timeout=30) as r:
                    return json.loads(r.read() or b"null")
            except urllib.error.HTTPError as e:
                detalle = e.read().decode(errors="replace")
                if e.code != 429:
                    raise ErrorDiscord(e.code, detalle[:500]) from None
                try:
                    espera = float(json.loads(detalle)["retry_after"])
                except (ValueError, KeyError, TypeError):
                    espera = 5.0
                if espera > 120:
                    raise ErrorDiscord(429, f"pide esperar {espera:.0f} segundos; prueba más tarde") from None
                time.sleep(espera + 0.2)
        raise ErrorDiscord(429, "demasiadas peticiones; prueba dentro de un rato")


def clave(nombre):
    """Nombre sin emojis ni separadores: «💬・general» y «general» son el mismo canal."""
    return re.sub(r"^[^\w]+", "", nombre).strip().lower()


def reglas_de_acceso(acceso, todos, moderador):
    if acceso == "lectura":
        return [{"id": todos, "type": 0, "allow": "0", "deny": str(ESCRIBIR)},
                {"id": moderador, "type": 0, "allow": str(ESCRIBIR), "deny": "0"}]
    if acceso == "equipo":
        ver = str(PERMISOS["VIEW_CHANNEL"])
        return [{"id": todos, "type": 0, "allow": "0", "deny": ver},
                {"id": moderador, "type": 0, "allow": ver, "deny": "0"}]
    return []


def preparar_roles(api, servidor):
    existentes = {r["name"].lower(): r for r in api("GET", f"/guilds/{servidor}/roles")}
    ids = {}
    for rol in ROLES:
        actual = existentes.get(rol["name"].lower())
        if actual is None:
            datos = {"name": rol["name"], "permissions": str(rol["permissions"]),
                     "colors": {"primary_color": rol["color"]}, "hoist": rol["hoist"]}
            actual = api("POST", f"/guilds/{servidor}/roles", datos)
            print(f"  + rol {rol['name']}")
        ids[rol["name"]] = actual["id"]

    todos = next(r for r in existentes.values() if r["id"] == servidor)
    nuevos = int(todos["permissions"]) & ~PERMISOS["MENTION_EVERYONE"]
    if nuevos != int(todos["permissions"]):
        api("PATCH", f"/guilds/{servidor}/roles/{servidor}", {"permissions": str(nuevos)})
    return ids


def preparar_canales(api, servidor, moderador):
    existentes = api("GET", f"/guilds/{servidor}/channels")
    por_clave = {}
    for c in existentes:
        por_clave.setdefault((c["type"], clave(c["name"])), c)
    ids, orden = {}, []

    def asegurar(datos):
        actual = por_clave.get((datos["type"], clave(datos["name"])))
        if actual:
            cambios = {k: v for k, v in datos.items() if k != "type"}
            return api("PATCH", f"/channels/{actual['id']}", cambios)["id"]
        nuevo = api("POST", f"/guilds/{servidor}/channels", datos)["id"]
        print(f"  + {datos['name']}")
        return nuevo

    for nombre, acceso, canales in CANALES:
        reglas = reglas_de_acceso(acceso, servidor, moderador)
        categoria = asegurar({"name": nombre, "type": CATEGORIA, "permission_overwrites": reglas})
        orden.append({"id": categoria, "position": len(orden)})
        for canal in canales:
            datos = {k: v for k, v in canal.items() if k != "texto"}
            datos.setdefault("type", TEXTO)
            datos.update(parent_id=categoria, permission_overwrites=reglas)
            ids[clave(canal["name"]), datos["type"]] = canal_id = asegurar(datos)
            orden.append({"id": canal_id, "position": len(orden)})
    api("PATCH", f"/guilds/{servidor}/channels", orden)

    # Las categorías que trae un servidor nuevo, solo si se han quedado vacías.
    ahora = api("GET", f"/guilds/{servidor}/channels")
    con_canales = {c.get("parent_id") for c in ahora}
    for c in ahora:
        if (c["type"] == CATEGORIA and c["name"].lower() in CATEGORIAS_DE_SERIE
                and c["id"] not in con_canales):
            api("DELETE", f"/channels/{c['id']}")
    return ids


def leer_mensajes(archivo):
    texto = (TEXTOS / archivo).read_text(encoding="utf-8")
    mensajes = [m.strip() for m in re.split(r"(?m)^---[ \t]*$", texto) if m.strip()]
    for m in mensajes:
        # Discord cuenta en unidades UTF-16: un emoji puede valer por dos.
        largo = len(m.encode("utf-16-le")) // 2
        if largo > 2000:
            sys.exit(f"Un mensaje de textos/{archivo} tiene {largo} caracteres y el máximo es 2000. "
                     "Divídelo con una línea ---")
    return mensajes


def publicar_textos(api, bot, canales, ids):
    for canal, mensajes in canales:
        ruta = f"/channels/{ids[clave(canal), TEXTO]}/messages"
        previos = [m for m in api("GET", ruta + "?limit=100")
                   if m["author"]["id"] == bot and m["type"] == 0]
        previos.sort(key=lambda m: int(m["id"]))
        for i, contenido in enumerate(mensajes):
            datos = {"content": contenido, "flags": 4, "allowed_mentions": {"parse": []}}
            if i < len(previos):
                api("PATCH", f"{ruta}/{previos[i]['id']}", datos)
            else:
                api("POST", ruta, datos)
        for sobrante in previos[len(mensajes):]:  # solo mensajes de este bot
            api("DELETE", f"{ruta}/{sobrante['id']}")
        print(f"  ✓ {canal}")


def preparar_filtro(api, servidor, moderador, avisos):
    avisar = {"type": 2, "metadata": {"channel_id": avisos}}

    def bloquear(mensaje):
        return {"type": 1, "metadata": {"custom_message": mensaje}}

    reglas = [
        {"name": "Spam", "trigger_type": 3,
         "actions": [bloquear("Parece spam. Si no lo es, avisa al equipo."), avisar]},
        {"name": "Menciones en masa", "trigger_type": 5,
         "trigger_metadata": {"mention_total_limit": 6},
         "actions": [bloquear("Demasiadas menciones en un mensaje."), avisar]},
        {"name": "Invitaciones a otros servidores", "trigger_type": 1,
         "trigger_metadata": {"keyword_filter": ["*discord.gg/*", "*discord.com/invite/*"]},
         "actions": [bloquear("No se pueden publicar invitaciones a otros servidores."), avisar]},
    ]
    existentes = api("GET", f"/guilds/{servidor}/auto-moderation/rules")
    nombres = {r["name"] for r in existentes}
    tipos = {r["trigger_type"] for r in existentes}
    for regla in reglas:
        # De spam y de menciones solo puede haber una por servidor.
        if regla["name"] in nombres or (regla["trigger_type"] in (3, 5) and regla["trigger_type"] in tipos):
            continue
        regla.update(event_type=1, enabled=True, exempt_roles=[moderador])
        api("POST", f"/guilds/{servidor}/auto-moderation/rules", regla)
        print(f"  + {regla['name']}")


def ajustar_servidor(api, servidor, ids):
    actual = api("GET", f"/guilds/{servidor}")
    datos = {
        "verification_level": max(1, actual["verification_level"]),
        "default_message_notifications": 1,  # solo menciones
        "explicit_content_filter": 2,
        "system_channel_id": ids["general", TEXTO],
        "system_channel_flags": 6,  # da la bienvenida, pero sin consejos ni mejoras
        "afk_channel_id": ids["ausente", VOZ],
        "afk_timeout": 900,
    }
    if not actual.get("icon") and ICONO.exists() and ICONO.stat().st_size <= MAX_ICONO:
        datos["icon"] = "data:image/png;base64," + base64.b64encode(ICONO.read_bytes()).decode()
    api("PATCH", f"/guilds/{servidor}", datos)


def elegir_servidor(api, app_id):
    servidores = api("GET", "/users/@me/guilds")
    if not servidores:
        print("\nAbre este enlace, elige tu servidor y pulsa Autorizar:\n")
        print(f"  https://discord.com/oauth2/authorize?client_id={app_id}&scope=bot&permissions=8\n")
        print("Esperando a que lo autorices…")
        limite = time.monotonic() + 900
        while not servidores:
            if time.monotonic() > limite:
                sys.exit("Han pasado 15 minutos sin autorizarlo. Vuelve a ejecutar el programa.")
            time.sleep(4)
            servidores = api("GET", "/users/@me/guilds")
    if len(servidores) > 1:
        for i, s in enumerate(servidores, 1):
            print(f"  {i}. {s['name']}")
        eleccion = input("¿Cuál preparo? Número: ").strip()
        if not eleccion.isdigit() or not 1 <= int(eleccion) <= len(servidores):
            sys.exit("No he cambiado nada.")
        servidor = servidores[int(eleccion) - 1]
    else:
        servidor = servidores[0]
    if not int(servidor["permissions"]) & PERMISOS["ADMINISTRATOR"]:
        sys.exit("Al bot le falta el permiso de administrador. Échalo del servidor y repite.")
    if input(f"¿Preparo el servidor «{servidor['name']}»? [s/N] ").strip().lower() not in ("s", "si", "sí"):
        sys.exit("No he cambiado nada.")
    return servidor


def main():
    # Se leen antes de tocar nada, para no quedarse a medias si alguno está mal.
    textos = [(c["name"], leer_mensajes(c["texto"]))
              for _, _, canales in CANALES for c in canales if "texto" in c]

    print("Pega el token del bot y pulsa Intro. No se verá al pegarlo ni se guardará.")
    token = getpass.getpass("Token: ").strip()
    if not token:
        sys.exit("No has pegado ningún token.")
    api = Discord(token)
    try:
        bot = api("GET", "/users/@me")["id"]
        app_id = api("GET", "/applications/@me")["id"]
    except ErrorDiscord as e:
        if e.estado == 401:
            sys.exit("Discord no acepta ese token. Pulsa «Reset Token» en la página del bot y usa el nuevo.")
        raise

    servidor = elegir_servidor(api, app_id)["id"]
    print("\nRoles")
    roles = preparar_roles(api, servidor)
    print("Canales")
    ids = preparar_canales(api, servidor, roles["Moderador"])
    print("Textos")
    publicar_textos(api, bot, textos, ids)
    print("Filtro de mensajes")
    preparar_filtro(api, servidor, roles["Moderador"], ids["avisos-automáticos", TEXTO])
    ajustar_servidor(api, servidor, ids)

    api("DELETE", f"/users/@me/guilds/{servidor}")
    print("\nListo. El bot ya se ha ido del servidor: no hace falta para nada más.")


if __name__ == "__main__":
    try:
        main()
    except ErrorDiscord as e:
        sys.exit(f"\n{e}\nPuedes volver a ejecutarlo: sigue por donde iba.")
    except urllib.error.URLError as e:
        sys.exit(f"\nNo puedo conectar con Discord: {e.reason}")
    except (KeyboardInterrupt, EOFError):
        sys.exit("\nCancelado. Si ya había empezado, puedes volver a ejecutarlo.")
