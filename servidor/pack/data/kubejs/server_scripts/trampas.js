// Detecta a quien vuela, corre demasiado o anula el daño de caída. No expulsa a nadie: devuelve al
// jugador al último sitio bueno, lo apunta y, si se repite, avisa a los administradores.
// Ante la duda no hace nada: mods como Iron's Spells o Artifacts también mueven a los jugadores.
const VELOCIDAD_NORMAL = 10.8     // bloques por segundo. Correr saltando son unos 7
const ADELANTO_SEGUNDOS = 1.5     // lo que se puede adelantar de golpe, por los tirones de conexión
const TICKS_VOLANDO = 20          // ticks seguidos sin caer como se debería (más 20 para medirlo)
const AVISAR_DESDE = 3            // correcciones en 5 minutos para avisar a los administradores
const MAXIMO_REGISTRO = 200

const TrampasFlamenco = Java.loadClass('artifacts.component.ability.SwimInAir')
const TrampasParaguas = Java.loadClass('artifacts.item.UmbrellaItem')
const TrampasBlockPos = Java.loadClass('net.minecraft.core.BlockPos')
const TrampasCompoundTag = Java.loadClass('net.minecraft.nbt.CompoundTag')

const EFECTOS_QUE_MUEVEN = ['minecraft:levitation', 'minecraft:slow_falling', 'minecraft:jump_boost', 'minecraft:dolphins_grace']
const VEHICULOS_VIGILADOS = /^minecraft:(boat|chest_boat|horse|donkey|mule|skeleton_horse|zombie_horse)$/

const vigilados = {}

function margenTrampas(jugador, ms) {
  let id = String(jugador.uuid)
  global.trampasMargen[id] = Math.max(global.trampasMargen[id] || 0, Date.now() + ms)
}

function nuevoVigilado(jugador) {
  return {
    mundo: String(jugador.level.dimension),
    x: jugador.getX(), y: jugador.getY(), z: jugador.getZ(),
    ms: Date.now(), credito: null,
    caidas: [], malos: 0, quieto: 0, mentiras: 0, caida: 0,
    empujeX: 0, empujeY: 0, empujeZ: 0,
    bueno: null, avisos: [], saltos: [], turno: 0, raro: false, maxima: 0
  }
}

// Nada que toque o tenga justo debajo: ni suelo, ni agua, ni otra criatura o barca.
function estaEnElAire(nivel, cuerpo) {
  let caja = cuerpo.getBoundingBox()
  let x1 = Math.floor(caja.minX - 0.0625), x2 = Math.floor(caja.maxX + 0.0625)
  let y1 = Math.floor(caja.minY - 0.6), y2 = Math.floor(caja.maxY + 0.0625)
  let z1 = Math.floor(caja.minZ - 0.0625), z2 = Math.floor(caja.maxZ + 0.0625)
  for (let x = x1; x <= x2; x++) {
    for (let y = y1; y <= y2; y++) {
      for (let z = z1; z <= z2; z++) {
        if (!nivel.getBlockState(new TrampasBlockPos(x, y, z)).isAir()) return false
      }
    }
  }
  return nivel.getEntityCollisions(cuerpo, caja.expandTowards(0, -0.6, 0)).isEmpty()
}

function puedeMoverseRaro(jugador) {
  if (jugador.isCreative() || jugador.isSpectator() || jugador.getAbilities().mayfly) return true
  if (jugador.isFallFlying() || jugador.isAutoSpinAttack() || jugador.isSleeping() || !jugador.isAlive()) return true
  if (TrampasFlamenco.canSwim(jugador)) return true
  if (TrampasParaguas['isHoldingUmbrellaUpright(net.minecraft.world.entity.LivingEntity)'](jugador)) return true
  // Las habilidades de las armas dejan el arma en espera.
  let espera = jugador.getCooldowns()
  if (espera.isOnCooldown(jugador.getMainHandItem().getItem()) || espera.isOnCooldown(jugador.getOffhandItem().getItem())) {
    margenTrampas(jugador, 3000)
    return true
  }
  let raro = false
  jugador.getActiveEffects().forEach(e => {
    let id = String(e.getEffect().getRegisteredName())
    if (!id.startsWith('minecraft:') || EFECTOS_QUE_MUEVEN.indexOf(id) >= 0) raro = true
  })
  return raro
}

// Bloques por segundo que puede recorrer, según su velocidad y el suelo que pisa.
function velocidadPermitida(jugador, nivel) {
  let base = jugador.getAttributeValue('minecraft:generic.movement_speed') / (jugador.isSprinting() ? 1.3 : 1) / 0.1
  if (jugador.isInWater()) base = Math.max(base, jugador.getAttributeValue('neoforge:swim_speed'))
  let maxima = VELOCIDAD_NORMAL * Math.max(1, base)
  for (let i = 1; i <= 2; i++) {
    let suelo = nivel.getBlockState(TrampasBlockPos.containing(jugador.getX(), jugador.getY() + 0.4 - i, jugador.getZ()))
    if (suelo.getBlock().getFriction() > 0.65) return maxima * 2.5 // hielo
  }
  return maxima
}

function apuntarTrampa(jugador, v, tipo, detalle) {
  let ahora = Date.now()
  let sitio = `${Math.floor(v.x)} ${Math.floor(v.y)} ${Math.floor(v.z)}`
  console.warn(`trampas: ${jugador.username} ${tipo} (${detalle}) en ${v.mundo} ${sitio}, ping ${jugador.connection.latency()} ms`)
  let datos = jugador.server.persistentData
  let lista = datos.getList('fisco_trampas', 10)
  let t = new TrampasCompoundTag()
  t.putString('quien', jugador.username)
  t.putString('que', `${tipo} (${detalle})`)
  t.putString('donde', sitio)
  t.putLong('cuando', ahora)
  lista.add(t)
  while (lista.size() > MAXIMO_REGISTRO) lista.remove(0)
  datos.put('fisco_trampas', lista)

  v.avisos = v.avisos.filter(a => ahora - a < 300000)
  v.avisos.push(ahora)
  if (v.avisos.length % AVISAR_DESDE != 0) return
  jugador.server.getPlayerList().getPlayers().forEach(p => {
    if (!p.hasPermissions(2)) return
    p.sendSystemMessage(Text.of(`[Trampas] ${jugador.username}: ${tipo}, ${v.avisos.length} veces en 5 minutos (${sitio}). Mira /trampas`).gold())
  })
}

function sueloDebajo(nivel, v) {
  for (let y = Math.floor(v.y); y > nivel.getMinBuildHeight(); y--) {
    if (!nivel.getBlockState(TrampasBlockPos.containing(v.x, y - 1, v.z)).isAir()) return { x: v.x, y: y, z: v.z }
  }
  return null
}

function corregir(jugador, v, tipo, detalle) {
  apuntarTrampa(jugador, v, tipo, detalle)
  if (jugador.isPassenger()) jugador.stopRiding()
  let nivel = jugador.level
  let b = v.bueno || sueloDebajo(nivel, v)
  if (b) {
    jugador['teleportTo(net.minecraft.server.level.ServerLevel,double,double,double,float,float)'](
      nivel, b.x, b.y, b.z, jugador.yaw, jugador.pitch)
  }
  let nuevo = nuevoVigilado(jugador)
  nuevo.bueno = b
  nuevo.avisos = v.avisos
  vigilados[String(jugador.uuid)] = nuevo
}

function vigilar(jugador) {
  let id = String(jugador.uuid)
  let v = vigilados[id]
  let ahora = Date.now()
  let mundo = String(jugador.level.dimension)
  if (!v || v.mundo != mundo) {
    let nuevo = nuevoVigilado(jugador)
    if (v) nuevo.avisos = v.avisos
    vigilados[id] = nuevo
    margenTrampas(jugador, 3000)
    return
  }
  let nivel = jugador.level
  let x = jugador.getX(), y = jugador.getY(), z = jugador.getZ()
  let dx = x - v.x, dy = y - v.y, dz = z - v.z
  let avance = Math.sqrt(dx * dx + dz * dz)
  let segundos = Math.min((ahora - v.ms) / 1000, 10)
  v.x = x; v.y = y; v.z = z; v.ms = ahora

  // El servidor solo cambia de golpe este valor cuando él mismo empuja al jugador (un jefe, un arma...).
  let m = jugador.getDeltaMovement()
  let ex = m.x() - v.empujeX, ez = m.z() - v.empujeZ
  if (Math.sqrt(ex * ex + ez * ez) > 0.35 || (m.y() > 0.6 && m.y() - v.empujeY > 0.7)) margenTrampas(jugador, 3000)
  v.empujeX = m.x(); v.empujeY = m.y(); v.empujeZ = m.z()

  let montado = jugador.isPassenger()
  let vehiculo = montado ? jugador.getRootVehicle() : null
  let cuerpo = montado ? vehiculo : jugador
  // Un salto así es un teletransporte: /home, una perla, un hechizo... Más de 22 bloques de golpe no los
  // acepta Minecraft si no los ha movido el servidor. Los cortos sí podrían ser una trampa si se repiten.
  let lejos = dx * dx + dy * dy + dz * dz > 500
  if (lejos || (avance > 4 && segundos < 0.3)) {
    v.saltos = v.saltos.filter(s => ahora - s < 10000)
    if (!lejos) v.saltos.push(ahora)
    if (v.saltos.length <= 2) {
      v.bueno = null
      margenTrampas(jugador, 1000)
    }
  }
  // Lo que cuesta más de mirar, solo cada 4 ticks.
  if (v.turno++ % 4 == 0) {
    v.raro = puedeMoverseRaro(jugador)
    v.maxima = velocidadPermitida(jugador, nivel)
  }
  let libre = v.raro || (montado && !VEHICULOS_VIGILADOS.test(String(vehiculo.type)))
  if (libre || (global.trampasMargen[id] || 0) > ahora) {
    v.credito = null; v.caidas = []; v.malos = 0; v.quieto = 0; v.mentiras = 0; v.caida = 0
    return
  }

  // --- Velocidad: cada segundo da unos bloques de crédito, y moverse los gasta ---
  if (!montado) {
    let maxima = v.maxima
    let tope = maxima * ADELANTO_SEGUNDOS
    v.credito = (v.credito === null ? tope : Math.min(tope, v.credito)) + maxima * segundos - avance
    if (v.credito < 0) return corregir(jugador, v, 'se mueve demasiado rápido', `máximo ${maxima.toFixed(1)} bloques/s`)
  }

  // --- Vuelo: en el aire hay que caer cada vez más deprisa ---
  if (!estaEnElAire(nivel, cuerpo)) {
    let caida = v.caida - Math.min(dy, 0)
    let mintio = v.mentiras >= 3 && !montado && !jugador.isInWater() && !jugador.onClimbable()
    v.caidas = []; v.malos = 0; v.quieto = 0; v.mentiras = 0; v.caida = 0
    if (v.credito === null || v.credito > 0) v.bueno = { x: x, y: y, z: z }
    if (mintio && caida > 4) {
      apuntarTrampa(jugador, v, 'anula el daño de caída', `${Math.floor(caida)} bloques`)
      jugador.causeFallDamage(caida, 1, jugador.damageSources().fall())
    }
    return
  }
  // Lo que ha caído de verdad, frente a lo que cree el servidor: quien anula el daño dice que pisa suelo.
  v.caida = dy > 0 ? 0 : v.caida - dy
  if (!montado && v.caida > 5 && jugador.fallDistance < v.caida - 4) v.mentiras++
  if (dx == 0 && dy == 0 && dz == 0) {
    // Sin noticias suyas: lo normal es que se le haya cortado la conexión un momento.
    if (++v.quieto > 100) corregir(jugador, v, 'vuela', 'parado en el aire')
    return
  }
  v.caidas.push(dy)
  if (v.caidas.length < 20) return
  if (v.caidas.length > 20) v.caidas.shift()
  let antes = 0, despues = 0
  for (let i = 0; i < 10; i++) { antes += v.caidas[i]; despues += v.caidas[i + 10] }
  v.malos = antes - despues < 2 && despues > -15 ? v.malos + 1 : 0
  if (v.malos >= TICKS_VOLANDO) corregir(jugador, v, 'vuela', montado ? 'en vehículo' : 'sin caer')
}

PlayerEvents.tick(event => {
  if (event.level.isClientSide()) return
  try {
    vigilar(event.player)
  } catch (e) {
    console.error(`trampas: ${e}`)
  }
})

// Los golpes empujan, pero las caídas no.
EntityEvents.afterHurt('minecraft:player', event => {
  if (String(event.source.getType()) != 'fall') margenTrampas(event.entity, 2500)
})
PlayerEvents.respawned(event => { margenTrampas(event.player, 3000) })
PlayerEvents.loggedIn(event => { margenTrampas(event.player, 5000) })
PlayerEvents.loggedOut(event => {
  delete vigilados[String(event.player.uuid)]
  delete global.trampasMargen[String(event.player.uuid)]
})

ServerEvents.commandRegistry(event => {
  const { commands: Commands } = event
  event.register(Commands.literal('trampas').requires(o => o.hasPermission(2)).executes(ctx => {
    let lista = ctx.source.getServer().persistentData.getList('fisco_trampas', 10)
    let decir = texto => ctx.source.sendSystemMessage(Text.of(texto))
    if (lista.size() == 0) { decir('No hay nada apuntado'); return 0 }
    for (let i = Math.max(0, lista.size() - 15); i < lista.size(); i++) {
      let t = lista.getCompound(i)
      let hace = Math.round((Date.now() - t.getLong('cuando')) / 60000)
      decir(`Hace ${hace} min, ${t.getString('quien')} ${t.getString('que')} en ${t.getString('donde')}`)
    }
    return lista.size()
  }))
})
