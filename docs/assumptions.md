# Assumptions

Every number the simulator uses is one of three kinds:

- **Grounded**: a cited source gives the number for the conditions used: a licensor's energy figure, an audited plant cost, a market price on a stated date, a national standard. The source sits beside the number: `evidence` on each plant-cost pack in `data/tea-screening.js`, `sources` in `data/markets.js` and `data/bom.js`, comments in `cases/` and `engine/`.
- **Derived**: computed from grounded numbers by stated physics or arithmetic: stoichiometry, a heat balance, a currency conversion at the quote year's average rate, a location factor.
- **Estimated**: a judgment where no source gives the number. This page lists them, what was tried to ground them, and what each one moves.

Sections:

- [Engine-wide settings](#engine-wide-settings): the values every plant shares.
- [What this pass grounded](#what-this-pass-grounded): numbers that changed, and why.
- [What the estimates move](#what-the-estimates-move): two sensitivity tables. `node scripts/assumptions.cjs` regenerates them (about «RUNTIME» minutes).
- [Input data by kind](#input-data-by-kind): every plant-cost pack, and every price, cost, market and regional factor that is not grounded.
- [The estimates that matter most](#the-estimates-that-matter-most).
- [Plant size](#plant-size): which plant costs know the size of the plant they came from.
- [Open inconsistencies](#open-inconsistencies): values that disagree with their own sources, and what was fixed.

## Engine-wide settings

| Setting | Value | Basis | Kind |
|---|---|---|---|
| Solar installed cost | $758/kWp | IRENA, *Renewable Power Generation Costs in 2023*, global weighted average for utility PV | Grounded, one year old: IRENA's 2024 figure is $691/kWp (sensitivity below) |
| Solar upkeep | $20/kWp·yr (2.6% of capex) | Bottom-up in `engine/designs/solar-array.js`: cleaning $3.6, inspection and security $2.6, staff and spares $9.0, insurance $2.0, inverter replacement $2.7 | Estimated; IRENA's 2023 database mean is $10.3/kW·yr, so this errs high |
| Solar yield | PVGIS hourly data at each site, 14% system loss | PVGIS | Grounded |
| Solar land | 1.6 ha/MWp, fixed tilt | Screening figure | Estimated; the designed arrays compute their own (`docs/designs/solar-array.md`) |
| Battery | $112.5 per nameplate kWh ($125 per usable kWh), 90% round trip, 20-year life, upkeep 3.2% of capex a year | Ember, *How cheap is battery storage?* (11 Dec 2025): ~$125 per usable kWh all-in for 4-hour-plus projects outside China and the US in October 2025 ($75 equipment, $50 to install and connect); 2% a year upkeep. The extra 1.2% buys back the 2%/yr capacity fade at the $75 equipment price | Grounded; the fade buy-back is derived |
| Heat store | $150/kWh_th, 90% round trip, 30-year life | Brattle (2023), *Thermal Batteries*: $85–210/kWh_th for 2025 installations, from the makers' own projections; the middle | Grounded as a range; no installed price has been published for a store of a few GWh |
| Electrolyzer | $1,500/kW installed (3,250 $/(kg H₂/day) at 52 kWh/kg) | NREL FY24 US PEM installed cost, ~$1,300–1,700/kW | Grounded for a US PEM plant. The IEA puts 2025 installed alkaline systems at $500–1,100/kW in China and $1,900–2,500/kW elsewhere, with the stack only 15–20% of it and engineering and construction over half ([IEA commentary](https://www.iea.org/commentaries/what-explains-the-cost-advantage-of-chinese-electrolysers), reprinted [here](https://reglobal.org/chinas-cost-advantage-in-electrolysers/)). The 52 kWh/kg is estimated (sensitivity below) |
| H₂ buffer | $600 per kg stored | DOE hydrogen storage family, $500–1,000/kg | Estimated (screening) |
| Steady-unit turndown | 70% of rate | Judgment for kilns, smelters and synthesis loops | Estimated |
| Discount rate | 8% | Judgment | Estimated |
| Debt | 50% of capex at 7% over 15 years | Judgment | Estimated; company runs only |
| Plant cost vs size | capex ∝ size^0.85, never below 0.4× the reference intensity. 14 plant-cost packs carry the size of the plant their cost was quoted for, and the law starts there; the rest start at the recipe's reference size (1 t/day for most) | Exponent: judgment between modular kit (~0.9–1.0) and process plants (~0.6–0.7) | Exponent estimated; the 14 anchors grounded; the other packs have no stated plant size (see [Plant size](#plant-size)) |
| Location factors | China 0.8, India 0.75, Levant 0.85, Gulf 0.9, US Gulf 1.0, Chile 1.05, Australia 1.15, Europe 1.2 | Turner & Townsend building-cost indices and World Bank ICP construction price levels, damped because process equipment is traded | Estimated (direction grounded, size judged) |
| Crew | Operators per shift = √(6.29 + 31.7 × solids steps² + 0.23 × steps), × 4.5 operators per position, × $60,000 a year, × 2.73 for supervision, laboratory and overheads; one crew per site; never more than the recipe's own O&M allowance less the 30% of it taken as consumables | Turton et al., *Analysis, Synthesis and Design of Chemical Processes*, eq. 8.3 and the 2.73 overhead factor; staff growing with the 0.25 power of capacity (Peters & Timmerhaus) | Method grounded; the $60,000 wage and the 30% consumables share are estimated |
| Plant design | Each plant's solar, storage and process plant are sized to the lowest yearly cost per unit of output: every kind of capital at its own yearly charge (the annuity, its upkeep, and a replacement reserve for stores that wear out sooner), plus the crew, which is paid whether or not the plant runs | Modelling choice, matched to how the cost per kg is computed | Modelling choice. Against the old rule (lowest capital per unit of output) it moves no scoreboard material by more than 0.2% |
| Own-made feeds | A plant that makes its own feed (chlorine for PVC, hydrogen for ammonia) builds the supplier for what it uses over the year: the supplier's capital, energy, upkeep, inputs and co-products are scaled by the plant's yearly need over what the supplier's own design makes | Modelling choice: a designer sizes a captive unit to its consumer | Linear: the supplier's own economy of scale over that range (on the scoreboard the plant uses 86–107% of what a nameplate-sized supplier makes) is left out, under 2.5% of the supplier's capital at the 0.85 exponent |
| Process heat | Counted 1:1 as electricity where a recipe gives total energy | Resistive heating is ~100% efficient, so this is an upper bound on electricity; steam users could use heat pumps | Modelling choice (sensitivity below) |
| Inland haulage | $0.05 per t·km | World Bank (Iimi 2023): a 20 t truck over 100 km ≈ $91 | Grounded |
| Seasonal fixes, piping | Chillers $300/kW, tracing $150/m, pipe $10/kg, rack 200 kg/m | Ranges in the engine comments | Estimated; the seasonal fixes move any product's scoreboard cost by at most 0.012% |
| Learning | Process 1%/yr + 10% per doubling (floor 50%); electrolyzer 8%/yr + 18% (floor 20%); DAC 5%/yr + 15% (floor 25%); desalination 1%/yr + 5% (floor 60%); storage 6%/yr + 10% (floor 30%); solar 6%/yr to $250/kWp | Judgment | Estimated; company runs only (the scoreboard is year 0) |
| Company build | 1-year lead time, $250M/yr of construction growing 50%/yr, at most 10% of any market, at most 2% of a site's suitable land | Scenario choices | Scenario (not estimates of fact); real plants take 2–4 years to build |

## What this pass grounded

| Item | Was | Now | Source |
|---|---|---|---|
| Battery | $350/kWh ("NREL ATB order; screening"), 88%, 15 years, 2.5%/yr | $112.5/kWh nameplate ($125 usable), 90%, 20 years, 3.2%/yr | Ember 2025; BloombergNEF 2026 for the direction since |
| Plant cost vs size | Every plant cost anchored at the recipe's reference size (1 t/day for most) | 14 packs anchored at the plant their cost was quoted for, from 17.8 t/day (polysilicon) to 6,849 t/day (PTA) | Each pack's own source, in the table under [Plant-cost packs](#plant-cost-packs) |
| Own-made feeds | Supplier sized to the plant's nameplate need: a surplus paid for and not used, a shortfall used and not paid for | Supplier scaled to what the plant uses over the year | Mass balance (the supplier's yearly output against the plant's yearly need) |
| Plant design objective | Lowest capital per unit of output | Lowest yearly cost per unit of output (each kind of capital at its yearly charge, crew included) | The cost-per-kg formula itself |
| Heat store | $40/kWh_th | $150/kWh_th | Brattle 2023 |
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

### What it changed

«CHANGED»

## What the estimates move

Both tables start from the scoreboard as set: year 0, each material at its best site, 100× its recipe's reference size (100 t/day for most). *Feasible share* is the share of world tonnage whose best plant pays back at today's price.

### Engine-wide settings

«SETTINGS»

### Recipe-level estimates

Each estimate is moved on a copy of the recipes, and the material is re-costed at the same site and size. In brackets: cost ÷ price.

«ESTIMATES»

## Input data by kind

Each row of `data/tea-screening.js` and `data/markets.js` was read against its own note and evidence and classed by these rules:

- A range described as a "family", "order", "OOM" or "screening band" is not a cited figure, so a value taken as its mid is estimated.
- A value within rounding (about 5%) of a cited figure, or of the mid of a range a named document gives, is grounded.
- A pick inside a cited range away from its mid is estimated.
- Converting a market to another basis of the same substance (Li to LCE, K₂O to MOP, N to NH₃) is unit conversion, so it stays grounded. Computing one market from another product's by a process ratio is derived.

| | Grounded | Derived | Estimated | Total |
|---|---|---|---|---|
| Plant-cost packs | 14 | 3 | 32 | 49 |
| Prices | 27 | 3 | 21 | 51 |
| Costs (bought feeds, utilities) | 17 | 1 | 26 | 44 |
| Market demand | 37 | 8 | 5 | 50 |
| Market price | 26 | 3 | 21 | 50 |
| Regional factors (location, power, solar, freight) | 3 | 0 | 21 | 24 |

### Plant-cost packs

$ per kg/day of the pack's own product (per m³/day for water, per Nm³/day for air, per kWp for solar). *Plant size* is the size of the plant the number was quoted for, in t/day of the pack's product; "—" means no size is stated, so the engine anchors the number at the recipe's reference size.

| Pack | Value | Kind | Plant size | Basis |
|---|---|---|---|---|
| minerals (brine hub) | 12 per kg brine/day | Estimated | — | Peer DLE studies' central ~$10–15; Li-only lithium extraction used for a multi-product hub |
| chlor-alkali | 1,500 | Estimated | — | "World-scale order ~$1,000, conservative for small plants"; no document named |
| bromine-recovery | 800 | Estimated | — | Screening; no figure or document |
| solar-salt-ponds | 0.93 per kg seawater/day | Derived | 12,055 of salt (4.4 Mt/yr; in the note, not the field) | Mardie DFS A$779M for 4.4 Mt/yr salt and 120 kt/yr SOP, ÷ 45 kg seawater per kg salt (the 45 and the A$ rate are not stated) |
| asu-oxygen | 21.7 per kg N₂/day | Derived | — | Thunder Said Energy, $200 per t/yr of O₂, × 0.297 kg O₂ per kg N₂ |
| asu | 400 per kg N₂/day | Estimated | — | Screening, no source; 18× asu-oxygen per kg N₂ |
| ammonia | 2,000 | Estimated | — | "Screening OOM; world-scale is cheaper per kg" |
| urea | 1,200 | Estimated | — | "Small-plant urea island OOM" |
| mto | 365 | Grounded | — (Yankuang cross-check: 2,192) | IEA *Future of Petrochemicals*, MTO $1,000 per annual tonne (2016 $) |
| ft-liquids | 443 | Grounded | — | IEA G20 hydrogen report: FT $890/kW of liquid (2017 $) at 43.0 MJ/kg |
| swro | 1,500 per m³/day | Estimated | — | Called the "mid" of $1,000–2,500 (Ghaffour 2013; Voutchkov 2018); the mid is 1,750 |
| electrolyzer | 3,250 per kg H₂/day | Derived | — | $1,500/kW (NREL FY24 PEM, $1,300–1,700) × 52 kWh/kg ÷ 24 h; the 52 kWh/kg is not cited |
| dac | 800 per kg CO₂/day | Estimated | — | "Screening from ~$2,200 per t·y CO₂"; IEA and NASEM cited as the family |
| sabatier | 300 | Estimated | — | $500/kW × 13.9 kWh/kg ÷ 24 h; $500 is the top of Thema 2019's €300–500/kW, read as dollars |
| methanol | 200 | Estimated | — | IRENA "order $100–400 depending on scale" |
| mg-si | 3,000 | Estimated | — | "~$8/kg·yr world-scale order"; not from the cited TEA's tables |
| aluminium-smelter | 1,800 | Estimated | — | "~$5,000 per annual tonne greenfield order" |
| bayer-alumina | 500 | Estimated | — | "~$1,370 per annual tonne" order of magnitude |
| polysilicon | 31,755 | Grounded | 17.8 (6,500 t/yr) | $565M for a 6,500 t/yr Siemens plant (Renewable Energy World; Ceccaroli and Lohne). A Western plant: Chinese plants cost several times less |
| pv-module | 700 | Estimated | — | ~$0.10/W module line ÷ 52.7 kg/kWp |
| hydrogen-dri | 800 | Estimated | — | "Small shaft/DRI island OOM" |
| pellet-plant | 43 | Grounded | 10,959 (4 Mt/yr; in the note, not the field) | Port Saguenay PFS: US$470M for 4 Mdmt/yr |
| titanium-kroll | 8,000 | Estimated | — | "Small Kroll island OOM" |
| float-glass | 300 | Grounded | 600 (the middle of the 500–700 t/day lines) | Burrows and Fthenakis 2015: $150–200M for a 500–700 t/day line |
| cement | 60 | Grounded | 4,110–8,219 (1.5–3 Mt/yr peers; in the note, not the field) | Seven plant costs at $32–79 and an industry $120–250 per t·yr of clinker |
| copper-ew | 750 | Grounded | 208 (76 kt/yr) | SX-EW line items $630–880: Santa Cruz $132M for 76 kt/yr up to Marimaca |
| iac-leach | 18,250 per kg REO/day | Estimated | — | "~$50,000 per annual tonne"; not bankable |
| ree-chromatography | 27,375 | Estimated | — | Set between iac-leach and NETL 2020's $153,000 per t·yr (825 t/yr) |
| ree-sx | 43,800 | Estimated | — | $120,000 per t·yr, set below NETL's $153,000 |
| bioforge | 438 | Grounded | 205 (75 kt/yr) | C&EN 2023: "at least $90 million" for 75,000 t/yr (a floor) |
| pe-polymerization | 330 | Estimated | 712 (260 kt/yr) | BREF $440 per t·yr (1996–2000 $) "roughly doubled", and Unipetrol €790; no index or exchange rate |
| mtp | 365 | Estimated | — | The MTO figure applied to MTP; no MTP plant cost found |
| pp-polymerization | 450 | Estimated | 959 (350 kt/yr) | A pick between escalated BREF ~$900 and La Porte $1,500 per t·yr |
| vcm-pvc | 650 | Estimated | 2,329 (850 kt/yr) | A pick between Ta'ziz ~$1,050 and Shintech ~$3,400 per t·yr; assumes an electric EDC cracker, which nobody runs |
| ethylene-hydration | 365 | Estimated | — | No plant cost found |
| meg-plant | 550 | Estimated | 2,055 (750 kt/yr) | A pick near MEGlobal's "over $1 billion" for 750 kt/yr ($1,330 per t·yr) |
| mta-px | 500 | Grounded | — | IEA MTA $1,000 per t·yr plus an estimated xylene loop (27% of it) |
| pta-oxidation | 150 | Grounded | 6,849 (one 2.5 Mt/yr line) | Hengli Huizhou filing, CNY 11.5bn for 2 × 2.5 Mt/yr, ÷ 0.8 for China |
| pet-polycondensation | 180 | Grounded | 411 (150 kt/yr) | IFC: Engee 150 kt/yr for about $74M |
| acetic-acid | 260 | Grounded | 2,192 (800 kt/yr) | Celanese 800 kt/yr for about $425M, plus an estimated third for reverse water-gas shift |
| vam | 250 | Grounded | 753 (275 kt/yr) | Lotte INEOS $171.8M for 250 kt/yr; INEOS Hull £150M for 300 kt/yr |
| eva-film | 970 | Grounded | 767 (280 kt/yr) | Hanwha and Sopo resin plants plus First Applied film lines |
| soda-ash-carbonation | 250 | Estimated | — | Placed between this file's methanol and float-glass packs; no plant or study found |
| co2-carbon | 2,540 per kg C/day | Estimated | — | Bill of materials of `engine/designs/carbon.js` × 5 for raw materials × 1.5 to install; no plant exists |
| magnesium-smelter | 4,000 | Estimated | 55 (20 kt/yr) | Rutherford 2021's MgO fluoride-melt cell, $11,000 per t·yr, used for a chloride potline |
| ticl4-chlorination | 400 | Estimated | — | "~$1,100 per annual tonne"; no published cost for the chlorination section alone |
| intake-pump | 350 per m³/day | Estimated | — | Called the "mid" of an unsourced $150–800 |
| gas-blower | 1.5 per Nm³/day | Estimated | — | "Screening fan, duct and filter band ~$0.5–5" |
| solar-pv | 1,000 per kWp | Estimated | — | "Round $1,000/kWp, NREL ATB order"; the company and scoreboard use IRENA's $758 instead (see [Open inconsistencies](#open-inconsistencies)) |

### Prices, costs and markets that are not grounded

The grounded rows cite a dated figure from a named source beside the value. The rest:

**Prices, estimated** (screening band mids unless stated): hydrogen $2.00/kg (a "grey–blue blend", IEA cited as family); lithium $14/kg (USGS Li₂CO₃ used for a LiCl-like product); potash $0.35; salt $0.06; gypsum $0.02; magnesium compounds $0.08; chlorine $0.30 (a judgment between China "near zero" and Intratec Europe $503/t and US $723/t); caustic $0.45; ammonia $0.45; oxygen $0.05 (no source); CO₂ $0.05 (set equal to the purchase row); methanol $0.40; ethylene $0.80; diesel $0.90; naphtha $0.65; urea $0.40; process water $0.001; PV module $2.85 ($0.15/W); DRI/HBI (steel) $0.40; float glass $0.42 (solar glass at $2.50–4.00/m², the mid, at 7.8 kg/m²); TiCl₄ $1.50 (no price series found).

**Prices, derived**: the rare-earth baskets (other-reo $33.61, Dy/Tb oxide $340.19, light REO $17.50), from the Longnan clay assay (Deng and Kendall 2019) at USGS 2026 separated-oxide prices.

**Costs, estimated**: grid power $0.04/kWh; brine $0.0005/kg; process water and seawater $0.001/kg; quartz $0.08; limestone and kiln clay $0.02; quarried clay $0.003; leach solution (pls-copper) $9.36/kg (a 96.5% concentrate payable applied to leach solution); carbon reductant $0.25; anode carbon $0.50 (prebaked anodes are calcined coke plus pitch, baked: dearer than the $0.47 coke, by an amount no source here gives); ionic clay $0.005; ammonium sulfate $0.30; float glass $0.42; hydrogen $2.00; TiCl₄ $1.50; and the bought feeds that mirror an estimated price (salt, ammonia, methanol, CO₂, caustic, chlorine, ethylene, oxygen, magnesium chloride). The mixed rare-earth concentrate ($34.54/kg) is derived from the separated basket at 70% payability.

**Market demand, estimated**: magnesium compounds (USGS magnesite used as a proxy), chlorine (~75–80 Mt, a market-research figure), oxygen (300 Mt, between an RSC 240 Mt and a TSE ~400 Mt), polysilicon (728 GW × ~2 g/W plus inventory) and Dy/Tb oxides (Chinese supply used for the world). **Derived**: the rare-earth splits, PV modules (728 GW × 52.7 kg/kWp), MEG and PTA (from the PET market by process ratios), acetic acid (from methanol's use), TiCl₄ (from titanium sponge) and float glass (a 2030 area forecast back-cast at 10 kg/m²). Market prices copy the price rows above, except the methane and cement ladders.

**Methane price ladder**: the premium tiers ($0.84–26/kg, about 8% of the 3.1 Gt) are Terraform Industries' company estimates. Bulk gas is Henry Hub (grounded).

**Regional factors**: all nine location factors (above) and every regional power price except Texas (EIA, 6.12 ¢/kWh) are estimated; the India solar overlay ($525/kWp, IRENA 2024) and the cryogenic-tanker freight band (Linde Sweden 2024) are grounded; the container, bulk and truck freight bands are orders of magnitude.

## The estimates that matter most

Ranked by how much of a large market's cost they carry. Figures are from `data/pathways.js` and `data/tea-screening.js`.

1. **The air blower of direct air capture, 1.5 $/(Nm³/day)**, from a band of $0.5–5. It is the largest piece of plant in every chain that captures CO₂ from air: 2,010 of the 2,809 $/(kg/day) of the CO₂ recipe, and 5,440 of 9,579 in the e-methane recipe. Methane is the largest market by tonnage.
2. **The methane price ladder's premium tiers**: Terraform's estimates. They are sold first, so they, not Henry Hub, decide whether e-methane earns anything.
3. **Diesel at $0.90/kg**, the mid of a $0.70–1.10 band, on the largest market by value (≈$1.2 trillion a year).
4. **Bought CO₂ at $0.05/kg.** No plant stands behind it, and the file's own capture recipe carries 2,809 $/(kg/day) of plant. Recipes that buy CO₂ (Fischer–Tropsch diesel, 3.1 kg/kg; e-MTO, 4.1 kg/kg; carbon, 3.7 kg/kg) look far cheaper than recipes that capture it.
5. **Hydrogen at $2.00/kg**, bought and sold. The recipe that buys hydrogen for diesel pays $0.88 of it per kg against a $0.90 diesel price.
6. **Leach solution at $9.36/kg of copper**, which leaves $0.34/kg of the $9.70 cathode price for the whole electrowinning plant; each point of payable is $0.10/kg.
7. **The location factors, 0.75–1.2**, which multiply every plant cost and rank the sites.
8. **The ammonia pack, 2,000 $/(kg/day)**: 1,900 of the 2,763 in green ammonia, 1,080 of the 2,707 in green urea (where the urea pack, also an order of magnitude, adds 1,140). At full output its capital charge alone is ≈$0.56/kg, more than the $0.45 ammonia price.
9. **Ethylene at $0.80/kg**, a $0.50–1.10 band: the ethylene market and the bought feed of polyethylene, PVC, MEG, ethanol and vinyl acetate.
10. **Oxygen at $0.05/kg**, with no source: a co-product credit worth 20% of the hydrogen price, 28% of ethylene's from e-MTO and 19% of diesel's from e-FT. Shipping it as liquid ($0.08/kg) already costs more than this.

Close behind: the aluminium smelter (1,890 of 2,882 in aluminium), the PV-module price and plant, the DRI shaft (840 of 907 in both DRI recipes), chlor-alkali (no document named), the brine-hub pack (150,000 of 235,216 in the lithium hub) and methanol at $0.40/kg (the feed of MTO, MTP and paraxylene).

## Plant size

Each recipe is solved at a reference size, 1 t/day for most, and the scoreboard prices every material at 100× that: 100 t/day (36,500 t/yr). The engine carries plant cost between sizes with capex ∝ size^0.85.

The plant costs, though, are mostly quoted for real plants of 150 kt to 3 Mt a year. Anchored at 1 t/day, such a cost makes a 100 t/day plant cost half the quoted intensity; anchored at the quoted plant, the same law makes it cost 1.2–1.9× the quoted intensity. So, before this pass, process plant at the scoreboard size was understated 2.5–3.9× wherever the cost came from a large plant.

**Done:** the 14 packs whose source names its plant now carry that size (`sourcePlantKgPerDay` in `data/tea-screening.js`; the recipe build turns it into `capexRefKgPerDay` on each flowsheet unit, in kg/day of the recipe's product), and the scale law starts there.

«ANCHORS»

**Open:** 35 packs still have no stated plant size, and the law starts at the recipe's reference size. Four state a size in the note only: solar-salt-ponds (4.4 Mt/yr of salt), pellet-plant (4 Mt/yr), cement (1.5–3 Mt/yr peers) and mto (Yankuang's 800 kt/yr cross-check). Sixteen are units with an engineering design in `engine/designs/` (aluminium-smelter, ammonia, asu, cement, co2-carbon, dac, electrolyzer, ft-liquids, gas-blower, hydrogen-dri, methanol, mto, mtp, pellet-plant, sabatier, urea). Each design states its cost against the recipe's at the same size (`vsRecipe`), and the engine leaves designed units unanchored, so moving their anchor means recalibrating each design and its doc; the designs price themselves at the frontier. Of the sixteen, only cement (1.5–3 Mt/yr peers), pellet-plant (4 Mt/yr) and mto (800 kt/yr, a cross-check) name a plant: anchored there, today's 100 t/day recipe plant would cost ~3.7× (cement) and ~4× (pellets) what it does now. The rest are orders of magnitude with no plant behind them. The sensitivity rows above bound what anchoring them would do: if each were the cost of a plant at the scoreboard size, every one of them would cost 2× at the scoreboard size.

## Open inconsistencies

**Fixed in this pass:**

- Three pack notes were 100× off in their per-annual-tonne restatement (urea "$330k" for $3.3k, hydrogen-dri "$220k" for $2.2k, titanium-kroll "$2.2M" for $21.9k). The intensities themselves were right.
- The cement price row cited USGS's $160/t mill value while using NBS China's ~281 yuan/t; it now cites the figure it uses.
- Own-made feeds: a captive supplier sized to the plant's nameplate need made 94–116% of what the plant used over the year, and the difference was paid for and wasted, or used for free. The supplier is now scaled to the plant's use. Settling the difference at market instead was tried first and rejected: a firmed urea plant then earned $0.05/kg selling ammonia it did not use, and firmed Fischer–Tropsch diesel looked 13% cheaper than sun-following through hydrogen sales. Those are profits of a side business, not the cost of the product.
- The plant design minimised capital per unit of output while the scoreboard ranks cost per kg; it now minimises the yearly cost the cost per kg is made of. No scoreboard material moves by more than 0.2% against the capital objective.
- Values off their own cited figures now use them. Titanium sponge was a screening $8.00/kg; it now sells at two prices, Chinese Grade 0 sponge at $6.65/kg FOB (SMM, 28 Nov 2025) for the 70% of world sponge China makes and $12/kg (USGS's 2025e US landed import value) for the rest, a ladder that treats where sponge is made as where it is bought. Bauxite $0.04 → $0.0315/kg (USGS's ~$31–32/t); carbon sold and coke bought $0.50 → $0.47/kg (calcined petroleum coke, 2025 trade-weighted FOB); propylene $0.78 → $0.755/kg (its own arithmetic); float glass $0.45 → $0.42/kg (its own arithmetic, no longer rounded up). The float line's plant size is the middle of the 500–700 t/day range its cost spans (600, was 700).

**Still open:**

- **Solar in two places.** The company and the scoreboard price solar at IRENA's $758/kWp; the recipe cases (the Cases view and the case-level cash figures) bind the solar-pv pack at $1,000/kWp. India uses IRENA's $525.
- **asu against asu-oxygen.** The asu pack is 18× asu-oxygen per kg of N₂ handled and has no source.
- **"Mids" that are not the mid**: swro 1,500 (mid 1,750), intake-pump 350 (475), naphtha $0.65 (0.61), methanol $0.40 (0.375), oxygen demand 300 Mt (320).
- **Evidence without a document**: the chlor-alkali, bromine-recovery, asu, soda-ash-carbonation and ticl4-chlorination packs; the oxygen and water prices; the power, brine, water, seawater, caustic and ammonium-sulfate costs and the mirrored caustic, ethylene and oxygen feeds. `NREL_SOLAR_2025` points at a bare directory.
- **Cost basis inside packs**: mto is in 2016 dollars; pe-polymerization is "roughly doubled" with no index; pta-oxidation and eva-film divide Chinese costs by the file's own estimated 0.8 China factor; bioforge is a floor ("at least $90 million"); magnesium-smelter uses an oxide-fluoride cell's cost for a chloride potline; the brine hub uses a lithium-only plant for a multi-product one.
- **Market scope**: float-glass demand is all flat glass (135 Mt) but the price is solar glass (~26 Mt); carbon demand includes ~14 Mt of carbon black the recipe does not make; steel is DRI/HBI only.
