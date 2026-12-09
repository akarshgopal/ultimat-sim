// Checked numbers in smelter.md (scripts/doc-facts.cjs).
const fs = require('node:fs');
const path = require('node:path');
const D = require('../../engine/designs/smelter.js');
const Bom = require('../../data/bom.js');
const PATHWAY = require('../../data/pathways.js').PATHWAYS.find(p => p.id === 'aluminium');

const ID = 'smelter';
const UNIT = 'aluminium-smelter';
const lean = D.PRESETS.lean.params;
// Aluminium rows only: the scoreboard restricted to the aluminium pathway gives the same row, in a fraction of the time.
const AL = { build: { allowPathways: ['aluminium'] } };
const DESIGN_IDS = fs.readdirSync(path.join(__dirname, '../../engine/designs')).filter(f => f.endsWith('.js'))
  .map(f => require(`../../engine/designs/${f}`)).filter(m => m.PRESETS?.lean).map(m => m.id);
const set = (preset, overrides = {}) => ({ preset, overrides });

// Design variants: [name, preset, overrides]; each is scored today and at the frontier.
const VARIANTS = {
  lean: ['lean', {}],
  today: ['today', {}],
  deep: ['deep', {}],
  drained: ['drained', {}],
  inert: ['inertDrained', {}],
  j60: ['lean', { anodeCurrentDensity: 0.6 }],
  j65: ['lean', { anodeCurrentDensity: 0.65 }],
  j80: ['lean', { anodeCurrentDensity: 0.8 }],
  j90: ['lean', { anodeCurrentDensity: 0.9 }],
  boost100: ['lean', { boostTarget: 1.0 }],
  boost115: ['lean', { boostTarget: 1.15 }],
  ka300: ['lean', { amperageKA: 300 }],
  ka400: ['lean', { amperageKA: 400 }],
  acd55: ['lean', { acdMaxCm: 5.5 }],
  acd9: ['lean', { acdMaxCm: 9 }],
  bus25: ['lean', { busbarCurrentDensityAPerMm2: 0.25 }],
  bus60: ['lean', { busbarCurrentDensityAPerMm2: 0.6 }],
  rect: ['lean', { coupling: 'rectiformer' }],
};

const scenarios = {
  today: { base: 'today' },
  frontier: { base: 'frontier' },
  aToday: { base: 'today', config: AL },
  aFrontier: { base: 'frontier', ds: { [ID]: null }, config: AL },
  aFrontierRecipesOnly: { base: 'frontier', ds: Object.fromEntries(DESIGN_IDS.map(id => [id, null])), config: AL },
};
for (const [name, [preset, overrides]] of Object.entries(VARIANTS)) {
  scenarios[`t-${name}`] = { base: 'today', ds: { [ID]: set(preset, overrides) }, config: AL };
  scenarios[`f-${name}`] = { base: 'frontier', ds: { [ID]: set(preset, overrides) }, config: AL };
}

// A plant's storage (battery and heat store GWh, output factor) is not on the scoreboard row: evaluate the
// row's plant (best site, scoreboard size) here, through the same store and engine as scripts/doc-facts.cjs.
// The forced-turndown boards run here too: they patch the design unit the store hands out, so each runs on a
// copy of the config (a config patch in a shared scenario would change that unit for the next scenario).
let APP = null;
function deepMerge(target, patch) {
  for (const [k, v] of Object.entries(patch || {})) {
    if (v && typeof v === 'object' && !Array.isArray(v) && target[k] && typeof target[k] === 'object') deepMerge(target[k], v);
    else target[k] = v;
  }
  return target;
}
function plantOf(spec, row) {
  APP = APP || require('../../scripts/lib/node-app.cjs').loadApp();
  const Store = APP.Store;
  const s = spec.base === 'frontier' ? { ...Store.defaults(), ...Store.FRONTIER } : Store.defaults();
  const ds = { ...(s.ds || {}) };
  for (const [id, entry] of Object.entries(spec.ds || {})) {
    if (entry === null) delete ds[id];
    else ds[id] = entry;
  }
  Object.assign(s, { ds });
  const config = structuredClone(Store.toConfig(s));
  config.build.allowPathways = null;
  deepMerge(config, spec.config);
  const size = PATHWAY.refOutputKgPerDay * Store.RANK_SIZE_MULTIPLE;
  const ev = APP.FoundryCompany.evaluateAtYear({ pathways: APP.FoundryPathways.PATHWAYS, markets: APP.FoundryMarkets.MARKETS, sites: APP.FoundrySites.SITES, config }, 'aluminium', row.siteId, size);
  if (row.lcopUsdPerKg != null && Math.abs(ev.lcopUsdPerKg - row.lcopUsdPerKg) > 1e-9) throw new Error(`plant at ${row.siteId} does not reproduce the scoreboard row`);
  return ev;
}
function forcedTurndown(base, t) {
  APP = APP || require('../../scripts/lib/node-app.cjs').loadApp();
  const Store = APP.Store;
  const s = base === 'frontier' ? { ...Store.defaults(), ...Store.FRONTIER } : { ...Store.defaults(), ds: { [ID]: set('lean') } };
  const config = structuredClone(Store.toConfig(s));
  config.build.allowPathways = ['aluminium'];
  if (t != null) config.designs.units[UNIT].minTurndown = t;
  const input = { pathways: APP.FoundryPathways.PATHWAYS, markets: APP.FoundryMarkets.MARKETS, sites: APP.FoundrySites.SITES, config };
  const row = APP.FoundryCompany.abundanceScoreboard(input, { sizeMultiple: Store.RANK_SIZE_MULTIPLE }).rows.find(r => r.product === 'aluminium');
  const ev = APP.FoundryCompany.evaluateAtYear(input, 'aluminium', row.siteId, PATHWAY.refOutputKgPerDay * Store.RANK_SIZE_MULTIPLE);
  return { row, ev };
}

function facts({ board, fmt }) {
  const d = name => D.design({ ...D.PRESETS[VARIANTS[name][0]].params, ...VARIANTS[name][1] });
  const L = d('lean');
  const T = d('today');
  const DR = d('drained');
  const IN = d('inert');
  const DP = d('deep');
  const NAT = D.design({ ...lean, shellHx: 'natural' });
  const ovL = D.simulatorOverride(lean)[UNIT];
  const ovT = D.simulatorOverride(D.PRESETS.today.params)[UNIT];
  const recipe = D.recipeAtSize(L.params.plantKgAlPerDay);
  const al = name => board(name).row('aluminium');
  const ratio = name => fmt(al(name).costRatio, 2);
  const cost = (name, digits) => fmt(al(name).lcopUsdPerKg, digits);
  const usd = (name, id) => {
    const it = al(name).costItems.find(x => x.id === id);
    if (!it) throw new Error(`${name}: no cost item ${id}`);
    return it.usdPerKg;
  };
  const item = (name, id) => fmt(usd(name, id), 2);
  const part = (x, prefix) => {
    const p = x.parts.find(y => y.part.startsWith(prefix));
    if (!p) throw new Error(`no part ${prefix}`);
    return p;
  };
  const sum = (x, prefixes, key) => prefixes.reduce((s, pre) => s + part(x, pre)[key], 0);
  const plantKg = L.params.plantKgAlPerDay;
  const env = x => x.envelope;
  const hours = v => (v >= 10 ? fmt(v, 0) : fmt(v, 1));
  const hold = (p, xs) => xs.map(x => hours(D.holdHours(p, x)));
  const scen = name => scenarios[name];
  const plant = name => plantOf(scen(name), al(name));
  const gwh = (name, key) => fmt(plant(name).utilization[key] / 1e6, 1);
  const bayerKWh = name => al(name).energyKWhPerKg - (name === 'aToday' ? D.RECIPE[UNIT].kWhPerKg : L.kWhPerKg);
  const anode = PATHWAY.feeds.find(f => f.id === 'carbon-anode');
  const anodeUsd = anode.usdPerKg + anode.freightUsdPerKg;
  const processFloor = Bom.floors().process.floorFraction;
  const heatPerKg = x => x.heat.genNomKW * 24 / x.pot.kgPerDayNominal;
  const maxKA = L.params.anodeCurrentDensity * 1e4 * (L.params.maxCavityLengthM - L.params.endAllowanceM) * (L.params.cavityWidthM - 0.7) / 1000;
  const inertUsd = IN.parts.filter(x => x.part.startsWith('Inert anodes')).reduce((s, x) => s + x.usd, 0);
  const inertKgPerPot = IN.pot.anodeM2 * IN.params.anodes.inert.kgPerM2;
  const leverFrontier = Object.keys(VARIANTS).filter(n => n !== 'today').map(n => al(`f-${n}`).lcopUsdPerKg);
  const spread = (Math.max(...leverFrontier) - Math.min(...leverFrontier)) / (Math.max(...leverFrontier) + Math.min(...leverFrontier));
  const acd9 = d('acd9');
  const TD = [0.86, 0.75, null, 0.6, 0.5, 0.4, 0.3, 0.2];
  const tdCache = new Map();
  const td = (base, t) => {
    const key = `${base}:${t}`;
    if (!tdCache.has(key)) tdCache.set(key, forcedTurndown(base, t));
    return tdCache.get(key);
  };
  const fanKW = Number(part(L, 'Shell cooling fans').note.match(/\d+/)[0]);
  const lever = (label, names, cols) => [label, ...cols(names)];
  const rowOf = (name, { inst = 0, kwh = 2 } = {}) => {
    const x = d(name);
    return { inst: fmt(x.installedUsdPerKgDay, inst), kwh: fmt(x.kWhPerKg, kwh), t: fmt(x.minTurndown, 2), today: cost(`t-${name}`, 2), frontier: cost(`f-${name}`, 3), lo: fmt(env(x).xNight, 2), hi: fmt(env(x).xPeak, 2) };
  };
  const multi = (names, key) => names.map(n => rowOf(n)[key]).join(' / ');
  const r = rowOf;
  return [
    // Intro
    ['1,890 × 100^−0.15 = **${} per kg/day** (≈ ${} per t/yr)', fmt(recipe, 0), fmt.int(Math.round(recipe * 1000 / 365 / 100) * 100)],
    // Why this unit
    ['Primary aluminium is a {} Mt/yr market at ${}/kg. On the recipe it is **blocked at {}× price today** (${}/kg), and its largest item is energy: ${}/kg for {} kWh/kg ({} for the smelter, {} for Bayer alumina)',
      fmt(al('aToday').worldDemandT / 1e6, 0), fmt(al('aToday').priceUsdPerKg, 2), ratio('aToday'), cost('aToday', 2), item('aToday', 'energy'), fmt(al('aToday').energyKWhPerKg, 1), fmt(D.RECIPE[UNIT].kWhPerKg, 0), fmt(bayerKWh('aToday'), 1)],
    ['a 1,000 t/day recipe plant carries **{} GWh of batteries** (≈ ${} billion, ~{}× the ${} billion smelter) plus {} GWh of molten-salt heat store, which carries the steam for Bayer digestion for less than a battery would',
      gwh('aToday', 'batteryKWh'), fmt(plant('aToday').utilization.batteryUsd / 1e9, 1), fmt(plant('aToday').utilization.batteryUsd / (recipe * plantKg), 0), fmt(recipe * plantKg / 1e9, 2), gwh('aToday', 'thermalKWh')],
    // Requirements
    ['ΔH = {} kWh/kg (carbon anode) is the floor | Each kWh/kg is ~${}/kg at today\'s PV', fmt(D.THERMO_MIN_KWH_PER_KG.carbon, 2), fmt(al('t-lean').effectiveEnergyUsdPerKWh, 2)],
    // The status words in the templates below are literal: fail here if the scoreboard disagrees.
    ...(() => {
      const want = { aToday: 'blocked', 't-today': 'blocked', 't-lean': 'feasible', 't-drained': 'feasible', 't-inert': 'feasible',
        aFrontier: 'abundant', 'f-today': 'abundant', 'f-lean': 'abundant', 'f-drained': 'abundant', 'f-inert': 'abundant' };
      const wrong = Object.entries(want).filter(([name, status]) => al(name).status !== status).map(([name, status]) => `${name} is ${al(name).status} at ${ratio(name)}×, the text says ${status}`);
      if (wrong.length) throw new Error(`smelter doc: ${wrong.join('; ')}`);
      return [];
    })(),
    // Model results
    ['| Installed | ${} per kg/day (${} per t/yr) | **${} per kg/day** (${} per t/yr) | ${} | ${} |', fmt(T.installedUsdPerKgDay, 0), fmt.int(T.installedUsdPerTonneYear), fmt(L.installedUsdPerKgDay, 0), fmt.int(L.installedUsdPerTonneYear), fmt(DR.installedUsdPerKgDay, 0), fmt.int(IN.installedUsdPerKgDay)],
    ['| capexFactor (vs ${}) | {} | **{}** | {} | {} |', fmt(recipe, 0), ...[T, L, DR, IN].map(x => fmt(x.vsRecipe.capexFactor, 3))],
    ['| Raw materials / idiot index | ${} / {}× | ${} / **{}×** | ${} / {}× | ${} / {}× |', ...[T, L, DR, IN].flatMap(x => [fmt(x.materialsUsdPerKgDay, 0), fmt(x.idiotIndex, 1)])],
    ['| materialsFactor | {} | {} | {} | {} |', ...[T, L, DR, IN].map(x => fmt(x.vsRecipe.materialsFactor, 3))],
    ['| Energy, cycle average (AC) | {} kWh/kg (energyFactor {}) | **{} kWh/kg ({})** | {} ({}) | {} ({}) |', ...[T, L, DR, IN].flatMap(x => [fmt(x.kWhPerKg, 2), fmt(x.vsRecipe.energyFactor, 3)])],
    ['| … at peak / nominal / night | {} / {} / {} | {} / {} / {} | {} / {} / {} | {} / {} / {} |', ...[T, L, DR, IN].flatMap(x => [fmt(x.kWhPeak, 2), fmt(x.kWhNominal, 2), fmt(x.kWhNight, 2)])],
    ['| Pots | {} × {} kA, {} A/cm², {} × {} m | {} × {} kA, {} A/cm², {} × {} m | {} × {} kA | {} × {} kA |',
      T.nPots, fmt(T.params.amperageKA, 0), fmt(T.params.anodeCurrentDensity, 2), fmt(T.pot.shellL, 1), fmt(T.pot.shellW, 1),
      L.nPots, fmt(L.params.amperageKA, 0), fmt(L.params.anodeCurrentDensity, 2), fmt(L.pot.shellL, 0), fmt(L.pot.shellW, 1),
      DR.nPots, fmt(DR.params.amperageKA, 0), IN.nPots, fmt(IN.params.amperageKA, 0)],
    ['| Cell at nominal | {} V + {} V bus, ACD {} cm, CE {}% | {} V + {} V, ACD {} cm, CE {}% | {} V, CE {}% | {} V, CE {}% |',
      fmt(env(T).nominal.vPot, 2), fmt(env(T).nominal.vBus, 2), fmt(env(T).nominal.acd, 1), fmt.pct(env(T).nominal.ce, 1),
      fmt(env(L).nominal.vPot, 2), fmt(env(L).nominal.vBus, 2), fmt(env(L).nominal.acd, 1), fmt.pct(env(L).nominal.ce, 1),
      fmt(env(DR).nominal.vPot, 2), fmt.pct(env(DR).nominal.ce, 1), fmt(env(IN).nominal.vPot, 2), fmt.pct(env(IN).nominal.ce, 1)],
    ['| Operating band (× nominal current) | {}–{} (no boost) | **{}–{}** | {}–{} | {}–{} |', ...[T, L, DR, IN].flatMap(x => [fmt(env(x).xNight, 2), fmt(env(x).xPeak, 2)])],
    ['| Night floor (÷ peak) → engine `minTurndown` | {} → **{}** | {} → **{}** | {} → {} | {} → {} |', ...[T, L, DR, IN].flatMap(x => [fmt(env(x).nightFloor, 2), fmt(x.minTurndown, 3)])],
    ['| Power conversion | AC rectiformers, {} MW | DC/DC from PV, {} MW DC peak, one {} V line | {} MW | {} MW |', fmt(T.peakMW, 0), fmt(L.peakMW, 0), fmt(L.lineVoltage, 0), fmt(DR.peakMW, 0), fmt(IN.peakMW, 0)],
    ['Lean override: `{ capexFactor: {}, energyFactor: {}, materialsFactor: {}, minTurndown: {}, flexible: false, refMultiple: {}, scaleExponent: {} }`; today\'s: `{ {}, {}, {}, {}, false, {}, {} }`',
      fmt(ovL.capexFactor, 3), fmt(ovL.energyFactor, 3), fmt(ovL.materialsFactor, 3), fmt(ovL.minTurndown, 3), fmt(ovL.refMultiple, 0), fmt(ovL.scaleExponent, 2),
      fmt(ovT.capexFactor, 3), fmt(ovT.energyFactor, 3), fmt(ovT.materialsFactor, 3), fmt(ovT.minTurndown, 3), fmt(ovT.refMultiple, 0), fmt(ovT.scaleExponent, 2)],
    // Cell and heat balance
    ['(1.20 V for carbon) + anode overvoltage (Tafel, {} V at 0.85 A/cm²)', fmt(L.params.anodes.carbon.eta0, 2)],
    ['with ρ = {} Ω·cm: {} V at 0.85 A/cm² and 4.5 cm.', fmt(L.params.bathResistivityOhmCm, 2), fmt(0.85 * L.params.bathResistivityOhmCm * 4.5 / L.params.bathFringeFactor, 2)],
    ['Bubbles add {} V; anode and cathode conductors {} Ω·cm².', fmt(L.params.anodes.carbon.bubbleV, 2), fmt(L.params.anodes.carbon.rOhmCm2 + L.params.cathodes.flat.rOhmCm2, 2)],
    ['the reaction enthalpy **ΔH = {} kWh/kg**', fmt(D.THERMO_MIN_KWH_PER_KG.carbon, 2)],
    ['a thermoneutral voltage V_tn = {} V. Inert anodes, which give off O₂, need {} kWh/kg ({} V).', fmt(L.heat.vThermoneutral, 2), fmt(D.THERMO_MIN_KWH_PER_KG.inert, 2), fmt(IN.heat.vThermoneutral, 2)],
    ['({} kW for today\'s pot), which leaves through the side walls ({}%), the top ({}%: crust, anode cover, off-gas) and the bottom ({}%)',
      fmt(T.heat.genNomKW, 0), fmt.pct(T.heat.sideShare, 0), fmt.pct(T.heat.topShare, 0), fmt.pct(T.heat.bottomShare, 0)],
    ['With fixed shell cooling the ledge window allows q = {}–{} kW/m²; with a shell heat exchanger (insulate at night, blow air by day) only the superheat window binds, q = {}–{} kW/m².',
      ...T.heat.sideFluxKWPerM2.map(v => fmt(v, 1)), fmt(L.heat.sideFluxKWPerM2[0], 2), fmt(L.heat.sideFluxKWPerM2[1], 1)],
    ['today\'s pot needs {} kWh/kg at its {} floor against {} at nominal.', fmt(T.kWhNight, 2), fmt(env(T).xNight, 2), fmt(T.kWhNominal, 2)],
    ['is **{} MWh per pot** (today\'s pot, with fixed cooling: {} MWh)', fmt(env(L).ledgeBufferKWh / 1000, 2), fmt(env(T).ledgeBufferKWh / 1000, 2)],
    ['(lean: {}–{} steady, {}–{} on a daily cycle)', fmt(env(L).xMinSteady, 2), fmt(env(L).xMaxSteady, 2), fmt(env(L).xMin, 2), fmt(env(L).xMaxPhysical, 2)],
    ['asked for {} cm, it runs {} cm.', fmt(L.params.acdNominalCm, 1), fmt(env(L).acdNomCm, 2)],
    // How low
    ['| None (today\'s 400 kA pot) | {}–{} | {}–{} | {} (no boost rating) | {} | {} / {} / {} |', fmt(env(T).xMinSteady, 2), fmt(env(T).xMaxSteady, 2), fmt(env(T).xMin, 2), fmt(env(T).xMaxPhysical, 2), fmt(env(T).nightFloor, 2), fmt(T.minTurndown, 3), ...hold(D.PRESETS.today.params, [0.7, 0.6, 0.5])],
    ['| None, lean 500 kA pot, boost rated | {}–{} | {}–{} | {} | {} | — |', fmt(env(NAT).xMinSteady, 2), fmt(env(NAT).xMaxSteady, 2), fmt(env(NAT).xMin, 2), fmt(env(NAT).xMaxPhysical, 2), fmt(env(NAT).nightFloor, 2), fmt(NAT.minTurndown, 3)],
    ['| **Shell heat exchangers (EnPot-type), lean** | {}–{} | **{}–{}** | **{}** | **{}** | {} / {} / {} |', fmt(env(L).xMinSteady, 2), fmt(env(L).xMaxSteady, 2), fmt(env(L).xMin, 2), fmt(env(L).xMaxPhysical, 2), fmt(env(L).nightFloor, 2), fmt(L.minTurndown, 3), ...hold(lean, [0.7, 0.6, 0.5])],
    ['| Deep: heavy jackets, draft 0.6–1.8× | {}–{} | {}–{} | {} | {} | {} / {} / {} |', fmt(env(DP).xMinSteady, 2), fmt(env(DP).xMaxSteady, 2), fmt(env(DP).xMin, 2), fmt(env(DP).xMaxPhysical, 2), fmt(env(DP).nightFloor, 2), fmt(DP.minTurndown, 3), ...hold(D.PRESETS.deep.params, [0.7, 0.6, 0.5])],
    ['Shell heat exchangers buy roughly **−{}% / +{}% around nominal**', fmt.pct(1 - env(L).xMin, 0), fmt.pct(env(L).xMaxPhysical - 1, 0)],
    ['adds only ~{} points at night', fmt.pct(env(L).xMin - env(DP).xMin, 0)],
    ['(~{}–{} kW for the lean pot)', fmt.sig(env(L).night.heatW / 1000, 2), fmt.sig(L.heat.lossMinKW, 2)],
    ['(9 cm: floor {}, {} kWh/kg)', fmt(env(acd9).nightFloor, 2), fmt(acd9.kWhPerKg, 2)],
    ['For a conventional potline the physical floor gives t = {}', fmt(T.minTurndown, 3)],
    // Levers
    ['| Anode current density 0.60 A/cm² | {} | {} | {}–{} | {} | {} | {} |', ...(x => [x.inst, x.kwh, x.lo, x.hi, x.t, x.today, x.frontier])(r('j60'))],
    ['| 0.65 | {} | {} | {}–{} | {} | {} | {} |', ...(x => [x.inst, x.kwh, x.lo, x.hi, x.t, x.today, x.frontier])(r('j65'))],
    ['| **0.70 (lean)** | **{}** | **{}** | **{}–{}** | **{}** | **{}** | **{}** |', ...(x => [x.inst, x.kwh, x.lo, x.hi, x.t, x.today, x.frontier])(r('lean'))],
    ['| 0.80 | {} | {} | {}–{} | {} | {} | {} |', ...(x => [x.inst, x.kwh, x.lo, x.hi, x.t, x.today, x.frontier])(r('j80'))],
    ['| 0.90 | {} | {} | {}–{} | {} | {} | {} |', ...(x => [x.inst, x.kwh, x.lo, x.hi, x.t, x.today, x.frontier])(r('j90'))],
    lever('| Boost rating 1.0 / 1.15 / 1.3 | {} / {} / {} | {} / {} / {} | — | {} / {} / {} | {} / {} / {} | {} / {} / {} |', ['boost100', 'boost115', 'lean'],
      n => ['inst', 'kwh', 't', 'today', 'frontier'].flatMap(k => n.map(m => r(m)[k]))),
    lever('| Pot amperage 300 / 400 / 500 kA | {} / {} / {} | {} / {} / {} | — | {} / {} / {} | {} / {} / {} | {} / {} / {} |', ['ka300', 'ka400', 'lean'],
      n => ['inst', 'kwh', 't', 'today', 'frontier'].flatMap(k => n.map(m => r(m)[k]))),
    ['| Max ACD 5.5 / 7 / 9 cm | {} | {} / {} / {} | from {} / {} / {} | {} / {} / {} | {} / {} / {} | {} / {} / {} |', r('lean').inst,
      ...['acd55', 'lean', 'acd9'].map(m => r(m).kwh), ...['acd55', 'lean', 'acd9'].map(m => fmt(env(d(m)).xNight, 2)),
      ...['t', 'today', 'frontier'].flatMap(k => ['acd55', 'lean', 'acd9'].map(m => r(m)[k]))],
    ['| Busbar 0.25 / 0.4 / 0.6 A/mm² | {} / {} / {} | {} / {} / {} | — | {} | {} / {} / {} | {} / {} / {} |',
      ...['inst', 'kwh'].flatMap(k => ['bus25', 'lean', 'bus60'].map(m => r(m)[k])), r('lean').t, ...['today', 'frontier'].flatMap(k => ['bus25', 'lean', 'bus60'].map(m => r(m)[k]))],
    ['| AC rectiformers instead of DC/DC | {} | {} | — | {} | {} | {} |', ...(x => [x.inst, x.kwh, x.t, x.today, x.frontier])(r('rect'))],
    ['| Deep-modulation shell | {} | {} | {}–{} | {} | {} | {} |', ...(x => [x.inst, x.kwh, x.lo, x.hi, x.t, x.today, x.frontier])(r('deep'))],
    ['| Drained TiB₂ cathode (carbon anode) | {} | **{}** | {}–{} | {} | **{}** | {} |', ...(x => [x.inst, x.kwh, x.lo, x.hi, x.t, x.today, x.frontier])(r('drained'))],
    ['| Inert anode + drained cathode | {} | {} | {}–{} | {} | {} | **{}** |', ...(x => [fmt.int(d('inert').installedUsdPerKgDay), x.kwh, x.lo, x.hi, x.t, x.today, x.frontier])(r('inert'))],
    ['| *Recipe / today preset* | *{} / {}* | *{} / {}* | | *0.7 / {}* | *{} / {}* | *{} / {}* |', fmt(recipe, 0), r('today').inst, fmt(D.RECIPE[UNIT].kWhPerKg, 1), r('today').kwh,
      fmt(T.minTurndown, 2), cost('aToday', 2), r('today').today, cost('aFrontier', 3), r('today').frontier],
    ['Once the unit is lean, 1 kWh/kg is ${}/kg.', fmt(al('t-lean').effectiveEnergyUsdPerKWh, 2)],
    ['and the band closes ({} floor at 0.60)', fmt(env(d('j60')).xNight, 2)],
    ['At 1.3× the line is {}% cheaper per kg/day', fmt.pct(1 - L.installedUsdPerKgDay / d('boost100').installedUsdPerKgDay, 0)],
    ['so at 0.7 A/cm² a pot carries at most ~{} kA', fmt.sig(maxKA, 2)],
    ['the biggest single kWh lever: −{} kWh/kg', fmt(L.kWhPerKg - DR.kWhPerKg, 2)],
    ['plus +{} point CE', fmt.pct(env(DR).nominal.ce - env(L).nominal.ce, 0)],
    ['**Inert anodes** need +{} V of reversible voltage and +{} kWh/kg of reaction enthalpy, and ~{} t of Cu–Ni–Fe anode per pot replaced every {} years costs ~${} per kg/day',
      fmt(IN.params.anodes.inert.eRev - L.params.anodes.carbon.eRev, 1), fmt(D.THERMO_MIN_KWH_PER_KG.inert - D.THERMO_MIN_KWH_PER_KG.carbon, 1), fmt(inertKgPerPot / 1000, 0), fmt(IN.params.anodes.inert.lifeYears, 0), fmt.sig(inertUsd, 2)],
    ['removes the purchased carbon anode (${}/kg Al: {} kg at ${})', fmt(usd('t-lean', 'carbon-anode'), 3), fmt(anode.kgPerKg, 3), fmt(anodeUsd, 2)],
    ['they also remove {} kg CO₂/kg', fmt(anode.kgPerKg * 44.01 / 12.011, 2)],
    ['**At the frontier the rankings compress to ±{}%**', fmt.pct(spread, 0)],
    // Turndown
    ['| $/kg today | {} | {} | **{}** | {} | {} | {} | {} | {} |', ...TD.map(t => fmt(td('today', t).row.lcopUsdPerKg, 2))],
    ['| Output factor today | {} | {} | **{}** | {} | {} | {} | {} | {} |', ...TD.map(t => fmt(td('today', t).ev.utilization.outputFactor, 2))],
    ['| Battery today (GWh per 1,000 t/day) | {} | {} | **{}** | {} | {} | {} | {} | {} |', ...TD.map(t => fmt(td('today', t).ev.utilization.batteryKWh / 1e6, 1))],
    ['| $/kg frontier | {} | {} | **{}** | {} | {} | {} | {} | {} |', ...TD.map(t => fmt(td('frontier', t).row.lcopUsdPerKg, 3))],
    ['| Output factor frontier | {} | {} | **{}** | {} | {} | {} | {} | {} |', ...TD.map(t => fmt(td('frontier', t).ev.utilization.outputFactor, 2))],
    ['| Engine t | 0.86 | 0.75 | **{} (lean)** |', fmt(L.minTurndown, 2)],
    ['It runs the lean line at an output factor of {} today and {} at the frontier', fmt(td('today', null).ev.utilization.outputFactor, 2), fmt(td('frontier', null).ev.utilization.outputFactor, 2)],
    ['well above its {} floor', fmt(L.minTurndown, 2)],
    (() => {
      // What a floor costs against the engine's own choice, today and at the frontier.
      const extra = (base, t) => td(base, t).row.lcopUsdPerKg - td(base, null).row.lcopUsdPerKg;
      const say = v => (v < 5e-4 ? 'nothing' : 'a little');
      const below = TD.filter(t => t != null && t < L.minTurndown).every(t => ['today', 'frontier'].every(b => Math.abs(extra(b, t)) < 5e-4));
      return [`A floor of {} costs ${say(extra('today', TD[0]))} today and ${say(extra('frontier', TD[0]))} at the frontier; any floor below {} ${below ? 'changes nothing' : 'CHANGES THE COST'}.`, fmt(TD[0], 2), fmt(L.minTurndown, 2)];
    })(),
    ['(the deep shell costs ~${} per kg/day more and returns nothing)', fmt(DP.installedUsdPerKgDay - L.installedUsdPerKgDay, 0)],
    // Scoreboard
    ['| Today | recipe | blocked | {}× | {} | {} | energy {}, smelter {}, bauxite {}, Bayer {}, carbon anode {} |', ratio('aToday'), cost('aToday', 2), fmt(al('aToday').energyKWhPerKg, 1), item('aToday', 'energy'), item('aToday', UNIT), item('aToday', 'bauxite'), item('aToday', 'bayer-alumina'), item('aToday', 'carbon-anode')],
    ['| Today | today design | blocked | {}× | {} | {} | energy {}, smelter {}, bauxite {} |', ratio('t-today'), cost('t-today', 2), fmt(al('t-today').energyKWhPerKg, 1), item('t-today', 'energy'), item('t-today', UNIT), item('t-today', 'bauxite')],
    ['| Today | **lean** | feasible | **{}×** | {} | {} | energy {}, bauxite {}, Bayer {}, smelter {} |', ratio('t-lean'), cost('t-lean', 2), fmt(al('t-lean').energyKWhPerKg, 1), item('t-lean', 'energy'), item('t-lean', 'bauxite'), item('t-lean', 'bayer-alumina'), item('t-lean', UNIT)],
    ['| Today | lean + drained | feasible | {}× | {} | {} | energy {}, bauxite {}, Bayer {}, smelter {} |', ratio('t-drained'), cost('t-drained', 2), fmt(al('t-drained').energyKWhPerKg, 1), item('t-drained', 'energy'), item('t-drained', 'bauxite'), item('t-drained', 'bayer-alumina'), item('t-drained', UNIT)],
    ['| Today | inert + drained | feasible | {}× | {} | {} | energy {}, smelter {}, bauxite {} |', ratio('t-inert'), cost('t-inert', 2), fmt(al('t-inert').energyKWhPerKg, 1), item('t-inert', 'energy'), item('t-inert', UNIT), item('t-inert', 'bauxite')],
    ['| Frontier | recipe | abundant | {}× | {} | {} | energy {}, bauxite {}, carbon anode {}, other {}, caustic {}, smelter {} |', ratio('aFrontier'), cost('aFrontier', 3), fmt(al('aFrontier').energyKWhPerKg, 1),
      item('aFrontier', 'energy'), item('aFrontier', 'bauxite'), item('aFrontier', 'carbon-anode'), item('aFrontier', 'other'), item('aFrontier', 'caustic-makeup'), item('aFrontier', UNIT)],
    ['| Frontier | today design | abundant | {}× | {} | {} | energy {}, smelter {} |', ratio('f-today'), cost('f-today', 3), fmt(al('f-today').energyKWhPerKg, 1), item('f-today', 'energy'), item('f-today', UNIT)],
    ['| Frontier | lean | abundant | {}× | {} | {} | energy {}, bauxite {}, carbon anode {}, other {} |', ratio('f-lean'), cost('f-lean', 3), fmt(al('f-lean').energyKWhPerKg, 1), item('f-lean', 'energy'), item('f-lean', 'bauxite'), item('f-lean', 'carbon-anode'), item('f-lean', 'other')],
    ['| Frontier | lean + drained | abundant | {}× | {} | {} | bauxite {}, energy {}, carbon anode {} |', ratio('f-drained'), cost('f-drained', 3), fmt(al('f-drained').energyKWhPerKg, 1), item('f-drained', 'bauxite'), item('f-drained', 'energy'), item('f-drained', 'carbon-anode')],
    ['| Frontier | **inert + drained** | abundant | **{}×** | {} | {} | energy {}, bauxite {}, smelter {}, other {} |', ratio('f-inert'), cost('f-inert', 3), fmt(al('f-inert').energyKWhPerKg, 1), item('f-inert', 'energy'), item('f-inert', 'bauxite'), item('f-inert', UNIT), item('f-inert', 'other')],
    ['With recipes only the frontier row is the same as "Frontier, recipe" (abundant {}×)', ratio('aFrontierRecipesOnly')],
    ['feasible share of world tonnage ({}% today, {}% at the frontier)', fmt.pct(board('today').totals.feasibleShare, 1), fmt.pct(board('frontier').totals.feasibleShare, 1)],
    ['The lean smelter removes the unit as a cost item (${} → ${}/kg) and cuts batteries from {} to {} GWh per plant, and widens its margin (**{}×**), though {} kWh/kg at an effective ${}/kWh is still ${}/kg on its own.',
      item('aToday', UNIT), item('t-lean', UNIT), gwh('aToday', 'batteryKWh'), gwh('t-lean', 'batteryKWh'), ratio('t-lean'), fmt(al('t-lean').energyKWhPerKg, 1), fmt(al('t-lean').effectiveEnergyUsdPerKWh, 3), item('t-lean', 'energy')],
    ['Aluminium is already abundant on the recipe ({}×), and the lean carbon-anode smelter is slightly *dearer* ({}×)', ratio('aFrontier'), ratio('f-lean')],
    ['({} × 1.5 = {} of recipe), while recipe units are squeezed to the generic process-class floor ({} × 1.5 = {})',
      fmt(L.vsRecipe.materialsFactor, 3), fmt(L.vsRecipe.materialsFactor * 1.5, 3), fmt(processFloor, 3), fmt(processFloor * 1.5, 3)],
    ['(aluminium busbars, graphite cathodes: ${} per kg/day, {}% of the recipe), so the generic floor understates it ~{}×', fmt(L.materialsUsdPerKgDay, 0), fmt.pct(L.vsRecipe.materialsFactor, 0), fmt(L.vsRecipe.materialsFactor / processFloor, 0)],
    ['Bayer is {} of the {} kWh/kg (steam, firmed with the rest). The smelter rejects ~{} kWh/kg of heat', fmt(bayerKWh('t-lean'), 1), fmt(al('t-lean').energyKWhPerKg, 1), fmt(heatPerKg(L), 1)],
    ['After energy come bauxite (${}/kg), the purchased carbon anode (${}/kg)', item('t-lean', 'bauxite'), item('t-lean', 'carbon-anode')],
    // Architecture
    ['{} pots × {} kA nominal ({} kA rated peak) in one ~{} V series line', L.nPots, fmt(L.params.amperageKA, 0), fmt(L.params.amperageKA * env(L).xPeak, 0), fmt(L.lineVoltage, 0)],
    ['{} × {} m shells: {} mm plate on cradles, a {} × {} m cavity, {} m² of anode in two rows.', fmt(L.pot.shellL, 1), fmt(L.pot.shellW, 1), fmt(L.params.shellPlateMm, 0), fmt(L.pot.cavityL, 1), fmt(L.pot.cavityW, 1), fmt(L.pot.anodeM2, 0)],
    ['Fans: ~{} MW for the line, ≈ {} kW per pot.', fmt(fanKW / 1000, 1), fmt(fanKW / L.nPots, 0)],
    ['~{} m per pot including MHD compensation; bus drop {} V at nominal.', fmt(L.pot.busL, 0), fmt(env(L).nominal.vBus, 2)],
    ['bag filters at {} Nm³/s', part(L, 'Fume treatment').note.replace(/ Nm³\/s$/, '')],
    ['anode change by {} pot-tending machines (≈ {} pots each)', fmt(Math.ceil(L.nPots / L.params.potsPerPTM), 0), fmt(L.nPots / Math.ceil(L.nPots / L.params.potsPerPTM), 0)],
    // BOM
    ...[
      ['Installation (× 1.35) | — | — | — | —', 'Installation'],
      ['Engineering, permits, owner | — | — | — | —', 'Engineering'],
      ['Pot-tending machines (6) | — | — | — | —', 'Pot-tending machines'],
      ['Offices, laboratory, mobile fleet | — | — | — | —', 'Offices'],
      ['Casting machines | — | — | — | —', 'Casting machines'],
      ['Pot controllers + potline DCS | — | — | — | —', 'Pot controllers'],
      ['Rodding shop equipment | — | — | — | —', 'Rodding shop equipment'],
      ['Shell heat-balance controls | — | — | — | —', 'Shell heat-balance controls'],
    ].map(([label, prefix]) => [`| ${label} | {} |`, fmt(part(L, prefix).usd, 1)]),
    ['| Power conversion (DC/DC, {} MW) | — | — | — | — | {} |', fmt(L.peakMW, 0), fmt(part(L, 'Power conversion').usd, 1)],
    ...[
      ['Cathode blocks + ramming paste | graphite', 'Cathode blocks'],
      ['Busbars | aluminium', 'Busbars'],
      ['Pot shells and cradles | steel', 'Pot shells'],
      ['Bottom lining (refractory + insulation) | refractory', 'Bottom lining'],
      ['Superstructure, anode beam, feeders, hoods | steel', 'Superstructure'],
      ['Anode rods (incl. rodding-cycle spares) | aluminium', 'Anode rods'],
      ['Fume treatment | steel', 'Fume treatment'],
      ['SiC side-wall blocks | refractory (× SiC factor)', 'SiC side-wall'],
      ['Potroom concrete | concrete', 'Potroom concrete'],
      ['Collector bars | steel', 'Collector bars'],
      ['Auxiliaries (water, air, workshops) | steel', 'Auxiliaries'],
      ['Anode yokes and stubs | steel', 'Anode yokes'],
    ].map(([label, prefix]) => {
      const p = part(L, prefix);
      return [`| ${label} | {} | {} | ${p.manufacturing} | {} |`, fmt(p.kg, 2), fmt(p.usdMaterials, 2), fmt(p.usd, 1)];
    }),
    ...[
      ['Casthouse structure; potroom steel | steel', ['Casthouse structure', 'Potroom steel'], '2–3', ''],
      ['Rodding shop steel; holding-furnace refractory; alumina silos and handling | steel, refractory', ['Rodding shop and bath', 'Holding furnace', 'Alumina silos', 'Alumina handling'], '2–3', ''],
      ['**Shell heat-exchanger jackets, fans, motors** | steel, copper', ['Shell heat-exchanger jackets', 'Shell cooling fans', 'Shell cooling fan motors'], '2.5–5', '**'],
      ['Power conversion copper and steel | copper, steel', ['Power conversion copper', 'Power conversion steel'], '1.5', ''],
    ].map(([label, prefixes, mfg, b]) => [`| ${label} | {} | {} | ${mfg} | ${b}{}${b} |`, fmt(sum(L, prefixes, 'kg'), 2), fmt(sum(L, prefixes, 'usdMaterials'), 2), fmt(sum(L, prefixes, 'usd'), 1)]),
    ['| **Total installed** | | | **{}** | | **{}** |', fmt(L.materialsUsdPerKgDay, 1), fmt(L.installedUsdPerKgDay, 1)],
    ['The heat-balance hardware is under 1% of the plant: ${} per kg/day for jackets, fans and controls.', fmt(sum(L, ['Shell heat-exchanger jackets', 'Shell cooling fans', 'Shell cooling fan motors', 'Shell heat-balance controls'], 'usd'), 1)],
    ['**Where today\'s ${} goes instead:** installation at {}× equipment (${}), cathodes (${}), engineering (${}), pot-tending machines at {} pots each (${}), superstructure at {}× its steel (${}), rectiformers and switchyard (${}), busbars (${}), offices and fleet (${}).',
      fmt(T.installedUsdPerKgDay, 0), fmt(T.params.installFactor, 2), fmt(part(T, 'Installation').usd, 0), fmt(part(T, 'Cathode blocks').usd, 0), fmt(part(T, 'Engineering').usd, 0), fmt(T.params.potsPerPTM, 0), fmt(part(T, 'Pot-tending machines').usd, 0),
      fmt(T.params.manufacturing.mechanical, 1), fmt(part(T, 'Superstructure').usd, 0), fmt(part(T, 'Power conversion').usd, 0), fmt(part(T, 'Busbars').usd, 0), fmt(part(T, 'Offices').usd, 0)],
    ['**Boost rating** (1.3× peak per pot): about −${}.', fmt(d('boost100').installedUsdPerKgDay - L.installedUsdPerKgDay, 0)],
    ['**DC/DC instead of rectiformers:** −${} and −{} kWh/kg.', fmt(d('rect').installedUsdPerKgDay - L.installedUsdPerKgDay, 0), fmt(d('rect').kWhPerKg - L.kWhPerKg, 1)],
    ['Materials are dominated by **graphite cathodes (${}) and aluminium busbars (${})**', fmt(part(L, 'Cathode blocks').usdMaterials, 0), fmt(part(L, 'Busbars').usdMaterials, 0)],
    ['What is left above materials ({}×)', fmt(L.idiotIndex, 1)],
    // Build plan
    ['40 pots × {} kA at {} A/cm²', fmt(L.params.amperageKA, 0), fmt(L.params.anodeCurrentDensity, 2)],
    ['a first-unit premium over the ${} target)', fmt(L.installedUsdPerKgDay, 0)],
    ['{}–{}× daily band held for a year.', fmt(env(L).xNight, 2), fmt(env(L).xPeak, 2)],
    ['| 3. Full line | {} pots, one {} V line, from the same drawings | 1,000 t Al/day | 24 months | ~${}M | ≤ ${} per kg/day, ≤ {} kWh/kg, engine turndown ≤ {} demonstrated |',
      L.nPots, fmt(L.lineVoltage, 0), fmt(L.installedUsd / 1e6, 0), fmt(L.installedUsdPerKgDay, 0), fmt(L.kWhPerKg, 1), fmt(L.minTurndown, 2)],
    ['Pot-heat recovery to Bayer digestion | 1,000 t/day × n | — | — | ≤ {} kWh/kg |', fmt(DR.kWhPerKg, 1)],
    // Risks
    ['**MHD stability at {}× nominal current.**', fmt(env(L).xNight, 2)],
    ['metal-pad stability over {}–{}× must be checked', fmt(env(L).xNight, 2), fmt(env(L).xPeak, 1)],
    // Engine changes
    ['The smelter rejects ~{} kWh/kg Al, half as 150–300 °C air from the shell heat exchangers, while Bayer in the same flowsheet buys {} kWh/kg of heat.', fmt(heatPerKg(L), 0), fmt(bayerKWh('t-lean'), 1)],
    ['`bom.js`\'s `process` class ({} of recipe) understates a potline ~{}×', fmt(processFloor, 3), fmt(L.vsRecipe.materialsFactor / processFloor, 0)],
  ];
}

module.exports = { scenarios, facts };
