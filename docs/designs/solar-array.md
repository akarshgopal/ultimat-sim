# Solar array

`engine/designs/solar-array.js` designs the array every plant runs on. It is the one design that replaces no flowsheet unit: it re-prices the simulator's solar supply (`config.pv`), so the price of a kWh at the plant's bus is an output of a bill of materials instead of an input.

## Requirements

- Electricity (PV + storage + land) is the largest cost item of most materials on the scoreboard, today and at the frontier. Until this design it was assumed: $667/kWp (IRENA 2025), 4.12 ¢/kWh at the reference site, and a tenth of that at the frontier.
- That tenth had nothing under it. The raw materials of the simulator's own PV bill of materials, $139/kWp, cost more than the frontier's array: a tenth of today's price is $67/kWp. The frontier assumed solar below the cost of its own glass, steel, copper and silicon.
- A solar-only plant is not a grid power station. It has no grid to connect to, most of its load is DC (electrolyzer stacks, resistance heaters), land limits how much it can build at a site, and the hours its equipment runs depend on the shape of the array's day.

## What the design is

Per kWp of modules (DC, STC), built up from five groups. Three presets: **today** reproduces the simulator's default, a grid-connected world-average utility plant; **buildable now** (`lean-2026`) is what can be ordered in 2026; **lean** is the target.

| $/kWp | Today (IRENA 2025 world average) | Buildable now | Lean target |
|---|---|---|---|
| Module | 145 | 109 | 71 |
| Mounting | 78 | 13 | 13 |
| Wiring, conversion, grid | 201 | 19 | 19 |
| Installation, site preparation | 135 | 17 | 16 |
| Engineering, margin, contingency | 106 | 16 | 12 |
| **Installed, $/kWp** | **665** | **175** | **131** |
| Raw materials, $/kWp | 143 | 76 | 53 |
| Idiot index | 4.6× | 2.3× | 2.4× |
| Yield at the reference site, kWh/kWp·yr | 1,999 | 1,890 | 1,884 |
| Upkeep, $/kWp·yr | 19.4 | 4.0 | 3.8 |
| Land, ha/MWp | 1.71 | 0.52 | 0.50 |
| **Electricity at the bus, ¢/kWh** | **4.09** | **1.08** | **0.85** |

The reference site is 24° latitude with 2,000 kWh/kWp·yr on a fixed 20° mounting (the simulator's reference yield; close to Dakhla's PVGIS year), at 8% over 25 years.

### Module

Mass per m² from the IEA PVPS life-cycle inventory (T12-33:2026, Table 3): 2.0 + 2.0 mm glass, 1.06 kg of encapsulant, 0.13 kg of copper in ribbons and leads; silicon and silver per watt from ITRPV 17. Efficiency carries every per-m² item to a kWp: 4.08 m² of module per kWp at 24.5% efficiency. Whatever in the module's price is not raw material is one line, the ingot, wafer, cell and module factories.

- **Buildable now** is a 2026 TOPCon module: 23.5%, 10 mg/W of silver, 1.8 g/W of polysilicon, an aluminium frame. With $40/kWp of conversion its module comes to $109/kWp, the November 2026 export price (OPIS $0.106/W, InfoLink $0.114/W ex-China).
- **Lean** changes four things. Copper metallization: silver at 10 mg/W is $9.1 of a kWp, and LONGi started a 21 GW copper-metallized line in 2026. No frame: the laminate is clamped to the structure. 1.5 g/W of silicon (ITRPV projects 1.27–1.39). Conversion at $30/kWp.

### Mounting

Three things differ by mounting, and each is derived rather than assumed where it can be:

| | Steel, kg per m² of module | Cell temperature rise, K per kW/m² | Soiling rate against a 20° tilt |
|---|---|---|---|
| Fixed tables (20°) | 9.7 | 25 | 1.00 |
| Trackers | 8.5 | 25 | 0.80 |
| East-west tents (10°) | 3.1 | 31 | 1.20 |
| Flat on the ground | 0.6 | 45 | 1.56 |

- **Steel** for tables and tents is sized from the wind load (`structure`): the gust pressure at 40 m/s, the canopy force coefficient for the tilt (EN 1991-1-4 Table 7.6: 0.9 at 10°, 1.3 at 20°) and a load factor of 1.5 give a factored 1.91 kPa on a 20° table and 1.32 kPa on the tents. Each purlin, rafter, rail and post is a cold-formed section with the modulus its bending moment needs. The one free factor, how much heavier a driven post is than a beam of the same modulus, is set so the 20° table lands on the published 9.73 kg/m² (IEA PVPS §3.6: 524.9 kg per 54 m² table). The same factors on the tent's geometry, modules in portrait with their ends on ridge and valley rails and a short post every two modules, give rails 0.83 and posts 1.82 kg per m² of module, which with fittings is the 3.1 in the table. A vendor of such systems claims "about 70% less steel"; this is 69% less than the table. A tracker's mass is the published one (IEA PVPS field data 7.6, NREL 9.5), made at 1.6× the cost per kg of a table's roll-formed sections, plus drives; a flat array has only edge anchors.
- **Temperature** is a heat balance per m² (`thermalRise`): the front loses 20 W/m²K to air and sky; the rear loses 16 by convection when air passes freely and 4 by radiation to the ground. Free-standing, that is 40 W/m²K, 25 K per kW/m², which is PVGIS's own model at 2 m/s of wind. Tents keep half the rear convection (open ends and ridge gap, ground close beneath). A module on the ground loses its rear heat into dry sand instead, about 4 W/m²K over a day, and sees less wind. With no air behind them at all the tents would run at 42 K per kW/m².
- **Soiling** follows the one station that measured it across tilts, at Mesa, Arizona (Arizona State University): eight tilts over three rain-free periods in 2015–16 (Virkar 2016: 0.093 %/day flat, 0.076 at 10°, 0.066 at 30°, 0.056 at 45°) and three tilts in early 2011 (Cano: 2.02% of a month's insolation lost at 0°, 1.05% at 23°, 0.96% at 33°). One exponential fitted to the shape of both, to 7% rms, gives the factors in the table. Trackers shed dust as they turn and stow.

Galvanized structure costs 1.4× hot-rolled coil in the lean presets (a 2025 Chinese racking tender closed at CNY 0.21/W, about $0.70/kg) and 2.6× in today's.

### Wiring

The lean array feeds the plant's DC bus at string voltage: no inverters, transformers, substation or grid connection. What couples a load to that bus stays in the load's own design (`engine/designs/electrolyzer.js` `coupling`: direct, DC-DC or rectifier). 15% of the plant's power is taken to be AC motors, through string inverters.

The feeder from the field to the bus is sized from first principles. Two conductors of run L carrying P at V with a loss fraction f weigh 4·ρ·d·L²·P / (f·V²). A 20 MWp block has a mean run of 190 m at 1,230 V. Thinner cable loses more power, which more array has to make up, so the loss that minimizes cable plus array is f* = √(cable $ at unit loss ÷ 0.6 × array $): the optimum is 3.6% at peak power for the lean array and 3.1% for the buildable one, against the usual 1.5% design rule. A cheap array is worth thin wire: 0.28 kg of aluminium per kWp. Low-voltage DC only reaches a few hundred metres at this loss, which is why the block is 20 MWp: larger plants repeat the block, each with its own bus and its share of the sun-following load.

### Yield and losses

A site's solar is frozen for one mounting (PVGIS, fixed ~20°, 14% system loss). The design replaces both parts:

- **Geometry and temperature** (`engine/utilization.js` `arrayMonths`): each month's mean day is transposed from the frozen mounting to the designed one (Erbs diffuse fraction, Collares-Pereira & Rabl hourly distribution, Hay–Davies sky, Martin–Ruiz incidence loss, cell temperature rising with irradiance by the mounting's ventilation; trackers backtrack at their ground coverage). Checked against PVGIS itself at six sites from 13° to 41° latitude: flat, east-west and rear-insulated flat arrays within 2% a year, an ideal tracker within 3.5% (`tests/array-geometry.test.js`). For the lean tents, geometry alone gives ×0.923 of the fixed mounting's yield.
- **Losses**, item by item in place of the flat 14%:

| % of energy | Today | Lean |
|---|---|---|
| Soiling | 1.7 | 0.6 |
| Mismatch, LID, connectors | 2.0 | 2.0 |
| Wiring | 1.1 | 2.4 |
| Ageing, averaged over the life | 6.0 | 7.0 |
| Inverters, transformers, clipping | 3.5 | 0.2 |
| Unavailability | 0.5 | 0.5 |
| **All losses** | **14.0** | **12.2** |

Near-flat glass soils faster than tilted glass, so the lean array is cleaned by robots every 3 days instead of every two weeks.

### Mountings compared

The buildable-now array on each mounting at the reference site. The last column is how long a load sized at half the array's rating runs at full power: the shape of the day, which is what a sun-following electrolyzer or DAC unit pays for.

| | $/kWp | kWh/kWp·yr | ¢/kWh | ha/MWp | h/day at half rating |
|---|---|---|---|---|---|
| Fixed tables, 20° | 207 | 2,068 | 1.15 | 1.04 | 8.8 |
| Single-axis trackers | 238 | 2,594 | 1.08 | 1.42 | 10.6 |
| East-west tents, 10° | 175 | 1,890 | 1.08 | 0.52 | 8.6 |
| Laid flat | 166 | 1,837 | 1.06 | 0.49 | 8.5 |

Per kWh the four are within 10% of each other. They differ in what else they cost: trackers take nearly three times the land of tents and run the equipment two hours longer; flat arrays run hottest and soil fastest. The presets use tents because land is what binds the company (README); the scoreboard below chooses between tents and trackers material by material.

## In the scoreboard

The mounting is the scoreboard's choice per material (`SCOREBOARD_CHOICE`: tents or trackers, unless a scenario sets one): each recipe is ranked on both and the row keeps the cheaper. The company simulation builds every plant on the scenario's one array.

| Share of world tonnage | Feasible | Abundant |
|---|---|---|
| Today's scenario (IRENA 2025 solar) | 11% | 3% |
| + this design's "today" array | 12% | 3% |
| + the buildable-now array | 14% | 6% |
| Every other design lean, IRENA 2025 solar | 12% | 6% |
| Every other design lean + the buildable-now array, tents everywhere | 24% | 12% |
| …trackers everywhere | 28% | 12% |
| …the mounting chosen per material | 28% | 12% |
| Frontier with solar assumed at a tenth of today | 95% | 87% |
| Frontier with the lean array at 1.5× its materials | 95% | 87% |

- **The array that can be ordered today is worth more than every other lean design together.** Alone it takes the feasible share from 11% to 14%; every other lean design together, on today's market solar, reaches 12%; together they reach 28%, at today's commodity prices and with no idiot-index squeeze. Most of world tonnage that it does not reach is cement outside the rich countries: at the scoreboard's 100 t/day a cement plant costs nearly twice per tonne what a full-size line does, and a 3,000 t/day line on this array is at India's $80/t, not below it ([the first cement line](../first-plant.md)). With the lean designs, the array takes hydrogen from $3.06 → $0.86/kg, ammonia $0.51 → $0.17/kg and diesel $1.64 → $0.74/kg.
- **Chinese bulk cement is not in that 28%.** With every lean design and the buildable array on tents, clinker costs $85.0/t against China's $40/t, a cost-to-price ratio of 2.124; on trackers it is 2.125. Energy is $34/t of it, most of that the heat store that carries the kiln through the night. The tier is 18% of world tonnage.
- **Mounting is a per-material choice.** Trackers make the fuels and chemicals cheaper, because their electrolyzers and DAC run longer: diesel is $0.82/kg on tents and $0.74 on trackers, and industrial CO₂ and caustic soda are feasible only on trackers. A kiln or glass furnace on a heat store gains nothing from a longer day and takes the tents. Tents everywhere gives 24%, trackers everywhere 28%, the better of the two per material 28%.
- **The frontier's solar price is now derived, and it holds.** The idiot-index target squeezes the lean array to its own raw materials: 1.5 × $53.5 = $80/kWp on tents, where the frontier had assumed $76. Squeezed to their materials, trackers win for every material, since the scoreboard does not ration land: frontier hydrogen $0.294 → $0.309/kg and frontier diesel $0.204 → $0.202/kg, against $0.232 on tents. No material changes status, and bulk methane stays blocked at 1.90× its price (2.05× on tents): 30 kWh/kg is not an array problem.

## How much the unmeasured numbers matter

Three numbers in this design are derived or fitted, not measured on such an array. The buildable-now array with each at a pessimistic value, the feasible share of world tonnage with every other design lean and the mounting chosen per material, and the materials whose status changes against the array as designed.

| | $/kWp | kWh/kWp·yr | ¢/kWh | Feasible | Status changes |
|---|---|---|---|---|---|
| As designed | 175 | 1,890 | 1.08 | 28% | — |
| Tents with no air passing behind the modules | 175 | 1,847 | 1.10 | 28% | none |
| Twice the soiling rate | 175 | 1,879 | 1.08 | 28% | none |
| Twice the structure steel | 188 | 1,891 | 1.14 | 28% | none |
| All three | 188 | 1,837 | 1.18 | 28% | none |

Each costs up to 6% on the price of a kWh, 9% together, and none of them changes any material's status: the 28% at today's prices holds.

## The company on one array or two, and how it weighs land

The company simulation builds every plant on the scenario's array. Two things were tried against that, over the default 25 years on five scenarios: the frontier and today's prices with every lean design and the buildable array (both at 10% market share and 2% land use), and the frontier at 100% market share with 2%, 10% and 25% land use. These runs predate the pass that grounded the model's estimates ([assumptions](../assumptions.md)), so their totals are not today's (the README has those); the comparison between the pickers is what they show.

| Cumulative Gt | Frontier | Today's prices | 2% land | 10% land | 25% land |
|---|---|---|---|---|---|
| Tents, land weighed against all the room left (the old picker) | 11.17 | 9.86 | 38.6 | 59.8 | 62.3 |
| …with each plant choosing tents or trackers (`build.arrayPerPlant`) | 11.06 | 9.38 | 38.0 | 59.1 | 62.6 |
| Tents, land rationed evenly over the years left (`build.landForesight: true`) | 11.04 | 9.73 | 39.5 | 59.5 | 62.1 |
| **Tents, land weighed as it comes on course to run out (`'adaptive'`, now the default)** | **11.17** | **9.85** | **39.5** | **59.8** | **62.3** |

- **Per-plant mounting does not help.** The yearly picker takes trackers while capital is scarce, because they are cheaper per kg, and so spends the land that is scarce later. It stays an option, off by default.
- **Rationing land from the first year is too blunt.** It helps where land binds hardest and costs about 1% elsewhere, because it holds land back in years when capital, not land, is what the company is short of.
- **Weighing land only as it comes on course to run out is the picker's new default.** The land term's weight rises from 1 toward the years left as last year's land take, continued over the years left, approaches the room that remains. It matches the old picker within 0.1% where land does not bind and ends higher where it does: at 2% land use and 100% market share, 39.5 against 38.6 Gt, and 3.73 against 3.52 Gt/yr in the last year. The default (today's) run is unchanged at 5.3 Gt.

## Build plan

1. **A 1 MWp block on a DC bus** with a resistive load bank and one electrolyzer string: measure the coupling loss the consumer designs assume, the feeder loss against the optimum above, and tent module temperature against the 31 K per kW/m² the heat balance gives.
2. **Soiling and cleaning** on the tents at a dusty site for a year: the soiling factor rests on one station in Arizona, and residual soiling under a 3-day robot interval has no independent measurement.
3. **Frameless laminates in clamps** through wind and hail qualification at the tent's 10°; fall back to framed modules (+$18/kWp).
4. **A 20 MWp block** to prove 0.11 labour-hours per m² (prefabricated east-west systems report 400–500 h/MWp) before repeating it.

## Risks and limits

- **Derived, not measured:** tent and ground-level module temperature come from a heat balance whose rear ventilation (half for tents) is a judgment; tent steel comes from a structural sizing calibrated on one published table; soiling against tilt from one station in Arizona (eleven points over two studies). Residual soiling under robotic cleaning has only vendor claims. The table above bounds what each is worth.
- **Commodity prices are 2024–25** (`data/bom.js`). Silver was $28/oz then and $40 in 2025; at 10 mg/W that adds about $4/kWp to the buildable array and nothing to the lean one.
- **Module conversion** ($30–40/kWp) is the largest single line and is a price, not an engineered cost: polysilicon, ingot, wafer, cell and module plants are not designed here.
- **Bifacial gain is not counted**, and tents and flat arrays would get little.
- **Monthly mean days.** The geometry model works on twelve typical days. The weather stress test (`docs/weather-stress.md`) replays ten real years on the lean tents by reshaping each frozen fixed-mounting hour with the month's typical-day ratio, which is approximate on cloudy days.
- **The feeder model assumes the load can be split across 20 MWp blocks**; a steady unit fed from many blocks needs a medium-voltage collection this design does not price.
- **Plant life is capped at the array's 25 years**, with degradation averaged over them.
- **Upkeep follows the simulator's convention**: a fixed share of installed cost. At the design's own price it is the bottom-up figure above; when the idiot-index target or the yearly decline lowers the array's price, cleaning, staff and inspection fall with it, like every other class's fixed O&M.
- **Price decline.** In a company run a designed array's price falls at the scenario's yearly rate toward 1.5× its own raw materials (or the scenario's solar floor when that is lower), never below the raw materials.
- **Air temperature** is each site's monthly ERA5 mean plus 4 K for daytime; wind is not modelled, and the mountings' temperature rises per kW/m² are single numbers.
