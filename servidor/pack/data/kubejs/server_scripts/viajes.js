// /spawn, /warp y /home. Los warps los crea un administrador y los usa todo el mundo.
// Los homes son de cada jugador. Todo se guarda dentro del mundo (kubejs_persistent_data.nbt).
const MAXIMO_HOMES = 3
const ESPERA_SEGUNDOS = 5 // quieto y sin recibir daño antes de viajar

const CombateViajes = Java.loadClass('me.toastymop.combatlog.util.TagData')
const TerrenoViajes = Java.loadClass('xaero.pac.common.server.api.OpenPACServerAPI')
const BlockPosViajes = Java.loadClass('net.minecraft.core.BlockPos')
const CompoundTagViajes = Java.loadClass('net.minecraft.nbt.CompoundTag')
const HeightmapViajes = Java.loadClass('net.minecraft.world.level.levelgen.Heightmap$Types')

// Viajes en cuenta atrás, por UUID del jugador.
const viajesPendientes = {}

function avisarViaje(jugador, texto, color) {
  jugador.sendSystemMessage(Text.of(texto).color(color))
}
const errorViaje = (jugador, texto) => { avisarViaje(jugador, texto, 'red'); return 0 }
const exitoViaje = (jugador, texto) => { avisarViaje(jugador, texto, 'green'); return 1 }

// ---------- Datos ----------

function carpetaViajes(raiz, clave) {
  if (!raiz.contains(clave)) raiz.put(clave, new CompoundTagViajes())
  return raiz.getCompound(clave)
}
const listaWarps = server => carpetaViajes(server.persistentData, 'fisco_warps')
const listaHomes = jugador =>
  carpetaViajes(carpetaViajes(jugador.server.persistentData, 'fisco_homes'), String(jugador.uuid))

function nombresDe(lista) {
  let nombres = []
  lista.getAllKeys().forEach(n => { nombres.push(String(n)) })
  return nombres.sort()
}

function guardarSitio(lista, nombre, jugador) {
  let sitio = new CompoundTagViajes()
  sitio.putString('mundo', String(jugador.level.dimension))
  sitio.putDouble('x', jugador.getX())
  sitio.putDouble('y', jugador.getY())
  sitio.putDouble('z', jugador.getZ())
  sitio.putDouble('giro', jugador.yaw)
  sitio.putDouble('mirada', jugador.pitch)
  lista.put(nombre, sitio)
}

function leerSitio(lista, nombre) {
  let s = lista.getCompound(nombre)
  return {
    mundo: String(s.getString('mundo')),
    x: s.getDouble('x'), y: s.getDouble('y'), z: s.getDouble('z'),
    giro: s.getDouble('giro'), mirada: s.getDouble('mirada')
  }
}

// ---------- Comprobaciones ----------

// Terreno reclamado por alguien que no es el jugador ni su dúo. Las zonas del servidor también cuentan.
function esTerrenoAjeno(jugador, mundo, x, y, z) {
  let api = TerrenoViajes.get(jugador.server)
  let trozo = api.getServerClaimsManager()['get(net.minecraft.resources.ResourceLocation,net.minecraft.core.BlockPos)'](
    mundo, BlockPosViajes.containing(x, y, z))
  if (!trozo) return false
  let propietario = String(trozo.getPlayerId())
  if (propietario == String(jugador.uuid)) return false
  let grupo = api.getPartyManager().getPartyByMember(jugador.uuid)
  return !grupo || !grupo.getMemberInfo(trozo.getPlayerId())
}

// Cabe de pie, no es lava ni fuego, y hay suelo o agua como mucho tres bloques más abajo.
function sePuedeAparecer(jugador, nivel, x, y, z) {
  let caja = jugador.getDimensions('standing').makeBoundingBox(x, y, z).deflate(0.05)
  if (!nivel.noBlockCollision(jugador, caja)) return false
  for (let i = 0; i <= 3; i++) {
    let pos = BlockPosViajes.containing(x, y + 0.1 - i, z)
    let bloque = nivel.getBlockState(pos)
    let id = String(bloque.id)
    if (id == 'minecraft:lava' || id == 'minecraft:fire' || id == 'minecraft:soul_fire') return false
    if (id == 'minecraft:water' || !bloque.getCollisionShape(nivel, pos).isEmpty()) return true
  }
  return false
}

// El punto de aparición del mundo, o el primer hueco que haya encima.
function sitioSpawn(jugador) {
  let nivel = jugador.server.overworld()
  let p = nivel.getSharedSpawnPos()
  let x = p.getX() + 0.5
  let z = p.getZ() + 0.5
  let y = p.getY()
  nivel.getChunk(p)
  let limite = nivel.getMaxBuildHeight()
  while (y < limite && !sePuedeAparecer(jugador, nivel, x, y, z)) y++
  if (y >= limite) y = nivel.getHeight(HeightmapViajes.MOTION_BLOCKING, p.getX(), p.getZ())
  return { mundo: 'minecraft:overworld', x: x, y: y, z: z, giro: nivel.getSharedSpawnAngle(), mirada: 0 }
}

// ---------- Viaje ----------

// buscar() devuelve el destino, y se llama al terminar la cuenta, por si ha cambiado mientras tanto.
function prepararViaje(jugador, titulo, esHome, buscar) {
  if (!jugador.isAlive()) return 0
  if (CombateViajes.getCombat(jugador)) return errorViaje(jugador, 'No puedes viajar en combate')
  viajesPendientes[String(jugador.uuid)] = {
    titulo: titulo, esHome: esHome, buscar: buscar,
    mundo: String(jugador.level.dimension),
    x: jugador.getX(), y: jugador.getY(), z: jugador.getZ(),
    quedan: ESPERA_SEGUNDOS * 20
  }
  return 1
}

function cancelarViaje(jugador, motivo) {
  let id = String(jugador.uuid)
  if (!viajesPendientes[id]) return
  delete viajesPendientes[id]
  jugador.displayClientMessage(Text.of(''), true)
  errorViaje(jugador, `Viaje cancelado: ${motivo}`)
}

function terminarViaje(jugador, viaje) {
  let d = viaje.buscar()
  if (!d) return errorViaje(jugador, 'Ese sitio ya no existe')
  let nivel = jugador.server.getLevel(d.mundo)
  if (!nivel) return errorViaje(jugador, 'Ese mundo ya no existe')
  if (viaje.esHome && esTerrenoAjeno(jugador, d.mundo, d.x, d.y, d.z)) {
    return errorViaje(jugador, 'No puedes ir: ese terreno ahora es de otra facción')
  }
  if (!sePuedeAparecer(jugador, nivel, d.x, d.y, d.z)) {
    return errorViaje(jugador, 'No puedes ir: el sitio está tapado, sin suelo o con lava')
  }
  jugador.stopRiding()
  // KubeJS añade otra teleportTo con los mismos parámetros: hay que decir cuál.
  jugador['teleportTo(net.minecraft.server.level.ServerLevel,double,double,double,float,float)'](nivel, d.x, d.y, d.z, d.giro, d.mirada)
  jugador.resetFallDistance()
  jugador.displayClientMessage(Text.of(`Has llegado: ${viaje.titulo}`).green(), true)
}

PlayerEvents.tick(event => {
  let jugador = event.player
  let id = String(jugador.uuid)
  let viaje = viajesPendientes[id]
  if (!viaje) return
  if (CombateViajes.getCombat(jugador)) return cancelarViaje(jugador, 'estás en combate')
  let dx = jugador.getX() - viaje.x
  let dy = jugador.getY() - viaje.y
  let dz = jugador.getZ() - viaje.z
  if (String(jugador.level.dimension) != viaje.mundo || dx * dx + dy * dy + dz * dz > 0.5) {
    return cancelarViaje(jugador, 'te has movido')
  }
  if (viaje.quedan <= 0) {
    delete viajesPendientes[id]
    terminarViaje(jugador, viaje)
    return
  }
  if (viaje.quedan % 20 == 0) {
    jugador.displayClientMessage(Text.of(`${viaje.titulo}: no te muevas, ${viaje.quedan / 20} s`).yellow(), true)
  }
  viaje.quedan--
})

EntityEvents.afterHurt('minecraft:player', event => {
  if (event.damage > 0) cancelarViaje(event.entity, 'te han hecho daño')
})

PlayerEvents.loggedOut(event => { delete viajesPendientes[String(event.player.uuid)] })

// ---------- Órdenes ----------

function irAHome(jugador, nombre) {
  let homes = listaHomes(jugador)
  let nombres = nombresDe(homes)
  if (nombres.length == 0) return errorViaje(jugador, 'No tienes ningún home. Ponte donde quieras y escribe /sethome')
  // Con un solo home no hace falta decir cuál.
  if (!nombre) nombre = nombres.length == 1 ? nombres[0] : 'casa'
  if (!homes.contains(nombre)) return errorViaje(jugador, `No tienes ese home. Los tuyos: ${nombres.join(', ')}`)
  return prepararViaje(jugador, `Home ${nombre}`, true, () => {
    let actuales = listaHomes(jugador)
    return actuales.contains(nombre) ? leerSitio(actuales, nombre) : null
  })
}

function ponerHome(jugador, nombre) {
  let homes = listaHomes(jugador)
  let nombres = nombresDe(homes)
  let existe = homes.contains(nombre)
  if (!existe && nombres.length >= MAXIMO_HOMES) {
    return errorViaje(jugador, `Ya tienes ${MAXIMO_HOMES} homes: ${nombres.join(', ')}. Borra uno con /delhome nombre`)
  }
  let mundo = String(jugador.level.dimension)
  if (esTerrenoAjeno(jugador, mundo, jugador.getX(), jugador.getY(), jugador.getZ())) {
    return errorViaje(jugador, 'Aquí no puedes: este terreno no es tuyo ni de tu dúo')
  }
  if (!jugador.onGround()) return errorViaje(jugador, 'Ponte de pie en el suelo para guardar el home')
  guardarSitio(homes, nombre, jugador)
  return exitoViaje(jugador, existe
    ? `Home ${nombre} cambiado a este sitio`
    : `Home ${nombre} guardado (${nombres.length + 1} de ${MAXIMO_HOMES}). Vuelve con /home ${nombre}`)
}

ServerEvents.commandRegistry(event => {
  const { commands: Commands, arguments: Arguments } = event
  // Minecraft no deja escrito en el registro qué ha fallado en una orden, así que se hace aquí.
  const ejecutar = (jugador, accion) => {
    try {
      return accion()
    } catch (e) {
      console.error(`viajes: ${e}`)
      return errorViaje(jugador, 'Algo ha fallado. Avisa al administrador')
    }
  }
  // jugador y nombre en minúsculas, o un aviso si el nombre no vale.
  const conNombre = accion => ctx => {
    let jugador = ctx.source.getPlayerOrException()
    let nombre = String(Arguments.STRING.getResult(ctx, 'nombre')).trim().toLowerCase()
    if (!/^[a-z0-9_áéíóúüñ-]{1,16}$/.test(nombre)) {
      return errorViaje(jugador, 'El nombre debe ser una sola palabra de hasta 16 letras o números')
    }
    return ejecutar(jugador, () => accion(jugador, nombre))
  }
  const sinNombre = accion => ctx => {
    let jugador = ctx.source.getPlayerOrException()
    return ejecutar(jugador, () => accion(jugador))
  }
  const argumento = (accion, sugerir) => {
    let nodo = Commands.argument('nombre', Arguments.GREEDY_STRING.create(event)).executes(conNombre(accion))
    if (!sugerir) return nodo
    return nodo.suggests((ctx, builder) => {
      let jugador = ctx.source.getPlayer()
      let escrito = String(builder.getRemaining()).toLowerCase()
      if (jugador) nombresDe(sugerir(jugador)).filter(n => n.startsWith(escrito)).forEach(n => { builder.suggest(n) })
      return builder.buildFuture()
    })
  }
  const warpsDe = jugador => listaWarps(jugador.server)

  event.register(Commands.literal('spawn').executes(sinNombre(jugador =>
    prepararViaje(jugador, 'Spawn', false, () => sitioSpawn(jugador)))))

  event.register(Commands.literal('home')
    .executes(sinNombre(jugador => irAHome(jugador, null)))
    .then(argumento(irAHome, listaHomes)))

  event.register(Commands.literal('sethome')
    .executes(sinNombre(jugador => ponerHome(jugador, 'casa')))
    .then(argumento(ponerHome, listaHomes)))

  event.register(Commands.literal('delhome').then(argumento((jugador, nombre) => {
    let homes = listaHomes(jugador)
    if (!homes.contains(nombre)) return errorViaje(jugador, 'No tienes ningún home con ese nombre')
    homes.remove(nombre)
    return exitoViaje(jugador, `Home ${nombre} borrado`)
  }, listaHomes)))

  event.register(Commands.literal('homes').executes(sinNombre(jugador => {
    let homes = listaHomes(jugador)
    let nombres = nombresDe(homes)
    if (nombres.length == 0) return exitoViaje(jugador, 'No tienes ningún home. Ponte donde quieras y escribe /sethome')
    avisarViaje(jugador, `Tus homes (${nombres.length} de ${MAXIMO_HOMES}):`, 'gold')
    nombres.forEach(n => {
      let s = leerSitio(homes, n)
      avisarViaje(jugador, `- ${n}: ${Math.floor(s.x)} ${Math.floor(s.y)} ${Math.floor(s.z)}`, 'yellow')
    })
    return nombres.length
  })))

  const verWarps = jugador => {
    let nombres = nombresDe(warpsDe(jugador))
    return exitoViaje(jugador, nombres.length == 0 ? 'Todavía no hay warps' : `Warps: ${nombres.join(', ')}. Viaja con /warp nombre`)
  }
  event.register(Commands.literal('warps').executes(sinNombre(verWarps)))

  event.register(Commands.literal('warp')
    .executes(sinNombre(verWarps))
    .then(argumento((jugador, nombre) => {
      if (!warpsDe(jugador).contains(nombre)) return errorViaje(jugador, 'No existe ese warp. Míralos con /warps')
      return prepararViaje(jugador, `Warp ${nombre}`, false, () => {
        let warps = warpsDe(jugador)
        return warps.contains(nombre) ? leerSitio(warps, nombre) : null
      })
    }, warpsDe)))

  const soloAdmin = nodo => nodo.requires(origen => origen.hasPermission(2))
  event.register(soloAdmin(Commands.literal('setwarp')).then(argumento((jugador, nombre) => {
    guardarSitio(warpsDe(jugador), nombre, jugador)
    return exitoViaje(jugador, `Warp ${nombre} guardado en este sitio`)
  }, warpsDe)))

  event.register(soloAdmin(Commands.literal('delwarp')).then(argumento((jugador, nombre) => {
    let warps = warpsDe(jugador)
    if (!warps.contains(nombre)) return errorViaje(jugador, 'No existe ese warp')
    warps.remove(nombre)
    return exitoViaje(jugador, `Warp ${nombre} borrado`)
  }, warpsDe)))
})
