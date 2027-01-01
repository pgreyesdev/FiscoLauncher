# Servidor de Minecraft en Google Cloud

NeoForge 1.21.1 en una máquina de 4 núcleos y 16 GB en Madrid. Todo se maneja desde
[Cloud Shell](https://shell.cloud.google.com), la terminal de Google Cloud en el navegador.

## Crearlo

```
./crear.sh
```

Pide confirmación, porque desde que se crea la máquina se gasta crédito: unos 165 $ al mes
encendida siempre. Si se corta a medias, se puede repetir. También sirve para aplicar los cambios
que hagas en `vm/`.

Al terminar escribe la dirección del servidor. Para entrar:

1. `./servidor.sh invitar TuNombre`
2. Entra al juego y escribe `/register clave clave`
3. `./servidor.sh admin TuNombre`, siempre después de registrarte

## Día a día

`./servidor.sh` sin nada más muestra todas las órdenes: invitar jugadores, ver el estado,
reiniciar, copias, apagar y encender.

## Seguridad

Se juega sin cuenta de Minecraft, así que el servidor no puede comprobar quién es cada uno.
- Solo entran los nombres invitados.
- El mod EasyLogin (solo en el servidor) pide a cada jugador una contraseña. Quien entra primero con
  un nombre es quien la elige: invita a cada uno cuando vaya a entrar.
- Sin cuentas, la conexión no va cifrada. Nadie debe usar una contraseña que use en otro sitio.
- Si alguien olvida la suya: `./servidor.sh consola easylogin resetpassword Nombre`
- Solo está abierto el puerto del juego (25565).

## Copias

Se copia el mundo, los mods y la configuración cada 6 horas a un bucket, donde se guardan 14 días.

**Al acabar la prueba gratuita se pierde también el bucket.** Antes, descarga la última copia:

```
./servidor.sh copia
./servidor.sh descargar
```

## Archivos

- `pack/`: mods de facciones PvP, sus ajustes y el pueblo del spawn con mercaderes ([guía](pack/README.md))
- `config.sh`: región, disco y tipos de máquina
- `crear.sh`: crea la red, la IP, el bucket y la máquina
- `servidor.sh`: órdenes del día a día
- `vm/`: lo que se ejecuta dentro de la máquina (`compose.yml` tiene los ajustes de Minecraft)
