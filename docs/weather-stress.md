# Weather stress test

Plants are designed on 12 typical solar days per site (`engine/utilization.js`). Real sunshine comes in runs: a few cloudy days in a row empty a store sized for one typical night. This test replays every best-site plant of the abundance scoreboard hour by hour through ten real years of PV output and asks two questions: how much output does it really reach, and how often do its steady units (kilns, smelters, synthesis loops) fall below their minimum turndown?

```bash
npm run weather          # report
npm run weather:fetch    # re-fetch the hourly data (PVGIS, ~2 MB)
```

## Method

- **Weather:** PVGIS-ERA5 hourly output, 2014–2023, for the twelve sites the scoreboard and the company use most (`data/weather-hourly.js`, from `scripts/build-weather.mjs`). Each site uses its frozen PVcalc tilt, azimuth and losses, and the series is rescaled so its mean matches the site's annual yield: only the pattern changes, not the level.
- **Design:** unchanged from the simulator — the plant's PV, battery, heat store, intermediate buffers and sun-following units as `designPlant()` sizes them for that site and year-0 costs.
- **Operation** (`replayWeather()`): steady units run at the design's planned rate for the month; stored energy is spread over the hours until the sun returns (tonight's length is known, tomorrow's weather is not); intermediate buffers feed steady units from sun-following ones. If PV, store and buffer cannot hold a steady unit at its minimum turndown, it trips for that hour.
- **Cost:** capital and fixed costs are spread over the output actually reached. "Firmed" adds the storage (battery, heat store and buffers scaled together) that cuts trips to about one day a year, annualized at the design's own storage prices.

## Results

| | Feasible share of world tonnage | | |
|---|---|---|---|
| | Typical days | Real weather, accepting trips | Real weather, firmed to ≤ 1 trip day a year |
| Today | 7.1% | 7.1% | **2.6%** |
| Frontier | 70.5% | 70.5% | **70.5%** |

- **Output barely moves.** Real weather costs plants with steady units 0.7–3.3% of annual output. Sun-following plants without them (electrolysis, DAC, methane, methanol) lose at most 1.3%: they never promised a night.
- **Trips do.** Steady units trip on 1.5–6.9% of days at the sunbelt coasts and on 12.3% at Ashkelon, where winter brings cloudy runs.
- **At the frontier, firming is cheap.** Storage at 1.5× its raw materials makes the 4.5–13× larger stores that ride through cloudy runs affordable: clinker $17 → $23/t, float glass 0.34 → 0.39× its price, aluminium 0.34 → 0.82×, polysilicon 0.39 → 0.74×. The 70% feasible headline holds; abundance falls from 68% to 52% of world tonnage, mostly because firmed clinker (0.57× the Chinese price) is no longer below half of it.
- **Today, it is not.** At $350/kWh batteries, firming every steady plant against cloudy runs pushes it past its price (clinker 0.53 → 2.1× the US price at Taltal, PV modules 0.68 → 1.01×, silicon 0.76 → 1.44× at Walvis Bay). Today's feasibility relies on steady units tolerating a few trips a month: plausible for cement and glass kilns, which can bank hot for a day; not for an aluminium smelter, whose pots freeze. Only solar sea salt (2.5% of tonnage), the gypsum its ponds yield (0.1%), and two tiny markets, mixed rare earths and packaged methane, survive firming.

## What changed in the model

Building the replay exposed two inconsistencies in the typical-day design, now fixed in `engine/utilization.js`:

1. **Steady units held their turndown only on daily average.** The old design let a "steady" unit run flat out by day and drain its store at night, checking the 70% floor only on the day's total. A unit that must never drop below 70% has to run at one steady rate around the clock. Each month's rate is now the highest one whose daily energy balance closes, and the store is sized for that rate's night. Firmed plants now plan ~97% output instead of ~80%, and hold their turndown on typical days.
2. **Seasonal supply.** A steady unit fed by sun-following ones (Haber-Bosch fed by electrolysis) was assumed to get its feed on the annual average. A buffer covers a night, not a dark season; each month's rate is now capped by that month's supply (green ammonia at Walvis Bay: 98.8% → 95.7% planned output).

## Limits

- Ten years of reanalysis at twelve sites; no inter-site smoothing (a company with plants on several coasts could share firm power).
- Firming adds storage only; adding PV, curtailing, or hot standby for brief trips can be cheaper. The firmed numbers are an upper bound on the cost of riding through weather.
- A trip is an hour below turndown; restart costs and damage (frozen pots) are not costed.
