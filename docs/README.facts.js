// Checked numbers in the README (scripts/doc-facts.cjs). Scoreboards run through the app's store; the
// 25-year company runs run in parallel in a child process (node docs/README.facts.js --company-runs);
// the weather stress comes from weather-stress.facts.js.
'use strict';
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const wt = require('node:worker_threads');

const ROOT = path.join(__dirname, '..');
let appMemo = null;
const app = () => (appMemo ||= require('../scripts/lib/node-app.cjs').loadApp());

// The app's engine config for a scenario spec, as scripts/doc-facts.cjs builds it.
function deepMerge(target, patch) {
  for (const [k, v] of Object.entries(patch || {})) {
    if (v && typeof v === 'object' && !Array.isArray(v) && target[k] && typeof target[k] === 'object') deepMerge(target[k], v);
    else target[k] = v;
  }
  return target;
}
function scenarioOf(A, spec) {
  const S = A.Store;
  const s = spec.base === 'frontier' ? { ...S.defaults(), ...S.FRONTIER } : S.defaults();
  const ds = { ...(s.ds || {}) };
  for (const [id, entry] of Object.entries(spec.ds || {})) {
    if (entry === null) delete ds[id];
    else ds[id] = entry;
  }
  return Object.assign(s, spec.scenario || {}, { ds });
}
function configOf(A, spec) {
  const config = structuredClone(A.Store.toConfig(scenarioOf(A, spec)));
  config.build.allowPathways = null;
  return deepMerge(config, spec.config);
}
const inputOf = (A, config) => ({ pathways: A.FoundryPathways.PATHWAYS, markets: A.FoundryMarkets.MARKETS, sites: A.FoundrySites.SITES, config });

// ------------------------------------------------------------------ 25-year company runs
// The app's own company run (Store.toConfig of the scenario, as the Company view runs it).
const COMPANY_RUNS = {
  today: { base: 'today' },
  frontier: { base: 'frontier' },
  share100land2: { base: 'frontier', scenario: { share: 100, land: 2 } },
  share100land10: { base: 'frontier', scenario: { share: 100, land: 10 } },
  share100land25: { base: 'frontier', scenario: { share: 100, land: 25 } },
};
function companyRun(spec) {
  const A = app();
  const r = A.FoundryCompany.simulateCompany(inputOf(A, A.Store.toConfig(scenarioOf(A, spec))));
  const last = r.timeline.at(-1);
  return { years: r.summary.years, cumulativeT: r.summary.cumulativeMaterialT, finalTPerYear: r.summary.finalMaterialTPerYear, lastYear: last.year, cashUsd: last.cashUsd };
}
if (!wt.isMainThread && wt.workerData?.readmeCompanyRun) {
  wt.parentPort.postMessage(companyRun(wt.workerData.readmeCompanyRun));
}
if (require.main === module && process.argv[2] === '--company-runs') {
  Promise.all(Object.entries(COMPANY_RUNS).map(([key, spec]) => new Promise((resolve, reject) => {
    const w = new wt.Worker(__filename, { workerData: { readmeCompanyRun: spec } });
    w.once('message', m => { resolve([key, m]); w.terminate(); });
    w.once('error', reject);
  }))).then(out => process.stdout.write(JSON.stringify(Object.fromEntries(out))), e => { console.error(e); process.exit(1); });
}
function companyRuns() {
  const r = spawnSync(process.execPath, [__filename, '--company-runs'], { encoding: 'utf8', maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'inherit'] });
  if (r.status !== 0) throw new Error('README company runs failed');
  return JSON.parse(r.stdout);
}

// ------------------------------------------------------------------ scoreboards
let scenarioMemo = null;
function scenarios() {
  if (scenarioMemo) return scenarioMemo;
  const { Store, FoundryUtilization: U } = app();
  scenarioMemo = {
    today: { base: 'today' },
    frontier: { base: 'frontier' },
    // Today with only the frontier's 10× cheaper solar.
    todaySolar: { base: 'today', scenario: { kwh: Store.FRONTIER.kwh, kwhFloor: Store.FRONTIER.kwhFloor } },
    todayKilnLean: { base: 'today', ds: { 'electric-kiln': { preset: 'lean', overrides: {} } } },
    // The recipe kiln made a sun-following unit: oversized for the sun hours, no heat store.
    todaySunKiln: { base: 'today', config: { utilization: { flexibleUnits: [...U.DEFAULTS.flexibleUnits, 'cement'] } } },
    frontierRecipeFT: { base: 'frontier', ds: { 'fischer-tropsch': null } },
    frontierPress: { base: 'frontier', markets: { naphtha: { worldDemandTPerYear: 203e6 } } },
    todayNoSeasonal: { base: 'today', config: { seasonal: { enabled: false } } },
    frontierNoSeasonal: { base: 'frontier', config: { seasonal: { enabled: false } } },
    // The lines' pressure drop priced at nothing (an ideal pump), their capex kept.
    todayNoDrop: { base: 'today', config: { piping: { pumpEfficiency: 1e12 } } },
    frontierNoDrop: { base: 'frontier', config: { piping: { pumpEfficiency: 1e12 } } },
    frontierNoCompression: { base: 'frontier', config: { compression: { enabled: false } } },
  };
  return scenarioMemo;
}

function facts({ board, fmt }) {
  const A = app();
  const { Store, FoundryCompany: C, FoundryBom: Bom, FoundryPlantDesign: PD } = A;
  const D = C.DEFAULTS;
  const PATHWAYS = A.FoundryPathways.PATHWAYS;
  const MARKETS = A.FoundryMarkets.MARKETS;
  const SITES = A.FoundrySites.SITES;
  const P = id => PATHWAYS.find(p => p.id === id);
  const W = require('./weather-stress.facts.js').stressResults();
  const runs = companyRuns();

  const today = board('today');
  const frontier = board('frontier');
  // A co-product market made beside another material at world scale: [made Mt, market Mt].
  const coproductMade = (market, pathwayId) => {
    const made = frontier.rows.find(r => r.key === `${market}:coproduct` || (r.key === market && r.madeAsCoproduct));
    if (!made || !made.coproductOf.includes(pathwayId)) throw new Error(`${market} is no longer made as a co-product of ${pathwayId}`);
    const all = frontier.rows.filter(r => r.key === market || r.key === `${market}:coproduct`).reduce((t, r) => t + r.worldDemandT, 0);
    return [fmt(made.worldDemandT / 1e6, 0), fmt(all / 1e6, 0)];
  };
  const key = (name, k) => {
    const r = board(name).rows.find(x => (x.key || x.product) === k);
    if (!r) throw new Error(`${name}: no row ${k}`);
    return r;
  };
  const totalT = frontier.totals.worldDemandT;
  const perT = r => fmt(r.lcopUsdPerKg * 1000, 0);
  const size = id => Math.min(D.build.maxPlantKgPerDay, P(id).refOutputKgPerDay * Store.RANK_SIZE_MULTIPLE);
  const evalAt = (spec, id, siteId, cfgPatch) => C.evaluateAtYear(inputOf(A, deepMerge(configOf(A, spec), cfgPatch)), id, siteId, size(id), 0);
  const change = (a, b) => (a / b - 1) * 100;

  // Weather: abundance with steady units firmed (weather-stress.md).
  const firmedAbundant = W.frontier.rows.reduce((t, r) => t + (r.status === 'abundant' && (!r.weather || r.weather.firmedCostRatio <= 0.5) ? r.worldDemandT : 0), 0) / totalT;
  const firmedClinker = W.frontier.rows.find(r => r.key === 'cement:china').weather.firmedCostRatio;

  // Cement tiers.
  const ladder = id => Object.fromEntries(MARKETS[id].priceLadder.map(t => [t.id, t]));
  const cem = ladder('cement');
  const clinker = key('today', 'cement:high-income');
  if (!(clinker.costRatio < 1)) throw new Error('today clinker is no longer below US prices');
  // Methane.
  const KG_PER_MMBTU = 1055.06 / 55.5;
  const gas = ladder('methane');
  const mmbtu = t => fmt(gas[t].usdPerKg * KG_PER_MMBTU, 0);
  const bulk = key('frontier', 'methane:bulk');
  if (bulk.pathwayId !== 'soec-sabatier') throw new Error(`frontier bulk methane is made by ${bulk.pathwayId}`);
  const premium = frontier.rows.filter(r => r.product === 'methane' && r.tier !== 'bulk');
  if (!premium.every(r => r.status === 'abundant')) throw new Error('a premium methane tier is not abundant');
  const gasNonEnergy = bulk.lcopUsdPerKg - bulk.costBreakdownUsdPerKg.energy;
  if (!(gasNonEnergy < bulk.priceUsdPerKg)) throw new Error('bulk gas non-energy costs exceed its price again: rewrite the bulk gas bullet');
  const gasBreakeven = (bulk.priceUsdPerKg - gasNonEnergy) / bulk.energyKWhPerKg;
  // Steel, hydrogen, NdPr.
  const steel = key('frontier', 'steel');
  const ore = steel.costItems.find(i => i.id === 'iron-ore');
  const h2 = key('frontier', 'hydrogen');
  const o2PerKgH2 = P('green-hydrogen').coproducts.find(c => c.product === 'oxygen').kgPerKg;
  const dyTbPerKg = P('ree-sx').coproducts.find(c => c.product === 'dytb-oxide').kgPerKg;

  // Sun hours of today's best hydrogen plant; the sun-following kiln's oversizing.
  const h2Today = key('today', 'hydrogen');
  const h2Plant = evalAt({ base: 'today' }, 'green-hydrogen', h2Today.siteId);
  const sunKilnRow = key('todaySunKiln', 'cement:high-income');
  const sunKiln = evalAt({ base: 'today' }, 'cement', sunKilnRow.siteId, scenarios().todaySunKiln.config);
  if (sunKiln.utilization.strategy !== 'sun-following') throw new Error('the sun-following kiln is not sun-following');
  const K = require('../engine/designs/electric-kiln.js').design(A.FoundryDesigns['electric-kiln'].PRESETS.lean.params);

  // Land.
  const salt = P('sea-salt');
  const [r2, r10, r25] = [runs.share100land2, runs.share100land10, runs.share100land25];

  // Sites, markets, recipes.
  const coasts = SITES.filter(s => s.coastal).length;
  const hubs = SITES.filter(s => !s.coastal && s.kind === 'brine-hub').length;
  if (coasts + hubs !== SITES.length) throw new Error('a site is neither a coast nor an inland brine hub');
  const nMarkets = Object.keys(Store.MARKETS).length;

  // Seasonal fixes and piping: the same plants with the item switched off.
  const pctOff = (spec, id, site, cfg) => change(evalAt(spec, id, site).lcopUsdPerKg, evalAt(spec, id, site, cfg).lcopUsdPerKg);
  const seasonalOff = { seasonal: { enabled: false } };
  const meohRasLaffan = pctOff({ base: 'today' }, 'methanol', 'qatar-ras-laffan', seasonalOff);
  const ftCold = evalAt({ base: 'today' }, 'ft-liquids', 'us-great-salt-lake');
  const ftColdPct = pctOff({ base: 'today' }, 'ft-liquids', 'us-great-salt-lake', seasonalOff);
  const rowChanges = (on, off) => board(on).rows.filter(r => Number.isFinite(r.lcopUsdPerKg)).map(r => {
    const o = key(off, r.key || r.product);
    return { key: r.key || r.product, pct: Math.abs(change(r.lcopUsdPerKg, o.lcopUsdPerKg)) * Math.sign(r.lcopUsdPerKg) };
  });
  const sameShares = (a, b) => {
    for (const s of ['feasibleShare', 'abundantShare']) if (Math.abs(board(a).totals[s] - board(b).totals[s]) > 1e-12) throw new Error(`${a} vs ${b}: ${s} moved`);
  };
  sameShares('today', 'todayNoSeasonal');
  sameShares('frontier', 'frontierNoSeasonal');
  sameShares('today', 'todayNoDrop');
  sameShares('frontier', 'frontierNoDrop');
  const seasonalMax = Math.max(...rowChanges('today', 'todayNoSeasonal').map(x => Math.abs(x.pct)), ...rowChanges('frontier', 'frontierNoSeasonal').map(x => Math.abs(x.pct)));
  const pipe = (on, off) => Object.fromEntries(rowChanges(on, off).map(x => [x.key, x.pct]));
  const pipeToday = pipe('today', 'todayNoDrop');
  const pipeFrontier = pipe('frontier', 'frontierNoDrop');
  const pipeRest = Math.max(...[pipeToday, pipeFrontier].flatMap(m => Object.entries(m).filter(([k]) => k !== 'salt' && k !== 'oxygen').map(([, v]) => Math.abs(v))));
  // RO margin and barometric pressure at sites.
  const FC = require('../engine/feed-conditions.js');
  const { PLACES } = require('../data/site-climate.js');
  const site = id => SITES.find(s => s.id === id);
  const place = id => PLACES[`${site(id).latitude.toFixed(3)},${site(id).longitude.toFixed(3)}`];
  const climate = id => FC.siteClimate(site(id), PLACES);
  const ro = id => PD.forPlant(C, inputOf(A, configOf(A, { base: 'today' })), 'green-ammonia', id, size('green-ammonia')).pkg.seasonal.ro[0].extraArea;
  const SL = D.seasonal;
  const PP = D.piping;

  // Supply pressure and compression, lean designs at today's PV.
  const leanDs = Store.FRONTIER.ds;
  const lean = { base: 'today', ds: leanDs };
  const mto = o => evalAt({ base: 'today', ds: { electrolyzer: { preset: 'lean', overrides: o }, synthesis: leanDs.synthesis } }, 'green-mto', P('green-mto').refSiteId);
  const pressurized = change(mto({ pressure: 'pressurized' }).lcopUsdPerKg, mto({}).lcopUsdPerKg);
  const strip = units => Object.fromEntries(Object.entries(units).map(([k, v]) => { const { supplyCurves, ...rest } = v; return [k, rest]; }));
  const curvesVsRef = id => {
    const config = deepMerge(configOf(A, lean), { integration: { enabled: false } });
    const fixed = structuredClone(config);
    fixed.designs.units = strip(fixed.designs.units);
    const at = c => C.evaluateAtYear(inputOf(A, c), id, P(id).refSiteId || 'chile-mejillones', size(id), 0).lcopUsdPerKg;
    return change(at(config), at(fixed));
  };
  const leanElec = { base: 'today', ds: { electrolyzer: leanDs.electrolyzer } };
  const comp = id => evalAt(leanElec, id, P(id).refSiteId).compression;
  const compNH3 = comp('green-ammonia');
  const compFT = comp('green-ft');
  if (compNH3.consumers[0].toBar !== 30 || compFT.consumers[0].toBar !== 20) throw new Error('compression targets moved');
  const elecOut = o => A.FoundryDesigns.electrolyzer.simulatorOverride({ ...A.FoundryDesigns.electrolyzer.PRESETS.lean.params, ...o }).electrolyzer.outletP_bar;
  const compMoved = frontier.rows.filter(r => Number.isFinite(r.lcopUsdPerKg) && r.lcopUsdPerKg !== key('frontierNoCompression', r.key || r.product).lcopUsdPerKg);
  if (compMoved.length) throw new Error(`compression now prices frontier ${compMoved.map(r => r.key || r.product)}: give the README its effect`);
  const diesel = key('frontier', 'diesel');
  const dieselRecipe = key('frontierRecipeFT', 'diesel');
  const FT = A.FoundryDesigns['fischer-tropsch'];

  // Plot layout: a 100 t/day green ammonia plant at its reference site.
  const nh3 = PD.forPlant(C, inputOf(A, configOf(A, { base: 'today' })), 'green-ammonia', P('green-ammonia').refSiteId, 100000);
  const lay = nh3.pkg.layout;

  return [
    ['Of ~{} Gt/yr of tracked world material demand', fmt(totalT / 1e9, 0)],
    ['at the frontier ({}× cheaper solar, every cost at {}× its raw materials', fmt(Store.defaults().kwh / Store.FRONTIER.kwh, 0), fmt(Store.FRONTIER.ii, 1)],
    ['| **Sites** | {} sites ({} coasts, {} inland brine hubs)', fmt.int(SITES.length), fmt.int(coasts), fmt.int(hubs)],
    ['| **Markets** | {} world markets', fmt.int(nMarkets)],

    ['| Today | {}% | {}% |', fmt.pct(today.totals.feasibleShare, 0), fmt.pct(today.totals.abundantShare, 1)],
    ['| Frontier | {}% | {}% ({}% with steady units firmed against real weather) |', fmt.pct(frontier.totals.feasibleShare, 0), fmt.pct(frontier.totals.abundantShare, 0), fmt.pct(firmedAbundant, 0)],

    ['so the {} Gt of clinker in it sells down regional buyer tiers, each at what its clinker is worth in that region\'s ex-works cement: US, Europe and Japan ${}/t ({}%, USGS mill value), India and the rest of the world ~${}/t ({}%), China ~${}/t ({}%, NBS bulk).', fmt(MARKETS.cement.worldDemandTPerYear / 1e9, 1),
      fmt(cem['high-income'].usdPerKg * 1000, 0), fmt.pct(cem['high-income'].share, 0), fmt(cem['india-rest'].usdPerKg * 1000, 0), fmt.pct(cem['india-rest'].share, 0), fmt(cem.china.usdPerKg * 1000, 0), fmt.pct(cem.china.share, 0)],
    ['kiln costs ~${}/t today: below US prices, {}% above India\'s, {}× China\'s. Today\'s {}% is mostly', perT(clinker), fmt((key('today', 'cement:india-rest').costRatio - 1) * 100, 0), fmt(key('today', 'cement:china').costRatio, 1), fmt.pct(today.totals.feasibleShare, 0)],
    ['10× cheaper solar by itself lifts the feasible share from {}% to {}%', fmt.pct(today.totals.feasibleShare, 0), fmt.pct(board('todaySolar').totals.feasibleShare, 0)],
    ['because their equipment runs ~{} sun-hours a day', fmt(h2Plant.utilization.flexFullLoadHoursPerDay, 0)],
    ['oversizing the kiln {}× for sun hours costs more than the heat store (${}/t against ${}/t)', fmt(sunKiln.utilization.flexNameplateFactor, 1), perT(sunKilnRow), perT(clinker)],
    ['the lean design needs {} kWh/kg against the recipe\'s {}, which brings clinker to ${}/t', fmt(K.kWhPerKg, 2), fmt(K.kWhPerKg / K.vsRecipe.energyFactor, 2), perT(key('todayKilnLean', 'cement:india-rest'))],
    ['at today\'s solar prices ({}% → {}% of world tonnage with that one design)', fmt.pct(today.totals.feasibleShare, 0), fmt.pct(board('todayKilnLean').totals.feasibleShare, 0)],

    ['The default {}-year run makes ~{} Gt today and ~{} Gt at the frontier, where it ends with ~${} trillion unspent.', fmt(runs.today.years, 0), fmt(runs.today.cumulativeT / 1e9, 1), fmt(runs.frontier.cumulativeT / 1e9, 1), fmt(runs.frontier.cashUsd / 1e12, 1)],
    ['(World Bank/ESMAP; default {}%), and salt ponds (~{} t/ha·yr)', fmt.pct(D.build.landUseShare, 0), fmt(1 / salt.landHaPerKgDay * 365 / 1000, 0)],
    ['With 100% market share the frontier company reaches {} Gt/yr by {} at {}% land use, {} Gt/yr at 10% and {} Gt/yr at 25%.', fmt(r2.finalTPerYear / 1e9, 1), fmt(r2.lastYear, 0), fmt.pct(D.build.landUseShare, 0), fmt(r10.finalTPerYear / 1e9, 1), fmt(r25.finalTPerYear / 1e9, 1)],

    ['packaged gas ${}/MMBtu, off-grid ${}, western-US RNG ${}, Asian and European LNG ${}–{}, and bulk pipeline gas at Henry Hub ${} (≈ ${}/kg), which is {}% of the {} Gt.', mmbtu('packaged'), mmbtu('off-grid'), mmbtu('rng'), mmbtu('lng-europe'), mmbtu('lng-asia'), mmbtu('bulk'), fmt(gas.bulk.usdPerKg, 3), fmt.pct(gas.bulk.share, 0), fmt(MARKETS.methane.worldDemandTPerYear / 1e9, 1)],
    ['costs ${}/kg (~${}/MMBtu): abundant in every premium tier (~{} Mt) but {}× bulk gas.', fmt(bulk.lcopUsdPerKg, 3), fmt(bulk.lcopUsdPerKg * KG_PER_MMBTU, 1), fmt.sig(premium.reduce((t, r) => t + r.worldDemandT, 0) / 1e6, 2), fmt(bulk.costRatio, 2)],
    ['What keeps bulk gas out is now electricity alone: its other costs are ${}/kg, under the ${} price, so its {} kWh/kg would have to cost at most ${}/kg, solar at {}¢/kWh against the frontier\'s {}¢.', fmt(gasNonEnergy, 3), fmt(bulk.priceUsdPerKg, 3), fmt(bulk.energyKWhPerKg, 1), fmt(bulk.priceUsdPerKg - gasNonEnergy, 3), fmt(gasBreakeven * 100, 2), fmt(bulk.effectiveEnergyUsdPerKWh * 100, 2)],
    ['Frontier clinker (${}/t) is abundant even against Chinese cement, but firming it against cloudy weeks costs it that tier ({}× its price).', perT(key('frontier', 'cement:china')), fmt(firmedClinker, 2)],
    ['steel (bought iron ore is ${} of its ${}/kg)', fmt(ore.usdPerKg, 2), fmt(steel.lcopUsdPerKg, 2)],
    ['costs ~${}/t today against a ${}/t price. Oxygen by air separation ({} kWh/kg)', perT(key('today', 'salt')), fmt(key('today', 'salt').priceUsdPerKg * 1000, 0), fmt(P('oxygen-asu').electricityKWhPerKg, 2)],
    ['(NdPr alone would bring ~{} kt/yr of Dy/Tb oxides to a {} kt/yr market)', fmt(MARKETS['ndpr-oxide'].worldDemandTPerYear * dyTbPerKg / 1000, 0), fmt(MARKETS['dytb-oxide'].worldDemandTPerYear / 1000, 0)],
    ['at the frontier, caustic soda plants yield {} Mt of the {} Mt chlorine market, and sea-salt ponds {} Mt of the {} Mt gypsum market.', ...coproductMade('chlorine', 'chlor-alkali'), ...coproductMade('gypsum', 'sea-salt')],
    ['Hydrogen stays abundant, but at ${}/kg rather than ${}, because only {} Mt/yr of its {} Mt/yr of oxygen can be sold.', fmt(h2.lcopUsdPerKg, 2), fmt(h2.lcopUsdPerKg - h2.unsellableCoproductUsdPerKg, 2), fmt(MARKETS.oxygen.worldDemandTPerYear / 1e6, 0), fmt.sig(MARKETS.hydrogen.worldDemandTPerYear * o2PerKgH2 / 1e6, 2)],

    ['(${}M in year one, growing up to {}% a year over actual capex)', fmt(D.build.initialBuildUsdPerYear / 1e6, 0), fmt.pct(D.build.buildGrowthPerYear, 0)],
    ['(quoted at {} kWh/kWp·yr;', fmt.int(D.pv.lcoeRefYieldKWhPerKWpYear)],
    ['Today ≈ {}¢/kWh (IRENA 2023 utility PV, ${}/kW)', fmt(Store.defaults().kwh * 100, 1), fmt.int(D.pv.capexUsdPerKWp)],
    ['PV {}× its materials, LFP battery {}×, electrolyzer {}×, SWRO {}×, DAC {}×, process plant {}×.', fmt(Bom.idiotIndex('pv'), 1), fmt(Bom.idiotIndex('battery'), 0), fmt(Bom.idiotIndex('electrolyzer'), 0), fmt(Bom.idiotIndex('desal'), 0), fmt(Bom.idiotIndex('dac'), 0), fmt(Bom.idiotIndex('process'), 0)],
    ['plant scale (`size^{}`, floored at {}×;', fmt(D.scale.exponent, 2), fmt(D.scale.floorFactor, 1)],

    ['(a test checks all {} recipes)', fmt.int(PATHWAYS.length)],
    ['{} bar at the Dead Sea and {} bar at a {} m salar', fmt(climate('levant-dead-sea').pBar, 2), fmt(climate('chile-salar-de-maricunga').pBar, 2), fmt.int(place('chile-salar-de-maricunga').elevationM)],
    ['(FilmTec temperature correction against the recipes\' 25 °C rating: +{}% at Ras Laffan, +{}% in the cold Benguela at Walvis Bay)', fmt.pct(ro('qatar-ras-laffan'), 0), fmt.pct(ro('namibia-walvis-bay'), 0)],
    ['at ${}/kW of refrigeration and a COP of {},', fmt.int(SL.chillerUsdPerKWth), fmt(SL.chillerCop, 0)],
    ['the RO margin on the membranes-and-vessels share ({}%) of the RO train, and heat tracing at ${}/m over each traced line\'s run on the plot layout (below) and {} W/m', fmt.pct(SL.roAreaShareOfRoCapex, 0), fmt.int(SL.tracingUsdPerM), fmt(SL.tracingWPerM, 0)],
    ['They are small: +{}% on methanol\'s net cost at Ras Laffan, +{}% on FT diesel at Great Salt Lake (its traced water line runs {} m), at most {}% on any product\'s scoreboard cost', fmt(meohRasLaffan, 3), fmt(ftColdPct, 3), fmt(ftCold.seasonal.tracedLengthM, 0), fmt(seasonalMax, 3)],

    ['(`outletP_bar`: {} bar for the lean atmospheric stack, {} bar pressurized;', fmt(elecOut({}), 2), fmt(elecOut({ pressure: 'pressurized' }), 0)],
    ['(green MTO {}% cheaper with a pressurized stack and the lean synthesis design)', fmt(-pressurized, 1)],
    ['a Fischer–Tropsch plant buying 30 bar H₂ is {}% cheaper than one priced at the electrolyzer\'s 1.05 bar, and green MTO buying 15 bar CO₂ {}%.', fmt(-curvesVsRef('ft-liquids'), 1), fmt(-curvesVsRef('green-mto'), 1)],
    ['on an isothermal basis at {} °C and {}% efficiency ({} kWh per kg H₂ from 1.05 to 30 bar; {} kWh to the Fischer–Tropsch loop\'s 20 bar), a compressor at ${}/kW', fmt(D.compression.suctionC, 0), fmt.pct(D.compression.isothermalEfficiency, 0), fmt(compNH3.kWhPerKgH2, 2), fmt(compFT.kWhPerKgH2, 2), fmt.int(D.compression.compressorUsdPerKW)],
    ['so this prices nothing there;'],
    ['The Fischer–Tropsch design moves frontier diesel {}% (${} → ${}/kg)', fmt.signed(change(diesel.lcopUsdPerKg, dieselRecipe.lcopUsdPerKg)), fmt(dieselRecipe.lcopUsdPerKg, 3), fmt(diesel.lcopUsdPerKg, 3)],
    ['sells the rest at ${}/kg into a co-product-only naphtha market', fmt(MARKETS.naphtha.priceUsdPerKg, 2)],
    ['{}% at the IEA\'s {} Mt/yr market, {}% at a {} Mt trade-press figure; the company\'s own plants use the preset, {}%', fmt(diesel.designChoice.naphthaRecycle * 100, 0), fmt(MARKETS.naphtha.worldDemandTPerYear / 1e6, 0), fmt(key('frontierPress', 'diesel').designChoice.naphthaRecycle * 100, 0), fmt(203, 0), fmt(FT.PRESETS.lean.params.naphthaRecycle * 100, 0)],

    ['The pads run along one pipe rack in process order, {} m apart;', fmt(PD.LAYOUT.padGapM, 0)],
    ['a tank farm {} m past its end', fmt(PD.LAYOUT.tankFarmGapM, 0)],
    ['({} m risers each end): a 100 t/day green ammonia plant, its electrolyzer and RO following the sun at {}× nameplate, has {} km of lines on a {} m rack.', fmt(PD.LAYOUT.riserM, 0), fmt(nh3.ev.utilization.flexNameplateFactor, 1), fmt(lay.totalLineM / 1000, 1), fmt(lay.rackM, 0)],
    ['plus a {} m rack corridor, gaps included: {} ha for that ammonia plant beside {} ha of PV)', fmt(PD.LAYOUT.rackCorridorM, 0), fmt(lay.plotHa, 1), fmt(nh3.ev.pvKWp * D.pv.landHaPerKWp, 0)],
    ['(liquids {} bar per 100 m; gases the smaller of {} bar and {}% of line pressure)', fmt(PP.liquidBarPer100m, 1), fmt(PP.gasBarPer100m, 2), fmt.pct(PP.gasShareOfPPer100m, 0)],
    ['(friction factor {}, +{}% for fittings)', fmt(PP.frictionFactor, 3), fmt.pct(PP.fittingsAllowance, 0)],
    ['ΔP / (ρ·η) per kg moved at {}%', fmt.pct(PP.pumpEfficiency, 0)],
    ['at ${}/kg installed, near-ambient water and brine in HDPE at ${}/kg, and a steel rack at {} kg/m and ${}/kg', fmt(PP.pipeUsdPerKg, 0), fmt(PP.hdpeUsdPerKg, 0), fmt(PP.rackKgPerM, 0), fmt(PP.rackUsdPerKg, 0)],
    ['({}% of a green ammonia plant\'s capex)', fmt(nh3.ev.piping.capexUsd / nh3.ev.capex.total * 100, 2)],
    ['solar sea salt {}% today and {}% at the frontier (about', fmt.signed(pipeToday.salt), fmt.signed(pipeFrontier.salt)],
    ['oxygen from the ASU {}% ({}% at the frontier), everything else at most {}%;', fmt.signed(pipeToday.oxygen), fmt.signed(pipeFrontier.oxygen), fmt(pipeRest, 2)],

    ['(`data/pathways.js`, {} recipes)', fmt.int(PATHWAYS.length)],
    ['(`data/markets.js`, {} products)', fmt.int(Object.keys(MARKETS).length)],
    ['`data/site-presets.js`): {} coasts and brine hubs', fmt.int(SITES.length)],

    ['the frontier holds ({}% feasible even with steady units firmed against cloudy runs, {}% abundant)', fmt.pct(W.frontier.weatherFeasibleFirmedShare, 0), fmt.pct(firmedAbundant, 0)],
  ];
}

module.exports = {
  doc: 'README.md',
  get scenarios() { return scenarios(); },
  facts,
};
