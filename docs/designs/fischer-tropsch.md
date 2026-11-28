# Design: CO₂-to-liquids Fischer–Tropsch island

Status: concept design + build plan. Model: `engine/designs/fischer-tropsch.js` (tested in `tests/design-fischer-tropsch.test.js`). It covers one flowsheet unit, `ft-liquids`, in the `ft-liquids` (bought H₂ and CO₂) and `green-ft` (on-site PEM H₂) recipes. Costs are screening estimates: a bill of materials at 2024–25 commodity prices (`data/bom.js`, plus cobalt and alumina in `DEFAULTS.extraCommodities`) times explicit manufacturing factors. Every number below regenerates from the module and the company simulator (see "Reproduce").

## Why this unit

Diesel was the last H₂ consumer without an engineered design. The recipe prices the island at IEA's 890 USD per kW of liquid output and 0.22 kWh/kg of electricity. Its mass balance is pure stoichiometry (12 CO₂ + 37 H₂ → C₁₂H₂₆ + 24 H₂O): every carbon of the CO₂ lands in the product, and the island needs no heat. A real CO₂-to-liquids loop does three things the recipe leaves out:
- it loses carbon to a purge and, when its reverse water-gas shift (RWGS) furnace burns tail gas for heat, to the furnace;
- it needs 900 °C heat for the endothermic shift (+41 kJ per mol CO₂);
- it compresses its H₂ and CO₂ to loop pressure.

It also makes ~152 kJ/mol of 210 °C steam in the FT reactor, which a turbine can turn back into power.

**Short answer:**
- **Lean design:** 97.9% carbon efficiency, $100 per kg/day installed at 100 t/day (0.62× the recipe scaled there, $146 including catalyst replacements), 2.5 kWh/kg.
- **Today's design:** a fired furnace burns 15% of the carbon, for 82% carbon efficiency; $332 per kg/day, 1.8× the recipe.
- **Frontier diesel:** +3.9% on the abundance scoreboard ($0.278 → $0.288/kg). The cheaper equipment does not pay for the RWGS heat and the 2–3% more H₂ and CO₂ the recipe left out.
- **Sun-following still wins:** at the frontier $0.121/kg against $0.154 for the same loop firmed by storage. At today's PV, $1.62 against $1.68.
- Today's scoreboard does not change (designs are off there).

## Requirements

| Requirement | Target | Why |
|---|---|---|
| Carbon efficiency | ≥ 95% of CO₂ carbon to C₅+ liquids | Every lost point needs ~1% more H₂ (the dominant cost) and CO₂ |
| Heat for the shift | Electric, ≥ 95% efficient, at 900 °C | A fired furnace burns tail gas: 15% of the carbon |
| Operating profile | Follow the electrolyzer 0 → 100% → 0 daily, ≥ 30% per module, 4 modules; hot standby ~16 h at ~200 °C | No battery firming and no H₂ buffer; the simulator oversizes the loop 3.0–3.5× |
| Installed cost (lean) | ≤ $100 per kg/day at 100 t/day | The equipment share stays below the energy share at the frontier |
| Catalyst | Co LTFT ≥ 3 years at daily cycling (model: 0.75 × 4 years) | Replacements are 32% of the lean capex (capitalized) |
| Energy | ≤ 2.6 kWh/kg with an atmospheric electrolyzer; ≤ 1.8 kWh/kg with a 30 bar supply | RWGS heat is ~2 kWh/kg; H₂ compression 0.8 |

## Model

- **RWGS equilibrium.** van 't Hoff with ΔH° = +41.2 kJ/mol and ΔG°₂₉₈ = +28.6 kJ/mol: K = 2.4 at 900 °C. CO₂ conversion is solved per pass from the actual inlet (fresh feed + recycled CO₂ and CO) at H₂ : CO₂ = 3. The reaction is equimolar, so pressure does not move it.
- **FT selectivity.** Anderson–Schulz–Flory chain growth (α = 0.90 lean, 0.88 today) plus 4% methane above ASF (cobalt makes more C₁ than ASF predicts). C₅–C₂₀ is liquid; C₂₁+ wax is hydrocracked at 92% liquid yield. Lights are 14.6% of the converted carbon (lean). The product is the recipe's diesel proxy: all C₅+ liquids after hydrocracking (diesel, jet, naphtha).
- **Loop to steady state.** Tail gas (unconverted CO₂ and CO, the H₂ riding with it, and C₁–C₄ lights) returns to the RWGS. There 80% of the lights per pass (lean; 50% today) are dry-reformed (CH₄ + CO₂ → 2CO + 2H₂) and 2% of the tail gas is purged (3% today). Fixed-point iteration closes the carbon balance to 1e-12: fresh carbon leaves only as product, purge or furnace fuel.
- **Fired furnace (today).** It burns enough tail gas (at its lower heating value, 85% furnace efficiency) to cover the RWGS duty. That duty is the reaction heat, plus reforming, plus the last 120 K of sensible heat after the feed/effluent recuperator. The burned share is solved together with the loop.
- **Feeds.** Fresh CO₂ = product carbon ÷ carbon efficiency. H₂ follows the carbon at the recipe's 37 : 12, plus 1.2% of the wax mass for hydrocracking. The override's `inputFactors` (H₂ 1.033, CO₂ 1.021 lean) tell the simulator to scale each input's supply chain (below).
- **Energy.**
  - Electric RWGS heat at 95% efficiency.
  - Multistage intercooled compression (≤ 3:1 per stage, 75% efficient) of H₂ and CO₂ from their supply pressures to the 25 bar loop, and of the recycle across a 3 bar loop drop.
  - Pumps, fans and workup at 0.06 kWh/kg.
  - Overnight standby losses.
  - A condensing turbine credit (20% of the surplus steam after 0.12 kWh/kg of distillation and hydrocracker heat).
- **Hardware.**
  - RWGS: alloy 800H tubes, wall set by creep allowable at 25 bar and 900 °C, count set by a 40 kW/m² wall heat flux.
  - FT: boiling-water multi-tubular reactor at 220 °C; tube count is the larger of catalyst volume (0.2 kg C₅+ per kg catalyst per hour) and heat-removal area (U 250 W/m²K, 12 K to the coolant). The lean reactor is heat-limited.
  - Compressor packages: ~35 kg/kW at 1 MW, heavier when smaller, lighter for CO₂ and syngas. Exchangers come from duty, U and approach.
  - Separation, the hydrocracker and the product column are lumped per kg/day.
  - The rest: piping as a share of equipment steel, controls and labour per train, foundations per kg steel, an install factor.
  - Catalyst replacements are capitalized at present value over a 25-year life.

## Results (100 t/day, the scoreboard plant)

| | Today | Lean |
|---|---|---|
| Operation | baseload, fired RWGS on tail gas | sun-following, electric RWGS |
| Carbon efficiency | 82.3% (purge 3.1%, furnace 14.6%) | 97.9% (purge 2.1%) |
| CO₂ per pass in the RWGS | 79.9% | 78.0% |
| Recycle (mol C per mol fresh CO₂) | 0.87 | 1.02 |
| Feed per kg liquids | 0.536 kg H₂, 3.77 kg CO₂ | 0.452 kg H₂, 3.17 kg CO₂ |
| Installed | $332 per kg/day | $100 per kg/day |
| + catalyst replacements (PV) | $91 | $46 |
| vs recipe at this scale ($233) | ×1.82 | ×0.62 |
| Raw materials | $18.4 per kg/day | $12.5 per kg/day |
| Idiot index | 18× | 8× |
| Energy | 0.38 kWh/kg | 2.53 kWh/kg |

Lean energy, kWh/kg:

| Item | kWh/kg |
|---|---|
| RWGS heat (electric) | 1.98 |
| H₂ compression from 1.05 bar | 0.80 |
| CO₂ compression from 1.05 bar (DAC) | 0.25 |
| Recycle | 0.03 |
| Pumps, fans, workup | 0.06 |
| Standby | 0.01 |
| Steam turbine | −0.60 |
| **Net** | **2.53** (1.73 with a 30 bar H₂ supply) |

Lean bill of materials, the largest lines ($ per kg/day):

| Item | $ | Materials $ | Note |
|---|---|---|---|
| Install (×1.3) | 23.0 | | piping erection, E&I, civil works |
| FT catalyst charge (20% Co, 0.05% Pt / Al₂O₃) | 13.9 | 4.65 | 20.8 t |
| Steam turbine generator | 12.6 | | 2.5 MW on the surplus FT steam |
| H₂ feed compressor | 11.9 | 0.80 | 3.3 MW in 4 trains, 3 stages |
| Controls, analyzers, safety, engineering | 7.9 | | 4 trains |
| Heater power supply | 5.0 | | 8.3 MW at $60/kW |
| RWGS tubes, alloy 800H | 6.1 | 1.53 | 63 × 100 mm × 10 m, 12.9 mm wall |
| Loop piping, valves, structure | 3.9 | 1.30 | 0.5× equipment steel |

Knobs: hotter RWGS barely helps (800 → 950 °C: recycle 1.10 → 1.00, $100.1 → $99.7). A bigger purge costs carbon quickly (1% → 8%: carbon efficiency 98.9% → 92.0%).

## How the simulator takes the extra feed

`inputFactors: { H2, CO2 }` on the unit's override tells `engine/company.js` (`designedPathway`) to scale each input's supply chain, upstream from the unit:
- **Bought feed:** its kg per kg grows.
- **Unit that makes it** (the electrolyzer in `green-ft`): it grows by the extra it must make, along with its capex, kWh, variable O&M, its O₂ co-product and its water. The SWRO and the seawater behind it grow the same way.
- **Purge:** the extra input leaves the FT unit as a purge to flare, so every unit balances.

A captive H₂ or CO₂ supplier is sized from the scaled feed. The plant design and the drawing use the same designed flowsheet, so the purge is a stream on the P&ID and the TEA reconciles exactly.

## Build plan

0. **Bench (months 0–6).** Co catalyst cycling: 2 × 365 daily start/stops at 200 °C hot standby; measure activity loss against the 0.75 life factor. Electric RWGS tube at 900 °C, 40 kW/m², 25 bar: 2,000 h, coking and metal dusting on alloy 800H.
1. **Pilot (1 t/day).** A single module: RWGS + FT + hydrocracker, tail-gas recycle with lights reforming. Closes the carbon balance (target ≥ 95%) and the turndown (30–100% following a PV trace).
2. **Demonstration (25 t/day).** Four modules sharing a steam turbine and product workup; standby on stored heat.
3. **First commercial plant (100 t/day)**, the scoreboard plant.

## Risks

- **Catalyst life under daily cycling.** Replacements are already 32% of the lean capex; halving the life adds $52 per kg/day.
- **Metal dusting** of the RWGS tubes in CO-rich gas at 500–800 °C. The alloy share and the 12 MPa allowable may be optimistic.
- **Lights reforming** at 80% per pass needs a catalyst that reforms CH₄ with CO₂ without coking. At 30%, carbon efficiency falls from 97.9% to 97.3%: the lights build up in the loop and leave with the purge.
- **Product slate.** Naphtha (~20–30% of the liquids) is counted as product at the diesel price.

## Reproduce

```js
const D = require('./engine/designs/fischer-tropsch.js');
D.design(D.PRESETS.lean.params);                                   // tables above (today: D.PRESETS.today.params)
D.sweep(D.PRESETS.lean.params, 'purgeFraction', [0.01, 0.02, 0.04, 0.08]);
D.sweep(D.PRESETS.lean.params, 'rwgsTemperatureC', [800, 850, 900, 950]);
D.simulatorOverride(D.PRESETS.lean.params);                        // { 'ft-liquids': { …, inputFactors } }
// Scoreboard: the Abundance view's frontier puts every design at its lean preset.
// Baseload variant: simulatorOverride({ ...D.PRESETS.lean.params, operation: 'baseload' }).
```
