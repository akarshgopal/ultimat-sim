# The $100k rig: kiln, array and parts list

The second stage of [the plan](plan.md), designed down to the parts. Every table here is printed by `node scripts/pilot-rig.cjs`.

**What comes out.** A 55.7 kWp array on three inverters and a continuous kiln that makes 118 kg of lime a day averaged over a Corpus Christi year, 157 in June and 59 in December, at 1.61 kWh per kg. The parts come to $86,284, $99,227 with 15% contingency. No wages are in that figure.

Three things the design found that the plan did not know:

1. **The kiln is nearer 120 kg/day than 150.** A kiln this small loses 2,044 W through its walls whether it is burning or not. That is 26% of the energy it uses over a year and the reason it needs 1.61 kWh per kg when the reaction and the heat leaving with the product need 1.03.
2. **The array costs $463 per kWp in parts, not $350.** Modules are $269 of it at the pallet price. The plan's gate of $350 at this size can be met only if modules are bought at $0.16/W or less, which is a container order, not three pallets. The parts other than modules come to $194 per kWp, freight and instruments included, against $32 for mounting and wiring in the [array design](designs/solar-array.md); that gap, and the labour hours, are what the rig measures.
3. **Holding the kiln hot overnight on a battery buys little.** With no battery at all the kiln makes 107 kg/day; four units (18 kWh usable) make it 118; eight make it 124. The kiln coasts and the morning sun repays the heat. The battery in the list is there to run controls and to let the two ways of running be compared.

## The kiln

A vertical slot. Stone goes in at the top, falls through a preheating zone, passes between two heated walls, cools, and leaves at the bottom as lime. The CO₂ it gives off rises against the stone and leaves at the top.

|  |  |
|---|---|
| lump burn time, theory | 0.09–0.30 h for 10–20 mm; measured 2 h; designed 3 h |
| heat per kg lime | 3.71 MJ = 1.030 kWh (reaction 3.02, lime 0.46, exhaust 0.23) |
| hot zone | 55.8 L, 87 kg stone, max 16.7 kg lime/h |
| at max rate | 17.2 kW into the bed, 15.4 kW/m², wall face 1,178 °C, elements 1,227 °C |
| lining, hot zone | 506 W/m², brick/blanket joint 987 °C, skin 76 °C |
| standing loss | 2,044 W = 49.1 kWh/day |
| outer size | 0.87 × 1.24 × 2.11 m |
| warm-up | 112 kWh |
| elements | 6 × 3.4 kW at 240 V = 20 kW; 37.1 m each, 222 m (730 ft); 1.42 W/cm²; coil 29.0 m in 43.9 m of groove; fits true |

**Why heated walls and not hot gas.** The plan said elements would heat recirculated CO₂. That needs a fan moving gas at 900 °C or more, and no stock part for that was found at this size. Here the elements sit in grooved insulating brick behind a wall of silicon carbide kiln shelves and the shelves radiate into the bed. The bed is thin (100 mm) so that heat entering from both faces reaches its centre. A small blower on the cold side still returns CO₂ from the top to the bottom, so that it picks up the lime's heat and carries it to the incoming stone.

**Burn time.** A lump burns from the outside in. Above 950 °C and 20 mm the rate is set by heat reaching the reaction front, not by chemistry ([Cheng and Specht](https://www.ltv.ovgu.de/ltv_media/Downloads/Forschung/Cheng-p-480.pdf)). With heat as the only resistance, a sphere of radius R in a bed at T against a front at T_f burns out in

t = ρΔh / (T − T_f) × [R/(3α) + R²/(6λ)]

With α from radiation among lumps (420 W/m²K at 1,050 °C, emissivity 0.8) and λ = 0.6 W/mK for the lime shell (measured range 0.3–0.85, [Sandaka and Specht](https://repository.up.ac.za/items/57bec367-a489-44b3-b42b-fbeffc264b0e)), a 20 mm lump takes 0.3 h. A lab furnace took 2 h to bring 30 mm stone to 98% at 1,000 °C ([Mirzaei et al. 2022](https://doi.org/10.24425/ams.2022.141454)). The slot holds stone between the heated walls for 3 h, 1.5 times the measurement on larger stone and ten times the theory. The front temperature is 900 °C because the gas in the slot is nearly pure CO₂; that figure is the textbook equilibrium and was not looked up again.

**Heat into the bed.** At the slot's top rate the walls pass 15 kW/m². With a bed conductivity of 3 W/mK the wall face runs 130 °C above the bed's centre and the elements at 1,227 °C, under the 1,400 °C limit of Kanthal A-1 ([handbook](https://www.classe.cornell.edu/~dms79/D-lineNotes/components/Kanthal-heating-wire.pdf)). The bed conductivity is the least certain number in the design. It is an estimate from radiation between lumps (about 6 W/mK for 15 mm lumps, halved). At 1.5 W/mK the elements would reach 1,349 °C at the top rate and the kiln would have to run at 13 kg/h instead of 16.7 to keep them under 1,300 °C. Measuring it is one of the things the rig is for.

**Lining.** 114 mm of insulating firebrick and eight 25 mm layers of ceramic fibre blanket around the hot zone, four around the rest. Conductivities are from the makers' tables ([Morgan K-23 brick](https://www.morganthermalceramics.com/media/9429/k-ifb-series_eng.pdf), [Cerablanket 128 kg/m³](https://www.morganthermalceramics.com/media/3993/cerablanket_cerchem-blankets_eng.pdf)); the bricks in the parts list are BNZ grades of the same class, whose own tables were not opened. The blanket's hot face is at 987 °C, inside its 1,260 °C rating.

**Elements.** Six 240 V circuits of 3.4 kW, each 37 m of 12 gauge Kanthal A-1 wound as a 10 mm coil and laid in grooves 25 mm apart. The wire carries 1.42 W/cm². The limit of 2 W/cm² the script checks against is an estimate: Kanthal's chart of recommended loading for furnaces is an image that could not be read.

**What is not designed.** The feed hopper's double flap and the discharge gate are a fabricator's job from a sketch, priced as estimates. How well they seal sets the purity of the CO₂, which is a gate.

## The array

|  |  |
|---|---|
| modules bought | 108 (62.6 kWp) |
| on inverters | 96 in 12 strings of 8 = 55.7 kWp |
| string Voc, coldest morning | 444 V (limit 480) |
| string Vmp, 25 °C / hot | 341 / 305 V (tracker 120–385) |
| tracker current, power | 27.2 A (limit 35), 9.28 kW (limit 12) |
| fits | true |
| tent rows | 2 × 30.0 m long × 4.49 m wide, ridge 0.40 m above the eaves |
| purlins, legs | 40 pieces, 120 legs, 1,007 kg = 3.75 kg per m² of module |
| ground | 329 m² |

Panels stand in east-west tents at 10°, long side up the slope, on two galvanized purlins per slope that run the length of the row. Strings of eight keep the open-circuit voltage on the coldest morning under the inverter's 480 V; the inverter takes two strings per tracker ([spec sheet](https://eg4electronics.com/wp-content/uploads/2024/10/EG4-12000XP-Spec-Sheet.pdf)), which is why 96 modules need three inverters and not two. East slopes and west slopes go on separate trackers. Module figures are from [its datasheet](https://a1solarstore.com/var/attachments/product/18660/7703c63d88036db488ec32d8b3972a3c.pdf).

The full-size [array design](designs/solar-array.md) has no inverters: strings feed a DC bus. The rig tests that on one string of eight modules wired straight to a heater bank. The other eight of the 108 bought are four spares and the pair used to measure soiling, one washed and one not.

The structure is 3.75 kg of steel per m² of module against the design's 3.1, at $2.93/kg retail against the design's $0.70/kg. The anchoring is not designed: Corpus Christi is a hurricane coast and the footings need a local engineer's wind check before anything is ordered.

## A day in each month

Half-hour steps on the simulator's own profile for the site. The array first carries the standing loss, then repays any heat the kiln lost while unpowered, then burns stone up to the slot's rate; what is left charges the battery and the rest is curtailed. "Coasting" is hours with neither sun nor battery.

| month | array kWh | lime kg | burning h | coasting h | curtailed kWh | kWh/kg |
|---|---|---|---|---|---|---|
| Jan | 138 | 72 | 5.5 | 13.5 | 0 | 1.93 |
| Feb | 166 | 96 | 6.5 | 9.5 | 0 | 1.73 |
| Mar | 209 | 122 | 8.0 | 6.0 | 13 | 1.60 |
| Apr | 249 | 139 | 9.0 | 5.0 | 34 | 1.54 |
| May | 273 | 151 | 10.0 | 4.0 | 46 | 1.51 |
| Jun | 287 | 157 | 10.0 | 4.0 | 53 | 1.49 |
| Jul | 282 | 154 | 10.0 | 4.0 | 51 | 1.50 |
| Aug | 271 | 147 | 10.0 | 4.5 | 48 | 1.52 |
| Sep | 223 | 129 | 8.5 | 5.5 | 20 | 1.57 |
| Oct | 196 | 114 | 7.5 | 6.0 | 9 | 1.64 |
| Nov | 144 | 77 | 5.5 | 12.5 | 0 | 1.87 |
| Dec | 124 | 59 | 4.5 | 15.0 | 0 | 2.10 |

Over the year: 118 kg/day, 43.2 t/yr, 1.61 kWh/kg, standing loss 26% of the energy used, 11% curtailed

A campaign of 240 days: 28.4 t lime from 49.6 t stone

## Parts

"opened" means the seller's page was opened and the price read from it in December 2026. "listed" means the price was seen in a search listing only. "estimate" means nobody was asked.

| group | item | qty | unit | $ each | $ | price | note |
|---|---|---|---|---|---|---|---|
| array | [SolarSpace 580 W TOPCon bifacial module, pallet of 36](https://a1solarstore.com/solarspace-580w-solar-panel-144-cell-bifacial-ss8-72hd-580n-wholesale-36-panels-per-pallet.html) | 3 | pallet | 5,612.40 | 16,837 | opened | $155.90 a module, $0.27/W |
| array | Pallet freight to site | 3 | pallet | 500.00 | 1,500 | estimate |  |
| array | [Galvanized C purlin, 16 ga 4 × 2.5 in × 25 ft (tent rails and legs)](https://store.steelandpipes.com/products/galvanized-purlin-9) | 40 | piece | 73.75 | 2,950 | opened | $2.93/kg; the seller is in Puerto Rico, a Texas yard has to be quoted |
| array | Steel freight | 1 | lot | 600.00 | 600 | estimate |  |
| array | Module clamps and bolts, four per module | 416 | piece | 2.50 | 1,040 | estimate |  |
| array | Footings: concrete blocks or earth anchors | 120 | piece | 12.00 | 1,440 | estimate | anchoring must be checked for a coastal wind zone |
| array | PV wire, 10 AWG 2 kV, 500 ft spool | 5 | spool | 381.00 | 1,905 | listed | listings $315–381 |
| array | Connectors, string fuses, disconnects, combiner, grounding | 1 | lot | 1,500.00 | 1,500 | estimate |  |
| array | Irradiance sensor, module temperature probes, logger | 1 | lot | 1,200.00 | 1,200 | estimate | the soiling and panel-temperature gate |
| power | [EG4 12000XP inverter, 12 kW, two trackers](https://signaturesolar.com/eg4-12000xp-off-grid-inverter-v2-xzfe/) | 3 | unit | 1,899.99 | 5,700 | opened | backordered when read; $2,589 at another seller |
| power | [Eco-Worthy 48 V 100 Ah rack battery, 5.12 kWh](https://www.eco-worthy.com/products/eco-worthy-51-2v-100ah-lifepo4-lithium-battery-5-12kwh-capacity-server-rack-battery) | 4 | unit | 890.00 | 3,560 | opened |  |
| power | Battery rack, busbars, cables, breaker | 1 | lot | 700.00 | 700 | estimate |  |
| power | Load centre, breakers, contactors, cable to the kiln | 1 | lot | 1,800.00 | 1,800 | estimate |  |
| power | Equipment shed or container for inverters and batteries | 1 | lot | 2,500.00 | 2,500 | estimate | the inverter is rated for indoor use, 0–45 °C |
| power | DC contactor and heater bank for the no-inverter string | 1 | lot | 600.00 | 600 | estimate |  |
| kiln | [Kanthal A-1 wire, 12 gauge](https://www.sheffield-pottery.com/products/12-gauge-kanthal-a1-resistance-heating-wire) | 810 | ft | 4.15 | 3,362 | opened | by-the-foot price; a spool from a wire house should be less |
| kiln | [Silicon carbide kiln shelf 12 × 24 × ¾ in (the heated walls)](https://www.sheffield-pottery.com/products/silicon-carbide-kiln-shelf-12-x-24-x3-4-ssfrc4128122434) | 8 | piece | 250.00 | 2,000 | opened | six in the walls, two spares |
| kiln | [G-26 insulating firebrick, 3 in (hot zone)](https://www.sheffield-pottery.com/products/nc263a1-g-26-softbrick-arch-3-1-nc263) | 125 | brick | 8.38 | 1,048 | opened |  |
| kiln | [G-23 insulating firebrick, 2.5 in (preheat and cooling zones)](https://www.sheffield-pottery.com/products/nc23-g23-softbrick-firebrick) | 220 | brick | 5.60 | 1,232 | opened |  |
| kiln | [Super-duty hard firebrick, 2.5 in (faces the stone rubs)](https://www.sheffield-pottery.com/products/super-duty-firebricks) | 80 | brick | 5.45 | 436 | opened |  |
| kiln | Ceramic fibre blanket 1 in × 24 in × 25 ft, 128 kg/m³ | 12 | roll | 114.60 | 1,375 | listed | five-pack listing |
| kiln | [Loucast 3000 castable, 50 lb (feed throat, discharge hearth)](https://www.sheffield-pottery.com/products/loucast-3000-castable-mortar-lvclc) | 6 | bag | 68.00 | 408 | opened |  |
| kiln | Refractory mortar, element staples, lead-out tubes | 1 | lot | 500.00 | 500 | estimate |  |
| kiln | Steel casing and frame: sheet, angle, strut | 1 | lot | 1,800.00 | 1,800 | estimate | strut read at $82.40 per 10 ft |
| kiln | Feed hopper with double flap, discharge gate, chutes (fabricated) | 1 | lot | 3,000.00 | 3,000 | estimate |  |
| kiln | CO₂ recycle: blower, finned cooling pipe, valves, flow meter | 1 | lot | 1,500.00 | 1,500 | estimate |  |
| controls | [Type K thermocouple](https://www.sheffield-pottery.com/products/cone-art-kilns-replacement-thermocouple-8-type-k-tucthermo8) | 10 | piece | 32.99 | 330 | opened | Type K is at its limit in the hot zone; two Type S there would be about $325 each |
| controls | SCR power controller, 60 A zero-cross | 2 | unit | 535.00 | 1,070 | listed | three circuits each |
| controls | PLC with two thermocouple input modules | 1 | lot | 540.00 | 540 | listed |  |
| controls | Energy meters, one per heater zone and one for auxiliaries | 4 | unit | 120.00 | 480 | estimate |  |
| controls | [CO₂ sensor, 0–100%](https://www.co2meter.com/products/explorir-100-pct-co2-sensor) | 1 | unit | 197.00 | 197 | opened |  |
| controls | Enclosure, fusing, over-temperature cut-out, wiring | 1 | lot | 1,200.00 | 1,200 | estimate |  |
| controls | Platform scale, drums, sieves | 1 | lot | 900.00 | 900 | estimate |  |
| controls | Lab: small muffle furnace and balance (loss on ignition), titration kit | 1 | lot | 1,800.00 | 1,800 | estimate |  |
| site | Crushed, screened high-calcium limestone, delivered | 57 | t | 75.00 | 4,275 | estimate | Texas county bids for base stone were $57–61/t delivered; chemical-grade screened stone will be more |
| site | Land lease, fence, gravel pad, eight months | 1 | lot | 6,000.00 | 6,000 | estimate |  |
| site | Permits, electrical inspection, insurance | 1 | lot | 4,000.00 | 4,000 | estimate |  |
| site | Tools, safety gear, consumables | 1 | lot | 2,500.00 | 2,500 | estimate |  |
| site | Outside lab analyses of lime and of the CO₂ | 1 | lot | 2,500.00 | 2,500 | estimate |  |

|  | $ |
|---|---|
| array | 28,972 |
| power | 14,860 |
| kiln | 16,660 |
| controls | 6,517 |
| site | 19,275 |
| subtotal | 86,284 |
| contingency 15% | 12,943 |
| total | 99,227 |
| of the subtotal, opened | 38,059 (44%) |
| of the subtotal, estimate | 43,335 (50%) |
| of the subtotal, listed | 4,890 (6%) |

Half the money is estimates. The first week of the project is replacing them with quotes, starting with the three largest: the fabricated hopper and gate, the site, and the stone.

## What the rig is for

The plan's gates for this stage, and what this design says about each before anything is built:

| Gate | What the design says |
|---|---|
| Array at $350/kWp or less, with a priced route to $175 | $463 in parts at retail. Modules $269, everything else $194. Passing needs modules near $0.16/W. |
| Panel temperature and soiling | Instruments are in the list. |
| Kiln kWh/kg, split, scaling to 1.3 at 35 t/day | Predicted split: 1.03 process, the rest standing loss. Standing loss per kg falls with size; the 1.03 does not, and half of the lime's heat is assumed to come back. |
| 20–40 t sold to three buyers | A 240-day campaign makes 28 t. |
| CO₂ purity | Depends on the hopper and gate seals. One sensor in the list, outside analyses budgeted. |

## What could be wrong

- **Bed conductivity** (above). Decides whether the slot reaches its rate.
- **Silicon carbide against lime.** The shelves are sold for pottery kilns. Hot lime may attack the silica skin that protects them. Two spares are in the list; mullite or high-alumina plates are the fallback.
- **Stone bridging.** The slot is five times the largest lump. That is a rule of thumb.
- **Lime taking CO₂ back up.** Lime cooling in CO₂ below 900 °C reabsorbs it. The cooling zone has to be quick or swept with a little air, which dilutes the CO₂. Not sized here.
- **Thermocouples.** Type K is at its limit near 1,250 °C. The hot zone should have two Type S.
- **The inverters were on backorder** when the price was read.

## Sources

- Burn time measurements: Mirzaei, Noaparast, Abdollahi, Arch. Min. Sci. 67 (2022) 209–222, [doi:10.24425/ams.2022.141454](https://doi.org/10.24425/ams.2022.141454)
- What controls the burn: Cheng and Specht, [Kinetics in limestone decomposition](https://www.ltv.ovgu.de/ltv_media/Downloads/Forschung/Cheng-p-480.pdf)
- Lime conductivity: Sandaka and Specht, [Thermogravimetric determination of thermal conductivity of lumpy limestones](https://repository.up.ac.za/items/57bec367-a489-44b3-b42b-fbeffc264b0e)
- Brick and blanket: [Morgan K IFB series](https://www.morganthermalceramics.com/media/9429/k-ifb-series_eng.pdf), [Morgan Cerablanket](https://www.morganthermalceramics.com/media/3993/cerablanket_cerchem-blankets_eng.pdf)
- Element wire: [Kanthal appliance alloys handbook](https://www.classe.cornell.edu/~dms79/D-lineNotes/components/Kanthal-heating-wire.pdf)
- Inverter: [EG4 12000XP spec sheet](https://eg4electronics.com/wp-content/uploads/2024/10/EG4-12000XP-Spec-Sheet.pdf)
- Module: [SolarSpace SS8-72HD datasheet](https://a1solarstore.com/var/attachments/product/18660/7703c63d88036db488ec32d8b3972a3c.pdf)
- Prices: linked from each line of the parts table.
