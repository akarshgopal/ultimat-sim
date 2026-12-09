const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('../engine/designs/electric-lime-kiln.js');
const C = require('../engine/company.js');
const { close, companyData } = require('./helpers.js');

const DATA = companyData();

test('the lime recipe is the design\'s today plant', () => {
  const node = DATA.pathways.find(p => p.id === 'lime').flowsheet.nodes.find(n => n.unit === 'lime-kiln');
  assert.equal(node.capexUsdPerKgDay, D.RECIPE['lime-kiln'].usdPerKgDay);
  assert.equal(node.kWhPerKg, D.RECIPE['lime-kiln'].kWhPerKg);
  assert.equal(node.capexRefKgPerDay, D.RECIPE['lime-kiln'].sourceKgPerDay);
  const today = D.design(D.PRESETS.today.params);
  assert.ok(Math.abs(today.vsRecipe.capexFactor - 1) < 0.01, `capex ×${today.vsRecipe.capexFactor}`);
  assert.ok(Math.abs(today.vsRecipe.energyFactor - 1) < 0.01, `energy ×${today.vsRecipe.energyFactor}`);
  const o = D.simulatorOverride(D.PRESETS.lean.params)['lime-kiln'];
  assert.equal(o.flexible, false);
  assert.equal(o.thermal, true);
});

test('heat balance: never below calcination, inside the fuel-fired range today', () => {
  const heat = params => D.design(params).balance.heatMJ;
  close(D.CALCINATION_MJ_PER_KG_CAO, 3.18, 0.01);
  assert.ok(heat({ coolerRecovery: 1, exhaustC: 25, shellLossMJPerKg: 0 }) >= 0.95 * D.CALCINATION_MJ_PER_KG_CAO - 1e-12);
  assert.ok(heat({ coolerRecovery: 0.5 }) > heat({ coolerRecovery: 0.9 }));
  assert.ok(heat({ exhaustC: 400 }) > heat({ exhaustC: 150 }));
  // Fuel-fired shaft kilns: 3.6–4.2 GJ/t (EU benchmark study).
  const today = heat(D.PRESETS.today.params);
  assert.ok(today > 3.6 && today < 4.2, `today ${today} GJ/t`);
  // The returning gas and lime cannot preheat the stone alone.
  const b = D.design(D.PRESETS.lean.params).balance;
  assert.ok(b.preheatFromGasMJ < b.preheatNeedMJ);
});

test('the electric plant costs within a few percent of the fuel-fired one unless heaters are dear', () => {
  const factor = usd => D.design({ ...D.PRESETS.today.params, heaterUsdPerKW: usd }).vsFuelPlant.capexFactor;
  assert.ok(factor(240) > 1.02 && factor(240) < 1.08, String(factor(240)));
  assert.ok(factor(100) < 1);
  assert.ok(factor(1000) > 1.3);
  const lean = D.design(D.PRESETS.lean.params);
  assert.ok(lean.vsFuelPlant.capexFactor < 1 && lean.kWhPerKg < D.design(D.PRESETS.today.params).kWhPerKg);
});

test('the lean kiln makes lime cheaper in the scoreboard and leaves other pathways alone', () => {
  const board = units => C.abundanceScoreboard({ ...DATA, config: { designs: { units } } });
  const base = board({});
  const lean = board(D.simulatorOverride(D.PRESETS.lean.params));
  const cost = (b, key) => b.rows.find(r => r.key === key).lcopUsdPerKg;
  assert.ok(cost(lean, 'lime:us') < cost(base, 'lime:us'));
  for (const key of ['hydrogen', 'cement:china']) close(cost(lean, key), cost(base, key), 1e-9);
});

test('day operation: a larger kiln burning in sun hours loses more through its shell and costs more than storage', () => {
  const steady = D.design(D.PRESETS.today.params);
  const day = D.design({ ...D.PRESETS.today.params, operation: 'day' });
  assert.equal(steady.sunShare, null);
  assert.equal(steady.balance.holdMJ, 0);
  // Shell loss × 3^(2/3); two thirds of it falls in the hours the kiln is held hot.
  close(day.balance.shellMJ, steady.balance.shellMJ * 3 ** (2 / 3), 1e-12);
  close(day.balance.holdMJ, day.balance.shellMJ * 2 / 3, 1e-12);
  assert.ok(day.sunShare.energy > 0.8 && day.sunShare.energy < 0.95);
  assert.ok(day.sunShare.capex > 0.4 && day.sunShare.capex < 0.55);
  const cost = operation => C.evaluateAtYear({ ...DATA, config: {
    designs: { units: D.simulatorOverride({ ...D.PRESETS.today.params, plantKgPerDay: 319e3, operation }) },
  } }, 'lime', 'texas-corpus-christi', 319e3, 0);
  const d = cost('day');
  assert.ok(d.lcopUsdPerKg > cost('steady').lcopUsdPerKg);
  // Tripling the kiln costs more than the battery that carries it: the firmed plant is the cheaper of the two.
  assert.equal(d.utilization.strategy, 'firmed');
});
