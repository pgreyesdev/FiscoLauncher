# Coloca a los mercaderes en la calle del mercado del pueblo, sustituyendo a los que hubiera.
# Cada trato es: lo que paga el jugador (buy) y lo que recibe (sell). 10 monedas de un tipo valen 1 del siguiente:
# cobre (copper), hierro (iron), oro (gold), esmeralda (emerald), diamante (diamond).
tp @e[type=minecraft:villager,tag=fisco_mercader] 2818 -200 -697
kill @e[type=minecraft:villager,tag=fisco_mercader]

# Herrero
summon minecraft:villager 2812.5 70 -698.5 {Tags:["fisco_mercader"],NoAI:1b,Invulnerable:1b,PersistenceRequired:1b,Silent:1b,Rotation:[0.0f,0.0f],CustomNameVisible:1b,CustomName:'{"text":"Herrero","color":"gold"}',Xp:250,VillagerData:{profession:"minecraft:weaponsmith",level:5,type:"minecraft:plains"},Offers:{Recipes:[\
  {buy:{id:"lightmanscurrency:coin_iron",count:5},sell:{id:"minecraft:iron_sword",count:1},maxUses:2147483647,rewardExp:0b,priceMultiplier:0.0f,xp:0}, \
  {buy:{id:"lightmanscurrency:coin_iron",count:5},sell:{id:"minecraft:iron_pickaxe",count:1},maxUses:2147483647,rewardExp:0b,priceMultiplier:0.0f,xp:0}, \
  {buy:{id:"lightmanscurrency:coin_gold",count:2},sell:{id:"minecraft:iron_chestplate",count:1},maxUses:2147483647,rewardExp:0b,priceMultiplier:0.0f,xp:0}, \
  {buy:{id:"lightmanscurrency:coin_gold",count:1},sell:{id:"minecraft:shield",count:1},maxUses:2147483647,rewardExp:0b,priceMultiplier:0.0f,xp:0}, \
  {buy:{id:"lightmanscurrency:coin_iron",count:2},sell:{id:"minecraft:arrow",count:16},maxUses:2147483647,rewardExp:0b,priceMultiplier:0.0f,xp:0}, \
  {buy:{id:"lightmanscurrency:coin_gold",count:8},sell:{id:"minecraft:diamond",count:1},maxUses:2147483647,rewardExp:0b,priceMultiplier:0.0f,xp:0}, \
  {buy:{id:"lightmanscurrency:coin_emerald",count:5},sell:{id:"minecraft:netherite_upgrade_smithing_template",count:1},maxUses:2147483647,rewardExp:0b,priceMultiplier:0.0f,xp:0} \
]}}

# Minero
summon minecraft:villager 2816.5 70 -698.5 {Tags:["fisco_mercader"],NoAI:1b,Invulnerable:1b,PersistenceRequired:1b,Silent:1b,Rotation:[0.0f,0.0f],CustomNameVisible:1b,CustomName:'{"text":"Minero","color":"gold"}',Xp:250,VillagerData:{profession:"minecraft:mason",level:5,type:"minecraft:plains"},Offers:{Recipes:[\
  {buy:{id:"minecraft:coal",count:16},sell:{id:"lightmanscurrency:coin_copper",count:2},maxUses:2147483647,rewardExp:0b,priceMultiplier:0.0f,xp:0}, \
  {buy:{id:"minecraft:copper_ingot",count:16},sell:{id:"lightmanscurrency:coin_copper",count:3},maxUses:2147483647,rewardExp:0b,priceMultiplier:0.0f,xp:0}, \
  {buy:{id:"minecraft:iron_ingot",count:8},sell:{id:"lightmanscurrency:coin_copper",count:5},maxUses:2147483647,rewardExp:0b,priceMultiplier:0.0f,xp:0}, \
  {buy:{id:"minecraft:gold_ingot",count:8},sell:{id:"lightmanscurrency:coin_copper",count:8},maxUses:2147483647,rewardExp:0b,priceMultiplier:0.0f,xp:0}, \
  {buy:{id:"minecraft:redstone",count:16},sell:{id:"lightmanscurrency:coin_copper",count:3},maxUses:2147483647,rewardExp:0b,priceMultiplier:0.0f,xp:0}, \
  {buy:{id:"minecraft:lapis_lazuli",count:16},sell:{id:"lightmanscurrency:coin_copper",count:3},maxUses:2147483647,rewardExp:0b,priceMultiplier:0.0f,xp:0}, \
  {buy:{id:"minecraft:diamond",count:1},sell:{id:"lightmanscurrency:coin_gold",count:1},maxUses:2147483647,rewardExp:0b,priceMultiplier:0.0f,xp:0}, \
  {buy:{id:"minecraft:netherite_ingot",count:1},sell:{id:"lightmanscurrency:coin_emerald",count:1},maxUses:2147483647,rewardExp:0b,priceMultiplier:0.0f,xp:0} \
]}}

# Cazador
summon minecraft:villager 2812.5 70 -694.5 {Tags:["fisco_mercader"],NoAI:1b,Invulnerable:1b,PersistenceRequired:1b,Silent:1b,Rotation:[180.0f,0.0f],CustomNameVisible:1b,CustomName:'{"text":"Cazador","color":"gold"}',Xp:250,VillagerData:{profession:"minecraft:butcher",level:5,type:"minecraft:plains"},Offers:{Recipes:[\
  {buy:{id:"minecraft:rotten_flesh",count:32},sell:{id:"lightmanscurrency:coin_copper",count:3},maxUses:2147483647,rewardExp:0b,priceMultiplier:0.0f,xp:0}, \
  {buy:{id:"minecraft:bone",count:16},sell:{id:"lightmanscurrency:coin_copper",count:4},maxUses:2147483647,rewardExp:0b,priceMultiplier:0.0f,xp:0}, \
  {buy:{id:"minecraft:string",count:16},sell:{id:"lightmanscurrency:coin_copper",count:4},maxUses:2147483647,rewardExp:0b,priceMultiplier:0.0f,xp:0}, \
  {buy:{id:"minecraft:gunpowder",count:8},sell:{id:"lightmanscurrency:coin_iron",count:1},maxUses:2147483647,rewardExp:0b,priceMultiplier:0.0f,xp:0}, \
  {buy:{id:"minecraft:ender_pearl",count:4},sell:{id:"lightmanscurrency:coin_iron",count:1},maxUses:2147483647,rewardExp:0b,priceMultiplier:0.0f,xp:0}, \
  {buy:{id:"minecraft:blaze_rod",count:4},sell:{id:"lightmanscurrency:coin_iron",count:2},maxUses:2147483647,rewardExp:0b,priceMultiplier:0.0f,xp:0}, \
  {buy:{id:"minecraft:wither_skeleton_skull",count:1},sell:{id:"lightmanscurrency:coin_gold",count:2},maxUses:2147483647,rewardExp:0b,priceMultiplier:0.0f,xp:0}, \
  {buy:{id:"minecraft:nether_star",count:1},sell:{id:"lightmanscurrency:coin_emerald",count:3},maxUses:2147483647,rewardExp:0b,priceMultiplier:0.0f,xp:0} \
]}}

# Tabernera
summon minecraft:villager 2816.5 70 -694.5 {Tags:["fisco_mercader"],NoAI:1b,Invulnerable:1b,PersistenceRequired:1b,Silent:1b,Rotation:[180.0f,0.0f],CustomNameVisible:1b,CustomName:'{"text":"Tabernera","color":"gold"}',Xp:250,VillagerData:{profession:"minecraft:farmer",level:5,type:"minecraft:plains"},Offers:{Recipes:[\
  {buy:{id:"lightmanscurrency:coin_copper",count:3},sell:{id:"minecraft:bread",count:8},maxUses:2147483647,rewardExp:0b,priceMultiplier:0.0f,xp:0}, \
  {buy:{id:"lightmanscurrency:coin_copper",count:6},sell:{id:"minecraft:cooked_beef",count:8},maxUses:2147483647,rewardExp:0b,priceMultiplier:0.0f,xp:0}, \
  {buy:{id:"lightmanscurrency:coin_iron",count:3},sell:{id:"minecraft:golden_carrot",count:4},maxUses:2147483647,rewardExp:0b,priceMultiplier:0.0f,xp:0}, \
  {buy:{id:"lightmanscurrency:coin_gold",count:1},sell:{id:"minecraft:golden_apple",count:1},maxUses:2147483647,rewardExp:0b,priceMultiplier:0.0f,xp:0}, \
  {buy:{id:"lightmanscurrency:coin_diamond",count:2},sell:{id:"minecraft:enchanted_golden_apple",count:1},maxUses:2147483647,rewardExp:0b,priceMultiplier:0.0f,xp:0} \
]}}

# Mago
summon minecraft:villager 2822.5 70 -698.5 {Tags:["fisco_mercader"],NoAI:1b,Invulnerable:1b,PersistenceRequired:1b,Silent:1b,Rotation:[0.0f,0.0f],CustomNameVisible:1b,CustomName:'{"text":"Mago","color":"gold"}',Xp:250,VillagerData:{profession:"minecraft:librarian",level:5,type:"minecraft:plains"},Offers:{Recipes:[\
  {buy:{id:"lightmanscurrency:coin_iron",count:1},sell:{id:"irons_spellbooks:arcane_essence",count:4},maxUses:2147483647,rewardExp:0b,priceMultiplier:0.0f,xp:0}, \
  {buy:{id:"lightmanscurrency:coin_iron",count:5},sell:{id:"irons_spellbooks:common_ink",count:1},maxUses:2147483647,rewardExp:0b,priceMultiplier:0.0f,xp:0}, \
  {buy:{id:"lightmanscurrency:coin_gold",count:2},sell:{id:"irons_spellbooks:uncommon_ink",count:1},maxUses:2147483647,rewardExp:0b,priceMultiplier:0.0f,xp:0}, \
  {buy:{id:"lightmanscurrency:coin_gold",count:8},sell:{id:"irons_spellbooks:rare_ink",count:1},maxUses:2147483647,rewardExp:0b,priceMultiplier:0.0f,xp:0}, \
  {buy:{id:"lightmanscurrency:coin_gold",count:1},sell:{id:"irons_spellbooks:copper_spell_book",count:1},maxUses:2147483647,rewardExp:0b,priceMultiplier:0.0f,xp:0}, \
  {buy:{id:"lightmanscurrency:coin_iron",count:1},sell:{id:"minecraft:experience_bottle",count:4},maxUses:2147483647,rewardExp:0b,priceMultiplier:0.0f,xp:0}, \
  {buy:{id:"lightmanscurrency:coin_gold",count:5},sell:{id:"irons_spellbooks:upgrade_orb",count:1},maxUses:2147483647,rewardExp:0b,priceMultiplier:0.0f,xp:0} \
]}}

# Artificiero
summon minecraft:villager 2820.5 70 -694.5 {Tags:["fisco_mercader"],NoAI:1b,Invulnerable:1b,PersistenceRequired:1b,Silent:1b,Rotation:[180.0f,0.0f],CustomNameVisible:1b,CustomName:'{"text":"Artificiero","color":"gold"}',Xp:250,VillagerData:{profession:"minecraft:toolsmith",level:5,type:"minecraft:plains"},Offers:{Recipes:[\
  {buy:{id:"lightmanscurrency:coin_iron",count:2},sell:{id:"minecraft:gunpowder",count:4},maxUses:2147483647,rewardExp:0b,priceMultiplier:0.0f,xp:0}, \
  {buy:{id:"lightmanscurrency:coin_iron",count:5},sell:{id:"minecraft:tnt",count:2},maxUses:2147483647,rewardExp:0b,priceMultiplier:0.0f,xp:0}, \
  {buy:{id:"lightmanscurrency:coin_iron",count:1},sell:{id:"minecraft:flint_and_steel",count:1},maxUses:2147483647,rewardExp:0b,priceMultiplier:0.0f,xp:0}, \
  {buy:{id:"lightmanscurrency:coin_iron",count:4},sell:{id:"minecraft:ender_pearl",count:3},maxUses:2147483647,rewardExp:0b,priceMultiplier:0.0f,xp:0}, \
  {buy:{id:"lightmanscurrency:coin_gold",count:8},sell:{id:"minecraft:end_crystal",count:1},maxUses:2147483647,rewardExp:0b,priceMultiplier:0.0f,xp:0} \
]}}

# Banquera
summon minecraft:villager 2807.5 70 -698.5 {Tags:["fisco_mercader"],NoAI:1b,Invulnerable:1b,PersistenceRequired:1b,Silent:1b,Rotation:[0.0f,0.0f],CustomNameVisible:1b,CustomName:'{"text":"Banquera","color":"gold"}',Xp:250,VillagerData:{profession:"minecraft:cartographer",level:5,type:"minecraft:plains"},Offers:{Recipes:[\
  {buy:{id:"lightmanscurrency:coin_copper",count:2},sell:{id:"lightmanscurrency:wallet_leather",count:1},maxUses:2147483647,rewardExp:0b,priceMultiplier:0.0f,xp:0}, \
  {buy:{id:"lightmanscurrency:coin_iron",count:2},sell:{id:"lightmanscurrency:wallet_copper",count:1},maxUses:2147483647,rewardExp:0b,priceMultiplier:0.0f,xp:0}, \
  {buy:{id:"lightmanscurrency:coin_gold",count:1},sell:{id:"lightmanscurrency:wallet_iron",count:1},maxUses:2147483647,rewardExp:0b,priceMultiplier:0.0f,xp:0}, \
  {buy:{id:"lightmanscurrency:coin_gold",count:5},sell:{id:"lightmanscurrency:wallet_gold",count:1},maxUses:2147483647,rewardExp:0b,priceMultiplier:0.0f,xp:0}, \
  {buy:{id:"lightmanscurrency:coin_gold",count:5},sell:{id:"lightmanscurrency:vending_machine",count:1},maxUses:2147483647,rewardExp:0b,priceMultiplier:0.0f,xp:0} \
]}}

# Explorador
summon minecraft:villager 2824.5 70 -694.5 {Tags:["fisco_mercader"],NoAI:1b,Invulnerable:1b,PersistenceRequired:1b,Silent:1b,Rotation:[180.0f,0.0f],CustomNameVisible:1b,CustomName:'{"text":"Explorador","color":"gold"}',Xp:250,VillagerData:{profession:"minecraft:leatherworker",level:5,type:"minecraft:plains"},Offers:{Recipes:[\
  {buy:{id:"lightmanscurrency:coin_iron",count:2},sell:{id:"sophisticatedbackpacks:backpack",count:1},maxUses:2147483647,rewardExp:0b,priceMultiplier:0.0f,xp:0}, \
  {buy:{id:"lightmanscurrency:coin_iron",count:1},sell:{id:"minecraft:compass",count:1},maxUses:2147483647,rewardExp:0b,priceMultiplier:0.0f,xp:0}, \
  {buy:{id:"lightmanscurrency:coin_iron",count:2},sell:{id:"minecraft:spyglass",count:1},maxUses:2147483647,rewardExp:0b,priceMultiplier:0.0f,xp:0}, \
  {buy:{id:"lightmanscurrency:coin_iron",count:3},sell:{id:"minecraft:firework_rocket",count:8},maxUses:2147483647,rewardExp:0b,priceMultiplier:0.0f,xp:0}, \
  {buy:{id:"lightmanscurrency:coin_gold",count:1},sell:{id:"minecraft:recovery_compass",count:1},maxUses:2147483647,rewardExp:0b,priceMultiplier:0.0f,xp:0}, \
  {buy:{id:"lightmanscurrency:coin_emerald",count:1},sell:{id:"minecraft:totem_of_undying",count:1},maxUses:2147483647,rewardExp:0b,priceMultiplier:0.0f,xp:0} \
]}}
