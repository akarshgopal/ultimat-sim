// Checked numbers in fischer-tropsch.md (scripts/doc-facts.cjs).
const D = require('../../engine/designs/fischer-tropsch.js');

const FT = 'fischer-tropsch';
const lean = D.PRESETS.lean.params;
const RECYCLE = D.SCOREBOARD_CHOICE.values;
const NAPHTHA = require('../../data/markets.js').MARKETS.naphtha;
const MARKETS = { iea: NAPHTHA.worldDemandTPerYear, press: 203e6 };
const pinned = (share, demand) => ({ base: 'frontier', ds: { [FT]: { preset: 'lean', overrides: { naphthaRecycle: share } } }, markets: { naphtha: { worldDemandTPerYear: demand } } });

const scenarios = {
  frontier: { base: 'frontier' },
  frontierRecipe: { base: 'frontier', ds: { [FT]: null } },
  frontierPress: { base: 'frontier', markets: { naphtha: { worldDemandTPerYear: MARKETS.press } } },
  frontierBaseload: { base: 'frontier', ds: { [FT]: { preset: 'lean', overrides: { operation: 'baseload' } } } },
  todayLean: { base: 'today', ds: { [FT]: { preset: 'lean', overrides: {} } } },
  todayLeanBaseload: { base: 'today', ds: { [FT]: { preset: 'lean', overrides: { operation: 'baseload' } } } },
};
for (const share of RECYCLE) for (const [m, demand] of Object.entries(MARKETS)) scenarios[`r${share}-${m}`] = pinned(share, demand);

function facts({ board, fmt }) {
  const L = D.design(lean);
  const T = D.design(D.PRESETS.today.params);
  const H2_30 = D.design({ ...lean, h2SupplyBar: 30 });
  const part = (d, prefix) => {
    const p = d.parts.find(x => x.part.startsWith(prefix));
    if (!p) throw new Error(`no part ${prefix}`);
    return p;
  };
  const diesel = name => board(name).row('diesel');
  const cost = name => diesel(name).lcopUsdPerKg;
  const share = name => diesel(name).designChoice.naphthaRecycle;
  // Sun-following against firmed: within 2% is a tie.
  const verdict = (sun, firmed) => (cost(sun) < 0.98 * cost(firmed) ? 'wins' : cost(sun) > 1.02 * cost(firmed) ? 'loses' : 'ties');
  const alpha = D.sweep(lean, 'asfAlpha', [0.86, 0.9, 0.93]);
  const lights30 = D.design({ ...lean, lightsReformed: 0.3 });
  const halfLifeD = D.design({ ...lean, catalystLifeYears: L.params.catalystLifeYears / 2 });
  const worldDieselT = diesel('frontier').worldDemandT;
  const presetNaphthaMt = worldDieselT * L.naphthaKgPerKg / 1e6;
  const naphthaRow = s => [`| ${s === 0.6 ? '**60% (lean preset)**' : `${fmt(s * 100, 0)}%${s === 0 ? ' (sell it all)' : s === 1 ? ' (diesel only)' : ''}`} | ${s === 0.6 ? '**{}**' : '{}'} | ${s === 0.6 ? '**{}**' : '{}'} |`, fmt(cost(`r${s}-iea`), 3), fmt(cost(`r${s}-press`), 3)];
  return [
    ['**Lean design:** {}% carbon efficiency. {}% of the naphtha is steam-reformed back to syngas, so {}% of what it sells is diesel.', fmt.pct(L.carbonEfficiency), fmt(lean.naphthaRecycle * 100, 0), fmt.pct(L.dieselShare)],
    ['  - {} kg of naphtha comes with it;', fmt(L.naphthaKgPerKg, 2)],
    ['  - ${} per kg/day installed at {} t/day ({}× the recipe scaled there, ${} with catalyst replacements);', fmt(L.installedUsdPerKgDay, 0), fmt(L.scaleKgPerDay / 1000, 0), fmt(L.vsRecipe.capexFactor, 2), fmt(L.capexUsdPerKgDay, 0)],
    ['  - {} kWh;', fmt(L.kWhPerKg, 1)],
    ['  - {} kg H₂ and {} kg CO₂, against the recipe\'s {} and {}.', fmt(L.feed.h2KgPerKg, 3), fmt(L.feed.co2KgPerKg, 2), fmt(L.feed.recipeH2KgPerKg, 3), fmt(L.feed.recipeCo2KgPerKg, 2)],
    ['a fired furnace burns {}% of the carbon, for {}% carbon efficiency; all its naphtha is sold; {}× the recipe\'s capex.', fmt.pct(T.loop.burnedC, 0), fmt.pct(T.carbonEfficiency, 0), fmt(T.vsRecipe.capexFactor, 1)],
    ['**Frontier diesel:** ${}/kg on the abundance scoreboard, {}% against the same frontier with the recipe\'s FT unit (${}).', fmt(cost('frontier'), 3), fmt.signed((cost('frontier') / cost('frontierRecipe') - 1) * 100), fmt(cost('frontierRecipe'), 3)],
    ['At the IEA\'s {} Mt market it picks {}%; at the {} Mt trade-press figure, {}%.', fmt(MARKETS.iea / 1e6, 0), fmt(share('frontier') * 100, 0), fmt(MARKETS.press / 1e6, 0), fmt(share('frontierPress') * 100, 0)],
    [`- **Sun-following ${verdict('frontier', 'frontierBaseload')} at the frontier and ${verdict('todayLean', 'todayLeanBaseload')} at today's PV** against the same loop firmed by storage: frontier diesel $` + '{}/kg sun-following against ${} firmed; at today\'s PV ${} against ${}.', fmt(cost('frontier'), 3), fmt(cost('frontierBaseload'), 3), fmt(cost('todayLean'), 2), fmt(cost('todayLeanBaseload'), 2)],

    ['| Carbon efficiency | {}% (purge {}%, furnace {}%) | {}% (purge {}%) |', fmt.pct(T.carbonEfficiency), fmt.pct(T.loop.purgedC), fmt.pct(T.loop.burnedC), fmt.pct(L.carbonEfficiency), fmt.pct(L.loop.purgedC)],
    ['| Diesel share of liquids sold | {}% | {}% |', fmt.pct(T.dieselShare), fmt.pct(L.dieselShare)],
    ['| Naphtha per kg diesel | {} kg | {} kg |', fmt(T.naphthaKgPerKg, 2), fmt(L.naphthaKgPerKg, 2)],
    ['| Feed per kg diesel | {} kg H₂, {} kg CO₂ | {} kg H₂, {} kg CO₂ |', fmt(T.feed.h2KgPerKg, 3), fmt(T.feed.co2KgPerKg, 2), fmt(L.feed.h2KgPerKg, 3), fmt(L.feed.co2KgPerKg, 2)],
    ['| Installed | ${} per kg/day | ${} per kg/day |', fmt(T.installedUsdPerKgDay, 0), fmt(L.installedUsdPerKgDay, 0)],
    ['| + catalyst replacements (PV) | ${} | ${} |', fmt(T.catalystReplacementPvUsdPerKgDay, 0), fmt(L.catalystReplacementPvUsdPerKgDay, 0)],
    ['| vs recipe at this scale (${}) | ×{} | ×{} |', fmt(L.recipe.atScale.usdPerKgDay, 0), fmt(T.vsRecipe.capexFactor, 2), fmt(L.vsRecipe.capexFactor, 2)],
    ['| Raw materials | ${} per kg/day | ${} per kg/day |', fmt(T.materialsUsdPerKgDay, 1), fmt(L.materialsUsdPerKgDay, 1)],
    ['| Idiot index | {}× | {}× |', fmt(T.idiotIndex, 0), fmt(L.idiotIndex, 1)],
    ['| Energy | {} kWh/kg | {} kWh/kg |', fmt(T.kWhPerKg, 2), fmt(L.kWhPerKg, 2)],

    ['| RWGS and pre-reformer heat (electric) | {} |', fmt(L.kWhParts.rwgsHeat, 2)],
    ['| H₂ compression from {} bar | {} |', fmt(L.params.h2SupplyBar, 2), fmt(L.kWhParts.h2Compression, 2)],
    ['| CO₂ compression from {} bar (DAC) | {} |', fmt(L.params.co2SupplyBar, 2), fmt(L.kWhParts.co2Compression, 2)],
    ['| Recycle | {} |', fmt(L.kWhParts.recycle, 2)],
    ['| Pumps, fans, workup | {} |', fmt(L.kWhParts.other, 2)],
    ['| Standby | {} |', fmt(L.kWhParts.standby, 2)],
    ['| Steam turbine | {} |', fmt(L.kWhParts.steamTurbine, 2)],
    ['| **Net** | **{}** ({} with a 30 bar H₂ supply) |', fmt(L.kWhPerKg, 2), fmt(H2_30.kWhPerKg, 2)],

    ['| FT catalyst charge (20% Co, 0.05% Pt / Al₂O₃) | {} | {} |', fmt(part(L, 'FT catalyst charge').usd, 1), fmt(part(L, 'FT catalyst charge').usdMaterials, 2)],
    ['| H₂ feed compressor | {} | {} |', fmt(part(L, 'H₂ feed compressor').usd, 1), fmt(part(L, 'H₂ feed compressor').usdMaterials, 2)],
    ['| Heater power supply | {} |', fmt(part(L, 'Heater power supply').usd, 1)],
    ['| RWGS tubes, alloy 800H (Ni share) | {} | {} |', fmt(part(L, 'RWGS tubes, alloy 800H (Ni').usd, 1), fmt(part(L, 'RWGS tubes, alloy 800H (Ni').usdMaterials, 2)],

    ...RECYCLE.map(naphthaRow),
    ['the market size in `data/markets.js` (the IEA\'s, so {}%)', fmt(share('frontier') * 100, 0)],

    ['α 0.86 → 0.90 → 0.93 moves installed cost ${} → ${} → ${} per kg/day and energy {} → {} → {} kWh/kg.', ...alpha.map(a => fmt(a.installedUsdPerKgDay, 0)), ...alpha.map(a => fmt(a.kWhPerKg, 1))],
    ['Replacements are already {}% of the lean capex; halving the life adds ${} per kg/day.', fmt.pct(L.catalystReplacementPvUsdPerKgDay / L.capexUsdPerKgDay, 0), fmt(halfLifeD.capexUsdPerKgDay - L.capexUsdPerKgDay, 0)],
    ['| Catalyst | Co LTFT ≥ 3 years at daily cycling (model: 0.75 × 4 years) | Replacements are {}% of the lean capex (capitalized) |', fmt.pct(L.catalystReplacementPvUsdPerKgDay / L.capexUsdPerKgDay, 0)],
    ['If α drifts from 0.90 to 0.86, installed cost per kg of diesel rises {}% and energy {}%.', fmt.pct(alpha[0].installedUsdPerKgDay / alpha[1].installedUsdPerKgDay - 1, 0), fmt.pct(alpha[0].kWhPerKg / alpha[1].kWhPerKg - 1, 0)],
    ['At 30%, carbon efficiency falls from {}% to {}%', fmt.pct(L.carbonEfficiency), fmt.pct(lights30.carbonEfficiency)],
    ['The preset sells ~{} Mt of naphtha at world diesel scale', fmt(presetNaphthaMt, 0)],
  ];
}

module.exports = { scenarios, facts };
