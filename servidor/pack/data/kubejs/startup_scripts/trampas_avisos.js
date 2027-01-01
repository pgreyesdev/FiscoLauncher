// Parte de server_scripts/trampas.js que necesita avisos de otros mods: apunta cuándo un hechizo o una
// explosión puede mover a un jugador, para no tomarlo por una trampa, e impide pegar a través de paredes.
global.trampasMargen = {}

function darMargen(entidad, ms) {
  if (!entidad || !entidad.isPlayer()) return
  let id = String(entidad.uuid)
  global.trampasMargen[id] = Math.max(global.trampasMargen[id] || 0, Date.now() + ms)
}

function alOcurrir(evento, accion) {
  NativeEvents.onEvent(evento, event => {
    // Un error sin capturar aquí tiraría el servidor.
    try {
      accion(event)
    } catch (e) {
      console.error(`trampas: ${e}`)
    }
  })
}

alOcurrir('io.redspace.ironsspellbooks.api.events.SpellOnCastEvent', event => darMargen(event.getEntity(), 4000))
alOcurrir('io.redspace.ironsspellbooks.api.events.SpellTeleportEvent', event => darMargen(event.getEntity(), 2000))
alOcurrir('net.neoforged.neoforge.event.entity.EntityTeleportEvent', event => darMargen(event.getEntity(), 2000))
alOcurrir('net.neoforged.neoforge.event.level.ExplosionEvent$Detonate', event => {
  event.getAffectedEntities().forEach(e => darMargen(e, 4000))
})

const TrampasVec3 = Java.loadClass('net.minecraft.world.phys.Vec3')
const TrampasClip = Java.loadClass('net.minecraft.world.level.ClipContext')
const TrampasClipBloque = Java.loadClass('net.minecraft.world.level.ClipContext$Block')
const TrampasClipAgua = Java.loadClass('net.minecraft.world.level.ClipContext$Fluid')

// Basta con que se vea una parte del cuerpo: ojos, pecho, pies o los lados.
function seVen(atacante, victima) {
  let c = victima.getBoundingBox()
  let x = (c.minX + c.maxX) / 2, y = (c.minY + c.maxY) / 2, z = (c.minZ + c.maxZ) / 2
  let puntos = [[x, c.maxY - 0.1, z], [x, y, z], [x, c.minY + 0.1, z], [c.minX, y, z], [c.maxX, y, z], [x, y, c.minZ], [x, y, c.maxZ]]
  let ojos = atacante.getEyePosition()
  return puntos.some(p => {
    let rayo = new TrampasClip(ojos, new TrampasVec3(p[0], p[1], p[2]), TrampasClipBloque.COLLIDER, TrampasClipAgua.NONE, atacante)
    return String(atacante.level.clip(rayo).getType()) == 'MISS'
  })
}

alOcurrir('net.neoforged.neoforge.event.entity.player.AttackEntityEvent', event => {
  let atacante = event.getEntity(), victima = event.getTarget()
  if (atacante.level.isClientSide() || !victima.isPlayer()) return
  if (!seVen(atacante, victima)) event.setCanceled(true)
})
