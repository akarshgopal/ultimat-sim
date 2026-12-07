const test = require('node:test');
const assert = require('node:assert/strict');
const { rank, lcop } = require('./helpers.js');
const Company = require('../engine/company.js');

test('aluminium makes its Bayer caustic in a chlor-alkali unit on the same site when that is cheaper', () => {
  assert.equal(Company.DEFAULTS.integration.feedProducts['caustic-makeup'], 'caustic');
  const always = { integration: { mode: 'always' } };
  const made = rank(always).find(r => r.pathwayId === 'aluminium');
  const bought = rank({ integration: { mode: 'always', feedProducts: { 'caustic-makeup': null } } }).find(r => r.pathwayId === 'aluminium');
  assert.ok(made.integration.some(i => i.feedId === 'caustic-makeup' && i.supplierId === 'chlor-alkali'));
  assert.ok(!bought.integration.some(i => i.feedId === 'caustic-makeup'));
  // The captive cell room sells its chlorine and hydrogen beside the aluminium.
  assert.ok(made.sales.some(s => s.product === 'chlorine'));
  // 'cheaper' mode never does worse than buying.
  assert.ok(lcop(rank({}), 'aluminium') <= lcop(rank({ integration: { feedProducts: { 'caustic-makeup': null } } }), 'aluminium') + 1e-9);
});

// ---------------------------------------------------------------- synthetic site: chains, byproducts, people
const SITES = [{ id: 'coast', name: 'Coast', coastal: true, pvKWhPerKWpDay: 5, landUsdPerHa: 1000 }];
const market = priceUsdPerKg => ({ worldDemandTPerYear: 1e9, demandYear: 2027, growthPerYear: 0, priceUsdPerKg, priceElasticity: 0.5 });
const MARKETS = { widget: market(5), hydrogen: market(2), ammonia: market(0.5), oxygen: market(0.01) };
const base = {
  refSiteId: 'coast', refOutputKgPerDay: 1000, electricityKWhPerKg: 1, heatKWhPerKg: 0, coproducts: [],
  capexByTechUsdPerKgDay: { process: 100 }, fixedOmFracPerYear: 0.03, variableOmUsdPerKg: 0, assetLifeYears: 25,
};
const buys = (id, kgPerKg, usdPerKg) => ({ id, kgPerKg, usdPerKg, freightUsdPerKg: 0, origin: 'intermediate', purchased: true });
const widget = { ...base, id: 'widget', product: 'widget', feeds: [buys('hydrogen-feed', 0.5, 2)] };
// Hydrogen from bought ammonia (a cracker), and ammonia from the air.
const cracker = { ...base, id: 'cracker', product: 'hydrogen', feeds: [buys('ammonia-feed', 6, 0.5)] };
const ammonia = { ...base, id: 'ammonia', product: 'ammonia', feeds: [{ id: 'air', kgPerKg: 1, origin: 'air', purchased: false }] };
const at = (pathways, id, config, size = 1000) => Company.evaluateAtYear({ pathways, sites: SITES, markets: MARKETS, config }, id, 'coast', size);
const always = { integration: { mode: 'always' } };

test('a captive supplier makes its own feed on site, to integration.maxDepth levels', () => {
  const deep = at([widget, cracker, ammonia], 'widget', always);
  assert.equal(deep.integration[0].supplierId, 'cracker');
  assert.equal(deep.integration[0].integration[0].supplierId, 'ammonia');
  assert.deepEqual(deep.purchasedIntermediates, []);
  assert.ok(!deep.feedsKgPerYear.some(f => f.id === 'ammonia-feed'));
  // One level: the cracker buys intermediates, so it is not a supplier at all.
  const flat = at([widget, cracker, ammonia], 'widget', { integration: { mode: 'always', maxDepth: 1 } });
  assert.equal(flat.integration.length, 0);
  // Two levels stop at the cracker, which buys its ammonia.
  const two = at([widget, { ...cracker, feeds: [buys('ammonia-feed', 6, 0.5), buys('methanol-feed', 0.1, 1)] }, { ...ammonia, feeds: [buys('hydrogen-feed', 0.2, 2)] }], 'widget', always);
  assert.equal(two.integration[0].integration[0].supplierId, 'ammonia');
  // A pathway never supplies itself through a chain: that ammonia's hydrogen is bought, not cracked from itself.
  assert.equal(two.integration[0].integration[0].integration.length, 0);
  assert.ok(two.purchasedIntermediates.includes('hydrogen-feed'));
});

test('a byproduct feeds a neighbour that would buy it, before either touches the market', () => {
  // The widget plant throws off 0.2 kg hydrogen per kg and needs 0.5: it buys 0.3.
  const own = { ...widget, coproducts: [{ id: 'h2', product: 'hydrogen', kgPerKg: 0.2, usdPerKg: 2 }] };
  const ev = at([own], 'widget', {});
  const off = at([own], 'widget', { integration: { internalByproducts: false } });
  const feed = e => e.feedsKgPerYear.find(f => f.id === 'hydrogen-feed').kg / e.annualKg;
  assert.ok(Math.abs(feed(ev) - 0.3) < 1e-9 && Math.abs(feed(off) - 0.5) < 1e-9);
  assert.ok(!ev.sales.some(s => s.product === 'hydrogen') && off.sales.some(s => s.product === 'hydrogen'));
  assert.ok(Math.abs(ev.internalUse[0].kgPerYear / ev.annualKg - 0.2) < 1e-9);
  // Bought and sold at the same price here, so only the trip to market is saved: cost is no worse.
  assert.ok(ev.lcopUsdPerKg <= off.lcopUsdPerKg + 1e-9);
  // A captive supplier makes only what the byproduct leaves short.
  const made = at([own, { ...ammonia, id: 'h2-plant', product: 'hydrogen' }], 'widget', always);
  assert.ok(Math.abs(made.integration[0].kgPerDay - 0.3 * 1000) < 1e-6);
  assert.ok(Math.abs(made.integration[0].share - 0.6) < 1e-9);
  assert.deepEqual(made.purchasedIntermediates, []);
  // A sibling's byproduct: the ammonia unit's spare hydrogen feeds the widget line.
  const two = { ...widget, feeds: [buys('hydrogen-feed', 0.5, 2), buys('ammonia-feed', 1, 0.5)] };
  const spare = { ...ammonia, coproducts: [{ id: 'h2', product: 'hydrogen', kgPerKg: 0.1, usdPerKg: 2 }] };
  const sib = at([two, spare], 'widget', always);
  assert.ok(Math.abs(sib.feedsKgPerYear.find(f => f.id === 'hydrogen-feed').kg / sib.annualKg - 0.4) < 1e-9);
  assert.ok(!sib.sales.some(s => s.product === 'hydrogen'));
  // A byproduct the market pays more for than the feed costs delivered is sold, not used.
  const dear = { ...widget, feeds: [buys('hydrogen-feed', 0.5, 1)], coproducts: [{ id: 'h2', product: 'hydrogen', kgPerKg: 0.2, usdPerKg: 2 }] };
  assert.equal(at([dear], 'widget', {}).internalUse.length, 0);
});

test('upkeep: people are counted over the site, never above the recipe allowance', () => {
  const K = Company.DEFAULTS.upkeep;
  const crew = steps => Math.sqrt(K.baseTerm + K.stepTerm * steps) * K.operatorsPerPosition * K.operatorUsdPerYear * K.labourMultiplier;
  const p = { ...widget, variableOmUsdPerKg: 0.1 };
  const flat = size => at([p], 'widget', { upkeep: { model: 'flat' } }, size);
  const staffed = size => at([p], 'widget', {}, size);
  // Small plant: the allowance binds, so nothing changes.
  assert.ok(Math.abs(staffed(1000).lcopUsdPerKg - flat(1000).lcopUsdPerKg) < 1e-12);
  assert.ok(Math.abs(staffed(1000).upkeep.labourUsd - 0.07 * 365 * 1000 * staffed(1000).annualKg / (365 * 1000)) < 1e-6);
  // Large plant: one step counted × sqrt(size / train), consumables still per kg.
  const big = staffed(1e7);
  assert.ok(Math.abs(big.upkeep.labourUsd - crew(Math.sqrt(1e7 / K.trainKgPerDay))) < 1e-6);
  assert.ok(Math.abs(big.upkeep.consumablesUsd - 0.03 * big.annualKg) < 1e-6);
  assert.ok(big.lcopUsdPerKg < flat(1e7).lcopUsdPerKg - 0.06);
  // Neighbours share the crew: one site of two units costs less to staff than two sites.
  const h2 = { ...ammonia, id: 'h2-plant', product: 'hydrogen', variableOmUsdPerKg: 0.1 };
  const site = at([p, h2], 'widget', always, 1e7);
  const alone = at([p, h2], 'h2-plant', {}, 0.5e7);
  assert.ok(Math.abs(site.upkeep.steps - (big.upkeep.steps + alone.upkeep.steps)) < 1e-9);
  assert.ok(Math.abs(site.upkeep.labourUsd - crew(site.upkeep.steps)) < 1e-6);
  assert.ok(site.upkeep.labourUsd < big.upkeep.labourUsd + alone.upkeep.labourUsd);
});

test('the titanium loop closes on one site: magnesium, chlorine and carbon circulate; only rutile is bought', () => {
  const { loadApp } = require('../scripts/lib/node-app.cjs');
  const app = loadApp();
  const config = structuredClone(app.Store.toConfig({ ...app.Store.defaults(), ...app.Store.FRONTIER }));
  config.build.allowPathways = null;
  const input = { pathways: app.FoundryPathways.PATHWAYS, markets: app.FoundryMarkets.MARKETS, sites: app.FoundrySites.SITES, config };
  const ev = app.FoundryCompany.evaluateAtYear(input, 'ti-kroll', 'chile-mejillones', 10000);
  assert.equal(ev.integration.map(i => i.supplierId).sort().join(), 'mg-electrolysis,ticl4');
  // Carbon circulates too: the chlorinator's CO2 goes back to the carbon cell. Sized to the carbon the
  // chlorinator burns, the cell takes exactly the CO2 the chlorinator makes (both recipes are
  // stoichiometric), so none is bought. (Taken at its own design's output, the cell once made 7% more
  // carbon than was used and bought ~0.07 kg of CO2 per kg of titanium to do it.)
  assert.equal(ev.purchasedIntermediates.join(), '');
  const ticl4 = ev.integration.find(i => i.supplierId === 'ticl4');
  assert.equal(ticl4.integration.map(i => i.supplierId).join(), 'co2-carbon');
  const co2PerKgTicl4 = app.FoundryPathways.PATHWAYS.find(p => p.id === 'ticl4').coproducts.find(c => c.product === 'co2').kgPerKg;
  const co2Fed = ev.internalUse.filter(u => u.product === 'co2').reduce((t, u) => t + u.kgPerYear, 0);
  assert.ok(Math.abs(co2Fed - co2PerKgTicl4 * ticl4.needKgPerYear) < 1e-6 * co2Fed, `${co2Fed} vs ${co2PerKgTicl4 * ticl4.needKgPerYear}`);
  assert.equal(ev.internalUse.map(u => u.product).sort().join(), 'chlorine,co2,magnesium');
  assert.ok(!ev.sales.some(s => s.product === 'chlorine' || s.product === 'magnesium' || s.product === 'co2'));
  assert.equal(ev.feedsKgPerYear.filter(f => f.usdPerKg >= 0).map(f => f.id).sort().join(), 'rutile');
  // The cost breakdown of the nested tree adds up to the plant's gross cost.
  const row = app.FoundryCompany.abundanceScoreboard(input, { sizeMultiple: 100 }).rows.find(r => r.product === 'titanium'); // the first buyer tier: every tier is the same plant
  const sum = row.costItems.reduce((t, i) => t + i.usdPerKg, 0);
  assert.ok(row.costItems.every(i => i.usdPerKg >= 0) && sum > row.lcopUsdPerKg && sum < row.lcopUsdPerKg * 1.05, `${sum} vs ${row.lcopUsdPerKg}`);
});
