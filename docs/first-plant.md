# The first cement line

A 3,000 t/day electric clinker line at today's prices, with today's recipe kiln, the solar array that can be ordered in 2026 and a battery at its 2025 price to carry the kiln through the night. It pays where cement sells for $160/t and does not where it sells for $80/t. `node scripts/first-plant.mjs` prints every number below.

This is not the first plant to build. Lime sells for more, needs a simpler kiln and pays at a tenth of this size, so [the capital plan](plan.md) starts there and comes to clinker with $10 billion. An earlier version of this note priced the cement plant at $77M by scaling its cost down from 1 t/day; it is now $208M, scaled from the 2 Mt/yr plants the cost was published for.

## The plant

One 3,000 t/day line (1.08 Mt/yr at 98.6% output) at Assab, the cheapest site on the list:

| | |
|---|---|
| Solar array | 722 MWp of east-west tents on a DC bus, $175/kWp, 433 ha |
| Battery | 2.0 GWh at $125 per usable kWh, $228M |
| Cement plant, quarry to packing | $208M |
| Array | $126M |
| Total capex | $564M |
| Electricity | 1.05 kWh per kg of clinker at 4.1 ¢/kWh, battery included |
| Clinker cost | $80/t: electricity and battery $43, equipment $27, limestone and clay $5, people and upkeep $5 |
| Cash cost | $27/t |

The battery is 40% of the capex. It holds the kiln through the night, so its price decides the plant.

## Where it pays

Cement hardly travels, so the price that counts is the local one: about $160/t in the US, Europe and Japan, $80/t in India and most of the rest of the world, $40/t in China.

| Site | Clinker cost | Capex | Local price | Payback |
|---|---|---|---|---|
| Mundra, Gujarat | $86/t | $610M | $80/t | 11.0 years |
| Gwadar, Pakistan | $84/t | $563M | $80/t | 10.5 years |
| Taweelah, Abu Dhabi | $85/t | $575M | $80/t | 10.8 years |
| Port Hedland, Western Australia | $83/t | $557M | $160/t | 4.1 years |
| Corpus Christi, Texas | $91/t | $630M | $160/t | 4.7 years |
| Long Beach, California | $93/t | $652M | $160/t | 4.8 years |
| Almería, Spain | $95/t | $662M | $160/t | 4.9 years |

No site makes clinker under $80/t; Assab matches it. Every coastal site is under $108/t. The inland brine sites are not: they pay overland freight or have poor winter sun. No site comes near China's $40/t.

At $80/t the line earns its cash cost back and little else: ten years or more. At $160/t it pays back in about five. A first line belongs where cement sells for $160.

## The night

The kiln cannot stop at dusk, so something has to carry it for the night. The engine designs the plant with a battery feeding the kiln's heaters and with a brick heat store, and keeps the cheaper.

**Today that is the battery.** It costs $125 per usable kWh all in ([Ember, 2025](https://ember-energy.org/latest-insights/how-cheap-is-battery-storage/), large projects outside China and the US). Thermal-battery makers gave $85–210/kWh_th for 2025 installations ([Brattle 2023](https://www.brattle.com/wp-content/uploads/2023/10/Thermal-Batteries-Opportunities-to-Accelerate-Decarbonization-of-Industrial-Heat.pdf), from the makers' own projections), and no installed price has been published for a store this size. A brick store also fits a clinker kiln badly: it returns its heat as hot gas, which the calciner (900 °C) can use with 1.3× the brick the price assumes and the 1,450 °C sintering zone cannot use at all, so the plasma torches, mills and fans, 45% of the electricity, need a battery whatever the store costs ([heat at night](assumptions.md#heat-at-night)).

| Battery, per usable kWh | Assab | Mundra | Corpus Christi |
|---|---|---|---|
| $90 | $72/t, $500M | $78/t | $83/t |
| $125 (used here) | $80/t, $564M | $86/t | $91/t |
| $142 (2026 rack prices passed through) | $84/t, $595M | $90/t | $95/t |
| $200 | $93/t, $701M | $99/t | $104/t |

Only below about $100 per usable kWh does the line make clinker under India's price. In Texas it pays across the range. A heat store at $85/kWh_th, the bottom of the makers' range, would take the calciner and bring Assab to $76/t; at $150 and above the plant does not use one.

**Running the calciner by day halves the battery and, at $125, does not pay.** No rotary kiln takes a daily cold start: the refractory spalls and the burning zone needs steady conditions. The calciner, which takes about 60% of the heat at ~900 °C, is another matter: an electric flash calciner could follow the sun and fill a silo of hot calcined meal, leaving the battery to carry only the sintering zone, mills and fans. The kiln design prices it (`operation: 'day-calciner'`): the preheater tower, calciner, its heaters and gas handling are built 2.8× larger to do a day's work in sun hours, and the calciner makes up 0.3 GJ/t of cooler heat it is not there to take at night.

| Battery, per usable kWh | Steady line | Calciner by day |
|---|---|---|
| $125 | $78.1/t, 1.93 GWh | $80.0/t, 0.94 GWh |
| $142 | $81.7/t | $81.8/t |
| $160 | $85.6/t | $83.7/t |
| $200 | $90.2/t | $87.9/t |

Both columns are the designed kiln at today's figures at Assab, which makes clinker $1.8/t cheaper than the recipe kiln above. The two meet at about $142 per usable kWh. Below it, a battery is cheaper than building a quarter of the plant 2.8× larger; above it, the day calciner saves 2–3%. It is a hedge against dear batteries, not a saving at Ember's price, and it rests on two estimates: the calciner section at 12% of the plant's cost and the 0.3 GJ/t of lost night recovery. With no night loss it ties the steady line at $125; with the calciner section at 6% it is $77.1/t. Nobody has stored calcined meal at 900 °C by the thousand tonnes: it is cohesive, and it takes CO₂ back if the silo's gas is not kept lean in CO₂.

## What the number leaves out

- **Clinker stands in for cement.** The recipe's electricity and plant cost cover quarry to packing, mills included, but the product is clinker: the 4–5% gypsum of Portland cement is left out. The prices above are for cement.
- **Cloudy weeks.** The plant is sized on typical days. The weather replay runs at the scoreboard's size for cement, a 5,000 t/day line. There, a line at Port Hedland costs 0.51× the $160 price on typical days and 0.52× through ten real years, tripping on 11% of days; one at Assab costs 0.97× the $80 price on typical days and 1.00× through real years. A kiln can bank hot through a dark day, so that is the plant to build. A battery big enough to hold trips to one day a year costs far more than the plant: 2.4× the price at Port Hedland, 1.6× at the best site in a $160 market (Almería).
- **The kiln.** Electric calciners and resistive or plasma kilns have run at pilot scale (CemZero, LEILAC, Coolbrook). No 3,000 t/day electric line exists. The $208M is the published cost of conventional plants ($63 per kg/day at 2 Mt/yr) scaled to this size, not a quote for an electric one; the electric kiln design prices an electric plant within a few percent of it ([design](designs/electric-kiln.md)). At half as much again the line costs $94/t at Assab and $105/t at Corpus Christi.
- **The array.** $175/kWp is a bill of materials at 2026 spot prices with no inverters, substation or grid connection. Its tent temperature, soiling and steel are derived, not measured ([design](designs/solar-array.md)).
- **The market.** One line is 1 Mt/yr against 0.3 Gt/yr sold at about $160/t, so the first dozen lines do not move the price.

## What comes after

With the same array and batteries and no other change, these are also below today's price at their best site, each at the scoreboard's size (the plant its cost was published for, or 100 t/day): rare-earth oxides from ionic clay (0.29×), silicon metal (0.42×), industrial oxygen (0.46×), titanium tetrachloride (0.48×), lime in the US (0.49×), PV modules (0.55×), caustic soda (0.57×), sea salt in the US (0.57×), titanium sponge sold outside China (0.63×), aluminium (0.68×), magnesium (0.72×, on magnesium chloride priced too low), sea salt at the export price (0.72×), lime in Europe and Australia (0.79×), float glass (0.85×), EVA film (0.92×) and vinyl acetate (0.96×). A 5,000 t/day clinker line is at 0.97× India's price. Polyethylene is 1.17× on bought ethylene, and every route through hydrogen needs the lean electrolyzer.
