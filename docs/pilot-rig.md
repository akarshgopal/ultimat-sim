# The $100k rig: kiln, array and parts list

The second stage of [the plan](plan.md), designed down to the parts. Every table here is printed by `node scripts/pilot-rig.cjs`.

**What comes out.** A 55.7 kWp array on three inverters and a continuous kiln that makes 106 kg of lime a day averaged over a Corpus Christi year, 143 in June and 49 in December, at 1.83 kWh per kg. The parts come to $89,771, $103,236 with 15% contingency. No wages are in that figure. 82% of the money is prices read off a seller's page or a published fee schedule; 18% is still estimates.

What the design found:

1. **The kiln makes about 106 kg/day, not 150.** A kiln this small loses 2,287 W through its walls whether it is burning or not. That is 28% of the energy it uses over a year and the reason it needs 1.83 kWh per kg when the reaction and the heat leaving with the product need 1.12.
2. **A bed of stone conducts heat poorly, and that sizes the kiln.** Heat crosses a packed bed mostly by radiation from lump to lump, and a lump with a shell of lime passes on little of what it absorbs. The bed's conductivity works out at 1.2 W/mK. To keep the elements under their limit the bed is 70 mm thick and the stone is 8–14 mm.
3. **The lime has to be cooled in air, so none of its heat comes back.** Lime cooling in CO₂ takes the CO₂ back up. That costs 0.9 MJ per kg and is why the process needs 1.12 kWh per kg and not 1.03.
4. **The array costs $516 per kWp in parts, not $350.** Modules are $269 of it at the pallet price. Anchoring for a 140 mph coast is $104 per kWp on its own. The plan's gate of $350 at this size cannot be met on this coast at retail prices; the gate needs restating as each line against the design's line, with the wind zone named.
5. **Holding the kiln hot overnight on a battery buys little.** With no battery the kiln makes 95 kg/day; four units make it 106; eight make it 112. The kiln coasts and the morning sun repays the heat.
6. **The parts and contingency come to $3,236 more than $100k** before any wages. The largest lines after the modules are the ground screws, the stone with its haulage, and the inverters. Dropping the batteries would bring it under, at 95 kg/day. The inverters do run without one ("able to run with or without battery in off-grid mode", [inverter manual](https://eg4electronics.com/wp-content/uploads/2024/09/EG4-12000XP-Manual.pdf)), but the maker warns the output voltage is then unstable and recommends a battery. Heater elements tolerate that; the PLC, relays and fans would need a small supply of their own.

## The kiln

A vertical slot. Stone goes in at the top, is warmed by the CO₂ rising against it, passes between two heated walls, and leaves at the bottom as lime through a section cooled by air. The CO₂ leaves at the top.

|  |  |
|---|---|
| lump burn time, theory | 0.17–0.41 h for 8–14 mm with the bed's centre at 950 °C against a front at 886 °C; measured 2 h for 30 mm; designed 3 h |
| bed conductivity | 1.18 W/mK by radiation between lumps |
| heat per kg lime | 4.05 MJ = 1.124 kWh (reaction 3.02, lime 0.92, exhaust 0.10) |
| hot zone | 52.1 L, 82 kg stone, max 15.6 kg lime/h |
| at max rate | 17.6 kW into the bed, 11.8 kW/m², bed centre 950 °C, wall face 1,126 °C, elements 1,168 °C |
| lining, hot zone | 459 W/m², brick/blanket joint 944 °C, skin 71 °C |
| standing loss | 2,287 W = 54.9 kWh/day |
| outer size | 0.84 × 1.24 × 2.42 m |
| warm-up | 113 kWh |
| elements | 8 × 2.7 kW at 240 V = 22 kW; 37.2 m each, 298 m (977 ft); 1.26 W/cm² against 1.89 allowed; coil 35.1 m in 58.6 m of groove; fits true |

**Why heated walls and not hot gas.** The plan said elements would heat recirculated CO₂. That needs a fan moving gas at 900 °C or more, and no stock part for that was found at this size. Here the elements sit in grooved insulating brick behind a wall of silicon carbide kiln shelves and the shelves radiate into the bed. Kanthal's own handbook recommends a plate of silicon carbide or heat-resistant steel between elements and load for its conductivity ([handbook, 2001](https://www.ibt.co.il/uploaded_files/documents/file1359965681_U3423.pdf)).

**Front temperature.** The gas in the slot is nearly pure CO₂. Calcium carbonate reaches 1 atm of CO₂ between 1,100 K and 1,200 K in the NBS tables ([NSRDS-NBS 30](https://nvlpubs.nist.gov/nistpubs/Legacy/NSRDS/nbsnsrds30.pdf)); interpolating gives 886 °C. Stone below that does not burn.

**Burn time.** A lump burns from the outside in. Above 950 °C and 20 mm the rate is set by heat reaching the reaction front, not by chemistry ([Cheng and Specht](https://www.ltv.ovgu.de/ltv_media/Downloads/Forschung/Cheng-p-480.pdf)). With heat as the only resistance, a sphere of radius R in a bed at T against a front at T_f burns out in

t = ρΔh / (T − T_f) × [R/(3α) + R²/(6λ)]

with α from radiation among lumps and λ = 0.6 W/mK for the lime shell (measured range 0.3–0.85, [Sandaka and Specht](https://repository.up.ac.za/items/57bec367-a489-44b3-b42b-fbeffc264b0e)). At the bed's centre, the coldest place, a 14 mm lump takes 0.4 h. A lab furnace took 2 h to bring 30 mm stone to 98% at 1,000 °C in air ([Mirzaei et al. 2022](https://doi.org/10.24425/ams.2022.141454)). The slot holds stone between the heated walls for 3 h: seven times the theory at the centre, and 1.5 times the measurement on stone twice the size.

**Heat through the bed.** The radiant conductivity of a packed bed is k = 4·F·σ·d·T³, with the exchange factor F from Breitbach and Barthels' model, which lowers F when the lumps themselves conduct poorly (formula as given in [van der Meer's thesis](https://repository.nwu.ac.za/bitstreams/8d565a0a-358f-453e-a710-f0714a4b14d0/download)). For 11 mm lumps with a lime shell it gives 1.2 W/mK. Conduction through the gas and the contact points is left out, so the true figure is somewhat higher. The earlier version of this design guessed 3 W/mK and a 100 mm bed; at the sourced figure that bed would have overheated the elements. With heat entering both faces of a 70 mm bed, the wall face runs 176 °C above the centre at the slot's top rate.

**Elements.** Eight 240 V circuits of 2.7 kW, each 37 m of 13 gauge (1.83 mm) Kanthal A-1 wound as a 10 mm coil and laid in grooves 25 mm apart. The gauge was chosen on price: 13 gauge is $0.84 a foot from a kiln supplier and 12 gauge was $4.15 at the only other seller found. Resistivity 1.45 Ω·mm²/m, 1.04 times that when hot, emissivity 0.70, limit 1,400 °C ([Kanthal appliance handbook](https://www.classe.cornell.edu/~dms79/D-lineNotes/components/Kanthal-heating-wire.pdf)). Kanthal's furnace handbook gives the most a wire in grooves should carry against furnace temperature (Fig. 4, read off the chart): 2.9 W/cm² at 1,100 °C, 2.4 at 1,200 °C, for wire of 3 mm or more; a furnace temperature of 1,250 °C at most; coil diameter 5–8 wire diameters and pitch 2–3. The rig's wire is thinner than 3 mm, which the handbook says must carry less without saying how much; the script allows it 70% of the chart, and that 70% is an estimate. The wire carries 1.26 W/cm² against 1.89 allowed. The chart assumes thyristor control and the handbook takes off another 20% for on-off switching; the rig switches with solid-state relays in bursts of a second or so, and even with the 20% off the allowance is 1.51. No US seller of 3 mm wire by the foot was found.

**Lining.** 114 mm of insulating firebrick and eight 25 mm layers of ceramic fibre blanket around the hot zone, four around the rest. Conductivities are from the makers' tables ([Morgan K-23 brick](https://www.morganthermalceramics.com/media/9429/k-ifb-series_eng.pdf), [Cerablanket 128 kg/m³](https://www.morganthermalceramics.com/media/3993/cerablanket_cerchem-blankets_eng.pdf)); the bricks in the parts list are BNZ grades of the same class, whose own tables were not opened.

**Cooling the lime.** Fresh lime in CO₂ below 886 °C turns back to carbonate, quickly at first. A published design for a kiln heated by hot CO₂ cools its lime in air for that reason and puts an unheated soaking zone between the two gases to keep them apart ([Novel lime calcination system, ACS Omega 2020](https://pmc.ncbi.nlm.nih.gov/articles/PMC7594146/)). The rig does the same: a small blower pushes air up through the bottom 0.6 m and a fan draws it off below the heated walls. How much air gets into the CO₂, and how much CO₂ the lime takes back in the short stretch between the walls and the air, are measured, not predicted.

**Bridging.** A round opening blocks when it is under about six particle diameters ([Purdue notes](https://engineering.purdue.edu/~wassgren/teaching/ME30800/Examples/dim_anal_18.pdf)) and a slot needs about half the width of a round opening ([AIChE CEP, 2013](https://www.aiche.org/sites/default/files/cep/20131125_1.pdf)). The slot is five times the largest lump.

**What is not designed.** The feed hopper's double flap and the discharge gate are a fabricator's job from a sketch. How well they seal sets the purity of the CO₂, which is a gate.

### What the remaining estimates move

Each number that is still an estimate, pushed to both ends of a plausible range. None changes whether the kiln works; the two that move its energy most are how hot the unheated zones run and the allowance for openings.

| estimate | used | range | kg/day | kWh/kg | elements °C | still fits |
|---|---|---|---|---|---|---|
| lump emissivity | 0.8 | 0.6–0.9 | 105–106 | 1.84–1.83 | 1,174–1,166 | yes |
| lime shell conductivity, W/mK | 0.6 | 0.3–0.85 | 103–107 | 1.88–1.81 | 1,213–1,145 | yes |
| bed voidage | 0.42 | 0.38–0.46 | 108–102 | 1.84–1.83 | 1,200–1,140 | yes |
| shelf conductivity, W/mK | 15 | 5–40 | 104–106 | 1.86–1.82 | 1,196–1,159 | yes |
| element-to-shelf exchange | 0.65 | 0.5–0.8 | 105–106 | 1.84–1.83 | 1,176–1,163 | yes |
| outside film, W/m²K | 10 | 6–15 | 106–106 | 1.83–1.83 | 1,168–1,168 | yes |
| end zones mean inside, °C | 500 | 400–650 | 108–100 | 1.78–1.94 | 1,168–1,168 | yes |
| openings allowance | 0.15 | 0.05–0.3 | 109–100 | 1.77–1.94 | 1,168–1,168 | yes |
| exhaust, °C | 150 | 100–300 | 106–104 | 1.82–1.88 | 1,166–1,174 | yes |
| lime leaving the slot, °C | 1050 | 950–1120 | 107–105 | 1.80–1.86 | 1,164–1,171 | yes |
| auxiliaries, W | 250 | 150–500 | 107–101 | 1.80–1.92 | 1,168–1,168 | yes |
| battery usable share | 0.9 | 0.8–1 | 105–107 | 1.84–1.83 | 1,168–1,168 | yes |

## The array

|  |  |
|---|---|
| modules bought | 108 (62.6 kWp) |
| on inverters | 96 in 12 strings of 8 = 55.7 kWp |
| string Voc, coldest morning | 455 V (limit 480) |
| string Vmp, 25 °C / hot | 341 / 305 V (tracker 120–385) |
| tracker short-circuit current | 28.7 A (limit 44) |
| tracker current, power | 27.2 A (limit 35), 9.28 kW (limit 12) |
| fits | true |
| tent rows | 2 × 30.0 m long × 4.49 m wide, ridge 0.40 m above the eaves |
| purlins, legs | 40 pieces, 120 legs, 1,007 kg = 3.75 kg per m² of module |
| ground | 329 m² |
| wind | 140 mph gust: 2,399 Pa at full stagnation (module rated 2,400 Pa uplift); ceiling 645 kN on the array, 7.2 kN on each of 90 ground screws; dead weight 42 kN |

Panels stand in east-west tents at 10°, long side up the slope, on two galvanized purlins per slope that run the length of the row. Strings of eight stay under the inverter's 480 V down to a cell temperature of about −39 °C; the coldest reading listed for Corpus Christi is about −11 °C. The inverter takes two strings per tracker ([spec sheet](https://eg4electronics.com/wp-content/uploads/2024/10/EG4-12000XP-Spec-Sheet.pdf)), so 96 modules need three inverters and no combiner boxes. East slopes and west slopes go on separate trackers. Module figures are from [its datasheet](https://a1solarstore.com/var/attachments/product/18660/7703c63d88036db488ec32d8b3972a3c.pdf).

The full-size [array design](designs/solar-array.md) has no inverters: strings feed a DC bus. The rig tests that on one string of eight modules wired straight to a heater bank. The other four of the 108 bought are spares, two of them used to measure soiling, one washed and one not.

**Wind.** The city's design gust for an unoccupied structure is 140 mph ([City bulletin 021](https://www.corpuschristitx.gov/media/iiflluoc/tdi-windstorm-update-to-2024-icc-codes.pdf)). Its full stagnation pressure is 2,399 Pa, which is also the module's rated uplift load. If that pressure lifted every module at once the array would pull 645 kN against 42 kN of its own weight, 7.2 kN on each ground screw. A real tent sees a fraction of that, set by the code's pressure coefficients; working that out and stamping the drawings is the structural engineer's job in the parts list. The screws are sold for a ground mount rated to 185 mph, but their pull-out strength is not on the page. Ballast is not an option: it would take about 60 t of concrete.

## A day in each month

Half-hour steps on the simulator's own profile for the site. The array first carries the standing loss, then repays any heat the kiln lost while unpowered, then burns stone up to the slot's rate; what is left charges the battery and the rest is curtailed. "Coasting" is hours with neither sun nor battery.

| month | array kWh | lime kg | burning h | coasting h | curtailed kWh | kWh/kg |
|---|---|---|---|---|---|---|
| Jan | 138 | 61 | 4.5 | 14.5 | 0 | 2.28 |
| Feb | 166 | 83 | 6.0 | 11.0 | 0 | 1.99 |
| Mar | 209 | 110 | 7.5 | 6.5 | 10 | 1.81 |
| Apr | 249 | 126 | 9.0 | 5.5 | 30 | 1.74 |
| May | 273 | 137 | 9.5 | 5.0 | 41 | 1.69 |
| Jun | 287 | 143 | 10.0 | 4.5 | 48 | 1.67 |
| Jul | 282 | 140 | 10.0 | 4.5 | 46 | 1.68 |
| Aug | 271 | 134 | 9.0 | 5.5 | 44 | 1.70 |
| Sep | 223 | 116 | 8.5 | 6.5 | 16 | 1.78 |
| Oct | 196 | 102 | 7.5 | 7.0 | 6 | 1.86 |
| Nov | 144 | 66 | 5.5 | 13.5 | 0 | 2.20 |
| Dec | 124 | 49 | 4.0 | 15.0 | 0 | 2.53 |

Over the year: 106 kg/day, 38.6 t/yr, 1.83 kWh/kg, standing loss 28% of the energy used, 9% curtailed

A campaign of 240 days: 25.4 t lime from 44.3 t stone

## Parts

"opened" means the seller's page, price list or fee schedule was opened and the figure read from it in December 2026. "listed" means the price was seen in a search listing only. "estimate" means nobody was asked.

| group | item | qty | unit | $ each | $ | price | note |
|---|---|---|---|---|---|---|---|
| array | [SolarSpace 580 W TOPCon bifacial module, pallet of 36](https://a1solarstore.com/solarspace-580w-solar-panel-144-cell-bifacial-ss8-72hd-580n-wholesale-36-panels-per-pallet.html) | 3 | pallet | 5,612.40 | 16,837 | opened | $155.90 a module, $0.27/W |
| array | [Pallet freight](https://www.portlandiaelectric.supply/pages/freight-shipping) | 3 | pallet | 395.00 | 1,185 | opened | one distributor's flat pallet rate, re-quoted after order |
| array | [Galvanized C purlin 4 × 2 in × 25 ft, Houston (tent rails and legs)](https://www.ironrodsteel.com/product/cee-purlin-4x2x25-galv/) | 40 | piece | 59.75 | 2,390 | opened | gauge not stated on the page; $73.75 for 16 ga 4 × 2.5 in elsewhere |
| array | Steel delivery, Houston to site | 1 | lot | 600.00 | 600 | estimate |  |
| array | [Module mid clamp, 30–40 mm frame](https://signaturesolar.com/top-rack-mid-clamp-px2n/) | 216 | piece | 1.79 | 387 | opened | made for a rail system; fit to purlin to be checked |
| array | Bolts and nuts for clamps and purlin joints | 456 | piece | 1.00 | 456 | estimate |  |
| array | [Ground screw, 46 in, with bracket](https://signaturesolar.com/chiko-usa-lawn-lizard-46-in-ground-screw/) | 90 | piece | 70.00 | 6,300 | opened | sold for a ground mount rated to 185 mph; pull-out per screw not stated |
| array | [PV wire 10 AWG copper, 500 ft red + 500 ft black](https://signaturesolar.com/500-ft-10-awg-copper-pv-wire-black-and-red-30-amp/) | 3 | set | 568.57 | 1,706 | opened | voltage rating not stated on the page |
| array | [MC4 connector pair](https://signaturesolar.com/staubli-mc4-connectors-male-and-female-12awg-10-awg/) | 40 | pair | 4.60 | 184 | opened |  |
| array | [DC isolator, 4 pole, 2 strings, 700 V 32 A](https://signaturesolar.com/dc-disconnect-rooftop-isolator-switch-by-imo/) | 7 | unit | 89.68 | 628 | opened | one per tracker and one for the direct string; the inverter takes two strings per tracker, so no combiner |
| array | [Bare copper #6, 315 ft](https://elliottelectric.com/P/Item/COP/BARE6S0L315) | 1 | reel | 318.39 | 318 | opened |  |
| array | [Ground rod 5/8 in × 8 ft](https://www.elliottelectric.com/P/Item/GAV/6258/) | 4 | piece | 40.33 | 161 | opened |  |
| array | [Apogee SP-110 pyranometer](https://www.apogeeinstruments.com/sp-110-ss-self-powered-pyranometer/) | 2 | unit | 255.00 | 510 | opened | one per slope |
| array | [DATAQ DI-2008 logger, 8 thermocouple or voltage inputs](https://www.dataq.com/products/di-2008/) | 1 | unit | 599.00 | 599 | opened | module temperatures and irradiance |
| array | Thermocouples for module backs | 6 | piece | 15.00 | 90 | estimate |  |
| power | [EG4 12000XP inverter, 12 kW, two trackers](https://signaturesolar.com/eg4-12000xp-off-grid-inverter-v2-xzfe/) | 3 | unit | 1,899.99 | 5,700 | opened | backordered when read; $2,589 at another seller |
| power | [Eco-Worthy 48 V 100 Ah rack battery, 5.12 kWh](https://www.eco-worthy.com/products/eco-worthy-51-2v-100ah-lifepo4-lithium-battery-5-12kwh-capacity-server-rack-battery) | 4 | unit | 890.00 | 3,560 | opened |  |
| power | [EG4 enclosed battery rack, 6 slot, with busbars](https://signaturesolar.com/pre-assembled-eg4-enclosed-battery-rack-6-slot-wheels-included-bus-bar-covers-welded-grey/) | 1 | unit | 729.99 | 730 | opened |  |
| power | [Siemens 125 A outdoor load centre with main breaker](https://sonicelectric.com/products/sn-series-125-amp-20-space-40-circuit-outdoor-main-lug-plug-on-neutral-load-center-with-main-breaker) | 1 | unit | 418.00 | 418 | opened |  |
| power | [Two-pole 20 A breaker](https://www.myhardwaresupply.com/square-d-homeline-circuit-breaker-20a-2pole-breaker-269162.html) | 10 | piece | 21.11 | 211 | opened | Square D part priced; the panel needs Siemens ones |
| power | Cable, conduit and lugs, inverters to panel to kiln | 1 | lot | 800.00 | 800 | estimate |  |
| power | [Used 20 ft shipping container, Houston depot](https://onsitestorage.com/product/used-20-ft-shipping-container-standard-8-ft-6-in-high-used-wind-and-water-tight-wwt-conex-storage-container-houston-tx) | 1 | unit | 1,174.00 | 1,174 | opened | houses inverters, batteries, controls and tools; the inverter is rated for indoor use |
| power | Container delivery to site | 1 | lot | 700.00 | 700 | estimate |  |
| power | [DC contactor for the no-inverter string (Gigavac GV200)](https://www.masterelectronics.com/en/gigavac-clean-energy/gv200cab1-57064359.html) | 1 | unit | 165.27 | 165 | opened | out of stock when read; rating to be confirmed against 450 V |
| power | Heater bank for the no-inverter string | 1 | lot | 200.00 | 200 | estimate | offcuts of the element wire on a brick former |
| kiln | [Kanthal A-1 wire, 13 gauge](https://kruegerpottery.com/products/wire13_1) | 1,080 | ft | 0.84 | 907 | opened | 12 gauge is $4.15 a foot at another seller |
| kiln | [Silicon carbide kiln shelf 12 × 24 × ¾ in (the heated walls)](https://www.sheffield-pottery.com/products/silicon-carbide-kiln-shelf-12-x-24-x3-4-ssfrc4128122434) | 10 | piece | 250.00 | 2,500 | opened | eight in the walls, two spares; $126.50 at another seller, thickness not stated |
| kiln | [G-26 insulating firebrick, 3 in (hot zone)](https://www.sheffield-pottery.com/products/nc263a1-g-26-softbrick-arch-3-1-nc263) | 165 | brick | 8.38 | 1,383 | opened |  |
| kiln | [G-23 insulating firebrick, 2.5 in (preheat and cooling zones)](https://www.sheffield-pottery.com/products/nc23-g23-softbrick-firebrick) | 215 | brick | 5.60 | 1,204 | opened |  |
| kiln | [Super-duty hard firebrick, 2.5 in (faces the stone rubs)](https://www.sheffield-pottery.com/products/super-duty-firebricks) | 80 | brick | 5.45 | 436 | opened |  |
| kiln | [Ceramic fibre blanket 1 in × 24 in × 25 ft, 128 kg/m³, 2400 °F](https://www.simondstore.com/product/ceramic-fiber-insulation-blanket-roll-1-x-24-x-25-2400f-8-density-fireproof-insulation-blanket-for-stove-forge-oven-foundry-furnace-chimney-fireplace-insulation-dishwasher-insulation-blanke/) | 14 | roll | 139.95 | 1,959 | opened |  |
| kiln | [Loucast 3000 castable, 50 lb (feed throat, discharge hearth)](https://www.sheffield-pottery.com/products/loucast-3000-castable-mortar-lvclc) | 6 | bag | 68.00 | 408 | opened |  |
| kiln | [Sairset refractory mortar, 55 lb pail](https://pmcsupplies.com/products/sairset-general-purpose-fireclay-mortar-55-lb-pail) | 2 | pail | 118.95 | 238 | opened |  |
| kiln | Element staples and ceramic lead-out tubes | 1 | lot | 300.00 | 300 | estimate |  |
| kiln | [Galvanized sheet, 16 gauge, 4 × 8 ft (casing)](https://store.steelandpipes.com/products/galvanized-steel-sheet-gauge-16) | 6 | sheet | 129.60 | 778 | opened | a Puerto Rico seller; no mainland page opened |
| kiln | [Steel angle 2 × 2 × ⅛ in, 20 ft, Houston (frame)](https://www.steelsupplylp.com/sku/100222) | 12 | piece | 47.72 | 573 | opened |  |
| kiln | [Knife gate, 6 in, manual (discharge)](https://surplusrecord.com/listing/6-dezurik-manual-knife-gate-valve-carbon-steel-unused-775929/) | 1 | unit | 800.00 | 800 | opened | one unused valve at a surplus dealer; no new bulk-solids gate has a published price |
| kiln | Feed hopper with double flap, chutes (fabricated) | 1 | lot | 1,500.00 | 1,500 | estimate |  |
| kiln | [Regenerative blower, 27 CFM (cooling air)](https://penntoolco.com/80059264) | 1 | unit | 1,197.65 | 1,198 | opened | for ambient air; the hot offtake needs a fan of its own |
| kiln | Offtake fan, ducts, dampers | 1 | lot | 500.00 | 500 | estimate |  |
| controls | [Type S thermocouple with protection tube (elements, wall face)](https://kruegerpottery.com/products/1000120) | 2 | piece | 300.00 | 600 | opened |  |
| controls | [Type K thermocouple, 8 gauge, 12 in](https://kruegerpottery.com/products/1250003) | 8 | piece | 22.00 | 176 | opened |  |
| controls | [Mullite protection tube, 12 in](https://kruegerpottery.com/products/1250006) | 8 | piece | 22.00 | 176 | opened |  |
| controls | [Solid-state relay, 75 A, 600 V](https://www.automationdirect.com/pn/GQ-75-60-D-1-3) | 2 | unit | 52.00 | 104 | opened | one per heater zone, switched in short bursts by the PLC; an SCR controller is $621 |
| controls | [Heat sink for the relay](https://www.auberins.com/index.php?main_page=product_info&products_id=617) | 2 | unit | 60.99 | 122 | opened |  |
| controls | [CLICK PLUS PLC: CPU, power supply, relay output module](https://www.automationdirect.com/pn/C2-01CPU) | 1 | set | 253.00 | 253 | opened |  |
| controls | [Thermocouple input module, 4 channel](https://www.automationdirect.com/pn/C0-04THM) | 3 | unit | 217.00 | 651 | opened |  |
| controls | [Over-temperature limit controller](https://blackhawksupply.com/products/omega-cn706) | 1 | unit | 240.99 | 241 | opened |  |
| controls | [Contactor, 2 pole 60 A (safety cut-out, one per zone)](https://blackhawksupply.com/products/schneider-electric-8910dpa62v09-definite-purpose-contactor-type-dpa-60a-2-poles-220-vac-50hz-208-240-vac-60hz) | 2 | unit | 166.99 | 334 | opened |  |
| controls | [kWh meter, 100 A pass-through](https://ekmmetering.com/products/universal-single-phase-kwh-meter) | 3 | unit | 112.00 | 336 | opened | two heater zones and the auxiliaries |
| controls | [Steel enclosure 24 × 24 × 8 in](https://www.automationdirect.com/pn/N12242408) | 1 | unit | 516.00 | 516 | opened |  |
| controls | Terminal blocks, fuses, wire, glands | 1 | lot | 400.00 | 400 | estimate |  |
| controls | [CO₂ sensor, 0–100%](https://www.co2meter.com/products/explorir-100-pct-co2-sensor) | 1 | unit | 197.00 | 197 | opened |  |
| controls | [Bench scale, 350 lb](https://ussolid.com/products/u-s-solid-bench-scale-350-lb-x-0-02-lb-stainless-steel-postal-package-shipping-scale-digital-platform-balance-with-16-x-20-platform-html) | 1 | unit | 199.00 | 199 | opened |  |
| controls | [Benchtop kiln to 1,200 °C (loss on ignition)](https://pmcsupplies.com/products/standard-tabletop-hi-temp-2200-f-electric-burnout-oven-kiln-for-3d-pla-resin-and-carvable-wax) | 1 | unit | 599.95 | 600 | opened | a jewellery burnout kiln, not a laboratory furnace |
| controls | [Balance, 500 g × 0.01 g](https://ussolid.com/products/u-s-solid-500g-x-0-01-g-precision-balance-digital-lab-scale-rectangular-ss-pan-html) | 1 | unit | 79.59 | 80 | opened |  |
| controls | Crucibles, sieves, drums, titration glassware | 1 | lot | 600.00 | 600 | estimate |  |
| site | [High-calcium limestone, 8–14 mm, at the quarry](https://irvmat.com/wp-content/uploads/2025/01/CalPro-2025-Price-List.pdf) | 51 | t | 66.00 | 3,366 | opened | an Indiana producer's list price ($59.85 a short ton); no Texas price for kiln stone is published |
| site | [Haulage, 230 km from the New Braunfels quarries](https://agendalink.fortbendcountytx.gov/docs/2024/CCTR/20240326_3881/60321%5FB24%2D041%2ETabulation%2Epdf) | 51 | t | 47.00 | 2,397 | opened | a Texas county bid: $0.25–0.60 per ton-mile; $0.30 used |
| site | [Yard lease, a quarter acre for ten months](https://www.commercialcafe.com/commercial-property/us/tx/corpus-christi/2500-agnes-st/) | 10 | month | 500.00 | 5,000 | opened | a 1.7 acre Corpus Christi yard is listed at $2,000 a month |
| site | Fence, gravel, signage | 1 | lot | 2,500.00 | 2,500 | estimate |  |
| site | [City permits: building 0.70% of value, plan review 40% of that, electrical 0.25%, 4.5% surcharge](https://www.corpuschristitx.gov/media/c5dka34k/fy-2026-development-fee-schedule.pdf) | 1 | lot | 771.00 | 771 | opened | on $60,000 of installed value |
| site | Structural engineer: wind check and stamped drawings | 1 | lot | 3,000.00 | 3,000 | estimate | required by the windstorm rules on this coast |
| site | Liability insurance, ten months | 1 | lot | 2,000.00 | 2,000 | estimate |  |
| site | Tools, safety gear, consumables | 1 | lot | 2,500.00 | 2,500 | estimate |  |
| site | [XRF analysis with loss on ignition, commercial rate](https://geochemistry.isgs.illinois.edu/?p=203) | 12 | sample | 130.00 | 1,560 | opened |  |
| site | [CO₂ by gas chromatography](https://betalab.tamu.edu/files/2026/01/BETA-Lab-Fee-Schedule-2026.pdf) | 10 | sample | 40.00 | 400 | opened | concentration, not a certified purity assay |

|  | $ |
|---|---|
| array | 32,351 |
| power | 13,658 |
| kiln | 14,683 |
| controls | 5,584 |
| site | 23,494 |
| subtotal | 89,771 |
| contingency 15% | 13,466 |
| total | 103,236 |
| of the subtotal, opened | 73,625 (82%) |
| of the subtotal, estimate | 16,146 (18%) |

The stone price stands on thin ground: no Texas producer publishes a price for kiln stone, so the line uses an Indiana producer's list price for high-calcium stone and a Texas county's bid rate for haulage. USGS puts the average value of all crushed stone at $18.50 a tonne in 2025.

## What the rig is for

The plan's gates for this stage, and what this design says about each before anything is built:

| Gate | What the design says |
|---|---|
| Array at $350/kWp or less, with a priced route to $175 | $516 in parts at retail on a 140 mph coast. Modules $269, ground screws $104, everything else $143. Not passable as written. |
| Panel temperature and soiling | Two pyranometers, a logger and module thermocouples are in the list. |
| Kiln kWh/kg, split, scaling to 1.3 at 35 t/day | Predicted split: 1.12 process, the rest standing loss. Standing loss per kg falls with size. The process figure does not, unless the full-size kiln recovers the lime's heat through an exchanger; at 1.12 the margin under 1.3 is thin. |
| 20–40 t sold to three buyers | A 240-day campaign makes 25 t. |
| CO₂ purity | Depends on the hopper and gate seals and on the air offtake. One sensor in the list, ten gas analyses budgeted. |

## What could still be wrong

- **Silicon carbide against lime.** The shelves are sold for pottery kilns. Calcium-bearing melts are reported to attack silicon carbide refractories; nothing was found on dry lime at 1,100 °C. Two spares are in the list; mullite or high-alumina plates are the fallback, at a lower conductivity.
- **The thin wire's allowance** (above).
- **Ground screw pull-out** (above).
- **Lime taking CO₂ back up** between the walls and the cooling air.
- **The battery bank is smaller than the inverter maker asks for.** The [inverter manual](https://eg4electronics.com/wp-content/uploads/2024/09/EG4-12000XP-Manual.pdf) says each inverter needs at least 400 Ah of battery to support its full output. The rig has 400 Ah shared by three. The rig never asks the battery for full output: the array feeds the heaters by day and the battery carries only the standing load at night. Whether three inverters share one small bank without tripping has to be tried or asked of the maker; meeting the figure in full would take eight more batteries, about $7,100.
- **Prices read by a helper.** The automationdirect, Auber and US Solid prices and the contactor were read by a research helper and not opened a second time; the rest of the kiln and controls prices were opened twice.
- **Parts bought for another duty.** The discharge gate is one surplus valve, the blower is rated for ambient air, the loss-on-ignition kiln is a jeweller's, and the casing sheet price is from a Puerto Rico seller.
- **The inverters were on backorder** when the price was read.

## Sources

- Burn time measurements: Mirzaei, Noaparast, Abdollahi, Arch. Min. Sci. 67 (2022) 209–222, [doi:10.24425/ams.2022.141454](https://doi.org/10.24425/ams.2022.141454)
- What controls the burn: Cheng and Specht, [Kinetics in limestone decomposition](https://www.ltv.ovgu.de/ltv_media/Downloads/Forschung/Cheng-p-480.pdf)
- Lime conductivity: Sandaka and Specht, [Thermogravimetric determination of thermal conductivity of lumpy limestones](https://repository.up.ac.za/items/57bec367-a489-44b3-b42b-fbeffc264b0e)
- Carbonate equilibrium and calcite density: Stern and Weise, [NSRDS-NBS 30](https://nvlpubs.nist.gov/nistpubs/Legacy/NSRDS/nbsnsrds30.pdf)
- Bed conductivity: van der Meer, [Modelling long-range radiation heat transfer in a pebble bed reactor](https://repository.nwu.ac.za/bitstreams/8d565a0a-358f-453e-a710-f0714a4b14d0/download), equations 3.37–3.38
- Air cooling and the soaking zone: [Novel lime calcination system for CO₂ capture](https://pmc.ncbi.nlm.nih.gov/articles/PMC7594146/)
- Element loading: [Kanthal, Resistance heating alloys and systems for industrial furnaces, 2001](https://www.ibt.co.il/uploaded_files/documents/file1359965681_U3423.pdf); wire properties: [Kanthal appliance alloys handbook](https://www.classe.cornell.edu/~dms79/D-lineNotes/components/Kanthal-heating-wire.pdf)
- Brick and blanket: [Morgan K IFB series](https://www.morganthermalceramics.com/media/9429/k-ifb-series_eng.pdf), [Morgan Cerablanket](https://www.morganthermalceramics.com/media/3993/cerablanket_cerchem-blankets_eng.pdf)
- Bridging: [Purdue ME308 notes](https://engineering.purdue.edu/~wassgren/teaching/ME30800/Examples/dim_anal_18.pdf), [AIChE CEP, hopper design](https://www.aiche.org/sites/default/files/cep/20131125_1.pdf)
- Wind speed: [City of Corpus Christi bulletin 021](https://www.corpuschristitx.gov/media/iiflluoc/tdi-windstorm-update-to-2024-icc-codes.pdf); fees: [FY 2026 development fee schedule](https://www.corpuschristitx.gov/media/c5dka34k/fy-2026-development-fee-schedule.pdf)
- Crushed stone value: [USGS Mineral Commodity Summaries 2026](https://pubs.usgs.gov/periodicals/mcs2026/mcs2026-stone-crushed.pdf)
- Inverter: [EG4 12000XP spec sheet](https://eg4electronics.com/wp-content/uploads/2024/10/EG4-12000XP-Spec-Sheet.pdf); module: [SolarSpace SS8-72HD datasheet](https://a1solarstore.com/var/attachments/product/18660/7703c63d88036db488ec32d8b3972a3c.pdf)
- Prices: linked from each line of the parts table.
