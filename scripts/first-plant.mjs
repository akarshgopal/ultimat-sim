// The first plant that pays at today's prices: solar clinker on the array that can be ordered now.
// Prints the numbers behind docs/first-plant.md. Run: node scripts/first-plant.mjs
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { stress } from './weather-stress.mjs';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const C = require(path.join(ROOT, 'engine/company.js'));
const A = require(path.join(ROOT, 'engine/designs/solar-array.js'));
const K = require(path.join(ROOT, 'engine/designs/electric-kiln.js'));
const { PATHWAYS } = require(path.join(ROOT, 'data/pathways.js'));
const { MARKETS } = require(path.join(ROOT, 'data/markets.js'));
const { SITES } = require(path.join(ROOT, 'data/sites.js'));

// Today's prices and recipes; only the array is the 2026 buildable design (tents, no grid connection).
const o = A.pvOverride(A.PRESETS['lean-2026'].params);
const config = { pv: { capexUsdPerKWp: o.capexUsdPerKWp, floorUsdPerKWp: o.materialsUsdPerKWp, fixedOmFracPerYear: o.fixedOmFracPerYear,
  landHaPerKWp: o.landHaPerKWp, lifeYears: o.lifeYears, lcoeRefYieldKWhPerKWpYear: o.lcoeRefYieldKWhPerKWpYear, array: o.array } };
const input = { pathways: PATHWAYS, markets: MARKETS, sites: SITES, config };
const SIZE = 3e6; // kg/day: a 1.1 Mt/yr line
const tiers = MARKETS.cement.priceLadder;
const usd = (v, d = 0) => '$' + v.toFixed(d);

export function sitesTable() {
  return SITES.map(s => ({ s, ev: C.evaluateAtYear(input, 'cement', s.id, SIZE, 0) })).filter(x => x.ev)
    .map(({ s, ev }) => {
      const capex = ev.capex.process + ev.capex.pv + ev.capex.land;
      const cashPerKg = ev.priceUsdPerKg - ev.annualCash / ev.annualKg;
      return { id: s.id, name: s.name, region: s.region, lcop: ev.lcopUsdPerKg, capex, cashPerKg, ev };
    }).sort((a, b) => a.lcop - b.lcop);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const rows = sitesTable();
  console.log(`array ${usd(o.capexUsdPerKWp)}/kWp; plant ${SIZE / 1e6 * 365 / 1000} Mt/yr; tiers ${tiers.map(t => `${t.id} ${usd(t.usdPerKg * 1000)}/t ${(100 * t.share).toFixed(0)}%`).join(', ')}`);
  console.log('\nsite | region | $/t | cash $/t | capex $M | payback yr at $80 | at $160');
  for (const r of rows) {
    const pay = p => { const m = (p - r.cashPerKg) * r.ev.annualKg; return m > 0 ? (r.capex / m).toFixed(1) : '—'; };
    console.log(`${r.name} | ${r.region} | ${(r.lcop * 1000).toFixed(1)} | ${(r.cashPerKg * 1000).toFixed(1)} | ${(r.capex / 1e6).toFixed(0)} | ${pay(0.08)} | ${pay(0.16)}`);
  }
  const b = rows[0].ev;
  console.log('\nbest site plant:', JSON.stringify({ site: rows[0].id, annualKt: b.annualKg / 1e6, pvMWp: b.pvKWp / 1000, landHa: b.landHa, capex: b.capex, life: b.lifeYears, npvAtTopTier: b.npv, price: b.priceUsdPerKg, energyKWhPerKg: b.energyKWhPerKg, cPerKWh: b.effectiveEnergyUsdPerKWh, breakdown: b.costBreakdownUsdPerKg, util: { strategy: b.utilization?.strategy, thermalKWh: b.utilization?.thermalKWh, batteryKWh: b.utilization?.batteryKWh, storageUsd: b.utilization?.storageUsd, outputFactor: b.utilization?.outputFactor }, feeds: b.feedsKgPerYear.map(f => [f.id, f.kg / b.annualKg, f.usdPerKg]), upkeep: b.upkeep }, null, 0));
  // The same line at other heat-store prices (a brick store carries the calciner where it is the cheaper), and with the plant costing half as much again.
  const at = (cfg, siteId, pathways = PATHWAYS) => {
    const ev = C.evaluateAtYear({ pathways, markets: MARKETS, sites: SITES, config: cfg }, 'cement', siteId, SIZE, 0);
    return `${usd(ev.lcopUsdPerKg * 1000, 1)}/t, ${usd((ev.capex.process + ev.capex.pv + ev.capex.land) / 1e6)}M`;
  };
  const three = ['eritrea-assab', 'india-mundra', 'texas-corpus-christi'];
  console.log('night storage: battery', (b.utilization.batteryKWh / 1e6).toFixed(2), 'GWh, heat store', (b.utilization.thermalKWh / 1e6).toFixed(2), 'GWh');
  console.log('\nheat store $/kWh | ' + three.join(' | '));
  for (const p of [85, 150, 210]) console.log(`${p} | ` + three.map(s => at({ ...config, utilization: { thermal: { usdPerKWh: p } } }, s)).join(' | '));
  // The night rides a battery at today's prices; the same line at other battery prices ($ per usable kWh, 90% of nameplate).
  console.log('\nbattery $/usable kWh | ' + three.join(' | '));
  for (const p of [90, 125, 142, 200]) console.log(`${p} | ` + three.map(s => at({ ...config, utilization: { battery: { usdPerKWh: p * 0.9 } } }, s)).join(' | '));
  // The alternative to storing the calciner's night: run the preheater and calciner in sun hours only, into a
  // silo of hot calcined meal (the designed kiln at today's figures, engine/designs/electric-kiln.js).
  console.log('\nbattery $/usable kWh | steady line $/t, battery GWh | calciner by day $/t, battery GWh, calciner oversize');
  for (const p of [125, 142, 160, 200]) {
    const run = operation => C.evaluateAtYear({ ...input, config: { ...config, utilization: { battery: { usdPerKWh: p * 0.9 } },
      designs: { units: K.simulatorOverride({ ...K.PRESETS.today.params, plantKgPerDay: SIZE, operation }) } } }, 'cement', three[0], SIZE, 0);
    const st = run('steady'), day = run('day-calciner');
    const gwh = ev => ((ev.utilization.batteryKWh + (ev.utilization.thermalKWh || 0)) / 1e6).toFixed(2);
    console.log(`${p} | ${usd(st.lcopUsdPerKg * 1000, 1)}, ${gwh(st)} | ${usd(day.lcopUsdPerKg * 1000, 1)}, ${gwh(day)}, ${day.utilization.strategy === 'sun-following' ? '×' + day.utilization.flexNameplateFactor.toFixed(2) : 'not chosen'}`);
  }
  const dearer = PATHWAYS.map(p => (p.id !== 'cement' ? p : { ...p, capexByTechUsdPerKgDay: { ...p.capexByTechUsdPerKgDay, process: 1.5 * p.capexByTechUsdPerKgDay.process },
    flowsheet: { ...p.flowsheet, nodes: p.flowsheet.nodes.map(n => (n.unit === 'cement' ? { ...n, capexUsdPerKgDay: 1.5 * n.capexUsdPerKgDay } : n)) } }));
  console.log('plant cost ×1.5 | ' + three.map(s => at(config, s, dearer)).join(' | '));

  // What else is below its price with the same array and nothing else changed.
  const board = C.abundanceScoreboard(input);
  console.log('\nbelow price on this array: ' + board.rows.filter(r => r.costRatio <= 1.05).sort((a, b) => a.costRatio - b.costRatio)
    .map(r => `${r.key} ${r.costRatio.toFixed(2)} (${r.siteId})`).join(', '));
  console.log('polymers and fuels: ' + board.rows.filter(r => /^(polyethylene|methane:lng-europe|methanol|ammonia|hydrogen|vinyl-acetate|eva|diesel|urea)$/.test(r.key))
    .map(r => `${r.key} ${r.costRatio.toFixed(2)}`).join(', '));

  const st = stress(config);
  console.log('\nweather: typical', st.typicalFeasibleShare, 'firmed', st.weatherFeasibleFirmedShare, 'resited', st.weatherFeasibleResitedShare);
  for (const r of st.rows.filter(x => x.product === 'cement')) console.log(r.key, r.siteId, 'typical', r.costRatio.toFixed(2), 'real', r.weather?.costRatio.toFixed(2), 'trip days', r.weather && (100 * r.weather.tripDayShare).toFixed(1) + '%', 'firmed', r.weather?.firmedCostRatio.toFixed(2), 'store×', r.weather?.storeMultiple, 'resited', r.resited && `${r.resited.siteId} ${r.resited.firmedCostRatio.toFixed(2)}`);
}
