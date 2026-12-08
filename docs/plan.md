# From $10,000 to $10 billion

A staged plan to a company that makes bulk materials from sunlight and rock at a profit, with every number either printed by a script in this repo or marked as an estimate. Today's prices, today's recipes, no subsidy, no carbon price. `node scripts/capital-ladder.mjs` prints the tables.

## The plan in one table

| Capital | What it builds | What it settles | Does it pay? |
|---|---|---|---|
| $10k | A bench kiln on 3 kWp of panels | Which limestone makes saleable lime | No. It buys data |
| $100k | A 150 kg/day continuous kiln on a 50 kWp array built the cheap way | What the array costs to build, what the kiln uses per kg | No |
| $1M | A 2.7 t/day lime plant, 1.2 MWp | A year of running; buyers who reorder | Covers its power and stone, not its crew |
| $10M | A 35 t/day lime plant, 14 MWp | The first plant that pays | Yes: 4.6 years, 6.2 with an 8-person crew |
| $100M | A 400 t/day lime plant with its own quarry, 159 MWp | A full-size plant, 0.9% of the US lime market | Yes: 3.1 years |
| $1B | Lime in several regions, then oxygen, salt, silicon metal and PV modules | A company: 366 plants and 21 GWp in 12 years | 12.5× in 12 years (6.8× if prices fall 20%) |
| $10B | The same, plus cement, aluminium, caustic soda and glass | 251 Mt/yr of material, 243 GWp | 11.2× (7.4×) |

The first five rows are one product, quicklime, at one place, the Texas coast. The last two are the company simulator restricted to the US, Spain and Australia, to recipes whose process runs commercially today, with three-year builds.

## Why lime

The plan needs a first product that a small plant can sell at a profit with nothing waiting on an invention. Lime fits better than anything else in the model:

- **It sells for $260/t.** That is the 2025 average value of quicklime at the plant in the US ([USGS](https://pubs.usgs.gov/periodicals/mcs2026/mcs2026-lime.pdf)), against $160/t for cement. The US makes 15 Mt a year in 70 plants; the world makes 420 Mt.
- **It is one reaction at 900 °C.** CaCO₃ → CaO + CO₂. Cement clinker needs 1,450 °C, a rotary kiln and two mills. Fuel-fired shaft kilns use 3.6–4.2 GJ per tonne of lime ([EU benchmark study](https://climate.ec.europa.eu/system/files/2016-11/bm_study-lime_en.pdf), table 3); the recipe takes the middle and adds the quarry and fans: 1.15 kWh/kg.
- **A plant is small.** The average US plant makes 590 t/day. A cement line is ten times that.
- **Its only large input besides stone is energy,** and the solar array that can be ordered in 2026 delivers it for about 6 ¢ per kg of lime, heat store included.
- **Its waste is a product for later.** An electric kiln burns nothing, so the 0.75 kg of CO₂ per kg of lime leaves undiluted.

What each budget buys, best recipe first, over 38 sites in 17 countries (the `--plants` table; lime and cement at their own region's price):

| Budget | Shortest paybacks |
|---|---|
| $1M | titanium tetrachloride 1.8 years, sea salt 2.4, silicon metal 4.5, lime 4.7 |
| $10M | titanium tetrachloride 1.5, sea salt 1.8, lime 3.6, titanium sponge 4.0, oxygen 4.1, silicon metal 4.3 |
| $100M | titanium tetrachloride 1.6, sea salt 1.6, titanium sponge 2.9, lime 3.1, oxygen 3.7, silicon metal 3.9 |
| $1B | sea salt 1.8, lime 2.9, silicon metal 3.0, titanium tetrachloride 3.2, PV modules 3.6, oxygen 3.7 |
| $10B | silicon metal 3.0, PV modules 3.2, cement 3.7, lime 3.9, oxygen 4.0, caustic soda 5.0 |

The three that beat lime early are worse first products. Titanium tetrachloride is a toxic liquid with a handful of buyers, and $100M of it is 9% of the world market. Solar salt pays at $54/t only next to a buyer; it is cheap to add beside any coastal plant and is in the company runs. Silicon metal's furnace does not shrink: nobody runs one at 200 kg/day, and the model's small-plant cost for it is not anchored to a real plant.

## The lime plant at each size

At Corpus Christi (`--lime`). "Bought stone" pays $30/t for crushed limestone delivered instead of $3/t from its own quarry; a plant under 100 t/day will not have a quarry.

| Budget | Lime | Array | Heat store | Plant / store / array | Cost | Cash a year | Payback | With crew |
|---|---|---|---|---|---|---|---|---|
| $1M, bought stone | 2.7 t/day | 1.2 MWp | 1.8 MWh | $500k / $276k / $217k | $191/t | $169k | 5.9 years | never (2 people) |
| $10M, bought stone | 35 t/day | 14 MWp | 23 MWh | $4.0M / $3.5M / $2.4M | $163/t | $2.2M | 4.6 | 6.2 (8 people) |
| $100M, own quarry | 401 t/day | 159 MWp | 267 MWh | $32M / $40M / $28M | $101/t | $32M | 3.1 | 3.3 (30 people) |
| $1B, own quarry | 4,440 t/day | 1.76 GWp | 2.95 GWh | $243M / $443M / $307M | $91/t | $348M | 2.9 | 2.9 (120 people) |

The model charges 4% of the plant's cost a year for upkeep and people. That is $20k at the $1M plant, which hires nobody, so the last column puts in a crew at $90,000 a person (an estimate) and takes the excess out of the cash.

One thing worse at a time, at $100M on bought stone (base 3.9 years):

| | Lime cost | Payback |
|---|---|---|
| Lime 20% cheaper ($208/t) | $148/t | 5.4 years |
| Plant costs twice the estimate | $183/t | 5.6 |
| Kiln uses 1.5 kWh/kg instead of 1.15 | $166/t | 4.8 |
| Array costs $350/kWp instead of $175 | $174/t | 5.2 |
| Array costs $500/kWp | $197/t | 6.3 |
| Array at the US market price ($1,180/kWp, IRENA 2025) | $255/t | 9.5 |

**The array decides the plan.** At what US developers pay for a grid-connected solar farm, solar lime does not pay. It pays at $175/kWp, which is a bill of materials at 2026 prices for panels on the ground on a DC bus with no inverters, substation or grid connection ([design](designs/solar-array.md)). Nobody has built that array. Proving its cost is the job of the first three stages, and $350/kWp is the most it can cost for the $100M plant to pay back in about five years.

## Stage by stage

Each stage ends at gates. A gate that fails stops the plan or changes it; the next cheque is not written on hope. Budgets below $1M are bottom-up estimates, not model output: the model's plant-cost law is not tested below a few tonnes a day.

### $10k: which stone, and does the product sell

Three months, one person. Estimated spend: 3 kWp of panels flat on the ground ($900), a 3 kW ceramics kiln rated to 1,290 °C ($2,000), thermocouples, controller and DC switchgear ($1,000), energy logging ($300), a CO₂ sensor ($300), a lab kit for available lime and slaking rate ($600), crusher and sieves ($500), stone from five quarries ($500), protective gear and contingency ($3,900).

It measures, for each stone and lump size: the temperature and time to get under 2% residual CO₂; available CaO; slaking rate; whether the stone shatters on heating (stone that does cannot be used in a shaft kiln); and whether a kiln that heats up every morning makes the same lime as one held hot.

Gates:
1. Two stones within trucking distance of a candidate site make lime that meets a buyer's written specification (ASTM C911 for chemical uses, AWWA B202 for water treatment).
2. Three buyers within 300 km name the price they pay now, delivered. Stop if it is under $200/t.

Energy per kg is not a gate here. A bench kiln loses most of its heat through its walls.

### $100k: what the array costs, what the kiln uses

Six to nine months, two people. A 50 kWp array built as the design says (panels in east-west tents on the ground, strings on a DC bus), a small battery, and a continuous shaft kiln of about 150 kg/day in which electric elements heat recirculated CO₂. The model's $100k plant is the same size (141 kg/day on 64 kWp) and makes lime at $280/t, above its price.

Gates:
1. **Array:** installed cost per kWp and labour hours per kWp, measured, with every line of the design's bill of materials replaced by an invoice. Pass at $350/kWp or less at this size with a priced route to $175 at 10 MWp.
2. **Array:** panel temperature in the tent and soiling loss over a summer, against the design's derived figures.
3. **Kiln:** kWh per kg at steady state, split into reaction, wall loss, and heat leaving in the lime and the gas. Pass if the split scales to 1.3 kWh/kg or less at 35 t/day (wall loss falls with size; the rest does not).
4. **Product:** 20–40 t sold to three buyers, and one reorder.
5. **CO₂:** purity of the kiln gas, measured.

### $1M: a year of running

Eighteen months. The model's plant: 2.7 t/day, 1.24 MWp, a 1.8 MWh heat store, about 950 t of lime a year, $250k of sales. It sits beside a quarry that sells it stone. It covers its stone and upkeep and does not cover two wages; nobody should finance it expecting a return.

Gates:
1. Array built at $250/kWp or less, all in, at 1 MWp.
2. Kiln at 1.3 kWh/kg or less over a month.
3. The heat store (or batteries in its place) carries the kiln through the night at the model's sizing, and the plant runs 85% of hours over six months that include a winter.
4. Signed letters of intent for 12,000 t/yr, the output of the next plant.
5. A stone supply contract and the air and land permits for the next plant, in hand or scheduled.

### $10M: the first plant that pays

Two years to build and fill. 35 t/day, 13.8 MWp, 23 MWh of heat store, eight people. On bought stone it makes lime at $163/t and $2.2M a year of cash: 4.6 years to pay back, 6.2 with the crew, 10 if lime also falls 20%. This is the smallest plant worth financing, and with equipment debt.

Gates to the next stage: a year at 90% of rated output; lime cost within 15% of the model's; and a limestone deposit under option, because the $100M plant's margin comes from its own quarry ($101/t against $148/t).

### $100M: a full-size plant

Three years. 401 t/day, 159 MWp, 267 MWh, 30 people, its own quarry: $101/t, $32M a year, 3.1 years. It is two-thirds the size of the average US lime plant and 0.9% of the US market. At this size the second and third plants go to other regions, because lime does not travel and one more plant in the same place sells against the first.

### $1B and $10B: a company

`--company` runs the company simulator for 12 years on the US, Spanish and Australian sites with the 14 proven recipes, 50% debt at 7%, three years from decision to first output, and no more than 5% of any world market.

| Starting equity | Plants | Array | Material | Revenue in year 12 | Net assets | Prices −20% | No debt |
|---|---|---|---|---|---|---|---|
| $100M | 214 | 1.0 GWp | 5.5 Mt/yr | $570M | $1.19B (11.9×) | 6.2× | 9.3× |
| $1B | 366 | 20.9 GWp | 42 Mt/yr | $5.5B | $12.5B (12.5×) | 6.8× | 7.6× |
| $10B | 1,010 | 243 GWp | 251 Mt/yr | $46B | $112B (11.2×) | 7.4× | 8.0× |

With $1B it builds lime first ($5.6B over the 12 years, 57 plants), then PV modules from quartz ($7.7B, the array's own supply), oxygen, sea salt and silicon metal. With $10B, cement takes the most capital ($63B, 179 lines) and aluminium, caustic soda and float glass join.

Read these as an upper bound on a careful run, not a forecast:

- The simulator sells lime down the world price ladder, so its Australian plants get the US price for the first 15 Mt. The plant tables above do not have this fault.
- It builds a plant the moment one pays. It knows nothing of permits, hiring or a customer's contract cycle.
- A single $1B lime plant would be 10% of the US market. The simulator spreads plants across sites but does not model a price war. The solar plant's defence in one is its cash cost: about $30/t at $100M, with no fuel to buy.
- Cement here costs more than in [the first-plant note](first-plant.md): this script anchors the cement plant's cost at the 2 Mt/yr plants it was quoted for, which the recipe does not yet do. A 3,000 t/day line's plant is then about $200M, not $77M.

## Against Terraform and Rivan

Both make methane from sunlight, air and water. Terraform Industries sells a containerised electrolyser, air-capture unit and methanation reactor and closed $37.75M in April 2026 ([Axios](https://www.axios.com/pro/climate-deals/2026/04/27/terraform-seed-synthetic-gas)); Rivan raised about $34M the same month to build synthetic-gas plants in Britain ([tech.eu](https://tech.eu/2026/04/20/rivan-raises-34m-to-build-synthetic-gas-infrastructure-for-europe/)).

This model, with today's equipment, puts solar methane at $5.49/kg against $0.84/kg for LNG landed in Europe: 6.5 times the price. With every lean design in this repo it reaches $0.30/kg and passes. So methane is the right product for a company that can fund the designs before it has revenue, and the wrong first product for one that cannot.

The plan here runs the other way round:

1. **Sell what already pays.** Lime at $260/t has room for an unproven kiln, a doubled plant cost or a 20% price fall. Methane has no room until four designs work at once.
2. **Build the same array.** The array is the common part. Every MWp built for lime is a MWp of practice at the cost that fuels will need.
3. **Collect the CO₂.** Capturing CO₂ from air is $0.94/kg in this model today, and methane takes 2.74 kg of it per kg: $2.57 of the $5.49. A 400 t/day lime kiln gives off 299 t/day of nearly pure CO₂, enough for 109 t/day of methane. It is fossil carbon from the stone, so the fuel is not carbon-neutral; it is carbon used twice.
4. **Add fuels at their gates.** The lean electrolyser, synthesis loop and air capture each have a design note with the measurement that would prove it ([designs](designs/)). A company with lime revenue can run those tests on its own site and power.

## What is checked and what is not

Printed by the scripts from the repo's data and engine: every plant size, cost, payback and company figure above.

Cited: the lime price (USGS, US only), world and US production, kiln energy for fuel-fired kilns, the solar yield at each site (PVGIS), market solar prices (IRENA 2025).

Estimates, in order of how much they matter:

1. **The array at $175/kWp.** A bill of materials, not a built array. Gates at $100k and $1M.
2. **The lime plant at $70 per kg/day at 590 t/day.** No lime plant cost with a traceable source was found. The first commercial electric lime kiln (SMA Mineral, Norway, 40,000 t/yr) is due in 2027 ([Global Cement](https://www.globalcement.com/news/19719-thyssenkrupp-polysius-to-supply-kiln-for-zero-emission-quicklime-plant)). Doubled, the $100M plant pays back in 5.6 years.
3. **The heat store at $150/kWh.** Makers' figures for 2025; no installed price is published. It is 40% of the $100M plant.
4. **The kiln at 1.15 kWh/kg electric.** Taken from fuel-fired kilns. An electric kiln has no flue loss, so it should do better; nobody has published one at size.
5. **Lime at $260/t.** The US average doubled between 2021 and 2024. Prices outside the US ($150/t in other rich countries, $80/t elsewhere) are estimates with no source.
6. **Crew sizes and wages**, and every line of the $10k and $100k budgets.
7. **Stage durations.** About nine years from the first bench test to a running $100M plant if every gate passes first time.

Not in the model: permits, a quarry's geology, the cost of a sales force, trucking beyond a flat $10/t, tax, and what incumbents do when a new plant opens beside them.
