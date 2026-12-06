#!/usr/bin/env node
// Co-location audit at the frontier: what each product still buys from outside, what it sells beside
// its product, and what the flat upkeep constants cost. Reproduces the numbers in docs/colocation.md.
//   node scripts/colocation.cjs
const path = require('node:path');
const app = require(path.join(__dirname, 'lib/node-app.cjs')).loadApp();
const S = app.Store;
const C = app.FoundryCompany;
const P = app.FoundryPathways.PATHWAYS;

function board(patch) {
  const config = structuredClone(S.toConfig({ ...S.defaults(), ...S.FRONTIER }));
  config.build.allowPathways = null;
  if (patch) patch(config);
  return C.abundanceScoreboard({ pathways: P, markets: app.FoundryMarkets.MARKETS, sites: app.FoundrySites.SITES, config }, { sizeMultiple: S.RANK_SIZE_MULTIPLE });
}
const usd = (v, d = 3) => '$' + v.toFixed(d);
const b = board();
const made = b.rows.filter(r => Number.isFinite(r.lcopUsdPerKg) && r.worldDemandT > 1e6);

console.log('1. Byproducts made beside the frontier build, against their own markets (Mt/yr at world demand)');
const streams = new Map();
for (const r of made) {
  const p = P.find(x => x.id === r.pathwayId);
  for (const co of p?.coproducts || []) {
    if (!co.product) continue;
    streams.set(co.product, (streams.get(co.product) || 0) + co.kgPerKg * r.worldDemandT);
  }
}
for (const [product, t] of [...streams].sort((x, y) => y[1] - x[1])) {
  const market = app.FoundryMarkets.MARKETS[product];
  if (!market || t < 1e6) continue;
  console.log(`   ${product.padEnd(18)} ${(t / 1e6).toFixed(0).padStart(6)} Mt made   market ${(market.worldDemandTPerYear / 1e6).toFixed(0).padStart(5)} Mt   ${(t / market.worldDemandTPerYear).toFixed(1)}x`);
}
for (const key of ['hydrogen', 'ethylene']) {
  const r = b.rows.find(x => x.key === key);
  console.log(`   ${key}: ${usd(r.unsellableCoproductUsdPerKg || 0, 2)}/kg of byproduct revenue has no buyer at world scale`);
}

console.log('\n2. Feed lines over 5% of cost (hydrogen, ammonia, methanol, glass, CO2 and caustic are made on site when that is cheaper; the rest are bought)');
const upkeep = [];
for (const r of made.sort((x, y) => y.worldDemandT - x.worldDemandT)) {
  const p = P.find(x => x.id === r.pathwayId);
  const feedIds = new Set((p?.feeds || []).filter(f => f.purchased).map(f => f.id));
  const gross = r.costItems.reduce((t, i) => t + Math.max(0, i.usdPerKg), 0);
  const bought = r.costItems.filter(i => feedIds.has(i.id) && i.usdPerKg > 0.05 * gross);
  const other = r.costItems.find(i => i.id === 'other');
  if (other) upkeep.push({ key: r.key, share: other.usdPerKg / gross, usdPerKg: other.usdPerKg, demand: r.worldDemandT });
  if (!bought.length) continue;
  console.log(`   ${String(r.key).padEnd(18)} ${usd(r.lcopUsdPerKg)}/kg  ` + bought.map(i => `${i.id} ${usd(i.usdPerKg)} (${Math.round(100 * i.usdPerKg / gross)}%)`).join(', '));
}

console.log('\n3. Flat upkeep ("other O&M": recipe constants per kg) as a share of gross cost');
for (const u of upkeep.filter(x => x.share > 0.15).sort((x, y) => y.share - x.share)) console.log(`   ${String(u.key).padEnd(18)} ${usd(u.usdPerKg)}/kg  ${Math.round(u.share * 100)}%`);

console.log('\n4. Aluminium with and without caustic from a chlor-alkali unit on the same site');
const without = board(c => { c.integration = { ...c.integration, feedProducts: { ...C.DEFAULTS.integration.feedProducts, 'caustic-makeup': null } }; });
for (const key of ['aluminium', 'pv-module']) console.log(`   ${key.padEnd(12)} bought caustic ${usd(without.rows.find(r => r.key === key).lcopUsdPerKg)}/kg   made on site ${usd(b.rows.find(r => r.key === key).lcopUsdPerKg)}/kg`);
