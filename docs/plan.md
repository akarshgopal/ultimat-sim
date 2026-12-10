# From $10,000 to $10 billion

A staged plan to a company that makes bulk materials from sunlight and rock at a profit, with every number either printed by a script in this repo or marked as an estimate. Today's prices, today's recipes, no subsidy, no carbon price. `node scripts/capital-ladder.mjs` prints the tables.

## The plan in one table

| Capital | What it builds | What it settles | Does it pay? |
|---|---|---|---|
| $10k | A bench kiln on 3 kWp of panels | Which limestone makes saleable lime | No. It buys data |
| $100k | A 95 kg/day continuous kiln on a 56 kWp array built the cheap way ([designed here](pilot-rig.md)) | What the array costs to build, what the kiln uses per kg | No |
| $1M | A 1.9 t/day lime plant, 0.9 MWp | A year of running; buyers who reorder | Covers its power and stone, not its crew |
| $10M | A 39 t/day electric kiln and 16 MWp beside a working lime plant | The first plant that pays | Yes: 4.2 years, 5.5 with an 8-person crew. Built alone it is 25 t/day and 6.8 years |
| $100M | A 319 t/day lime plant with its own quarry, 131 MWp | A full-size plant, 0.7% of the US lime market | Yes: 4.2 years |
| $1B | PV modules from quartz, oxygen, cement, lime, silicon metal | A company: 354 plants and 11.7 GWp in 12 years | 9.8× in 12 years (5.6× if prices fall 20%) |
| $10B | The same, plus aluminium, glass, caustic soda and salt | 262 Mt/yr of material, 217 GWp | 11.7× (6.8×) |

The first five rows are one product, quicklime, at one place, the Texas coast. The last two are the company simulator restricted to the US, Spain and Australia, to recipes whose process runs commercially today, with three-year builds.

Paybacks here are longer than in the first version of this plan. The lime plant's cost was an estimate of $70 per kg/day; it is now $134: $128 for a fuel-fired plant being built in Peru, × 1.05 to heat it with electricity ([design](designs/electric-lime-kiln.md)).

## Why lime

The plan needs a first product with a large market near any site, a process that works small, and a plant that is mostly solar array, since the array is what the company has to learn to build. Lime is not the fastest payback in the model, but it is the only product that has all three:

- **It sells for $260/t.** That is the 2025 average value of quicklime at the plant in the US ([USGS](https://pubs.usgs.gov/periodicals/mcs2026/mcs2026-lime.pdf)), against $160/t for cement. The US makes 15 Mt a year in 70 plants; the world makes 420 Mt.
- **It is one reaction at 900 °C.** CaCO₃ → CaO + CO₂. Cement clinker needs 1,450 °C, a rotary kiln and two mills. Fuel-fired shaft kilns use 3.6–4.2 GJ per tonne of lime ([EU benchmark study](https://climate.ec.europa.eu/system/files/2016-11/bm_study-lime_en.pdf), table 3); the electric kiln's heat balance lands inside that range at 3.88 GJ/t, and with heater losses, the quarry and fans the recipe is 1.19 kWh/kg.
- **A plant is small.** The average US plant makes 590 t/day. A cement line is ten times that. A new 200,000 t/yr plant in Peru costs $70 million ([IDB Invest](https://idbinvest.org/en/news-media/idb-invest-finances-calcem-boost-lime-production-peru)), which is $128 per kg/day at 548 t/day; the recipe adds 5% for electric heat.
- **Its only large input besides stone is energy,** and the solar array that can be ordered in 2026 delivers it for about 6 ¢ per kg of lime, the battery that carries the night included.
- **Its waste is a product for later.** An electric kiln burns nothing, so the 0.75 kg of CO₂ per kg of lime leaves undiluted.

What each budget buys, best recipe first, over 38 sites in 17 countries (the `--plants` table; lime and cement at their own region's price):

| Budget | Shortest paybacks |
|---|---|
| $1M | titanium tetrachloride 1.8 years, silicon metal 4.5, oxygen 5.6, titanium sponge 6.2, lime 7.5, cement 8.2 |
| $10M | titanium tetrachloride 1.5, titanium sponge 4.0, oxygen 4.1, silicon metal 4.3, lime 5.3, cement 5.9 |
| $100M | titanium tetrachloride 1.6, titanium sponge 2.9, oxygen 3.7, silicon metal 3.9, lime 4.2, PV modules 4.5 |
| $1B | silicon metal 3.0, titanium tetrachloride 3.2, lime 3.5, PV modules 3.6, oxygen 3.7, titanium sponge 3.7 |
| $10B | silicon metal 3.0, PV modules 3.2, cement 3.5, oxygen 4.0, lime 4.4, caustic soda 5.0 |

Four recipes pay back sooner than lime at small budgets. The screen below (`--first`) puts numbers on the comparison at $10M: how much of the spend is array, whether the plant cost comes from a named plant, and the payback with one thing worse at a time.

| Recipe | Size | Payback | Array share of spend | Share of its market | Plant cost from a named plant | Plant cost ×2 | Prices −20% | Array at the US market price |
|---|---|---|---|---|---|---|---|---|
| Titanium tetrachloride | 30 t/day | 1.5 years | 11% | 0.74% | no | 2.9 | 2.8 | 2.0 |
| Titanium sponge | 1.2 t/day | 4.0 | 6% | 0.12% | no | 8.4 | 6.9 | 4.9 |
| Oxygen | 156 t/day | 4.1 | 17% | 0.02% | no | 6.9 | 5.3 | 6.7 |
| Silicon metal | 2.1 t/day | 4.3 | 12% | 0.02% | no | 8.1 | 5.8 | 6.0 |
| Lime | 25 t/day | 5.3 | 21% | 0.06% | yes, at 22× this size | 10.2 | 7.1 | 10.9 |
| Cement | 38 t/day | 5.9 | 19% | 0.005% | yes, at 145× this size | 10.8 | 7.9 | 11.0 |

What the screen says, and what it does not:

- **Lime is the only one of the five whose plant cost is sourced,** and it spends the most on array. It is also the most exposed: at the US market price for an array it takes 10.9 years. That exposure is the point of the early stages, which exist to prove the cheap array.
- **Titanium tetrachloride beats lime under every stress in the table,** even at twice its plant cost. The model does not rule it out. What rules it out as a first product is outside the model: it is a toxic liquid with a handful of buyers, and $100M of it is 9% of the world market.
- **Sea salt was on this list and is gone.** It showed a 1.8-year payback while its plant cost was a 2020 study figure applied to a 1 t/day works. Priced from the works now being built in Western Australia (A$1,443M for 5.35 Mt/yr, port included; [Canaccord Genuity](https://www.bciminerals.com.au/wp-content/uploads/2026/01/UTF-8Canaccord_Genuity__BCI_Minerals_MarQ25_report.pdf), [BCI Minerals](https://www.bciminerals.com.au/wp-content/uploads/2026/01/BCI_Minerals_Annual_Report_2025_DIGITAL_SPREADS_FINAL.pdf)) and sold at $54/t in the US or $42/t at an export port elsewhere, a 350 t/day works takes 9 to 14 years. At the full 14,700 t/day the model gives 6.1 years, against 5.0 from the project's own budget and expected earnings. Salt is a business for a large coastal site, and enters the $10B run.
- **Titanium sponge and silicon metal do not survive a doubled plant cost** (over 8 years), and neither process runs at 1–2 t/day anywhere, so a doubled cost is a mild assumption.
- **Oxygen** holds up on numbers but has to be piped to a user next door; the model's best site for it is a Chilean port, not a customer.

So the choice of lime rests on two model outputs (sourced cost, array share) and one judgment the model does not make: who buys titanium tetrachloride. Its plant cost has no source either, and salt's fate under a sourced cost is a warning about the other three unsourced rows.

## The lime plant at each size

At Corpus Christi (`--lime`). "Bought stone" pays $30/t for crushed limestone delivered instead of $3/t from its own quarry; a plant under 100 t/day will not have a quarry.

| Budget | Lime | Array | Battery | Plant / battery / array | Cost | Cash a year | Payback | With crew |
|---|---|---|---|---|---|---|---|---|
| $1M, bought stone | 1.9 t/day | 0.9 MWp | 1.5 MWh | $672k / $166k / $157k | $261/t | $101k | 9.9 years | never (2 people) |
| $10M, bought stone | 25 t/day | 12 MWp | 19 MWh | $5.7M / $2.2M / $2.1M | $210/t | $1.5M | 6.8 | 10.3 (8 people) |
| $10M, kiln added to a working lime plant | 39 t/day | 16 MWp | 30 MWh | $3.8M / $3.4M / $2.8M | $157/t | $2.4M | 4.2 | 5.5 (8 people) |
| $100M, own quarry | 319 t/day | 131 MWp | 244 MWh | $49M / $28M / $23M | $134/t | $24M | 4.2 | 4.3 (30 people) |
| $1B, own quarry | 3,770 t/day | 1.54 GWp | 2.88 GWh | $400M / $324M / $270M | $114/t | $283M | 3.5 | 3.5 (120 people) |

"Kiln added to a working lime plant" takes 0.45 of the plant cost. Two projects that added kilns to plants which already had a quarry, crushing and dispatch cost about that: Carmeuse in Virginia, $45M for two 400 t/day kilns in 2016 ([Industrial Info](https://www.industrialinfo.com/news/article/carmeuse-commissions-new-lime-kilns-in-virginia--252935)), and Graymont in Pennsylvania, $69M for a 1,200 short ton/day kiln ([Graymont](https://www.graymont.com/press/graymont-unveils-69-million-investment-in-pleasant-gap/)). Those kilns burn fuel; that an electric one costs the same is an assumption.

The model charges 4% of the plant's cost a year for upkeep and people. That is $27k at the $1M plant, which hires nobody, so the last column puts in a crew at $90,000 a person (an estimate) and takes the excess out of the cash.

One thing different at a time, at $100M on bought stone (base 5.3 years):

| | Lime cost | Payback |
|---|---|---|
| Kiln added to a working lime plant (plant cost ×0.45) | $145/t | 3.6 years |
| Kiln uses 1.5 kWh/kg instead of 1.19 | $198/t | 6.2 |
| Array costs $350/kWp instead of $175 | $209/t | 6.8 |
| Plant costs half as much again | $215/t | 7.1 |
| Lime 20% cheaper ($208/t) | $181/t | 7.6 |
| Array costs $500/kWp | $233/t | 8.2 |
| Array at the US market price ($1,180/kWp, IRENA 2025) | $295/t | 12.0 |

**The array decides the plan.** At what US developers pay for a grid-connected solar farm, solar lime costs more than it sells for. It pays at $175/kWp, which is a bill of materials at 2026 prices for panels on the ground on a DC bus with no inverters, substation or grid connection ([design](designs/solar-array.md)). Nobody has built that array. Proving its cost is the job of the first three stages. At $350/kWp the $100M plant on bought stone takes 6.8 years instead of 5.3; much above that the plan stops.

**The site decides the early stages.** A small plant built alone carries a quarry face, crusher, silos and loading it cannot fill. Beside a lime producer or quarry that already has them, the same money buys half as much again of kiln and array, and the partner has the customers.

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

Six to nine months, two people. A 56 kWp array (panels in east-west tents on the ground), no battery, and a continuous kiln in which electric elements heat a thin bed of stone through its walls. It is designed and priced part by part in [the rig design](pilot-rig.md): about 95 kg of lime a day over the year, 1.9 kWh per kg, $86k of parts before contingency and wages ($99k with 15%), four fifths of it at prices read off sellers' pages. The model's $100k plant is smaller (88 kg/day on 44 kWp) and makes lime at $450/t, well above its price.

Gates:
1. **Array:** installed cost per kWp and labour hours per kWp, measured, with every line of the design's bill of materials replaced by an invoice. Pass at $350/kWp or less at this size with a priced route to $175 at 10 MWp. The rig's parts list comes to $516/kWp at retail, $269 of it modules and $101 ground screws for a 140 mph coast. Inland, where the design gust is 100 mph, it is $487. The gate cannot be passed at retail at either: the modules alone leave $81 for everything else. It has to be judged line by line against the design, with the wind zone named.
2. **Array:** panel temperature in the tent and soiling loss over a summer, against the design's derived figures.
3. **Kiln:** kWh per kg at steady state, split into reaction, wall loss, and heat leaving in the lime and the gas. Pass if the split scales to 1.3 kWh/kg or less at 35 t/day (wall loss falls with size; the rest does not).
4. **Product:** 20–40 t sold to three buyers, and one reorder.
5. **CO₂:** purity of the kiln gas, measured.

### $1M: a year of running

Eighteen months. The model's plant: 1.9 t/day, 0.9 MWp, a 1.5 MWh battery, about 650 t of lime a year, $170k of sales. It sits beside a quarry or lime plant that sells it stone, the partner for the next stage if it can be. It covers its stone and upkeep and does not cover two wages; nobody should finance it expecting a return.

Gates:
1. Array built at $250/kWp or less, all in, at 1 MWp.
2. Kiln at 1.3 kWh/kg or less over a month.
3. The battery carries the kiln through the night at the model's sizing, and the plant runs 85% of hours over six months that include a winter.
4. Signed letters of intent for 12,000 t/yr, the output of the next plant.
5. A stone supply contract and the air and land permits for the next plant, in hand or scheduled.
6. A site agreement with a working lime plant or quarry for the next plant: stone, crushing, silos and loading from them, lime sold through them or to their customers.

### $10M: the first plant that pays

Two years to build and fill. An electric kiln of 39 t/day with 16 MWp and 30 MWh of batteries, eight people, inside the fence of a working lime plant. It makes lime at $157/t and $2.4M a year of cash: 4.2 years to pay back, 5.5 with the crew. This is the smallest plant worth financing, and with equipment debt.

Without a host the same $10M builds a whole 25 t/day plant that makes lime at $210/t and pays back in 6.8 years, 10.3 with the crew, 20 if lime also falls 20%. That one should not be built; if no host can be found, the $10M stage is skipped only by raising the $100M on the strength of the $1M plant's year of data.

Gates to the next stage: a year at 90% of rated output; lime cost within 15% of the model's; and a limestone deposit under option, because the $100M plant's margin comes from its own quarry ($134/t against $181/t).

### $100M: a full-size plant

Three years. 319 t/day, 131 MWp, 244 MWh of batteries, 30 people, its own quarry: $134/t, $24M a year, 4.2 years. It is just over half the size of the average US lime plant and 0.7% of the US market. At this size the second and third plants go to other regions, because lime does not travel and one more plant in the same place sells against the first.

### $1B and $10B: a company

`--company` runs the company simulator for 12 years on the US, Spanish and Australian sites with the 14 proven recipes, 50% debt at 7%, three years from decision to first output, and no more than 5% of any world market.

| Starting equity | Plants | Array | Material | Revenue in year 12 | Net assets | Prices −20% | No debt |
|---|---|---|---|---|---|---|---|
| $100M | 205 | 1.4 GWp | 7.4 Mt/yr | $502M | $1.11B (11.1×) | 5.7× | 9.1× |
| $1B | 354 | 11.7 GWp | 25 Mt/yr | $5.2B | $9.8B (9.8×) | 5.6× | 6.2× |
| $10B | 822 | 217 GWp | 262 Mt/yr | $50B | $117B (11.7×) | 6.8× | 7.4× |

Lime and cement sell at the price of the region each plant stands in, and that price gives way as the company fills the region.

With $100M the simulator builds almost no lime: it puts the money into oxygen ($1.9B over the 12 years, 107 plants) and titanium tetrachloride in Western Australia, which pay back sooner on paper and which the section above argues are not a first business. With $1B it builds PV modules from quartz ($6.7B over the 12 years, the array's own supply), 25 cement plants in Western Australia ($2.9B), oxygen ($2.7B), silicon metal ($1.8B) and 12 lime plants in Texas ($1.4B). With $10B, cement takes the most capital ($55B, 178 plants), then aluminium ($25B), PV modules, lime ($8.7B, 30 plants in Texas, California, Spain and South Australia), float glass, caustic soda and sea salt ($2.6B, 19 works).

Read these as an upper bound on a careful run, not a forecast:

- The simulator builds a plant the moment one pays. It knows nothing of permits, hiring or a customer's contract cycle.
- A single $1B lime plant would be 9% of the US market. The simulator lowers the price as its own share of a region grows but does not model what the incumbents do. The solar plant's defence in a price war is its cash cost: $35/t at $100M, with no fuel to buy.
- Its 12-year multiples rest on reinvesting every dollar at once and borrowing half of each plant at 7% from the first year.

## Against Terraform and Rivan

Both make methane from sunlight, air and water. Terraform Industries sells a containerised electrolyser, air-capture unit and methanation reactor and closed $37.75M in April 2026 ([Axios](https://www.axios.com/pro/climate-deals/2026/04/27/terraform-seed-synthetic-gas)); Rivan raised about $34M the same month to build synthetic-gas plants in Britain ([tech.eu](https://tech.eu/2026/04/20/rivan-raises-34m-to-build-synthetic-gas-infrastructure-for-europe/)).

This model, with today's equipment, puts solar methane at $5.49/kg against $0.84/kg for LNG landed in Europe: 6.5 times the price. With every lean design in this repo it reaches $0.30/kg and passes. So methane is the right product for a company that can fund the designs before it has revenue, and the wrong first product for one that cannot.

The plan here runs the other way round:

1. **Sell what already pays.** A full-size lime plant at $260/t pays back in about four years, and in just over five if lime falls 20%. Its unproven parts are the array and the electric kiln. Methane does not pay until four designs work at once.
2. **Build the same array.** The array is the common part. Every MWp built for lime is a MWp of practice at the cost that fuels will need.
3. **Collect the CO₂.** Capturing CO₂ from air is $0.94/kg in this model today, and methane takes 2.74 kg of it per kg: $2.57 of the $5.49. A 319 t/day lime kiln gives off 237 t/day of nearly pure CO₂, enough for 87 t/day of methane. It is fossil carbon from the stone, so the fuel is not carbon-neutral; it is carbon used twice.
4. **Add fuels at their gates.** The lean electrolyser, synthesis loop and air capture each have a design note with the measurement that would prove it ([designs](designs/)). A company with lime revenue can run those tests on its own site and power.

## What is checked and what is not

Printed by the scripts from the repo's data and engine: every plant size, cost, payback and company figure above.

Cited: the lime price (USGS, US only), world and US production, the cost of a fuel-fired lime plant (four projects), kiln energy for fuel-fired kilns, the solar yield at each site (PVGIS), market solar prices (IRENA 2025), the 2025 methanol price behind the fuels comparison (Methanex annual report, read in the original).

Estimates, in order of how much they matter:

1. **The array at $175/kWp.** A bill of materials, not a built array. Gates at $100k and $1M.
2. **What electric heat adds to a lime plant.** The plant is a fuel-fired one, $128 per kg/day at 548 t/day (Calcem, Peru, $70M for 200,000 t/yr); a second (Caltek, Colombia, [$40M for 90,000 t/yr](https://www.globalcement.com/news/7874-grupo-argos-and-grupo-calidra-inaugurate-us-40m-lime-plant)) comes out 13% higher once scaled to the same size. The [kiln design](designs/electric-lime-kiln.md) takes out the fuel train and adds electric heaters with their power supply at $240 per kW of heat, which makes the plant 1.05× the fuel-fired one. That heater price is one study's figure for an air heater; at the $500–1,000/kW quoted for industrial heaters in general the plant is 1.15× to 1.35×. The first commercial electric lime kiln (SMA Mineral, Norway, 40,000 t/yr) is due in 2027 and its cost is not published ([Global Cement](https://www.globalcement.com/news/19719-thyssenkrupp-polysius-to-supply-kiln-for-zero-emission-quicklime-plant)). At half as much again, the $100M plant on bought stone pays back in 7.3 years instead of 5.5.
3. **The night, on a battery at $125 per usable kWh.** That is Ember's 2025 figure for large projects outside China and the US; a 1.5 MWh battery will cost more per kWh than a 244 MWh one, and the model does not say how much. It is 28% of the $100M plant. A brick heat store is not in the plan: a lime kiln takes its heat at 900 °C, so a store needs 1.3× the brick its price assumes, and at the makers' 2025 quotes ($150/kWh_th) the battery is cheaper ([heat at night](assumptions.md#heat-at-night)).
4. **The kiln at 1.19 kWh/kg.** From the design's heat balance: 3.88 GJ/t of heat, inside the range of fuel-fired shaft kilns. An electric kiln saves on exhaust and loses the flame kiln's free heat recovery; nobody has published one at size.
5. **Lime at $260/t.** The US average doubled between 2021 and 2024. Outside the US no kiln-gate price is published. The model uses $150/t in Europe and other rich countries and $80/t elsewhere, each set just under 2024 customs values ([IndexBox](https://www.indexbox.io/blog/quicklime-world-market-overview-2024-6/): EU imports $161/t, China's exports $87/t, Russia's $80/t). Customs values include some freight. Nothing was found for Australia alone.
6. **The 0.45 for a kiln added to a working plant.** Two fuel-fired projects, in the dollars of 2005 and 2016, and no agreement with a host yet priced.
7. **Crew sizes and wages**, and every line of the $10k and $100k budgets.
8. **Stage durations.** About nine years from the first bench test to a running $100M plant if every gate passes first time.

Not in the model: permits, a quarry's geology, the cost of a sales force, trucking beyond a flat $10/t, tax, and what incumbents do when a new plant opens beside them.
