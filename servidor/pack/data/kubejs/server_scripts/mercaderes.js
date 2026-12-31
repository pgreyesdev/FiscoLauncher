// Nadie puede cambiar el nombre a los mercaderes del spawn ni usar huevos generadores con ellos.
ItemEvents.entityInteracted(event => {
  if (!event.target.tags.contains('fisco_mercader')) return
  if (event.item.id == 'minecraft:name_tag' || event.item.id.endsWith('_spawn_egg')) event.cancel()
})
