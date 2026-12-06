const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('../engine/designs/carbon.js');
const { PATHWAYS } = require('../data/pathways.js');
const { within, near } = require('./helpers.js');

const today = D.design(D.PRESETS.today.params);
const lean = D.design(D.PRESETS.lean.params);

test('four electrons per carbon: charge, reversible and thermoneutral voltage', () => {
  within(D.KAH_PER_KG, 4 * 96485 / 12.011 / 3600, 1e-9);
  within(D.E_REV_V, 1.022, 2e-3);
  within(today.thermodynamicKWhPerKg, 9.12, 5e-3);
  assert.ok(D.E_TN_V < D.E_REV_V + 0.01);
  near(today.co2KgPerKg, 44.0095 / 12.011, 1e-9);
  near(today.oxygenKgPerKg + 1, today.co2KgPerKg, 1e-4, 'mass balance');
});

test("today's cell reproduces the measured energy of lithium carbonate cells", () => {
  // 12.8–20.5 kWh/kg C at 0.05–0.3 A/cm², at the cell (no auxiliaries).
  const at = j => D.design({ ...D.PRESETS.today.params, currentDensityAPerCm2: j }).cellKWhPerKg;
  within(at(0.05), 12.8, 0.02);
  within(at(0.3), 20.5, 0.02);
  assert.ok(today.cellVoltage > 1.8 && today.cellVoltage < 1.95);
});

test('the recipe is today\'s cell', () => {
  const p = PATHWAYS.find(x => x.id === 'co2-carbon');
  const recipe = D.RECIPE['co2-carbon'];
  within(p.electricityKWhPerKg, recipe.kWhPerKg, 1e-6);
  within(p.capexByTechUsdPerKgDay.process, recipe.usdPerKgDay, 1e-3);
  within(today.vsRecipe.capexFactor, 1, 0.01);
  within(today.vsRecipe.energyFactor, 1, 0.01);
  within(today.consumablesUsdPerKgC, p.variableOmUsdPerKg, 0.01);
  assert.ok(!p.feeds.some(f => f.id === 'hydrogen-feed'), 'no hydrogen');
  assert.ok(p.coproducts.some(c => c.product === 'oxygen'));
});

test('the cell heats itself above a minimum current density, and a heater fills in below it', () => {
  for (const d of [today, lean]) {
    assert.ok(d.selfHeating && d.heat.heaterKWh === 0);
    assert.ok(d.minCurrentDensityAPerCm2 < d.params.currentDensityAPerCm2);
    const below = D.heatBalance(d.params, d.minCurrentDensityAPerCm2 * 0.8);
    assert.ok(below.heaterKWh > 0);
    near(D.heatBalance(d.params, d.minCurrentDensityAPerCm2).heaterKWh, 0, 1e-3);
  }
  // Energy in = thermoneutral chemistry + heat: source heat accounts for everything above 1.02 V.
  const h = lean.heat;
  near(lean.cellKWhPerKg, D.E_TN_V * D.KAH_PER_KG + h.sourceKWh, 1e-9);
});

test('the lean cell rides through the night molten; today\'s does not', () => {
  assert.equal(lean.flexible, true);
  assert.equal(today.flexible, false);
  assert.ok(lean.night.dawnC > lean.params.freezeC && today.night.dawnC < today.params.freezeC);
  assert.equal(D.design({ shellLossKWPerM2: 0.4 }).flexible, false);
});

test('Bosch equilibrium falls with temperature and the routes rank as the physics says', () => {
  assert.ok(D.boschEquilibrium(500, 1.5) > D.boschEquilibrium(650, 1.5) && D.boschEquilibrium(650, 1.5) > D.boschEquilibrium(800, 1.5));
  within(D.boschEquilibrium(650, 1.5), 0.35, 0.05);
  for (const preset of ['today', 'lean']) {
    const [direct, bosch, methane] = D.routes(D.PRESETS[preset].params, { usdPerKWh: 0.01 });
    // The methane detour is Bosch with an extra reactor: never less electricity.
    assert.ok(methane.kWhPerKg > bosch.kWhPerKg && bosch.kWhPerKg > direct.kWhPerKg, preset);
    assert.ok(direct.floorKWhPerKg < bosch.floorKWhPerKg);
    assert.equal(direct.hydrogenKgPerKg, 0);
    assert.ok(bosch.ironInCarbon > 0.03 && direct.ironInCarbon === 0);
    for (const r of [direct, bosch, methane]) near(r.usdPerKg, r.capitalUsdPerKg + r.energyUsdPerKg + r.feedUsdPerKg + r.consumablesUsdPerKg, 1e-9);
  }
  // Hand-built with a pure lithium melt the direct cell is the dearest; lean it is the cheapest.
  const t = D.routes(D.PRESETS.today.params, { usdPerKWh: 0.03 });
  const l = D.routes(D.PRESETS.lean.params, { usdPerKWh: 0.008, co2UsdPerKg: 0.016 });
  assert.ok(t[0].usdPerKg > t[1].usdPerKg && t[0].usdPerKg > t[2].usdPerKg);
  assert.ok(l[0].usdPerKg < l[1].usdPerKg && l[0].usdPerKg < l[2].usdPerKg);
});

test('current density: the optimum respects self-heating and moves with the price of power', () => {
  const cheap = D.optimizeCurrentDensity({}, { usdPerKWh: 0.005 });
  const dear = D.optimizeCurrentDensity({}, { usdPerKWh: 0.05 });
  assert.ok(cheap.currentDensityAPerCm2 > dear.currentDensityAPerCm2);
  assert.ok(dear.currentDensityAPerCm2 >= D.minCurrentDensity({}) - 0.01);
});
