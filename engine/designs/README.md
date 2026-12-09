# Unit designs

A design is a parametric, first-principles model of one piece of equipment that gates material
abundance: knobs → geometry → bill of materials at commodity prices × manufacturing factors →
installed $ per kg/day, kWh per kg, idiot index. The company simulator takes a design through
`config.designs.units`, which re-prices that unit's capex and energy in **every recipe flowsheet
that contains it** (other units are untouched):

```js
config.designs.units = {
  electrolyzer: { capexFactor: 0.03, energyFactor: 1.01 },
  ammonia: { capexFactor: 0.4, energyFactor: 0.9, flexible: true },
};
```

- `capexFactor` — designed installed capex ÷ the recipe's, per kg/day of the same product, both at the
  same plant size: `refMultiple` × the recipe pathway's `refOutputKgPerDay`, with the recipe scaled
  there the way the engine scales it (`config.scale`: exponent 0.85, floor 0.4).
- `refMultiple` — the plant size at which `capexFactor` and `materialsFactor` hold, as a multiple of
  the recipe pathway's reference output (`data/pathways.js` `refOutputKgPerDay`). Default
  `config.designs.refMultiple` (100: the plant the abundance scoreboard prices). Cost designs at the
  scoreboard plant unless the design is size-independent; then 1 (the unscaled recipe) is simplest.
- `scaleExponent` (0.2–1) — the design's own scale law around its reference size: installed $ per
  plant ∝ size^scaleExponent, i.e. $ per kg/day ∝ (size / ref)^(scaleExponent − 1), with no floor.
  Fit it from the model a decade either side of the reference size,
  `e = 1 + log10(c(10·ref) / c(ref/10)) / 2` (c = installed $ per kg/day), clamped to [0.2, 1].
  Numbered-up modules priced per unit of capacity (electrolyzer stacks, DAC contactors) return 1.
  Omitted: the engine's global law.
- `energyFactor` — designed kWh/kg ÷ the recipe's.
- `materialsFactor` — the design's raw-materials cost ÷ the recipe's capex, per kg/day. The
  idiot-index target squeezes a designed unit to its *own* materials × target (recipe units are
  squeezed to their cost class's floor); without it, a designed unit is not squeezed at all.
- `flexible` (optional) — `true`: the unit follows the sun (wide turndown, daily start/stop), so it is
  oversized for sun hours and needs no night-time firming; `false`: it must be firmed. Omitted: the
  default in `engine/utilization.js` (`flexibleUnits`).
- `thermal` (optional) — `true`: a firmed unit whose energy is really heat, so a heat store can carry
  it through the night where that is cheaper than a battery. How well a brick store fits the unit's
  temperature is in `engine/utilization.js` (`heatGrades`): the store returns hot gas, so a process
  that takes its heat at 900 °C uses less of the brick's swing and needs more brick per kWh.
  `false`: the unit's energy is not heat (a urea unit that recompresses its steam), so it rides the
  battery even if `utilization.thermalUnits` lists it.
- `steamShare` (optional, 0–1) — for a `thermal` unit: the share of its energy that is steam-grade heat,
  which a salt store can carry (default `heatGrades.<unit>.steamShare`, else 0).
- `storeShare` (optional, 0–1) — for a `thermal` unit: the share of its energy a heat store can deliver
  at all (default `heatGrades.<unit>.storeShare`, else 1). The rest is firmed by a battery: a clinker
  kiln's plasma-fired sintering zone, its mills and fans.
- `sunShare` (optional, `{ energy, capex }`, each 0–1) — for a steady unit with a section that runs in
  sun hours only into a silo (a cement calciner filling a hot-meal silo, a lime kiln held hot
  overnight): the shares of the unit's energy and cost that follow the sun. The engine sizes that
  share to the sun like a flexible unit and firms the rest.
- `minTurndown` (optional, 0–1) — for a firmed unit: the lowest fraction of full load it can hold
  through the night (default `utilization.baseloadMinTurndown`, 0.7). Each firmed block (battery,
  heat store) takes the energy-weighted mean of its units', so a smelter that can ride 30–100% power
  needs far less battery without loosening the heat-store block next to it.
- `heatFactor` (optional) — scales the pathway's purchased heat (`heatKWhPerKg`, DAC regeneration).
- `consumablesFactor` (optional) — scales the pathway's `consumables` feed (sorbent makeup).
- `feedFactors` (optional) — `{ <feed id>: factor }` scales (0 removes) any feed of the pathways that
  contain the unit, e.g. an inert-anode smelter `{ 'carbon-anode': 0 }`. A removed bought
  intermediate no longer blocks infinite-sources-only.
- `variableOmFactor` (optional) — scales the unit's own variable O&M (`node.variableOmUsdPerKg`).
- `inputFactors` (optional) — `{ <substance>: factor }`: the unit needs that much more of an input per kg
  of product than its recipe (a Fischer–Tropsch loop's real carbon efficiency: `{ H2: 1.03, CO2: 1.02 }`).
  `engine/company.js` `designedPathway` scales the input's supply chain upstream: a bought feed's kg per
  kg, or the unit that makes it (capex, kWh, variable O&M, its own feeds and co-products), and so on. The
  extra leaves the unit as a purge to flare, so every unit still balances; the plant design draws it.
- `outputFactors` (optional) — `{ <substance>: factor }` scales the unit's output streams by dominant
  substance (the FT loop's process water grows with the liquids it makes).
- `coproductOutputs` (optional) — `[{ id, product, label, substance, kgPerKg, usdPerKg }]`: streams the
  unit adds and sells per kg of the pathway's product (FT naphtha beside the diesel). Each gets a
  co-product sink and a sale; with a `product` market (`data/markets.js`; `coproductOnly: true` keeps it
  off the scoreboard) the scoreboard caps its credit at what that market can absorb. Only the extra
  input not leaving as these streams goes to the purge.

## Energy designs (`kind: 'energy'`)

The solar array (`solar-array.js`) re-prices the plant's solar supply instead of a flowsheet unit. It has
`units: []`, `simulatorOverride()` returns `{}`, its basis is per kWp, and it adds
`pvOverride(params) → { capexUsdPerKWp, materialsUsdPerKWp, fixedOmFracPerYear, landHaPerKWp, lifeYears, lines, array, lcoeRefYieldKWhPerKWpYear }`.
The store (`js/store.js` `toConfig`) puts these in `config.pv` when the design is in use: the installed
cost replaces the scenario's $/kWh lever, `materialsUsdPerKWp` and `lines` become the PV class's
idiot-index floor (static and live), and `array` (mounting, tilt, ground coverage, thermal and loss
factors) makes `engine/utilization.js` derive each site's typical days from its frozen fixed-mounting
yield (`arrayMonths`). `design()` returns `installedUsdPerKWp`, `materialsUsdPerKWp`, `yieldKWhPerKWpYear`
and `usdPerKWh` in place of the per-kg/day fields. Its `SCOREBOARD_CHOICE` (`{ key: 'mount', values, reset }`) makes the
mounting the abundance scoreboard's choice per material: the store adds each other mounting as
`config.pv.variants: [{ choice, pv, idiotIndex }]`, every recipe is ranked on each, and a row reports the
winner as `arrayChoice`. A mounting the user sets in the scenario stays fixed.

## Module contract (`engine/designs/<id>.js`)

UMD, zero dependencies beyond `data/bom.js` (commodity prices: `Bom.COMMODITIES[name].usdPerKg`)
and optionally `engine/utilization.js`. In the browser it registers itself on
`globalThis.FoundryDesigns[<id>]`; in Node it is `module.exports`.

```js
api = {
  id: 'haber-bosch',                    // also the file name
  name: 'Sun-tolerant ammonia loop',
  summary: 'one sentence',
  units: ['ammonia'],                   // flowsheet units (data/pathways.js node.unit) it replaces
  product: 'ammonia',                   // the units' product (data/markets.js id); "per kg/day" means of this product
  // Recipe basis the factors are relative to, keyed by unit: per kg/day (and kWh per kg) of `product`,
  // derived from data/pathways.js flowsheets. Node capexUsdPerKgDay / kWhPerKg are per kg of the
  // *pathway's* primary product: convert with the flowsheet's material edges where the two differ.
  RECIPE: { <unit>: { usdPerKgDay, kWhPerKg, pathwayId: 'green-ammonia' } },
  DEFAULTS,                             // every assumption, overridable, with sources/notes
  PRESETS: {                            // at least these two
    today: { label, params },           // what is built today (should land near RECIPE)
    lean: { label, params },            // the solar-matched, idiot-index-minimized target
  },
  CONTROLS: [                           // knobs the Designs view renders, keys into params
    { key, label, unit, min, max, step, hint },
    { key, label, options: [[value, text], ...] },
  ],
  design(params) => ({
    params,                             // merged with DEFAULTS
    installedUsdPerKgDay, materialsUsdPerKgDay, idiotIndex, kWhPerKg, flexible,
    basis: 'per kg NH₃/day',            // what the bom rows' kg and $ are per
    bom: [{ part, material, kg, usdMaterials, manufacturing, usd, note }], // sums to installed; material null for bought-in items (`parts` in this shape also accepted)
    kpis: [{ label, value, sub }],      // 3–6 headline numbers specific to this design (strings)
  }),
  // One entry per unit; the optional keys are those listed above.
  simulatorOverride(params) => ({ <unit>: { capexFactor, energyFactor, materialsFactor, refMultiple, scaleExponent, flexible?, thermal?, ... } }),
};
```

The app loads each module with a `<script>` tag in `index.html` (and ships it via `scripts/build.mjs`'s
`engine/designs` entry). The Designs view renders any registered design from these fields; a scenario's
active designs live in the URL as `ds={"<id>":{"preset":"lean","overrides":{}}}`, and the Abundance
view's frontier puts every registered design at its lean preset.

Every design ships with a doc (`docs/designs/<id>.md`: requirements, model results, architecture,
BOM, build plan, risks) whose numbers are checked facts: `docs/designs/<doc>.facts.js` gives each
model number as a phrase of the doc and the code that computes it (from the module, or from an abundance
scoreboard run through the app's store), `npm run docs:facts` rewrites them in the doc, and
`tests/doc-facts.test.js` fails when the code behind them changed or a doc no longer says them
(`scripts/doc-facts.cjs`). It also ships a behavioral test
(`tests/design-<id>.test.js`): the today preset lands near the recipe, the lean preset beats it, the
override moves the right pathways in `rankOpportunities` / `abundanceScoreboard` and leaves the rest
alone. `electrolyzer.js` is the worked example.
