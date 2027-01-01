# Servidor de Discord

`montar.py` prepara un servidor de Discord con sus roles, canales, permisos y filtro de mensajes.
Solo necesita Python 3, así que funciona tal cual en [Cloud Shell](https://shell.cloud.google.com).

## Montarlo

1. En Discord, pulsa **+** y crea un servidor vacío.
2. En el [portal de desarrolladores](https://discord.com/developers/applications), pulsa **New Application**
   y ponle un nombre. En la sección **Bot**, pulsa **Reset Token** y copia el token.
3. Ejecuta `python3 discord/montar.py`, pega el token y abre el enlace que sale para meter el bot en tu servidor.
4. Publica los textos desde tu cuenta: abre cada archivo de [textos/](textos), pulsa **Copy raw file** y pégalo en su
   canal. Así puedes editarlos en Discord cuando quieras, porque allí solo edita un mensaje quien lo escribió.

El token da control total sobre el bot: no lo compartas ni lo subas aquí. El programa no lo guarda, y el bot se
va del servidor al terminar. Después puedes borrar la aplicación.

## Después

- Da el rol **Moderador** a quien te ayude y **Jugador** a quien tenga acceso al servidor de Minecraft.
  El segundo no da permisos, solo distingue a la gente.
- Para dejar entrar a alguien que lo pida en `pedir-acceso`: `./servidor.sh invitar Nombre`, desde `servidor/`.

## Cambiar cosas

Los textos se editan en Discord. Los canales y roles están al principio de `montar.py`: cambia lo que quieras y vuelve a
ejecutarlo. Crea lo que falte y no borra canales con contenido ni toca mensajes. Los permisos y temas de los canales
de la lista vuelven a quedar como dice el programa.
