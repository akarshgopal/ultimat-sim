# Design: CO₂-to-liquids Fischer–Tropsch island

Status: concept design + build plan. Model: `engine/designs/fischer-tropsch.js` (tested in `tests/design-fischer-tropsch.test.js`). It covers one flowsheet unit, `ft-liquids`, in the `ft-liquids` (bought H₂ and CO₂) and `green-ft` (on-site PEM H₂) recipes. Costs are screening estimates: a bill of materials at 2024–25 commodity prices (`data/bom.js`, plus cobalt and alumina in `DEFAULTS.extraCommodities`) times explicit manufacturing factors. Everything is per kg of diesel, the recipes' product; the naphtha made with it is a co-product. Every number below regenerates from the module and the company simulator (see "Reproduce").

## Why this unit

Diesel was the last H₂ consumer without an engineered design. The recipe prices the island at IEA's 890 USD per kW of liquid output and 0.22 kWh/kg of electricity. Its mass balance is pure stoichiometry (12 CO₂ + 37 H₂ → C₁₂H₂₆ + 24 H₂O): every carbon of the CO₂ becomes diesel, and the island needs no heat. A real CO₂-to-liquids loop differs in four ways the recipe leaves out:
- it loses carbon to a purge and, when its reverse water-gas shift (RWGS) furnace burns tail gas for heat, to the furnace;
- it needs 900 °C heat for the endothermic shift (+41 kJ per mol CO₂);
- it compresses its H₂ and CO₂ to loop pressure;
- a quarter to a third of its liquids is naphtha, not diesel.

It also makes ~152 kJ/mol of 210 °C steam in the FT reactor, which a turbine can turn back into power.

**Short answer:**
- **Lean design:** 97.9% carbon efficiency, 72% of the liquids are diesel. Per kg of diesel:
  - 0.39 kg of naphtha comes with it;
  - $132 per kg/day installed at 100 t/day of diesel (0.84× the recipe scaled there, $196 with catalyst replacements);
  - 3.5 kWh;
  - 0.629 kg H₂ and 4.40 kg CO₂, against the recipe's 0.438 and 3.10.
- **Today's design:** a fired furnace burns 15% of the carbon, for 82% carbon efficiency and 68% diesel; 2.5× the recipe's capex.
- **Frontier diesel:** −14.3% on the abundance scoreboard ($0.288 → $0.247/kg). Two large effects pull against each other:
  - the plant per kg of diesel is 39% bigger, since it makes naphtha too;
  - the naphtha sells at $0.65/kg, but only up to what the world naphtha market (~293 Mt/yr, IEA) can absorb. Replacing all diesel would make ~530 Mt, so the scoreboard keeps 55% of the credit, and that wins.
- **Sun-following still wins:** at today's PV it costs $1.98/kg against $2.07 for the same loop firmed by storage, and it wins at the frontier too.
- Today's scoreboard does not change (designs are off there).

## Requirements

| Requirement | Target | Why |
|---|---|---|
| Carbon efficiency | ≥ 95% of CO₂ carbon to C₅+ liquids | Every lost point needs ~1% more H₂ (the dominant cost) and CO₂ |
| Diesel share | ≥ 70% of liquids (ASF α ≥ 0.90, wax hydrocracked 80% to distillate) | Naphtha is worth less, and its market saturates first |
| Heat for the shift | Electric, ≥ 95% efficient, at 900 °C | A fired furnace burns tail gas: 15% of the carbon |
| Operating profile | Follow the electrolyzer 0 → 100% → 0 daily, ≥ 30% per module, 4 modules; hot standby ~16 h at ~200 °C | No battery firming and no H₂ buffer; the simulator oversizes the loop ~3.5× |
| Installed cost (lean) | ≤ $135 per kg/day of diesel at 100 t/day | The equipment share stays below the energy share at the frontier |
| Catalyst | Co LTFT ≥ 3 years at daily cycling (model: 0.75 × 4 years) | Replacements are 33% of the lean capex (capitalized) |
| Energy | ≤ 3.6 kWh per kg diesel with an atmospheric electrolyzer; ≤ 2.4 with a 30 bar supply | RWGS heat is ~2.8 kWh/kg; H₂ compression 1.1 |

## Model

- **RWGS equilibrium.** van 't Hoff with ΔH° = +41.2 kJ/mol and ΔG°₂₉₈ = +28.6 kJ/mol: K = 2.4 at 900 °C. CO₂ conversion is solved per pass from the actual inlet (fresh feed + recycled CO₂ and CO) at H₂ : CO₂ = 3. The reaction is equimolar, so pressure does not move it.
- **FT selectivity.** Anderson–Schulz–Flory chain growth (α = 0.90 lean, 0.88 today) plus 4% methane above ASF (cobalt makes more C₁ than ASF predicts).
  - C₁–C₄ are lights.
  - C₅–C₉ is naphtha.
  - C₁₀–C₂₀ is middle distillate, sold as diesel (jet included).
  - C₂₁+ wax is hydrocracked at 92% liquid yield, 80% of it to distillate and 20% to naphtha.
  - Lean: lights are 14.6% of the converted carbon; diesel is 72% of the liquids.
- **Loop to steady state.** Tail gas (unconverted CO₂ and CO, the H₂ riding with it, and C₁–C₄ lights) returns to the RWGS. There 80% of the lights per pass (lean; 50% today) are dry-reformed (CH₄ + CO₂ → 2CO + 2H₂) and 2% of the tail gas is purged (3% today). Fixed-point iteration closes the carbon balance to 1e-12: fresh carbon leaves only as liquids, purge or furnace fuel.
- **Fired furnace (today).** It burns enough tail gas (at its lower heating value, 85% furnace efficiency) to cover the RWGS duty. That duty is the reaction heat, plus reforming, plus the last 120 K of sensible heat after the feed/effluent recuperator. The burned share is solved together with the loop.
- **Per kg of diesel.** The plant makes 1/0.72 = 1.39 kg of liquids per kg of diesel.
  - Fresh CO₂ is liquid carbon ÷ carbon efficiency. H₂ follows the carbon at the recipe's 37 : 12, plus 1.2% of the wax mass for hydrocracking.
  - Flows, catalyst, separation, heat and power are sized for the liquids, then divided by the diesel.
  - The override says so with three fields:
    - `inputFactors` (H₂ 1.44, CO₂ 1.42 lean): more of each input per kg of diesel;
    - `outputFactors` (water 1.39): more process water out;
    - `coproductOutputs`: 0.39 kg of naphtha at $0.65/kg, sold into the naphtha market.
- **Energy.**
  - Electric RWGS heat at 95% efficiency.
  - Multistage intercooled compression (≤ 3:1 per stage, 75% efficient) of H₂ and CO₂ from their supply pressures to the 25 bar loop, and of the recycle across a 3 bar loop drop.
  - Pumps, fans and workup at 0.06 kWh per kg of liquids.
  - Overnight standby losses.
  - A condensing turbine credit (20% of the surplus steam after 0.12 kWh/kg of liquids for distillation and hydrocracker heat).
- **Hardware.**
  - RWGS: alloy 800H tubes, wall set by creep allowable at 25 bar and 900 °C, count set by a 40 kW/m² wall heat flux.
  - FT: boiling-water multi-tubular reactor at 220 °C; tube count is the larger of catalyst volume (0.2 kg C₅+ per kg catalyst per hour) and heat-removal area (U 250 W/m²K, 12 K to the coolant). The lean reactor is heat-limited.
  - Compressor packages: ~35 kg/kW at 1 MW, heavier when smaller, lighter for CO₂ and syngas. Exchangers come from duty, U and approach.
  - Separation, the hydrocracker and the product column are lumped per kg/day of liquids.
  - The rest: piping as a share of equipment steel, controls and labour per train, foundations per kg steel, an install factor.
  - Catalyst replacements are capitalized at present value over a 25-year life.

## Results (100 t/day of diesel, the scoreboard plant)

| | Today | Lean |
|---|---|---|
| Operation | baseload, fired RWGS on tail gas | sun-following, electric RWGS |
| Carbon efficiency | 82.3% (purge 3.1%, furnace 14.6%) | 97.9% (purge 2.1%) |
| Diesel share of liquids | 67.9% | 71.9% |
| Naphtha per kg diesel | 0.47 kg | 0.39 kg |
| Feed per kg diesel | 0.789 kg H₂, 5.55 kg CO₂ | 0.629 kg H₂, 4.40 kg CO₂ |
| Installed | $445 per kg/day | $132 per kg/day |
| + catalyst replacements (PV) | $135 | $64 |
| vs recipe at this scale ($233) | ×2.49 | ×0.84 |
| Raw materials | $26.8 per kg/day | $17.2 per kg/day |
| Idiot index | 17× | 7.7× |
| Energy | 0.56 kWh/kg | 3.51 kWh/kg |

Lean energy, kWh per kg diesel:

| Item | kWh/kg |
|---|---|
| RWGS heat (electric) | 2.76 |
| H₂ compression from 1.05 bar | 1.12 |
| CO₂ compression from 1.05 bar (DAC) | 0.35 |
| Recycle | 0.04 |
| Pumps, fans, workup | 0.08 |
| Standby | 0.01 |
| Steam turbine | −0.84 |
| **Net** | **3.51** (2.40 with a 30 bar H₂ supply) |

Lean bill of materials, the largest lines ($ per kg/day of diesel):

| Item | $ | Materials $ | Note |
|---|---|---|---|
| Install (×1.3) | 30.4 | | piping erection, E&I, civil works |
| FT catalyst charge (20% Co, 0.05% Pt / Al₂O₃) | 19.4 | 6.46 | 29.0 m³ |
| Steam turbine generator | 17.5 | | 3.5 MW on the surplus FT steam |
| H₂ feed compressor | 15.3 | 1.02 | 4.6 MW in 4 trains, 3 stages |
| Controls, analyzers, safety, engineering | 7.9 | | 4 trains |
| Heater power supply | 6.9 | | 11.5 MW at $60/kW |
| RWGS tubes, alloy 800H (Ni share) | 6.7 | 1.68 | 87 × 100 mm × 10 m, 12.9 mm wall |
| Loop piping, valves, structure | 5.3 | 1.76 | 0.5× equipment steel |

Knobs:
- **Chain growth is the big lever.** α 0.86 → 0.90 → 0.93 moves the diesel share 64% → 72% → 77%, installed cost $152 → $132 → $123 per kg/day, and energy 4.4 → 3.5 → 3.2 kWh/kg.
- **A hotter RWGS barely helps.** 800 → 950 °C cuts recycle 1.1 → 1.0 and cost by $0.6 per kg/day.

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
1. **Pilot (1 t/day).** A single module: RWGS + FT + hydrocracker, tail-gas recycle with lights reforming. It closes the carbon balance (target ≥ 95%), the product split (≥ 70% distillate) and the turndown (30–100% following a PV trace).
2. **Demonstration (25 t/day).** Four modules sharing a steam turbine and product workup; standby on stored heat.
3. **First commercial plant (100 t/day of diesel)**, the scoreboard plant.

## Risks

- **Catalyst life under daily cycling.** Replacements are already 33% of the lean capex; halving the life adds $72 per kg/day.
- **Chain growth under cycling.** If α drifts from 0.90 to 0.86, the plant per kg of diesel grows 15% and energy 25%.
- **Metal dusting** of the RWGS tubes in CO-rich gas at 500–800 °C. The alloy share and the 12 MPa allowable may be optimistic.
- **Lights reforming** at 80% per pass needs a catalyst that reforms CH₄ with CO₂ without coking. At 30%, carbon efficiency falls from 97.9% to 97.3%: the lights build up in the loop and leave with the purge.
- **Naphtha market.** At world scale e-diesel makes 1.8× the naphtha the world uses. Everything past that is priced at zero; a steam cracker or a naphtha-to-jet route would recover it. The diesel cost is sensitive to this: at the ~203 Mt trade-press figure for the market, the scoreboard would keep 38% of the credit and diesel would move −1.4% instead of −14.3%.

## Reproduce

```js
const D = require('./engine/designs/fischer-tropsch.js');
D.design(D.PRESETS.lean.params);                                   // tables above (today: D.PRESETS.today.params)
D.sweep(D.PRESETS.lean.params, 'asfAlpha', [0.86, 0.9, 0.93]);
D.sweep(D.PRESETS.lean.params, 'rwgsTemperatureC', [800, 950]);
D.simulatorOverride(D.PRESETS.lean.params);                        // { 'ft-liquids': { …, inputFactors, outputFactors, coproductOutputs } }
// Scoreboard: the Abundance view's frontier puts every design at its lean preset.
// Baseload variant: simulatorOverride({ ...D.PRESETS.lean.params, operation: 'baseload' }).
```
