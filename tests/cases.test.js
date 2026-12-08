// Every shipped case factory builds, solves with closed balances, and prices to
// finite cash with installed CAPEX. Solved flows and CAPEX per case are pinned
// by tests/pathways.test.js (regenerates data/pathways.js from every case).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { solveOperation } = require('../engine/solve');
const { evaluateEconomics } = require('../engine/economics');
const { siteDeadSeaAbundance } = require('../cases/brine-hubs');

const CASES_DIR = path.join(__dirname, '..', 'cases');
// Units whose feeds/products are lumped pseudo-substances (clinker, bauxite,
// BOM glass/EVA/module): their reactions close mass by recipe, not elements
// (see tests/units-physics.test.js), so a graph containing one cannot close
// the element ledger.
const LUMPED_UNITS = new Set(['cement', 'lime-kiln', 'float-glass', 'bayer-alumina', 'pv-module']);

const FACTORIES = fs.readdirSync(CASES_DIR)
  .filter(file => file.endsWith('.js') && file !== '_shared.js')
  .flatMap(file => Object.entries(require(path.join(CASES_DIR, file)))
    .filter(([name, value]) => /^create\w+Case$/.test(name) && typeof value === 'function')
    .map(([name, build]) => ({ file, name, build })));

test('case discovery finds the factories', () => {
  assert.ok(FACTORIES.length >= 20, FACTORIES.map(item => item.name).join(','));
  assert.ok(FACTORIES.some(item => item.name === 'createDacCase'));
});

for (const { file, name, build } of FACTORIES) {
  test(`${file} ${name}: solves with closed balances and finite economics`, () => {
    const definition = build();
    const solved = solveOperation(definition);
    assert.equal(solved.convergence.converged, true);
    assert.ok(Math.abs(solved.balances.electricityKWh) < 1e-6, `electricity residual ${solved.balances.electricityKWh}`);
    assert.ok(Math.abs(solved.balances.heatKWh) < 1e-6, `heat residual ${solved.balances.heatKWh}`);
    assert.ok(Math.abs(solved.balances.chargeMol) < 1e-6, `charge residual ${solved.balances.chargeMol}`);
    if (!definition.graph.nodes.some(node => LUMPED_UNITS.has(node.unit))) {
      assert.ok(solved.balances.maxAbsResidual < 1e-6, JSON.stringify(solved.balances));
    }

    const cash = evaluateEconomics(definition, solved);
    for (const key of ['annualNetCash', 'annualRevenue', 'annualOperatingCost', 'annualizedCapex', 'installedCapex']) {
      assert.ok(Number.isFinite(cash[key]), `${key}=${cash[key]}`);
    }
    if (definition.graph.nodes.some(node => node.economics)) {
      assert.ok(cash.installedCapex > 0, `installedCapex ${cash.installedCapex}`);
      assert.ok(Math.abs(cash.annualNetCash - (cash.annualRevenue - cash.annualOperatingCost - cash.annualizedCapex)) < 1e-6);
    }
  });
}

function feeder(definition, node, port) {
  const edge = definition.graph.edges.find(item => item.to.node === node && item.to.port === port);
  assert.ok(edge, `${node}.${port} has a feed edge`);
  return definition.graph.nodes.find(item => item.id === edge.from.node);
}

const BY_NAME = Object.fromEntries(FACTORIES.map(item => [item.name, item.build]));

// On-site ("green") variants make their intermediate from an electrolyzer;
// the purchased variants buy it from a material-source.
const ROUTES = [
  { build: BY_NAME.createGreenAmmoniaCase, feeds: [['ammonia', 'hydrogen', 'electrolyzer']], absent: ['chlor-alkali'] },
  { build: siteDeadSeaAbundance, feeds: [['ammonia', 'hydrogen', 'chlor-alkali']], absent: ['electrolyzer'] },
  { build: BY_NAME.createGreenUreaCase, feeds: [['urea', 'ammonia', 'ammonia'], ['ammonia', 'hydrogen', 'electrolyzer'], ['ammonia', 'nitrogen', 'asu']] },
  { build: BY_NAME.createUreaCase, feeds: [['urea', 'ammonia', 'material-source']], absent: ['electrolyzer'] },
  { build: BY_NAME.createGreenFtCase, feeds: [['ft-liquids', 'hydrogen', 'electrolyzer']] },
  { build: BY_NAME.createFtLiquidsCase, feeds: [['ft-liquids', 'hydrogen', 'material-source']], absent: ['electrolyzer'] },
  { build: BY_NAME.createGreenMtoCase, feeds: [['mto', 'methanol', 'methanol'], ['methanol', 'hydrogen', 'electrolyzer']] },
  { build: BY_NAME.createMtoCase, feeds: [['mto', 'methanol', 'material-source']], absent: ['electrolyzer'] },
  { build: BY_NAME.createGreenH2DriCase, feeds: [['hydrogen-dri', 'hydrogen', 'electrolyzer']] },
  { build: BY_NAME.createH2DriCase, feeds: [['hydrogen-dri', 'hydrogen', 'material-source']], absent: ['electrolyzer'] },
  { build: BY_NAME.createSodaAshCase, feeds: [['soda-ash-carbonation', 'caustic', 'material-source'], ['soda-ash-carbonation', 'carbonDioxide', 'material-source']], absent: ['chlor-alkali'] },
  { build: BY_NAME.createPolyethyleneCase, feeds: [['pe-polymerization', 'ethylene', 'material-source']], absent: ['electrolyzer'] },
  { build: BY_NAME.createPropyleneCase, feeds: [['mtp', 'methanol', 'material-source']], absent: ['electrolyzer'] },
  { build: BY_NAME.createPolypropyleneCase, feeds: [['pp-polymerization', 'propylene', 'material-source']], absent: ['electrolyzer'] },
  { build: BY_NAME.createPvcCase, feeds: [['vcm-pvc', 'ethylene', 'material-source'], ['vcm-pvc', 'chlorine', 'material-source'], ['vcm-pvc', 'oxygen', 'material-source']], absent: ['electrolyzer'] },
  { build: BY_NAME.createEthanolCase, feeds: [['ethylene-hydration', 'ethylene', 'material-source'], ['ethylene-hydration', 'water', 'material-source']], absent: ['electrolyzer'] },
  { build: BY_NAME.createMegCase, feeds: [['meg-plant', 'ethylene', 'material-source'], ['meg-plant', 'oxygen', 'material-source'], ['meg-plant', 'water', 'material-source']], absent: ['electrolyzer'] },
  { build: BY_NAME.createParaxyleneCase, feeds: [['mta-px', 'methanol', 'material-source']], absent: ['electrolyzer'] },
  { build: BY_NAME.createPtaCase, feeds: [['pta-oxidation', 'paraxylene', 'material-source'], ['pta-oxidation', 'oxygen', 'material-source']], absent: ['electrolyzer'] },
  { build: BY_NAME.createPetCase, feeds: [['pet-polycondensation', 'pta', 'material-source'], ['pet-polycondensation', 'meg', 'material-source']], absent: ['electrolyzer'] },
  { build: BY_NAME.createAceticAcidCase, feeds: [['acetic-acid', 'methanol', 'material-source'], ['acetic-acid', 'co2', 'material-source'], ['acetic-acid', 'hydrogen', 'material-source']], absent: ['electrolyzer'] },
  { build: BY_NAME.createVinylAcetateCase, feeds: [['vam', 'ethylene', 'material-source'], ['vam', 'aceticAcid', 'material-source'], ['vam', 'oxygen', 'material-source']], absent: ['electrolyzer'] },
  { build: BY_NAME.createEvaCase, feeds: [['eva-film', 'ethylene', 'material-source'], ['eva-film', 'vinylAcetate', 'material-source']], absent: ['electrolyzer'] },
  { build: BY_NAME.createCo2CarbonCase, feeds: [['co2-carbon', 'co2', 'material-source']], absent: ['electrolyzer', 'sabatier'] },
  { build: BY_NAME.createMgElectrolysisCase, feeds: [['magnesium-smelter', 'magnesiumChloride', 'material-source']], absent: ['brine-minerals'] },
  { build: BY_NAME.createTicl4Case, feeds: [['ticl4-chlorination', 'rutile', 'material-source'], ['ticl4-chlorination', 'chlorine', 'material-source'], ['ticl4-chlorination', 'carbon', 'material-source']], absent: ['chlor-alkali'] },
];

test('green variants feed on-site intermediates; purchased variants buy them', () => {
  for (const { build, feeds, absent = [] } of ROUTES) {
    const definition = build();
    for (const [consumerUnit, port, upstreamUnit] of feeds) {
      const consumer = definition.graph.nodes.find(node => node.unit === consumerUnit);
      assert.ok(consumer, `${build.name} has ${consumerUnit}`);
      assert.equal(feeder(definition, consumer.id, port).unit, upstreamUnit, `${build.name} ${consumerUnit}.${port}`);
    }
    for (const unit of absent) {
      assert.ok(!definition.graph.nodes.some(node => node.unit === unit), `${build.name} has no ${unit}`);
    }
  }
});

// The co-location recipes: what each sells, per kg of its main product, and at which price.
const { streamMassKg } = require('../engine/model');
const tea = require('../data/tea-screening.js');

function sales(build) {
  const definition = build();
  const solved = solveOperation(definition);
  const cash = evaluateEconomics(definition, solved);
  const out = {};
  for (const node of definition.graph.nodes) {
    if (node.economics?.disposition !== 'sale') continue;
    out[node.id] = { kg: streamMassKg(solved.nodes[node.id].received), price: node.economics.unitPrice };
  }
  return { definition, solved, cash, out };
}

test('soda ash, carbon, magnesium and TiCl4 recipes sell their stoichiometric products at the screening prices', () => {
  const close = (actual, expected, label) => assert.ok(Math.abs(actual - expected) <= 1e-6 * Math.abs(expected), `${label}: ${actual} vs ${expected}`);

  const soda = sales(BY_NAME.createSodaAshCase).out;
  close(soda['soda-ash-product'].kg, 1000, 'soda ash');
  assert.equal(soda['soda-ash-product'].price, tea.prices['soda-ash'].value);
  // Sold and bought soda ash are one price, so make-vs-buy compares like with like.
  assert.equal(tea.prices['soda-ash'].value, tea.costs['soda-ash'].value);

  const carbon = sales(BY_NAME.createCo2CarbonCase);
  close(carbon.out['carbon-product'].kg, 1000, 'carbon');
  assert.equal(carbon.out['carbon-product'].price, tea.prices.carbon.value);
  assert.equal(tea.costs['carbon-feed'].value, tea.prices.carbon.value);
  // CO2 → C + O2: 1 mol CO2 per mol C from the purchased feed, no hydrogen, and the oxygen is sold.
  assert.equal(carbon.solved.nodes['hydrogen-feed'], undefined);
  close(carbon.out['cell-oxygen'].kg, 1000 * 31.9988 / 12.011, 'oxygen');
  close(streamMassKg(carbon.solved.nodes['co2-feed'].supplied), 1000 * 44.0095 / 12.011, 'co2');

  const mg = sales(BY_NAME.createMgElectrolysisCase).out;
  close(mg['magnesium-product'].kg, 1000, 'magnesium');
  close(mg['chlorine-product'].kg, 1000 * 70.9 / 24.305, 'chlorine');
  assert.equal(mg['magnesium-product'].price, tea.prices['magnesium-metal'].value);
  // Chlorine sells at the chlor-alkali price; the chloride feed costs what brine plants sell it for.
  assert.equal(mg['chlorine-product'].price, sales(BY_NAME.createChlorAlkaliCase).out['chlorine-product'].price);
  assert.equal(tea.costs['magnesium-chloride-feed'].value, tea.prices.magnesium.value);
  assert.equal(tea.costs['chlorine-feed'].value, tea.prices.chlorine.value);
  assert.equal(tea.costs['caustic-feed'].value, tea.prices.caustic.value);

  const ticl4 = sales(BY_NAME.createTicl4Case);
  close(ticl4.out['ticl4-product'].kg, 1000, 'TiCl4');
  assert.equal(ticl4.out['ticl4-product'].price, tea.costs['titanium-tetrachloride'].value);
  // The chlorinator's CO2 is a byproduct: sold, or returned to a carbon cell on the same site.
  close(ticl4.out['process-co2'].kg, 1000 * 44.0095 / 189.679, 'CO2');
  assert.equal(ticl4.out['process-co2'].price, tea.prices.co2.value);
});

test('Kroll sells its MgCl2 by-product on the brine magnesium key and keeps titanium stoichiometry', () => {
  const { definition, solved, out } = sales(BY_NAME.createTiKrollCase);
  const ti = out.titanium.kg;
  assert.ok(Math.abs(ti - 100) < 1e-6);
  // TiCl4 + 2 Mg → Ti + 2 MgCl2
  assert.ok(Math.abs(out['magnesium-chloride'].kg - ti * 2 * 95.205 / 47.867) < 1e-6);
  assert.ok(Math.abs(streamMassKg(solved.nodes['ticl4-feed'].supplied) - ti * 189.679 / 47.867) < 1e-6);
  assert.ok(Math.abs(streamMassKg(solved.nodes['magnesium-feed'].supplied) - ti * 2 * 24.305 / 47.867) < 1e-6);
  assert.equal(out['magnesium-chloride'].price, tea.prices.magnesium.value);
  // Same sale binding as the brine hub's magnesium coproduct (MgCl2).
  const hub = siteDeadSeaAbundance();
  const hubSink = hub.graph.nodes.find(node => node.id === 'magnesium' && node.economics?.disposition === 'sale');
  assert.ok(hubSink, 'brine hub sells magnesium');
  assert.equal(hubSink.economics.unitPrice, out['magnesium-chloride'].price);
  assert.equal(Object.keys(solveOperation(hub).nodes.magnesium.received.mol).join(), 'MgCl2');
  assert.equal(Object.keys(solved.nodes['magnesium-chloride'].received.mol).join(), 'MgCl2');
  assert.ok(definition.graph.nodes.every(node => node.id !== 'magnesium-chloride' || node.economics.source === tea.prices.magnesium.source));
});
