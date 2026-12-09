const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('../engine/designs/alumina-refinery.js');
const C = require('../engine/company.js');
const U = require('../engine/utilization.js');
const { close, companyData } = require('./helpers.js');

const DATA = companyData();

test('the Bayer recipe is the design\'s today plant, heat shares included', () => {
  const node = DATA.pathways.find(p => p.id === 'aluminium').flowsheet.nodes.find(n => n.unit === 'bayer-alumina');
  assert.equal(node.capexUsdPerKgDay, D.RECIPE['bayer-alumina'].usdPerKgDay);
  assert.equal(node.kWhPerKg, D.RECIPE['bayer-alumina'].kWhPerKg);
  const today = D.design(D.PRESETS.today.params);
  close(today.vsRecipe.capexFactor, 1, 1e-12);
  close(today.vsRecipe.energyFactor, 1, 1e-12);
  // 3.5 kWh per kg alumina, split 63 / 31 / 6.
  close(today.perAlumina.total, 3.5, 0.01);
  close(today.perAlumina.steamNeed + today.perAlumina.calcination + today.perAlumina.motors, today.perAlumina.total, 1e-12);
  // The engine's own heat grades for the recipe unit.
  const g = U.DEFAULTS.heatGrades['bayer-alumina'];
  close(today.storeShare, g.storeShare, 1e-9);
  close(today.steamShare, g.steamShare, 1e-9);
});

test('today\'s override leaves the scoreboard where the recipe puts it', () => {
  const board = units => C.abundanceScoreboard({ ...DATA, config: { designs: { units } } });
  const base = board({});
  const same = board(D.simulatorOverride(D.PRESETS.today.params));
  const cost = (b, key) => b.rows.find(r => r.key === key).lcopUsdPerKg;
  close(cost(same, 'aluminium'), cost(base, 'aluminium'), 1e-9);
});

test('recompressed steam: electricity falls by the steam\'s share less 1/COP, and none of it is storable heat', () => {
  const today = D.design({});
  const lean = D.design(D.PRESETS.lean.params);
  close(lean.perAlumina.steamElec, today.perAlumina.steamNeed / 3.4, 1e-12);
  close(lean.kWhPerKg / today.kWhPerKg, 1 - 0.63 * (1 - 1 / 3.4), 1e-9);
  assert.equal(lean.steamShare, 0);
  // Only the calciner is left for a heat store.
  close(lean.storeShare, lean.perAlumina.calcination / lean.perAlumina.total, 1e-12);
  // The recovery plant: $180 per t/yr for a 5 GJ/t refinery, scaled to this one's 7.9 GJ/t of steam.
  close(lean.steamGJPerT, 7.94, 0.01);
  const recovery = lean.bom.find(x => x.part.startsWith('Steam recovery')).usd;
  close(recovery, 180 * (lean.steamGJPerT / 5) * 0.365 * 1.889, 1e-9);
  assert.ok(lean.vsRecipe.capexFactor > 1.15 && lean.vsRecipe.capexFactor < 1.25, String(lean.vsRecipe.capexFactor));
  // A boiler is a recovery plant with a COP of 1.
  close(D.design({ steamSupply: 'recovery', steamCop: 1 }).kWhPerKg, today.kWhPerKg, 1e-12);
});

test('pot heat: worth a little against boilers, nothing against recompressed steam', () => {
  const kWh = params => D.design(params).kWhPerKg;
  // 0.77 kWh of heat per kg aluminium for 0.2 kWh more in the pot.
  close(kWh({}) - kWh({ potHeat: true }), 0.77 - 0.2, 1e-9);
  const gain = kWh({ steamSupply: 'recovery' }) - kWh({ steamSupply: 'recovery', potHeat: true });
  close(gain, 0.77 / 3.4 - 0.2, 1e-9);
  assert.ok(gain < 0.05);
  // The pot's lost output is charged at the smelter's cost.
  const d = D.design({ potHeat: true });
  close(d.bom.find(x => x.part.startsWith('Smelter output')).usd, 1890 * 0.0105, 1e-9);
  // Pot heat never exceeds the steam the refinery needs.
  assert.ok(D.design({ potHeat: true, potHeatKWhPerKgAl: 100 }).perAlumina.steamMade === 0);
});

test('a design\'s own steam share reaches the store fit', () => {
  const cfg = U.mergeCfg({});
  const lean = D.simulatorOverride(D.PRESETS.lean.params)['bayer-alumina'];
  const fit = U.storeFit('bayer-alumina', cfg, lean);
  close(fit.share, lean.storeShare, 1e-12);
  assert.equal(fit.steam, undefined);
  const today = U.storeFit('bayer-alumina', cfg, D.simulatorOverride({})['bayer-alumina']);
  close(today.steam, 0.63, 1e-9);
});

test('steam recovery makes aluminium cheaper and leaves other pathways alone', () => {
  const board = units => C.abundanceScoreboard({ ...DATA, config: { designs: { units } } });
  const base = board({});
  const lean = board(D.simulatorOverride(D.PRESETS.lean.params));
  const cost = (b, key) => b.rows.find(r => r.key === key).lcopUsdPerKg;
  assert.ok(cost(lean, 'aluminium') < cost(base, 'aluminium') * 0.97);
  for (const key of ['hydrogen', 'cement:china']) close(cost(lean, key), cost(base, key), 1e-9);
});
