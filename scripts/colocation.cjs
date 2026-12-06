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

console.log('\n2. Feed lines over 5% of cost (hydrogen, ammonia, methanol, glass, CO2, caustic, soda ash, carbon, magnesium and TiCl4 are made on site when that is cheaper; the rest are bought)');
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

console.log('\n3. Upkeep ("other O&M") as a share of gross cost at scoreboard size');
for (const u of upkeep.filter(x => x.share > 0.15).sort((x, y) => y.share - x.share)) console.log(`   ${String(u.key).padEnd(18)} ${usd(u.usdPerKg)}/kg  ${Math.round(u.share * 100)}%`);

console.log('\n4. Aluminium with and without caustic from a chlor-alkali unit on the same site');
const without = board(c => { c.integration = { ...c.integration, feedProducts: { ...C.DEFAULTS.integration.feedProducts, 'caustic-makeup': null } }; });
for (const key of ['aluminium', 'pv-module']) console.log(`   ${key.padEnd(12)} bought caustic ${usd(without.rows.find(r => r.key === key).lcopUsdPerKg)}/kg   made on site ${usd(b.rows.find(r => r.key === key).lcopUsdPerKg)}/kg`);

// ---------------------------------------------------------------- neighbours added: soda ash, carbon, magnesium, TiCl4
const NEW_FEEDS = ['soda-ash', 'caustic-feed', 'carbon-reductant', 'carbon-feed', 'titanium-tetrachloride', 'magnesium-metal', 'chlorine-feed', 'magnesium-chloride-feed'];
const frontier = patch => {
  const config = structuredClone(S.toConfig({ ...S.defaults(), ...S.FRONTIER }));
  config.build.allowPathways = null;
  if (patch) patch(config);
  return config;
};
const input = config => ({ pathways: P, markets: app.FoundryMarkets.MARKETS, sites: app.FoundrySites.SITES, config });
const noNew = c => { c.integration = { ...c.integration, feedProducts: { ...C.DEFAULTS.integration.feedProducts, ...Object.fromEntries(NEW_FEEDS.map(id => [id, null])) } }; };
const tree = i => i.supplierId + (i.integration?.length ? ' [' + i.integration.map(tree).join(', ') + ']' : '');

console.log('\n5. Products with the new neighbours on site, against buying those feeds (scoreboard, $/kg)');
const old = board(noNew);
for (const row of b.rows) {
  const before = old.rows.find(r => r.key === row.key);
  if (!before || !Number.isFinite(row.lcopUsdPerKg) || Math.abs(row.lcopUsdPerKg - before.lcopUsdPerKg) < 0.0005) continue;
  console.log(`   ${String(row.key).padEnd(24)} bought ${usd(before.lcopUsdPerKg)}   on site ${usd(row.lcopUsdPerKg)}`);
}

console.log('\n6. The titanium loop at Mejillones (Kroll reduction, 10 t/d of sponge)');
for (const [label, patch] of [['buying TiCl4 and magnesium', noNew], ['loop closed on site', null]]) {
  const ev = C.evaluateAtYear(input(frontier(patch)), 'ti-kroll', 'chile-mejillones', 10000);
  console.log(`   ${label.padEnd(28)} ${usd(ev.lcopUsdPerKg, 2)}/kg   units: ${ev.integration.map(tree).join(', ') || 'none'}`);
  for (const u of ev.internalUse) console.log(`      uses its own ${u.product}: ${(u.kgPerYear / ev.annualKg).toFixed(2)} kg per kg titanium (saves ${usd(u.savedUsdPerKg, 2)}/kg of it)`);
  console.log(`      still bought: ${ev.feedsKgPerYear.filter(f => f.usdPerKg >= 0 && f.kg / ev.annualKg > 0.01).map(f => `${f.id} ${(f.kg / ev.annualKg).toFixed(2)} kg`).join(', ')}`);
  console.log(`      sold beside the titanium: ${ev.sales.slice(1).filter(s => s.kgPerYear / ev.annualKg > 0.01).map(s => `${s.product} ${(s.kgPerYear / ev.annualKg).toFixed(2)} kg`).join(', ') || 'nothing'}`);
}

console.log('\n7. Upkeep with people counted (staffed) against the flat constant, $/kg of "other O&M", at Mejillones');
const K = C.DEFAULTS.upkeep;
console.log(`   one crew: sqrt(${K.baseTerm} + ${K.stepTerm} x steps) operators a shift x ${K.operatorsPerPosition} x $${K.operatorUsdPerYear} x ${K.labourMultiplier}; smallest crew $${(Math.sqrt(K.baseTerm + K.stepTerm) * K.operatorsPerPosition * K.operatorUsdPerYear * K.labourMultiplier / 1e6).toFixed(2)}M a year`);
for (const id of ['green-ammonia', 'green-urea', 'methanol', 'chlor-alkali', 'float-glass', 'aluminium']) {
  const cells = [];
  for (const tpd of [100, 1000, 10000]) {
    const flat = C.evaluateAtYear(input(frontier(c => { c.upkeep = { model: 'flat' }; })), id, 'chile-mejillones', tpd * 1000);
    const staffed = C.evaluateAtYear(input(frontier()), id, 'chile-mejillones', tpd * 1000);
    if (!flat || !staffed) continue;
    cells.push(`${tpd} t/d: ${usd(flat.costBreakdownUsdPerKg.other)} -> ${usd(staffed.costBreakdownUsdPerKg.other)} (cost ${usd(flat.lcopUsdPerKg)} -> ${usd(staffed.lcopUsdPerKg)}, ${(staffed.upkeep.operatorsPerShift * K.operatorsPerPosition).toFixed(0)} operators)`);
  }
  console.log(`   ${id.padEnd(14)} ${cells.join('   ')}`);
}

console.log('\n8. Scoreboard rows that move with people counted (flat -> staffed, $/kg)');
const flatBoard = board(c => { c.upkeep = { model: 'flat' }; });
for (const row of b.rows) {
  const f = flatBoard.rows.find(r => r.key === row.key);
  if (f && Number.isFinite(row.lcopUsdPerKg) && Math.abs(row.lcopUsdPerKg - f.lcopUsdPerKg) > 0.002 * Math.abs(f.lcopUsdPerKg)) console.log(`   ${String(row.key).padEnd(18)} ${usd(f.lcopUsdPerKg)} -> ${usd(row.lcopUsdPerKg)}`);
}
