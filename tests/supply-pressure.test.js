// Designed H₂ / CO₂ consumers compress from the pressure their input really arrives at in each plant:
// on-site from an electrolyzer (at that design's outlet), bought (H₂ 30 bar, CO₂ 15 bar), or made in-house
// by a captive supplier (DAC CO₂ ~1 bar). The design's override carries its factors across a ladder of
// supply pressures (Company.withSupplyCurves); the engine reads them per plant (Company.asBuiltPathway).
const assert = require('node:assert/strict');
const test = require('node:test');
const Company = require('../engine/company.js');
const { companyData, close, VIEW_TEST, withApp } = require('./helpers.js');

const input = companyData();
const design = f => require(`../engine/designs/${f}.js`);
const lean = f => ({ ...(design(f).PRESETS.lean.params || {}) });
const byId = new Map(input.pathways.map(p => [p.id, p]));
const units = () => ({
  ...design('electrolyzer').simulatorOverride(lean('electrolyzer')), // atmospheric: 1.05 bar
  ...Company.withSupplyCurves(design('synthesis'), lean('synthesis'), { H2: 'h2SupplyBar', CO2: 'co2SupplyBar' }),
  ...Company.withSupplyCurves(design('fischer-tropsch'), lean('fischer-tropsch'), { H2: 'h2SupplyBar', CO2: 'co2SupplyBar' }),
  ...Company.withSupplyCurves(design('dri-shaft'), lean('dri-shaft'), { H2: 'h2SupplyBarAbs' }),
});
const at = (config, id) => {
  const p = byId.get(id);
  return Company.evaluateAtYear({ ...input, config }, id, p.refSiteId || 'chile-mejillones', 100 * p.refOutputKgPerDay, 0);
};
const strip = u => Object.fromEntries(Object.entries(u).map(([k, v]) => { const { supplyCurves, ...rest } = v; return [k, rest]; }));

test('withSupplyCurves: the factors across supply pressures, from the design itself', () => {
  const u = units();
  const c = u.methanol.supplyCurves;
  assert.deepEqual(Object.keys(c).sort(), ['CO2', 'H2']);
  assert.equal(c.H2.refBar, 1.05);
  // At the reference pressure the curve is the override.
  const ref = c.H2.points.find(([bar]) => bar === 1.05);
  close(ref[1], u.methanol.capexFactor, 1e-12);
  close(ref[2], u.methanol.energyFactor, 1e-12);
  // Each point is the design run at that pressure; energy falls as the supply rises.
  const syn = design('synthesis').simulatorOverride({ ...lean('synthesis'), h2SupplyBar: 15 });
  const p15 = c.H2.points.find(([bar]) => bar === 15);
  close(p15[2], syn.methanol.energyFactor, 1e-12);
  for (let i = 1; i < c.H2.points.length; i++) assert.ok(c.H2.points[i][2] <= c.H2.points[i - 1][2] + 1e-12);
  // A unit the pressure does not touch carries no curve (MTO takes methanol, not H₂).
  assert.equal(u.mto.supplyCurves, undefined);
});

test('a plant reads its designed units at the pressure its H₂ and CO₂ really arrive at', () => {
  const config = { designs: { units: units() } };
  const cfg = Company.mergeConfig(config);
  // green-mto: H₂ from the on-site lean electrolyzer (1.05 bar, the reference), CO₂ bought at 15 bar.
  const ev = at({ ...config, integration: { enabled: false } }, 'green-mto');
  const built = Company.asBuiltPathway(byId.get('green-mto'), cfg, ev.integration, byId);
  assert.deepEqual(built.supplyBars.methanol, { H2: 1.05, CO2: 15 });
  const designed = Company.designedPathway(byId.get('green-mto'), cfg);
  const node = (p, id) => p.flowsheet.nodes.find(n => n.id === id);
  assert.ok(node(built, 'methanol').kWhPerKg < node(designed, 'methanol').kWhPerKg, 'less CO₂ compression from 15 bar');
  // The ratio is the curve's: factors at 15 bar over factors at the reference.
  const pts = config.designs.units.methanol.supplyCurves.CO2.points;
  const e15 = pts.find(([b]) => b === 15)[2];
  const eRef = pts[0][2];
  close(node(built, 'methanol').kWhPerKg / node(designed, 'methanol').kWhPerKg, (config.designs.units.methanol.energyFactor + e15 - eRef) / config.designs.units.methanol.energyFactor, 1e-9);
  // …and the plant is cheaper than with the factors held at the 1.05 bar reference.
  const fixed = at({ designs: { units: strip(config.designs.units) }, integration: { enabled: false } }, 'green-mto');
  assert.ok(ev.lcopUsdPerKg < fixed.lcopUsdPerKg, `${ev.lcopUsdPerKg} vs ${fixed.lcopUsdPerKg}`);
  // Bought H₂ at 30 bar (h2-dri, ft-liquids buying): the make-up compressor mostly goes.
  for (const id of ['h2-dri', 'ft-liquids']) {
    const a = at({ ...config, integration: { enabled: false } }, id);
    const b = at({ designs: { units: strip(config.designs.units) }, integration: { enabled: false } }, id);
    const bars = Company.asBuiltPathway(byId.get(id), cfg, a.integration, byId).supplyBars;
    assert.equal(Object.values(bars)[0].H2, 30, id);
    assert.ok(a.lcopUsdPerKg < b.lcopUsdPerKg, id);
  }
  // On-site DAC CO₂ (~1 bar) and lean electrolyzer H₂ (1.05 bar) are the reference: no change.
  const m = at(config, 'methanol');
  assert.equal(Company.asBuiltPathway(byId.get('methanol'), cfg, m.integration, byId), Company.designedPathway(byId.get('methanol'), cfg));
});

test('made in-house: the captive supplier’s outlet sets the pressure', () => {
  const config = { designs: { units: units() }, integration: { mode: 'always' } };
  const cfg = Company.mergeConfig(config);
  const ev = at(config, 'ft-liquids');
  const feeds = ev.integration.map(i => i.feedId).sort();
  assert.deepEqual(feeds, ['co2-feed', 'hydrogen-feed']);
  // Captive DAC CO₂ at ~1 bar and captive electrolysis H₂ at the lean electrolyzer's 1.05 bar: the
  // reference pressures, so the designed factors stand.
  const built = Company.asBuiltPathway(byId.get('ft-liquids'), cfg, ev.integration, byId);
  assert.equal(built, Company.designedPathway(byId.get('ft-liquids'), cfg));
  // Bought instead: 30 bar H₂, 15 bar CO₂.
  const bought = Company.asBuiltPathway(byId.get('ft-liquids'), cfg, [], byId);
  assert.deepEqual(bought.supplyBars['ft-liquids'], { H2: 30, CO2: 15 });
});

test('the app records the curves, keeps a pressure the user set, and builds them once per design set', VIEW_TEST, () => withApp(async ({ page, base, errors }) => {
  await page.goto(`${base}#/designs`);
  await page.waitForFunction(() => globalThis.Store);
  const r = await page.evaluate(() => {
    const cfg = ds => Store.toConfig({ ...Store.defaults(), ds }).designs.units;
    const lean = { preset: 'lean', overrides: {} };
    const auto = cfg({ synthesis: lean, urea: lean });
    const pinned = cfg({ synthesis: { preset: 'lean', overrides: { co2SupplyBar: 15 } } });
    return {
      auto: Object.keys(auto.methanol.supplyCurves || {}).sort(),
      urea: Object.keys(auto.urea.supplyCurves || {}),
      pinned: Object.keys(pinned.methanol.supplyCurves || {}),
      same: cfg({ synthesis: lean, urea: lean }) === auto,
    };
  });
  assert.deepEqual(r.auto, ['CO2', 'H2']);
  assert.deepEqual(r.urea, ['CO2']);
  assert.deepEqual(r.pinned, ['H2'], 'a CO₂ pressure the user set is not re-read per plant');
  assert.ok(r.same, 'memoized: the same design set gives the same units object');
  assert.deepEqual(errors, []);
}));
