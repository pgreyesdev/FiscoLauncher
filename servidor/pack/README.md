# Facciones PvP en solitario o en dúo

46 mods para NeoForge 1.21.1, probados juntos, con sus ajustes y un spawn con mercaderes.

## Instalarlo

Antes, todos los jugadores deben tener el launcher que lee la lista de mods del servidor (PR 2): con uno anterior no podrán entrar.

Desde Cloud Shell, en la carpeta `servidor/`:

1. `./pack/aplicar.sh` copia los ajustes. Va primero para que los mods arranquen ya configurados.
2. `./servidor.sh importar pack/mods.txt` instala los mods en el servidor y en los launchers.
   Esta orden la trae el servicio de mods (PR 2).
3. Entra al juego como administrador, ponte donde quieras el centro de la plaza y escribe
   `/function fisco:spawn`. Después abre el chat y pulsa **[Pulsa aquí para proteger el spawn]**.

**Ojo con el paso 3:** allana 31x31 bloques y 8 de alto, y no se puede deshacer. Hazlo en un sitio sin nada construido.

Las estructuras nuevas (mazmorras, jefes) solo aparecen en zonas que nadie haya visitado todavía.

## Cómo se juega

| Qué | Cómo |
|---|---|
| Crear facción | `/oparties create` |
| Invitar a tu dúo | `/oparties member invite Nombre` (máximo 2 personas) |
| Reclamar terreno | `/oclaims claim`, 25 trozos de 16x16 por jugador |
| Intercambiar con alguien | `/lctrade Nombre`, y los dos tienen que aceptar |
| Vender a todos | Máquina expendedora de la Banquera, o la casa de subastas desde un terminal |

- **Asaltos:** una base ajena solo se rompe con explosivos. Con dinamita en la mano, clic derecho apuntando
  lejos la lanza encendida. Quien entra puede abrir los cofres con la mano vacía.
- **Combate:** desconectarse en plena pelea mata. Un golpe entre jugadores quita como mucho el 35 % de la vida.
  Los miembros de un dúo no se hacen daño.
- **Dinero:** sale de matar monstruos y jefes, de cofres y de vender a los mercaderes. 10 monedas de un tipo valen 1 del siguiente.

## Cambiar cosas

- Precios y mercaderes: `datapack/fisco/data/fisco/function/mercaderes.mcfunction`. Para recolocarlos sin rehacer
  la plaza, ponte en el centro y escribe `/function fisco:mercaderes`.
- Tamaño de las facciones y terreno: `data/config/openpartiesandclaims-server.toml`
- Daño máximo por golpe: `data/kubejs/startup_scripts/dano_pvp.js`
- Protección del spawn: `data/serverconfig/openpartiesandclaims-server-claim-config.toml`

Después de cambiar algo, repite `./pack/aplicar.sh`.

El chat de voz usa el puerto UDP 24454, que abre `./crear.sh` a partir del PR 2.
