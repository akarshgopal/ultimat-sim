# Electric cement kiln

`engine/designs/electric-kiln.js` replaces the `cement` unit (pathway `cement`): a preheater, a resistive electric calciner and a plasma-fired rotary kiln, run as baseload. A PV-charged brick heat store can carry the calciner through the night (53% of the lean kiln's electricity); the plasma torches, mills and fans need a battery, because no brick store returns gas hot enough for the 1,450 °C sintering zone ([heat at night](../assumptions.md#heat-at-night)). Today a battery is cheaper than the store for the calciner too.

## Requirements

- Clinker at the regional prices cement actually sells for: ~$80/t in India and most of the world, ~$40/t bulk in China (`data/markets.js` cement ladder).
- Heat from solar electricity, with no fuel. Refractory and clinker chemistry do not tolerate daily cold starts, so the kiln runs around the clock on stored heat.

## Why electric helps

A fuel-fired kiln heats and vents ~2.2 kg of combustion gas per kg of clinker. An electric kiln vents only the 0.52 kg of CO₂ that the limestone gives off, plus a little carrier gas. The exhaust loss shrinks, the CO₂ leaves nearly pure, and the coal mill and burner train go away.

## Heat balance (MJ per kg clinker)

| | Today (CemZero-style) | Lean |
|---|---|---|
| Theoretical heat of clinker formation | 1.75 | 1.75 |
| Clinker heat the cooler does not return | 0.45 (70% recovery) | 0.30 (80%) |
| Exhaust | 0.34 (1.0 kg at 350 °C) | 0.14 (0.6 kg at 250 °C) |
| Shell | 0.40 | 0.30 |
| **Heat** | **2.94** | **2.49** |
| Heater efficiency (60% resistive calciner, 40% plasma) | 91% | 94% |
| **Electricity for heat** | **3.23 GJe/t** | **2.64 GJe/t** |
| Mills, fans, drives | 0.10 kWh/kg | 0.08 kWh/kg |
| **Total** | **1.00 kWh/kg** (0.95× recipe) | **0.81 kWh/kg** (0.78× recipe) |

The today preset reproduces CemZero (Cementa/Vattenfall 2018): 3.3 GJ of electricity per t of clinker in a non-optimized electrified flowsheet, against 3.0–3.3 GJ of fuel for the best conventional kilns, with plasma torches 85–90% efficient.

## Cost

The plant is the recipe's quarry-to-pack cement plant at the same size, adjusted:

- the coal mill, fuel storage and burner train (~5% of the plant) are removed;
- gas handling (~12%: preheater ducts, fans, bag filter) scales with exhaust gas, to no less than half;
- heaters are added at 1.2× the mean duty: resistive elements $40–60/kW, plasma torches $120–150/kW.

| | Today | Lean |
|---|---|---|
| Installed, per kg clinker/day (5,000 t/day plant) | $65.0 (1.02× recipe) | $59.5 (0.93× recipe) |

CemZero found the electrified plant's equipment cost about the same as a conventional one (€144M against €145M).

## In the company model

| Clinker, best site, today's solar | Cost | vs India tier ($80/t) |
|---|---|---|
| Recipe kiln | $120/t | 1.50× (blocked) |
| Today electric kiln | $116/t | 1.46× (blocked) |
| Lean electric kiln | $99/t | 1.24× (blocked) |

At today's solar prices the lean kiln is blocked in the 1.8 Gt India-and-rest-of-world tier: energy is $66 of its $99/t, most of it the battery that carries the kiln through the night, which today undercuts a brick heat store at $150/kWh_th (the middle of its makers' 2025 range). At $85/kWh_th, the bottom of that range, it is $96/t (1.20×, blocked), and the scoreboard goes from 12% to 12% of world tonnage.

These are 5,000 t/day lines: the scoreboard prices a plant at the size its cost was published for (2 Mt/yr for cement, capped at 5,000 t/day), not at 100 t/day, which nobody builds. On the array that can be ordered in 2026 a 3,000 t/day recipe line makes clinker at $80/t at Assab, India's price ([the first cement line](../first-plant.md)).

## Calciner by day

The kiln can also be priced with the preheater and calciner running in sun hours only, filling an insulated silo of hot calcined meal that feeds the rotary kiln all night (`operation: 'day-calciner'`). The calciner's electricity, 56% of the line's, then needs no storage; the sintering zone, mills and fans stay on the battery. The cost is a preheater tower, calciner, heaters and gas handling built to the sun's hours (26% of today's kiln by cost, sized 2.8× at Assab), and 0.3 GJ/t of cooler heat the calciner is not there to take at night, an estimate.

On the 2026 array at Assab the day calciner halves the battery (1.93 → 0.94 GWh for 3,000 t/day) and makes clinker at $80.0/t against the steady kiln's $78.1. The two meet with batteries at about $142 per usable kWh; at $200 the day calciner is $87.9 against $90.2/t ([the first cement line](../first-plant.md#the-night)). At the frontier the calciner already rides brick at a third of a battery's price, and the day calciner is no cheaper ($22.4 against $21.8/t at Dakhla; $21.9 with no night loss). The scoreboard keeps the steady kiln.

## Build plan

1. Electric calciner: resistive elements in a flash or fluidized-bed calciner at ~900 °C, with CO₂ as the carrier gas (the CO₂ is the product of a DAC-free carbon source).
2. Plasma or resistive sintering zone at ~1,450 °C, verified at scale (CemZero's open question).
3. Cooler recovery to ~80% with the recirculated CO₂ carrying the heat back to the calciner.
4. Heat store sized for the night at ~60% turndown.

## Risks

- Plasma sintering at scale is unproven; resistive elements above ~1,300 °C (MoSi₂, SiC) are costly and short-lived.
- Clinker quality with a CO₂-rich kiln atmosphere.
- The plant shares are screening estimates, not a costed flowsheet.

## Sources

- [CemZero final report (Cementa/Vattenfall, 2018)](https://www.cement.heidelbergmaterials.se/sites/default/files/assets/document/65/de/final_cemzero_2018_public_version_2.0.pdf.pdf)
- [ECRA Technology Papers 2022](https://api.ecra-online.org/fileadmin/files/tp/ECRA_Technology_Papers_2022.pdf)
- [IEA Cement (archived)](https://web.archive.org/web/20230528230323/https://www.iea.org/reports/cement)
