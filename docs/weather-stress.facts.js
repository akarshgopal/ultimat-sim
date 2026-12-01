// Checked numbers in weather-stress.md (scripts/doc-facts.cjs): the stress test itself
// (scripts/weather-stress.mjs), today and at its frontier, run once per process (README.facts.js reads it too).
const U = require('../engine/utilization.js');

const scenarios = {
  frontier: { base: 'frontier' },
};

let memo = null;
function stressResults() {
  if (!memo) {
    const W = require('../scripts/weather-stress.mjs');
    memo = { today: W.stress({}), frontier: W.stress(W.frontierConfig()) };
  }
  return memo;
}

const ok = r => r.status === 'feasible' || r.status === 'abundant';
// Shares of world tonnage from a stress run's rows.
function shares(s, totalT) {
  const sumT = f => s.rows.reduce((t, r) => t + (f(r) ? r.worldDemandT : 0), 0) / totalT;
  return {
    abundant: sumT(r => r.status === 'abundant'),
    abundantFirmed: sumT(r => r.status === 'abundant' && (!r.weather || r.weather.firmedCostRatio <= 0.5)),
  };
}

function facts({ board, fmt }) {
  const { today, frontier } = stressResults();
  const totalT = board('frontier').totals.worldDemandT;
  const all = [...today.rows, ...frontier.rows].filter(r => r.weather && !r.madeAsCoproduct);
  const steady = all.filter(r => r.weather.firming);
  const free = all.filter(r => !r.weather.firming);
  const loss = r => (1 - r.weather.realOutputFactor / r.weather.designOutputFactor) * 100;
  const range = (xs, f) => [Math.min(...xs.map(f)), Math.max(...xs.map(f))];
  const [lossLo, lossHi] = range(steady, loss);
  const freeLoss = Math.max(...free.map(loss));
  const WORST = 'israel-ashkelon';
  const trips = r => r.weather.tripDayShare * 100;
  const coast = steady.filter(r => r.siteId !== WORST);
  const [tripLo, tripHi] = range(coast, trips);
  const worstTrip = Math.max(...steady.filter(r => r.siteId === WORST).map(trips));
  if (!(worstTrip > tripHi)) throw new Error(`${WORST} no longer trips most often`);

  const row = (s, key) => {
    const r = s.rows.find(x => (x.key || x.product) === key);
    if (!r?.weather) throw new Error(`no weather row ${key}`);
    return r;
  };
  const at = (s, key, site) => {
    const r = row(s, key);
    if (r.siteId !== site) throw new Error(`${key} is now made at ${r.siteId}, not ${site}`);
    return r;
  };
  const ratio = (r, d = 2) => [fmt(r.costRatio, 2), fmt(r.weather.firmedCostRatio, d)];
  // Stores the frontier's feasible plants need to ride through cloudy runs.
  const grown = frontier.rows.filter(r => ok(r) && r.weather?.firming?.storeMultiplier > 1).map(r => r.weather.firming.storeMultiplier);
  const clinker = row(frontier, 'cement:china');
  const fs = shares(frontier, totalT);
  // Abundance lost to firming: the largest tonnage is Chinese-tier clinker.
  const lost = frontier.rows.filter(r => r.status === 'abundant' && r.weather && r.weather.firmedCostRatio > 0.5).sort((a, b) => b.worldDemandT - a.worldDemandT);
  if (lost[0]?.key !== 'cement:china') throw new Error(`firming now costs most abundance in ${lost[0]?.key}`);
  // Today, what stays feasible once firmed: solar sea salt (no weather replay: its ponds have no night), the gypsum its ponds yield, and two tiny markets.
  const survivors = today.rows.filter(r => ok(r) && (!r.weather || r.weather.firmedCostRatio <= 1)).map(r => r.key || r.product).sort();
  if (survivors.join() !== 'gypsum:coproduct,methane:packaged,other-reo,salt') throw new Error(`today's firmed survivors: ${survivors}`);
  const salt = today.rows.find(r => r.product === 'salt');
  const firmedPlans = steady.filter(r => r.weather.strategy === 'firmed');
  const planned = firmedPlans.reduce((t, r) => t + r.weather.designOutputFactor, 0) / firmedPlans.length;

  return [
    ['| Today | {}% | {}% | **{}%** |', fmt.pct(today.typicalFeasibleShare), fmt.pct(today.weatherFeasibleShare), fmt.pct(today.weatherFeasibleFirmedShare)],
    ['| Frontier | {}% | {}% | **{}%** |', fmt.pct(frontier.typicalFeasibleShare), fmt.pct(frontier.weatherFeasibleShare), fmt.pct(frontier.weatherFeasibleFirmedShare)],
    ['Real weather costs plants with steady units {}–{}% of annual output. Sun-following plants without them (electrolysis, DAC, methane, methanol) lose at most {}%:', fmt(lossLo, 1), fmt(lossHi, 1), fmt(freeLoss, 1)],
    ['Steady units trip on {}–{}% of days at the sunbelt coasts and on {}% at Ashkelon,', fmt(tripLo, 1), fmt(tripHi, 1), fmt(worstTrip, 1)],
    ['makes the {}–{}× larger stores', fmt(Math.min(...grown), 1), fmt(Math.max(...grown), 0)],
    ['clinker ${} → ${}/t, float glass {} → {}× its price, aluminium {} → {}×, polysilicon {} → {}×.', fmt(clinker.lcopUsdPerKg * 1000, 0), fmt(clinker.weather.firmedLcopUsdPerKg * 1000, 0), ...ratio(row(frontier, 'float-glass')), ...ratio(row(frontier, 'aluminium')), ...ratio(row(frontier, 'polysilicon'))],
    ['The {}% feasible headline holds; abundance falls from {}% to {}% of world tonnage, mostly because firmed clinker ({}× the Chinese price)', fmt.pct(frontier.weatherFeasibleFirmedShare, 0), fmt.pct(fs.abundant, 0), fmt.pct(fs.abundantFirmed, 0), fmt(clinker.weather.firmedCostRatio, 2)],
    ['At ${}/kWh batteries', fmt.int(U.DEFAULTS.battery.usdPerKWh)],
    ['(clinker {} → {}× the US price at Taltal, PV modules {} → {}×, silicon {} → {}× at Walvis Bay)', ...ratio(at(today, 'cement:high-income', 'chile-taltal'), 1), ...ratio(at(today, 'pv-module', 'namibia-walvis-bay')), ...ratio(at(today, 'silicon', 'namibia-walvis-bay'))],
    ['Only solar sea salt ({}% of tonnage), the gypsum its ponds yield ({}%), and two tiny markets, mixed rare earths and packaged methane, survive firming.', fmt.pct(salt.worldDemandT / totalT), fmt.pct(today.rows.find(r => r.key === 'gypsum:coproduct').worldDemandT / totalT)],
    ['checking the {}% floor only on the day\'s total', fmt.pct(U.DEFAULTS.baseloadMinTurndown, 0)],
    ['Firmed plants now plan ~{}% output', fmt.pct(planned, 0)],
  ];
}

module.exports = { scenarios, facts, stressResults };
