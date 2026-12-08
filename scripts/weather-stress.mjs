#!/usr/bin/env node
// Weather stress test of the abundance scoreboard. Plants are designed on 12 typical solar days per
// site (engine/utilization.js). This replays each best-site plant hour by hour through ten real
// years of PVGIS-ERA5 output (data/weather-hourly.js, rescaled to the site's annual yield so only
// the weather pattern differs, and reshaped to the designed solar array's mounting when there is one) and reports the output it really reaches, how often its firmed units
// trip below minimum turndown, and its cost per kg once capital and fixed costs are spread over
// that output.
//
//   node scripts/weather-stress.mjs            # today and frontier
//   node scripts/weather-stress.mjs --json     # machine-readable
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const C = require(path.join(ROOT, 'engine/company.js'));
const U = require(path.join(ROOT, 'engine/utilization.js'));
const Bom = require(path.join(ROOT, 'data/bom.js'));
const { PATHWAYS } = require(path.join(ROOT, 'data/pathways.js'));
const { MARKETS } = require(path.join(ROOT, 'data/markets.js'));
const { SITES } = require(path.join(ROOT, 'data/sites.js'));
const { WEATHER } = require(path.join(ROOT, 'data/weather-hourly.js'));

// Month (0–11) of every hour of the series (local solar time from 1 January of the first year).
let monthOfHour = null;
function months(n) {
  if (monthOfHour?.length === n) return monthOfHour;
  monthOfHour = new Uint8Array(n);
  const t0 = Date.UTC(WEATHER.startYear, 0, 1);
  for (let h = 0; h < n; h += 1) monthOfHour[h] = new Date(t0 + h * 3600e3).getUTCMonth();
  return monthOfHour;
}

// Hourly kW per kWp at a site, rescaled so its mean daily yield equals the site's frozen yield.
// With a designed array (cfg.pv.array) the frozen fixed-mounting hours are reshaped to its mounting:
// each hour is multiplied by the month's typical-day ratio of the designed array to the frozen one
// (engine/utilization.js arrayMonths), so every real day keeps its clouds and takes the array's shape
// and losses. Where the frozen mounting sees almost nothing (a tracker's early and late hours) the hour
// is the designed typical hour times that day's clearness (the day's energy ÷ the month's typical).
const seriesCache = new Map();
export function hourlySeries(site, array = null) {
  const key = site.id + '|' + (array ? U.mergeArray(array).key : '');
  if (seriesCache.has(key)) return seriesCache.get(key);
  const w = WEATHER.sites[site.id];
  if (!w) return null;
  const raw = new Uint16Array(Buffer.from(w.data, 'base64').buffer.slice(0));
  const scale = site.pvKWhPerKWpDay / w.meanKWhPerKWpDay / 1000;
  let g = Float64Array.from(raw, x => x * scale);
  if (array) {
    // The series was shifted to local solar time by whole hours, so its bin h covers solar hours
    // [h + res, h + 1 + res) with res = longitude/15 − the shift (up to half an hour). The typical profile
    // (half-hour bins centred on 0.25, 0.75, …) is read over the same window.
    const res = site.longitude / 15 - w.utcShiftHours;
    const at = (profile, t) => {
      const x = t / 0.5 - 0.5; // position among the bin centres
      const i = Math.floor(x);
      const v = k => (k >= 0 && k < profile.length ? profile[k] : 0);
      return v(i) + (x - i) * (v(i + 1) - v(i));
    };
    const hourly = months => months.map(m => Float64Array.from({ length: 24 }, (_, h) => (at(m.profile, h + res + 0.25) + at(m.profile, h + res + 0.75)) / 2));
    const designed = hourly(U.arrayMonths(site, array));
    // The frozen mounting through the same model, with the frozen data's own thermals and losses.
    const frozenMonths = U.arrayMonths(site, { ...U.frozenMount(site), lossFactor: 1 });
    const frozen = hourly(frozenMonths);
    const month = months(g.length);
    const out = new Float64Array(g.length);
    for (let d = 0; d * 24 < g.length; d += 1) {
      const m = month[d * 24];
      let dayKWh = 0;
      for (let h = 0; h < 24 && d * 24 + h < g.length; h += 1) dayKWh += g[d * 24 + h];
      const clearness = dayKWh / Math.max(frozenMonths[m].energy, 1e-9);
      const floor = 0.05 * Math.max(...frozen[m]);
      // No real hour is worth more than the designed array's best typical hour by more than a clear day's margin.
      const cap = 1.15 * Math.max(...designed[m]);
      for (let h = 0; h < 24 && d * 24 + h < g.length; h += 1) {
        out[d * 24 + h] = Math.min(cap, frozen[m][h] > floor ? g[d * 24 + h] * designed[m][h] / frozen[m][h] : designed[m][h] * clearness);
      }
    }
    g = out;
  }
  seriesCache.set(key, g);
  return g;
}

function leanUnits() {
  const units = {};
  for (const f of fs.readdirSync(path.join(ROOT, 'engine/designs')).filter(f => f.endsWith('.js'))) {
    const M = require(path.join(ROOT, 'engine/designs', f));
    Object.assign(units, M.simulatorOverride(M.PRESETS.lean.params));
  }
  return units;
}

export function stress(config, sizeMultiple = 100) {
  // One array and one design per unit: a row is replayed on the plant the config describes, so the
  // scoreboard's per-material choices (pv.variants, unit variants) are not offered here.
  if (config.pv?.variants) config = { ...config, pv: { ...config.pv, variants: null } };
  const input = { pathways: PATHWAYS, markets: MARKETS, sites: SITES, config };
  const cfg = C.mergeConfig(config);
  const board = C.abundanceScoreboard(input, { sizeMultiple });
  // One scoreboard row replayed at a site (the row's own, or another that has weather and can host it).
  const replayAt = (r, siteId) => {
    const site = SITES.find(s => s.id === siteId);
    const g = hourlySeries(site, cfg.pv?.array || null);
    const pathway = PATHWAYS.find(p => p.id === r.pathwayId);
    const size = Math.min(cfg.build.maxPlantKgPerDay, pathway.refOutputKgPerDay * sizeMultiple);
    const ev = C.evaluateAtYear(input, r.pathwayId, siteId, size, 0);
    const blocks = ev?.utilization?.blocks;
    if (!g || !blocks) return null;
    const real = U.replayWeather(blocks, g, months(g.length));
    const firming = firmUp(blocks, g, ev, cfg);
    const design = ev.utilization.outputFactor;
    // Capital and fixed costs (energy + equipment lines) spread over the output actually reached. At the
    // row's own site the scoreboard's cost stands (world-scale coproduct limits included); elsewhere the
    // plant's own.
    const own = siteId === r.siteId;
    const base = own ? r.lcopUsdPerKg : ev.lcopUsdPerKg + (r.unsellableCoproductUsdPerKg || 0);
    const parts = own ? r.costBreakdownUsdPerKg : ev.costBreakdownUsdPerKg;
    const lcop = base + (parts.energy + parts.equipment) * (design / Math.max(real.outputFactor, 1e-6) - 1);
    // A store that never got trips down to the target has not firmed the plant: no finite cost does.
    const firmedLcop = !firming ? lcop : firming.reached ? lcop + firming.usdPerKg : Infinity;
    return { siteId, designOutputFactor: design, realOutputFactor: real.outputFactor, trippedHours: real.trippedHours, tripDayShare: real.tripDayShare, strategy: ev.utilization.strategy, lcopUsdPerKg: lcop, costRatio: lcop / r.priceUsdPerKg, firming, firmedLcopUsdPerKg: firmedLcop, firmedCostRatio: firmedLcop / r.priceUsdPerKg };
  };
  const rows = [];
  for (const r of board.rows) {
    if (!r.pathwayId || !r.siteId || r.lcopUsdPerKg === undefined) continue;
    const weather = replayAt(r, r.siteId);
    // The scoreboard chose the site on typical days. Where firming there costs the row its feasibility,
    // look for the site with weather data where the firmed plant is cheapest.
    let resited = null;
    if (weather && r.costRatio <= 1 && weather.firmedCostRatio > 1) {
      // A regional tier (lime, cement) can only move within its own region.
      const ladder = MARKETS[r.product]?.priceLadder || [];
      const tier = ladder.find(t => r.key === r.product + ':' + t.id);
      const listed = new Set(ladder.flatMap(t => t.countries || []));
      const inRegion = id => {
        if (!ladder.some(t => t.countries) || !tier || tier.anySite) return true;
        const country = SITES.find(s => s.id === id)?.country;
        return tier.countries ? tier.countries.includes(country) : !listed.has(country);
      };
      for (const id of Object.keys(WEATHER.sites)) {
        if (id === r.siteId || !inRegion(id)) continue;
        const w = replayAt(r, id);
        if (w && (!resited || w.firmedCostRatio < resited.firmedCostRatio)) resited = w;
      }
    }
    if (resited && resited.firmedCostRatio >= weather.firmedCostRatio) resited = null; // nowhere better
    rows.push({ ...pick(r), weather, resited });
  }
  const total = board.totals.worldDemandT;
  const feasible = rows => rows.filter(r => r.status === 'feasible' || r.status === 'abundant');
  const ok = r => r.status === 'feasible' || r.status === 'abundant';
  // Real weather can only take a row away: it must be feasible on typical days too.
  const weatherFeasibleT = rows.reduce((t, r) => t + (ok(r) && (!r.weather || r.weather.costRatio <= 1) ? r.worldDemandT : 0), 0);
  const firmedT = rows.reduce((t, r) => t + (ok(r) && (!r.weather || r.weather.firmedCostRatio <= 1) ? r.worldDemandT : 0), 0);
  const resitedT = rows.reduce((t, r) => t + (ok(r) && (!r.weather || Math.min(r.weather.firmedCostRatio, r.resited?.firmedCostRatio ?? Infinity) <= 1) ? r.worldDemandT : 0), 0);
  return {
    rows,
    // Firmed, with each failing row moved to the site where its firmed plant is cheapest.
    weatherFeasibleResitedShare: resitedT / total,
    typicalFeasibleShare: board.totals.feasibleShare,
    weatherFeasibleShare: weatherFeasibleT / total,
    weatherFeasibleFirmedShare: firmedT / total,
    feasibleRows: feasible(rows).length,
    // Abundant (at or below half the price) on typical days, and still so once firmed.
    typicalAbundantShare: rows.reduce((t, r) => t + (r.status === 'abundant' ? r.worldDemandT : 0), 0) / total,
    firmedAbundantShare: rows.reduce((t, r) => t + (r.status === 'abundant' && (!r.weather || r.weather.firmedCostRatio <= 0.5) ? r.worldDemandT : 0), 0) / total,
    worldDemandT: total,
  };
}

// The extra storage (batteries, heat store and intermediate buffers, scaled together) that cuts trips
// to at most about one day a year, and what it adds per kg: annualized over the plant life, at the
// design's own storage prices, spread over the output reached.
const TARGET_TRIP_DAY_SHARE = 1 / 365;
function firmUp(blocks, g, ev, cfg) {
  if (!blocks.hasBase) return null;
  const scaled = f => ({
    ...blocks,
    elec: { ...blocks.elec, storeKWh: blocks.elec.storeKWh * f },
    heat: { ...blocks.heat, storeKWh: blocks.heat.storeKWh * f },
    buffers: blocks.buffers.map(b => ({ ...b, capKg: b.capKg * f })),
  });
  const trips = f => U.replayWeather(scaled(f), g, months(g.length)).tripDayShare;
  if (trips(1) <= TARGET_TRIP_DAY_SHARE) return { storeMultiplier: 1, usdPerKg: 0, reached: true };
  let hi = 2;
  while (hi < 64 && trips(hi) > TARGET_TRIP_DAY_SHARE) hi *= 2;
  const reached = trips(hi) <= TARGET_TRIP_DAY_SHARE;
  let lo = hi / 2;
  if (reached) for (let i = 0; i < 12; i += 1) { const mid = (lo + hi) / 2; if (trips(mid) <= TARGET_TRIP_DAY_SHARE) hi = mid; else lo = mid; }
  const storeUsd = (ev.utilization.batteryUsd || 0) + (ev.utilization.thermalUsd || 0) + (ev.utilization.bufferUsd || 0);
  const crf = 1 / C.annuityFactor(cfg.finance.discountRate, ev.lifeYears);
  const usdPerKg = (hi - 1) * storeUsd * crf / ev.annualKg;
  return { storeMultiplier: hi, usdPerKg, reached };
}

function pick(r) {
  return { key: r.key, product: r.product, worldDemandT: r.worldDemandT, status: r.status, pathwayId: r.pathwayId, siteId: r.siteId, lcopUsdPerKg: r.lcopUsdPerKg, costRatio: r.costRatio };
}

// The frontier as the app has it: every cost at 1.5× its raw materials and every design lean, the
// solar array included (its east-west tents; the mounting the company simulation builds on).
export function frontierConfig() {
  const A = require(path.join(ROOT, 'engine/designs/solar-array.js'));
  const o = A.pvOverride(A.PRESETS.lean.params);
  return {
    pv: {
      capexUsdPerKWp: o.capexUsdPerKWp, floorUsdPerKWp: o.materialsUsdPerKWp, fixedOmFracPerYear: o.fixedOmFracPerYear,
      landHaPerKWp: o.landHaPerKWp, lifeYears: o.lifeYears, lcoeRefYieldKWhPerKWpYear: o.lcoeRefYieldKWhPerKWpYear, array: o.array,
    },
    idiotIndex: { target: 1.5, floors: { ...Bom.floors(), pv: { materialsUsdPerUnit: o.materialsUsdPerKWp } } },
    designs: { units: leanUnits() },
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const out = { today: stress({}), frontier: stress(frontierConfig()) };
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify(out, null, 1));
  } else {
    for (const [name, s] of Object.entries(out)) {
      console.log(`\n## ${name}: feasible share ${(s.typicalFeasibleShare * 100).toFixed(1)}% on typical days → ${(s.weatherFeasibleShare * 100).toFixed(1)}% on real weather`);
      console.log(`   firmed to ≤ 1 trip day a year: ${(s.weatherFeasibleFirmedShare * 100).toFixed(1)}%`);
      console.log(`   …and failing rows moved to their best site for firmed cost: ${(s.weatherFeasibleResitedShare * 100).toFixed(1)}%`);
      console.log(`   abundant: ${(s.typicalAbundantShare * 100).toFixed(1)}% on typical days → ${(s.firmedAbundantShare * 100).toFixed(1)}% firmed; of ${(s.worldDemandT / 1e9).toFixed(2)} Gt`);
      for (const r of s.rows.filter(x => x.resited)) console.log(`   ${r.key || r.product}: ${r.siteId} ${r.weather.firmedCostRatio.toFixed(2)} → ${r.resited.siteId} ${r.resited.firmedCostRatio.toFixed(2)} (trips ${(r.resited.tripDayShare * 100).toFixed(1)}% of days, store ${r.resited.firming ? r.resited.firming.storeMultiplier.toFixed(1) + '×' : '—'})`);
      console.log('material'.padEnd(22), 'site'.padEnd(20), 'strategy'.padEnd(14), 'output typ→real', 'trip days', 'cost/price typ→real', 'store × to firm', 'firmed cost/price');
      for (const r of s.rows.filter(x => x.weather).sort((a, b) => b.worldDemandT - a.worldDemandT)) {
        const w = r.weather;
        console.log((r.key || r.product).padEnd(22), r.siteId.padEnd(20), w.strategy.padEnd(14),
          `${(w.designOutputFactor * 100).toFixed(0)}% → ${(w.realOutputFactor * 100).toFixed(0)}%`.padEnd(15),
          `${(w.tripDayShare * 100).toFixed(1)}%`.padEnd(9),
          `${r.costRatio.toFixed(2)} → ${w.costRatio.toFixed(2)}`.padEnd(19),
          (w.firming ? `${w.firming.storeMultiplier.toFixed(1)}×${w.firming.reached ? '' : ' (not reached)'}` : '—').padEnd(15),
          w.firmedCostRatio.toFixed(2));
      }
    }
  }
}
