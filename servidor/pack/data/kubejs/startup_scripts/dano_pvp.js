// Límite de daño entre jugadores: un solo golpe quita como mucho esta parte de la vida máxima.
// Se aplica al daño final, después de armadura y encantamientos. No afecta a los monstruos.
const MAXIMO_POR_GOLPE = 0.35

function limitarDano(event) {
  let victima = event.getEntity()
  if (!victima.isPlayer()) return
  let atacante = event.getSource().getActual()
  if (!atacante || !atacante.isPlayer()) return
  let tope = victima.getMaxHealth() * MAXIMO_POR_GOLPE
  if (event.getNewDamage() > tope) event.setNewDamage(tope)
}

NativeEvents.onEvent('net.neoforged.neoforge.event.entity.living.LivingDamageEvent$Pre', event => {
  // Un error sin capturar aquí tiraría el servidor.
  try {
    limitarDano(event)
  } catch (e) {
    console.error(`dano_pvp: ${e}`)
  }
})
