# Construye la plaza (31x31) centrada en quien ejecuta la función. OJO: allana 8 bloques de alto y no se puede deshacer.
fill ~-15 ~ ~-15 ~15 ~7 ~15 minecraft:air
fill ~-15 ~-4 ~-15 ~15 ~-2 ~15 minecraft:stone_bricks
fill ~-15 ~-1 ~-15 ~15 ~-1 ~15 minecraft:polished_andesite
fill ~-14 ~-1 ~-14 ~14 ~-1 ~14 minecraft:stone_bricks
fill ~-2 ~-1 ~-15 ~2 ~-1 ~15 minecraft:polished_andesite
fill ~-15 ~-1 ~-2 ~15 ~-1 ~2 minecraft:polished_andesite
fill ~-3 ~-1 ~-3 ~3 ~-1 ~3 minecraft:chiseled_stone_bricks
fill ~-2 ~-1 ~-2 ~2 ~-1 ~2 minecraft:polished_andesite

# Puestos: cuatro postes, mostrador y toldo
# Herrero
fill ~-10 ~ ~-13 ~-10 ~2 ~-13 minecraft:spruce_fence
fill ~-10 ~ ~-9 ~-10 ~2 ~-9 minecraft:spruce_fence
fill ~-6 ~ ~-13 ~-6 ~2 ~-13 minecraft:spruce_fence
fill ~-6 ~ ~-9 ~-6 ~2 ~-9 minecraft:spruce_fence
fill ~-10 ~3 ~-13 ~-6 ~3 ~-9 minecraft:red_wool
fill ~-9 ~3 ~-12 ~-7 ~3 ~-10 minecraft:white_wool
setblock ~-7 ~2 ~-10 minecraft:lantern[hanging=true]
# Minero
fill ~-2 ~ ~-13 ~-2 ~2 ~-13 minecraft:spruce_fence
fill ~-2 ~ ~-9 ~-2 ~2 ~-9 minecraft:spruce_fence
fill ~2 ~ ~-13 ~2 ~2 ~-13 minecraft:spruce_fence
fill ~2 ~ ~-9 ~2 ~2 ~-9 minecraft:spruce_fence
fill ~-2 ~3 ~-13 ~2 ~3 ~-9 minecraft:light_gray_wool
fill ~-1 ~3 ~-12 ~1 ~3 ~-10 minecraft:white_wool
setblock ~1 ~2 ~-10 minecraft:lantern[hanging=true]
# Cazador
fill ~6 ~ ~-13 ~6 ~2 ~-13 minecraft:spruce_fence
fill ~6 ~ ~-9 ~6 ~2 ~-9 minecraft:spruce_fence
fill ~10 ~ ~-13 ~10 ~2 ~-13 minecraft:spruce_fence
fill ~10 ~ ~-9 ~10 ~2 ~-9 minecraft:spruce_fence
fill ~6 ~3 ~-13 ~10 ~3 ~-9 minecraft:orange_wool
fill ~7 ~3 ~-12 ~9 ~3 ~-10 minecraft:white_wool
setblock ~9 ~2 ~-10 minecraft:lantern[hanging=true]
# Tabernera
fill ~-10 ~ ~9 ~-10 ~2 ~9 minecraft:spruce_fence
fill ~-10 ~ ~13 ~-10 ~2 ~13 minecraft:spruce_fence
fill ~-6 ~ ~9 ~-6 ~2 ~9 minecraft:spruce_fence
fill ~-6 ~ ~13 ~-6 ~2 ~13 minecraft:spruce_fence
fill ~-10 ~3 ~9 ~-6 ~3 ~13 minecraft:yellow_wool
fill ~-9 ~3 ~10 ~-7 ~3 ~12 minecraft:white_wool
setblock ~-7 ~2 ~12 minecraft:lantern[hanging=true]
# Mago
fill ~-2 ~ ~9 ~-2 ~2 ~9 minecraft:spruce_fence
fill ~-2 ~ ~13 ~-2 ~2 ~13 minecraft:spruce_fence
fill ~2 ~ ~9 ~2 ~2 ~9 minecraft:spruce_fence
fill ~2 ~ ~13 ~2 ~2 ~13 minecraft:spruce_fence
fill ~-2 ~3 ~9 ~2 ~3 ~13 minecraft:purple_wool
fill ~-1 ~3 ~10 ~1 ~3 ~12 minecraft:white_wool
setblock ~1 ~2 ~12 minecraft:lantern[hanging=true]
# Artificiero
fill ~6 ~ ~9 ~6 ~2 ~9 minecraft:spruce_fence
fill ~6 ~ ~13 ~6 ~2 ~13 minecraft:spruce_fence
fill ~10 ~ ~9 ~10 ~2 ~9 minecraft:spruce_fence
fill ~10 ~ ~13 ~10 ~2 ~13 minecraft:spruce_fence
fill ~6 ~3 ~9 ~10 ~3 ~13 minecraft:black_wool
fill ~7 ~3 ~10 ~9 ~3 ~12 minecraft:white_wool
setblock ~9 ~2 ~12 minecraft:lantern[hanging=true]
# Banquera
fill ~-13 ~ ~-2 ~-13 ~2 ~-2 minecraft:spruce_fence
fill ~-13 ~ ~2 ~-13 ~2 ~2 minecraft:spruce_fence
fill ~-9 ~ ~-2 ~-9 ~2 ~-2 minecraft:spruce_fence
fill ~-9 ~ ~2 ~-9 ~2 ~2 minecraft:spruce_fence
fill ~-13 ~3 ~-2 ~-9 ~3 ~2 minecraft:green_wool
fill ~-12 ~3 ~-1 ~-10 ~3 ~1 minecraft:white_wool
setblock ~-10 ~2 ~1 minecraft:lantern[hanging=true]
# Explorador
fill ~9 ~ ~-2 ~9 ~2 ~-2 minecraft:spruce_fence
fill ~9 ~ ~2 ~9 ~2 ~2 minecraft:spruce_fence
fill ~13 ~ ~-2 ~13 ~2 ~-2 minecraft:spruce_fence
fill ~13 ~ ~2 ~13 ~2 ~2 minecraft:spruce_fence
fill ~9 ~3 ~-2 ~13 ~3 ~2 minecraft:blue_wool
fill ~10 ~3 ~-1 ~12 ~3 ~1 minecraft:white_wool
setblock ~12 ~2 ~1 minecraft:lantern[hanging=true]

# Cajeros para cambiar monedas y faroles en las esquinas
setblock ~-12 ~ ~-4 lightmanscurrency:atm
setblock ~-12 ~ ~4 lightmanscurrency:atm
setblock ~-12 ~ ~3 minecraft:ender_chest[facing=east]
fill ~-14 ~ ~-14 ~-14 ~2 ~-14 minecraft:stone_brick_wall
setblock ~-14 ~3 ~-14 minecraft:lantern
fill ~-14 ~ ~14 ~-14 ~2 ~14 minecraft:stone_brick_wall
setblock ~-14 ~3 ~14 minecraft:lantern
fill ~14 ~ ~-14 ~14 ~2 ~-14 minecraft:stone_brick_wall
setblock ~14 ~3 ~-14 minecraft:lantern
fill ~14 ~ ~14 ~14 ~2 ~14 minecraft:stone_brick_wall
setblock ~14 ~3 ~14 minecraft:lantern
setblock ~-5 ~ ~-5 minecraft:stone_brick_wall
setblock ~-5 ~1 ~-5 minecraft:lantern
setblock ~-5 ~ ~5 minecraft:stone_brick_wall
setblock ~-5 ~1 ~5 minecraft:lantern
setblock ~5 ~ ~-5 minecraft:stone_brick_wall
setblock ~5 ~1 ~-5 minecraft:lantern
setblock ~5 ~ ~5 minecraft:stone_brick_wall
setblock ~5 ~1 ~5 minecraft:lantern
