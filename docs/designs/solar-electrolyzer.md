# Design: solar-matched alkaline electrolyzer

Status: concept design + build plan. Model: `engine/designs/electrolyzer.js` (tested in `tests/design-electrolyzer.test.js`). It replaces the flowsheet unit `electrolyzer` in every pathway that makes H₂. Costs are screening estimates: a bill of materials at 2024–25 commodity prices (`data/bom.js`) times explicit manufacturing factors. Every number below regenerates from the model and the company simulator.

## Why this unit

The electrolyzer feeds the largest material markets reachable from sunlight and water: H₂, ammonia/urea, DRI steel, FT fuels, methanol and olefins. At today's PV, green H₂ costs $5.82/kg against $2.00, and the recipe electrolyzer ($1,500/kW) is $2.46/kg of it. That price is ~31× the class's raw materials, the highest idiot index of any equipment class after desalination. The design target is a stack that is cheap and runs well for 6–8 sun-hours a day.

## Requirements

| Requirement | Target | Why |
|---|---|---|
| Operating profile | Follow PV directly, 0 → 100% → 0 every day, ~9,000 start-stop cycles in 25 years | Solar-only; storing electricity costs more than oversizing the stack |
| Installed cost | ≤ $50–100/kW (stack + BoP + install) | Below this the stack is a small share of $/kg; PV dominates |
| Energy | ≤ 54 kWh/kg averaged over real days and the stack's life | Every kWh/kg is ~2% more PV |
| Minimum load | ≤ 5% of nameplate | The first and last sun of the day is worth a few percent of the year |
| Output | Atmospheric H₂, ≥ 99.5% after drying | Compression belongs to the consumer (Haber loop, DRI, storage), sized to its own duty; the simulator prices it from the 1.05 bar outlet |

## What the model computes

The stack is not rated at one operating point. `solarYear` runs it through twelve typical days at a reference site (24° latitude, 2,000 kWh/kWp·yr), new, half worn and worn out:

- **Cell voltage** = reversible voltage + activation + ohmic. Activation is the lumped Tafel line of published zero-gap cells at 80 °C (de Groot & Vreman 2021, Table 3): a Raney-type coated cathode reads 1.68 V at 0.4 A/cm², bare nickel 2.05 V. The exchange current follows an Arrhenius law and the ohmic terms follow the lye's conductivity (Gilliam 2007), so a 30 °C stack needs about 0.2 V more than an 80 °C one, as measured. The separator is Agfa's datasheet (Zirfon UTP 500: 0.28 Ω·cm² at 30 °C); the rest of a real zero-gap cell's resistance is taken from the same paper.
- **Coupling.** A direct-coupled stack runs where the PV string's current–voltage curve (from the module's datasheet points) crosses the stack's. A converter holds the array at maximum power and takes its loss.
- **Heat.** The stack starts each day near ambient and warms on its own losses (22 kJ/K per kW, as an industrial 3 MW stack measures). At atmospheric pressure the water vapour leaving with the gases carries away more heat the hotter the lye gets, so the stack settles below its 80 °C setpoint without a large cooler.
- **Current that makes no hydrogen.** Shunt currents through the lye manifolds, and a cut-off below the current where hydrogen crossing to the oxygen side would pass 2% (half the explosive limit). With mixed lye that is 0.05 A/cm² at 1 bar (Haug 2017) and ten times that at 10 bar; separate lye cycles for the two sides cut it more than tenfold.
- **Wear.** 2 µV per operating hour (a stack is spent after 60,000–80,000 h), plus each start-stop cycle. Unprotected nickel electrodes degrade significantly after 5,000–10,000 cycles (Brauns & Turek 2020) because the stack discharges through its manifolds every night and the cathode oxidizes; a small polarization current held through the night prevents it. When wear reaches 10% of a new cell's voltage the stack is refurbished (new electrodes, separators and gaskets in the old plates), and each refurbishment is in the installed cost at present value.

## Model results (Mejillones, Chile: 5.27 kWh/kWp·day)

| | Today (China-made pressurized alkaline) | Lean solar-matched target |
|---|---|---|
| Installed, with refurbishments | **$469/kW** ($1095 per kg/day) | **$56/kW** ($109 per kg/day) |
| First cost / each refurbishment | $383 / $70 per kW | $52 / $10 per kW |
| Raw materials | $42/kW | $13.4/kW |
| Idiot index | 11.1× | 4.1× |
| Energy | 59.3 kWh/kg (0.3 A/cm², 1.72 V) | 51.5 kWh/kg (0.6 A/cm², 1.81 V) |
| H₂ on sunlight, PV $758/kWp (today) | $4.09/kg (stack $1.27, PV $2.79) | $2.60/kg (stack $0.13, PV $2.44) |
| H₂, PV $250/kWp (3×) | $2.22/kg | $0.96/kg |
| H₂, PV $76/kWp (10×) | $1.58/kg (stack $1.27) | **$0.40/kg** |
| Best current density at 10× PV | 0.90 A/cm² | 0.65 A/cm² |
| Best current density at today's PV | 0.65 A/cm² | 0.35 A/cm² |
| Full-load h/day, stack oversizing (PV $758 → $76) | 6.0 → 6.0 h, 3.52× → 3.52× | 6.8 → 6.8 h, 3.41× → 3.41× |
| PV per kg H₂/day (PV $758 → $76) | 11.2 → 11.2 kWp | 9.8 → 9.8 kWp |
| `simulatorOverride` capex / energy / materials factor | 0.337 / 1.14 / 0.0305 | **0.0336 / 0.9898 / 0.0081** |
| `refMultiple` / `scaleExponent` | 1 / 1 (priced per kW: no plant-size term) | 1 / 1 |
| `outletP_bar` (H₂ delivery pressure) | 30 bar | 1.05 bar |

The energy row is the PV energy the plant must supply per kg over a year of days and 25 years of wear, auxiliaries included; the voltage is a new stack's at full load. `lcoh()` sizes PV and stack from the stack's year at the site (8%, plant life). Read it as two coupled programs:

- **With a lean stack, PV is ~94% of $/kg at today's PV.** The electrolyzer program only pays off together with cheap PV (racking, DC-direct strings, land).
- **With cheap PV, today's stacks become the cost** ($1.27 of $1.58). The lean design takes $/kg from $1.58 to $0.40 at 10× cheaper PV.
- **Current density follows PV price.** Run low (0.35 A/cm²) when PV is dear, spending stack to save PV, and high (0.5+) when PV is cheap. Design the stack so the same hardware runs at either.

## A year on sunlight

| | Today's stack behind a rectifier | Lean, direct-coupled |
|---|---|---|
| Share of the array's available energy the stack takes | 90.1% | 98.9% |
| Stack cells in series per 600 W PV module | — | 23.0 |
| Stack nameplate per kW of the array's peak | 0.96 kW | 0.93 kW |
| Mean lye temperature while running | 69 °C | 63 °C |
| Minimum load | 31% of nameplate | 2% |
| Energy below minimum load | 6.1% of the year | 0.0% |
| Hours a year | 3,100 | 3,900 |
| Refurbished (at 10% voltage rise) | every 6.3 years | every 12.5 years |
| Voltage rise when refurbished | 130 mV | 121 mV |
| Stack energy, new → worn | 50.6 → 54.1 kWh/kg | 48.2 → 50.9 kWh/kg |

Three things the flat assumptions hid:

- **Direct coupling loses about 1%, not 5%, when the string matches the stack**, because the stack's voltage falls with current much as the array's maximum-power voltage falls with light. The match is one-sided: a cell too few per module costs 0.8%; a cell too many costs 2.1%, and two cost 8.7%, because the string can no longer reach the stack's voltage. Design a cell low. Re-matching the strings as the stack wears gains under 1% once refurbishment holds wear under 10%, so the design keeps one match for life.
- **Part load pays for the cold start.** Most of the day runs below nameplate current at lower voltage, which offsets the morning hours at 30–50 °C and the wear: a new stack averages 48.2 kWh/kg over the year against 48.7 at its nameplate point.
- **A pressurized stack is the wrong tool on sunlight.** At 30 bar gas crossover sets its minimum load at 31%, it loses 6.1% of the year below that, and unprotected nightly discharge wears out its electrodes every 6.3 years: 59.3 kWh/kg against 51.5.

## What matters

Hydrogen at Mejillones with PV at $175/kWp (the buildable array), lean stack, one change at a time:

| Change | $/kW | kWh/kg | H₂ $/kg | vs lean |
|---|---|---|---|---|
| Lean design | 56 | 51.5 | 0.72 | — |
| Bare nickel electrodes (no activation) | 49 | 62.3 | 0.85 | +17.8% |
| Zirfon separator at $200/m², mixed lye | 93 | 50.4 | 0.79 | +9.3% |
| PPS cloth with mixed lye (one loop) | 53 | 53.1 | 0.73 | +1.7% |
| No night-time protection | 57 | 51.6 | 0.72 | +0.3% |
| Strings re-matched as the stack wears | 56 | 51.4 | 0.72 | +0.2% |
| Never refurbished (one stack for 25 years) | 52 | 53.2 | 0.73 | +1.1% |
| Hour wear ×3 (6 µV/h) | 65 | 52.0 | 0.75 | +3.3% |
| DC-DC converter instead of direct coupling | 103 | 51.8 | 0.85 | +17.3% |
| Rectifier instead of direct coupling | 205 | 52.8 | 1.10 | +52.8% |
| Uninsulated stack | 56 | 53.3 | 0.74 | +2.6% |
| Shunt currents ×3 | 56 | 53.9 | 0.75 | +3.8% |
| Gas crossover ×4 | 56 | 51.5 | 0.72 | +0.1% |
| Cell resistance: gap term ×2 | 55 | 53.6 | 0.75 | +4.0% |
| Manufacturing factors ×2 | 87 | 51.5 | 0.79 | +9.8% |
| Balance-of-plant steel ×3 | 90 | 51.5 | 0.80 | +10.9% |
| Install factor 1.5 | 73 | 51.5 | 0.76 | +5.4% |
| Current density 0.3 A/cm² | 80 | 49.5 | 0.74 | +2.2% |
| Current density 1.0 A/cm² | 46 | 55.1 | 0.75 | +3.9% |
| All of the pessimistic ones together | 189 | 69.5 | 1.36 | +89.1% |
| Today's stack, direct-coupled and protected | 252 | 56.6 | 1.25 | +72.9% |

- **The design is robust to its physics and sensitive to its build cost.** Activation aside, no single physical uncertainty moves hydrogen by more than about a tenth; doubling the manufacturing factors or tripling the balance of plant moves it as much as any of them.
- **Activation is worth paying for; premium separators are not.** Bare nickel costs 0.4 V. A Zirfon separator at its quoted price would be the largest line of the stack; PPS cloth, as Chinese stacks use, with separate lye cycles to hold gas crossover down, costs a little voltage and far less money.
- **Direct coupling is the largest single saving**: a rectifier adds about half to the cost of hydrogen, more than any other single change in the table.
- **Night-time protection is cheap insurance.** As modelled, wear only costs voltage and earlier refurbishments, so going without looks affordable; the experiments it rests on also report electrodes failing outright and nickel plating dissolving at 8–82 µm a decade, which the model does not price.
- **A Chinese stack with its rectifier removed is a usable first step**: direct-coupled and protected, today's hardware already beats $2/kg on the buildable array.

## The road to $0.10/kg

Hydrogen holds 39.4 kWh/kg, sunlight is free, and water is 9 kg per kg. Everything else in the price is a collector, a cell and the cost of the money that built them. For $0.10/kg the whole plant may cost about $11 per m² of module at 8% over 25 years, and $36 at 2% over 40; the lean array costs $32 per m² and its raw materials $13. Each row below questions one constraint and keeps the ones above it.

| Step | Array $/kWp | Stack $/kW | kWh/kg | PV + stack $/kg | H₂ $/kg |
|---|---|---|---|---|---|
| Buildable array, lean stack, Mejillones, capital at 8% over 25 years | 175 | 56 | 51.5 | 0.57 + 0.14 | **0.74** |
| Lean array | 131 | 56 | 51.5 | 0.45 + 0.14 | **0.62** |
| The best site | 131 | 56 | 51.5 | 0.38 + 0.13 | **0.54** |
| Capital at 4% | 131 | 58 | 51.5 | 0.29 + 0.10 | **0.42** |
| A 40-year plant, modules losing 0.3% a year | 131 | 62 | 51.6 | 0.25 + 0.09 | **0.37** |
| Water at desalination cost; stack upkeep 0.5% a year | 131 | 62 | 51.6 | 0.25 + 0.07 | **0.32** |
| Array: no back glass, no insurance, no AC loads, 3% soft costs | 112 | 62 | 51.6 | 0.21 + 0.07 | **0.29** |
| Stack: auxiliaries 0.3 kWh/kg and $3/kW, install factor 1.05 | 112 | 53 | 50.9 | 0.21 + 0.06 | **0.28** |
| 30% tandem modules, 1 g/W silicon, no silver, 1.6 mm glass | 78 | 46 | 52.6 | 0.17 + 0.06 | **0.23** |
| Stack at 1.5× its materials, bubble-free zero-gap cells | 78 | 36 | 49.6 | 0.16 + 0.04 | **0.20** |
| Array at 1.5× its materials | 51 | 33 | 50.9 | 0.10 + 0.04 | **0.14** |
| Array at its materials | 34 | 33 | 50.9 | 0.08 + 0.04 | **0.12** |
| Capital at 2% | 34 | 35 | 50.9 | 0.06 + 0.03 | **0.10** |

The best site is Salar de Uyuni, Potosí, Bolivia (2,180 kWh per kWp a year at the bus). At the thermodynamic limit (every kWh into hydrogen's heating value, a free stack) the same array would make hydrogen at $0.055/kg.

What the ladder says:

- **Physics allows $0.10/kg; nothing else does yet.** The floor is about five cents. The last rows need an array at the price of its glass, silicon, steel and copper, and money at 2%.
- **The cost of money is the largest single constraint, and it is not physics.** From 8% to 4% is worth as much as the whole electrolyzer costs. A plant that builds its own arrays out of its own output pays its own growth rate, not a bank's.
- **The electrolyzer is nearly finished.** After the first row the stack never exceeds $0.14/kg. Its remaining job is to stay cheap while giving up nothing in energy: every kWh/kg is 2% more array.
- **Efficiency is worth less than it looks.** Running the cells slower to save energy never pays on this ladder, because the stack it adds costs more than the array it saves.
- **Plant life and site are free levers.** A 40-year plant and the best desert together are worth as much as the lean array.
- **Three things on the ladder are engineering bets, not deletions:** 30% tandem modules at silicon's cost, cells without bubble resistance, and factories that add only half again to their materials.

**Selling the oxygen.** The ladder counts hydrogen alone. Oxygen comes off at 7.9 kg per kg of hydrogen. At the $0.05/kg the simulator pays for it that is $0.40 per kg of hydrogen; at $0.02, the low end of its price band, $0.16. With oxygen sold at the market price hydrogen nets $0.10/kg from the row "Capital at 4%" ($0.42 − $0.40), and with oxygen at the low price from the row "30% tandem modules, 1 g/W silicon, no silver, 1.6 mm glass". This is real revenue with three limits:

- **It needs a buyer at the fence.** Oxygen is cheap to make and dear to move; the price holds for a smelter, steelworks or water works beside the plant, not for a desert plant with none.
- **It does not scale with hydrogen.** The world uses about 300 Mt of oxygen a year, the oxygen of 38 Mt of hydrogen; past that the price falls toward nothing.
- **Cheap power cheapens the competition.** An air separation plant on the same array makes oxygen for well under today's price, so the low end of the band is the safer number.

The stack delivers its oxygen wet at atmospheric pressure; drying and compressing it for a buyer is not in the stack's cost. The stack's waste heat (about 10 kWh per kg of hydrogen at 60–80 °C) has no market, but can heat a neighbouring unit.

Not on the ladder, and each could change it: hydrogen from rock (iron-bearing rock reducing water underground, with no collector at all), and light-driven cells without wiring, which today convert about a tenth of what PV and a stack do.

## Abundance scoreboard

`abundanceScoreboard` (sizeMultiple 100, best site). Today = default config. Frontier = PV capex and floor ÷10, idiot-index target 1.5 with `Bom.floors()`, every other design at its lean preset. Cell: status, cost ÷ price ($/kg).

| Scenario | Hydrogen (106 Mt, $2.00) | Ammonia (200 Mt, $0.45) | Ethylene (157 Mt, $0.80) | Diesel (1.36 Gt, $0.90) |
|---|---|---|---|---|
| Today, recipe | blocked 2.91× ($5.82: energy 3.48, electrolyzer 2.46) | blocked 3.25× ($1.46) | blocked 1.97× ($1.58) | blocked 1.63× ($1.47) |
| Today, lean electrolyzer only | blocked 1.71× ($3.41: energy 3.34, electrolyzer 0.18) | blocked 2.59× ($1.17) | blocked 1.97× | blocked 1.63× |
| Frontier, every lean design except this | abundant 0.18× ($0.363; electrolyzer 0.099) | abundant 0.15× ($0.065) | abundant 0.31× ($0.251) | abundant 0.26× ($0.234) |
| Frontier, today's electrolyzer design | abundant 0.25× ($0.507) | abundant 0.19× ($0.085) | abundant 0.39× ($0.310) | abundant 0.35× ($0.311) |
| Frontier, every lean design | abundant **0.15×** ($0.309) | abundant **0.13×** ($0.060) | abundant **0.30×** ($0.237) | abundant **0.22×** ($0.202) |

At today's PV the lean stack removes the electrolyzer as a cost item, but every H₂ product stays blocked by energy: the PV price is the remaining problem. At the frontier every H₂ product is abundant whichever electrolyzer is used, because the idiot-index squeeze already caps the recipe stack; the lean design still takes 6–15% off their cost. Today's design costs more than the recipe there: squeezed, both sit near their materials, and the recipe stack also gets the engine's 0.85 scale law at the 100× plant, while a design is priced flat per kW. The other equipment that blocked H₂ products after the electrolyzer (Haber-Bosch loop and ASU, DRI shaft, pellet plant, DAC, synthesis reactors, urea) has its own design under `docs/designs/`.

## Architecture

1. **Stack** — bipolar filter-press, ~250 cells × 2.5 m² active (~6.8 MW at 0.6 A/cm²), atmospheric.
   - Bipolar plates: 1.0 mm stamped carbon steel, 50 µm Ni plating both faces. Carbon steel cracks in hot caustic above about 65–80 °C if the plating is breached, which is one reason the lye runs at 63 °C on average and not hotter.
   - Electrodes: Ni expanded mesh, ~0.35 kg/m² each, with a Raney-type coating.
   - Separator: PPS cloth at an assumed $8/m² (no public price); Zirfon-type at ~$200/m² as the low-crossover alternative.
   - Frames/gaskets: EPDM or PP; end plates 50 mm steel with tie rods.
2. **Lye loops** — 30 wt% KOH, separate circuits for the hydrogen and oxygen sides, each with its gas–lye separator above the stack so circulation needs little or no pumping; equalizing line for concentration; demister and water wash on H₂; a condenser returns the water the gases carry off.
3. **Power** — PV strings wired straight to stack groups (no inverter, no rectifier): 23.0 cells in series per 600 W module, so a 250-cell stack hangs on strings of 11 modules, well under 1,500 V. The match is fixed for the stack's life; contactors switch stack groups with the sun.
4. **Night** — a small battery holds about 1 mA/cm² through every cell at ~1.3 V so the cathodes stay reduced; sacrificial zinc on the plates is the alternative under test.
5. **Safety** — O₂ purity monitored with a hard trip at 2% H₂ in O₂; atmospheric operation and separate lye cycles keep the trip point at 2% of nameplate.
6. **Purification** — deoxidizer (burns about 0.5% of the hydrogen) and adsorption dryer; feedwater to < 1 µS/cm.

## Bill of materials (lean design, per kW)

| Part | Material | kg/kW | Materials $/kW | Mfg × | $/kW |
|---|---|---|---|---|---|
| BoP vessels, piping, skid | steel | 4.0 | 2.60 | 3 | 7.80 |
| Install (×1.15) | — | — | — | — | 6.75 |
| Water treatment, gas drying, analysers, contactors | — | — | — | — | 6.00 |
| BoP stainless (lye/gas) | stainless steel | 0.80 | 1.60 | 3 | 4.80 |
| DC bus / coupling copper | copper | 0.30 | 2.74 | 1.5 | 4.11 |
| Plate Ni plating | nickel | 0.11 | 1.86 | 2 | 3.73 |
| Shutdown protection | — | — | — | — | 2.88 |
| Stack refurbishments (present value) | — | — | — | — | 3.99 |
| Electrodes (Ni mesh) | nickel | 0.065 | 1.09 | 2.5 | 2.71 |
| Foundations | concrete | 15 | 1.50 | 1.5 | 2.25 |
| Separate lye cycles | — | — | — | — | 2.00 |
| Electrode activation | — | — | — | — | 1.85 |
| BoP pumps, instruments (Cu) | copper | 0.050 | 0.46 | 3 | 1.37 |
| Bipolar plates | steel | 0.98 | 0.64 | 2 | 1.27 |
| KOH fill | — | — | — | — | 1.00 |
| Separator (purchased) | — | — | — | — | 1.00 |
| BoP polymer | polymer | 0.30 | 0.33 | 3 | 0.99 |
| End plates + tie rods | steel | 0.45 | 0.29 | 2 | 0.58 |
| Assembly labour | — | — | — | — | 0.47 |
| Gaskets / frames | polymer | 0.050 | 0.05 | 3 | 0.16 |
| **Total installed** | | | **13.4 (materials incl. separator)** | | **55.7** |

Where today's $469/kW goes instead: rectifier ($120), pressurized BoP fabricated at 4× materials ($76), thick electrodes at 6× ($31), 2 mm plates at 5× ($13), assembly ~600 h/stack ($16), install 1.3×, and 3 refurbishments ($86 at present value). The cost-down path is, in order of size: **drop the rectifier → atmospheric BoP built like water-treatment skids → thin stamped plates and mesh electrodes made in-line → cheap separator → minimal civil works.**

## Test plan: one experiment per uncertain number

Each row names the model parameter it replaces. The first three stages are the $10k, $100k and $1M steps of the build-out.

| Stage | Rig | Measures | Model parameter | Pass |
|---|---|---|---|---|
| 1. Single cell, ~$10k | 100 cm² zero-gap cell, PPS cloth and Zirfon, bare and coated nickel, 30% KOH, heated bath, programmable supply replaying solar days | Voltage vs current at 30–80 °C | `electrodeTypes`, `gapOhmCm2`, `activationEaJPerMol` | Coated: ≤ 1.85 V at 0.6 A/cm², 80 °C |
| | | H₂ in O₂ vs current, mixed and separate lye, both separators | `crossoverACm2`, `crossoverFactor`, `separatedLyeFactor` | < 2% down to 0.03 A/cm² with PPS and separate lye |
| | | Voltage after 500 simulated nights, with and without the hold current; nickel in the lye | `shutdownProtections` | Protected: < 10 µV per cycle |
| | One 600 W module on a 23-cell short stack | Share of the module's maximum power taken over real days | `solarYear` capture | ≥ 97% matched; the one-cell-too-many cliff as predicted |
| 2. Short stack on PV, ~$100k | 30–50 kW, 0.25 m² cells, two lye loops with separators above the stack, strings of real modules, night-hold battery | kWh/kg over months incl. warm-up; lye temperature through the day | `heatCapacityKJPerKPerKW`, `heatLossWPerKPerKW`, evaporative cooling | Within 5% of the model at the site |
| | | Current efficiency vs load | `shuntACm2` | ≥ 97% at nameplate |
| | | 300 real sun-days of start-stop | `wearMicroVPerHour`, cycle wear | On the model's line |
| | | Built cost per kW, part by part | `manufacturing`, `bop` | Path to ≤ $150/kW at this scale |
| 3. Full-size cells, ~$1M | 50 cells × 2.5 m² from a pilot press, in-line plating and coating, feeding a downstream ammonia skid | Plate yield, coating life, real balance-of-plant mass | `plateThicknessMm`, `nickelPlatingUm`, `bop` | ≤ $100/kW built; plate yield > 98% |
| 4. Pilot plant | 1 MW on ~1.3 MWp of trackers at a sunbelt site | Hydrogen cost at the site | everything | Within 15% of `lcoh()` |
| 5. Product | Plate and electrode line, standard 5 MW skid, DC string kit | — | — | Installed ≤ $60/kW |

A parallel, cheaper branch: buy one Chinese pressurized stack, remove the rectifier, couple it directly and hold it at night. The model says that alone makes hydrogen below $2/kg on the buildable array, and it tests direct coupling and protection on hardware that already exists.

## Risks and open questions

- **Start-stop durability is the scientific risk.** The model prices wear as voltage; the literature also reports coatings lost and electrodes failing after thousands of unprotected cycles, and accelerated tests on Raney nickel that doubled its overpotential in 33 harsh cycles. Whether a 1 mA/cm² hold, or zinc on the plates, really carries a coated cathode through 9,000 nights is unmeasured.
- **PPS cloth's price and its crossover** are this model's assumptions ($8/m², three times Zirfon's gas passage, cut to 6% by separate lye cycles). If cheap cloth needs a mixed loop, its minimum load is 25% and it loses its advantage.
- **The cells-per-module match is unforgiving on the high side.** Soiled or shaded strings sit at lower voltage and behave like a stack with too many cells. Stage 1 measures the cliff; the fallback is a DC-DC stage at a known cost.
- **Shunt currents** are taken at 1.3% of nameplate current; an industrial pressurized stack loses 11% of its power to them. Long, narrow lye channels are the design answer and stage 2 measures it.
- **Cell resistance beyond the separator** (0.17 Ω·cm² here) spans 0.1–0.6 in published cells and depends on how well the electrodes sit on the cloth.
- **Carbon steel in hot caustic.** Plated carbon-steel plates are standard but crack if the plating fails at temperature; the 50 µm plating and the modest lye temperature are the margin.
- **Not modelled:** bubble coverage at high current density, lye concentration drift between the two loops, KOH carbonation from air, stack-to-stack mismatch in a group, freezing nights, and replacing the night-time battery. The year table is run at the 24° reference site, not at each plant's site. `design()` and the simulator factors use the 24° reference site; `lcoh()` runs the year at the plant's own site and sizes the stack for the array's best half hour, with no clipping. The generic site yields carry PVGIS's 14% system loss; a designed DC array replaces it with its own losses.

## Engine changes recommended (open)

None: the engine reads every key this design returns.
