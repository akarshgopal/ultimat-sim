// The capital ladder behind docs/plan.md: what each budget from $10k to $10B can build that pays, and what a
// company does with $100M, $1B and $10B. Today's prices and recipes; the only design is the solar array that
// can be ordered in 2026. Run: node scripts/capital-ladder.mjs [--plants] [--lime] [--company]
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const C = require(path.join(ROOT, 'engine/company.js'));
const A = require(path.join(ROOT, 'engine/designs/solar-array.js'));
const { PATHWAYS: RECIPES } = require(path.join(ROOT, 'data/pathways.js'));
const { MARKETS } = require(path.join(ROOT, 'data/markets.js'));
const { SITES } = require(path.join(ROOT, 'data/sites.js'));

// Judgments, not model outputs. Countries where a first plant can be financed and permitted by an outside
// entrant, and recipes whose process runs commercially today (the electric kiln and the solar firming aside).
// Left out: premium methane tiers (a competitor's own estimates), rare earths (the clay feed has no source),
// the lithium hub (does not pay at any size) and everything that waits on a lean design.
export const COUNTRIES = ['USA', 'AUS', 'ESP', 'CHL', 'SAU', 'ARE', 'OMN', 'QAT', 'IND', 'MAR', 'NAM', 'ZAF', 'MEX', 'ISR', 'JOR', 'EGY', 'PER'];
export const PROVEN = ['sea-salt', 'lime', 'cement', 'oxygen-asu', 'silicon-metal', 'silicon', 'chlor-alkali', 'aluminium', 'float-glass', 'ti-kroll', 'ticl4', 'mg-electrolysis', 'soda-ash', 'cu-ew'];
// The cement recipe's plant cost ($60 per kg/day) comes from plants of 1.5–3 Mt/yr, but the recipe anchors it at
// 1 t/day, so the scale law makes a 3,000 t/day line cost a third of what those plants did. Here it is anchored
// at 2 Mt/yr, as the lime plant and 14 others are at their source sizes.
const CEMENT_SOURCE_KG_PER_DAY = 2e9 / 365;
export const PATHWAYS = RECIPES.map(p => (p.id !== 'cement' ? p : { ...p, flowsheet: { ...p.flowsheet,
  nodes: p.flowsheet.nodes.map(n => (n.unit === 'cement' ? { ...n, capexRefKgPerDay: CEMENT_SOURCE_KG_PER_DAY } : n)) } }));
export const BUDGETS = [1e4, 1e5, 1e6, 1e7, 1e8, 1e9, 1e10];

const o = A.pvOverride(A.PRESETS['lean-2026'].params);
export const pv = { capexUsdPerKWp: o.capexUsdPerKWp, floorUsdPerKWp: o.materialsUsdPerKWp, fixedOmFracPerYear: o.fixedOmFracPerYear,
  landHaPerKWp: o.landHaPerKWp, lifeYears: o.lifeYears, lcoeRefYieldKWhPerKWpYear: o.lcoeRefYieldKWhPerKWpYear, array: o.array };
const sites = SITES.filter(s => COUNTRIES.includes(s.country));
// Lime and cement sell within a few hundred km, so a site gets its own region's price and market, not the
// world ladder's top rung. The company runs keep to the countries on the top rungs.
export const REGIONAL = { lime: { USA: 'us', AUS: 'high-income', ESP: 'high-income', default: 'rest' },
  cement: { USA: 'high-income', AUS: 'high-income', ESP: 'high-income', default: 'india-rest' } };
export const COMPANY_COUNTRIES = ['USA', 'ESP', 'AUS'];
export function marketsFor(country, factor = 1) {
  const out = {};
  for (const [k, m] of Object.entries(MARKETS)) {
    const tier = REGIONAL[k] && m.priceLadder.find(t => t.id === (REGIONAL[k][country] || REGIONAL[k].default));
    out[k] = tier
      ? { ...m, priceUsdPerKg: tier.usdPerKg * factor, worldDemandTPerYear: m.worldDemandTPerYear * tier.share, priceLadder: undefined }
      : { ...m, priceUsdPerKg: m.priceUsdPerKg * factor, priceLadder: m.priceLadder?.map(t => ({ ...t, usdPerKg: t.usdPerKg * factor })) };
  }
  return out;
}
const pathways = PATHWAYS.filter(p => PROVEN.includes(p.id));
const money = v => (Math.abs(v) >= 1e9 ? `$${(v / 1e9).toFixed(2)}B` : Math.abs(v) >= 1e6 ? `$${(v / 1e6).toFixed(1)}M` : `$${(v / 1e3).toFixed(0)}k`);

// The plant of a recipe at a site whose total capex (process, storage, array, land) is the budget.
export function plantFor(input, pathwayId, siteId, budget) {
  const at = size => { try { return C.evaluateAtYear(input, pathwayId, siteId, size, 0); } catch { return null; } };
  if (!at(1000)) return null;
  let lo = Math.log(1e-4), hi = Math.log(1e10), ev = null;
  for (let i = 0; i < 24; i += 1) {
    const mid = (lo + hi) / 2;
    ev = at(Math.exp(mid));
    if (!ev) return null;
    if (ev.capex.total > budget) hi = mid; else lo = mid;
  }
  return Math.abs(ev.capex.total / budget - 1) < 0.03 ? ev : null;
}

// Each proven recipe's best plant (shortest payback) for a budget, over the listed countries' sites.
export function ladder(budget, { pricesFactor = 1 } = {}) {
  const inputs = Object.fromEntries(COUNTRIES.map(c => [c, { pathways: PATHWAYS, markets: marketsFor(c, pricesFactor), sites: SITES, config: { pv } }]));
  const rows = [];
  for (const p of pathways) {
    let best = null;
    for (const s of sites) {
      const ev = plantFor(inputs[s.country], p.id, s.id, budget);
      if (!ev || !(ev.annualCash > 0)) continue;
      const payback = ev.capex.total / ev.annualCash;
      if (!best || payback < best.payback) best = { ev, payback, site: s };
    }
    if (best) rows.push(best);
  }
  return rows.sort((a, b) => a.payback - b.payback);
}

export function company(equity, overrides = {}) {
  const config = { pv, years: 12,
    finance: { initialEquityUsd: equity, ...(overrides.finance || {}) },
    build: { leadTimeYears: 3, maxMarketShare: 0.05, initialBuildUsdPerYear: equity / 2, buildGrowthPerYear: 0.3,
      allowPathways: PROVEN, allowSites: sites.filter(s => COMPANY_COUNTRIES.includes(s.country)).map(s => s.id), ...(overrides.build || {}) } };
  return C.simulateCompany({ pathways: PATHWAYS, markets: overrides.markets || MARKETS, sites: SITES, config });
}

// The lime plant a budget buys at Corpus Christi, with stone from its own quarry ($3/t) and with stone
// bought and trucked in ($30/t), then the bought-stone plant with one thing worse at a time. Crew is an estimate (people × $90,000 a year);
// the recipe's own upkeep allowance (4% of the plant a year) is all the model charges, so the last column
// takes the crew's excess over that allowance out of the cash.
export const CREW = { 1e6: 2, 1e7: 8, 1e8: 30, 1e9: 120 };
export const CREW_USD_PER_YEAR = 90000;
export function limeStages(siteId = 'texas-corpus-christi', budgets = [1e6, 1e7, 1e8, 1e9]) {
  const bought = PATHWAYS.map(p => (p.id !== 'lime' ? p : { ...p, feeds: p.feeds.map(f => ({ ...f, usdPerKg: 0.02, freightUsdPerKg: 0.01 })) }));
  const variants = [
    ['own quarry', PATHWAYS, {}, 1],
    ['bought stone', bought, {}, 1],
    ['bought stone, price −20%', bought, {}, 0.8],
    ['bought stone, array $350/kWp', bought, { pv: { ...pv, capexUsdPerKWp: 350 } }, 1],
    ['bought stone, array $500/kWp', bought, { pv: { ...pv, capexUsdPerKWp: 500 } }, 1],
    ['bought stone, array at the US market price', bought, { pv: {} }, 1],
    ['bought stone, plant cost ×2', bought.map(p => (p.id !== 'lime' ? p : { ...p, capexByTechUsdPerKgDay: { ...p.capexByTechUsdPerKgDay, process: 2 * p.capexByTechUsdPerKgDay.process }, flowsheet: { ...p.flowsheet, nodes: p.flowsheet.nodes.map(n => (n.unit === 'lime-kiln' ? { ...n, capexUsdPerKgDay: 2 * n.capexUsdPerKgDay } : n)) } })), {}, 1],
    ['bought stone, 1.5 kWh/kg', bought.map(p => (p.id !== 'lime' ? p : { ...p, electricityKWhPerKg: 1.5, flowsheet: { ...p.flowsheet, nodes: p.flowsheet.nodes.map(n => (n.unit === 'lime-kiln' ? { ...n, kWhPerKg: 1.5 } : n)) } })), {}, 1],
  ];
  const rows = [];
  for (const budget of budgets) for (const [label, pathways, extra, factor] of variants) {
    const ev = plantFor({ pathways, markets: marketsFor('USA', factor), sites: SITES, config: { pv, ...extra } }, 'lime', siteId, budget);
    if (!ev) continue;
    const crewUsd = CREW[budget] * CREW_USD_PER_YEAR;
    const cashAfterCrew = ev.annualCash - Math.max(0, crewUsd - ev.costParts.equipmentOm);
    rows.push({ budget, label, ev, crewUsd, cashAfterCrew });
  }
  return rows;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const all = !args.length;
  if (all || args.includes('--plants')) {
    console.log(`array $${o.capexUsdPerKWp.toFixed(0)}/kWp; ${sites.length} sites in ${COUNTRIES.length} countries; ${pathways.length} recipes\n`);
    console.log('budget | recipe | site | size t/day | share of its market | cost $/kg | price $/kg | payback yr | payback at prices −20% | array kWp');
    for (const budget of BUDGETS) {
      const low = Object.fromEntries(ladder(budget, { pricesFactor: 0.8 }).map(r => [r.ev.pathwayId, r.payback]));
      for (const r of ladder(budget).slice(0, 6)) {
        const ev = r.ev, world = marketsFor(r.site.country)[ev.product]?.worldDemandTPerYear * 1000;
        console.log(`${money(budget)} | ${ev.pathwayId} | ${r.site.name} | ${(ev.sizeKgPerDay / 1000).toPrecision(3)} | ${world ? (100 * ev.annualKg / world).toPrecision(2) + '%' : '—'} | ${ev.lcopUsdPerKg.toPrecision(3)} | ${ev.priceUsdPerKg.toPrecision(3)} | ${r.payback.toFixed(1)} | ${low[ev.pathwayId]?.toFixed(1) ?? 'never'} | ${ev.pvKWp.toPrecision(3)}`);
      }
    }
  }
  if (all || args.includes('--company')) {
    const cut = Object.fromEntries(Object.entries(MARKETS).map(([k, m]) => [k, { ...m, priceUsdPerKg: m.priceUsdPerKg * 0.8, priceLadder: m.priceLadder?.map(t => ({ ...t, usdPerKg: t.usdPerKg * 0.8 })) }]));
    for (const equity of [1e8, 1e9, 1e10]) {
      for (const [label, ov] of [['base', {}], ['prices −20%', { markets: cut }], ['no debt', { finance: { debtFraction: 0 } }]]) {
        const r = company(equity, ov), s = r.summary;
        console.log(`\nequity ${money(equity)}, ${label}: after ${s.years} years ${s.plants} plants, capex ${money(s.totalCapexUsd)}, revenue ${money(s.finalRevenueUsd)}/yr, operating cash ${money(s.finalOperatingCashUsd)}/yr, net assets ${money(s.finalNetAssetsUsd)} (${s.equityMultiple.toFixed(1)}×), ${(s.finalMaterialTPerYear / 1e6).toFixed(1)} Mt/yr, PV ${s.finalPvGWp.toFixed(1)} GWp`);
        if (label !== 'base') continue;
        for (const y of r.timeline) console.log(`  ${y.year} revenue ${money(y.revenueUsd)} capex ${money(y.capexUsd)} cash ${money(y.cashUsd)} net assets ${money(y.netAssetsUsd)} debt ${money(y.debtUsd)} plants ${y.plantsTotal}`);
        const by = {};
        for (const p of r.plants) { const b = (by[p.pathwayId] ||= { n: 0, capex: 0, sites: new Set(), first: Infinity }); b.n += 1; b.capex += p.capexUsd || 0; b.sites.add(p.siteId); b.first = Math.min(b.first, p.onlineYear ?? Infinity); }
        for (const [k, b] of Object.entries(by).sort((a, c) => c[1].capex - a[1].capex)) console.log(`  ${k}: ${b.n} plants, ${money(b.capex)}, first online ${b.first}, at ${[...b.sites].slice(0, 4).join(', ')}${b.sites.size > 4 ? ` +${b.sites.size - 4}` : ''}`);
      }
    }
  }
  if (all || args.includes('--lime')) {
    console.log('\nlime at Corpus Christi | budget | t/day | array MWp | heat store MWh | plant | store | array | cost $/t | cash/yr | payback yr | upkeep allowance/yr | crew/yr | payback with crew');
    for (const r of limeStages()) {
      const ev = r.ev, u = ev.utilization;
      console.log(`${r.label} | ${money(r.budget)} | ${(ev.sizeKgPerDay / 1000).toPrecision(3)} | ${(ev.pvKWp / 1000).toPrecision(3)} | ${(u.thermalKWh / 1000).toPrecision(3)} | ${money(ev.capex.byTech.process)} | ${money(ev.capex.byTech.storage)} | ${money(ev.capex.pv)} | ${(1000 * ev.lcopUsdPerKg).toFixed(0)} | ${money(ev.annualCash)} | ${(ev.capex.total / ev.annualCash).toFixed(1)} | ${money(ev.costParts.equipmentOm)} | ${money(r.crewUsd)} | ${r.cashAfterCrew > 0 ? (ev.capex.total / r.cashAfterCrew).toFixed(1) : 'never'}`);
    }
  }
}
