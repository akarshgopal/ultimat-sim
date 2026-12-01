# Design: solid-oxide electrolyzer on methanator steam

Status: concept design + build plan. Model: `engine/designs/soec.js` (tested in `tests/design-soec.test.js`). It covers one flowsheet unit, `soec`, in the `soec-sabatier` recipe (`cases/soec-sabatier.js`): DAC CO₂, SWRO water, a solid-oxide stack and a Sabatier reactor whose reaction heat raises the stack's steam. Costs are screening estimates: a bill of materials at 2024–25 commodity prices (`data/bom.js`, plus the cell ceramics and alloys in `DEFAULTS.extraCommodities`) times explicit manufacturing factors. Every model number below is a checked fact: `soec.facts.js` computes it from the module and the company simulator, and `npm run docs:facts` rewrites it when the code changes.

## Why this unit

Bulk pipeline gas is the largest market the scoreboard cannot reach: 2,976 Mt a year at $0.158/kg, 30% of world material demand. At the frontier (10× cheaper PV, every design lean) e-methane cost $0.290/kg on the PEM route, energy $0.171 of it: 30.0 kWh per kg at $0.0057/kWh. More than half of that electricity splits water. A low-temperature electrolyzer needs ~50 kWh per kg H₂ and the Sabatier reactor throws away 2.86 kWh of 250 °C heat per kg of methane. A solid-oxide stack at ~800 °C can use that heat: near its thermoneutral voltage (1.285 V for steam) part of the splitting energy comes in as steam, so the stack needs ~35 kWh of electricity per kg H₂, and the methanator's heat is about what it takes to raise that steam.

**Short answer:**
- **The recipe already wins today.** The heat-integrated recipe needs 25.6 kWh/kg of methane against the PEM route's 32.2, and at today's PV it makes methane at $6.97/kg against $7.82. Bulk gas sells at $0.16, so neither is near it.
- **Lean design:** $230 per kW installed (the recipe pack is $2,500), 38.6 kWh per kg H₂, following the sun on hot standby. Per kg/day of H₂ that is ×0.08 the recipe's capex.
- **At the frontier it is the cheapest e-methane:** $0.252/kg against $0.290 on the PEM route (−13.1%). Without the design the solid-oxide recipe is $0.477: its stacks run baseload and the simulator firms them with batteries.
- **Bulk gas stays blocked** at 1.60× its price, and what keeps it out is electricity alone: the frontier plant's costs other than energy are $0.119/kg, under the $0.158 price, so its 22.8 kWh/kg would have to cost at most $0.038/kg, power at 0.17¢/kWh against the frontier's 0.58¢ (3.4× cheaper).
- **Liquefied-gas markets stay abundant**, slightly cheaper.

## Requirements

| Requirement | Target | Why |
|---|---|---|
| Electricity | ≤ 38.6 kWh per kg H₂ including rectification, blowers, steam top-up and standby | The stack's electricity is most of the plant's energy; the recipe assumes 39 |
| Steam | Raised by the methanator's heat (5.69 kWh per kg H₂), ≥ 90% steam utilization with hot cathode recycle | Unreacted steam is reboiled electrically: 2.82 kWh/kg H₂ at 75% utilization |
| Operating profile | Follow the sun with the Sabatier reactor, ≥ 30% per module, 4 modules; stacks held at ~700 °C overnight on 15 W/kW | Thermal cycling cracks cells; batteries to run them baseload cost more than the standby heat |
| Installed cost (lean) | ≤ $230 per kW of stack | Bloom quotes ~1,000–1,200 €/kW (2023); at the frontier the squeeze leaves only materials and kWh |
| Stack life | ≥ 33,333 h (0.3% per 1,000 h to a 10% voltage rise) | Replacements are capitalized into the override |

## Model

- **Cell.** V = OCV + ASR·j with OCV 0.95 V (Nernst at ~800 °C, half steam). The current density is the thermoneutral one, (1.285 − OCV)/ASR, capped by the delamination limit. Lean: ASR 0.15 Ω·cm² would allow 2.23 A/cm² at thermoneutral; the 1.5 A/cm² cap holds it at 1.175 V. Today: ASR 0.30, 0.8 A/cm², 1.190 V.
- **Electricity per kg H₂.** 26.59 kWh per volt per kg, over a 99% faradaic efficiency. Below thermoneutral the reaction draws heat at stack temperature, made up electrically, so the stack's total is the thermoneutral 34.5 kWh/kg. Then rectification (DC-DC from PV 2%, a grid rectifier 4%), blowers and controls, the steam the methanator cannot raise, and hot standby.
- **Steam.** Evaporating 8.94 kg of water per kg H₂ from 25 °C takes 6.38 kWh; the methanator gives 5.69 (165 kJ per mol CH₄ over 4 mol H₂). What passes the stack unreacted is condensed and reboiled electrically.
- **Hot standby.** 15 W per kW of stack for 16 h a night, on the simulator's ~3.4× sun-following oversizing.
- **Hardware per kW of stack.** Cell area from V·j. Ni–YSZ support (300 µm, 35% porous), YSZ electrolyte, LSC/LSCF air electrode, coated ferritic interconnects, glass-ceramic seals; hot-box manifolds in high-temperature alloy, insulation and frame; recuperators; heaters, a steam generator on the methanator coolant, power electronics; labour and an install factor.
- **Stack life.** The voltage rises at the degradation rate until it is 10% higher; the cells, interconnects and seals are then replaced, at present value over a 25-year plant.

## Results (lean, per kg H₂)

| | Today | Lean |
|---|---|---|
| Operation | baseload, rectifier | sun-following, hot standby, DC-DC |
| Cell | 1.190 V at 0.80 A/cm² | 1.175 V at 1.50 A/cm² |
| Electricity | 40.3 kWh | 38.6 kWh |
| Installed | $1,623/kW | $230/kW |
| + stack replacements (PV) | $886/kW | $4/kW |
| vs recipe ($2,500/kW, 39 kWh/kg) | capex ×0.93, energy ×1.03 | capex ×0.08, energy ×0.99 |
| Raw materials | $76.7/kW | $30.5/kW |
| Idiot index | 21× | 7.5× |
| Stack life | 20,000 h | 33,333 h |

Lean electricity, kWh per kg H₂:

| Item | kWh/kg |
|---|---|
| Cell | 31.56 |
| Stack heat below thermoneutral | 2.95 |
| Rectification | 0.70 |
| Steam the methanator does not raise | 1.40 |
| Blowers, controls | 0.80 |
| Hot standby | 1.20 |
| **Total** | **38.62** |

Lean bill of materials, the largest lines ($ per kW):

| Item | $ | Materials $ |
|---|---|---|
| Recuperators, high-temperature alloy | 43.2 | 14.40 |
| Power electronics | 40.0 | |
| Hot-box manifolds (high-temperature alloy) | 32.4 | 10.80 |
| Electric heaters (trim, start-up, standby) | 30.0 | |
| Steam generator on the methanator coolant | 15.0 | |
| Assembly and conditioning labour | 12.0 | |
| Cell support, nickel (Ni–YSZ) | 4.6 | 0.58 |

The cells themselves are a few dollars per kW; the hot box and the high-temperature exchangers around them are the cost.

## Scoreboard (methane, bulk gas tier)

| Frontier | $/kg | × bulk gas price |
|---|---|---|
| PEM route (designs, no solid-oxide recipe) | 0.290 | 1.84 |
| Solid-oxide recipe, baseload | 0.477 | 3.02 |
| Lean solid-oxide, baseload | 0.432 | 2.74 |
| **Lean solid-oxide, sun-following** | **0.252** | **1.60** |

The frontier plant's cost items ($/kg): energy 0.132, Sabatier 0.041, solid-oxide stack 0.039, DAC sorbent 0.021, DAC 0.018. The recipe's flat variable O&M is gone: the designs price what it stood for (catalyst and stack replacements, sorbent makeup).

## Build plan

0. **Bench (months 0–6).** Stack cycling on hot standby: 365 daily ramps 30 → 100 → 30% with 16 h at ~700 °C and protective gas; measure degradation against the 0.3%/1,000 h target. Steam raising on a methanator coolant loop at 250 °C; steam utilization with hot cathode recycle.
1. **Pilot (100 kg CH₄/day).** One stack module beside a Sabatier module on a PV trace, heat-coupled. It closes the electricity per kg H₂, the standby heat and the steam balance.
2. **Demonstration (1 t/day).** Four modules sharing a methanator and steam system.
3. **First commercial plant (100 t/day of methane)**, the scoreboard plant.

## Risks

- **Degradation under daily ramps.** Today's stacks are rated baseload. At 1% per 1,000 h the lean stacks last 10,000 h and replacements add $21 per kW.
- **Hot standby heat.** At 30 W/kW the lean electricity rises to 39.8 kWh per kg H₂.
- **Steam utilization.** At 75% the stack reboils 2.82 kWh/kg H₂ of steam electrically.
- **Bulk gas needs cheaper power than the frontier's.** See the short answer for the price.

## Reproduce

```js
const D = require('./engine/designs/soec.js');
D.design(D.PRESETS.lean.params);            // tables above (today: D.PRESETS.today.params)
D.simulatorOverride(D.PRESETS.lean.params); // { soec: { capexFactor, energyFactor, materialsFactor, flexible, … } }
// Scoreboard numbers: the scenarios in docs/designs/soec.facts.js.
```
