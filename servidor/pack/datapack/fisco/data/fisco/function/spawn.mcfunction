# Monta el spawn entero donde está quien la ejecuta: /function fisco:spawn
execute align xyz positioned ~.5 ~ ~.5 run function fisco:plaza
execute align xyz positioned ~.5 ~ ~.5 run function fisco:mercaderes
setworldspawn ~ ~ ~
gamerule spawnRadius 2
kill @e[type=minecraft:item,distance=..24,nbt={Item:{id:"minecraft:lantern"}}]
# La protección no se puede lanzar desde una función: la tiene que pedir un administrador con un clic.
tellraw @s {"text":"[Pulsa aquí para proteger el spawn]","color":"green","bold":true,"clickEvent":{"action":"run_command","value":"/oclaims server claim ~-40 ~-40 ~40 ~40"}}
