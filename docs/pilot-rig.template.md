# The $100k rig: kiln, array and parts list

The second stage of [the plan](plan.md), designed down to the parts. Every table here is printed by `node scripts/pilot-rig.cjs`; `node scripts/pilot-rig.cjs --md > rig.md && node scripts/pilot-rig-doc.cjs rig.md` rebuilds this page from [its template](pilot-rig.template.md).

**What comes out.** A 55.7 kWp array on three inverters, no battery, and a continuous kiln that makes {{KGDAY}} kg of lime a day averaged over a Corpus Christi year, {{JUN}} in June and {{DEC}} in December, at {{KWHKG}} kWh per kg. The parts come to ${{SUBTOTAL}}, ${{TOTAL}} with 15% contingency. No wages are in that figure. {{OPENEDPCT}}% of the money is prices read off a seller's page or a published fee schedule; {{ESTPCT}}% is still estimates.

What the design found:

1. **The kiln makes about {{KGDAY}} kg/day, not 150.** A kiln this small loses {{WALLW}} W through its walls whether it is burning or not. That is {{STANDING}}% of the energy it uses over a year and the reason it needs {{KWHKG}} kWh per kg when the reaction and the heat leaving with the product need {{PROCESS}}.
2. **A bed of stone conducts heat poorly, and that sizes the kiln.** Heat crosses a packed bed mostly by radiation from lump to lump, and a lump with a shell of lime passes on little of what it absorbs. The bed's conductivity works out at {{BEDK}} W/mK. To keep the elements under their limit the bed is 70 mm thick and the stone is 8–14 mm.
3. **The lime has to be cooled in air, so none of its heat comes back.** Lime cooling in CO₂ takes the CO₂ back up. That costs 0.9 MJ per kg and is why the process needs {{PROCESS}} kWh per kg and not 1.03.
4. **The array costs ${{ARRAYKWP}} per kWp in parts, not $350, and moving inland does not fix that.** Modules are $269 of it at the pallet price and ground screws for a 140 mph coast are ${{SCREWKWP}}. At an inland site with a 100 mph design gust the array is ${{INLANDKWP}} and the whole rig ${{INLANDSAVE}} cheaper ([the rig at other sites](#the-rig-at-other-sites)). The gate of $350 at this size cannot be met at retail prices anywhere in Texas: the modules alone leave $81 for everything else.
5. **The kiln runs with no battery.** Four 5 kWh units would raise output from {{KGDAY}} to {{KGDAY4}} kg/day for ${{BATT4}} with contingency, and eight to {{KGDAY8}}. The kiln coasts through the night and the morning sun repays the heat. The inverters run without a battery ("able to run with or without battery in off-grid mode", [inverter manual](https://eg4electronics.com/wp-content/uploads/2024/09/EG4-12000XP-Manual.pdf)), with two consequences set out under Power below.
6. **The parts and contingency come to ${{TOTAL}}** before any wages. The largest lines after the modules are the ground screws, the stone with its haulage, and the inverters.

## The kiln

A vertical slot. Stone goes in at the top, is warmed by the CO₂ rising against it, passes between two heated walls, and leaves at the bottom as lime through a section cooled by air. The CO₂ leaves at the top.

{{KILN}}

**Why heated walls and not hot gas.** The plan said elements would heat recirculated CO₂. That needs a fan moving gas at 900 °C or more, and no stock part for that was found at this size. Here the elements sit in grooved insulating brick behind a wall of silicon carbide kiln shelves and the shelves radiate into the bed. Kanthal's own handbook recommends a plate of silicon carbide or heat-resistant steel between elements and load for its conductivity ([handbook, 2001](https://www.ibt.co.il/uploaded_files/documents/file1359965681_U3423.pdf)).

**Front temperature.** The gas in the slot is nearly pure CO₂. Calcium carbonate reaches 1 atm of CO₂ between 1,100 K and 1,200 K in the NBS tables ([NSRDS-NBS 30](https://nvlpubs.nist.gov/nistpubs/Legacy/NSRDS/nbsnsrds30.pdf)); interpolating gives 886 °C. Stone below that does not burn.

**Burn time.** A lump burns from the outside in. Above 950 °C and 20 mm the rate is set by heat reaching the reaction front, not by chemistry ([Cheng and Specht](https://www.ltv.ovgu.de/ltv_media/Downloads/Forschung/Cheng-p-480.pdf)). With heat as the only resistance, a sphere of radius R in a bed at T against a front at T_f burns out in

t = ρΔh / (T − T_f) × [R/(3α) + R²/(6λ)]

with α from radiation among lumps and λ = 0.6 W/mK for the lime shell (measured range 0.3–0.85, [Sandaka and Specht](https://repository.up.ac.za/items/57bec367-a489-44b3-b42b-fbeffc264b0e)). At the bed's centre, the coldest place, a 14 mm lump takes 0.4 h. A lab furnace took 2 h to bring 30 mm stone to 98% at 1,000 °C in air ([Mirzaei et al. 2022](https://doi.org/10.24425/ams.2022.141454)). The slot holds stone between the heated walls for 3 h: seven times the theory at the centre, and 1.5 times the measurement on stone twice the size.

**Heat through the bed.** The radiant conductivity of a packed bed is k = 4·F·σ·d·T³, with the exchange factor F from Breitbach and Barthels' model, which lowers F when the lumps themselves conduct poorly (formula as given in [van der Meer's thesis](https://repository.nwu.ac.za/bitstreams/8d565a0a-358f-453e-a710-f0714a4b14d0/download)). For 11 mm lumps with a lime shell it gives {{BEDK}} W/mK. Conduction through the gas and the contact points is left out, so the true figure is somewhat higher. The earlier version of this design guessed 3 W/mK and a 100 mm bed; at the sourced figure that bed would have overheated the elements. With heat entering both faces of a 70 mm bed, the wall face runs {{RISE}} °C above the centre at the slot's top rate.

**Elements.** Nine 240 V circuits of 2.4 kW, three to an inverter, each {{WIREM}} m of 13 gauge (1.83 mm) Kanthal A-1 wound as a 10 mm coil and laid in grooves 25 mm apart. The gauge was chosen on price: 13 gauge is $0.84 a foot from a kiln supplier and 12 gauge was $4.15 at the only other seller found. Resistivity 1.45 Ω·mm²/m, 1.04 times that when hot, emissivity 0.70, limit 1,400 °C ([Kanthal appliance handbook](https://www.classe.cornell.edu/~dms79/D-lineNotes/components/Kanthal-heating-wire.pdf)). Kanthal's furnace handbook gives the most a wire in grooves should carry against furnace temperature (Fig. 4, read off the chart): 2.9 W/cm² at 1,100 °C, 2.4 at 1,200 °C, for wire of 3 mm or more; a furnace temperature of 1,250 °C at most; coil diameter 5–8 wire diameters and pitch 2–3. The rig's wire is thinner than 3 mm, which the handbook says must carry less without saying how much; the script allows it 70% of the chart, and that 70% is an estimate. The wire carries {{LOAD}} W/cm² against {{LOADMAX}} allowed. The chart assumes thyristor control and the handbook takes off another 20% for on-off switching; the rig switches with solid-state relays in bursts of a second or so, and even with the 20% off the allowance is {{LOADONOFF}}. No US seller of 3 mm wire by the foot was found.

**Lining.** 114 mm of insulating firebrick and eight 25 mm layers of ceramic fibre blanket around the hot zone, four around the rest. Conductivities are from the makers' tables ([Morgan K-23 brick](https://www.morganthermalceramics.com/media/9429/k-ifb-series_eng.pdf), [Cerablanket 128 kg/m³](https://www.morganthermalceramics.com/media/3993/cerablanket_cerchem-blankets_eng.pdf)); the bricks in the parts list are BNZ grades of the same class, whose own tables were not opened.

**Cooling the lime.** Fresh lime in CO₂ below 886 °C turns back to carbonate, quickly at first. A published design for a kiln heated by hot CO₂ cools its lime in air for that reason and puts an unheated soaking zone between the two gases to keep them apart ([Novel lime calcination system, ACS Omega 2020](https://pmc.ncbi.nlm.nih.gov/articles/PMC7594146/)). The rig does the same: a small blower pushes air up through the bottom 0.6 m and a fan draws it off below the heated walls. How much air gets into the CO₂, and how much CO₂ the lime takes back in the short stretch between the walls and the air, are measured, not predicted.

**Bridging.** A round opening blocks when it is under about six particle diameters ([Purdue notes](https://engineering.purdue.edu/~wassgren/teaching/ME30800/Examples/dim_anal_18.pdf)) and a slot needs about half the width of a round opening ([AIChE CEP, 2013](https://www.aiche.org/sites/default/files/cep/20131125_1.pdf)). The slot is five times the largest lump.

**What is not designed.** The feed hopper's double flap and the discharge gate are a fabricator's job from a sketch. How well they seal sets the purity of the CO₂, which is a gate.

### What the remaining estimates move

Each number that is still an estimate, pushed to both ends of a plausible range. None changes whether the kiln works; the two that move its energy most are how hot the unheated zones run and the allowance for openings.

{{SENS}}

## The array

{{ARRAY}}

Panels stand in east-west tents at 10°, long side up the slope, on two galvanized purlins per slope that run the length of the row. Strings of eight stay under the inverter's 480 V down to a cell temperature of about −39 °C; the coldest reading listed for Corpus Christi is about −11 °C. The inverter takes two strings per tracker ([spec sheet](https://eg4electronics.com/wp-content/uploads/2024/10/EG4-12000XP-Spec-Sheet.pdf)), so 96 modules need three inverters and no combiner boxes. East slopes and west slopes go on separate trackers. Module figures are from [its datasheet](https://a1solarstore.com/var/attachments/product/18660/7703c63d88036db488ec32d8b3972a3c.pdf).

The full-size [array design](designs/solar-array.md) has no inverters: strings feed a DC bus. The rig tests that on one string of eight modules wired straight to a heater bank. The other four of the 108 bought are spares, two of them used to measure soiling, one washed and one not.

**Wind.** The city's design gust for an unoccupied structure is 140 mph ([City bulletin 021](https://www.corpuschristitx.gov/media/iiflluoc/tdi-windstorm-update-to-2024-icc-codes.pdf)). Its full stagnation pressure is 2,399 Pa, which is also the module's rated uplift load. If that pressure lifted every module at once the array would pull 645 kN against 42 kN of its own weight, 7.2 kN on each ground screw. A real tent sees a fraction of that, set by the code's pressure coefficients; working that out and stamping the drawings is the structural engineer's job in the parts list. The screws are sold for a ground mount rated to 185 mph, but their pull-out strength is not on the page. Ballast is not an option: it would take about 60 t of concrete.

## Power

There is no battery on the heaters. Each of the three inverters feeds three of the nine heater circuits through its own relay, contactor and meter, and the inverters are not wired in parallel: the manual describes paralleling only with a shared battery bank. Run this way the inverter's output voltage follows the panels; the manual says so and recommends a battery. Heater wire does not mind.

The controls do mind, so they have their own supply: a 24 V DIN-rail unit that takes anything from 90 to 264 V, powers the PLC and instruments, charges a 24 V battery and switches to it when the input drops ([Mean Well DRC-180B](https://www.trcelectronics.com/products/mean-well-drc-180b)). The controls are taken as {{CONTROLSW}} W, an estimate, which is {{NIGHTWH}} Wh over a 14-hour night from a 2,560 Wh battery. The thermocouples keep logging while the kiln coasts.

## A day in each month

Half-hour steps on the simulator's own profile for the site. The array first carries the standing loss, then repays any heat the kiln lost while unpowered, then burns stone up to the slot's rate; the rest is curtailed. "Coasting" is hours without sun.

{{MONTHS}}

{{YEAR}}

## The rig at other sites

The same rig, rerun where the stone is. Sun and air temperature are from PVGIS with the settings the simulator's own sites use ([frozen here](../data/pilot-rig-sites.json)).

{{SITES}}

What changes inland, and where each figure comes from:

- **Wind.** The design gust for an unoccupied structure is 100 mph at all three inland places against 140 at Corpus Christi (ASCE 7-22, Risk Category I, read from [ASCE's map server](https://gis.asce.org/arcgis/rest/services/ASCE722/w2022_mri300/ImageServer) at each point; the same query gives 138.6 at Corpus Christi). Wind pressure halves. The legs are set 1.4 times further apart, which keeps the purlins at the stress they carry on the coast, and each screw then carries 5.0 kN at the ceiling against 7.2.
- **Windstorm rules.** The state's windstorm inspection applies only in the coastal catastrophe area ([Texas Department of Insurance](https://www.tdi.texas.gov/wind/generalquestio.html)). The engineer stays in the list because the anchoring still needs checking.
- **Stone.** Two New Braunfels plants bid 3/8 in cover rock at $25 and $35 picked up in March 2026 ([Colorado County bid tabulation](https://newtools.cira.state.tx.us/upload/page/6184/Bids/Road%20and%20Bridge%202026/Road%20Materials%20Bid%20Tabulation%202026%20-%20Colorado%20Co.pdf)). The sheet does not print the unit or name the rock; a short ton of limestone is assumed. The quarry at Cleburne works Edwards limestone "above 96.0%" calcium carbonate ([its owner's SEC filing](https://www.sec.gov/Archives/edgar/data/82020/000155837024002201/uslm-20231231xex96d1.htm)) and publishes no stone price.
- **Rock under the array.** The Hill Country soil series have limestone 10–50 cm down ([USDA Eckrant series](https://soilseries.sc.egov.usda.gov/OSD_Docs/E/ECKRANT.html)), so at New Braunfels the 46 in screws need pre-drilled holes. The soils at Cleburne and Odessa were not looked up.
- **Not looked up inland:** permits, yard rent, and whether either quarry will sell forty tonnes of sized stone to a stranger. The Corpus Christi figures are carried over and marked as estimates.

Cleburne is the cheapest place to build it. Odessa makes the most lime ({{ODESSAKG}} kg/day, on 14% more sun) and the most per dollar, but its stone comes 590 km and nothing was found about lime buyers there. Both lime makers bid pebble lime at $300–350 a ton delivered by the truckload in the same tabulation, and one sells hydrated lime by the pallet at $420 a ton from New Braunfels; that is the price a small seller is measured against.

## Parts

"opened" means the seller's page, price list or fee schedule was opened and the figure read from it in December 2026. "listed" means the price was seen in a search listing only. "estimate" means nobody was asked.

{{PARTS}}

{{TOTALS}}

The stone price stands on thin ground: no Texas producer publishes a price for kiln stone, so the line uses an Indiana producer's list price for high-calcium stone and a Texas county's bid rate for haulage. USGS puts the average value of all crushed stone at $18.50 a tonne in 2025.

## What the rig is for

The plan's gates for this stage, and what this design says about each before anything is built:

| Gate | What the design says |
|---|---|
| Array at $350/kWp or less, with a priced route to $175 | ${{ARRAYKWP}} in parts at retail on a 140 mph coast, ${{INLANDKWP}} inland. Modules $269, ground screws ${{SCREWKWP}}, everything else ${{OTHERKWP}}. Not passable as written at any site. |
| Panel temperature and soiling | Two pyranometers, a logger and module thermocouples are in the list. |
| Kiln kWh/kg, split, scaling to 1.3 at 35 t/day | Predicted split: {{PROCESS}} process, the rest standing loss. Standing loss per kg falls with size. The process figure does not, unless the full-size kiln recovers the lime's heat through an exchanger; at {{PROCESS}} the margin under 1.3 is thin. |
| 20–40 t sold to three buyers | A 240-day campaign makes {{CAMPAIGN}} t. |
| CO₂ purity | Depends on the hopper and gate seals and on the air offtake. One sensor in the list, ten gas analyses budgeted. |

## What could still be wrong

- **Silicon carbide against lime.** The shelves are sold for pottery kilns. Calcium-bearing melts are reported to attack silicon carbide refractories; nothing was found on dry lime at 1,100 °C. Two spares are in the list; mullite or high-alumina plates are the fallback, at a lower conductivity.
- **The thin wire's allowance** (above).
- **Ground screw pull-out** (above).
- **Lime taking CO₂ back up** between the walls and the cooling air.
- **Heaters following the sun with nothing to buffer them.** With no battery the inverter can only pass on what the panels give at that moment, and a load above that pulls the voltage down. The PLC has to set the heater power from the pyranometer and back off when the voltage sags. That loop is not designed here, and the inverter's behaviour when overloaded without a battery is not in its manual.
- **Fans on the inverter's raw output.** The blower and offtake fan run only while the heaters do, on the same unsteady supply. If they misbehave they move to a small inverter on the 24 V battery.
- **A lead-acid charger on a lithium battery.** The 24 V supply floats at 27.6 V, which is 3.45 V a cell and inside a LiFePO₄ battery's range, but neither maker's page says the pair is supported.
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
