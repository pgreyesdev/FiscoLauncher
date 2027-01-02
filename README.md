# FiscoLauncher

Launcher propio para el servidor de Minecraft con mods (NeoForge 1.21.1).
Proyecto de aprendizaje.

El jugador escribe su nombre y pulsa **Jugar**: el launcher descarga Java 21, Minecraft, NeoForge y los mods, y entra en el servidor. La primera vez baja alrededor de 1 GB; después solo lo que haya cambiado.

## Estado
- [x] Descarga de Minecraft vanilla con verificación SHA1
- [x] Arranque en modo sin cuenta (UUID offline igual al del servidor) y entrada directa al servidor (Quick Play)
- [x] Sincronización de mods desde un manifiesto propio
- [x] Instalar NeoForge
- [x] Descargar Java 21 automáticamente
- [x] Interfaz con Electron
- [x] Instaladores para Windows, macOS y Linux
- [x] Solicitar mods para el servidor desde el launcher
- [x] Shaders opcionales para cada jugador (Iris)
- [x] Ver más lejos, opcional para cada jugador (Distant Horizons)
- [ ] Login con Microsoft (opcional)

## Pedir mods
En la pestaña **Mods** cualquier jugador invitado ve el catálogo de Modrinth y solicita los que le gusten. Si el dueño los acepta, el servidor hace una copia del mundo, se reinicia y comprueba que arranca. Si no arranca, los quita. A los jugadores se les descargan al pulsar **Jugar**. Cómo se aceptan está en [servidor/README.md](servidor/README.md#mods-desde-el-launcher).

## Shaders
Cada jugador los activa en **Ajustes**. El launcher añade [Iris](https://modrinth.com/mod/iris) y el shader [Complementary Reimagined](https://modrinth.com/shader/complementary-reimagined) solo en su PC, sin tocar el servidor. Otros shaders (`.zip`) van en `juego/shaderpacks/` y se eligen dentro del juego. Las versiones están fijadas en `src/core/shaders.ts`: si cambias la versión de Sodium del servidor, comprueba que Iris sigue funcionando.

## Ver más lejos
Cada jugador lo activa en **Ajustes**. El launcher añade [Distant Horizons](https://modrinth.com/mod/distanthorizons) solo en su PC, y dibuja a lo lejos el terreno por el que ya ha pasado. **No lo pongas en el servidor:** enviaría a todos terreno que no han visitado, con las bases de los demás. Lo guardado está en `juego/Distant_Horizons_server_data/` y se puede borrar si ocupa mucho. Al activarlo, la memoria sube a 6 GB si el PC tiene 16 GB o más. La versión y los ajustes de serie están en `src/core/distanthorizons.ts`.

## Conectarlo a tu servidor
Lo que viene de serie para todos los jugadores está en `config/launcher.json`. Pon en `manifestUrl` la dirección que da `./servidor.sh mods` (el servidor crea el manifiesto solo) y vuelve a generar los instaladores. Cada jugador puede cambiar esa dirección y la del servidor en **Ajustes**.

El manifiesto es un JSON como este:

```json
{
  "name": "Servidor de Fisco",
  "minecraft": "1.21.1",
  "loader": { "type": "neoforge", "version": "21.1.269" },
  "server": { "host": "mc.tudominio.es", "port": 25565 },
  "mods": [
    { "file": "ejemplo-1.0.jar", "url": "https://tudominio.es/mods/ejemplo-1.0.jar", "sha1": "…40 caracteres…" }
  ]
}
```

- La versión de NeoForge debe ser la misma que la del servidor.
- Con manifiesto, la carpeta `mods/` queda siempre igual que la lista: se borran los `.jar` que no estén en ella. Sin manifiesto, no se toca.
- Si el manifiesto no responde, se usa la última copia descargada.
- Si la dirección termina en `#sha256=…`, el launcher solo acepta el servidor que tenga ese certificado. Así va cifrado sin necesitar un dominio. Sin eso, sirve el manifiesto por HTTPS si puedes: los mods son programas que se ejecutan en el ordenador de cada jugador.
- Al ser sin cuenta, el servidor necesita `online-mode=false`, y entonces cualquiera puede entrar con el nombre de otro. Conviene protegerlo (por ejemplo, con un mod de contraseña).

## Discord
El servidor de Discord se prepara con un programa: [discord/README.md](discord/README.md).

## Jugar sin FiscoLauncher
En [Mods del servidor](https://github.com/pgreyesdev/FiscoLauncher/releases/tag/mods) están la versión, todos los mods y un `.mrpack` para Modrinth App o Prism Launcher. La [web del .zip](https://pgreyesdev.github.io/FiscoLauncher/) (`sitio/`) junta todos los mods en el navegador de cada jugador, porque varios no permiten repartir su archivo. Se activa una vez en Settings > Pages > Source > GitHub Actions. GitHub Actions lee la lista del servidor cada media hora y actualiza las dos páginas si ha cambiado (`.github/workflows/mods.yml`). Si el servidor está apagado, se queda la última. GitHub pausa esa tarea si pasan 60 días sin cambios en el repositorio: se reactiva en la pestaña Actions.

## Desarrollo
Necesitas Node 22 o posterior.

```
npm install
npm start        # abre el launcher
npm test         # pruebas automáticas, sin internet
npm run dist     # crea el instalador de tu sistema en release/
```

También se puede probar por terminal, con todo en `.minecraft-test/`:

```
npm run cli -- --user TuNombre
npm run cli -- --user TuNombre --server mc.tudominio.es:25565 --manifest https://tudominio.es/pack.json
```

Otras opciones: `--vanilla` (sin NeoForge), `--shaders`, `--distant-horizons`, `--install-only` (no abre el juego), `--java ruta` y `--dir carpeta`.

## Instaladores
GitHub Actions crea los de Windows, macOS y Linux en cada pull request y en `main`.

Para publicar una versión, sube el número de `version` en `package.json` (`npm version --no-git-tag-version 0.3.1`) y llévalo a `main`. Se publica sola en [Releases](https://github.com/pgreyesdev/FiscoLauncher/releases/latest), siempre que `manifestUrl` esté puesto en `config/launcher.json`.

En Windows, el launcher busca versiones nuevas al abrirse, las descarga y las instala al cerrarlo. El repositorio tiene que ser público. En macOS y Linux hay que descargar el instalador otra vez.

Quien pueda escribir en este repositorio puede instalar programas en el PC de todos los jugadores: activa la verificación en dos pasos en GitHub.

No están firmados, así que Windows y macOS avisan al abrirlos por primera vez.

## Dónde se guarda todo
En la carpeta de datos de la aplicación (`%APPDATA%\fiscolauncher` en Windows, `~/Library/Application Support/fiscolauncher` en macOS, `~/.config/fiscolauncher` en Linux): `ajustes.json` y el juego en `juego/`. Los registros están en `juego/logs/`.

## Estructura
- `src/main.ts`, `src/preload.ts`: ventana de Electron y lo que puede pedir la interfaz
- `src/updater.ts`: actualización automática en Windows
- `ui/`: la interfaz
- `src/core/game.ts`: orden de instalación completo
- `src/core/java.ts`: descarga de Java desde Mojang
- `src/core/neoforge.ts`: instalador de NeoForge en modo consola
- `src/core/minecraft.ts`: versiones de Mojang, librerías, assets y herencia de versiones
- `src/core/modpack.ts`: manifiesto del pack y sincronización de mods
- `src/core/shaders.ts`: Iris y el shader de serie, para quien los active
- `src/core/distanthorizons.ts`: Distant Horizons, para quien lo active
- `src/core/requestmods.ts`: catálogo de Modrinth y solicitudes de mods
- `src/core/pinned.ts`: conexión cifrada con el servidor comprobando su certificado
- `src/core/launch.ts`: construye el comando de Java
- `src/core/settings.ts`: ajustes del jugador y configuración de serie
- `src/core/auth.ts`: perfil sin cuenta (UUID v3 de "OfflinePlayer:nombre")
- `src/core/download.ts`: descargas en paralelo con reintentos y SHA1
- `src/cli.ts`: launcher por terminal
