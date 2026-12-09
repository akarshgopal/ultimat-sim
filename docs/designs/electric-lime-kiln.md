# Electric lime kiln

`engine/designs/electric-lime-kiln.js` replaces the `lime-kiln` unit (pathway `lime`): a whole lime plant, quarry to dispatch, with its flame replaced by electric heat. Its "today" preset is the lime recipe.

## The question

Every lime plant whose cost has been published burns fuel. The plan's first product is lime from an electric kiln, and until this design the plan assumed the electric plant cost the same. This design builds the electric plant up from the fuel-fired one and says what moves.

## Heat balance (MJ per kg lime, 95% CaO)

| | Today | Lean |
|---|---|---|
| Heat of calcination | 3.02 | 3.02 |
| Lime heat the cooler does not return | 0.33 (60% returned) | 0.17 (80%) |
| Exhaust | 0.23 (0.75 kg at 300 °C) | 0.10 (0.75 kg at 150 °C) |
| Shell | 0.30 | 0.15 |
| **Heat** | **3.88** | **3.44** |
| Heater efficiency | 95% | 97% |
| Quarry, crushing, fans, dispatch | 0.06 kWh/kg | 0.06 kWh/kg |
| **Total** | **1.19 kWh/kg** | **1.04 kWh/kg** |

Calcination is 178.3 kJ per mol of CaCO₃, which no kiln can go below. Fuel-fired shaft kilns use 3.6–4.2 GJ/t ([EU benchmark study](https://climate.ec.europa.eu/system/files/2016-11/bm_study-lime_en.pdf)), so today's electric kiln is put in the middle of them, not ahead.

An electric kiln gains and loses against a flame:

- **It gains on exhaust.** A flame kiln vents about 2.5 kg of flue gas per kg of lime. The electric kiln vents the 0.75 kg of CO₂ the stone gives off.
- **It loses the free heat recovery.** In a flame kiln the air that cools the lime becomes the combustion air. With no combustion there is no use for hot air, so the lime's heat (0.83 MJ/kg) has to come back through a loop of recirculated CO₂. Today's preset returns 60% of it.
- **The stone still has to be heated.** Preheating the stone takes 1.60 MJ/kg. The CO₂ leaving and the lime's returned heat supply 1.03 MJ of that today (1.32 lean); the heaters supply the rest, which is inside the totals above.

## Cost

The fuel-fired plant is $134 per kg of lime a day at 548 t/day (Calcem, Peru, $70M for 200,000 t/yr, × 1.05 for the recipe's site). The kiln section is 46% of a plant: kilns added to working plants cost $56–63 per kg/day against $128 for a whole one.

| Per kg lime/day at 548 t/day | Today | Lean |
|---|---|---|
| Quarry, crushing, screening, storage, dispatch | $72.6 | $72.6 |
| Kiln, less its fuel train and gas handling | $46.4 | $46.4 |
| Gas handling | $9.3 | $4.6 |
| Electric heaters with power supply | $12.9 ($240/kW) | $4.8 ($100/kW) |
| **Installed** | **$141** (1.05× the fuel-fired plant) | **$128** (0.96×) |

The fuel train removed (burners, gas train or coal mill, air blowers) is taken as 10% of the kiln section, and gas handling as 15%. Both splits are estimates.

The heaters decide the answer. $240 per kW of heat is an electric air heater in a bottom-up Australian study of renewable process heat ([Processes 10(6):1070](https://www.mdpi.com/2227-9717/10/6/1070)). Generic industrial electric heaters are quoted at $500–1,000/kW:

| Heaters and power supply | Installed | Against the fuel-fired plant |
|---|---|---|
| $100/kW | $134 | 0.99× |
| $240/kW | $141 | 1.05× |
| $500/kW | $155 | 1.15× |
| $1,000/kW | $182 | 1.35× |

## Heat at night

A lime kiln takes nearly all its heat at 900 °C or above: calcination is 3.0 of the lean kiln's 3.4 GJ/t. A brick heat store hands its heat to a gas, the kiln cools that gas only to about 890 °C, and the gas goes back to the store that hot. A store that peaks at 1,500 °C therefore swings through about 610 K, not the 800 K its price assumes, and needs 1.31× the brick per kWh delivered; one that peaks at 1,100 °C needs 4.8× and is not worth building. The loop also needs a fan that runs at 890 °C. A battery feeding the kiln's own heaters has no such limit.

The engine designs the plant both ways and keeps the cheaper ([heat at night](../assumptions.md#heat-at-night)). Today that is the battery, at $125 per usable kWh against $150/kWh_th for brick before the 1.31×, so today's lime numbers do not rest on a heat store. At the frontier, with both at 1.5× their raw materials, brick at 1.31× is still about a third of the battery's price, and the kiln runs on the store: lime is 0.10× the US price, 0.16× in Europe and Australia, 0.29× elsewhere.

## Burning by day only

The other way through the night is not to burn: a kiln three times the size burns the day's stone in sun hours and is held hot until morning, with the stone pile and the lime silo as buffers. The design prices it (`operation: 'day'`). The larger shell loses 3^(2/3) = 2.1× the heat around the clock, two thirds of it while nothing is burning, which takes today's kiln from 1.19 to 1.29 kWh/kg. The kiln, its gas handling, heaters and fans are 49% of the plant's cost, and the engine sizes that part to the sun, about three times the steady kiln.

It does not pay. At the $100M plant (319 t/day at Corpus Christi, today's kiln, the 2026 array) the sun-following plant costs 18% more per tonne a year than the same kiln on a battery: the kiln section is about $75 per kg/day, so tripling it adds roughly $150 per kg/day, against the $86 per kg/day of battery it removes. Day burning would win only with the kiln section below about a fifth of the plant's cost, where the published figure is 46%. A dearer battery does not rescue it either, because by about $165 per usable kWh a brick store has taken over the night for less. At the frontier the store is so cheap that day burning adds 8% ($28.9 against $26.8/t). The lime plant stays a steady kiln on stored energy.

## Limits

1. No electric lime plant has published its cost. The first commercial one (SMA Mineral with SaltX and thyssenkrupp Polysius, Norway, 40,000 t/yr) is due in 2027.
2. The kiln itself is priced as a fuel-fired kiln's shell, refractory and handling. An electric kiln may be a different machine (a flash calciner on ground stone, as the Norwegian plant is), with a mill the shaft kiln does not need and lime sold as fines, not lump.
3. The splits of the kiln section are estimates, and the heater price is one study's assumption for an air heater, not a kiln.
4. Lump lime in a shaft is hard to heat from elements: the bed conducts poorly. Getting the heat into the stone is the open engineering problem, and is why the first plants use fine stone.
