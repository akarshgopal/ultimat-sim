const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../engine/company.js');
const { companyData, cheapPv, close } = require('./helpers.js');
const { MARKETS } = require('../data/markets.js');

const board = config => C.abundanceScoreboard({ ...companyData(), config });

test('abundance scoreboard: every world market once, tonnage adds up, blockers explain blocked tonnage', () => {
  const s = board({});
  const keys = s.rows.map(r => r.key);
  assert.equal(new Set(keys).size, keys.length);
  const products = s.rows.map(r => r.product);
  assert.ok(!products.includes('ndpr-oxide-separated'), 'grouped markets are scored under their group');
  const t = s.totals;
  assert.ok(Math.abs(t.feasibleT + t.blockedT + t.uncoveredT - t.worldDemandT) < 1);
  assert.ok(t.abundantT <= t.feasibleT);
  for (const r of s.rows.filter(x => x.lcopUsdPerKg !== undefined)) {
    // The cost items are the whole gross cost per kg, split, largest first.
    const items = r.costItems.reduce((a, i) => a + i.usdPerKg, 0);
    const gross = Object.values(r.costBreakdownUsdPerKg).reduce((a, v) => a + v, 0);
    assert.ok(Math.abs(items - gross) < 1e-6 * Math.max(1, gross), `${r.product}: ${items} vs ${gross}`);
    assert.equal(r.blocker, r.costItems[0]);
    // A price-ladder tier is judged at its own price; other markets by NPV at today's price.
    if (r.tier) assert.equal(r.status === 'feasible' || r.status === 'abundant', r.costRatio <= 1);
    else assert.equal(r.status === 'feasible' || r.status === 'abundant', r.npv >= 0);
  }
  const blockedT = s.blockers.reduce((a, b) => a + b.worldDemandT, 0);
  assert.ok(Math.abs(blockedT - t.blockedT) < 1);
  // Urea made from bought ammonia is held back by the ammonia, not by the urea reactor.
  assert.equal(s.rows.find(r => r.product === 'urea').blocker.kind, 'feed');
});

test('a laddered market is scored tier by tier and sells at its marginal buyer\'s price', () => {
  const s = board({});
  const tiers = s.rows.filter(r => r.product === 'methane');
  const ladder = MARKETS.methane.priceLadder;
  assert.equal(tiers.length, ladder.length);
  const demand = tiers.reduce((a, r) => a + r.worldDemandT, 0);
  close(demand, C.marketDemandT(MARKETS.methane, C.DEFAULTS.startYear), 1e-9);
  // Same plant, so a tier is feasible exactly when its price covers the cost.
  for (const r of tiers) assert.equal(r.status !== 'blocked', r.lcopUsdPerKg <= r.priceUsdPerKg);
  // The company walks down the ladder as its share grows.
  const cfg = C.mergeConfig({});
  close(C.realizedPrice(cfg, MARKETS.methane, null, 0), ladder[0].usdPerKg);
  close(C.realizedPrice(cfg, MARKETS.methane, null, ladder[0].share + ladder[1].share / 2), ladder[1].usdPerKg);
  close(C.realizedPrice(cfg, MARKETS.methane, null, 0.5), ladder[ladder.length - 1].usdPerKg);
  close(C.realizedPrice(cfg, MARKETS.methane, null, 2), ladder[ladder.length - 1].usdPerKg);
});

test('cheaper electricity and a lean electrolyzer make more of the world\'s tonnage feasible', () => {
  const today = board({});
  const pv = cheapPv();
  const cheap = board({ pv });
  const lean = board({ pv, designs: { units: { electrolyzer: { capexFactor: 0.03, energyFactor: 1 } } } });
  assert.ok(cheap.totals.feasibleT >= today.totals.feasibleT);
  assert.ok(lean.totals.feasibleT > today.totals.feasibleT);
  assert.ok(lean.totals.feasibleT >= cheap.totals.feasibleT);
  const h2 = b => b.rows.find(r => r.product === 'hydrogen');
  assert.ok(h2(lean).lcopUsdPerKg < h2(cheap).lcopUsdPerKg);
});

test('coproduct credit counts only what the coproduct’s world market can absorb', () => {
  const SITES = require('../data/sites.js').SITES;
  const pathway = {
    id: 'twin', name: 'Twin', product: 'widget', refSiteId: SITES[0].id, refOutputKgPerDay: 1000,
    electricityKWhPerKg: 1, heatKWhPerKg: 0, feeds: [], capexByTechUsdPerKgDay: { process: 50 },
    fixedOmFracPerYear: 0.03, variableOmUsdPerKg: 0, assetLifeYears: 25,
    coproducts: [{ id: 'gizmo', product: 'gizmo', kgPerKg: 4, usdPerKg: 1 }],
  };
  const market = (t, price) => ({ worldDemandTPerYear: t, demandYear: 2027, growthPerYear: 0, priceUsdPerKg: price, priceElasticity: 0 });
  const score = gizmoT => C.abundanceScoreboard({ pathways: [pathway], sites: SITES,
    markets: { widget: market(1e6, 1), gizmo: market(gizmoT, 1) } }).rows.find(r => r.product === 'widget');
  // Making 1 Mt of widget yields 4 Mt of gizmo: a 4 Mt gizmo market takes all of it, a 1 Mt market a quarter.
  const all = score(4e6);
  const quarter = score(1e6);
  close(quarter.lcopUsdPerKg - all.lcopUsdPerKg, 3, 1e-6); // $3/kg of credit on 3 kg/kg that cannot be sold
  assert.ok(all.lcopUsdPerKg < 0, 'with room for its coproduct the plant is paid to make widgets');
});

test('standalone oxygen and solar sea salt cover markets that were coproduct-only or brine-bound', () => {
  const today = board({});
  const salt = today.rows.find(r => r.product === 'salt');
  assert.equal(salt.pathwayId, 'sea-salt');
  assert.equal(salt.status, 'abundant');
  const oxygen = today.rows.find(r => r.product === 'oxygen');
  assert.equal(oxygen.pathwayId, 'oxygen-asu');
  assert.ok(oxygen.costRatio > 0.5 && oxygen.costRatio < 1.5, String(oxygen.costRatio));
  const frontier = board({ pv: cheapPv() });
  assert.ok(frontier.rows.find(r => r.product === 'oxygen').costRatio < oxygen.costRatio);
});

test('a co-product-only market counts as made up to what the plants making other materials yield at world scale', () => {
  const s = board({});
  const P = new Map(companyData().pathways.map(p => [p.id, p]));
  const ok = r => r.status === 'feasible' || r.status === 'abundant';
  for (const made of s.rows.filter(r => r.madeAsCoproduct)) {
    const market = made.key.replace(/:coproduct$/, '');
    // Its supply: each feasible row's best plant, built to that row's whole demand, times its co-product yield.
    const supply = s.rows.filter(r => ok(r) && !r.madeAsCoproduct && r.pathwayId)
      .reduce((t, r) => t + (P.get(r.pathwayId).coproducts || []).filter(c => c.product === market).reduce((a, c) => a + c.kgPerKg, 0) * r.worldDemandT, 0);
    close(made.coproductSupplyT, supply, 1e-9);
    const rest = s.rows.find(r => r.key === market);
    const demand = made.worldDemandT + (rest && rest.status === 'coproduct' ? rest.worldDemandT : 0);
    close(made.worldDemandT, Math.min(demand, supply), 1e-9);
    // As made as its makers: abundant only if every row that yields it is.
    const makers = s.rows.filter(r => !r.madeAsCoproduct && made.coproductOf.includes(r.pathwayId) && ok(r));
    assert.equal(made.status, makers.every(r => r.status === 'abundant') ? 'abundant' : 'feasible');
    assert.ok(made.coproductOf.length && made.coproductOf.every(id => P.has(id)));
  }
  // Today, sea-salt ponds (abundant salt) yield part of the gypsum market.
  const gypsum = s.rows.find(r => r.key === 'gypsum:coproduct');
  assert.ok(gypsum && gypsum.coproductOf.includes('sea-salt'));
  const t = s.totals;
  assert.ok(Math.abs(t.feasibleT + t.blockedT + t.uncoveredT - t.worldDemandT) < 1);
});

test('a build pick takes the top score, near-ties (within 0.1%) to the larger plant, skipping options that do not fit', () => {
  const opts = [{ sizeKgPerDay: 100 }, { sizeKgPerDay: 1000 }, { sizeKgPerDay: 500 }, { sizeKgPerDay: 5000 }];
  const all = () => true;
  // 1000 is within 0.1% of the top (100's) score and larger; 5000 is too far below.
  assert.equal(C.selectBuild(opts, [10, 9.995, 9.99, 9], all), opts[1]);
  assert.equal(C.selectBuild(opts, [10, 9.95, 9.95, 9], all), opts[0]);
  // A pick that does not fit its markets is dropped; the next near-tie or score takes its place.
  assert.equal(C.selectBuild(opts, [10, 9.995, 9.999, 9], o => o !== opts[1]), opts[2]);
  assert.equal(C.selectBuild(opts, [10, 9.995, 9.999, 9], o => o === opts[3]), opts[3]);
  assert.equal(C.selectBuild(opts, [10, 9.995, 9.999, 9], () => false), null);
  assert.equal(C.selectBuild(opts, [-Infinity, -Infinity, -Infinity, -Infinity], all), null);
});
