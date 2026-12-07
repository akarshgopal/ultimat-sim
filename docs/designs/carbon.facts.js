// Checked numbers in carbon.md (scripts/doc-facts.cjs).
const D = require('../../engine/designs/carbon.js');

const K = 'carbon';
const scenarios = {
  today: { base: 'today' },
  todayLean: { base: 'today', ds: { [K]: { preset: 'lean', overrides: {} } } },
  frontierToday: { base: 'frontier', ds: { [K]: { preset: 'today', overrides: {} } } },
  frontier: { base: 'frontier' },
};

const TODAY_PRICES = { usdPerKWh: 0.03 };
const FRONTIER_PRICES = { usdPerKWh: 0.008, co2UsdPerKg: 0.016 };

function facts({ board, fmt }) {
  const T = D.design(D.PRESETS.today.params);
  const L = D.design(D.PRESETS.lean.params);
  const row = (name, key) => {
    // A laddered market (titanium) has one row per buyer tier, all the same plant: take the first.
    const rows = board(name).rows;
    const r = rows.find(x => x.key === key) || rows.find(x => x.product === key);
    if (!r) throw new Error(`no ${key} row in ${name}`);
    return r;
  };
  const usd = (name, key, digits = 2) => fmt(row(name, key).lcopUsdPerKg, digits);
  const gross = name => fmt(row(name, 'carbon').costItems.reduce((t, i) => t + i.usdPerKg, 0), 2);
  const bom = (d, part) => d.bom.find(x => x.part.startsWith(part));
  const tr = D.routes(D.PRESETS.today.params, TODAY_PRICES);
  const lr = D.routes(D.PRESETS.lean.params, FRONTIER_PRICES);
  const routeRow = (label, i) => [`| ${label} | {} | {} | {} | \${} | \${} |`, fmt(lr[i].floorKWhPerKg, 1), fmt(tr[i].kWhPerKg, 1), fmt(lr[i].kWhPerKg, 1), fmt(tr[i].usdPerKg, 2), fmt(lr[i].usdPerKg, 3)];
  const leanAt = patch => D.optimizeCurrentDensity(patch, FRONTIER_PRICES);
  const fixed = patch => D.routes(patch, FRONTIER_PRICES)[0];
  const measured = j => D.design({ ...D.PRESETS.today.params, currentDensityAPerCm2: j }).cellKWhPerKg;
  const h = d => d.heat;

  return [
    ['Four electrons per carbon atom is {} kAh per kg', fmt(D.KAH_PER_KG, 2)],
    ['| Direct: CO₂ → C + O₂ | {} V | {} kWh/kg | none | 1 |', fmt(D.E_REV_V, 2), fmt(lr[0].floorKWhPerKg, 1)],
    ['| Bosch: CO₂ + 2 H₂ → C + 2 H₂O | 1.23 V in the water electrolyzer | {} kWh/kg | {} kg | 2 |', fmt(lr[1].floorKWhPerKg, 1), fmt(lr[1].hydrogenKgPerKg, 2)],
    ['| Methane detour: CO₂ → CH₄ → C | 1.23 V in the water electrolyzer | {} kWh/kg | {} kg | 3 |', fmt(lr[2].floorKWhPerKg, 1), fmt(lr[2].hydrogenKgPerKg, 2)],
    ['equilibrium converts only {}% of the CO₂ at {} °C', fmt.pct(lr[1].equilibriumConversion, 0), fmt(L.params.boschC, 0)],
    ['one kg of iron for every {} kg of carbon', fmt(L.params.boschCarbonPerIronKg, 0)],

    ['| Reversible voltage | {} V | {} V |', fmt(D.E_REV_V, 2), fmt(D.E_REV_V, 2)],
    ['| Electrode overpotential | {} V | {} V |', fmt(T.params.overpotentialV, 2), fmt(L.params.overpotentialV, 2)],
    ['| Area resistance | {} Ω·cm² | {} Ω·cm² |', fmt(T.params.areaResistanceOhmCm2, 2), fmt(L.params.areaResistanceOhmCm2, 1)],
    ['| Current density | {} A/cm² | {} A/cm² |', fmt(T.params.currentDensityAPerCm2, 1), fmt(L.params.currentDensityAPerCm2, 1)],
    ['| **Cell voltage** | **{} V** | **{} V** |', fmt(T.cellVoltage, 2), fmt(L.cellVoltage, 2)],
    ['| Faradaic efficiency to carbon | {}% | {}% |', fmt.pct(T.params.faradaicEfficiency, 0), fmt.pct(L.params.faradaicEfficiency, 0)],
    ['| Cell electricity | {} kWh/kg | {} kWh/kg |', fmt(T.cellKWhPerKg, 1), fmt(L.cellKWhPerKg, 1)],
    ['| Blower, harvest, wash, dry | {} kWh/kg | {} kWh/kg |', fmt(T.params.auxKWhPerKg, 1), fmt(L.params.auxKWhPerKg, 1)],
    ['| **Total** | **{} kWh/kg** | **{} kWh/kg** ({}× recipe) |', fmt(T.kWhPerKg, 1), fmt(L.kWhPerKg, 1), fmt(L.vsRecipe.energyFactor, 2)],
    ['| Share of the {} kWh/kg floor | {}% | {}% |', fmt(T.thermodynamicKWhPerKg, 1), fmt.pct(T.electricalEfficiency, 0), fmt.pct(L.electricalEfficiency, 0)],
    ['| Carbon per m² of cathode | {} kg/day | {} kg/day |', fmt(T.kgPerM2Day, 1), fmt(L.kgPerM2Day, 1)],
    ['reproduces the measured {} to {} kWh/kg between 0.05 and 0.3 A/cm²', fmt(measured(0.05), 1), fmt(measured(0.3), 1)],

    ['thermoneutral voltage is {} V', fmt(D.E_TN_V, 2)],
    ['| Heat from the cell\'s own losses | {} | {} |', fmt(h(T).sourceKWh, 2), fmt(h(L).sourceKWh, 2)],
    ['| Heating the CO₂ feed, net of exchange | {} | {} |', fmt(h(T).sensibleKWh, 2), fmt(h(L).sensibleKWh, 2)],
    ['| Wall loss | {} | {} |', fmt(h(T).shellKWh, 2), fmt(h(L).shellKWh, 2)],
    ['| Heat to reject | {} | {} |', fmt(h(T).rejectedKWh, 2), fmt(h(L).rejectedKWh, 2)],
    ['| Lowest self-heating current density | {} A/cm² | {} A/cm² |', fmt(T.minCurrentDensityAPerCm2, 2), fmt(L.minCurrentDensityAPerCm2, 2)],

    ['| Molten carbonate | {} kg | ${} | {} kg | ${} |', fmt(bom(T, 'Molten').kg, 1), fmt(bom(T, 'Molten').usd, 0), fmt(bom(L, 'Molten').kg, 1), fmt(bom(L, 'Molten').usd, 0)],
    ['| Anodes | {} kg | ${} | {} kg | ${} |', fmt(bom(T, 'Anodes').kg, 1), fmt(bom(T, 'Anodes').usd, 0), fmt(bom(L, 'Anodes').kg, 1), fmt(bom(L, 'Anodes').usd, 0)],
    ['| Cathodes, shell, lining, busbars | ${} | ${} |',
      fmt(['Cathodes', 'Vessel', 'Lining', 'Busbars'].reduce((t, p) => t + bom(T, p).usd, 0), 0),
      fmt(['Cathodes', 'Vessel', 'Lining', 'Busbars'].reduce((t, p) => t + bom(L, p).usd, 0), 0)],
    ['| Rectifier | ${} | ${} |', fmt(bom(T, 'Rectifier').usd, 0), fmt(bom(L, 'Rectifier').usd, 0)],
    ['| Carbon harvest, wash, dry; CO₂ feed | ${} | ${} |', fmt(bom(T, 'Carbon harvest').usd, 0), fmt(bom(L, 'Carbon harvest').usd, 0)],
    ['| **Installed, per kg carbon/day** | **${}** | **${}** ({}× recipe) |', fmt.int(T.installedUsdPerKgDay), fmt(L.installedUsdPerKgDay, 0), fmt(L.vsRecipe.capexFactor, 3)],
    ['| Raw materials | ${} | ${} |', fmt(T.materialsUsdPerKgDay, 0), fmt(L.materialsUsdPerKgDay, 0)],
    ['| Installed ÷ raw materials | {}× | {}× |', fmt(T.idiotIndex, 1), fmt(L.idiotIndex, 1)],
    ['| Melt lost with the carbon | {} kg/kg, ${}/kg C | {} kg/kg, ${}/kg C |', fmt(T.params.electrolyteLossKgPerKg, 2), fmt(T.electrolyteUsdPerKgC, 2), fmt(L.params.electrolyteLossKgPerKg, 3), fmt(L.electrolyteUsdPerKgC, 3)],
    ['| Anodes replaced | every {} years, ${}/kg C | every {} years, ${}/kg C |', fmt(T.params.anodeLifeYears, 0), fmt(T.anodeUsdPerKgC, 2), fmt(L.params.anodeLifeYears, 0), fmt(L.anodeUsdPerKgC, 3)],
    ['lithium carbonate at ${}/kg', fmt(14, 0)],
    ['{}% lithium carbonate, the rest strontium carbonate at ${}/kg', fmt.pct(L.params.lithiumCarbonateShare, 0), fmt(L.params.strontiumCarbonateUsdPerKg, 1)],

    ['| Heat held per m² of cathode | {} kJ/K | {} kJ/K |', fmt(T.night.kJPerKPerM2, 0), fmt(L.night.kJPerKPerM2, 0)],
    ['| Cooling over a {}-hour night | {} °C | {} °C |', fmt(L.params.nightHours, 0), fmt(T.night.dropC, 0), fmt(L.night.dropC, 0)],
    ['| Temperature at dawn (from {} °C) | {} °C | {} °C |', fmt(L.params.maxCellC, 0), fmt(T.night.dawnC, 0), fmt(L.night.dawnC, 0)],
    ['| Must stay above | {} °C | {} °C |', fmt(T.params.freezeC, 0), fmt(L.params.freezeC, 0)],

    routeRow('Direct cell', 0),
    routeRow('Bosch reactor', 1),
    routeRow('Methane detour', 2),
    ['power at ${}/kWh and CO₂ at ${}/kg; lean builds at ${}/kWh and CO₂ at ${}/kg', fmt(TODAY_PRICES.usdPerKWh, 2), fmt(0.05, 2), fmt(FRONTIER_PRICES.usdPerKWh, 3), fmt(FRONTIER_PRICES.co2UsdPerKg, 3)],
    ['recycles {} volumes of gas for each one converted', fmt(lr[1].recycleRatio, 1)],
    ['carbon that is {}% iron', fmt.pct(lr[1].ironInCarbon, 0)],

    ['| Area resistance stays at the measured {} Ω·cm² | ${} (at {} A/cm²) |', fmt(T.params.areaResistanceOhmCm2, 2), fmt(leanAt({ areaResistanceOhmCm2: T.params.areaResistanceOhmCm2 }).usdPerKg, 3), fmt(leanAt({ areaResistanceOhmCm2: T.params.areaResistanceOhmCm2 }).currentDensityAPerCm2, 2)],
    ['| Melt stays pure lithium carbonate | ${} |', fmt(fixed({ lithiumCarbonateShare: 1 }).usdPerKg, 3)],
    ['| Melt loss {} kg/kg | ${} |', fmt(0.01, 2), fmt(fixed({ electrolyteLossKgPerKg: 0.01 }).usdPerKg, 3)],
    ['| Melt loss ten times the target, {} kg/kg | ${} |', fmt(0.03, 2), fmt(fixed({ electrolyteLossKgPerKg: 0.03 }).usdPerKg, 3)],
    ['| Faradaic efficiency {}% | ${} |', fmt(75, 0), fmt(fixed({ faradaicEfficiency: 0.75 }).usdPerKg, 3)],
    ['against ${} for Bosch and ${} for the methane detour', fmt(lr[1].usdPerKg, 3), fmt(lr[2].usdPerKg, 3)],

    ['| Carbon, today\'s cell and today\'s solar | ${}/kg | {}× |', usd('today', 'carbon'), fmt(row('today', 'carbon').costRatio, 1)],
    ['| Carbon, lean cell on today\'s solar | ${}/kg | {}× |', usd('todayLean', 'carbon'), fmt(row('todayLean', 'carbon').costRatio, 2)],
    ['| Carbon, today\'s cell at the frontier | ${}/kg | {}× |', usd('frontierToday', 'carbon'), fmt(row('frontierToday', 'carbon').costRatio, 2)],
    ['| Carbon, frontier | ${}/kg | {}× |', usd('frontier', 'carbon', 3), fmt(row('frontier', 'carbon').costRatio, 2)],
    ['Without the oxygen credit the frontier carbon costs ${}/kg', gross('frontier')],
    ['Silicon metal at the frontier is ${}/kg and titanium ${}/kg', usd('frontier', 'silicon'), usd('frontier', 'titanium')],
    ['against a ${}/kg market', fmt(row('frontier', 'carbon').priceUsdPerKg, 2)],
  ];
}

module.exports = { scenarios, facts };
