# The first plant that pays

At today's prices, with today's recipe kiln, the solar array that can be ordered in 2026 and a heat store at what its makers quote for 2025 installations, the plant to build first is an electric clinker line. Nothing in it waits on a lean design. `node scripts/first-plant.mjs` prints every number below.

This note predates the lime recipe. Lime sells for more, needs a simpler kiln and pays at a hundredth of this plant's size, so [the capital plan](plan.md) starts there and comes to clinker later. The plan also prices the cement plant at the size it was quoted for, which makes this line's plant about $200M instead of $77M.

## The plant

One 3,000 t/day line (1.08 Mt/yr at 98.6% output) at Assab, the cheapest site on the list:

| | |
|---|---|
| Solar array | 722 MWp of east-west tents on a DC bus, $175/kWp, 433 ha |
| Heat store | 1.8 GWh thermal at $150/kWh, $274M |
| Cement plant, quarry to packing | $77M |
| Array | $126M |
| Total capex | $478M |
| Electricity | 1.05 kWh per kg of clinker at 4.1 ¢/kWh, store included |
| Clinker cost | $63/t: electricity and heat store $43, equipment $10, limestone and clay $5, people and upkeep $5 |
| Cash cost | $18/t |

The heat store is 57% of the capex. It holds the kiln through the night, so its price decides the plant.

## Where it pays

Cement hardly travels, so the price that counts is the local one: about $160/t in the US, Europe and Japan, $80/t in India and most of the rest of the world, $40/t in China.

| Site | Clinker cost | Capex | Local price | Payback |
|---|---|---|---|---|
| Mundra, Gujarat | $69/t | $500M | $80/t | 8.0 years |
| Gwadar, Pakistan | $66/t | $476M | $80/t | 7.5 years |
| Taweelah, Abu Dhabi | $67/t | $488M | $80/t | 7.8 years |
| Corpus Christi, Texas | $73/t | $544M | $160/t | 3.8 years |
| Long Beach, California | $75/t | $568M | $160/t | 3.9 years |
| Almería, Spain | $77/t | $578M | $160/t | 4.0 years |

37 of the 51 sites make clinker below $80/t. The inland brine sites do not: they pay overland freight on limestone or have poor winter sun. No site reaches China's $40/t, even with the lean kiln design ($56/t).

The margin is thin at $80/t and wide at $160/t. A first line belongs where cement sells for $160.

## The heat store

The engine prices heat storage at $150/kWh_th, the middle of the $85–210/kWh that thermal-battery makers gave for 2025 installations ([Brattle 2023](https://www.brattle.com/wp-content/uploads/2023/10/Thermal-Batteries-Opportunities-to-Accelerate-Decarbonization-of-Industrial-Heat.pdf), from the makers' own projections; the same makers project $40–110 by 2030). No installed price has been published for a store this size.

| Heat store | Assab | Mundra | Corpus Christi |
|---|---|---|---|
| $85/kWh (low end for 2025) | $50/t, $359M | $56/t | $60/t |
| $150/kWh (used here) | $63/t, $478M | $69/t | $73/t |
| $210/kWh (high end for 2025) | $74/t, $587M | $81/t | $85/t |

At the high end the line stops paying in India and still pays in Texas.

**A kiln that followed the sun would skip the store.** Oversized 2.8× for the sun hours, the recipe kiln would cost $217M instead of $77M, and the line $53/t at Assab ($57 at Mundra, $58 at Corpus Christi) on $354M of capex instead of $478M. No rotary kiln takes a daily cold start: the refractory spalls and the burning zone needs steady conditions. The calciner, which takes about 60% of the heat at ~900 °C, is another matter: an electric flash calciner could follow the sun and fill a silo of hot calcined meal, leaving a smaller store to carry only the sintering zone through the night. That design is not modelled; the $9–15/t gap is the most it could be worth.

## What the number leaves out

- **Clinker stands in for cement.** The recipe's electricity and plant cost cover quarry to packing, mills included, but the product is clinker: the 4–5% gypsum of Portland cement is left out. The prices above are for cement.
- **Cloudy weeks.** The plant is sized on typical days. Replayed through ten real years at Assab it trips on 7% of days and clinker costs 0.84× the $80 price. A kiln can bank hot through a dark day, so that is the plant to build. A store big enough to hold trips to one day a year costs far more than the plant: 3.9× the $80 price at Assab and 1.7× at Mejillones, which has steadier weather; against the $160 price, 1.9× at Assab and 0.85× at Mejillones. The same check has not been run at Mundra, Corpus Christi or Almería.
- **The kiln.** Electric calciners and resistive or plasma kilns have run at pilot scale (CemZero, LEILAC, Coolbrook). No 3,000 t/day electric line exists. The $77M is the recipe's screening figure for a conventional plant of that size, not a quote for an electric one; the electric kiln design adds 9% for heaters ([design](designs/electric-kiln.md)). At twice the $77M the line costs $72/t at Assab.
- **The array.** $175/kWp is a bill of materials at 2026 spot prices with no inverters, substation or grid connection. Its tent temperature, soiling and steel are derived, not measured ([design](designs/solar-array.md)).
- **The market.** One line is 1 Mt/yr against 1.8 Gt/yr sold at about $80/t, so the first hundred lines do not move the price.

## What comes after

With the same array and heat store and no other change, these are also below today's price at their best site: silicon metal (0.42×), industrial oxygen (0.46×), titanium tetrachloride (0.48×), caustic soda (0.59×), PV modules (0.62×), titanium sponge sold outside China (0.63×), aluminium (0.68×), magnesium (0.72×, on magnesium chloride priced too low; about 0.86× at a price for the anhydrous salt) and float glass (0.94×), beside solar sea salt (0.31×) and rare-earth oxides from ionic clay (0.29×). Polymers and fuels are not: vinyl acetate and EVA film are at parity (1.01×), polyethylene is 1.24× on bought ethylene, and every route through hydrogen needs the lean electrolyzer.
