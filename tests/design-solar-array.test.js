const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('../engine/designs/solar-array.js');
const C = require('../engine/company.js');
const Bom = require('../data/bom.js');
const { close, within, companyData } = require('./helpers.js');

const DATA = companyData();
const design = (preset, overrides = {}) => D.design({ ...D.PRESETS[preset].params, ...overrides });
// The engine config a design gives (as js/store.js toConfig builds it).
const configFor = (params, extra = {}) => {
  const o = D.pvOverride(params);
  return { ...extra, pv: { capexUsdPerKWp: o.capexUsdPerKWp, floorUsdPerKWp: o.materialsUsdPerKWp, fixedOmFracPerYear: o.fixedOmFracPerYear, landHaPerKWp: o.landHaPerKWp, lifeYears: o.lifeYears, lcoeRefYieldKWhPerKWpYear: o.lcoeRefYieldKWhPerKWpYear, array: o.array } };
};

test('the recipe basis is the simulator\'s own solar input', () => {
  const pv = C.DEFAULTS.pv;
  assert.equal(D.RECIPE.usdPerKWp, pv.capexUsdPerKWp);
  close(D.RECIPE.fixedOmUsdPerKWpYear / D.RECIPE.usdPerKWp, pv.fixedOmFracPerYear, 1e-12);
  assert.equal(D.RECIPE.landHaPerKWp, pv.landHaPerKWp);
  assert.equal(D.RECIPE.lifeYears, pv.lifeYears);
  assert.equal(D.RECIPE.refYieldKWhPerKWpYear, pv.lcoeRefYieldKWhPerKWpYear);
});

test('today lands on the simulator\'s solar: cost, upkeep, land, losses and yield', () => {
  const d = design('today');
  within(d.installedUsdPerKWp, 667, 0.03, 'installed');
  within(d.omUsdPerKWpYear, 20, 0.05, 'upkeep');
  within(d.landHaPerKWp, 0.0016, 0.1, 'land');
  within(d.losses.systemLoss, 0.14, 0.05, 'system loss');
  within(d.yieldKWhPerKWpYear, 2000, 0.01, 'yield');
  within(d.usdPerKWh, d.recipeUsdPerKWh, 0.03, '$/kWh');
  // Its raw materials are those of the bill of materials the simulator already carried for PV.
  within(d.materialsUsdPerKWp, Bom.materialsUsdPerUnit('pv'), 0.1, 'materials');
});

test('the buildable-now module lands on the 2026 TOPCon spot price; lean beats today throughout', () => {
  within(design('lean-2026').moduleUsdPerKWp, 106, 0.06, 'module $/kWp');
  const today = design('today');
  const lean = design('lean');
  assert.ok(lean.installedUsdPerKWp < 0.25 * today.installedUsdPerKWp);
  assert.ok(lean.usdPerKWh < 0.25 * today.usdPerKWh);
  assert.ok(lean.landHaPerKWp < 0.4 * today.landHaPerKWp);
  assert.ok(lean.materialsUsdPerKWp < today.materialsUsdPerKWp && lean.idiotIndex < today.idiotIndex);
  // East-west tents give up yield against a fixed 20° mounting, and the loss stack is itemized.
  assert.ok(lean.geometryFactor > 0.88 && lean.geometryFactor < 0.97);
  close(lean.losses.items.reduce((t, i) => t * (1 - i.loss), 1), 1 - lean.losses.systemLoss, 1e-12);
});

test('physics of the knobs', () => {
  const base = design('lean');
  // Efficiency carries every per-m² item: glass, steel, labour.
  const kg = (d, part) => d.bom.find(r => r.part === part).kg;
  close(kg(design('lean', { efficiency: 0.2 }), 'Front glass') / kg(base, 'Front glass'), 0.245 / 0.2, 1e-9);
  // Structure: sized from the wind load. The fixed 20° table lands on the published mass (IEA PVPS: 9.73 kg/m²);
  // tents at 10° need about a third of it; a bending member's mass goes as V^(4/3); trackers scale a reference.
  const P = D.DEFAULTS;
  within(D.structure(P, 'fixed', 20).kgPerM2, 9.73, 0.03, 'fixed table');
  const tent = D.structure(P, 'east-west', 10);
  assert.ok(tent.kgPerM2 > 2.5 && tent.kgPerM2 < 3.6, `tents ${tent.kgPerM2}`);
  close(D.structure({ ...P, designWindMs: 60 }, 'east-west', 10).parts.rails / tent.parts.rails, 1.5 ** (4 / 3), 1e-9);
  assert.ok(D.structure(P, 'fixed', 30).kgPerM2 > D.structure(P, 'fixed', 20).kgPerM2 && D.structure(P, 'east-west', 5).kgPerM2 < tent.kgPerM2);
  close(D.canopyCf(10), 0.9, 1e-12);
  close(D.canopyCf(22.5), 1.45, 1e-12);
  close(kg(design('lean', { mount: 'tracker', designWindMs: 60 }), 'Structure and piles') / kg(design('lean', { mount: 'tracker' }), 'Structure and piles'), 1.5 ** (4 / 3), 1e-9);
  close(kg(base, 'Structure and piles'), tent.kgPerM2 / 0.245, 1e-9);
  // Module temperature from the heat balance: a free-standing table gives Faiman's ~25 K per kW/m²; tents
  // run hotter, a module on the ground hotter still; more rear air cools.
  close(D.thermalRise(P, 'fixed').kPerKWm2, 25, 1e-9);
  assert.ok(D.thermalRise(P, 'east-west').kPerKWm2 > 28 && D.thermalRise(P, 'east-west').kPerKWm2 < 35);
  assert.ok(D.thermalRise(P, 'flat').kPerKWm2 > D.thermalRise(P, 'east-west').kPerKWm2);
  assert.ok(D.thermalRise({ ...P, rearConvection: 24 }, 'east-west').kPerKWm2 < D.thermalRise(P, 'east-west').kPerKWm2);
  // Soiling against tilt: one curve through both Mesa datasets (eleven points), each with its own scale;
  // no point is more than 20% off it, and the coefficients are the least-squares ones.
  const sse = (r, tau) => Object.values(D.SOILING_DATA).reduce((t, set) => {
    const res = set.map(([tilt, y]) => Math.log(y / (1 + r * Math.exp(-tilt / tau))));
    const mean = res.reduce((a, b) => a + b, 0) / res.length;
    for (const e of res) assert.ok(Math.abs(e - mean) < 0.2 || r !== D.SOILING_FIT.r || tau !== D.SOILING_FIT.tauDeg, `residual ${e - mean}`);
    return t + res.reduce((a, e) => a + (e - mean) ** 2, 0);
  }, 0);
  const here = sse(D.SOILING_FIT.r, D.SOILING_FIT.tauDeg);
  for (const [dr, dt] of [[0.1, 0], [-0.1, 0], [0, 2], [0, -2]]) assert.ok(sse(D.SOILING_FIT.r + dr, D.SOILING_FIT.tauDeg + dt) > here);
  assert.ok(D.soilingFactor(0) > D.soilingFactor(10) && D.soilingFactor(10) > 1.1 && D.soilingFactor(10) < 1.3 && D.soilingFactor(30) < 1);
  close(D.soilingFactor(20), 1, 1e-12);
  // The feeder is sized at its economic loss: any other loss costs more per kWh.
  for (const f of [0.5, 2]) assert.ok(design('lean', { ohmicLossAtPeak: base.feeder.optimalLoss * f }).usdPerKWh > base.usdPerKWh);
  // A bigger block means a longer low-voltage run: more loss and more cable; higher voltage undoes it.
  const big = design('lean', { blockMWp: 200 });
  assert.ok(big.feeder.lossAtPeak > base.feeder.lossAtPeak && big.feeder.kgPerKWp > base.feeder.kgPerKWp);
  assert.ok(design('lean', { blockMWp: 200, systemVoltage: 2000 }).feeder.kgPerKWp < big.feeder.kgPerKWp);
  // Soiling: rarer cleaning loses more; flat glass soils faster than tilted.
  const soil = d => d.losses.items.find(i => i.label === 'Soiling').loss;
  assert.ok(soil(design('lean', { cleaningIntervalDays: 30 })) > 5 * soil(base));
  assert.ok(soil(design('lean', { mount: 'flat' })) > soil(base) && soil(base) > soil(design('lean', { mount: 'fixed' })));
  // Silver at 10 mg/W costs what its mass says, plus soft costs (and a slightly heavier feeder: a dearer array is worth less loss).
  within(design('lean', { silverMgPerW: 10 }).installedUsdPerKWp - design('lean', { silverMgPerW: 0 }).installedUsdPerKWp, 0.01 * Bom.COMMODITIES.silver.usdPerKg * 1.1, 0.02, 'silver');
});

test('mountings: trackers yield most and run the plant longest, tents and flat arrays take the least land', () => {
  const m = Object.fromEntries(D.compareMounts(D.PRESETS.lean.params).map(r => [r.mount, r]));
  assert.ok(m.tracker.yieldKWhPerKWpYear > 1.2 * m.fixed.yieldKWhPerKWpYear);
  assert.ok(m.tracker.halfLoadHours > m.fixed.halfLoadHours + 1);
  assert.ok(m.tracker.installedUsdPerKWp > m.fixed.installedUsdPerKWp && m.fixed.installedUsdPerKWp > m['east-west'].installedUsdPerKWp && m['east-west'].installedUsdPerKWp > m.flat.installedUsdPerKWp);
  assert.ok(m['east-west'].landHaPerKWp < 0.55 * m.fixed.landHaPerKWp && m.tracker.landHaPerKWp > m.fixed.landHaPerKWp);
  assert.ok(m.flat.yieldKWhPerKWpYear < m['east-west'].yieldKWhPerKWpYear);
});

test('in the simulator: today\'s array leaves the scoreboard where it was; the buildable one moves energy-bound materials', () => {
  const board = config => C.abundanceScoreboard({ ...DATA, config });
  const cost = (b, key) => b.rows.find(r => r.key === key).lcopUsdPerKg;
  // Today's array is priced from its parts, the same at every site, so it is held against the world-average
  // market price everywhere (the default board prices each site at its own market's price).
  const base = board({ pv: { regionalPrices: false } });
  const today = board(configFor(D.PRESETS.today.params));
  // Every material costs what it did, within 4%.
  const priced = base.rows.filter(r => Number.isFinite(r.lcopUsdPerKg));
  assert.ok(priced.length > 20);
  for (const row of priced) within(cost(today, row.key), row.lcopUsdPerKg, 0.04, row.key);
  // The feasible share can still step where a material sits on the line (aluminium, blocked at 0.96× its
  // price on the base board, feasible at 0.95× on today's array), so it is held to a point and a half.
  assert.ok(Math.abs(today.totals.feasibleShare - base.totals.feasibleShare) < 0.015, `${today.totals.feasibleShare} vs ${base.totals.feasibleShare}`);
  assert.ok(Math.abs(today.totals.abundantShare - base.totals.abundantShare) < 0.005, `${today.totals.abundantShare} vs ${base.totals.abundantShare}`);
  const lean = board(configFor(D.PRESETS['lean-2026'].params));
  // The kiln falls less than hydrogen: its overnight heat store and its plant (priced at 100 t/day from
  // the 2 Mt/yr plants its cost was published for) cost the same on either array.
  assert.ok(cost(lean, 'cement:china') < 0.75 * cost(base, 'cement:china'));
  assert.ok(cost(lean, 'cement:china') > 0.6 * cost(base, 'cement:china'));
  assert.ok(cost(lean, 'hydrogen') < 0.6 * cost(base, 'hydrogen'));
  // Clinker outside the rich countries stays above its price at this size, so the share gains points, not tens.
  assert.ok(lean.totals.feasibleShare > base.totals.feasibleShare + 0.01);
  assert.ok(lean.totals.feasibleShare < base.totals.feasibleShare + 0.1);
  // Bought copper leach solution is not an energy cost.
  within(cost(lean, 'copper-cathode'), cost(base, 'copper-cathode'), 0.02, 'copper');
});

test('a plant on a designed array: the array\'s yield sizes the PV, its land and upkeep price it', () => {
  const o = D.pvOverride(D.PRESETS.lean.params);
  const at = config => C.rankOpportunities({ ...DATA, config }, { sizeMultiple: 100, pathwayIds: ['green-hydrogen'] })[0];
  // Same price and upkeep as the designed array, on the frozen mounting (at every site, as the designed array is).
  const frozen = at({ pv: { capexUsdPerKWp: o.capexUsdPerKWp, fixedOmFracPerYear: o.fixedOmFracPerYear, floorUsdPerKWp: 0, regionalPrices: false } });
  const designed = at(configFor(D.PRESETS.lean.params));
  assert.ok(designed.pvKWp > frozen.pvKWp, 'east-west tents need more kWp for the same hydrogen');
  assert.ok(designed.landHa < 0.5 * frozen.landHa, 'on far less land');
  // The idiot-index target squeezes the array to its own raw materials.
  const squeezed = at({ ...configFor(D.PRESETS.lean.params), idiotIndex: { target: 1.5, floors: { pv: { materialsUsdPerUnit: o.materialsUsdPerKWp } } } });
  close(squeezed.capex.pv / squeezed.pvKWp, 1.5 * o.materialsUsdPerKWp, 1e-9);
});

test('the scoreboard chooses the mounting per material: trackers for sun-following hydrogen, tents for a kiln on a cheap heat store', () => {
  const tents = configFor({ ...D.PRESETS['lean-2026'].params, mount: 'east-west' });
  const trackers = configFor({ ...D.PRESETS['lean-2026'].params, mount: 'tracker' });
  const board = config => C.abundanceScoreboard({ ...DATA, config });
  const row = (b, key) => b.rows.find(r => r.key === key);
  const offer = cfg => ({ ...cfg, pv: { ...cfg.pv, choice: { mount: 'east-west' }, variants: [{ choice: { mount: 'tracker' }, pv: trackers.pv }] } });
  // At today's heat store ($150/kWh_th) trackers' longer day shrinks the kiln's store enough to win.
  assert.equal(row(board(offer(tents)), 'cement:china').arrayChoice.mount, 'tracker');
  // At the bottom of the 2025 range ($85/kWh_th) the store is cheap and the kiln takes the cheaper tents.
  const cheapStore = { utilization: { thermal: { usdPerKWh: 85 } } };
  const both = board(offer({ ...tents, ...cheapStore }));
  const onTents = board({ ...tents, ...cheapStore });
  const onTrackers = board({ ...trackers, ...cheapStore });
  assert.equal(D.SCOREBOARD_CHOICE.key, 'mount');
  assert.equal(row(both, 'hydrogen').arrayChoice.mount, 'tracker');
  assert.equal(row(both, 'cement:china').arrayChoice.mount, 'east-west');
  for (const key of ['hydrogen', 'cement:china', 'ammonia', 'float-glass']) {
    close(row(both, key).costRatio, Math.min(row(onTents, key).costRatio, row(onTrackers, key).costRatio), 1e-9);
  }
  assert.ok(both.totals.feasibleT >= Math.max(onTents.totals.feasibleT, onTrackers.totals.feasibleT));
  // Without variants a row carries no array choice.
  assert.equal(row(onTents, 'hydrogen').arrayChoice, null);
});

test('through the app\'s store: the live materials floor equals the static one, and the frontier array is 1.5× its materials', () => {
  const app = require('../scripts/lib/node-app.cjs').loadApp();
  const S = app.Store;
  const cfg = app.FoundryCompany.mergeConfig(S.toConfig({ ...S.defaults(), ...S.FRONTIER }));
  const lean = D.design(D.PRESETS.lean.params);
  close(cfg.idiotIndex.floors.pv.materialsUsdPerUnit, lean.materialsUsdPerKWp, 1e-12);
  // The Terraform loop re-prices the floor from the bill of materials: at today's prices it is the same floor.
  close(app.FoundryCompany.liveFloors(cfg, {}).floors.pv.materialsUsdPerUnit, lean.materialsUsdPerKWp, 1e-9);
  for (const v of cfg.pv.variants) {
    const vCfg = app.FoundryCompany.mergeConfig({ idiotIndex: v.idiotIndex });
    close(app.FoundryCompany.liveFloors(vCfg, {}).floors.pv.materialsUsdPerUnit, v.idiotIndex.floors.pv.materialsUsdPerUnit, 1e-9);
  }
  close(app.FoundryCompany.squashUsd(cfg, 'pv', cfg.pv.capexUsdPerKWp), 1.5 * lean.materialsUsdPerKWp, 1e-12);
  // The other mounting is offered to the scoreboard; a mounting set in the scenario is not a choice.
  assert.equal(cfg.pv.variants.map(v => v.choice.mount).join(), 'tracker');
  const pinned = S.toConfig({ ...S.defaults(), ds: { 'solar-array': { preset: 'lean', overrides: { mount: 'flat' } } } });
  assert.equal(pinned.pv.variants, undefined);
});

test('a southern site\'s frozen azimuth mirrors to the equator-relative one with west staying west', () => {
  const U = require('../engine/utilization.js');
  const az = (latitude, pvAzimuthDeg) => U.frozenMount({ latitude, pvAzimuthDeg, pvTiltDeg: 20 }).azimuthDeg;
  assert.equal(az(-23, 180), 0);
  assert.equal(az(-23, -179), 1 - 2); // PVGIS −179 is 1° east of north
  assert.equal(az(-23, 135), 45); // north-west → 45° west of equator-facing
  assert.equal(az(23, 30), 30);
});

test('company run: one array by default; with build.arrayPerPlant each plant chooses, and land is charged in the scenario array\'s units', () => {
  const tents = configFor({ ...D.PRESETS['lean-2026'].params, mount: 'east-west' });
  const trackers = configFor({ ...D.PRESETS['lean-2026'].params, mount: 'tracker' });
  const base = { ...tents, years: 6, finance: { initialEquityUsd: 2e9 }, build: { allowPathways: ['green-hydrogen', 'cement'], initialBuildUsdPerYear: 2e9 },
    pv: { ...tents.pv, choice: { mount: 'east-west' }, variants: [{ choice: { mount: 'tracker' }, pv: trackers.pv }] } };
  const one = C.simulateCompany({ ...DATA, config: base });
  assert.ok(one.plants.length > 0 && one.plants.every(p => p.arrayChoice === null));
  const both = C.simulateCompany({ ...DATA, config: { ...base, build: { ...base.build, arrayPerPlant: true } } });
  const mounts = new Set(both.plants.map(p => p.arrayChoice.mount));
  assert.ok(mounts.has('tracker'), [...mounts].join());
  // A tracker plant takes more land per kWp than a tent plant (the arrays alone differ 2.7×; each
  // plant's own plot dilutes that).
  const perKWp = m => { const ps = both.plants.filter(p => p.arrayChoice.mount === m && p.pvKWp > 0); return ps.reduce((t, p) => t + p.landHa, 0) / ps.reduce((t, p) => t + p.pvKWp, 0); };
  if (mounts.has('east-west')) assert.ok(perKWp('tracker') > 1.5 * perKWp('east-west'));
  close(perKWp('tracker'), trackers.pv.landHaPerKWp, 0.2);
});

test('build.landForesight weighs land by the years left and never breaks the score', () => {
  const tents = configFor({ ...D.PRESETS['lean-2026'].params, mount: 'east-west' });
  const base = { ...tents, years: 5, finance: { initialEquityUsd: 2e9 }, build: { allowPathways: ['green-hydrogen', 'cement', 'sea-salt'], initialBuildUsdPerYear: 2e9, landUseShare: 0.0005 } };
  const run = landForesight => C.simulateCompany({ ...DATA, config: { ...base, build: { ...base.build, landForesight } } });
  const plain = run(false);
  for (const v of [true, 0.3, -2]) {
    const r = run(v);
    assert.ok(r.plants.length > 0 && Number.isFinite(r.summary.cumulativeMaterialT), String(v));
  }
  // A negative or zero setting is the plain score.
  assert.equal(run(-2).summary.cumulativeMaterialT, plain.summary.cumulativeMaterialT);
  assert.equal(run(0).summary.cumulativeMaterialT, plain.summary.cumulativeMaterialT);
});
