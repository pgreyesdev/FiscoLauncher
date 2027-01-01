# Facciones PvP en solitario o en dúo

48 mods para NeoForge 1.21.1, probados juntos, con sus ajustes y un pueblo medieval como spawn, con mercaderes.

## Instalarlo

Antes, todos los jugadores deben tener el launcher que lee la lista de mods del servidor (PR 2): con uno anterior no podrán entrar.

Desde Cloud Shell, en la carpeta `servidor/`, cuando no juegue nadie:

1. `./servidor.sh importar pack/mods.txt` instala los mods en el servidor y en los launchers.
   Esta orden la trae el servicio de mods (PR 2).
2. `./pack/aplicar.sh --mundo-nuevo` copia los ajustes y empieza un mundo nuevo con el pueblo, los
   mercaderes y la protección ya puestos. Antes hace una copia de seguridad.

El mundo anterior no se borra: se queda en la máquina, en `/opt/minecraft/mundo.antes-FECHA`. Los jugadores
invitados, los administradores y las contraseñas se mantienen; inventarios, construcciones y facciones empiezan de cero.
Para volver atrás del todo, mods incluidos, usa `./servidor.sh copias` y `./servidor.sh restaurar ARCHIVO`.

El pueblo lo genera el mod [Epic Structures: Villages](https://modrinth.com/datapack/epic-structures-villages)
en x 2818, z -697, siempre igual con la semilla que pone `instalar.sh`. Si cambias la semilla o la versión de ese mod,
habrá que buscar otro pueblo y cambiar las coordenadas.

## Cómo se juega

| Qué | Cómo |
|---|---|
| Crear facción | `/oparties create` |
| Invitar a tu dúo | `/oparties member invite Nombre` (máximo 2 personas) |
| Reclamar terreno | `/oclaims claim`, 25 trozos de 16x16 por jugador |
| Volver al spawn | `/spawn` |
| Guardar un home | `/sethome nombre`, 3 como máximo. Repetir el nombre lo cambia de sitio |
| Ir a un home, verlos o borrar uno | `/home nombre`, `/homes`, `/delhome nombre` |
| Ver los warps e ir a uno | `/warps`, `/warp nombre` |
| Intercambiar con alguien | `/lctrade Nombre`, y los dos tienen que aceptar |
| Vender a todos | Máquina expendedora de la Banquera, o la casa de subastas desde un terminal |

- **Asaltos:** una base ajena solo se rompe con explosivos. Con dinamita en la mano, clic derecho apuntando
  lejos la lanza encendida. Quien entra puede abrir los cofres con la mano vacía.
- **Combate:** desconectarse en plena pelea mata. Un golpe entre jugadores quita como mucho el 35 % de la vida.
  Los miembros de un dúo no se hacen daño.
- **Viajes:** hay que estar 5 segundos quieto, y se cancelan al moverse o recibir daño. No se puede viajar durante
  los 30 segundos de combate con otro jugador. No se puede guardar un home en terreno ajeno ni en el spawn, ni
  volver a uno cuyo terreno haya reclamado otra facción.
- **Dinero:** sale de matar monstruos y jefes, de cofres y de vender a los mercaderes. 10 monedas de un tipo valen 1 del siguiente.

## Warps

Los crea un administrador y los usa todo el mundo. Ponte en el sitio y escribe `/setwarp nombre`; se borran con
`/delwarp nombre`. El sitio no queda protegido: para que nadie pueda pegar ni romper allí, escribe también
`/oclaims server claim`, que protege el trozo de 16x16 en el que estás.

Los warps y los homes se guardan dentro del mundo: un mundo nuevo empieza sin ellos.

## Trampas

Todo va en el servidor: los jugadores no tienen que instalar nada y da igual el launcher que usen.

- **Ver minerales a través de la piedra:** el mod AntiXray envía minerales falsos mezclados con los de verdad.
  Los que dan a una cueva sí se envían, porque cualquiera puede verlos.
- **Calcular los minerales con la semilla:** está a la vista en `instalar.sh`, así que `minerales.py` los cambia de
  sitio con números que solo están en la máquina. Afecta al terreno que se genere después de instalarlo.
- **Volar, correr demasiado o anular el daño de caída:** se devuelve al jugador al último sitio bueno, o se le aplica
  el daño. Nadie es expulsado. A la tercera vez en 5 minutos se avisa en el chat a los administradores conectados,
  y `/trampas` muestra las últimas 15, también las que pasaron sin nadie delante.
- **Pegar desde lejos o a través de paredes:** el golpe no cuenta.

Lo que **no** se puede evitar desde el servidor: ver a jugadores, cofres o cuevas a través de las paredes cuando están
cerca, apuntar o hacer clic de forma automática, y las trampas pequeñas, como correr un poco más de la cuenta.
Durante unos segundos después de un hechizo, un golpe o una habilidad no se vigila el movimiento, y tampoco volando
con élitros: se prefiere dejar pasar algo antes que molestar a quien juega limpio.

## Cambiar cosas

- Margen de velocidad y de vuelo, y cuándo avisar: las primeras líneas de `data/kubejs/server_scripts/trampas.js`
- Qué minerales se ocultan: `data/config/antixray.toml`
- Número de homes y segundos de espera: las primeras líneas de `data/kubejs/server_scripts/viajes.js`
- Precios y mercaderes: `datapack/fisco/data/fisco/function/mercaderes.mcfunction`. Después de aplicarlo, entra
  como administrador, ve al mercado y escribe `/function fisco:mercaderes`.
- Tamaño de las facciones y terreno: `data/config/openpartiesandclaims-server.toml`
- Daño máximo por golpe: `data/kubejs/startup_scripts/dano_pvp.js`
- Protección del spawn: `data/serverconfig/openpartiesandclaims-server-claim-config.toml`

Después de cambiar algo, repite `./pack/aplicar.sh` (sin `--mundo-nuevo`, para conservar el mundo).

El chat de voz usa el puerto UDP 24454, que abre `./crear.sh` a partir del PR 2.
