# Design: solar-matched alkaline electrolyzer

Status: concept design + build plan. Model: `engine/designs/electrolyzer.js` (tested in `tests/design-electrolyzer.test.js`). It replaces the flowsheet unit `electrolyzer` in every pathway that makes H₂. Costs are screening estimates: a bill of materials at 2024–25 commodity prices (`data/bom.js`) times explicit manufacturing factors. Every number below regenerates from the model and the company simulator.

## Why this unit

The electrolyzer feeds the largest material markets reachable from sunlight and water: H₂, ammonia/urea, DRI steel, FT fuels, methanol and olefins. At today's PV, green H₂ costs $5.82/kg against $2.00, and the recipe electrolyzer ($1,500/kW) is $2.46/kg of it. That price is ~31× the class's raw materials, the highest idiot index of any equipment class after desalination. The design target is a stack that is cheap and runs well for 6–8 sun-hours a day.

## Requirements

| Requirement | Target | Why |
|---|---|---|
| Operating profile | Follow PV directly, 0 → 100% → 0 every day, ~6.5–8 full-load h/day, ~2,500 h/yr | Solar-only; storage of electricity costs more than oversizing the stack |
| Installed cost | ≤ $50–100/kW (stack + BoP + install), ≤ $100–200 per kg H₂/day | Below this the stack is a small share of $/kg; PV dominates |
| Energy | ≤ 53 kWh/kg at the chosen current density | Every kWh/kg is ~2% more PV |
| Stack life | ≥ 25 yr at solar duty (≥ 65,000 operating h) | At ~2,500 h/yr an 80,000 h stack outlives the plant: no stack replacement |
| Output | Atmospheric H₂, ≥ 99.5% after drying | Compression belongs to the consumer (Haber loop, DRI, storage), sized to its own duty; the simulator prices it from the 1.05 bar outlet |

## Model results (Mejillones, Chile: 5.27 kWh/kWp·day)

| | Today (China-made pressurized alkaline) | Lean solar-matched target |
|---|---|---|
| Installed | **$453/kW** ($923 per kg/day) | **$48/kW** ($100 per kg/day) |
| Raw materials | $42/kW | $13.5/kW |
| Idiot index | 10.8× | 3.5× |
| Energy | 50.9 kWh/kg (0.3 A/cm², 1.80 V) | 52.8 kWh/kg (0.4 A/cm², 1.85 V) |
| H₂ on sunlight, PV $758/kWp (today) | $3.48/kg (stack $1.00, PV $2.45) | $2.65/kg (stack $0.12, PV $2.50) |
| H₂, PV $250/kWp (3×) | $1.81/kg | $0.97/kg |
| H₂, PV $76/kWp (10×) | $1.18/kg (stack $0.84) | **$0.39/kg** |
| Best current density at 10× PV | 0.55 A/cm² | 0.55 A/cm² |
| Best current density at today's PV | 0.30 A/cm² | 0.15 A/cm² |
| Full-load h/day, stack oversizing (PV $758 → $76) | 7.2 → 8.6 h, 3.35× → 2.79× | 6.6 → 7.2 h, 3.65× → 3.35× |
| PV per kg H₂/day (PV $758 → $76) | 9.8 → 12.5 kWp | 10.0 → 10.2 kWp |
| `simulatorOverride` capex / energy / materials factor | 0.284 / 0.980 / 0.0263 | **0.0307 / 1.016 / 0.0087** |
| `refMultiple` / `scaleExponent` | 1 / 1 (priced per kW: no plant-size term) | 1 / 1 |
| `outletP_bar` (H₂ delivery pressure) | 30 bar | 1.05 bar |

`lcoh()` sizes PV and stack together with the utilization model's sun-following block (8%, plant life). Read it as two coupled programs:

- **With a lean stack, PV is ~94% of $/kg at today's PV.** The electrolyzer program only pays off together with cheap PV (racking, DC-direct strings, land).
- **With cheap PV, today's stacks become the cost** ($0.84 of $1.18). The lean design takes $/kg from $1.18 to $0.39 at 10× cheaper PV.
- **Current density follows PV price.** Run low (0.15 A/cm²) when PV is dear, spending stack to save PV, and high (0.5+) when PV is cheap. Design the stack so the same hardware runs at either.

## Abundance scoreboard

`abundanceScoreboard` (sizeMultiple 100, best site). Today = default config. Frontier = PV capex and floor ÷10, idiot-index target 1.5 with `Bom.floors()`, every other design at its lean preset. Cell: status, cost ÷ price ($/kg).

| Scenario | Hydrogen (106 Mt, $2.00) | Ammonia (200 Mt, $0.45) | Ethylene (157 Mt, $0.80) | Diesel (1.36 Gt, $0.90) |
|---|---|---|---|---|
| Today, recipe | blocked 2.91× ($5.82: energy 3.48, electrolyzer 2.46) | blocked 3.25× ($1.46) | blocked 1.97× ($1.58) | blocked 1.63× ($1.47) |
| Today, lean electrolyzer only | blocked 1.74× ($3.48: energy 3.43, electrolyzer 0.16) | blocked 2.61× ($1.18) | blocked 1.97× | blocked 1.63× |
| Frontier, every lean design except this | abundant 0.18× ($0.361; electrolyzer 0.099) | abundant 0.14× ($0.065) | abundant 0.32× ($0.252) | abundant 0.26× ($0.233) |
| Frontier, today's electrolyzer design | abundant 0.21× ($0.417) | abundant 0.16× ($0.073) | abundant 0.35× ($0.277) | abundant 0.29× ($0.264) |
| Frontier, every lean design | abundant **0.16×** ($0.322) | abundant **0.14×** ($0.062) | abundant **0.30×** ($0.243) | abundant **0.23×** ($0.208) |

At today's PV the lean stack removes the electrolyzer as a cost item, but every H₂ product stays blocked by energy: the PV price is the remaining problem. At the frontier every H₂ product is abundant whichever electrolyzer is used, because the idiot-index squeeze already caps the recipe stack; the lean design still takes 4–11% off their cost. Today's design costs more than the recipe there: squeezed, both sit near their materials, and the recipe stack also gets the engine's 0.85 scale law at the 100× plant, while a design is priced flat per kW. The other equipment that blocked H₂ products after the electrolyzer (Haber-Bosch loop and ASU, DRI shaft, pellet plant, DAC, synthesis reactors, urea) has its own design under `docs/designs/`.

## Architecture

1. **Stack** — bipolar filter-press, ~250 cells × 2.5 m² active (~4.6 MW at 0.4 A/cm²).
   - Bipolar plates: 1.0 mm stamped carbon steel, 15 µm Ni plating both faces.
   - Electrodes: Ni expanded mesh / foam, ~0.35 kg/m² each, activated (Raney-type, or NiFe/NiMo coatings later).
   - Separator: Zirfon-type (PPS mesh + ZrO₂) at ~$60/m² baseline; plain PPS felt (~$8/m², +0.15 Ω·cm²) as the cost-down option.
   - Frames/gaskets: EPDM or PP; end plates 50 mm steel with tie rods.
2. **Lye loop** — 30 wt% KOH, ~80 °C at full load; atmospheric gas–lye separators, lye pump, simple plate cooler, demister and water wash on H₂. Atmospheric operation cuts BoP steel ~2× vs 30 bar and removes the pressure-rated vessels.
3. **Power** — PV strings wired straight to stack groups (no inverter, no rectifier). Stack voltage ≈ cells × 1.8–2.1 V ≈ 450–525 V per 250-cell stack; series pairs match ~1,000 V DC strings. Mismatch loss ~5% (modelled); a DC-DC MPPT stage ($40/kW, 2% loss) is the fallback. A grid-style rectifier costs ~$120/kW plus copper.
4. **Turndown and safety** — at low current, H₂ crosses the separator into O₂. Stacks are grouped and switched in/out with the sun so each running group stays above its minimum load (~10–20%); O₂ purity is monitored with a hard trip at 2% H₂ in O₂ (half the LEL).
5. **Daily thermal cycle** — stacks start cold each morning and heat on their own losses; the model's polarization curve is at ~80 °C, so morning efficiency is lower (to be measured in Phase 1).
6. **Shutdown** — on PV loss the stack self-discharges; a small polarization/shunt circuit protects electrodes from reverse currents (the main known degradation mechanism under daily cycling).

## Bill of materials (lean design, per kW)

| Part | Material | kg/kW | Materials $/kW | Mfg × | $/kW |
|---|---|---|---|---|---|
| Separator (purchased) | — | — | — | — | 10.95 |
| BoP vessels, piping, skid | steel | 4.0 | 2.60 | 3 | 7.80 |
| Install (×1.15) | — | — | — | — | 6.23 |
| BoP stainless (lye/gas) | stainless steel | 0.80 | 1.60 | 3 | 4.80 |
| DC bus / coupling copper | copper | 0.30 | 2.74 | 1.5 | 4.11 |
| Electrodes (Ni mesh) | nickel | 0.095 | 1.59 | 2.5 | 3.98 |
| Foundations | concrete | 15 | 1.50 | 1.5 | 2.25 |
| Bipolar plates | steel | 1.4 | 0.93 | 2 | 1.86 |
| Plate Ni plating | nickel | 0.049 | 0.82 | 2 | 1.64 |
| BoP pumps, instruments (Cu) | copper | 0.050 | 0.46 | 3 | 1.37 |
| BoP polymer | polymer | 0.30 | 0.33 | 3 | 0.99 |
| End plates + tie rods | steel | 0.66 | 0.43 | 2 | 0.86 |
| Assembly labour | — | — | — | — | 0.69 |
| Gaskets / frames | polymer | 0.073 | 0.08 | 3 | 0.24 |
| **Total installed** | | | **13.5 (materials incl. separator)** | | **47.8** |

Where today's $453/kW goes instead: rectifier ($120), pressurized BoP fabricated at 6× materials ($114), thick electrodes at 8× ($40), 2 mm plates at 5× ($13), assembly ~600 h/stack ($15), install 1.3×. The cost-down path is, in order of size: **drop the rectifier → atmospheric BoP built like water-treatment skids → thin stamped plates and mesh electrodes made in-line → cheap separator → minimal civil works.**

## Build plan

| Phase | What | Scale | Duration | Indicative budget | Exit criteria |
|---|---|---|---|---|---|
| 0. Bench cells | Single cells, 100–300 cm², Zirfon vs PPS, thin Ni-plated plates, mesh electrodes; solar-day cycling rig (programmable PSU replaying PVGIS days) | < 1 kW | 3 months | ~$50k | Polarization within ±50 mV of the model at 80 °C; degradation < 5 µV/h over 1,000 daily cycles; H₂-in-O₂ < 1% at 15% load |
| 1. Short stack on real PV | 10–20 cells at 0.25 m², direct DC to ~10 kWp of PV strings, atmospheric lye loop | 2–5 kW | 6 months | ~$150k | Daily kg/kWp within 10% of model; measured kWh/kg incl. morning warm-up; no reverse-current damage after 150 sun-days |
| 2. Full-size cell, short stack | 50 cells × 2.5 m², stamped plates from a pilot press, in-line Ni plating trial | ~400 kW | 9 months | ~$1M | Stack + BoP at ≤ $150/kW built cost; plate yield > 98% |
| 3. Pilot plant | 1 MW electrolyzer on ~3.5 MWp PV at a sunbelt site, feeding a buffer and a downstream consumer | 1 MW / ~45–50 t H₂/yr | 12 months | ~$3–5M | Installed ≤ $100/kW; 2,400+ full-load h/yr; ≥ 99.5% availability on sunny days; LCOH within 15% of the model at the site |
| 4. Product | Plate/electrode line, standard 5 MW skid, DC string kit | 100 MW/yr | — | — | Installed ≤ $50/kW |

Test instrumentation throughout: cell-voltage monitoring per cell group, H₂-in-O₂ and O₂-in-H₂ analyzers, lye temperature and concentration, string I–V curves, and a log of every start/stop for degradation fitting.

## Risks and open questions

- **Cycling degradation** under daily start/stop (reverse currents, oxidation of Ni cathodes at shutdown). Mitigation: polarization circuit, catalyst choice; measure in Phase 0–1.
- **Low-load gas purity** with thin, cheap separators. Mitigation: stack-group switching, minimum-load control; quantify crossover vs separator in Phase 0.
- **Direct-coupling mismatch** across temperature and irradiance. Measure the real loss vs a DC-DC stage in Phase 1 before committing.
- **Separator cost** is the single largest lean line item; the $60/m² Zirfon price and the PPS felt alternative both need quotes and testing.
- **Morning efficiency** below the 80 °C curve; possibly a small resistive pre-heat or insulation.
- **The model is screening-grade**: polarization fitted to typical literature points, manufacturing factors assumed, BoP masses estimated. Phase 0–2 replace these with measured values, which feed straight back into `engine/designs/electrolyzer.js`.

## Engine changes recommended (open)

None: the engine reads every key this design returns.
