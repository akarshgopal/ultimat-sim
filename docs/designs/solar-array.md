# Solar array

`engine/designs/solar-array.js` designs the array every plant runs on. It is the one design that replaces no flowsheet unit: it re-prices the simulator's solar supply (`config.pv`), so the price of a kWh at the plant's bus is an output of a bill of materials instead of an input.

## Requirements

- Electricity (PV + storage + land) is the largest cost item of most materials on the scoreboard, today and at the frontier. Until this design it was assumed: $758/kWp (IRENA 2023), 4.55 ¢/kWh at the reference site, and a tenth of that at the frontier.
- That tenth had nothing under it. The raw materials of the simulator's own PV bill of materials, $139/kWp, cost more than the frontier's array: a tenth of today's price is $76/kWp. The frontier assumed solar below the cost of its own glass, steel, copper and silicon.
- A solar-only plant is not a grid power station. It has no grid to connect to, most of its load is DC (electrolyzer stacks, resistance heaters), land limits how much it can build at a site, and the hours its equipment runs depend on the shape of the array's day.

## What the design is

Per kWp of modules (DC, STC), built up from five groups. Three presets: **today** reproduces the simulator's default, a grid-connected world-average utility plant; **buildable now** (`lean-2026`) is what can be ordered in 2026; **lean** is the target.

| $/kWp | Today (IRENA 2023 world average) | Buildable now | Lean target |
|---|---|---|---|
| Module | 225 | 109 | 71 |
| Mounting | 78 | 15 | 14 |
| Wiring, conversion, grid | 201 | 19 | 19 |
| Installation, site preparation | 135 | 17 | 16 |
| Engineering, margin, contingency | 121 | 16 | 12 |
| **Installed, $/kWp** | **760** | **176** | **132** |
| Raw materials, $/kWp | 143 | 77 | 54 |
| Idiot index | 5.3× | 2.3× | 2.4× |
| Yield at the reference site, kWh/kWp·yr | 1,999 | 1,892 | 1,886 |
| Upkeep, $/kWp·yr | 19.7 | 4.0 | 3.8 |
| Land, ha/MWp | 1.71 | 0.52 | 0.50 |
| **Electricity at the bus, ¢/kWh** | **4.55** | **1.08** | **0.86** |

The reference site is 24° latitude with 2,000 kWh/kWp·yr on a fixed 20° mounting (the simulator's reference yield; close to Dakhla's PVGIS year), at 8% over 25 years.

### Module

Mass per m² from the IEA PVPS life-cycle inventory (T12-33:2026, Table 3): 2.0 + 2.0 mm glass, 1.06 kg of encapsulant, 0.13 kg of copper in ribbons and leads; silicon and silver per watt from ITRPV 17. Efficiency carries every per-m² item to a kWp: 4.08 m² of module per kWp at 24.5% efficiency. Whatever in the module's price is not raw material is one line, the ingot, wafer, cell and module factories.

- **Buildable now** is a 2026 TOPCon module: 23.5%, 10 mg/W of silver, 1.8 g/W of polysilicon, an aluminium frame. With $40/kWp of conversion its module comes to $109/kWp, the November 2026 export price (OPIS $0.106/W, InfoLink $0.114/W ex-China).
- **Lean** changes four things. Copper metallization: silver at 10 mg/W is $9.1 of a kWp, and LONGi started a 21 GW copper-metallized line in 2026. No frame: the laminate is clamped to the structure. 1.5 g/W of silicon (ITRPV projects 1.27–1.39). Conversion at $30/kWp.

### Mounting

Steel per m² of module, scaled with the design gust as V^(4/3) (bending members under a load ∝ V²):

- fixed 20° tables on driven piles, 9.7 kg/m² (IEA PVPS §3.6: 524.9 kg per 54 m² table);
- single-axis trackers, 8.5 kg/m² (IEA PVPS field data 7.6; NREL 9.5), made at 1.6× the cost per kg of a table's roll-formed sections, plus drives;
- east-west tents at 10°, 3.4 kg/m²: about half the wind force of a 25° table (EN 1991-1-4 Table 7.6, c_f −0.9 against −1.6) on short posts;
- laid flat on graded ground, 0.6 kg/m² of edge anchors.

Galvanized structure costs 1.4× hot-rolled coil in the lean presets (a 2025 Chinese racking tender closed at CNY 0.21/W, about $0.70/kg) and 2.6× in today's.

### Wiring

The lean array feeds the plant's DC bus at string voltage: no inverters, transformers, substation or grid connection. What couples a load to that bus stays in the load's own design (`engine/designs/electrolyzer.js` `coupling`: direct, DC-DC or rectifier). 15% of the plant's power is taken to be AC motors, through string inverters.

The feeder from the field to the bus is sized from first principles. Two conductors of run L carrying P at V with a loss fraction f weigh 4·ρ·d·L²·P / (f·V²). A 20 MWp block has a mean run of 190 m at 1,230 V. Thinner cable loses more power, which more array has to make up, so the loss that minimizes cable plus array is f* = √(cable $ at unit loss ÷ 0.6 × array $): the optimum is 3.5% at peak power for the lean array and 3.0% for the buildable one, against the usual 1.5% design rule. A cheap array is worth thin wire: 0.28 kg of aluminium per kWp. Low-voltage DC only reaches a few hundred metres at this loss, which is why the block is 20 MWp: larger plants repeat the block, each with its own bus and its share of the sun-following load.

### Yield and losses

A site's solar is frozen for one mounting (PVGIS, fixed ~20°, 14% system loss). The design replaces both parts:

- **Geometry and temperature** (`engine/utilization.js` `arrayMonths`): each month's mean day is transposed from the frozen mounting to the designed one (Erbs diffuse fraction, Collares-Pereira & Rabl hourly distribution, Hay–Davies sky, Martin–Ruiz incidence loss, cell temperature rising with irradiance by the mounting's ventilation; trackers backtrack at their ground coverage). Checked against PVGIS itself at six sites from 13° to 41° latitude: flat, east-west and rear-insulated flat arrays within 2% a year, an ideal tracker within 3.5% (`tests/array-geometry.test.js`). For the lean tents, geometry alone gives ×0.925 of the fixed mounting's yield.
- **Losses**, item by item in place of the flat 14%:

| % of energy | Today | Lean |
|---|---|---|
| Soiling | 1.7 | 0.8 |
| Mismatch, LID, connectors | 2.0 | 2.0 |
| Wiring | 1.1 | 2.4 |
| Ageing, averaged over the life | 6.0 | 7.0 |
| Inverters, transformers, clipping | 3.5 | 0.2 |
| Unavailability | 0.5 | 0.5 |
| **All losses** | **14.0** | **12.4** |

Near-flat glass soils faster than tilted glass (1.6× for the tents, 2× flat), so the lean array is cleaned by robots every 3 days instead of every two weeks.

### Mountings compared

The buildable-now array on each mounting at the reference site. The last column is how long a load sized at half the array's rating runs at full power: the shape of the day, which is what a sun-following electrolyzer or DAC unit pays for.

| | $/kWp | kWh/kWp·yr | ¢/kWh | ha/MWp | h/day at half rating |
|---|---|---|---|---|---|
| Fixed tables, 20° | 207 | 2,068 | 1.15 | 1.04 | 8.8 |
| Single-axis trackers | 238 | 2,594 | 1.08 | 1.42 | 10.6 |
| East-west tents, 10° | 176 | 1,892 | 1.08 | 0.52 | 8.6 |
| Laid flat | 166 | 1,868 | 1.04 | 0.49 | 8.5 |

Per kWh the four are within 10% of each other. They differ in what else they cost: trackers take nearly three times the land of tents and run the equipment two hours longer; flat arrays run hottest and soil fastest. The presets use tents because land is what binds the company (README); the scoreboard below chooses between tents and trackers material by material.

## In the scoreboard

The mounting is the scoreboard's choice per material (`SCOREBOARD_CHOICE`: tents or trackers, unless a scenario sets one): each recipe is ranked on both and the row keeps the cheaper. The company simulation builds every plant on the scenario's one array.

| Share of world tonnage | Feasible | Abundant |
|---|---|---|
| Today's scenario (IRENA 2023 solar) | 7% | 3% |
| + this design's "today" array | 7% | 3% |
| + the buildable-now array | 27% | 5% |
| Every other design lean, IRENA 2023 solar | 27% | 8% |
| Every other design lean + the buildable-now array, tents everywhere | 66% | 30% |
| …trackers everywhere | 54% | 14% |
| …the mounting chosen per material | 69% | 30% |
| Frontier with solar assumed at a tenth of today | 70% | 68% |
| Frontier with the lean array at 1.5× its materials | 70% | 68% |

- **The array that can be ordered today is worth as much as every other lean design together.** Either alone takes the feasible share from 7% to 27%; together they reach 69%, at today's commodity prices and with no idiot-index squeeze. With the lean designs, the array takes hydrogen from $3.48 → $0.87/kg, ammonia $0.57 → $0.17/kg and diesel $1.67 → $0.74/kg.
- **That 69% includes Chinese bulk cement at parity, and should be read as 54–69%.** With every lean design and the buildable array on tents, clinker costs $39.9/t against China's $40/t, a cost-to-price ratio of 0.997; on trackers it is 1.006. The tier is 16% of world tonnage. A result that turns on a tenth of a percent is not a result.
- **Mounting is a per-material choice.** Trackers make the fuels and chemicals cheaper, because their electrolyzers and DAC run longer: diesel is $0.82/kg on tents and $0.74 on trackers, and industrial CO₂ and caustic soda are feasible only on trackers. A kiln or glass furnace on a heat store gains nothing from a longer day and takes the tents. Tents everywhere gives 66%, trackers everywhere 54%, the better of the two per material 69%.
- **The frontier's solar price is now derived, and it holds.** The idiot-index target squeezes the lean array to its own raw materials: 1.5 × $54.4 = $82/kWp on tents, where the frontier had assumed $76. Squeezed to their materials, trackers win for every material, since the scoreboard does not ration land: frontier hydrogen $0.306 → $0.323/kg and frontier diesel $0.215 → $0.209/kg, against $0.243 on tents. No material changes status, and bulk methane stays blocked at 1.94× its price (2.10× on tents): 30 kWh/kg is not an array problem.

## How much the unmeasured numbers matter

Three numbers in this design are bounds or vendor claims, not measurements. The buildable-now array on tents with each at a pessimistic value, and the feasible share of world tonnage with every other design lean and the mounting chosen per material; the last column leaves out Chinese bulk cement, which sits at parity.

| | $/kWp | kWh/kWp·yr | ¢/kWh | Feasible | …without Chinese bulk cement |
|---|---|---|---|---|---|
| As designed | 176 | 1,892 | 1.08 | 69% | 54% |
| Tents as hot as a rear-insulated module (37 K per kW/m², not 30) | 176 | 1,863 | 1.10 | 54% | 54% |
| Twice the soiling rate | 176 | 1,876 | 1.09 | 54% | 54% |
| Twice the structure steel | 191 | 1,893 | 1.16 | 49% | 49% |
| All three | 191 | 1,849 | 1.18 | 49% | 49% |

Each costs 1–9% on the price of a kWh. Any one of them is enough to take Chinese bulk cement off the feasible list, which is why the headline is quoted without it; doubling the structure steel also costs a further 5% of world tonnage that is feasible by a small margin. Read the result at today's prices as about half of world tonnage, robust to these three assumptions, with Chinese bulk cement and a few near-parity materials on top if the array comes in as designed.

## The company on one array or two, and how it weighs land

The company simulation builds every plant on the scenario's array. Two things were tried against that, over the default 25 years on five scenarios: the frontier and today's prices with every lean design and the buildable array (both at 10% market share and 2% land use), and the frontier at 100% market share with 2%, 10% and 25% land use.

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

1. **A 1 MWp block on a DC bus** with a resistive load bank and one electrolyzer string: measure the coupling loss the consumer designs assume, the feeder loss against the optimum above, and tent module temperature against the 30 K per kW/m² assumed.
2. **Soiling and cleaning** on the tents at a dusty site for a year: the 1.6× soiling factor and the 3-day robot interval are the least-measured numbers here.
3. **Frameless laminates in clamps** through wind and hail qualification at the tent's 10°; fall back to framed modules (+$18/kWp).
4. **A 20 MWp block** to prove 0.11 labour-hours per m² (prefabricated east-west systems report 400–500 h/MWp) before repeating it.

## Risks and limits

- **Not measured:** ground-level and tent module temperatures (no public data for earth-mounted arrays; the flat mounting uses the rear-insulated value that reproduces PVGIS's building-integrated yields), residual soiling under robotic cleaning, and steel for east-west tents (a vendor's "70% less steel" and the wind-force ratio).
- **Commodity prices are 2024–25** (`data/bom.js`). Silver was $28/oz then and $40 in 2025; at 10 mg/W that adds about $4/kWp to the buildable array and nothing to the lean one.
- **Module conversion** ($30–40/kWp) is the largest single line and is a price, not an engineered cost: polysilicon, ingot, wafer, cell and module plants are not designed here.
- **Bifacial gain is not counted**, and tents and flat arrays would get little.
- **Monthly mean days.** The geometry model works on twelve typical days. The weather stress test (`docs/weather-stress.md`) replays ten real years on the lean tents by reshaping each frozen fixed-mounting hour with the month's typical-day ratio, which is approximate on cloudy days.
- **The feeder model assumes the load can be split across 20 MWp blocks**; a steady unit fed from many blocks needs a medium-voltage collection this design does not price.
- **Plant life is capped at the array's 25 years**, with degradation averaged over them.
- **Upkeep follows the simulator's convention**: a fixed share of installed cost. At the design's own price it is the bottom-up figure above; when the idiot-index target or the yearly decline lowers the array's price, cleaning, staff and inspection fall with it, like every other class's fixed O&M.
- **Price decline.** In a company run a designed array's price falls at the scenario's yearly rate toward 1.5× its own raw materials (or the scenario's solar floor when that is lower), never below the raw materials.
- **Air temperature** is each site's monthly ERA5 mean plus 4 K for daytime; wind is not modelled, and the mountings' temperature rises per kW/m² are single numbers.
