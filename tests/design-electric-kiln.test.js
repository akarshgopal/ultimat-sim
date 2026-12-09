const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('../engine/designs/electric-kiln.js');
const C = require('../engine/company.js');
const { close, companyData } = require('./helpers.js');

const DATA = companyData();

test('the recipe basis is the cement node; the kiln is a firmed thermal unit', () => {
  const node = DATA.pathways.find(p => p.id === 'cement').flowsheet.nodes.find(n => n.unit === 'cement');
  assert.equal(node.capexUsdPerKgDay, D.RECIPE.cement.usdPerKgDay);
  assert.equal(node.kWhPerKg, D.RECIPE.cement.kWhPerKg);
  const o = D.simulatorOverride(D.PRESETS.lean.params).cement;
  assert.equal(o.flexible, false);
  assert.equal(o.thermal, true);
});

test('heat balance: recovery, exhaust and shell move the kiln heat the right way; today matches CemZero', () => {
  const heat = params => D.design(params).balance.heatMJ;
  assert.ok(heat({ coolerRecovery: 0.6 }) > heat({ coolerRecovery: 0.85 }));
  assert.ok(heat({ exhaustKgPerKg: 2.2 }) > heat({ exhaustKgPerKg: 0.52 }));
  assert.ok(heat({ shellLossMJPerKg: 0.45 }) > heat({ shellLossMJPerKg: 0.25 }));
  // Never below the theoretical heat of clinker formation.
  assert.ok(heat({ coolerRecovery: 1, exhaustKgPerKg: 0, shellLossMJPerKg: 0 }) >= D.DEFAULTS.reactionMJPerKg - 1e-12);
  // CemZero (2018): 3.3 GJ of electricity per t clinker in a non-optimized electrified flowsheet.
  const today = D.design(D.PRESETS.today.params);
  assert.ok(today.balance.electricHeatMJ > 3.0 && today.balance.electricHeatMJ < 3.5, `today ${today.balance.electricHeatMJ} GJe/t`);
  // A fuel-fired kiln's exhaust (2.2 kg/kg) puts the balance near the recipe's ~3.4 GJ/t.
  close(heat({ ...D.PRESETS.today.params, exhaustKgPerKg: 2.2, exhaustC: 330 }), 3.4, 0.08);
});

test('presets: today lands near the recipe, lean beats it on energy and capex', () => {
  const today = D.design(D.PRESETS.today.params);
  const lean = D.design(D.PRESETS.lean.params);
  close(today.recipeUsdPerKgDay, D.recipeAtSize(today.params.plantKgPerDay), 1e-12);
  assert.ok(Math.abs(today.vsRecipe.capexFactor - 1) < 0.15, `today capex ×${today.vsRecipe.capexFactor}`);
  assert.ok(Math.abs(today.vsRecipe.energyFactor - 1) < 0.1, `today energy ×${today.vsRecipe.energyFactor}`);
  assert.ok(lean.vsRecipe.capexFactor < 1 && lean.vsRecipe.energyFactor < 0.85);
});

test('the lean kiln makes clinker cheaper in the scoreboard and leaves other pathways alone', () => {
  const board = units => C.abundanceScoreboard({ ...DATA, config: { designs: { units } } });
  const base = board({});
  const lean = board(D.simulatorOverride(D.PRESETS.lean.params));
  const cost = (b, key) => b.rows.find(r => r.key === key).lcopUsdPerKg;
  assert.ok(cost(lean, 'cement:china') < cost(base, 'cement:china') * 0.9);
  for (const key of ['hydrogen', 'ammonia', 'salt:us']) close(cost(lean, key), cost(base, key), 1e-9);
});

test('day calciner: the calciner follows the sun into a hot-meal silo; it pays only where batteries are dear', () => {
  const steady = D.design(D.PRESETS.today.params);
  const day = D.design({ ...D.PRESETS.today.params, operation: 'day-calciner' });
  assert.equal(steady.sunShare, null);
  assert.equal(D.simulatorOverride(D.PRESETS.today.params).cement.sunShare, undefined);
  // The night's lost recovery is made up by the calciner, so the kiln uses more electricity, none of it from a brick store.
  close(day.balance.heatMJ - steady.balance.heatMJ, D.DEFAULTS.nightRecoveryLossMJPerKg, 1e-12);
  assert.equal(day.storeShare, 0);
  assert.ok(day.sunShare.energy > 0.5 && day.sunShare.energy < 0.6, `sun energy ${day.sunShare.energy}`);
  assert.ok(day.sunShare.capex > 0.2 && day.sunShare.capex < 0.3, `sun capex ${day.sunShare.capex}`);
  // On the array that can be ordered in 2026 (the first cement line's): with the dearer average array the
  // extra electricity costs more than the battery saved.
  const A = require('../engine/designs/solar-array.js');
  const o = A.pvOverride(A.PRESETS['lean-2026'].params);
  const pv = { capexUsdPerKWp: o.capexUsdPerKWp, floorUsdPerKWp: o.materialsUsdPerKWp, fixedOmFracPerYear: o.fixedOmFracPerYear, landHaPerKWp: o.landHaPerKWp, lifeYears: o.lifeYears, lcoeRefYieldKWhPerKWpYear: o.lcoeRefYieldKWhPerKWpYear, array: o.array };
  const cost = (operation, battery) => C.evaluateAtYear({ ...DATA, config: {
    pv,
    designs: { units: D.simulatorOverride({ ...D.PRESETS.today.params, plantKgPerDay: 3e6, operation }) },
    ...(battery ? { utilization: { battery: { usdPerKWh: battery } } } : {}),
  } }, 'cement', 'eritrea-assab', 3e6, 0);
  assert.ok(cost('day-calciner').lcopUsdPerKg > cost('steady').lcopUsdPerKg);
  const dear = cost('day-calciner', 200);
  assert.equal(dear.utilization.strategy, 'sun-following');
  assert.ok(dear.lcopUsdPerKg < cost('steady', 200).lcopUsdPerKg);
  const stored = ev => ev.utilization.batteryKWh + (ev.utilization.thermalKWh || 0);
  assert.ok(stored(dear) < 0.7 * stored(cost('steady', 200)), `${stored(dear)} vs ${stored(cost('steady', 200))}`);
});
