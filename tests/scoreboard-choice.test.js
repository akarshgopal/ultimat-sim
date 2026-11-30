// The abundance scoreboard chooses a design knob per scenario where only world scale can (a design's
// SCOREBOARD_CHOICE; the app builds an override at each value). The FT design's naphtha recycle: reform
// more naphtha when the world naphtha market is smaller.
const assert = require('node:assert/strict');
const test = require('node:test');
const Company = require('../engine/company.js');
const { companyData, cheapPv, VIEW_TEST, withApp } = require('./helpers.js');
const Bom = require('../data/bom.js');

const F = require('../engine/designs/fischer-tropsch.js');
const E = require('../engine/designs/electrolyzer.js');
const input = companyData();

// As the store builds them: the lean FT override at its preset, with the others as variants.
function ftUnits() {
  const params = { ...F.PRESETS.lean.params };
  const at = q => F.simulatorOverride(q)['ft-liquids'];
  const base = at(params);
  base.choice = { naphthaRecycle: params.naphthaRecycle };
  base.variants = F.SCOREBOARD_CHOICE.values.filter(v => v !== params.naphthaRecycle).map(v => ({ choice: { naphthaRecycle: v }, override: at({ ...params, naphthaRecycle: v }) }));
  return { ...E.simulatorOverride(E.PRESETS.lean.params), 'ft-liquids': base };
}
const diesel = (naphthaMt, units) => {
  const markets = { ...input.markets, naphtha: { ...input.markets.naphtha, worldDemandTPerYear: naphthaMt * 1e6 } };
  // The diesel recipes and their captive suppliers only, to keep it quick.
  // At the frontier: 10× cheaper PV and the idiot-index squeeze (as tests/design-synthesis.test.js), where
  // the naphtha credit matters; at today's PV reforming it all is cheapest at any market size.
  const ABSOLUTE = ['pv', 'battery', 'thermalStore', 'h2Storage'];
  const floors = Object.fromEntries(Object.keys(Bom.CLASSES).map(cls => [cls, ABSOLUTE.includes(cls) ? { materialsUsdPerUnit: Bom.materialsUsdPerUnit(cls) } : { floorFraction: Bom.floorFraction(cls) }]));
  const config = { pv: cheapPv(), idiotIndex: { target: 1.5, floors }, designs: { units }, build: { allowPathways: ['ft-liquids', 'green-ft', 'green-hydrogen', 'dac-co2'] } };
  return Company.abundanceScoreboard({ ...input, markets, config }, { sizeMultiple: 100 }).rows.find(r => r.product === 'diesel');
};

test('the scoreboard reforms more FT naphtha when the world naphtha market is smaller', { timeout: 240000 }, () => {
  const units = ftUnits();
  const big = diesel(293, units);
  const small = diesel(150, units);
  assert.equal(big.designChoice.unit, 'ft-liquids');
  assert.ok(small.designChoice.naphthaRecycle > big.designChoice.naphthaRecycle, `${small.designChoice.naphthaRecycle} vs ${big.designChoice.naphthaRecycle}`);
  // Each pick is at least as cheap as the preset alone (no variants) at that market size.
  const preset = { ...units, 'ft-liquids': { ...units['ft-liquids'], variants: [] } };
  for (const mt of [293, 150]) {
    const chosen = diesel(mt, units);
    assert.ok(chosen.lcopUsdPerKg <= diesel(mt, preset).lcopUsdPerKg + 1e-12, `${mt} Mt`);
    assert.equal(chosen.pathwayCount, 2, 'variants are not counted as recipes');
  }
  // Its cost items are computed with the chosen variant's configuration: the FT unit's item is there.
  assert.ok(big.costItems.some(i => i.kind === 'unit' && i.id === 'ft-liquids'));
});

test('the app builds the variants, and a recycle share the user set stays fixed', VIEW_TEST, () => withApp(async ({ page, base, errors }) => {
  await page.goto(`${base}#/designs`);
  await page.waitForFunction(() => globalThis.Store);
  const r = await page.evaluate(() => {
    const cfg = ds => Store.toConfig({ ...Store.defaults(), ds }).designs.units['ft-liquids'];
    const auto = cfg({ 'fischer-tropsch': { preset: 'lean', overrides: {} } });
    const pinned = cfg({ 'fischer-tropsch': { preset: 'lean', overrides: { naphthaRecycle: 0.6 } } });
    return { choice: auto.choice, values: auto.variants.map(v => v.choice.naphthaRecycle), pinned: pinned.variants };
  });
  assert.deepEqual(r.choice, { naphthaRecycle: 0.6 });
  assert.deepEqual(r.values, [0, 0.2, 0.4, 0.8, 1]);
  assert.equal(r.pinned, undefined);
  assert.deepEqual(errors, []);
}));
