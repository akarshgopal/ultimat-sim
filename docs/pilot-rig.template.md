# The $100k rig: kiln, array and parts list

The second stage of [the plan](plan.md), designed down to the parts. Every table here is printed by `node scripts/pilot-rig.cjs`; `node scripts/pilot-rig.cjs --md > rig.md && node scripts/pilot-rig-doc.cjs rig.md` rebuilds this page from [its template](pilot-rig.template.md).

**What comes out.** A 55.7 kWp array on three inverters and a continuous kiln that makes {{KGDAY}} kg of lime a day averaged over a Corpus Christi year, {{JUN}} in June and {{DEC}} in December, at {{KWHKG}} kWh per kg. The parts come to ${{SUBTOTAL}}, ${{TOTAL}} with 15% contingency. No wages are in that figure.

Three things the design found that the plan did not know:

1. **The kiln is nearer 120 kg/day than 150.** A kiln this small loses {{WALLW}} W through its walls whether it is burning or not. That is {{STANDING}}% of the energy it uses over a year and the reason it needs {{KWHKG}} kWh per kg when the reaction and the heat leaving with the product need 1.03.
2. **The array costs ${{ARRAYKWP}} per kWp in parts, not $350.** Modules are $269 of it at the pallet price. The plan's gate of $350 at this size can be met only if modules are bought at $0.16/W or less, which is a container order, not three pallets. The parts other than modules come to ${{RESTKWP}} per kWp, freight and instruments included, against $32 for mounting and wiring in the [array design](designs/solar-array.md); that gap, and the labour hours, are what the rig measures.
3. **Holding the kiln hot overnight on a battery buys little.** With no battery at all the kiln makes 107 kg/day; four units (18 kWh usable) make it {{KGDAY}}; eight make it 124. The kiln coasts and the morning sun repays the heat. The battery in the list is there to run controls and to let the two ways of running be compared.

## The kiln

A vertical slot. Stone goes in at the top, falls through a preheating zone, passes between two heated walls, cools, and leaves at the bottom as lime. The CO₂ it gives off rises against the stone and leaves at the top.

{{KILN}}

**Why heated walls and not hot gas.** The plan said elements would heat recirculated CO₂. That needs a fan moving gas at 900 °C or more, and no stock part for that was found at this size. Here the elements sit in grooved insulating brick behind a wall of silicon carbide kiln shelves and the shelves radiate into the bed. The bed is thin (100 mm) so that heat entering from both faces reaches its centre. A small blower on the cold side still returns CO₂ from the top to the bottom, so that it picks up the lime's heat and carries it to the incoming stone.

**Burn time.** A lump burns from the outside in. Above 950 °C and 20 mm the rate is set by heat reaching the reaction front, not by chemistry ([Cheng and Specht](https://www.ltv.ovgu.de/ltv_media/Downloads/Forschung/Cheng-p-480.pdf)). With heat as the only resistance, a sphere of radius R in a bed at T against a front at T_f burns out in

t = ρΔh / (T − T_f) × [R/(3α) + R²/(6λ)]

With α from radiation among lumps (420 W/m²K at 1,050 °C, emissivity 0.8) and λ = 0.6 W/mK for the lime shell (measured range 0.3–0.85, [Sandaka and Specht](https://repository.up.ac.za/items/57bec367-a489-44b3-b42b-fbeffc264b0e)), a 20 mm lump takes 0.3 h. A lab furnace took 2 h to bring 30 mm stone to 98% at 1,000 °C ([Mirzaei et al. 2022](https://doi.org/10.24425/ams.2022.141454)). The slot holds stone between the heated walls for 3 h, 1.5 times the measurement on larger stone and ten times the theory. The front temperature is 900 °C because the gas in the slot is nearly pure CO₂; that figure is the textbook equilibrium and was not looked up again.

**Heat into the bed.** At the slot's top rate the walls pass 15 kW/m². With a bed conductivity of 3 W/mK the wall face runs 130 °C above the bed's centre and the elements at 1,227 °C, under the 1,400 °C limit of Kanthal A-1 ([handbook](https://www.classe.cornell.edu/~dms79/D-lineNotes/components/Kanthal-heating-wire.pdf)). The bed conductivity is the least certain number in the design. It is an estimate from radiation between lumps (about 6 W/mK for 15 mm lumps, halved). At 1.5 W/mK the elements would reach 1,349 °C at the top rate and the kiln would have to run at 13 kg/h instead of 16.7 to keep them under 1,300 °C. Measuring it is one of the things the rig is for.

**Lining.** 114 mm of insulating firebrick and eight 25 mm layers of ceramic fibre blanket around the hot zone, four around the rest. Conductivities are from the makers' tables ([Morgan K-23 brick](https://www.morganthermalceramics.com/media/9429/k-ifb-series_eng.pdf), [Cerablanket 128 kg/m³](https://www.morganthermalceramics.com/media/3993/cerablanket_cerchem-blankets_eng.pdf)); the bricks in the parts list are BNZ grades of the same class, whose own tables were not opened. The blanket's hot face is at 987 °C, inside its 1,260 °C rating.

**Elements.** Six 240 V circuits of 3.4 kW, each 37 m of 12 gauge Kanthal A-1 wound as a 10 mm coil and laid in grooves 25 mm apart. The wire carries 1.42 W/cm². The limit of 2 W/cm² the script checks against is an estimate: Kanthal's chart of recommended loading for furnaces is an image that could not be read.

**What is not designed.** The feed hopper's double flap and the discharge gate are a fabricator's job from a sketch, priced as estimates. How well they seal sets the purity of the CO₂, which is a gate.

## The array

{{ARRAY}}

Panels stand in east-west tents at 10°, long side up the slope, on two galvanized purlins per slope that run the length of the row. Strings of eight keep the open-circuit voltage on the coldest morning under the inverter's 480 V; the inverter takes two strings per tracker ([spec sheet](https://eg4electronics.com/wp-content/uploads/2024/10/EG4-12000XP-Spec-Sheet.pdf)), which is why 96 modules need three inverters and not two. East slopes and west slopes go on separate trackers. Module figures are from [its datasheet](https://a1solarstore.com/var/attachments/product/18660/7703c63d88036db488ec32d8b3972a3c.pdf).

The full-size [array design](designs/solar-array.md) has no inverters: strings feed a DC bus. The rig tests that on one string of eight modules wired straight to a heater bank. The other eight of the 108 bought are four spares and the pair used to measure soiling, one washed and one not.

The structure is 3.75 kg of steel per m² of module against the design's 3.1, at $2.93/kg retail against the design's $0.70/kg. The anchoring is not designed: Corpus Christi is a hurricane coast and the footings need a local engineer's wind check before anything is ordered.

## A day in each month

Half-hour steps on the simulator's own profile for the site. The array first carries the standing loss, then repays any heat the kiln lost while unpowered, then burns stone up to the slot's rate; what is left charges the battery and the rest is curtailed. "Coasting" is hours with neither sun nor battery.

{{MONTHS}}

{{YEAR}}

## Parts

"opened" means the seller's page was opened and the price read from it in December 2026. "listed" means the price was seen in a search listing only. "estimate" means nobody was asked.

{{PARTS}}

{{TOTALS}}

Half the money is estimates. The first week of the project is replacing them with quotes, starting with the three largest: the fabricated hopper and gate, the site, and the stone.

## What the rig is for

The plan's gates for this stage, and what this design says about each before anything is built:

| Gate | What the design says |
|---|---|
| Array at $350/kWp or less, with a priced route to $175 | ${{ARRAYKWP}} in parts at retail. Modules $269, everything else ${{RESTKWP}}. Passing needs modules near $0.16/W. |
| Panel temperature and soiling | Instruments are in the list. |
| Kiln kWh/kg, split, scaling to 1.3 at 35 t/day | Predicted split: 1.03 process, the rest standing loss. Standing loss per kg falls with size; the 1.03 does not, and half of the lime's heat is assumed to come back. |
| 20–40 t sold to three buyers | A 240-day campaign makes {{CAMPAIGN}} t. |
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
