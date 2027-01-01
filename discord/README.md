# Servidor de Discord

`montar.py` prepara un servidor de Discord con sus roles, canales, permisos, filtro de mensajes y textos.
Solo necesita Python 3, así que funciona tal cual en [Cloud Shell](https://shell.cloud.google.com).

## Montarlo

1. En Discord, pulsa **+** y crea un servidor vacío.
2. En el [portal de desarrolladores](https://discord.com/developers/applications), pulsa **New Application**
   y ponle un nombre. En la sección **Bot**, pulsa **Reset Token** y copia el token.
3. Ejecuta `python3 discord/montar.py`, pega el token y abre el enlace que sale para meter el bot en tu servidor.

El token da control total sobre el bot: no lo compartas ni lo subas aquí. El programa no lo guarda, y el bot se
va del servidor al terminar. Después puedes borrar la aplicación, pero entonces otro bot no podrá editar los
textos ya publicados: habría que borrarlos a mano antes de repetir.

## Después

- Da el rol **Moderador** a quien te ayude y **Jugador** a quien tenga acceso al servidor de Minecraft.
  El segundo no da permisos, solo distingue a la gente.
- Para dejar entrar a alguien que lo pida en `pedir-acceso`: `./servidor.sh invitar Nombre`, desde `servidor/`.

## Cambiar cosas

Los textos están en `textos/`, y los canales y roles, al principio de `montar.py`. Cambia lo que quieras y vuelve a
ejecutarlo: edita los mensajes que ya publicó y crea lo que falte. No borra canales con contenido ni mensajes de
otras personas. Los permisos y temas de los canales de la lista vuelven a quedar como dice el programa.
