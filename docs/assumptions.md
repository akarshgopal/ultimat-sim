# Assumptions

Every number the simulator uses is one of three kinds:

- **Grounded**: a cited source gives the number for the conditions used: a licensor's energy figure, an audited plant cost, a market price on a stated date, a national standard. The source sits beside the number: `evidence` on each plant-cost pack in `data/tea-screening.js`, `sources` in `data/markets.js` and `data/bom.js`, comments in `cases/` and `engine/`.
- **Derived**: computed from grounded numbers by stated physics or arithmetic: stoichiometry, a heat balance, a currency conversion at the quote year's average rate, a location factor.
- **Estimated**: a judgment where no source gives the number. This page lists them, what was tried to ground them, and what each one moves.

Sections:

- [Engine-wide settings](#engine-wide-settings): the values every plant shares.
- [What this pass grounded](#what-this-pass-grounded): numbers that changed, and why.
- [What the estimates move](#what-the-estimates-move): two sensitivity tables. `node scripts/assumptions.cjs` regenerates them (about 3 minutes).
- [Input data by kind](#input-data-by-kind): every plant-cost pack, and every price, cost, market and regional factor that is not grounded.
- [The estimates that matter most](#the-estimates-that-matter-most).
- [Plant size](#plant-size): which plant costs know the size of the plant they came from.
- [Open inconsistencies](#open-inconsistencies): values that disagree with their own sources, and what was fixed.

## Engine-wide settings

| Setting | Value | Basis | Kind |
|---|---|---|---|
| Solar installed cost | Each site pays its own market's 2025 price: its country's where IRENA publishes one (China $533/kWp, India $545, Spain $690, Saudi Arabia $725, Australia $913, US $1,180), else its region's (Africa $837, Other South America $867, Other Asia $882, Other North America $887). $667 is the world average, used where a site has neither | IRENA, [*Renewable Power Generation Costs in 2025*](https://www.irena.org/-/media/Files/IRENA/Agency/Publication/2026/Jul/IRENA_TEC_RPGC_in_2025_2026.pdf): weighted averages of utility-scale projects commissioned in 2025, in 2025 dollars per kW of DC capacity, for the world (p. 61; $708 for 2024 and $794 for 2023 on the same basis), regions (Table 3.1, p. 62) and countries (Figure 3.2, p. 63). "Other Asia" is every Asian country but China and India, so the Gulf, Levant and Pakistan sites are in it | Grounded for each market's average; a given site's price is not known. Inside a region the 5th–95th percentile spread is 2–4× (Africa $593–1,139, Other Asia $488–2,020, Other South America $488–1,538). Chile (5 sites), Argentina, Bolivia and Peru pay the Other South America average, because IRENA publishes no figure for Chile. The designed arrays (`engine/designs/solar-array.js`) price themselves from their parts, the same at every site |
| Solar upkeep | $21.26/kWp·yr at sites in OECD countries (Australia, Chile, Israel, Mexico, Spain, the US), $11.23 elsewhere; held as a share of the site's price, so it falls when the price does | IRENA 2025 (p. 69): the all-in upkeep its own cost of electricity takes for OECD and non-OECD countries, insurance and asset management included | Grounded. IRENA's survey of O&M contracts alone (141 projects) finds less, $3.59 in China to $13.73 in Japan, because contracts leave out insurance and asset management. The designed arrays carry their own bottom-up upkeep (`engine/designs/solar-array.js`; $19.4 for today's array: cleaning $3.6, inspection, vegetation and security $2.6, staff, monitoring and spares $10.5, insurance $1.7, inverter replacement $1.1), and a site with no market price pays a bottom-up $20 on the world average |
| Solar yield | PVGIS hourly data at each site, 14% system loss | PVGIS | Grounded |
| Solar land | 1.6 ha/MWp, fixed tilt | Screening figure | Estimated; the designed arrays compute their own (`docs/designs/solar-array.md`) |
| Battery | $112.5 per nameplate kWh ($125 per usable kWh), 90% round trip, 20-year life, upkeep 3.2% of capex a year | Ember, *How cheap is battery storage?* (11 Dec 2025): ~$125 per usable kWh all-in for 4-hour-plus projects outside China and the US in October 2025 ($75 equipment, $50 to install and connect); 2% a year upkeep. The extra 1.2% buys back the 2%/yr capacity fade at the $75 equipment price | Grounded; the fade buy-back is derived |
| Heat store | $150/kWh_th, 90% round trip, 30-year life | Brattle (2023), *Thermal Batteries*: $85–210/kWh_th for 2025 installations, from the makers' own projections; the middle | Grounded as a range; no installed price has been published for a store of a few GWh |
| Salt store, for steam only | $70/kWh_th, 25-year life; holds heat up to 565 °C | Tanks and salt: $22/kWh_th is the default in NREL's System Advisor Model ([Gifford et al., 2026](https://www.osti.gov/biblio/3017739)), and built plants cost $30–35.5 ([Argonne, 2021](https://publications.anl.gov/anlpubs/2021/04/167188.pdf)); $35 taken. The steam generator and charging heaters add about $35: a store's steam generator is €200–500/kW against €50–100/kW for an electric boiler ([Energiforsk 2025:1149](https://energiforsk.se/media/dltfgeza/2025-1149-high-temperature-storage-for-steam-production.pdf)), over a 16-hour store | Tanks and salt grounded; the add-on built from one published range, with heaters estimated at the boiler's price per kW (no price for salt heaters was found). Upkeep (2% a year) is estimated: Argonne's table gives $1.6M and $4.87M a year for 300 and 750 MWh stores, 8% of this store's cost, but those are trough plants' figures with crew, pumping power and reheater fuel in them (sensitivity below) |
| Heat at night | Each plant's heat rides a brick store or a battery feeding its heaters, whichever makes the plant cheaper. A brick store peaks at 1,500 °C and serves a process only above the process's own temperature: all of a lime kiln's heat with 1.31× the brick, 55% of a clinker kiln's electricity (the calciner) with 1.31×, a pellet grate with 1.6×, none of a glass melter's; steam users and the iron shaft take it at no penalty | Each process's heat balance (see [Heat at night](#heat-at-night)); the 1,500 °C peak from trade reports of metal-heated brick stores | Estimated |
| Electrolyzer | $1,500/kW installed (3,250 $/(kg H₂/day) at 52 kWh/kg) | NREL FY24 US PEM installed cost, ~$1,300–1,700/kW | Grounded for a US PEM plant. The IEA puts 2025 installed alkaline systems at $500–1,100/kW in China and $1,900–2,500/kW elsewhere, with the stack only 15–20% of it and engineering and construction over half ([IEA commentary](https://www.iea.org/commentaries/what-explains-the-cost-advantage-of-chinese-electrolysers), reprinted [here](https://reglobal.org/chinas-cost-advantage-in-electrolysers/)). The 52 kWh/kg is estimated (sensitivity below) |
| H₂ buffer | $600 per kg stored | DOE hydrogen storage family, $500–1,000/kg | Estimated (screening) |
| Steady-unit turndown | 70% of rate | Judgment for kilns, smelters and synthesis loops | Estimated |
| Discount rate | 8% | Judgment | Estimated |
| Debt | 50% of capex at 7% over 15 years | Judgment | Estimated; company runs only |
| Plant cost vs size | capex ∝ size^0.85, never below 0.4× the reference intensity. 16 plant-cost packs carry the size of the plant their cost was quoted for, and the law starts there; the rest start at the recipe's reference size (1 t/day for most) | Exponent: judgment between modular kit (~0.9–1.0) and process plants (~0.6–0.7) | Exponent estimated; the 16 anchors grounded; the other packs have no stated plant size (see [Plant size](#plant-size)) |
| Location factors | China 0.8, India 0.75, Levant 0.85, Gulf 0.9, US Gulf 1.0, Chile 1.05, Australia 1.15, Europe 1.2 | Turner & Townsend building-cost indices and World Bank ICP construction price levels, damped because process equipment is traded | Estimated (direction grounded, size judged). They scale each recipe's plant cost once, for the region its case names (`REGION` in `cases/*.js`; Atacama/Chile in 18 of the 49 cases), when the recipes are built; the engine then charges that plant cost at every site (each site's `capexMultiplier` is 1). Only solar is priced per site |
| Process plant across sites | The same at every site | None: no per-site factor is applied | Estimated (a modelling choice). A plant on the US Gulf and one in Morocco cost the same; only their solar, land, freight and weather differ |
| Crew | Operators per shift = √(6.29 + 31.7 × solids steps² + 0.23 × steps), × 4.5 operators per position, × $60,000 a year, × 2.73 for supervision, laboratory and overheads; one crew per site; never more than the recipe's own O&M allowance less the 30% of it taken as consumables | Turton et al., *Analysis, Synthesis and Design of Chemical Processes*, eq. 8.3 and the 2.73 overhead factor; staff growing with the 0.25 power of capacity (Peters & Timmerhaus) | Method grounded; the $60,000 wage and the 30% consumables share are estimated |
| Plant design | Each plant's solar, storage and process plant are sized to the lowest yearly cost per unit of output: every kind of capital at its own yearly charge (the annuity, its upkeep, and a replacement reserve for stores that wear out sooner), plus the crew, which is paid whether or not the plant runs | Modelling choice, matched to how the cost per kg is computed | Modelling choice. Against the old rule (lowest capital per unit of output) it moves no scoreboard material by more than 0.2% |
| Own-made feeds | A plant that makes its own feed (chlorine for PVC, hydrogen for ammonia) builds the supplier for what it uses over the year: the supplier's capital, energy, upkeep, inputs and co-products are scaled by the plant's yearly need over what the supplier's own design makes | Modelling choice: a designer sizes a captive unit to its consumer | Linear: the supplier's own economy of scale over that range (on the scoreboard the plant uses 86–107% of what a nameplate-sized supplier makes) is left out, under 2.5% of the supplier's capital at the 0.85 exponent |
| Process heat | Counted 1:1 as electricity where a recipe gives total energy | Resistive heating is ~100% efficient, so this is an upper bound on electricity; steam users could use heat pumps | Modelling choice (sensitivity below) |
| Inland haulage | $0.05 per t·km | World Bank (Iimi 2023): a 20 t truck over 100 km ≈ $91 | Grounded |
| Seasonal fixes, piping | Chillers $300/kW, tracing $150/m, pipe $10/kg, rack 200 kg/m | Ranges in the engine comments | Estimated; the seasonal fixes move any product's scoreboard cost by at most 0.012% |
| Learning | Process 1%/yr + 10% per doubling (floor 50%); electrolyzer 8%/yr + 18% (floor 20%); DAC 5%/yr + 15% (floor 25%); desalination 1%/yr + 5% (floor 60%); storage 6%/yr + 10% (floor 30%); solar 6%/yr to $250/kWp | Judgment | Estimated; company runs only (the scoreboard is year 0) |
| Company build | 1-year lead time, $250M/yr of construction growing 50%/yr, at most 10% of any market, at most 2% of a site's suitable land | Scenario choices | Scenario (not estimates of fact); real plants take 2–4 years to build |

## Heat at night

A brick heat store hands its heat to a gas, and a process takes heat from that gas only above its own temperature. The gas goes back to the store still hot, so the brick swings through less than the 800 K its price and bill of materials assume (4.5 kg of firebrick per kWh), and takes more brick per kWh delivered. The swing is (store peak − process temperature) ÷ (the share of the heat the process needs above that temperature); `engine/utilization.js` (`heatGrades`, `thermal.maxC`) holds each unit's figures:

| Unit | What a store can carry | Brick per kWh, against the priced store |
|---|---|---|
| Lime kiln | All of it. Calcination at 900 °C is 3.0 of the lean kiln's 3.4 GJ/t; the gas returns at about 890 °C | 1.31× |
| Clinker kiln | The calciner, 55% of the kiln's electricity (53% in the lean design). The sintering zone needs gas hotter than brick holds and runs on plasma; mills and fans are motors | 1.31× on that share; a battery for the rest |
| Float glass | None: an electric melter passes current through the melt | battery |
| Pellet grate | All of it: cooling air returns at ~1,000 °C and the firing zone needs 1,350 °C | 1.6× |
| Iron shaft | All of it: 950 °C gas returning at ~500 °C | 1× |
| Alumina refinery | 94%: digestion steam at 150–270 °C is 63% of the refinery's energy and calcination above 1,000 °C is 31%; the rest is motors ([Australian Aluminium Council, 2026](https://aluminium.org.au/wp-content/uploads/2025/07/260715-TECHNOLOGY-FACTSHEETS-JULY-2026_03-ALUMINA.pdf)) | 1× on the steam, 1.78× on the calciner; salt can take the steam |
| Urea | 77%: the steam for stripping and concentration in the [urea design's](designs/urea.md) heat balance; CO₂ compression, pumps and finishing ride the battery | 1×; salt can take it |

The store's 1,500 °C peak is an estimate. Trade reports give it for metal-heated brick stores, and the makers' own pages state no figure; Electrified Thermal Solutions' conductive-firebrick store, under demonstration at Southwest Research Institute, is rated to 1,800 °C ([SwRI, March 2026](https://www.swri.org/newsroom/press-releases/swri-supports-novel-industrial-heat-production-system)). The heat-balance shares are estimates from the designs' own balances, not measurements, and a gas loop that returns at 890 °C needs a fan that runs at that temperature.

**Steam has a cheaper store.** Two tanks of molten nitrate salt, charged by electric heaters, hold heat up to 565 °C: enough for steam, far short of a kiln. The tanks and salt cost $22–35/kWh_th, and with a steam generator and heaters sized to charge in sun hours the store is taken at $70/kWh_th, against $150 for brick and $125 per usable kWh for a battery. Where a unit's heat is part steam, the design also tries salt for the steam with the hotter heat on a battery. The risk is the hot tank: tanks at 565 °C have had costly failures and there is no design code for them ([Osorio et al., 2026](https://www.osti.gov/biblio/3015901)).

The plant design tries each arrangement and keeps the cheapest plant. **Today the battery wins for every kiln**: $125 per usable kWh against $150/kWh_th, and the store's longer life does not make up the difference. So today's kiln numbers do not depend on brick. **Today salt wins for steam**, and it is what takes aluminium under its price (0.97× → 0.95×): at a 1,000 t/day smelter the battery falls from 13.9 to 11.1 GWh and 2.5 GWh of salt carries the refinery's digestion steam. That is a narrow pass. At $100/kWh_th, or with upkeep at 8% a year, aluminium is blocked again, so it rests on the heater and upkeep estimates above. The wider margin is not to store the steam but to stop buying it: a refinery that recompresses its own waste vapour needs a third of the electricity for steam, and aluminium falls to 0.91× its price and stays feasible without any salt store. No refinery has built it, so today's scoreboard does not count it ([alumina refinery](designs/alumina-refinery.md)). **At the frontier the brick wins wherever it reaches**: about $10/kWh_th against $41/kWh for a battery, both at 1.5× their raw materials. There the rule costs clinker 8 points of its price in China (0.45× → 0.53×), which takes China's cement, 18% of world tonnage, from abundant to feasible: the frontier's abundant share is 69.4%, and was 87.3% when a store was assumed to carry any kiln whole. The feasible share does not move.

Not burning at night was tried as well: a lime kiln three times the size burning in sun hours, and a cement calciner filling a silo of hot meal by day. Neither pays at today's prices. The lime kiln costs 18% more a year than the same kiln on a battery ([burning by day only](designs/electric-lime-kiln.md#burning-by-day-only)); the day calciner halves the clinker line's battery and ties the steady line only with batteries at about $142 per usable kWh ([the first cement line](first-plant.md#the-night)). Both stay in the designs as options.

## What this pass grounded

| Item | Was | Now | Source |
|---|---|---|---|
| Solar installed cost | $758/kWp at every site (IRENA 2023 world average, 2023 dollars) | Each site at its own market's 2025 average: its country's, else its region's ($533 China to $1,180 US; world $667), in 2025 dollars | IRENA 2025, pp. 61–63 |
| Solar upkeep | $20/kWp·yr at the world-average price (a bottom-up estimate) | IRENA's all-in $21.26/kWp·yr in OECD countries, $11.23 elsewhere | IRENA 2025, p. 69 |
| Battery | $350/kWh ("NREL ATB order; screening"), 88%, 15 years, 2.5%/yr | $112.5/kWh nameplate ($125 usable), 90%, 20 years, 3.2%/yr | Ember 2025; BloombergNEF 2026 for the direction since |
| Plant cost vs size | Every plant cost anchored at the recipe's reference size (1 t/day for most) | 16 packs anchored at the plant their cost was quoted for (14 in this pass, then lime and cement), from 17.8 t/day (polysilicon) to 6,849 t/day (PTA) | Each pack's own source, in the table under [Plant-cost packs](#plant-cost-packs) |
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

Before this pass the scoreboard found 8.5% of world tonnage feasible today and 94.4% at the frontier (3.0% and 88.3% abundant). After it: 11.5% and 94.4% (3.0% and 86.7% abundant). At the same sites:

- **Batteries at $125 instead of $350 per usable kWh** cheapened every steady unit that runs through the night on stored power. Oxygen ($0.050 → $0.033/kg) and caustic soda ($0.54 → $0.37/kg) became feasible today, at 0.66× and 0.83× their prices: the 3 points gained today. Methanol, e-methane, solid carbon and aluminium fell 25–35% with them (aluminium 1.28 → 0.96× its price, still short of paying back).
- **Heat stores at $150 instead of $40/kWh_th** raised today's clinker from $85 to $108/t, the store being most of what carries a kiln through the night, and float glass from $0.35 to $0.40/kg.
- **Plant costs at the size they were quoted for** raised each anchored plant's cost at the scoreboard's 100 t/day 1.5–3.8× (anchored at 1 t/day, the scale law had halved it). Float glass's line went from $0.065 to $0.168/kg, which with the heat store takes float glass from feasible to blocked today ($0.35 → $0.50/kg, 1.20× its price).
- **The plastics chain at published plant data** raised the methanol in e-MTO ethylene from 2.28 to 2.96 kg/kg, so ethylene and everything made from it cost more: at the frontier ethylene +33%, propylene +24% (no longer abundant: 0.63× its price, the 1.6 points of abundance lost), polyethylene +20%, glycol +39%. Today glycol costs 49% more (0.60 instead of 0.53 kg of ethylene and 2.48 instead of 1.0 kWh per kg).
- **Solar at each market's own 2025 price and upkeep**, instead of IRENA 2023's $758 world average everywhere, leaves today's share where it was and moves where materials are made. The sunny coasts the scoreboard picks pay more than the world average (Namibia and Morocco ×1.25 on Africa's $837, Chile ×1.30 on Other South America's $867, Saudi Arabia ×1.09 on its own $725), and outside the OECD they pay IRENA's lower upkeep, so 39 of the 50 priced materials change site, 30 of them to Yanbu in Saudi Arabia, and costs move by −1.9% (polysilicon) to +3.1% (lithium). At IRENA 2025's $667 world average at every site, today's solar would be 12% cheaper than before and aluminium would cross its price (0.93×, 12.3% feasible); at its own market's price it stays just short (0.97×).
- **Prices at their sources** moved two rows across the line: EVA film at SMM's $1.50 instead of $2.00/kg is blocked today (1.06× its price) although its cost fell 6%, and titanium now sells at two prices, the Chinese tier at $6.65/kg blocked today (1.22×) and the rest at $12/kg feasible (0.68×).

## What the estimates move

Both tables start from the scoreboard as set: year 0, each material at its best site, at 100× its recipe's reference size (100 t/day for most) or at the size of the plant its cost was published for, whichever is larger. *Feasible share* is the share of world tonnage whose best plant pays back at today's price.

### Engine-wide settings

| Setting | Feasible (abundant) today | Frontier | Rows that change status (today; frontier) |
|---|---|---|---|
| *As set* | 12.0% (0.0%) | 94.6% (69.4%) | |
| Discount rate 8% → 6% | 12.0% (0.0%) | 94.6% (70.4%) | magnesium-metal blocked → feasible; polypropylene feasible → abundant |
| Discount rate 8% → 10% | 10.2% (0.0%) | 94.6% (68.3%) | caustic feasible → blocked, aluminium feasible → blocked, eva feasible → blocked; methanol abundant → feasible |
| Solar at the world average ($667/kWp) at every site, not at each market's own 2025 price | 12.0% (0.0%) | — | none; — |
| Solar back at IRENA 2023's $758/kWp world average at every site (the default before this pass) | 11.9% (0.0%) | — | eva feasible → blocked; — |
| Solar upkeep at the bottom-up $20/kWp·yr at every site, not IRENA's $21.26 (OECD) and $11.23 (elsewhere) | 11.1% (0.0%) | — | aluminium feasible → blocked, eva feasible → blocked; — |
| Battery $125 → $142 per usable kWh (2026 rack rise passed through) | 11.1% (0.0%) | 94.6% (69.4%) | aluminium feasible → blocked, eva feasible → blocked; none |
| Battery back at $350/kWh (the default before this pass) | 3.5% (0.0%) | 94.6% (69.4%) | oxygen feasible → blocked, cement:high-income feasible → blocked, caustic feasible → blocked, aluminium feasible → blocked, eva feasible → blocked; none |
| Heat store $150 → $85/kWh_th (bottom of the 2025 range) | 12.0% (0.0%) | 94.6% (69.4%) | none; none |
| Heat store $150 → $210/kWh_th (top of the 2025 range) | 12.0% (0.0%) | 94.6% (69.4%) | none; none |
| Salt store $70 → $35/kWh_th (tanks and salt alone, as built) | 12.0% (0.0%) | 94.6% (69.4%) | none; none |
| Salt store $70 → $100/kWh_th | 11.1% (0.0%) | 94.6% (69.4%) | aluminium feasible → blocked; none |
| No salt store: steam rides a battery or brick | 11.1% (0.0%) | 94.6% (69.4%) | aluminium feasible → blocked; none |
| Salt store upkeep 2% → 8% of its cost a year (a whole trough plant's storage upkeep, crew and pumping included) | 11.1% (0.0%) | 94.6% (69.4%) | aluminium feasible → blocked; none |
| Alumina refinery recompresses its waste vapour into digestion steam (3.4 kWh of steam per kWh; not built at scale) | 12.0% (0.0%) | — | none; — |
| The same, recompressing digestion vapour only (2.26 kWh of steam per kWh) | 12.0% (0.0%) | — | none; — |
| Smelter pot shells heat the refinery (0.77 kWh per kg aluminium, measured on one pot), boilers for the rest | 12.0% (0.0%) | — | none; — |
| Alumina refinery keeps electric boilers (no steam recovery) | — | 94.6% (69.4%) | —; none |
| Heat store peaks at 1,500 → 1,800 °C (conductive firebrick, demonstrated 2026) | 12.0% (0.0%) | 94.6% (69.4%) | none; none |
| Heat store peaks at 1,500 → 1,100 °C | 12.0% (0.0%) | 94.6% (69.4%) | none; methane:bulk-heat feasible → blocked |
| A heat store carries every kiln whole, at its full swing (the rule before this pass) | 12.0% (0.0%) | 94.6% (87.3%) | none; cement:china feasible → abundant |
| No heat store for any kiln: batteries carry cement, lime, glass and pellets | 12.0% (0.0%) | 94.6% (69.4%) | none; methane:bulk-heat feasible → blocked |
| Electrolyzer $1,500 → $800/kW (Chinese alkaline, 2025) | 12.0% (0.9%) | 94.6% (69.4%) | caustic feasible → abundant, titanium-tetrachloride feasible → abundant; none |
| Electrolyzer $1,500 → $2,200/kW (outside China, 2025) | 10.2% (0.0%) | 94.6% (69.4%) | caustic feasible → blocked, aluminium feasible → blocked; none |
| Steady units turn down to 70% → 90% (where a design sets its own, it stands) | 12.0% (0.0%) | 94.6% (69.4%) | none; none |
| Operator wage $60,000 → $30,000 a year | 12.0% (0.0%) | 94.6% (69.4%) | none; none |
| Operator wage $60,000 → $90,000 a year | 11.1% (0.0%) | 94.6% (69.4%) | aluminium feasible → blocked, eva feasible → blocked; none |
| Plant cost ∝ size^0.85 → size^0.7 (typical of process plants) | 12.0% (0.0%) | 94.6% (69.4%) | titanium-tetrachloride feasible → abundant; none |
| Plant costs back at 1 t/day (no source-plant anchors; before this pass) | 13.9% (0.4%) | 94.6% (69.4%) | float-glass blocked → feasible, salt:us feasible → abundant, lime:high-income blocked → feasible, vinyl-acetate blocked → feasible, magnesium-metal blocked → feasible; none |
| Process plant costs with no stated plant size taken as the cost at the scoreboard size, not at the recipe size (×2 at the scoreboard size) | 11.1% (0.0%) | 94.6% (69.4%) | aluminium feasible → blocked; none |

The frontier barely moves: it prices solar, storage and equipment at 1.5× their raw materials, so the market-price settings above do not reach it, and only the discount rate moves a status (methanol stops being abundant at 10%, polypropylene becomes abundant at 6%). The three solar rows move today only (—): the frontier builds its own array, priced from its parts. Today the batteries matter most, because every plant's night now rides one: back at $350/kWh they take oxygen, caustic soda, aluminium and high-income cement off the feasible list, 12.0% → 3.5%. Aluminium sits at 0.95× its price and is the row that most settings move: dearer batteries, upkeep, wages, a 10% discount rate or a salt store at $100/kWh_th each block it. The heat-store rows move little for the same reason: at $85/kWh_th a store undercuts the battery for some plants, at $210 none use it. At the frontier the store's peak temperature moves no material's status between 1,100 and 1,800 °C (clinker for China is 0.60× its price at 1,100 °C and 0.53× at 1,500 and 1,800 °C); what moves the abundant share is whether brick can carry the clinker kiln's sintering zone, which it cannot at any of them. EVA film, at 0.98× its price, leaves at almost any unfavourable change and is 0.02% of tonnage. Aluminium, at 0.97× its price and just short of paying back, crosses at almost any favourable change (solar at the world average everywhere is one), and caustic soda (0.80×) leaves at an unfavourable one. The basis of today's solar price moves the share by under a point: 12.0% at IRENA 2025's world average everywhere, 11.1% at IRENA 2023's $758 everywhere and 11.1% at each market's own price and upkeep.

### Recipe-level estimates

Each estimate is moved on a copy of the recipes, and the material is re-costed at the same site and size. In brackets: cost ÷ price.

| Estimate | Product | Today $/kg (× price) | Moved | Frontier $/kg (× price) | Moved |
|---|---|---|---|---|---|
| Process plant costs with no stated plant size, taken as the cost of a plant at the recipe size (1 t/day for most; 10 t/day aluminium); moved to the scoreboard size and 10× it | ammonia | 1.401 (2.82×) | scoreboard size: 1.850 (3.73×); 10× it: 2.217 (4.47×) | 0.060 (0.12×) | scoreboard size: 0.060 (0.12×); 10× it: 0.060 (0.12×) |
|  | urea | 0.735 (1.74×) | scoreboard size: 0.956 (2.26×); 10× it: 1.139 (2.69×) | 0.060 (0.14×) | scoreboard size: 0.060 (0.14×); 10× it: 0.060 (0.14×) |
|  | methanol | 2.532 (7.04×) | scoreboard size: 2.574 (7.15×); 10× it: 2.608 (7.24×) | 0.170 (0.47×) | scoreboard size: 0.170 (0.47×); 10× it: 0.170 (0.47×) |
|  | ethylene | 1.387 (1.73×) | scoreboard size: 1.465 (1.83×); 10× it: 1.528 (1.91×) | 0.314 (0.39×) | scoreboard size: 0.314 (0.39×); 10× it: 0.314 (0.39×) |
|  | steel | 0.612 (1.53×) | scoreboard size: 0.788 (1.97×); 10× it: 0.933 (2.33×) | 0.253 (0.63×) | scoreboard size: 0.253 (0.63×); 10× it: 0.253 (0.63×) |
|  | aluminium | 2.718 (0.95×) | scoreboard size: 3.340 (1.17×); 10× it: 3.758 (1.31×) | 0.821 (0.29×) | scoreboard size: 0.821 (0.29×); 10× it: 0.821 (0.29×) |
| Ethanol (ethylene hydration) plant $365/(kg/day): no quote found | ethanol | 0.669 (1.22×) | ×0.5: 0.630 (1.15×); ×1.5: 0.707 (1.29×) | 0.172 (0.31×) | ×0.5: 0.170 (0.31×); ×1.5: 0.173 (0.32×) |
| Paraxylene yield 4.2 kg methanol/kg: pilot data only | paraxylene | 1.954 (2.27×) | 3.5: 1.700 (1.98×); 5.6: 2.461 (2.86×) | 0.676 (0.79×) | 3.5: 0.582 (0.68×); 5.6: 0.863 (1.00×) |
|  | pet | 0.879 (1.13×) | 3.5: 0.879 (1.13×); 5.6: 0.879 (1.13×) | 0.465 (0.60×) | 3.5: 0.413 (0.53×); 5.6: 0.571 (0.73×) |
| Paraxylene plant $500/(kg/day): IEA MTA cost plus an estimate | paraxylene | 1.954 (2.27×) | ×0.7: 1.922 (2.24×); ×1.5: 2.007 (2.33×) | 0.676 (0.79×) | ×0.7: 0.675 (0.78×); ×1.5: 0.678 (0.79×) |
| Reverse water-gas shift for acetic acid's CO, a third of its plant cost | acetic-acid | 0.537 (1.21×) | none: 0.509 (1.15×); double: 0.563 (1.28×) | 0.124 (0.28×) | none: 0.123 (0.28×); double: 0.126 (0.28×) |
| Vinyl acetate feed ratios from a market report | vinyl-acetate | 0.860 (1.04×) | stoichiometric: 0.828 (1.00×); +10%: 0.921 (1.11×) | 0.187 (0.23×) | stoichiometric: 0.181 (0.22×); +10%: 0.200 (0.24×) |
| PTA's acetic acid loss inside its $0.03/kg O&M (0.06 t/t priced explicitly) | pta | 0.693 (1.12×) | $0.057/kg: 0.701 (1.13×) | 0.421 (0.68×) | $0.057/kg: 0.429 (0.69×) |
| MTO by-products (0.30 kg C₄+ per kg) burned for no credit | ethylene | 1.387 (1.73×) | credit $0.20/kg: 1.357 (1.70×) | 0.314 (0.39×) | credit $0.20/kg: 0.267 (0.33×) |
|  | polyethylene | 1.019 (1.20×) | credit $0.20/kg: 1.019 (1.20×) | 0.269 (0.32×) | credit $0.20/kg: 0.251 (0.30×) |
| Process steam counted 1:1 as electricity (heat pumps at 0.6×) | meg | 0.902 (2.02×) | ×0.6: 0.820 (1.84×) | 0.136 (0.30×) | ×0.6: 0.119 (0.27×) |
|  | acetic-acid | 0.537 (1.21×) | ×0.6: 0.490 (1.11×) | 0.124 (0.28×) | ×0.6: 0.115 (0.26×) |
|  | ethanol | 0.669 (1.22×) | ×0.6: 0.642 (1.17×) | 0.172 (0.31×) | ×0.6: 0.165 (0.30×) |
| China location factor 0.8 on Chinese plant quotes (0.6) | pta | 0.693 (1.12×) | 0.6: 0.714 (1.15×) | 0.421 (0.68×) | 0.6: 0.422 (0.68×) |
|  | eva | 1.389 (0.98×) | 0.6: 1.487 (1.05×) | 0.227 (0.16×) | 0.6: 0.232 (0.16×) |

Today the largest is the plant size behind the unanchored process plants: taken as the cost of a plant at the scoreboard's size rather than at the recipe's, ammonia, urea and steel cost 29–32% more and aluminium 21% more, which takes it past its price (1.17×). At the frontier the designs price those plants themselves, and it moves nothing. The paraxylene yield moves paraxylene −13% to +26%: at 5.6 kg of methanol per kg, frontier paraxylene reaches its price (1.00×) and PET rises to 0.84× its own. Crediting MTO's butenes at $0.20/kg cuts frontier ethylene by 15%. The others move costs by under 10%; counting process steam 1:1 as electricity overstates glycol's by 8% today.

## Input data by kind

Each row of `data/tea-screening.js` and `data/markets.js` was read against its own note and evidence and classed by these rules:

- A range described as a "family", "order", "OOM" or "screening band" is not a cited figure, so a value taken as its mid is estimated.
- A value within rounding (about 5%) of a cited figure, or of the mid of a range a named document gives, is grounded.
- A pick inside a cited range away from its mid is estimated.
- Converting a market to another basis of the same substance (Li to LCE, K₂O to MOP, N to NH₃) is unit conversion, so it stays grounded. Computing one market from another product's by a process ratio is derived.

| | Grounded | Derived | Estimated | Total |
|---|---|---|---|---|
| Plant-cost packs | 15 | 3 | 32 | 50 |
| Prices | 35 | 3 | 14 | 52 |
| Costs (bought feeds, utilities) | 20 | 1 | 23 | 44 |
| Market demand | 38 | 8 | 5 | 51 |
| Market price | 26 | 3 | 21 | 50 |
| Regional factors (location, power, solar, freight) | 3 | 0 | 21 | 24 |

### Plant-cost packs

$ per kg/day of the pack's own product (per m³/day for water, per Nm³/day for air, per kWp for solar). *Plant size* is the size of the plant the number was quoted for, in t/day of the pack's product; "—" means no size is stated, so the engine anchors the number at the recipe's reference size.

| Pack | Value | Kind | Plant size | Basis |
|---|---|---|---|---|
| minerals (brine hub) | 12 per kg brine/day | Estimated | — | Peer DLE studies' central ~$10–15; Li-only lithium extraction used for a multi-product hub |
| chlor-alkali | 1,500 | Estimated | — | "World-scale order ~$1,000, conservative for small plants"; no document named |
| bromine-recovery | 800 | Estimated | — | Screening; no figure or document |
| solar-salt-ponds | 1.42 per kg seawater/day | Grounded | 14,700 of salt (Mardie: 5.35 Mt/yr) | Mardie as being built: A$1,443M salt-first budget (Canaccord Genuity, April 2025) for 5.35 Mt/yr (BCI annual report 2025), port included, ÷ 45 kg seawater per kg salt, at 0.65 US$/A$ (the rate is this repo's) |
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
| cement | 60 | Grounded | 5,479 (2 Mt/yr, inside the 1.5–3 Mt/yr of the published plants) | Seven plant costs at $32–79 and an industry $120–250 per t·yr of clinker |
| lime-kiln | 134.4 | Grounded for a fuel-fired plant ($128); × 1.05 for electric heat from the [kiln design](designs/electric-lime-kiln.md), whose heater price and kiln-section split are estimates | 548 (Calcem, Peru: 200,000 t/yr) | IDB Invest: $70M for 200,000 t/yr. Caltek, Colombia ($40M for 90,000 t/yr) is 13% higher at the same size; kilns added to working plants (Carmeuse, Graymont) cost $56–63 |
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
| solar-pv | 667 per kWp | Grounded | — | IRENA, *Renewable Power Generation Costs in 2025*, utility PV global weighted average, 2025 dollars: the world average the company and scoreboard start from, before each site's own price (was a round $1,000, an NREL ATB order, then IRENA 2023's $758) |

### Prices, costs and markets that are not grounded

The grounded rows cite a dated figure from a named source beside the value. The rest:

**Prices, estimated** (screening band mids unless stated): hydrogen $2.00/kg (a "grey–blue blend", IEA cited as family); magnesium compounds $0.08; chlorine $0.30 (a judgment between China "near zero" and Intratec Europe $503/t and US $723/t); caustic $0.45; oxygen $0.05 (no source); CO₂ $0.05 (set equal to the purchase row); ethylene $0.80; naphtha $0.65; quicklime outside the US ($0.15 in Europe, Japan, Korea, Canada and Australia, $0.08 elsewhere; no published average found); process water $0.001; PV module $2.85 ($0.15/W); DRI/HBI (steel) $0.40; float glass $0.42 (solar glass at $2.50–4.00/m², the mid, at 7.8 kg/m²); TiCl₄ $1.50 (no price series found).

**Prices grounded in the December 2026 pass**, each at its 2025 published average: lithium $14 → $9/kg (USGS, $9,000/t lithium carbonate); potash $0.35 → $0.3475 (World Bank, KCl CFR Brazil); salt $0.06 → $0.054 (USGS, rock salt); gypsum $0.02 → $0.013 (USGS, crude); ammonia $0.45 → $0.496 (USGS, $450 per short ton, Gulf Coast); diesel $0.90 → $0.73 (EIA, New York Harbor ultra-low-sulfur diesel $2.329/gal at about 3.2 kg/gal); urea $0.40 → $0.423 (World Bank); methanol $0.40 → $0.36 (Methanex, average realized price $361/t for 2025, read in its fourth-quarter report). Quicklime in the US, $0.26, is USGS's 2025 value at the plant. Lime and cement are then priced by region: each tier of their price ladders lists its countries, a plant sells at the price of the region it stands in, and the scoreboard judges each tier on a site in that region (China's cement tier excepted: the only Chinese site is a Tibetan salt lake, so that row is judged on the best site anywhere). The scoreboard then judges each recipe at the size of the plant its cost was published for where that is larger than 100× the recipe's reference size: a 5,000 t/day cement line, a 548 t/day lime plant, a 600 t/day float line. With these prices, the lime recipe added (420 Mt, of which the 15 Mt in the US is feasible today at 0.82× its price) and the cement plant anchored at 2 Mt/yr, the scoreboard reads 11.1% of world tonnage feasible today and 94.6% at the frontier (2.9% and 87.3% abundant); the two tables under [What the estimates move](#what-the-estimates-move) were regenerated after this pass.

**Prices, derived**: the rare-earth baskets (other-reo $33.61, Dy/Tb oxide $340.19, light REO $17.50), from the Longnan clay assay (Deng and Kendall 2019) at USGS 2026 separated-oxide prices.

**Costs, estimated**: grid power $0.04/kWh; brine $0.0005/kg; process water and seawater $0.001/kg; quartz $0.08; limestone and kiln clay $0.02; quarried clay $0.003; leach solution (pls-copper) $9.36/kg (a 96.5% concentrate payable applied to leach solution); carbon reductant $0.25; anode carbon $0.50 (prebaked anodes are calcined coke plus pitch, baked: dearer than the $0.47 coke, by an amount no source here gives); ionic clay $0.005; ammonium sulfate $0.30; float glass $0.42; hydrogen $2.00; TiCl₄ $1.50; and the bought feeds that mirror an estimated price (salt, ammonia, methanol, CO₂, caustic, chlorine, ethylene, oxygen, magnesium chloride). The mixed rare-earth concentrate ($34.54/kg) is derived from the separated basket at 70% payability.

**Market demand, estimated**: magnesium compounds (USGS magnesite used as a proxy), chlorine (~75–80 Mt, a market-research figure), oxygen (300 Mt, between an RSC 240 Mt and a TSE ~400 Mt), polysilicon (728 GW × ~2 g/W plus inventory) and Dy/Tb oxides (Chinese supply used for the world). **Derived**: the rare-earth splits, PV modules (728 GW × 52.7 kg/kWp), MEG and PTA (from the PET market by process ratios), acetic acid (from methanol's use), TiCl₄ (from titanium sponge) and float glass (a 2030 area forecast back-cast at 10 kg/m²). Market prices copy the price rows above, except the methane and cement ladders.

**Methane price ladder**: the premium tiers ($0.84–26/kg, about 8% of the 3.1 Gt) are Terraform Industries' company estimates. Bulk gas is Henry Hub (grounded).

**Regional factors**: all nine location factors (above) and every regional power price except Texas (EIA, 6.12 ¢/kWh) are estimated; the India solar overlay ($545/kWp, IRENA 2025) and the cryogenic-tanker freight band (Linde Sweden 2024) are grounded; the container, bulk and truck freight bands are orders of magnitude. The engine's per-site solar prices and upkeep (the settings table) are grounded market averages.

**Company runs only** (neither enters the scoreboard): every market's price elasticity (0.3–1.0; the realized price falls by elasticity × the company's share of that market, so by 3–10% at the default 10% share ceiling) is a judgment. Demand growth (0–12% a year) is a judgment in 43 of the 50 markets; seven take or temper a published figure (methane, IEA; methanol, the Methanol Institute and Argus; potash, USGS; NdPr oxide, S&P; sodium gluconate, ChemAnalyst; steel, worldsteel; urea, IFA). Learning rates and build limits are in the settings table at the top.

## The estimates that matter most

Ranked by how much of a large market's cost they carry. Figures are from `data/pathways.js` and `data/tea-screening.js`.

1. **The air blower of direct air capture, 1.5 $/(Nm³/day)**, from a band of $0.5–5. It is the largest piece of plant in every chain that captures CO₂ from air: 2,010 of the 2,809 $/(kg/day) of the CO₂ recipe, and 5,440 of 9,579 in the e-methane recipe. Methane is the largest market by tonnage.
2. **The methane price ladder's premium tiers**: Terraform's estimates. They are sold first, so they, not Henry Hub, decide whether e-methane earns anything.
3. **What electric heat adds to a lime plant**, and lime's prices outside the US. The plant cost starts from a fuel-fired plant being built in Peru ($128 per kg/day at 548 t/day, $70M for 200,000 t/yr). The [kiln design](designs/electric-lime-kiln.md) makes the electric plant 1.05× that with heaters at $240 per kW of heat, and 1.15–1.35× at the $500–1,000/kW quoted for industrial heaters in general; the first commercial electric lime kiln is due in 2027 and its cost is not published. Outside the US no kiln-gate price is published, and the two tiers are set just under 2024 customs values. The [capital plan](plan.md) starts with lime; at half as much again its $100M plant on bought stone pays back in 7.1 years instead of 5.3.
4. **How much of a kiln a brick heat store can carry at the frontier** ([Heat at night](#heat-at-night)). A store that could carry a clinker kiln whole would put China's cement, 18% of world tonnage, back under half its price: 69% abundant against 87%. Today it moves nothing.
5. **Bought CO₂ at $0.05/kg.** No plant stands behind it, and the file's own capture recipe carries 2,809 $/(kg/day) of plant. Recipes that buy CO₂ (Fischer–Tropsch diesel, 3.1 kg/kg; e-MTO, 4.1 kg/kg; carbon, 3.7 kg/kg) look far cheaper than recipes that capture it.
6. **Hydrogen at $2.00/kg**, bought and sold. The recipe that buys hydrogen for diesel pays $0.88 of it per kg against a $0.73 diesel price.
7. **Leach solution at $9.36/kg of copper**, which leaves $0.34/kg of the $9.70 cathode price for the whole electrowinning plant; each point of payable is $0.10/kg.
8. **Process plant at one price everywhere.** The location factors (0.75–1.2) scale each recipe's plant cost once, for the region its case was written for, and every site then pays that cost; solar is the only capital priced per site. Construction in Australia or the US costs more than in the Gulf or China, so the scoreboard's site choices favour the dear markets' sites more than they should wherever process plant is a large share of cost.
9. **The ammonia pack, 2,000 $/(kg/day)**: 1,900 of the 2,763 in green ammonia, 1,080 of the 2,707 in green urea (where the urea pack, also an order of magnitude, adds 1,140). At full output its capital charge alone is ≈$0.56/kg, more than the $0.496 ammonia price.
10. **Ethylene at $0.80/kg**, a $0.50–1.10 band: the ethylene market and the bought feed of polyethylene, PVC, MEG, ethanol and vinyl acetate.
11. **Oxygen at $0.05/kg**, with no source: a co-product credit worth 20% of the hydrogen price, 28% of ethylene's from e-MTO and 19% of diesel's from e-FT. Shipping it as liquid ($0.08/kg) already costs more than this.

Close behind: the aluminium smelter (1,890 of 2,882 in aluminium), the PV-module price and plant, the DRI shaft (840 of 907 in both DRI recipes), chlor-alkali (no document named), the brine-hub pack (150,000 of 235,216 in the lithium hub) and methanol at $0.40/kg (the feed of MTO, MTP and paraxylene).

## Plant size

Each recipe is solved at a reference size, 1 t/day for most, and the scoreboard priced every material at 100× that, 100 t/day (36,500 t/yr), until it moved to source-plant sizes (below). The engine carries plant cost between sizes with capex ∝ size^0.85.

The plant costs, though, are mostly quoted for real plants of 150 kt to 3 Mt a year. Anchored at 1 t/day, such a cost makes a 100 t/day plant cost half the quoted intensity; anchored at the quoted plant, the same law makes it cost 1.2–1.9× the quoted intensity. So, before this pass, process plant at the scoreboard size was understated 2.5–3.9× wherever the cost came from a large plant.

**Done:** the 14 packs whose source names its plant now carry that size (`sourcePlantKgPerDay` in `data/tea-screening.js`; the recipe build turns it into `capexRefKgPerDay` on each flowsheet unit, in kg/day of the recipe's product), and the scale law starts there.

What anchoring moved, each product at its scoreboard site and 100 t/day, as measured in that pass, before the scoreboard moved to source-plant sizes; in brackets, cost ÷ price and status:

| Product | Price $/kg | Today, at 1 t/day | Today, at the source plant | Frontier, at 1 t/day | Frontier, at the source plant |
|---|---|---|---|---|---|
| Magnesium metal | $2.50 | $1.831 (0.75×, feasible) | $2.520 (1.03×, blocked) | −$0.126 (−0.05×, abundant) | −$0.079 (−0.03×, abundant) |
| PVC | $0.72 | $0.876 (1.22×, blocked) | $1.174 (1.63×, blocked) | −$0.047 (−0.06×, abundant) | −$0.027 (−0.04×, abundant) |
| Glycol (MEG) | $0.45 | $0.806 (1.79×, blocked) | $1.051 (2.34×, blocked) | $0.196 (0.44×, abundant) | $0.207 (0.46×, abundant) |
| EVA film | $1.50 | $1.228 (0.82×, feasible) | $1.574 (1.06×, blocked) | $0.284 (0.19×, abundant) | $0.305 (0.20×, abundant) |
| Float glass | $0.42 | $0.398 (0.95×, feasible) | $0.501 (1.19×, blocked) | $0.099 (0.24×, abundant) | $0.107 (0.25×, abundant) |
| Polysilicon | $6.00 | $13.351 (2.25×, blocked) | $16.886 (2.85×, blocked) | $2.114 (0.36×, abundant) | $2.360 (0.40×, abundant) |
| Acetic acid | $0.45 | $0.515 (1.15×, blocked) | $0.633 (1.41×, blocked) | $0.154 (0.34×, abundant) | $0.160 (0.36×, abundant) |
| PV module (silicon chain) | $2.85 | $1.661 (0.58×, feasible) | $2.004 (0.70×, feasible) | $0.669 (0.23×, abundant) | $0.698 (0.24×, abundant) |
| Polypropylene | $0.83 | $0.932 (1.12×, blocked) | $1.099 (1.32×, blocked) | $0.502 (0.60×, feasible) | $0.510 (0.61×, feasible) |
| Gluconic acid (bioforge) | $0.515 | $0.745 (1.51×, blocked) | $0.850 (1.72×, blocked) | $0.661 (1.34×, blocked) | $0.668 (1.35×, blocked) |
| PTA | $0.625 | $0.679 (1.09×, blocked) | $0.765 (1.22×, blocked) | $0.486 (0.78×, feasible) | $0.490 (0.78×, feasible) |
| Polyethylene | $0.85 | $0.965 (1.14×, blocked) | $1.079 (1.27×, blocked) | $0.325 (0.38×, abundant) | $0.330 (0.39×, abundant) |
| Vinyl acetate | $0.84 | $0.821 (0.98×, feasible) | $0.911 (1.09×, blocked) | $0.243 (0.29×, abundant) | $0.251 (0.30×, abundant) |
| PET | $0.78 | $0.849 (1.09×, blocked) | $0.905 (1.16×, blocked) | $0.512 (0.66×, feasible) | $0.524 (0.67×, feasible) |
| Copper cathode | $9.70 | $9.808 (1.01×, blocked) | $9.998 (1.03×, blocked) | $9.508 (0.98×, feasible) | $9.530 (0.98×, feasible) |

Today it takes four products across their price, from feasible to blocked: magnesium metal, EVA film, float glass and vinyl acetate (13.9% of world tonnage feasible without the anchors, 12.0% with them, on the present scoreboard; aluminium, added since, is the fifth). At the frontier it moves costs by up to 12% (polysilicon) and no status.

**Since then** lime (548 t/day) and cement (2 Mt/yr) were anchored too. Cement's kiln has an engineering design, so the design now states its cost against the anchored recipe plant and hands the engine a factor on the unanchored one. At 100 t/day the cement plant would cost $115 per kg/day instead of $32, and nobody builds a cement plant that small.

**The scoreboard's plant size.** For the same reason the scoreboard no longer prices an anchored recipe at 100 t/day when its source plant is larger: it uses the largest source-plant size among the recipe's units (`rankSizeKgPerDay` in `engine/company.js`), capped at 5,000 t/day. Cement is judged at 5,000 t/day, lime at 548, float glass at 600, PTA at 5,000, PVC at 2,330, glycol at 2,050. Today that moves EVA film across its price (1.06× → 0.98×) and no other status; clinker for the high-income tier is 0.82× its price at Almería (0.96× at 100 t/day), for India 1.50× (1.77×). On the array that can be ordered in 2026 it puts India's cement tier, 19% of world tonnage, just under its price (0.97×).

**Open:** 33 packs still have no stated plant size, and the law starts at the recipe's reference size. Two state a size in the note only: pellet-plant (4 Mt/yr) and mto (Yankuang's 800 kt/yr cross-check). Fifteen are units with an engineering design in `engine/designs/` (aluminium-smelter, ammonia, asu, co2-carbon, dac, electrolyzer, ft-liquids, gas-blower, hydrogen-dri, methanol, mto, mtp, pellet-plant, sabatier, urea). Each design states its cost against the recipe's at the same size (`vsRecipe`), and the engine leaves designed units unanchored, so moving their anchor means recalibrating each design and its doc; the designs price themselves at the frontier. Of the fifteen, only pellet-plant (4 Mt/yr) and mto (800 kt/yr, a cross-check) name a plant: anchored there, today's 100 t/day pellet plant would cost ~4× what it does now. The rest are orders of magnitude with no plant behind them. The sensitivity rows above bound what anchoring them would do: if each were the cost of a plant at the scoreboard size, every one of them would cost 2× at the scoreboard size.

## Open inconsistencies

**Fixed in this pass:**

- Three pack notes were 100× off in their per-annual-tonne restatement (urea "$330k" for $3.3k, hydrogen-dri "$220k" for $2.2k, titanium-kroll "$2.2M" for $21.9k). The intensities themselves were right.
- The cement price row cited USGS's $160/t mill value while using NBS China's ~281 yuan/t; it now cites the figure it uses.
- Own-made feeds: a captive supplier sized to the plant's nameplate need made 94–116% of what the plant used over the year, and the difference was paid for and wasted, or used for free. The supplier is now scaled to the plant's use. Settling the difference at market instead was tried first and rejected: a firmed urea plant then earned $0.05/kg selling ammonia it did not use, and firmed Fischer–Tropsch diesel looked 13% cheaper than sun-following through hydrogen sales. Those are profits of a side business, not the cost of the product.
- The plant design minimised capital per unit of output while the scoreboard ranks cost per kg; it now minimises the yearly cost the cost per kg is made of. No scoreboard material moves by more than 0.2% against the capital objective.
- Solar was priced in two places: the recipe cases bound the solar-pv pack at a round $1,000/kWp while the company and the scoreboard used IRENA's $758. The pack now carries the engine's world average, IRENA 2025's $667. No recipe moves: solar capital is kept out of the recipes and priced by the engine.
- The register said the location factors "multiply every plant cost and rank the sites". They do not: they scale each recipe once, for its case's region, and every site pays the same plant cost. The settings table now says so and lists one price everywhere as an estimate.
- The solar-upkeep sensitivity row scaled a setting the scenario leaves to the engine default, which made it not-a-number, which the engine read as zero upkeep: the row measured free upkeep, not $10.3/kWp·yr. The rows now scale the value in effect.
- Values off their own cited figures now use them. Titanium sponge was a screening $8.00/kg; it now sells at two prices, Chinese Grade 0 sponge at $6.65/kg FOB (SMM, 28 Nov 2025) for the 70% of world sponge China makes and $12/kg (USGS's 2025e US landed import value) for the rest, a ladder that treats where sponge is made as where it is bought. Bauxite $0.04 → $0.0315/kg (USGS's ~$31–32/t); carbon sold and coke bought $0.50 → $0.47/kg (calcined petroleum coke, 2025 trade-weighted FOB); propylene $0.78 → $0.755/kg (its own arithmetic); float glass $0.45 → $0.42/kg (its own arithmetic, no longer rounded up). The float line's plant size is the middle of the 500–700 t/day range its cost spans (600, was 700).

**Still open:**

- **asu against asu-oxygen.** The asu pack is 18× asu-oxygen per kg of N₂ handled and has no source.
- **"Mids" that are not the mid**: swro 1,500 (mid 1,750), intake-pump 350 (475), naphtha $0.65 (0.61), methanol $0.40 (0.375), oxygen demand 300 Mt (320).
- **Evidence without a document**: the chlor-alkali, bromine-recovery, asu, soda-ash-carbonation and ticl4-chlorination packs; the oxygen and water prices; the power, brine, water, seawater, caustic and ammonium-sulfate costs and the mirrored caustic, ethylene and oxygen feeds. `NREL_SOLAR_2025` points at a bare directory.
- **Cost basis inside packs**: mto is in 2016 dollars; pe-polymerization is "roughly doubled" with no index; pta-oxidation and eva-film divide Chinese costs by the file's own estimated 0.8 China factor; bioforge is a floor ("at least $90 million"); magnesium-smelter uses an oxide-fluoride cell's cost for a chloride potline; the brine hub uses a lithium-only plant for a multi-product one.
- **Market scope**: float-glass demand is all flat glass (135 Mt) but the price is solar glass (~26 Mt); carbon demand includes ~14 Mt of carbon black the recipe does not make; steel is DRI/HBI only.
