# FiscoLauncher

Launcher propio para el servidor de Minecraft con mods (NeoForge 1.21.1).
Proyecto de aprendizaje.

## Estado
- [x] Descarga de Minecraft vanilla (jar, librerías, assets, nativos) con verificación SHA1
- [x] Arranque en modo sin cuenta (UUID offline igual al del servidor) y entrada directa al servidor (Quick Play)
- [x] Sincronización de mods desde un manifiesto propio (`src/core/modpack.ts`)
- [ ] Instalar NeoForge
- [ ] Descargar Java 21 automáticamente
- [ ] Interfaz con Electron
- [ ] Login con Microsoft (opcional)

## Probar por terminal
Necesitas Node 20+ y Java 21 instalados.

```
npm install
npm run cli -- --user TuNombre --version 1.21.1
npm run cli -- --user TuNombre --server mc.tudominio.es:25565
```

Descarga todo en `.minecraft-test/` y abre el juego.

## Estructura
- `src/core/download.ts`: descargas en paralelo con reintentos y SHA1
- `src/core/minecraft.ts`: manifiesto de versiones de Mojang, librerías, assets, nativos, herencia de versiones (NeoForge)
- `src/core/launch.ts`: construye el comando de Java (classpath, argumentos y reglas por sistema)
- `src/core/auth.ts`: perfil sin cuenta (UUID v3 de "OfflinePlayer:nombre")
- `src/core/modpack.ts`: manifiesto del pack y sincronización de mods
- `src/cli.ts`: lanzador de prueba por terminal
