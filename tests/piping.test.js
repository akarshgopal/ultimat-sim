// Plot layout and interconnecting lines (engine/plant-design.js plantLayout, lineHydraulics): unit pads
// from published land intensities along a pipe rack, each line's run, its size and pressure drop, and
// what the simulator prices from them (heat tracing per traced metre, pressure-drop electricity).
const assert = require('node:assert/strict');
const test = require('node:test');
const Company = require('../engine/company.js');
const PlantDesign = require('../engine/plant-design.js');
const Footprint = require('../engine/footprint.js');
const { companyData, close } = require('./helpers.js');

const input = companyData();
const byId = new Map(input.pathways.map(p => [p.id, p]));
const size = id => 100 * byId.get(id).refOutputKgPerDay;
const L = PlantDesign.LAYOUT;

test('pads: sized from the unit’s land intensity at plant scale, in process order along the rack', () => {
  const p = byId.get('green-ammonia');
  const lay = PlantDesign.plantLayout(p, size('green-ammonia'));
  assert.deepEqual(lay.pads.map(x => x.unit), ['swro', 'asu', 'electrolyzer', 'ammonia']);
  // Electrolyzer: m² per kW allocated, at its 24 h load.
  const el = lay.pads.find(x => x.unit === 'electrolyzer');
  const node = p.flowsheet.nodes.find(n => n.id === el.nodeId);
  close(el.areaM2, Math.max(Footprint.PROCESS_INTENSITIES.electrolyzer.floorM2, node.kWhPerKg * size('green-ammonia') / 24 * Footprint.PROCESS_INTENSITIES.electrolyzer.intensity), 1e-12);
  // Ammonia loop: m² per t NH₃/day.
  const nh3 = lay.pads.find(x => x.unit === 'ammonia');
  close(nh3.areaM2, Math.max(18, 4.3 * size('green-ammonia') / 1000), 1e-9);
  // Square pads, one gap apart, the rack one gap past the last.
  for (let i = 1; i < lay.pads.length; i++) close(lay.pads[i].x0, lay.pads[i - 1].x0 + lay.pads[i - 1].sideM + L.padGapM, 1e-9);
  close(lay.rackM, lay.pads.at(-1).x0 + lay.pads.at(-1).sideM + L.padGapM, 1e-9);
  // A line: along the rack between pad centres, into each pad, up and down at both ends.
  const i = p.flowsheet.edges.findIndex(e => e.from === 'electrolyzer' && e.to === 'ammonia');
  close(lay.lineLengthM[i], Math.abs(nh3.centreM - el.centreM) + el.sideM / 2 + nh3.sideM / 2 + 2 * L.riserM, 1e-9);
  // Feeds come in at the battery limit; products go to the tank farm past the rack.
  const prod = p.flowsheet.edges.findIndex(e => e.from === 'ammonia' && e.to === 'ammonia-product');
  close(lay.lineLengthM[prod], lay.tankFarmM - nh3.centreM + nh3.sideM / 2 + 2 * L.riserM, 1e-9);
  // Bigger plant, bigger pads, longer lines.
  assert.ok(PlantDesign.plantLayout(p, 10 * size('green-ammonia')).totalLineM > lay.totalLineM);
});

test('lines: sized for velocity and a pressure-drop budget; Darcy–Weisbach drop and its energy', () => {
  const piping = PlantDesign.PIPING_DEFAULTS;
  for (const id of ['green-ammonia', 'green-mto', 'abundance-salt']) {
    const p = byId.get(id);
    const h = PlantDesign.lineHydraulics(p, size(id));
    const cond = PlantDesign.lineConditions(p, null);
    let kWh = 0;
    h.lines.forEach((l, i) => {
      if (!l || l.dPBar == null) return;
      const e = p.flowsheet.edges[i];
      const kg = e.substances.reduce((t, [, v]) => t + v, 0);
      const D = l.innerDiameterM;
      const Q = kg * size(id) / 24 / 3600 / l.densityKgM3;
      close(l.velocityMS, Q / (Math.PI * D * D / 4), 1e-9);
      close(l.dPBar * 1e5, piping.frictionFactor * l.lengthM * (1 + piping.fittingsAllowance) / D * l.densityKgM3 * l.velocityMS ** 2 / 2, 1e-9);
      // Within budget, unless already at the largest standard size.
      // (at the line's own pressure: after the compressor or pump its unit needs)
      const budget = (e.phase === 'gas' ? Math.min(piping.gasBarPer100m, piping.gasShareOfPPer100m * cond[i].pressureBar) : piping.liquidBarPer100m) * l.lengthM / 100;
      assert.ok(l.dPBar <= budget * (1 + 1e-9) || l.size === '48"', `${id} ${e.from}→${e.to}: ${l.dPBar} bar over ${l.lengthM} m`);
      kWh += kg * l.dPBar * 1e5 / l.densityKgM3 / piping.pumpEfficiency / 3.6e6;
    });
    close(h.kWhPerKg, kWh, 1e-9);
    assert.ok(h.kWhPerKg > 0);
  }
  // A long small line is upsized rather than left at its velocity size (abundance-salt's caustic line).
  const salt = PlantDesign.lineHydraulics(byId.get('abundance-salt'), size('abundance-salt'));
  assert.ok(salt.lines.some(l => l?.upsized));
});

test('the simulator prices the pressure drop as energy, and heat tracing per traced metre of run', () => {
  const site = 'chile-mejillones';
  const ev = c => Company.evaluateAtYear({ ...input, config: c }, 'green-mto', site, size('green-mto'), 0);
  // With batteries at $350/kWh the plant follows the sun (at 2025 battery prices it is firmed on batteries),
  // so its lines carry nameplate flows.
  const sun = { utilization: { battery: { usdPerKWh: 350 } } };
  const on = ev(sun);
  const off = ev({ ...sun, piping: { enabled: false } });
  const P = on.piping;
  assert.ok(P && P.kWhPerKg > 0);
  close(P.energyKWhPerYear, P.kWhPerKg * on.annualKg, 1e-12);
  assert.ok(on.lcopUsdPerKg > off.lcopUsdPerKg);
  assert.ok(Math.abs(on.costBreakdownUsdPerKg.other - off.costBreakdownUsdPerKg.other) < 1e-9, 'energy, not other O&M');
  const b = on.costBreakdownUsdPerKg;
  close(b.energy + b.equipment + b.feedstock + b.other, on.grossCostUsdPerKg, 1e-9);
  // The lines at their design rate, as the plant design draws them: a sun-following unit's lines carry its
  // nameplate flow (bigger pipes at the same velocity, so less drop per kg), and a line through a buffer
  // is two half-runs, in fast and out steady. The priced energy is the drawn lines' own.
  assert.equal(on.utilization.strategy, 'sun-following');
  const flat = PlantDesign.lineHydraulics(byId.get('green-mto'), size('green-mto'), Company.DEFAULTS.piping);
  assert.notEqual(P.kWhPerKg, flat.kWhPerKg, 'the nameplate rates are used');
  for (const id of ['green-ammonia', 'green-mto', 'green-ft', 'green-hydrogen']) {
    const { ev: e, pkg } = PlantDesign.forPlant(Company, input, id, site, size(id));
    const mass = st => pkg.flowsheet.edges[st.edgeIndex].substances.reduce((t, [, v]) => t + v, 0);
    const drawn = pkg.streams.filter(st => st.kind === 'material' && st.kWhPerKgMoved > 0).reduce((t, st) => t + mass(st) * st.kWhPerKgMoved, 0);
    close(e.piping.kWhPerKg, drawn, 1e-9);
  }
  // Tracing: a cold site, each traced water line at its run on the layout.
  const cold = Company.evaluateAtYear(input, 'ft-liquids', 'us-great-salt-lake', size('ft-liquids'), 0);
  const p = byId.get('ft-liquids');
  const needs = PlantDesign.seasonalNeeds(p, require('../engine/feed-conditions.js').siteClimate(input.sites.find(s => s.id === 'us-great-salt-lake'), require('../data/site-climate.js').PLACES));
  const runs = PlantDesign.plantLayout(p, size('ft-liquids')).lineLengthM;
  const metres = needs.tracedEdges.reduce((t, i) => t + runs[i], 0);
  assert.ok(needs.tracedEdges.length >= 1 && metres > 100, `${metres} m`);
  close(cold.seasonal.tracedLengthM, metres, 1e-12);
});

test('line conditions: the same rules as the drawn streams, at the site', () => {
  for (const [id, site] of [['green-ammonia', 'chile-mejillones'], ['ft-liquids', 'us-great-salt-lake'], ['green-mto', 'namibia-walvis-bay']]) {
    const inp = id === 'green-mto' ? { ...input, config: { designs: { units: require('../engine/designs/electrolyzer.js').simulatorOverride(require('../engine/designs/electrolyzer.js').PRESETS.lean.params) } } } : input;
    const { pkg } = PlantDesign.forPlant(Company, inp, id, site, size(id));
    const cfg = Company.mergeConfig(inp.config);
    const p = Company.asBuiltPathway(byId.get(id), cfg, [], byId);
    const cond = PlantDesign.lineConditions(p, pkg.basis.climate, cfg.designs?.units);
    for (const st of pkg.streams.filter(x => x.kind === 'material' && !x.buffer)) {
      const c = cond[st.edgeIndex];
      for (const k of ['T_C', 'T_summer_C', 'P_bar', 'pressureBar', 'sizingT_C']) assert.equal(c[k], st[k], `${id} stream ${st.no} ${k}`);
    }
  }
});

test('the plant design gives every line its run and drop, and itemizes the pressure-drop energy', () => {
  const { ev, pkg } = PlantDesign.forPlant(Company, input, 'green-ammonia', 'chile-mejillones', size('green-ammonia'));
  const lay = pkg.layout;
  for (const st of pkg.streams.filter(s => s.kind === 'material' && !s.buffer)) close(st.lengthM, lay.lineLengthM[st.edgeIndex], 1e-12);
  assert.ok(pkg.streams.some(s => s.dPBar > 0));
  const line = pkg.tea.opexLines.find(l => /Line pressure drop/.test(l.label));
  close(line.usd, ev.piping.energyUsdPerYear, 1e-12);
  const sum = (xs, f) => xs.reduce((t, x) => t + f(x), 0);
  close(sum(pkg.tea.opexLines, l => l.usd), ev.opex.total, 1e-9);
  close(sum(pkg.tea.lcop, l => l.usdPerKg), ev.lcopUsdPerKg, 1e-9);
});

test('a sun-following unit’s pad holds its nameplate equipment; tracing follows the longer runs', () => {
  const F = require('../engine/designs/fischer-tropsch.js');
  const E = require('../engine/designs/electrolyzer.js');
  const config = { designs: { units: { ...E.simulatorOverride(E.PRESETS.lean.params), ...F.simulatorOverride(F.PRESETS.lean.params) } } };
  const inp = { ...input, config };
  const p = byId.get('ft-liquids');
  const { ev, pkg } = PlantDesign.forPlant(Company, inp, 'ft-liquids', 'us-great-salt-lake', size('ft-liquids'));
  assert.equal(ev.utilization.strategy, 'sun-following');
  const nameplate = ev.utilization.flexNameplateFactor;
  const built = Company.asBuiltPathway(p, Company.mergeConfig(config), ev.integration, byId);
  const flat = PlantDesign.plantLayout(built, size('ft-liquids'));
  // Each sun-following unit's pad is its 24 h pad × the nameplate factor (above the floor).
  for (const pad of pkg.layout.pads) {
    const base = flat.pads.find(x => x.nodeId === pad.nodeId);
    const eq = pkg.equipment.find(e => e.nodeId === pad.nodeId);
    const spec = require('../engine/footprint.js').PROCESS_INTENSITIES[pad.unit];
    if (eq.mode === 'sun-following' && base.areaM2 > (spec?.floorM2 ?? 0) * 1.01) close(pad.areaM2, base.areaM2 * nameplate, 1e-9);
  }
  assert.ok(pkg.layout.totalLineM > flat.totalLineM);
  // Tracing: the traced runs on that layout, priced after the solar design, and not resized again.
  const needs = PlantDesign.seasonalNeeds(built, pkg.basis.climate);
  const metres = needs.tracedEdges.reduce((t, i) => t + pkg.layout.lineLengthM[i], 0);
  close(ev.seasonal.tracedLengthM, metres, 1e-12);
  assert.ok(metres > needs.tracedEdges.reduce((t, i) => t + flat.lineLengthM[i], 0));
  // $/m × metres × the site's capex multiplier (the process class's year-0 cost factor is 1).
  close(ev.unitCapexUsd['seasonal:tracing'], metres * Company.DEFAULTS.seasonal.tracingUsdPerM * (input.sites.find(s => s.id === 'us-great-salt-lake').capexMultiplier || 1), 1e-6);
});

test('the plant’s plot is land it buys, beside its PV field', () => {
  for (const id of ['green-ammonia', 'cement', 'sea-salt']) {
    const p = byId.get(id);
    const site = p.refSiteId || 'chile-mejillones';
    const { ev, pkg } = PlantDesign.forPlant(Company, input, id, site, size(id));
    const lay = pkg.layout;
    // The plot plan's bounding box: rack and tank farm by the widest pad plus the rack corridor.
    const widest = Math.max(...lay.pads.map(x => x.sideM));
    close(lay.plotM2, (lay.tankFarmM + L.tankFarmDepthM) * (widest + L.rackCorridorM), 1e-9);
    assert.ok(lay.plotM2 > lay.pads.reduce((t, x) => t + x.areaM2, 0), 'gaps and rack included');
    // Land = PV field + plot + any process area the recipe carries (sea-salt's evaporation ponds).
    const pvHa = ev.pvKWp * Company.DEFAULTS.pv.landHaPerKWp;
    close(ev.landHa, pvHa + lay.plotHa + (Number(p.landHaPerKgDay) || 0) * size(id), 1e-9);
  }
});

test('lines too big for one pipe still have a drop; interconnects and rack are priced capex', () => {
  // The aluminium smelter's off-gas at a sun-following rate is a round duct: a Darcy drop on its diameter.
  const al = byId.get('aluminium');
  const h = PlantDesign.lineHydraulics(al, size('aluminium'), PlantDesign.PIPING_DEFAULTS, () => 3.3);
  const duct = h.lines.find(l => /^duct/.test(l?.size || ''));
  assert.ok(duct && duct.dPBar > 0 && duct.steelKg > 0, 'duct priced and dropped');
  // Gas to waste goes to a stack beside its unit, not along the rack.
  const i = h.lines.indexOf(duct);
  const pad = h.layout.pads.find(x => x.nodeId === al.flowsheet.edges[i].from);
  close(duct.lengthM, Math.max(L.minLineM, pad.sideM / 2 + L.stackRunM + 2 * L.riserM), 1e-9);
  // Water and brine near ambient run in HDPE, the rest in steel.
  const salt = PlantDesign.lineHydraulics(byId.get('sea-salt'), size('sea-salt'));
  assert.ok(salt.lines.filter(l => l?.material).every(l => l.material === 'HDPE'));
  // Capex: steel × $/kg + HDPE × $/kg + a rack only where there are steel lines, at the site and year factors.
  const P = Company.DEFAULTS.piping;
  for (const [id, site] of [['green-ammonia', 'chile-mejillones'], ['sea-salt', null]]) {
    const p = byId.get(id);
    const ev = Company.evaluateAtYear(input, id, site || p.refSiteId || 'chile-mejillones', size(id), 0);
    const mult = input.sites.find(s => s.id === ev.siteId).capexMultiplier || 1;
    const rack = ev.piping.steelKg > 0 ? ev.piping.rackM * P.rackKgPerM * P.rackUsdPerKg : 0;
    close(ev.unitCapexUsd['piping:interconnect'], (ev.piping.steelKg * P.pipeUsdPerKg + ev.piping.hdpeKg * P.hdpeUsdPerKg + rack) * mult, 1e-9);
    close(ev.piping.capexUsd, ev.unitCapexUsd['piping:interconnect'], 1e-12);
  }
});
