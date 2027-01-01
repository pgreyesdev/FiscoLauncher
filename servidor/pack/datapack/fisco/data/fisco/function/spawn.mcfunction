# Prepara el pueblo del spawn: punto de aparición, cajero, cofre de ender y mercaderes.
# Las coordenadas son las del pueblo que sale con la semilla de instalar.sh. En otro mundo no sirven.
setworldspawn 2818 70 -697 -90
gamerule spawnRadius 0
setblock 2804 70 -699 minecraft:ender_chest[facing=south]
setblock 2805 70 -699 lightmanscurrency:atm[facing=south]
function fisco:mercaderes
