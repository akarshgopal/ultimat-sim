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
| Today | 11.5% | 11.5% | **3.5%** | **3.5%** |
| Frontier | 94.4% | 94.4% | **91.9%** | **94.4%** |

Shares are of the 9.2 Gt of materials; gas burned for power and heat is outside them. Storage is priced as in the simulator: batteries at $125 per usable kWh and heat stores at $150/kWh_th today ([assumptions](assumptions.md#engine-wide-settings)), each at 1.5× its raw materials at the frontier.

- **Output barely moves.** Real weather costs firmed plants 0.7–3.3% of annual output today and 1.5–4.1% at the frontier. Sun-following plants (electrolysis, DAC, methane, methanol) lose 0–2%: they never promised a night.
- **Trips do.** Today's steady units trip on 1.4–5.8% of days at Walvis Bay, Yanbu, Uyuni, Boegoebaai, Nouadhibou and Zabuye, and 13% at Ashkelon (lithium). On the tents the frontier's best sites move to Dakhla, Nouadhibou and Assab, where steady units trip on 3–10% of days (15% at Geraldton).
- **At the frontier, firming is cheap, with one exception.** Storage at 1.5× its raw materials makes the 4–14× larger stores that ride through cloudy runs affordable: clinker at Nouadhibou $17.5 → $33.9/t (a 12× heat store), float glass 0.25 → 0.35× its price, aluminium 0.29 → 0.65×, PV modules 0.25 → 0.35×. Abundance on the tents falls from 86% to 66% of world tonnage, mostly because firmed clinker (0.85× the Chinese price) is no longer below half of it; aluminium, acetic acid, polysilicon and Chinese-priced titanium lose abundance too. The exception is hydrogen DRI at Nouadhibou: its shaft is fed from a sun-following electrolyzer through a one-night hydrogen buffer, trips on 19% of days, and no buffer up to 64× holds it to one trip day a year. A store that never reaches the target has not firmed the plant, so its 1.7% of world tonnage comes off the firmed share. Paraxylene at Dakhla (0.84 → 1.11×) and polysilicon at Assab (0.41 → 1.34×) also pass their price once firmed. The scoreboard chose those sites on typical days; a site with steadier winters, or a shaft that turns down further, is the fix, not more hydrogen storage.
- **Today, it is not.** Firming today's steady plants against cloudy runs pushes most of them past their price: clinker for the high-income tier 0.67 → 1.54× the US price at Walvis Bay, where the kiln's heat store must grow 6× at $150/kWh_th; oxygen 0.65 → 1.16× at Walvis Bay; caustic soda 0.82 → 1.61× and silicon 0.55 → 1.07× at Yanbu. Solar sea salt (0.33 → 0.36×), PV modules (0.70 → 0.95×) and the titanium chain (titanium tetrachloride 0.56 → 0.60×, sponge outside China 0.68 → 0.77×) survive, with the small rare-earth and packaged-gas tiers: 3.5% of tonnage. Today's feasibility relies on steady units tolerating a few trips a month, which a cement kiln banked hot for a day can, and which the restart costs of other units (not modelled) may not allow.
- **Where a plant stands matters as much as how big its store is.** The scoreboard picks each material's site on typical days. Where firming at that site costs the material its feasibility, the test looks for the site, among all that can host it, where the firmed plant is cheapest. At the frontier hydrogen DRI moves from Nouadhibou to Assab (0.70× its price; trips fall from 19% to 11% of days and an 11× buffer holds them), paraxylene to Walvis Bay (0.89×, with a store twice the design's) and polysilicon to Hombre Muerto (0.63×): the firmed share is back at 94.4% (abundance stays at 66%: the moved plants are feasible, not abundant). Today, oxygen is cheapest firmed at Mejillones (1.02× its price, a 3.9× store instead of 6×), just above its price now that Chile's solar is priced at its own market (×1.30 the world average; at IRENA 2023's $758 everywhere it was 0.99× and lifted today's firmed share to 7.2%). Silicon moves from Yanbu to Mejillones (0.77×). Clinker for the high-income tier is cheapest firmed at Lüderitz (1.42×: a 5.2× heat store instead of 6×), caustic soda at Walvis Bay (1.19×) and aluminium at Lüderitz (1.71×), all still above their price, so today's firmed share stays at 3.5%.

## What changed in the model

Building the replay exposed two inconsistencies in the typical-day design, now fixed in `engine/utilization.js`:

1. **Steady units held their turndown only on daily average.** The old design let a "steady" unit run flat out by day and drain its store at night, checking the 70% floor only on the day's total. A unit that must never drop below 70% has to run at one steady rate around the clock. Each month's rate is now the highest one whose daily energy balance closes, and the store is sized for that rate's night. Firmed plants now plan ~96% output instead of ~80%, and hold their turndown on typical days.
2. **Seasonal supply.** A steady unit fed by sun-following ones (Haber-Bosch fed by electrolysis) was assumed to get its feed on the annual average. A buffer covers a night, not a dark season; each month's rate is now capped by that month's supply (green ammonia at Walvis Bay: 98.8% → 95.7% planned output).

## Limits

- Reshaping the hours to the designed array uses one ratio per month and hour: exact for a clear day, approximate for a cloudy one, whose diffuse light does not care about the mounting.
- Ten years of reanalysis at 51 sites; no inter-site smoothing (a company with plants on several coasts could share firm power).
- Firming adds storage only; adding PV, curtailing, or hot standby for brief trips can be cheaper. The firmed numbers are an upper bound on the cost of riding through weather.
- A trip is an hour below turndown; restart costs and damage (frozen pots) are not costed.
