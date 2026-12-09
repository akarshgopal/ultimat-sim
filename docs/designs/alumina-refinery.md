# Alumina refinery

`engine/designs/alumina-refinery.js` replaces the `bayer-alumina` unit (pathway `aluminium`). Its "today" preset is the recipe refinery; its "lean" preset recompresses the refinery's waste vapour into digestion steam.

## The question

A third of primary aluminium's electricity goes to the alumina refinery, not the smelter, and most of that is low-pressure steam. Two sources of that steam cost less than a boiler: the refinery's own waste vapour, and the heat the smelter next door throws away. This design prices both.

## Where the energy goes (kWh per kg alumina)

| | Boilers (today) | Whole-refinery recovery (lean) | Digestion vapour only |
|---|---|---|---|
| Digestion steam | 2.20 | 0.65 | 0.98 |
| Calcination | 1.08 | 1.08 | 1.08 |
| Motors | 0.21 | 0.21 | 0.21 |
| **Per kg alumina** | **3.50** | **1.94** | **2.27** |
| Per kg aluminium | 6.61 | 3.67 | 4.29 |
| Heat a store can carry | 94% | 56% | 48% |

The split is the Australian industry's: digestion steam at 150–270 °C is 63% of a refinery's energy, calcination above 1,000 °C is 31% and motors 5% ([Australian Aluminium Council](https://aluminium.org.au/wp-content/uploads/2025/07/260715-TECHNOLOGY-FACTSHEETS-JULY-2026_03-ALUMINA.pdf)). The 1% that split leaves unassigned is put with the motors.

## Steam recovery

A refinery heats its liquor with steam and then throws nearly all of that heat away as low-pressure vapour: digestion blow-off, the calciner's stack, the evaporators' condensers. A compressor can lift that vapour back to digestion pressure. Two engineering studies give what it takes:

- **Whole refinery.** Hatch studied a retrofit of a low-temperature gibbsite refinery that recovers blow-off vapour, calciner stack gas and evaporation cooling. It supplies 110% of the refinery's steam at 3.4 kWh of steam per kWh of compressor electricity, for US$130–180 per t/yr of refinery capacity ([Barnes, Neil and Bosamia, ICSOBA 2024](https://doi.org/10.71659/icsoba2024-aa001)). Blow-off recovery alone reaches 6.3, the calciner stack 4.3.
- **Digestion only.** Worley recompressed digestion's own waste vapour and got 2.06–2.42 across five arrangements, with calculated figures derated to 65% of the ideal ([Furlong, Hogan and Hilla, ICSOBA 2024](https://doi.org/10.71659/icsoba2024-aa005)).

The design takes 3.4 for the lean preset and shows 2.26 beside it.

**Cost.** Hatch's refinery uses about 5 GJ of steam per t of alumina (its blow-off recovery, 0.5 GJ/t, is "~10%" of the steam). The recipe refinery's steam is 7.9 GJ per t, so the recovery plant is scaled up in proportion from the top of Hatch's range, $180: so the plant is taken at $197 per kg of aluminium a day, on top of the refinery's $992 (1.20×). That the cost scales with the steam delivered is an estimate.

**It is not built.** Hatch calls these methods "yet to be widely implemented" and says the calciner-stack compression ratio is at "the limit of what has been commercially deployed". The one project with a published budget is small: Alcoa's Wagerup evaporator, 3.2 MW of compressors, A$35.5M ([ARENA feasibility study, 2022](https://arena.gov.au/assets/2022/11/mvr-evaporation-feasibility-study.pdf)). The design's "today" therefore keeps boilers.

**The night.** Boiler steam is heat, and a salt store carries it. Compressors are motors, so recovered steam rides the battery, but there is a third as much of it.

## What it does to aluminium today

| Refinery steam | Aluminium, $/kg | × its price |
|---|---|---|
| Electric boilers (the recipe) | $2.72 | 0.95× |
| Whole-refinery recovery, 3.4, at $180 per t/yr | $2.59 | 0.91× |
| The same at $130 per t/yr | $2.58 | 0.90× |
| Digestion vapour only, 2.26 | $2.64 | 0.92× |
| Boilers plus pot heat | $2.69 | 0.94× |
| Recovery plus pot heat | $2.59 | 0.90× |

Every row is feasible. The difference is in how much room there is. With boilers, aluminium is blocked again by each of these changes; with recovery it stays feasible under all four:

| Change | Boilers | Recovery |
|---|---|---|
| Battery $125 → $142 per usable kWh | 0.97× | 0.93× |
| Operator wage $60,000 → $90,000 | 0.96× | 0.91× |
| No salt store | 0.97× | 0.91× |
| Salt store upkeep 8% a year | 0.96× | 0.91× |

A 10% discount rate blocks it either way.

At the frontier aluminium costs $0.821 with recovery and $0.835 with boilers: electricity is cheap there, so saving it is worth little.

## Pot heat

A smelter loses over half of its energy as heat (Zhang, Yu and Qin, below). How much of that can be collected hot enough for digestion has been measured once: EGA put heat pipes on the sidewall of one 455 kA pot and collected 100–120 kW into oil kept below 320 °C ([AlJasmi and Alzarooni, ICSOBA 2017](https://icsoba.org/assets/files/publications/2017/AL29%20-%20Findings%20from%20Operating%20a%20Pot%20with%20Heat%20Recovery%20System.pdf)). That pot makes 143.5 kg of metal an hour, so the heat is 0.77 kWh per kg of aluminium: 18% of the refinery's steam, not the half this repo's smelter doc used to suggest. The pot's exhaust gas carries more heat but leaves at 140–200 °C and is cooled below 150 °C for scrubbing ([Zhang, Yu and Qin, ICSOBA 2025](https://doi.org/10.71659/icsoba2025-al062)), too cold for digestion.

Cooling the sidewall cost the pot something: it ran at 94.0% current efficiency and 13.0 kWh/kg, against 95.0% and 12.8 for its neighbours. The design charges both: 0.2 kWh per kg of aluminium, and 1.05% of the smelter's output.

Against boilers the pot heat saves 0.57 kWh per kg of aluminium; against recovered steam it saves 0.03 kWh, because that steam was already cheap. It costs $8.7 per kg of aluminium a day for the exchangers and $19.8 for the output. The exchanger cost is an estimate (the smelter design's $15,000 shell exchangers, doubled for an oil loop to the refinery); the result does not turn on it.

Pot heat is worth building only if steam recovery is not.

## What is estimated

- The recovery plant's cost scaling with steam delivered, and the choice of $180.
- That an electric calciner's stack gives as much recoverable vapour as the gas-fired one Hatch studied. It gives less, since no fuel burns to water, but what it gives is nearly pure steam; the University of Adelaide puts it at 43% of digestion steam for 0.54 GJ of electricity per t of steam ([Ning, Nathan, Ashman and Saw, ICSOBA 2025](https://doi.org/10.71659/icsoba2025-aa040)). Hatch's sources together offer 180% of the steam needed, so there is room.
- The recipe refinery itself: $500 per kg of alumina a day and 3.5 kWh/kg are screening figures.
- The pot exchangers' cost.
