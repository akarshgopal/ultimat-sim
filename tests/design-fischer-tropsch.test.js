const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('../engine/designs/fischer-tropsch.js');
const E = require('../engine/designs/electrolyzer.js');
const Company = require('../engine/company.js');
const PlantDesign = require('../engine/plant-design.js');
const { close, rank, lcop, companyData, VIEW_TEST, withApp } = require('./helpers.js');

const input = companyData();
const lean = D.PRESETS.lean.params;
const leanUnits = () => ({ ...E.simulatorOverride(E.PRESETS.lean.params), ...D.simulatorOverride(lean) });
const mass = es => es.reduce((t, e) => t + (e.substances || []).reduce((a, [, v]) => a + v, 0), 0);

test('physics: RWGS equilibrium, chain growth, and a loop whose carbon balances', () => {
  // van 't Hoff with ΔH° +41.2 kJ/mol, ΔG°298 +28.6 kJ/mol: K ≈ 2.4 at 900 °C, < 1 below ~820 °C.
  assert.ok(D.rwgsK(900) > 2 && D.rwgsK(900) < 3, `${D.rwgsK(900)}`);
  assert.ok(D.rwgsK(700) < 1 && D.rwgsK(700) < D.rwgsK(900), 'endothermic: hotter converts more');
  const eq = D.rwgsEquilibrium({ co2: 1, h2: 3 }, 900);
  close(eq.extent ** 2 / ((1 - eq.extent) * (3 - eq.extent)), D.rwgsK(900), 1e-9);
  // ASF: higher α → fewer lights; the split sums to one.
  const a = D.ftSelectivity(0.85, 0.04, 0.92);
  const b = D.ftSelectivity(0.92, 0.04, 0.92);
  assert.ok(b.lights < a.lights && b.wax > a.wax);
  close(a.lights + a.product, 1, 1e-12);
  for (const params of [D.PRESETS.today.params, lean, { ...lean, purgeFraction: 0.1 }, { ...lean, rwgsHeating: 'fired' }]) {
    const L = D.design(params).loop;
    // Fresh carbon leaves only as product, purge or furnace fuel.
    close(L.product + L.purgedC + L.burnedC, 1, 1e-9);
  }
  // Burning tail gas for the 900 °C heat, or purging more, loses carbon.
  const ce = p => D.design({ ...lean, ...p }).carbonEfficiency;
  assert.ok(ce({ rwgsHeating: 'fired' }) < ce({}) - 0.05, 'fired furnace burns ≥ 5% of the carbon');
  assert.ok(ce({ purgeFraction: 0.08 }) < ce({ purgeFraction: 0.02 }));
  assert.ok(ce({ lightsReformed: 0.3 }) < ce({ lightsReformed: 0.8 }), 'unreformed lights build up and leave with the purge');
  // A pressurized H₂ supply removes most feed compression.
  assert.ok(D.design({ ...lean, h2SupplyBar: 30 }).kWhParts.h2Compression < 0.01);
});

test('presets: today lands near (above) the recipe, lean is cheaper, more efficient, and honest about heat', () => {
  const today = D.design(D.PRESETS.today.params);
  const l = D.design(lean);
  // The recipe is IEA's 890 USD/kW-liquid scaled to 100 t/day with the engine's 0.85 law ($233 per kg/day),
  // all of it diesel. Per kg of diesel, a stick-built e-FT train with a fired RWGS furnace prices ~2.5× that:
  // ~1.8× per kg of liquids, and a third of its liquids is naphtha.
  assert.ok(today.vsRecipe.capexFactor > 0.6 && today.vsRecipe.capexFactor < 3.5, `today ×${today.vsRecipe.capexFactor}`);
  assert.equal(today.flexible, false);
  assert.equal(l.flexible, true);
  assert.ok(l.installedUsdPerKgDay < today.installedUsdPerKgDay / 2, `${l.installedUsdPerKgDay} vs ${today.installedUsdPerKgDay}`);
  assert.ok(l.idiotIndex > 1 && l.idiotIndex < today.idiotIndex);
  // Carbon: no real loop reaches the recipe's 100%; today's furnace burns tail gas, lean reforms it.
  assert.ok(today.carbonEfficiency > 0.75 && today.carbonEfficiency < 0.9, `today CE ${today.carbonEfficiency}`);
  assert.ok(l.carbonEfficiency > 0.93 && l.carbonEfficiency < 0.99, `lean CE ${l.carbonEfficiency}`);
  // The RWGS heat the recipe's 0.22 kWh/kg leaves out: ≥ 41.2 kJ per mol of fresh CO₂, electric in lean.
  const fresh = 12 / 0.17034 / l.carbonEfficiency / l.dieselShare; // mol CO₂ per kg diesel
  assert.ok(l.kWhParts.rwgsHeat > fresh * 41.2 / 3600 / 0.95, `${l.kWhParts.rwgsHeat} kWh/kg`);
  assert.ok(l.kWhParts.steamTurbine < 0, 'surplus FT steam makes power');
  assert.ok(l.kWhPerKg > 1.5 && l.kWhPerKg < 5, `${l.kWhPerKg}`);
  assert.equal(today.kWhParts.rwgsHeat, 0, 'fired: the heat is tail gas, not electricity');
  // Feed: H₂ and CO₂ in proportion to carbon lost, plus hydrocracking H₂.
  const o = D.simulatorOverride(lean)['ft-liquids'];
  // Per kg of diesel: carbon lost, and the naphtha made with it.
  close(o.inputFactors.CO2, 1 / l.carbonEfficiency / l.dieselShare, 1e-9);
  assert.ok(o.inputFactors.H2 >= o.inputFactors.CO2);
  close(l.feed.co2KgPerKg, 12 * 44.01 / 170.34 / l.carbonEfficiency / l.dieselShare, 1e-9);
  // Naphtha (C₅–C₉ and a fifth of the cracked wax) is a quarter of what the loop makes; the lean design
  // reforms 60% of it back to syngas and sells the rest at its own price.
  assert.ok(l.dieselShare > 0.8 && l.dieselShare < 0.9, `${l.dieselShare}`);
  const sell = D.design({ ...lean, naphthaRecycle: 0 });
  assert.ok(sell.dieselShare > 0.65 && sell.dieselShare < 0.8, `${sell.dieselShare}`);
  close(o.coproductOutputs[0].kgPerKg, 1 / l.dieselShare - 1, 1e-12);
  assert.equal(o.coproductOutputs[0].usdPerKg, 0.65);
  close(o.outputFactors.H2O, 1 / l.dieselShare, 1e-12);
  const sel = D.ftSelectivity(0.9, 0.04, 0.92, 0.8);
  close(sel.diesel + sel.naphtha, sel.product, 1e-12);
  assert.ok(D.ftSelectivity(0.93, 0.04, 0.92).dieselShare > D.ftSelectivity(0.86, 0.04, 0.92).dieselShare, 'longer chains: more distillate');
  // Installed $ per kg/day falls with scale.
  const at = S => D.design({ ...lean, scaleKgPerDay: S }).installedUsdPerKgDay;
  assert.ok(at(5000) > at(50000) && at(50000) > at(500000));
});

test('naphtha recycle: reformed back to syngas, carbon kept, more diesel per kg CO₂, more heat', () => {
  const at = r => D.design({ ...lean, naphthaRecycle: r });
  const [a, b, c] = [at(0), at(0.6), at(1)];
  for (const d of [a, b, c]) close(d.loop.product + d.loop.purgedC + d.loop.burnedC, 1, 1e-9);
  assert.ok(c.dieselShare > 0.999 && c.naphthaKgPerKg < 1e-9, 'all of it recycled: diesel only');
  assert.ok(a.dieselShare < b.dieselShare && b.dieselShare < c.dieselShare);
  assert.ok(Math.abs(c.carbonEfficiency - a.carbonEfficiency) < 0.01, 'naphtha carbon is recycled, not lost');
  // Per kg diesel: less feed (no naphtha made from it), more reforming heat.
  assert.ok(c.feed.co2KgPerKg < a.feed.co2KgPerKg && c.feed.h2KgPerKg < a.feed.h2KgPerKg);
  assert.ok(c.kWhParts.rwgsHeat > a.kWhParts.rwgsHeat);
  // Diesel-only, the feed is the recipe's stoichiometry over the carbon efficiency (plus hydrocracking H₂).
  close(c.feed.co2KgPerKg, 12 * 44.01 / 170.34 / c.carbonEfficiency, 1e-9);
});

test('inputFactors scale the supply chain: bought feeds, or the electrolyzer and the RO behind it', () => {
  const cfg = Company.mergeConfig({ designs: { units: leanUnits() } });
  const f = D.simulatorOverride(lean)['ft-liquids'].inputFactors;
  // Bought H₂ and CO₂ (ft-liquids): the feeds grow; a purge to flare carries the extra out.
  const bought = input.pathways.find(p => p.id === 'ft-liquids');
  const b = Company.designedPathway(bought, cfg);
  const feed = (p, id) => p.feeds.find(x => x.id === id).kgPerKg;
  close(feed(b, 'hydrogen-feed'), feed(bought, 'hydrogen-feed') * f.H2, 1e-9);
  close(feed(b, 'co2-feed'), feed(bought, 'co2-feed') * f.CO2, 1e-9);
  const purge = b.flowsheet.edges.find(e => e.to === 'ft-liquids-purge');
  // The extra input leaves as more water, the naphtha co-product, and what is left to flare.
  const o = D.simulatorOverride(lean)['ft-liquids'];
  const into = (p, sub) => mass(p.flowsheet.edges.filter(e => e.to === 'ft-liquids' && e.substances?.[0]?.[0] === sub));
  const water = p => mass(p.flowsheet.edges.filter(e => e.from === 'ft-liquids' && e.substances?.[0]?.[0] === 'H2O'));
  const naphtha = b.flowsheet.edges.find(e => e.to === 'ft-liquids-naphtha');
  close(mass([naphtha]), o.coproductOutputs[0].kgPerKg, 1e-12);
  close(water(b), water(bought) * o.outputFactors.H2O, 1e-9);
  close(mass([purge]), into(bought, 'H2') * (f.H2 - 1) + into(bought, 'CO2') * (f.CO2 - 1) - (water(b) - water(bought)) - mass([naphtha]), 1e-9);
  assert.ok(mass([purge]) > 0);
  assert.deepEqual(b.coproducts.find(c => c.id === 'naphtha'), { id: 'naphtha', product: 'naphtha', kgPerKg: o.coproductOutputs[0].kgPerKg, usdPerKg: 0.65 });
  assert.equal(b.flowsheet.nodes.find(n => n.id === 'ft-liquids-naphtha').disposition, 'coproduct');
  assert.equal(b.flowsheet.nodes.find(n => n.id === 'ft-liquids-purge').disposition, 'waste');
  // On-site H₂ (green-ft): the electrolyzer grows with the H₂ it must make, with its O₂, its water and the
  // seawater and RO behind that; its share of the plant's capex and electricity follows.
  const green = input.pathways.find(p => p.id === 'green-ft');
  const g = Company.designedPathway(green, cfg);
  const node = (p, id) => p.flowsheet.nodes.find(n => n.id === id);
  for (const id of ['electrolyzer', 'swro']) {
    close(node(g, id).capexUsdPerKgDay, node(green, id).capexUsdPerKgDay * f.H2, 1e-9);
    close(node(g, id).kWhPerKg, node(green, id).kWhPerKg * f.H2, 1e-9);
  }
  close(g.coproducts.find(c => c.id === 'oxygen').kgPerKg, green.coproducts.find(c => c.id === 'oxygen').kgPerKg * f.H2, 1e-9);
  close(feed(g, 'seawater'), feed(green, 'seawater') * f.H2, 1e-9);
  close(feed(g, 'co2-feed'), feed(green, 'co2-feed') * f.CO2, 1e-9);
  close(g.capexByTechUsdPerKgDay.electrolyzer, green.capexByTechUsdPerKgDay.electrolyzer + node(green, 'electrolyzer').capexUsdPerKgDay * (f.H2 - 1), 1e-9);
  close(g.electricityKWhPerKg - green.electricityKWhPerKg, (node(green, 'electrolyzer').kWhPerKg + node(green, 'swro').kWhPerKg) * (f.H2 - 1), 1e-9);
  // Every unit still balances as well as the recipe did.
  for (const n of g.flowsheet.nodes.filter(x => x.kind === 'converter')) {
    const imbalance = p => Math.abs(mass(p.flowsheet.edges.filter(e => e.to === n.id && e.kind === 'material')) - mass(p.flowsheet.edges.filter(e => e.from === n.id && e.kind === 'material')));
    assert.ok(imbalance(g) <= imbalance(green) * f.H2 + 1e-9, `${n.id}: ${imbalance(g)} vs recipe ${imbalance(green)}`);
  }
  // No factors, no change; and memoized per design set.
  assert.equal(Company.designedPathway(green, Company.mergeConfig({})), green);
  assert.equal(Company.designedPathway(green, cfg), g);
});

test('override moves only the diesel recipes, and the plant design itemizes the designed plant exactly', () => {
  const units = leanUnits();
  const base = rank({ designs: { units: E.simulatorOverride(E.PRESETS.lean.params) } });
  const designed = rank({ designs: { units } });
  for (const id of ['ft-liquids', 'green-ft']) assert.notEqual(lcop(designed, id), lcop(base, id), id);
  for (const id of ['green-hydrogen', 'green-ammonia', 'green-mto']) close(lcop(designed, id), lcop(base, id), 1e-9);
  // The designed loop compresses its own H₂: the simulator prices no compressor for it.
  const inp = { ...input, config: { designs: { units } } };
  const { ev, pkg } = PlantDesign.forPlant(Company, inp, 'green-ft', 'chile-mejillones', 100000);
  assert.equal(ev.compression, null);
  const sum = (xs, fn) => xs.reduce((t, x) => t + fn(x), 0);
  close(sum(pkg.tea.capexItems, i => i.usd), ev.capex.total, 1e-9);
  close(sum(pkg.tea.opexLines, l => l.usd), ev.opex.total, 1e-9);
  close(sum(pkg.tea.lcop, l => l.usdPerKg), ev.lcopUsdPerKg, 1e-9);
  assert.ok(pkg.streams.some(s => s.to === 'ft-liquids-purge'), 'the purge is a stream on the drawing');
});

test('plant view draws the designed loop: purge to flare, drawing check clean', VIEW_TEST, () => withApp(async ({ page, base, errors }) => {
  const ds = encodeURIComponent(JSON.stringify({ 'fischer-tropsch': { preset: 'lean', overrides: {} }, electrolyzer: { preset: 'lean', overrides: {} } }));
  await page.goto(`${base}#/plant/green-ft?ds=${ds}`);
  await page.waitForSelector('.v-plant svg.pid');
  const r = await page.evaluate(() => {
    const svg = document.querySelector('.v-plant svg.pid');
    return { check: svg.dataset.checkProblems, purge: [...svg.querySelectorAll('.pid-item text')].some(t => /purge/.test(t.textContent)) };
  });
  assert.equal(r.check, '0');
  assert.ok(r.purge);
  assert.deepEqual(errors, []);
}));

test('a captive supplier makes the feed a design needs: feedFactors scale it, 0 removes it', () => {
  // ft-liquids buys H₂; with integration 'always' a captive electrolysis plant makes it.
  const size = 100000;
  const recipeKg = input.pathways.find(p => p.id === 'ft-liquids').feeds.find(f => f.id === 'hydrogen-feed').kgPerKg;
  const h2Item = factor => {
    const units = factor == null ? {} : { 'ft-liquids': { feedFactors: { 'hydrogen-feed': factor } } };
    const ev = Company.evaluateAtYear({ ...input, config: { integration: { mode: 'always' }, designs: { units } } }, 'ft-liquids', 'chile-mejillones', size, 0);
    return ev.integration.find(i => i.feedId === 'hydrogen-feed');
  };
  close(h2Item(null).kgPerDay, recipeKg * size, 1e-9);
  close(h2Item(0.5).kgPerDay, recipeKg * 0.5 * size, 1e-9);
  assert.equal(h2Item(0), undefined, 'a removed feed needs no supplier');
});
