// Lime and cement sell near where they are made: a price-ladder tier with `countries` is a region,
// and a plant gets its own region's price and is judged against its own region's sites.
const test = require('node:test');
const assert = require('node:assert/strict');
const app = require('../scripts/lib/node-app.cjs').loadApp();

const C = app.FoundryCompany;
const S = app.Store;
const SITES = app.FoundrySites.SITES;
const MARKETS = app.FoundryMarkets.MARKETS;
const input = () => {
  const config = structuredClone(S.toConfig({ ...S.defaults() }));
  config.build.allowPathways = null;
  return { pathways: app.FoundryPathways.PATHWAYS, markets: MARKETS, sites: SITES, config };
};
const country = id => SITES.find(s => s.id === id).country;
const tierPrice = (product, id) => MARKETS[product].priceLadder.find(t => t.id === id).usdPerKg;

test('a lime plant sells at its own region\'s price', () => {
  const at = site => C.evaluateAtYear(input(), 'lime', site, 100e3, 0).priceUsdPerKg;
  const near = (a, b) => assert.ok(Math.abs(a / b - 1) < 0.01, `${a} vs ${b}`);
  near(at('texas-corpus-christi'), tierPrice('lime', 'us'));
  near(at('spain-almeria'), tierPrice('lime', 'high-income'));
  near(at('chile-mejillones'), tierPrice('lime', 'rest'));
});

test('a plant that fills its region sells at the lowest tier\'s price', () => {
  const us = MARKETS.lime.worldDemandTPerYear * MARKETS.lime.priceLadder.find(t => t.id === 'us').share;
  const small = C.evaluateAtYear(input(), 'lime', 'texas-corpus-christi', 0.05 * us * 1000 / 365, 0).priceUsdPerKg;
  const half = C.evaluateAtYear(input(), 'lime', 'texas-corpus-christi', 0.5 * us * 1000 / 365, 0).priceUsdPerKg;
  const over = C.evaluateAtYear(input(), 'lime', 'texas-corpus-christi', 1.2 * us * 1000 / 365, 0).priceUsdPerKg;
  assert.ok(half < small && small < tierPrice('lime', 'us') && small > 0.95 * tierPrice('lime', 'us'));
  assert.equal(over, tierPrice('lime', 'rest'));
});

test('the scoreboard judges each regional tier on a site in that region', () => {
  const board = S.abundance(S.defaults());
  for (const product of ['lime', 'cement']) {
    const ladder = MARKETS[product].priceLadder;
    const listed = new Set(ladder.flatMap(t => t.countries || []));
    for (const tier of ladder) {
      const row = board.rows.find(r => r.key === `${product}:${tier.id}`);
      assert.ok(row, `${product}:${tier.id}`);
      if (tier.anySite) continue;
      if (tier.countries) assert.ok(tier.countries.includes(country(row.siteId)), `${row.key} at ${row.siteId}`);
      else assert.ok(!listed.has(country(row.siteId)), `${row.key} at ${row.siteId}`);
      assert.ok(Math.abs(row.costRatio - row.lcopUsdPerKg / tier.usdPerKg) < 1e-9);
    }
  }
});

test('the cement plant costs its quoted $ per kg/day at the size it was quoted for, and more below it', () => {
  const p = app.FoundryPathways.PATHWAYS.find(x => x.id === 'cement');
  const node = p.flowsheet.nodes.find(n => n.unit === 'cement');
  assert.ok(Math.abs(node.capexRefKgPerDay / (2e9 / 365) - 1) < 0.01);
  const perKgDay = size => C.evaluateAtYear(input(), 'cement', 'texas-corpus-christi', size, 0).capex.byTech.process / size;
  const atSource = perKgDay(2e9 / 365);
  assert.ok(Math.abs(atSource / node.capexUsdPerKgDay - 1) < 0.35, `at source ${atSource}`);
  assert.ok(perKgDay(100e3) > 1.5 * atSource);
});
