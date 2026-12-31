// Clic derecho apuntando al aire (o a algo lejano) con dinamita en la mano: la lanza encendida.
// Dentro de una base ajena no se pueden colocar bloques, así que es la forma de seguir abriendo camino.
const PrimedTnt = Java.loadClass('net.minecraft.world.entity.item.PrimedTnt')

ItemEvents.rightClicked('minecraft:tnt', event => {
  let jugador = event.player
  let mirada = jugador.getLookAngle()
  let tnt = new PrimedTnt(event.level, jugador.x, jugador.y + 0.7, jugador.z, jugador)
  tnt.addMotion(mirada.x() * 0.9, mirada.y() * 0.9, mirada.z() * 0.9)
  event.level.addFreshEntity(tnt)
  if (!jugador.isCreative()) event.item.shrink(1)
  jugador.getCooldowns().addCooldown(event.item.item, 40)
  jugador.swing(event.hand, true)
})
