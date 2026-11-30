const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('../engine/designs/soec.js');
const { close, rank, VIEW_TEST, withApp } = require('./helpers.js');

const KWH_PER_KG_PER_V = 2 * 96485.33212 / 2.01588 / 3600;

test('the cell runs as close to thermoneutral as its current-density limit allows', () => {
  const free = D.design({ maxCurrentDensity: 10 });
  close(free.cellVoltage, D.V_TN, 1e-12);
  close(free.kWhParts.stackHeat, 0, 1e-12);
  const capped = D.design({ maxCurrentDensity: 1 });
  assert.ok(capped.cellVoltage < D.V_TN);
  // Below thermoneutral the reaction's heat is made up electrically: the stack's total is thermoneutral.
  close(capped.kWhParts.cell + capped.kWhParts.stackHeat, KWH_PER_KG_PER_V * D.V_TN / capped.params.faradaicEfficiency, 1e-9);
  // Less area per kW at higher current density.
  assert.ok(D.design({ maxCurrentDensity: 2 }).activeM2PerKW < capped.activeM2PerKW);
  close(capped.activeM2PerKW, 0.1 / (capped.cellVoltage * capped.currentDensityAPerCm2), 1e-12);
});

test('steam raising: the methanator covers the water reacted, the stack pays for what passes unreacted', () => {
  const d = D.design(D.PRESETS.lean.params);
  close(d.steam.methanatorKWhPerKg, 2.86 / (4 * 2.01588 / 16.04246), 1e-9);
  assert.ok(D.design({ steamUtilization: 0.7 }).steam.deficitKWhPerKg > d.steam.deficitKWhPerKg);
  // Sun-following holds the stacks hot overnight; baseload does not.
  assert.ok(d.kWhParts.standby > 0);
  assert.equal(D.design({ operation: 'baseload' }).kWhParts.standby, 0);
});

test('today lands near the recipe pack; the lean design is far cheaper and follows the sun', () => {
  const today = D.design(D.PRESETS.today.params);
  const lean = D.design(D.PRESETS.lean.params);
  assert.ok(today.vsRecipe.capexFactor > 0.7 && today.vsRecipe.capexFactor < 1.4, `today ×${today.vsRecipe.capexFactor}`);
  assert.ok(Math.abs(today.vsRecipe.energyFactor - 1) < 0.1, `today energy ×${today.vsRecipe.energyFactor}`);
  assert.ok(lean.capexUsdPerKgDay < today.capexUsdPerKgDay / 3);
  assert.equal(today.flexible, false);
  assert.equal(lean.flexible, true);
  for (const d of [today, lean]) assert.ok(d.idiotIndex > 1);
  // Faster degradation means more stack replacements.
  assert.ok(D.design({ degradationPctPerKh: 1 }).replacementUsdPerKW > lean.replacementUsdPerKW);
});

test('the design re-prices only the soec unit: heat-integrated e-methane, not other electrolysis', () => {
  const units = D.simulatorOverride(D.PRESETS.lean.params);
  const pathways = require('../data/pathways.js').PATHWAYS.filter(p => ['soec-sabatier', 'sabatier', 'green-hydrogen'].includes(p.id));
  const at = config => Object.fromEntries(rank(config, { pathways }).map(r => [r.pathwayId, r.lcopUsdPerKg]));
  const recipe = at({});
  const designed = at({ designs: { units } });
  assert.ok(designed['soec-sabatier'] < recipe['soec-sabatier']);
  close(designed.sabatier, recipe.sabatier, 1e-12);
  close(designed['green-hydrogen'], recipe['green-hydrogen'], 1e-12);
  // The recipe itself: the methanator's heat raises the stack's steam, so it needs less electricity than PEM.
  const P = Object.fromEntries(pathways.map(p => [p.id, p]));
  assert.ok(P['soec-sabatier'].electricityKWhPerKg < P.sabatier.electricityKWhPerKg - 5);
  const steam = P['soec-sabatier'].flowsheet.edges.find(e => e.kind === 'heat' && e.from === 'sabatier' && e.to === 'soec');
  assert.ok(steam && steam.kWhPerKg > 2.8, 'methanator heat to the stack');
});

test('plant view draws the heat-integrated plant, drawing check clean', VIEW_TEST, () => withApp(async ({ page, base, errors }) => {
  const ds = encodeURIComponent(JSON.stringify({ soec: { preset: 'lean', overrides: {} }, synthesis: { preset: 'lean', overrides: {} } }));
  await page.goto(`${base}#/plant/soec-sabatier?ds=${ds}`);
  await page.waitForSelector('.v-plant svg.pid');
  const r = await page.evaluate(() => {
    const svg = document.querySelector('.v-plant svg.pid');
    return { check: svg.dataset.checkProblems, soec: [...svg.querySelectorAll('text')].some(t => /EL-/.test(t.textContent)) };
  });
  assert.equal(r.check, '0');
  assert.ok(r.soec, 'the stack is drawn and tagged');
  assert.deepEqual(errors, []);
}));

test('designs that capitalize catalyst or stack replacements drop the recipe\'s flat variable O&M', () => {
  const S = require('../engine/designs/synthesis.js');
  const F = require('../engine/designs/fischer-tropsch.js');
  const overrides = [D.simulatorOverride(D.PRESETS.lean.params), S.simulatorOverride(S.PRESETS.lean.params), F.simulatorOverride(F.PRESETS.lean.params)];
  for (const units of overrides) for (const [unit, o] of Object.entries(units)) assert.equal(o.variableOmFactor, 0, unit);
  // The recipe's soec line is its stack replacements: the design's capex carries them instead.
  const pathways = require('../data/pathways.js').PATHWAYS.filter(p => p.id === 'soec-sabatier');
  const node = pathways[0].flowsheet.nodes.find(n => n.unit === 'soec');
  assert.ok(node.variableOmUsdPerKg > 0);
  const lcop = units => rank({ designs: { units } }, { pathways })[0].lcopUsdPerKg;
  const soec = D.simulatorOverride(D.PRESETS.lean.params);
  const kept = lcop({ soec: { ...soec.soec, variableOmFactor: 1 } });
  assert.ok(kept - lcop(soec) > 0.9 * node.variableOmUsdPerKg, `${kept} vs ${lcop(soec)}`);
});
