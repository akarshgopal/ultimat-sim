// Checked numbers in electric-kiln.md (scripts/doc-facts.cjs).
const D = require('../../engine/designs/electric-kiln.js');

const K = 'electric-kiln';
const CHEAP_STORE = 85;
const STORE_USD_PER_KWH = require('../../engine/utilization.js').DEFAULTS.thermal.usdPerKWh;
const scenarios = {
  today: { base: 'today' },
  todayKilnToday: { base: 'today', ds: { [K]: { preset: 'today', overrides: {} } } },
  todayKilnLean: { base: 'today', ds: { [K]: { preset: 'lean', overrides: {} } } },
  // The heat store at the bottom of its makers' 2025 range (Brattle 2023: $85–210/kWh_th).
  todayKilnLeanCheapStore: { base: 'today', ds: { [K]: { preset: 'lean', overrides: {} } }, config: { utilization: { thermal: { usdPerKWh: CHEAP_STORE } } } },
};

function facts({ board, fmt }) {
  const T = D.design(D.PRESETS.today.params);
  const L = D.design(D.PRESETS.lean.params);
  const tier = (name, t) => {
    const r = board(name).rows.find(x => x.product === 'cement' && x.tier === t);
    if (!r) throw new Error(`no cement tier ${t}`);
    return r;
  };
  const india = name => tier(name, 'india-rest');
  const perT = name => fmt(india(name).lcopUsdPerKg * 1000, 0);
  const ratio = name => fmt(india(name).costRatio, 2);
  const status = name => india(name).status;
  const gj = mj => fmt(mj, 2);
  return [
    ['~${}/t in India and most of the world, ~${}/t bulk in China', fmt(india('today').priceUsdPerKg * 1000, 0), fmt(tier('today', 'china').priceUsdPerKg * 1000, 0)],
    ['A fuel-fired kiln heats and vents ~{} kg of combustion gas per kg of clinker', fmt(L.params.referenceExhaustKgPerKg, 1)],

    ['| Theoretical heat of clinker formation | {} | {} |', gj(T.balance.reactionMJ), gj(L.balance.reactionMJ)],
    ['| Clinker heat the cooler does not return | {} ({}% recovery) | {} ({}%) |', gj(T.balance.coolerLossMJ), fmt.pct(T.params.coolerRecovery, 0), gj(L.balance.coolerLossMJ), fmt.pct(L.params.coolerRecovery, 0)],
    ['| Exhaust | {} ({} kg at {} °C) | {} ({} kg at {} °C) |', gj(T.balance.exhaustMJ), fmt(T.params.exhaustKgPerKg, 1), fmt(T.params.exhaustC, 0), gj(L.balance.exhaustMJ), fmt(L.params.exhaustKgPerKg, 1), fmt(L.params.exhaustC, 0)],
    ['| Shell | {} | {} |', gj(T.balance.shellMJ), gj(L.balance.shellMJ)],
    ['| **Heat** | **{}** | **{}** |', gj(T.balance.heatMJ), gj(L.balance.heatMJ)],
    ['| Heater efficiency ({}% resistive calciner, {}% plasma) | {}% | {}% |', fmt.pct(L.params.calcinerHeatShare, 0), fmt.pct(1 - L.params.calcinerHeatShare, 0), fmt.pct(T.balance.efficiency, 0), fmt.pct(L.balance.efficiency, 0)],
    ['| **Electricity for heat** | **{} GJe/t** | **{} GJe/t** |', gj(T.balance.electricHeatMJ), gj(L.balance.electricHeatMJ)],
    ['| Mills, fans, drives | {} kWh/kg | {} kWh/kg |', fmt(T.energy.mills + T.energy.fansDrives, 2), fmt(L.energy.mills + L.energy.fansDrives, 2)],
    ['| **Total** | **{} kWh/kg** ({}× recipe) | **{} kWh/kg** ({}× recipe) |', fmt(T.kWhPerKg, 2), fmt(T.vsRecipe.energyFactor, 2), fmt(L.kWhPerKg, 2), fmt(L.vsRecipe.energyFactor, 2)],

    ['the coal mill, fuel storage and burner train (~{}% of the plant) are removed', fmt.pct(L.params.fuelSystemShare, 0)],
    ['gas handling (~{}%: preheater ducts, fans, bag filter)', fmt.pct(L.params.gasHandlingShare, 0)],
    ['heaters are added at {}× the mean duty', fmt(L.params.heaterOversize, 1)],
    ['| Installed, per kg clinker/day ({} t/day plant) | ${} ({}× recipe) | ${} ({}× recipe) |', fmt.int(L.params.plantKgPerDay / 1000), fmt(T.installedUsdPerKgDay, 1), fmt(T.vsRecipe.capexFactor, 2), fmt(L.installedUsdPerKgDay, 1), fmt(L.vsRecipe.capexFactor, 2)],

    [`| Clinker, best site, today's solar | Cost | vs India tier ($` + '{}/t) |', fmt(india('today').priceUsdPerKg * 1000, 0)],
    [`| Recipe kiln | $` + `{}/t | {}× (${status('today')}) |`, perT('today'), ratio('today')],
    [`| Today electric kiln | $` + `{}/t | {}× (${status('todayKilnToday')}) |`, perT('todayKilnToday'), ratio('todayKilnToday')],
    [`| Lean electric kiln | $` + `{}/t | {}× (${status('todayKilnLean')}) |`, perT('todayKilnLean'), ratio('todayKilnLean')],
    [`At today's solar prices the lean kiln is ${status('todayKilnLean')} in the {} Gt India-and-rest-of-world tier: energy is $` + `{} of its $` + `{}/t, most of it the battery that carries the kiln through the night, which today undercuts a brick heat store at $` + '{}/kWh_th (the middle of its makers\' 2025 range).', fmt(india('today').worldDemandT / 1e9, 1), fmt(india('todayKilnLean').costBreakdownUsdPerKg.energy * 1000, 0), perT('todayKilnLean'), fmt(STORE_USD_PER_KWH, 0)],
    [`At $` + `{}/kWh_th, the bottom of that range, it is $` + `{}/t ({}×, ${status('todayKilnLeanCheapStore')}), and the scoreboard goes from {}% to {}% of world tonnage.`, fmt(CHEAP_STORE, 0), perT('todayKilnLeanCheapStore'), ratio('todayKilnLeanCheapStore'), fmt.pct(board('today').totals.feasibleShare, 0), fmt.pct(board('todayKilnLeanCheapStore').totals.feasibleShare, 0)],
  ];
}

module.exports = { scenarios, facts };
