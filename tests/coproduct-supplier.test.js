// A plant can take a feed from the coproduct of a unit it builds to sell something else
// (integration.coproductSuppliers): PVC's chlorine from a chlor-alkali cell room that sells caustic.
const test = require('node:test');
const assert = require('node:assert/strict');
const app = require('../scripts/lib/node-app.cjs').loadApp();

const C = app.FoundryCompany;
const S = app.Store;
const input = scenario => {
  const config = structuredClone(S.toConfig({ ...S.defaults(), ...scenario }));
  config.build.allowPathways = null;
  return { pathways: app.FoundryPathways.PATHWAYS, markets: app.FoundryMarkets.MARKETS, sites: app.FoundrySites.SITES, config };
};

test('frontier PVC takes its chlorine from an on-site cell room and sells the caustic', () => {
  const ev = C.evaluateAtYear(input(S.FRONTIER), 'pvc', 'morocco-dakhla', 1e6, 0);
  const item = ev.integration.find(i => i.feedId === 'chlorine-feed');
  assert.ok(item?.coproduct, 'chlorine comes from a coproduct supplier');
  assert.equal(item.supplierId, 'chlor-alkali');
  assert.equal(item.soldProduct, 'caustic');
  const pvc = app.FoundryPathways.PATHWAYS.find(p => p.id === 'pvc');
  const cell = app.FoundryPathways.PATHWAYS.find(p => p.id === 'chlor-alkali');
  const cl2PerKg = pvc.feeds.find(f => f.id === 'chlorine-feed').kgPerKg;
  const cl2PerCaustic = cell.coproducts.find(c => c.product === 'chlorine').kgPerKg;
  // The cell room is sized so its chlorine just covers the PVC plant.
  assert.ok(Math.abs(item.supplierKgPerDay - 1e6 * cl2PerKg / cl2PerCaustic) < 1);
  assert.ok(!ev.feedsKgPerYear.some(f => f.id === 'chlorine-feed' && !f.via), 'no chlorine is bought');
  // The cell room and the PVC plant are each firmed on their own, so the cell room runs a few percent
  // more hours a year; the chlorine left over is sold.
  const spare = (ev.sales.find(s => s.product === 'chlorine')?.kgPerYear || 0) / ev.annualKg;
  assert.ok(spare < 0.1 * cl2PerKg, `spare chlorine ${spare}`);
  const caustic = ev.sales.find(s => s.product === 'caustic').kgPerYear / ev.annualKg;
  assert.ok(caustic >= cl2PerKg / cl2PerCaustic - 1e-6 && caustic < 1.1 * cl2PerKg / cl2PerCaustic, `caustic ${caustic}`);
  assert.ok(Math.abs(ev.internalUse.find(u => u.feedId === 'chlorine-feed').kgPerYear / ev.annualKg - cl2PerKg) < 1e-6);
  assert.ok(item.makeUsdPerKg < item.buyUsdPerKg);
});

test('today the cell room pays on batteries at 2025 prices; at $400/kWh PVC buys its chlorine', () => {
  // The cell room runs steady, so its night power comes from the battery: its price decides make or buy.
  const ev = C.evaluateAtYear(input({}), 'pvc', 'namibia-walvis-bay', 1e6, 0);
  const item = ev.integration.find(i => i.coproduct);
  assert.equal(item?.supplierId, 'chlor-alkali');
  assert.ok(item.makeUsdPerKg < item.buyUsdPerKg);
  const dear = input({});
  dear.config.utilization = { ...(dear.config.utilization || {}), battery: { ...(dear.config.utilization?.battery || {}), usdPerKWh: 400 } }; // at $350 making it still wins, $0.292 against $0.30/kg bought
  const old = C.evaluateAtYear(dear, 'pvc', 'namibia-walvis-bay', 1e6, 0);
  assert.ok(!old.integration.some(i => i.coproduct));
  assert.ok(old.feedsKgPerYear.some(f => f.id === 'chlorine-feed'));
});

test('methanol-to-propylene takes the MTO design', () => {
  const syn = require('../engine/designs/synthesis.js');
  const o = syn.simulatorOverride(syn.PRESETS.lean.params);
  assert.deepEqual(o.mtp, o.mto);
  assert.ok(o.mtp.capexFactor > 0 && o.mtp.flexible !== undefined);
});
