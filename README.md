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
- [ ] Añadir mods al servidor desde el launcher
- [ ] Login con Microsoft (opcional)

## Conectarlo a tu servidor
Lo que viene de serie para todos los jugadores está en `config/launcher.json`. Cuando exista el servidor, pon en `manifestUrl` la dirección del manifiesto y vuelve a generar los instaladores. Cada jugador puede cambiar esa dirección y la del servidor en **Ajustes**.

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
- Sirve el manifiesto por HTTPS si puedes: los mods son programas que se ejecutan en el ordenador de cada jugador.
- Al ser sin cuenta, el servidor necesita `online-mode=false`, y entonces cualquiera puede entrar con el nombre de otro. Conviene protegerlo (por ejemplo, con un mod de contraseña).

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

Otras opciones: `--vanilla` (sin NeoForge), `--install-only` (no abre el juego), `--java ruta` y `--dir carpeta`.

## Instaladores
GitHub Actions crea los de Windows, macOS y Linux en cada pull request y en `main`. Al subir una etiqueta como `v0.2.0` los deja en una release en borrador.

No están firmados, así que Windows y macOS avisan al abrirlos por primera vez.

## Dónde se guarda todo
En la carpeta de datos de la aplicación (`%APPDATA%\fiscolauncher` en Windows, `~/Library/Application Support/fiscolauncher` en macOS, `~/.config/fiscolauncher` en Linux): `ajustes.json` y el juego en `juego/`. Los registros están en `juego/logs/`.

## Estructura
- `src/main.ts`, `src/preload.ts`: ventana de Electron y lo que puede pedir la interfaz
- `ui/`: la interfaz
- `src/core/game.ts`: orden de instalación completo
- `src/core/java.ts`: descarga de Java desde Mojang
- `src/core/neoforge.ts`: instalador de NeoForge en modo consola
- `src/core/minecraft.ts`: versiones de Mojang, librerías, assets y herencia de versiones
- `src/core/modpack.ts`: manifiesto del pack y sincronización de mods
- `src/core/launch.ts`: construye el comando de Java
- `src/core/settings.ts`: ajustes del jugador y configuración de serie
- `src/core/auth.ts`: perfil sin cuenta (UUID v3 de "OfflinePlayer:nombre")
- `src/core/download.ts`: descargas en paralelo con reintentos y SHA1
- `src/cli.ts`: launcher por terminal
