# Assumptions

Every number the simulator uses is one of three kinds:

- **Grounded**: a cited source gives the number for the conditions used: a licensor's energy figure, an audited plant cost, a market price on a stated date, a national standard. The source sits beside the number: `evidence` on each plant-cost pack in `data/tea-screening.js`, `sources` in `data/markets.js` and `data/bom.js`, comments in `cases/` and `engine/`.
- **Derived**: computed from grounded numbers by stated physics or arithmetic: stoichiometry, a heat balance, a currency conversion at the quote year's average rate, a location factor.
- **Estimated**: a judgment where no source gives the number. This page lists them, what was tried to ground them, and what each one moves.

`node scripts/assumptions.cjs` regenerates the two sensitivity tables below (about «RUNTIME» minutes).

## Engine-wide settings

| Setting | Value | Basis | Kind |
|---|---|---|---|
| Solar installed cost | $758/kWp | IRENA, *Renewable Power Generation Costs in 2023*, global weighted average for utility PV | Grounded, one year old: IRENA's 2024 figure is $691/kWp (sensitivity below) |
| Solar upkeep | $20/kWp·yr (2.6% of capex) | Bottom-up in `engine/designs/solar-array.js`: cleaning $3.6, inspection and security $2.6, staff and spares $9.0, insurance $2.0, inverter replacement $2.7 | Estimated; IRENA's 2023 database mean is $10.3/kW·yr, so this errs high |
| Solar yield | PVGIS hourly data at each site, 14% system loss | PVGIS | Grounded |
| Solar land | 1.6 ha/MWp, fixed tilt | Screening figure | Estimated; the designed arrays compute their own (`docs/designs/solar-array.md`) |
| Battery | $112.5 per nameplate kWh ($125 per usable kWh), 90% round trip, 20-year life, upkeep 3.2% of capex a year | Ember, *How cheap is battery storage?* (11 Dec 2025): ~$125 per usable kWh all-in for 4-hour-plus projects outside China and the US in October 2025 ($75 equipment, $50 to install and connect); 2% a year upkeep. The extra 1.2% buys back the 2%/yr capacity fade at the $75 equipment price | Grounded (this pass); the fade buy-back is derived |
| Heat store | $150/kWh_th, 90% round trip, 30-year life | Brattle (2023), *Thermal Batteries*: $85–210/kWh_th for 2025 installations, from the makers' own projections; the middle | Grounded as a range; no installed price has been published for a store of a few GWh |
| H₂ buffer | $600 per kg stored | DOE hydrogen storage family, $500–1,000/kg | Estimated (screening) |
| Steady-unit turndown | 70% of rate | Judgment for kilns, smelters and synthesis loops | Estimated |
| Discount rate | 8% | Judgment | Estimated |
| Debt | 50% of capex at 7% over 15 years | Judgment | Estimated; company runs only |
| Plant cost vs size | capex ∝ size^0.85, never below 0.4× the reference intensity, anchored at each recipe's reference size (1 t/day for most) | Judgment between modular kit (~0.9–1.0) and process plants (~0.6–0.7) | Estimated, and the anchor is wrong where a cost was quoted for a large plant: see [Plant size](#plant-size) |
| Location factors | China 0.8, India 0.75, Levant 0.85, Gulf 0.9, US Gulf 1.0, Chile 1.05, Australia 1.15, Europe 1.2 | Turner & Townsend building-cost indices and World Bank ICP construction price levels, damped because process equipment is traded | Estimated (direction grounded, size judged) |
| Process heat | Counted 1:1 as electricity where a recipe gives total energy | Resistive heating is ~100% efficient, so this is an upper bound on electricity; steam users could use heat pumps | Modelling choice (sensitivity below) |
| Inland haulage | $0.05 per t·km | World Bank (Iimi 2023): a 20 t truck over 100 km ≈ $91 | Grounded |
| Seasonal fixes, piping | Chillers $300/kW, tracing $150/m, pipe $10/kg, rack 200 kg/m | Ranges in the engine comments | Estimated; the seasonal fixes move any product's scoreboard cost by at most 0.012% |
| Learning | Process 1%/yr + 10% per doubling (floor 50%); electrolyzer 8%/yr + 18% (floor 20%); DAC 5%/yr + 15% (floor 25%); desalination 1%/yr + 5% (floor 60%); storage 6%/yr + 10% (floor 30%); solar 6%/yr to $250/kWp | Judgment | Estimated; company runs only (the scoreboard is year 0) |
| Company build | 1-year lead time, $250M/yr of construction growing 50%/yr, at most 10% of any market, at most 2% of a site's suitable land | Scenario choices | Scenario (not estimates of fact); real plants take 2–4 years to build |

## What this pass grounded

| Item | Was | Now | Source |
|---|---|---|---|
| Heat store | $40/kWh_th | $150/kWh_th | Brattle 2023 |
| Battery | $350/kWh ("NREL ATB order; screening"), 88%, 15 years, 2.5%/yr | $112.5/kWh nameplate ($125 usable), 90%, 20 years, 3.2%/yr | Ember 2025; BloombergNEF 2026 for the direction since |
| MTO methanol per kg ethylene | 2.28 kg | 2.96 kg, with butenes as a by-product | DMTO plant data (Tian et al. 2015; Chen et al. 2022) |
| MTO energy | 4.0 kWh/kg | 2.64 kWh/kg | IEA average MTO energy: fuel 11.4, steam −2.1, power 0.2 GJ/t |
| MTO plant | $183 per kg/day | $365 | IEA, $1,000 per annual tonne; Yankuang filing 临2024-077 |
| Ethanol energy | 2.0 kWh/kg | 0.83 kWh/kg | ecoinvent report 22 |
| Glycol (MEG) feed and energy | 0.53 kg ethylene, 1.0 kWh/kg | 0.60 kg, 2.48 kWh/kg | HJ/T 190-2006; NDRC 2023 energy benchmarks |
| PTA energy and plant | 0.45 kWh/kg, $180 | 0.65 kWh/kg, $150 | NDRC 2023; Hengli Huizhou filing; IEA 2009 |
| PET plant | $220 | $180 | IFC (Engee), Indorama Decatur, Wankai prospectus |
| Acetic acid energy | 1.0 kWh/kg | 1.4 kWh/kg | IEA 2009 (carbonylation) |
| Vinyl acetate energy, plant, price | 1.5 kWh/kg, $365, $0.80/kg | 1.6 kWh/kg, $250, $0.84/kg | IEA 2009; INEOS Hull and Lotte INEOS plant costs; Mysteel and ChemAnalyst prices |
| EVA film energy, upkeep, plant, price | 3.15 kWh/kg, $0.45/kg, $1,000, $2.00/kg | 1.6 kWh/kg, $0.07/kg, $970, $1.50/kg | Versalis and EU BREF; First Applied annual report; Hanwha Korea plant; SMM prices |
| Polymer demand (PE, PP, PVC) | 126, 88, 50 Mt | 117, 85, 46 Mt (2023) | CMA via Opportimes |
| Acetic acid demand | 18.5 Mt | 16 Mt (2024) | Energy Aspects |
| EVA demand | 1.6 Mt | 1.75 Mt | First Applied; trade report |
| Yuan per dollar | 7.2 | The quote year's average (7.1957 for 2024) | US Federal Reserve G.5A |

Plant costs are $ per kg/day of output, before the 1.05 site factor.

«SETTINGS»

«ESTIMATES»

«PACKS»

## Plant size

Each recipe is solved at a reference size, 1 t/day for most, and the engine carries its plant cost to other sizes with capex ∝ size^0.85. The scoreboard prices every product at 100× the reference: 100 t/day (36,500 t/yr). The plant costs in the packs, though, are mostly quoted for real plants of 150 kt to 3 Mt a year (400 to 8,200 t/day). Anchoring those at 1 t/day makes a 100 t/day plant cost half the quoted intensity, when the same law anchored at the quoted plant makes it cost 1.2–1.9× the quoted intensity: process capex at the scoreboard size is understated 2.5–3.9×. The sensitivity row above moves it by 2.8× for the large-plant recipes.

The fix is to give every plant-cost pack the size of the plant it was quoted for (`refCapacity` in `data/tea-screening.js`, already read by the binder but unused) so the law starts there. That is the next change.
