# The first plant that pays

At today's prices, with today's recipe kiln and the solar array that can be ordered in 2026, the plant to build first is an electric clinker line. Nothing in it waits on a lean design. `node scripts/first-plant.mjs` prints every number below.

## The plant

One 3,000 t/day line (1.08 Mt/yr at 98.6% output) at Assab, the cheapest site on the list:

| | |
|---|---|
| Solar array | 722 MWp of east-west tents on a DC bus, $175/kWp, 433 ha |
| Heat store | 1.8 GWh thermal, $73M |
| Cement plant, quarry to packing | $77M |
| Array | $126M |
| Total capex | $277M |
| Electricity | 1.05 kWh per kg of clinker at 2.1 ¢/kWh, store included |
| Clinker cost | $42/t: electricity $22, equipment $10, limestone and clay $5, people and upkeep $5 |
| Cash cost | $16/t |

## Where it pays

Cement hardly travels, so the price that counts is the local one: about $160/t in the US, Europe and Japan, $80/t in India and most of the rest of the world, $40/t in China.

| Site | Clinker cost | Capex | Local price | Payback |
|---|---|---|---|---|
| Mundra, Gujarat | $47/t | $299M | $80/t | 4.6 years |
| Gwadar, Pakistan | $44/t | $276M | $80/t | 4.3 years |
| Taweelah, Abu Dhabi | $46/t | $292M | $80/t | 4.5 years |
| Corpus Christi, Texas | $51/t | $344M | $160/t | 2.3 years |
| Long Beach, California | $53/t | $362M | $160/t | 2.4 years |
| Almería, Spain | $55/t | $370M | $160/t | 2.5 years |

37 of the 51 sites make clinker below $55/t. The inland brine sites do not: they pay overland freight on limestone or have poor winter sun. No site reaches China's $40/t with the recipe kiln; the lean kiln design gets to $39.8/t, which is parity and not a result.

## What the number leaves out

- **Clinker stands in for cement.** The recipe's electricity and plant cost cover quarry to packing, mills included, but the product is clinker: the 4–5% gypsum of Portland cement is left out. The prices above are for cement.
- **Cloudy weeks.** The plant is sized on typical days. Replayed through ten real years at Assab it trips on 7% of days and clinker costs 0.58× the $80 price. A kiln can bank hot through a dark day, so that is the plant to build. A store big enough to hold trips to one day a year costs more than the plant today: 1.38× the price at Assab, 0.83× at Mejillones, which has steadier weather. The same check has not been run at Mundra, Corpus Christi or Almería.
- **The kiln.** Electric calciners and resistive or plasma kilns have run at pilot scale (CemZero, LEILAC, Coolbrook). No 3,000 t/day electric line exists. The $77M is the recipe's screening figure for a conventional plant of that size, not a quote for an electric one.
- **The array.** $175/kWp is a bill of materials at 2026 spot prices with no inverters, substation or grid connection. Its tent temperature, soiling and steel are derived, not measured ([design](designs/solar-array.md)).
- **The market.** One line is 1 Mt/yr against 1.8 Gt/yr sold at about $80/t, so the first hundred lines do not move the price.

## What comes after

With the same array and no other change, these are also below today's price at their best site: float glass (0.55×), PV modules (0.57×), silicon metal (0.62×), industrial oxygen (0.77×), magnesium (0.89×), caustic soda (0.92×) and aluminium (0.96×). Polymers and fuels are not: polyethylene is 1.15× on bought ethylene, and every route through hydrogen needs the lean electrolyzer.
