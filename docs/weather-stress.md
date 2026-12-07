# Weather stress test

Plants are designed on 12 typical solar days per site (`engine/utilization.js`). Real sunshine comes in runs: a few cloudy days in a row empty a store sized for one typical night. This test replays every best-site plant of the abundance scoreboard hour by hour through ten real years of PV output and asks two questions: how much output does it really reach, and how often do its steady units (kilns, smelters, synthesis loops) fall below their minimum turndown?

```bash
npm run weather          # report
npm run weather:fetch    # re-fetch the hourly data (PVGIS, ~2 MB)
```

## Method

- **Weather:** PVGIS-ERA5 hourly output, 2014–2023, for all 51 company sites (`data/weather-hourly.js`, 12 MB, Node only, from `scripts/build-weather.mjs`, which keeps the sites it already has). Each site uses its frozen PVcalc tilt, azimuth and losses, and the series is rescaled so its mean matches the site's annual yield: only the pattern changes, not the level.
- **Array:** the frontier runs on the lean solar array's east-west tents (`engine/designs/solar-array.js`), so each real hour is reshaped from the frozen fixed mounting to the tents: multiplied by the month's typical-day ratio of the two mountings over the same solar-time window (the series is shifted to solar time by whole hours, so the window is offset by up to half an hour), which keeps every day's clouds and gives it the array's shape and losses; an hour is capped at 1.15× the array's best typical hour. The reshaped series' mean is within 0.5% of the array's typical-day yield at Walvis Bay, Dakhla and Nouadhibou.
- **Design:** unchanged from the simulator — the plant's PV, battery, heat store, intermediate buffers and sun-following units as `designPlant()` sizes them for that site and year-0 costs.
- **Operation** (`replayWeather()`): steady units run at the design's planned rate for the month; stored energy is spread over the hours until the sun returns (tonight's length is known, tomorrow's weather is not); intermediate buffers feed steady units from sun-following ones. If PV, store and buffer cannot hold a steady unit at its minimum turndown, it trips for that hour.
- **Cost:** capital and fixed costs are spread over the output actually reached. "Firmed" adds the storage (battery, heat store and buffers scaled together) that cuts trips to about one day a year, annualized at the design's own storage prices.

## Results

| | Feasible share of world tonnage | | | |
|---|---|---|---|---|
| | Typical days | Real weather, accepting trips | Real weather, firmed to ≤ 1 trip day a year | …with failing plants moved to their best site |
| Today | 8.5% | 8.5% | **3.0%** | **8.4%** |
| Frontier | 94.4% | 94.4% | **90.3%** | **93.6%** |

Shares are of the 9.1 Gt of materials; gas burned for power and heat is outside them.

- **Output barely moves.** Real weather costs firmed plants 1–3% of annual output at the sunbelt coasts. Sun-following plants (electrolysis, DAC, methane, methanol) lose nothing: they never promised a night.
- **Trips do.** Today's steady units trip on 2–7% of days at Walvis Bay, Taltal, Uyuni and Boegoebaai. On the tents the frontier's best sites move to lower latitudes, Nouadhibou and Assab, where they trip on 5–10% of days.
- **At the frontier, firming is cheap, with one exception.** Storage at 1.5× its raw materials makes the 6–13× larger stores that ride through cloudy runs affordable: clinker $18 → $34/t, float glass 0.35 → 0.46× its price, aluminium 0.35 → 0.74×, polysilicon 0.40 → 0.91×. Abundance falls from 87% to 68% of world tonnage, mostly because firmed clinker (0.85× the Chinese price) is no longer below half of it. The exception is hydrogen DRI at Nouadhibou: its shaft is fed from a sun-following electrolyzer through a one-night hydrogen buffer, trips on 18% of days, and no buffer up to 64× holds it to one trip day a year. A store that never reaches the target has not firmed the plant, so its 1.7% of world tonnage comes off the firmed share. Propylene and paraxylene at Assab also pass their price once firmed (1.09× and 1.30×). The scoreboard chose that site on typical days; a site with steadier winters, or a shaft that turns down further, is the fix, not more hydrogen storage.
- **Today, it is not.** At $350/kWh batteries, firming every steady plant against cloudy runs pushes it past its price (clinker 0.53 → 2.1× the US price at Taltal, PV modules 0.68 → 1.01× at Walvis Bay, silicon 0.76 → 1.99× at Uyuni). Today's feasibility relies on steady units tolerating a few trips a month: plausible for cement and glass kilns, which can bank hot for a day; not for an aluminium smelter, whose pots freeze. Only solar sea salt (3.0% of tonnage) survives firming at the sites the scoreboard chose.

- **Where a plant stands matters as much as how big its store is.** The scoreboard picks each material's site on typical days. Where firming at that site costs the material its feasibility, the test looks for the site, among all that can host it, where the firmed plant is cheapest. At the frontier hydrogen DRI moves from Nouadhibou to Assab (0.70× its price; trips fall from 19% to 11% of days and an 11× buffer holds them): the firmed share is back at 93.6% (abundance stays at 68%: the moved plant is feasible, not abundant). Propylene moves to Walvis Bay (0.78×); paraxylene stays above its price at every site (1.02× at Walvis Bay). Polysilicon at Assab sits close to the line: small changes to the array have moved its firmed cost between 0.9× and 1.4× its price. Today, clinker for the high-income tier moves from Taltal to Lüderitz (2.08 → 0.75× its price: a 5× heat store instead of 34×), PV modules to Mejillones (1.01 → 0.98×) and float glass to Lüderitz (0.95×), which restores today's share to 8.4%. Taltal has the best typical year on the list and the worst cloudy runs for a kiln.

## What changed in the model

Building the replay exposed two inconsistencies in the typical-day design, now fixed in `engine/utilization.js`:

1. **Steady units held their turndown only on daily average.** The old design let a "steady" unit run flat out by day and drain its store at night, checking the 70% floor only on the day's total. A unit that must never drop below 70% has to run at one steady rate around the clock. Each month's rate is now the highest one whose daily energy balance closes, and the store is sized for that rate's night. Firmed plants now plan ~96% output instead of ~80%, and hold their turndown on typical days.
2. **Seasonal supply.** A steady unit fed by sun-following ones (Haber-Bosch fed by electrolysis) was assumed to get its feed on the annual average. A buffer covers a night, not a dark season; each month's rate is now capped by that month's supply (green ammonia at Walvis Bay: 98.8% → 95.7% planned output).

## Limits

- Reshaping the hours to the designed array uses one ratio per month and hour: exact for a clear day, approximate for a cloudy one, whose diffuse light does not care about the mounting.
- Ten years of reanalysis at 51 sites; no inter-site smoothing (a company with plants on several coasts could share firm power).
- Firming adds storage only; adding PV, curtailing, or hot standby for brief trips can be cheaper. The firmed numbers are an upper bound on the cost of riding through weather.
- A trip is an hour below turndown; restart costs and damage (frozen pots) are not costed.
