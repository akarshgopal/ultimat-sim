# Design: CO₂-to-liquids Fischer–Tropsch island

Status: concept design + build plan. Model: `engine/designs/fischer-tropsch.js` (tested in `tests/design-fischer-tropsch.test.js`). It covers one flowsheet unit, `ft-liquids`, in the `ft-liquids` (bought H₂ and CO₂) and `green-ft` (on-site PEM H₂) recipes. Costs are screening estimates: a bill of materials at 2024–25 commodity prices (`data/bom.js`, plus cobalt and alumina in `DEFAULTS.extraCommodities`) times explicit manufacturing factors. Everything is per kg of diesel, the recipes' product; the naphtha sold with it is a co-product. Every model number below is a checked fact: `fischer-tropsch.facts.js` computes it from the module and the company simulator, and `npm run docs:facts` rewrites it when the code changes.

## Why this unit

Diesel was the last H₂ consumer without an engineered design. The recipe prices the island at IEA's 890 USD per kW of liquid output and 0.22 kWh/kg of electricity. Its mass balance is pure stoichiometry (12 CO₂ + 37 H₂ → C₁₂H₂₆ + 24 H₂O): every carbon of the CO₂ becomes diesel, and the island needs no heat. A real CO₂-to-liquids loop differs in four ways the recipe leaves out:
- it loses carbon to a purge and, when its reverse water-gas shift (RWGS) furnace burns tail gas for heat, to the furnace;
- it needs 900 °C heat for the endothermic shift (+41 kJ per mol CO₂);
- it compresses its H₂ and CO₂ to loop pressure;
- a quarter of what it makes is naphtha, not diesel.

It also makes ~152 kJ/mol of 210 °C steam in the FT reactor, which a turbine can turn back into power.

**Short answer:**
- **Lean design:** 97.6% carbon efficiency. 60% of the naphtha is steam-reformed back to syngas, so 86.5% of what it sells is diesel. Per kg of diesel:
  - 0.16 kg of naphtha comes with it;
  - $133 per kg/day installed at 100 t/day (0.85× the recipe scaled there, $197 with catalyst replacements);
  - 4.0 kWh;
  - 0.525 kg H₂ and 3.67 kg CO₂, against the recipe's 0.438 and 3.10.
- **Today's design:** a fired furnace burns 15% of the carbon, for 82% carbon efficiency; all its naphtha is sold; 2.5× the recipe's capex.
- **Frontier diesel:** $0.185/kg on the abundance scoreboard, −33.9% against the same frontier with the recipe's FT unit ($0.279).
- **The scoreboard picks the recycle share.** How much naphtha to reform rather than sell depends on how much the world naphtha market absorbs, which only the world-scale scoreboard sees. So the design declares the share as a scoreboard choice (`SCOREBOARD_CHOICE`: 0, 20, 40, 60, 80 or 100%), and the scoreboard ranks the diesel recipes at each and keeps the cheapest. At the IEA's 293 Mt market it picks 40%; at the 203 Mt trade-press figure, 60%. The preset (60%) is what the company's own plants are built with, and what the scoreboard uses when the user sets the share.
- **Sun-following still wins** over the same loop firmed by storage, at today's PV and at the frontier: frontier diesel $0.185/kg sun-following against $0.237 firmed by storage; at today's PV $1.74 against $1.91.
- Today's scoreboard does not change (designs are off there).

## Requirements

| Requirement | Target | Why |
|---|---|---|
| Carbon efficiency | ≥ 95% of CO₂ carbon to C₅+ liquids sold | Every lost point needs ~1% more H₂ (the dominant cost) and CO₂ |
| Diesel share | ≥ 85% of liquids sold (ASF α ≥ 0.90, wax hydrocracked 80% to distillate, 60% of the naphtha reformed back) | Naphtha is worth less, and at world scale its market saturates first |
| Heat for the shift | Electric, ≥ 95% efficient, at 900 °C | A fired furnace burns tail gas: 15% of the carbon |
| Operating profile | Follow the electrolyzer 0 → 100% → 0 daily, ≥ 30% per module, 4 modules; hot standby ~16 h at ~200 °C | No battery firming and no H₂ buffer; the simulator oversizes the loop ~3.5× |
| Installed cost (lean) | ≤ $135 per kg/day of diesel at 100 t/day | The equipment share stays below the energy share at the frontier |
| Catalyst | Co LTFT ≥ 3 years at daily cycling (model: 0.75 × 4 years) | Replacements are 32% of the lean capex (capitalized) |
| Energy | ≤ 4.0 kWh per kg diesel with an atmospheric electrolyzer; ≤ 3.1 with a 30 bar supply | RWGS and reformer heat are ~3.5 kWh/kg; H₂ compression 0.9 |

## Model

- **RWGS equilibrium.** van 't Hoff with ΔH° = +41.2 kJ/mol and ΔG°₂₉₈ = +28.6 kJ/mol: K = 2.4 at 900 °C. CO₂ conversion is solved per pass from the actual inlet (fresh feed + recycled CO₂ and CO) at H₂ : CO₂ = 3. The reaction is equimolar, so pressure does not move it.
- **FT selectivity.** Anderson–Schulz–Flory chain growth (α = 0.90 lean, 0.88 today) plus 4% methane above ASF (cobalt makes more C₁ than ASF predicts).
  - C₁–C₄ are lights.
  - C₅–C₉ is naphtha.
  - C₁₀–C₂₀ is middle distillate, sold as diesel (jet included).
  - C₂₁+ wax is hydrocracked at 92% liquid yield, 80% of it to distillate and 20% to naphtha.
  - Lights are 14.6% of the converted carbon; before any recycle, diesel is 72% of the liquids.
- **Loop to steady state.** Tail gas (unconverted CO₂ and CO, the H₂ riding with it, and C₁–C₄ lights) returns to the RWGS. There 80% of the lights per pass (lean; 50% today) are dry-reformed (CH₄ + CO₂ → 2CO + 2H₂) and 2% of the tail gas is purged (3% today).
- **Naphtha recycle (`naphthaRecycle`).** A share of the naphtha goes back to a pre-reformer ahead of the shift. It is steam-reformed (CₙHₘ + nH₂O → nCO + (n + m/2)H₂, steam from the FT steam system) at +206 kJ per mol of carbon. Its carbon is kept, so the loop makes more diesel per kg of CO₂ at the cost of reformer heat and a bigger loop.
- **Carbon balance.** Fixed-point iteration closes it to 1e-12: fresh carbon leaves only as liquids sold, purge or furnace fuel.
- **Fired furnace (today).** It burns enough tail gas (at its lower heating value, 85% furnace efficiency) to cover the RWGS duty. That duty is the reaction heat, plus reforming, plus the last 120 K of sensible heat after the feed/effluent recuperator. The burned share is solved together with the loop.
- **Per kg of diesel.**
  - Fresh CO₂ is the diesel's carbon over the diesel share and the carbon efficiency. H₂ follows the carbon at the recipe's 37 : 12, plus 1.2% of the wax mass for hydrocracking.
  - The FT reactor, catalyst and workup are sized for everything the reactor makes (recycled naphtha included); heat and power for the whole loop; then all of it is divided by the diesel.
  - The override says so with three fields:
    - `inputFactors` (H₂ 1.20, CO₂ 1.18 lean): more of each input per kg of diesel;
    - `outputFactors`: more process water out;
    - `coproductOutputs`: 0.16 kg of naphtha at $0.65/kg, sold into the naphtha market.
- **Energy.**
  - Electric RWGS and pre-reformer heat at 95% efficiency.
  - Multistage intercooled compression (≤ 3:1 per stage, 75% efficient) of H₂ and CO₂ from their supply pressures to the 25 bar loop, and of the recycle across a 3 bar loop drop.
  - Pumps, fans and workup at 0.06 kWh per kg of liquids.
  - Overnight standby losses.
  - A condensing turbine credit (20% of the surplus steam after 0.12 kWh/kg of liquids for distillation and hydrocracker heat).
- **Hardware.**
  - RWGS: alloy 800H tubes, wall set by creep allowable at 25 bar and 900 °C, count set by a 40 kW/m² wall heat flux. A stainless naphtha pre-reformer.
  - FT: boiling-water multi-tubular reactor at 220 °C; tube count is the larger of catalyst volume (0.2 kg C₅+ per kg catalyst per hour) and heat-removal area (U 250 W/m²K, 12 K to the coolant). The lean reactor is heat-limited.
  - Compressor packages: ~35 kg/kW at 1 MW, heavier when smaller, lighter for CO₂ and syngas. Exchangers come from duty, U and approach.
  - Separation, the hydrocracker and the product column are lumped per kg/day of liquids made.
  - The rest: piping as a share of equipment steel, controls and labour per train, foundations per kg steel, an install factor.
  - Catalyst replacements are capitalized at present value over a 25-year life.

## Results (100 t/day of diesel, the scoreboard plant)

| | Today | Lean |
|---|---|---|
| Operation | baseload, fired RWGS on tail gas, naphtha sold | sun-following, electric RWGS, 60% of the naphtha reformed |
| Carbon efficiency | 82.3% (purge 3.1%, furnace 14.6%) | 97.6% (purge 2.4%) |
| Diesel share of liquids sold | 67.9% | 86.5% |
| Naphtha per kg diesel | 0.47 kg | 0.16 kg |
| Feed per kg diesel | 0.789 kg H₂, 5.55 kg CO₂ | 0.525 kg H₂, 3.67 kg CO₂ |
| Installed | $445 per kg/day | $133 per kg/day |
| + catalyst replacements (PV) | $135 | $64 |
| vs recipe at this scale ($233) | ×2.49 | ×0.85 |
| Raw materials | $26.8 per kg/day | $17.4 per kg/day |
| Idiot index | 17× | 7.6× |
| Energy | 0.56 kWh/kg | 3.98 kWh/kg |

Lean energy, kWh per kg diesel:

| Item | kWh/kg |
|---|---|
| RWGS and pre-reformer heat (electric) | 3.48 |
| H₂ compression from 1.05 bar | 0.93 |
| CO₂ compression from 1.05 bar (DAC) | 0.29 |
| Recycle | 0.04 |
| Pumps, fans, workup | 0.07 |
| Standby | 0.01 |
| Steam turbine | −0.84 |
| **Net** | **3.98** (3.05 with a 30 bar H₂ supply) |

Lean bill of materials, the largest lines ($ per kg/day of diesel):

| Item | $ | Materials $ | Note |
|---|---|---|---|
| Install (×1.3) | 30.8 | | piping erection, E&I, civil works |
| FT catalyst charge (20% Co, 0.05% Pt / Al₂O₃) | 19.4 | 6.46 | 29.0 m³ |
| Steam turbine generator | 17.6 | | 3.5 MW on the surplus FT steam |
| H₂ feed compressor | 13.3 | 0.89 | 3.9 MW in 4 trains, 3 stages |
| Heater power supply | 8.7 | | 14.5 MW at $60/kW |
| RWGS tubes, alloy 800H (Ni share) | 8.5 | 2.13 | 110 × 100 mm × 10 m, 12.9 mm wall |
| Controls, analyzers, safety, engineering | 7.9 | | 4 trains |
| Loop piping, valves, structure | 5.1 | 1.70 | 0.5× equipment steel |

### Naphtha: sell it or reform it

Frontier diesel ($/kg on the scoreboard) against the share of naphtha recycled, for the two estimates of the world naphtha market. The scoreboard credits naphtha only up to what that market absorbs at world diesel scale.

| Recycled | IEA 293 Mt/yr | Trade press 203 Mt/yr |
|---|---|---|
| 0% (sell it all) | 0.219 | 0.264 |
| 20% | 0.202 | 0.247 |
| 40% | 0.185 | 0.229 |
| **60% (lean preset)** | **0.212** | **0.212** |
| 80% | 0.246 | 0.246 |
| 100% (diesel only) | 0.279 | 0.279 |

- **Too little recycle:** naphtha the market cannot take earns nothing, and the cost depends on how big that market is.
- **Too much:** reformer heat and a bigger loop cost more than the naphtha was worth.
- **The choice:** the scoreboard takes the cheapest row of this table for the market size in `data/markets.js` (the IEA's, so 40%). The preset, 60%, is the most recycle that still sells all the naphtha it makes at either estimate: the robust share for a plant that cannot see the world market.

Knobs:
- **Chain growth is the big lever.** α 0.86 → 0.90 → 0.93 moves installed cost $158 → $133 → $124 per kg/day and energy 5.2 → 4.0 → 3.5 kWh/kg.
- **A hotter RWGS barely helps.**

## How the simulator takes the extra feed and the naphtha

`engine/company.js` `designedPathway` applies the override's fields to the recipe flowsheet:
- **`inputFactors: { H2, CO2 }`** scales each input's supply chain, upstream from the unit:
  - a bought feed: its kg per kg grows;
  - the unit that makes it (the electrolyzer in `green-ft`): it grows by the extra it must make, along with its capex, kWh, variable O&M, its O₂ co-product and its water. The SWRO and the seawater behind it grow the same way.
- **`outputFactors`** scales the unit's water output.
- **`coproductOutputs`** adds the naphtha stream to a co-product sink, and a co-product sale.
- **Purge:** whatever extra input is not water or naphtha leaves as a purge to flare, so every unit balances.

The naphtha market (`data/markets.js`, 7.2 mb/d ≈ 293 Mt/yr in 2024 per the IEA Oil Market Report, at $0.65/kg) is co-product-only. It is not a scoreboard row; it caps how much naphtha credit a diesel plant can claim at world scale. A captive H₂ or CO₂ supplier is sized from the scaled feed. The plant design and the drawing use the same designed flowsheet, so the naphtha and the purge are streams on the P&ID and the TEA reconciles exactly.

## Build plan

0. **Bench (months 0–6).**
   - Co catalyst cycling: 2 × 365 daily start/stops at 200 °C hot standby; measure activity loss against the 0.75 life factor, and α (the diesel share) as the catalyst ages.
   - Electric RWGS tube at 900 °C, 40 kW/m², 25 bar: 2,000 h, coking and metal dusting on alloy 800H.
   - Naphtha pre-reformer on FT naphtha (paraffinic, sulphur-free): conversion and carbon laydown at the steam ratio the loop can spare.
1. **Pilot (1 t/day).** A single module: RWGS + FT + hydrocracker, tail-gas recycle with lights reforming, naphtha recycle. It closes the carbon balance (target ≥ 95%), the product split (≥ 85% distillate sold) and the turndown (30–100% following a PV trace).
2. **Demonstration (25 t/day).** Four modules sharing a steam turbine and product workup; standby on stored heat.
3. **First commercial plant (100 t/day of diesel)**, the scoreboard plant.

## Risks

- **Catalyst life under daily cycling.** Replacements are already 32% of the lean capex; halving the life adds $71 per kg/day.
- **Chain growth under cycling.** If α drifts from 0.90 to 0.86, installed cost per kg of diesel rises 19% and energy 31%.
- **Metal dusting** of the RWGS tubes in CO-rich gas at 500–800 °C. The alloy share and the 12 MPa allowable may be optimistic.
- **Lights reforming** at 80% per pass needs a catalyst that reforms CH₄ with CO₂ without coking. At 30%, carbon efficiency falls from 97.6% to 96.8%: the lights build up in the loop and leave with the purge.
- **Naphtha market.** The preset sells ~212 Mt of naphtha at world diesel scale, about what the world uses. If the market is the IEA's 293 Mt, 40% recycle would be cheaper; a naphtha-to-jet route would make the question moot.

## Reproduce

```js
const D = require('./engine/designs/fischer-tropsch.js');
D.design(D.PRESETS.lean.params);                                   // tables above (today: D.PRESETS.today.params)
D.design({ ...D.PRESETS.lean.params, naphthaRecycle: 0.4 });       // the naphtha table's rows
D.sweep(D.PRESETS.lean.params, 'asfAlpha', [0.86, 0.9, 0.93]);
D.simulatorOverride(D.PRESETS.lean.params);                        // { 'ft-liquids': { …, inputFactors, outputFactors, coproductOutputs } }
// Scoreboard numbers: the scenarios in docs/designs/fischer-tropsch.facts.js (the Abundance view's
// frontier, with the naphtha share pinned and the naphtha market at each estimate for the table).
```
