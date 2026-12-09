#!/usr/bin/env node
// Reduce every screening case in cases/*.js to per-kg-product "pathway" recipes for the
// multi-year company build-out simulator (which must not re-solve flowsheets each year).
//
// For each case factory: build the definition, solveOperation(), evaluateEconomics(), and
// emit one row per (case, primary sale product), normalized per kg of primary product at
// the baseline solve. Writes data/pathways.js (UMD: module.exports / globalThis.FoundryPathways).
//
//   node scripts/build-pathways.mjs          # regenerate data/pathways.js
//   node scripts/build-pathways.mjs --check  # exit 1 if data/pathways.js is stale
//
// Primary product rule: every sale sink whose TEA price key engine/size.js sizeToProduct()
// accepts for that case (PRODUCT_ALIASES / RATIO_ISLANDS) and that earns >= 2% of plant
// revenue; if none, the highest-revenue sale. Cases with several primaries get one row each,
// id `<stem>-<product>`, each carrying the whole plant normalized to that product.
//
// Instrumentation: while factories run, tea.bindSale/bindCost/bindCapexPack are wrapped
// (and restored afterwards) only to tag each bound economics object with its TEA key and to
// record the region the case passes, so sale products and feed ids come from the case's own
// bindings rather than from price matching. Engine numbers are untouched.

import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_FILE = path.join(ROOT, 'data', 'pathways.js');
export const SCHEMA_VERSION = 2;

const { solveOperation } = require(path.join(ROOT, 'engine/solve.js'));
const { evaluateEconomics } = require(path.join(ROOT, 'engine/economics.js'));
const { streamMassKg, SUBSTANCES } = require(path.join(ROOT, 'engine/model.js'));
const { sizeToProduct } = require(path.join(ROOT, 'engine/size.js'));
const tea = require(path.join(ROOT, 'data/tea-screening.js'));
const { withFeedConditions } = require(path.join(ROOT, 'cases/_shared.js'));
const { OUTLET_CONDITIONS } = require(path.join(ROOT, 'engine/units.js'));
let sitesCache = null;
const sitesById = () => (sitesCache ||= new Map(require(path.join(ROOT, 'data/sites.js')).SITES.map(s => [s.id, s])));
const pvgisSites = fs.readFileSync(path.join(ROOT, 'data/pvgis-sites.js'), 'utf8');

const SKIP = {
  'dac.js': 'test fixture (DAC unit harness), not a production plant',
};

const NAMES = {
  'abundance.js': 'Dead Sea brine minerals hub (DLE Li, salt, Br2, Mg, potash, chlor-alkali, NH3)',
  'aluminium.js': 'Primary aluminium from bauxite (Bayer + Hall–Héroult)',
  'bioforge.js': 'Gluconic acid + H2O2 from purchased dextrose (Bioforge)',
  'cement.js': 'Clinker from own-quarry limestone + clay',
  'lime.js': 'Quicklime from own-quarry limestone in an electric kiln',
  'oxygen-asu.js': 'Oxygen by cryogenic air separation on solar',
  'sea-salt.js': 'Solar sea salt from evaporation ponds',
  'chlor-alkali.js': 'Caustic soda + chlorine by membrane chlor-alkali on solar',
  'co2-carbon.js': 'Solid carbon and oxygen from CO2 (molten-carbonate electrolysis)',
  'coastal.js': 'Coastal e-methane (DAC + SWRO + PEM + Sabatier), Almeria',
  'cu-ew.js': 'Copper cathode by SX-EW from purchased PLS',
  'dac-co2.js': 'CO2 from air by solid-sorbent DAC on PV, Mejillones',
  'float-glass.js': 'Float glass from purchased sand, soda ash + limestone',
  'ft-liquids.js': 'FT diesel from purchased H2 + CO2',
  'green-ammonia.js': 'Green ammonia (SWRO + PEM + ASU + Haber-Bosch)',
  'green-hydrogen.js': 'Green hydrogen (SWRO + PEM electrolysis)',
  'green-ft.js': 'Green FT diesel (SWRO + PEM H2, purchased CO2)',
  'green-h2-dri.js': 'Green H2-DRI iron (SWRO + PEM H2, purchased ore)',
  'green-mto.js': 'Green ethylene via methanol-to-olefins (SWRO + PEM, purchased CO2)',
  'green-urea.js': 'Green urea (SWRO + PEM + ASU + NH3, purchased CO2)',
  'h2-dri.js': 'H2-DRI iron from purchased H2 + iron ore',
  'maglut.js': 'Separated NdPr oxide by chromatography (purchased REO concentrate)',
  'mg-electrolysis.js': 'Magnesium metal by electrolysis of purchased magnesium chloride',
  'methanol.js': 'Coastal e-methanol (DAC + SWRO + PEM), Mejillones',
  'mto.js': 'Ethylene from purchased methanol (MTO)',
  'ree-sx.js': 'Separated NdPr oxide by solvent extraction (purchased REO concentrate)',
  'ree.js': 'Mixed REO + NdPr from ionic-clay heap leach (Minacu)',
  'sabatier.js': 'Reference e-methane (DAC + SWRO + PEM + Sabatier) on grid power',
  'polyethylene.js': 'Polyethylene from purchased ethylene (gas-phase polymerization)',
  'propylene.js': 'Propylene from purchased methanol (methanol-to-propylene)',
  'polypropylene.js': 'Polypropylene from purchased propylene',
  'pvc.js': 'PVC from purchased ethylene, chlorine + oxygen (balanced VCM)',
  'ethanol.js': 'Ethanol from purchased ethylene + water (direct hydration)',
  'meg.js': 'Ethylene glycol from purchased ethylene + oxygen (via ethylene oxide)',
  'paraxylene.js': 'Paraxylene from purchased methanol (methanol-to-aromatics)',
  'pta.js': 'Terephthalic acid from purchased paraxylene + oxygen',
  'pet.js': 'PET from purchased terephthalic acid + ethylene glycol',
  'acetic-acid.js': 'Acetic acid from purchased methanol, CO2 + hydrogen (carbonylation)',
  'vinyl-acetate.js': 'Vinyl acetate from purchased ethylene, acetic acid + oxygen',
  'eva.js': 'EVA encapsulant film from purchased ethylene + vinyl acetate',
  'soda-ash.js': 'Soda ash from purchased caustic soda + CO2',
  'silicon-metal.js': 'Silicon metal (MG-Si) from quartz in a submerged-arc furnace',
  'polysilicon.js': 'Solar-grade polysilicon from quartz (MG-Si + Siemens)',
  'silicon.js': 'PV modules from quartz + bauxite chain (MG-Si, polysilicon, Al)',
  'ti-kroll.js': 'Titanium sponge by Kroll from purchased TiCl4 + Mg',
  'ticl4.js': 'Titanium tetrachloride from rutile, chlorine + coke (carbochlorination)',
  'urea.js': 'Urea from purchased NH3 + CO2',
};

// TEA sale key -> sizeToProduct alias (engine/size.js PRODUCT_ALIASES).
const SIZE_ALIAS = {
  methane: 'methane', hydrogen: 'h2', methanol: 'methanol', ammonia: 'ammonia', lithium: 'lithium',
  salt: 'salt', 'pv-module': 'pv-module', steel: 'steel', ethylene: 'ethylene', diesel: 'diesel',
  urea: 'urea', titanium: 'titanium', 'float-glass': 'float-glass', cement: 'cement', lime: 'lime',
  'copper-cathode': 'copper-cathode', 'ndpr-oxide-separated': 'ndpr-oxide-separated', 'ndpr-oxide': 'ndpr-oxide',
  'soda-ash': 'soda-ash', carbon: 'carbon', 'magnesium-metal': 'magnesium-metal', 'titanium-tetrachloride': 'titanium-tetrachloride',
  'acetic-acid': 'acetic-acid', 'vinyl-acetate': 'vinyl-acetate', eva: 'eva',
  polyethylene: 'polyethylene', propylene: 'propylene', polypropylene: 'polypropylene', pvc: 'pvc', ethanol: 'ethanol', meg: 'meg', paraxylene: 'paraxylene', pta: 'pta', pet: 'pet',
};
const PRIMARY_MIN_REVENUE_SHARE = 0.02;

// Feed origin by TEA cost key / sourcePreset / node id (first match wins).
const ORIGIN = {
  seawater: 'ocean',
  brine: 'brine',
  air: 'air', oxygen: 'air',
  water: 'water',
  limestone: 'crust', 'kiln-clay': 'crust', 'quarried-limestone': 'crust', 'quarried-clay': 'crust', 'silica-sand': 'crust', 'iron-ore': 'crust', rutile: 'crust',
  ironore: 'crust', quartz: 'crust', bauxite: 'crust', 'ionic-clay': 'crust', salt: 'crust', 'salt-feed': 'crust',
};
const INFINITE_ORIGINS = new Set(['ocean', 'brine', 'air', 'crust', 'water']);
const ON_SITE_ORIGINS = new Set(['ocean', 'brine', 'air']);

function techClass(unit = '') {
  const u = String(unit).toLowerCase();
  if (/electroly|chlor-alkali|pem|alkaline/.test(u)) return 'electrolyzer';
  if (/^dac|gas-blower/.test(u)) return 'dac';
  if (/swro|^med|^msf|intake-pump|desal/.test(u)) return 'desal';
  if (/battery|tank|buffer|storage/.test(u)) return 'storage';
  return 'process';
}

// 7 significant figures: relative rounding error <= 5e-7, so recipe x refOutputKgPerDay
// reproduces the solved totals within 1e-6 (6 s.f. would allow up to 5e-6).
const SIG_FIGS = 7;

function roundSig(value) {
  if (value == null) return value;
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  if (Math.abs(n) < 1e-12) return 0;
  return Number(n.toPrecision(SIG_FIGS));
}

function deepRound(value) {
  if (typeof value === 'number') return roundSig(value);
  if (Array.isArray(value)) return value.map(deepRound);
  if (value && typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) out[k] = deepRound(v);
    return out;
  }
  return value;
}

function pvgisFileKeys() {
  const block = pvgisSites.match(/FILES\s*=\s*Object\.freeze\(\{([\s\S]*?)\}\)/);
  const keys = [];
  const files = {};
  if (block) {
    for (const m of block[1].matchAll(/'([^']+)'\s*:\s*'([^']+)'/g)) { keys.push(m[1]); files[m[1]] = m[2]; }
  }
  return { keys, files };
}

// Cases without a map site whose recipe is still tied to one place: abundance.js defaults to
// the Dead Sea brine assay.
const CASE_SITE_FALLBACK = Object.freeze({ 'abundance.js': 'levant-dead-sea' });

// Exact FILES key, else the longest FILES key that prefixes the case site id; aliases that
// point at the same frozen JSON resolve to the canonical (non-dated) key.
function resolveSiteId(siteId) {
  if (!siteId) return null;
  const { keys, files } = pvgisFileKeys();
  let match = keys.includes(siteId) ? siteId : null;
  if (!match) {
    const prefixes = keys.filter(k => siteId.startsWith(k + '-')).sort((a, b) => b.length - a.length);
    match = prefixes[0] || null;
  }
  if (!match) return null;
  const canonical = keys.find(k => files[k] === files[match] && !/pvgis/.test(k));
  return canonical || match;
}

function withTeaInstrumentation(run) {
  const originals = { bindSale: tea.bindSale, bindCost: tea.bindCost, bindCapexPack: tea.bindCapexPack, bindCapex: tea.bindCapex };
  const regions = [];
  const tag = (kind, fn) => function tagged(key, extra) {
    const out = fn.call(this, key, extra);
    if (extra && extra.region != null) regions.push(extra.region);
    if (out && typeof out === 'object') { out.__teaKind = kind; out.__teaKey = key; }
    return out;
  };
  tea.bindSale = tag('sale', originals.bindSale);
  tea.bindCost = tag('cost', originals.bindCost);
  tea.bindCapexPack = tag('pack', originals.bindCapexPack);
  tea.bindCapex = tag('pack', originals.bindCapex);
  try {
    return { result: run(), regions };
  } finally {
    Object.assign(tea, originals);
  }
}

function nodeEconomics(node, config) {
  return { ...(node.params?.economics || {}), ...(node.economics || {}), ...((config.nodes || {})[node.id] || {}) };
}

function streamAmount(stream) {
  if (!stream) return 0;
  if (stream.kind === 'material') return streamMassKg(stream);
  if (stream.kind === 'consumable') return Number(stream.amount) || 0;
  return Number(stream.kWh) || 0;
}

function electricityKWh(definition, solved) {
  let total = 0;
  for (const node of definition.graph.nodes) {
    if (node.unit === 'electrical-bus' || /battery/.test(node.unit)) continue;
    const consumed = solved.nodes[node.id]?.consumed?.electricity;
    if (consumed && consumed.kind === 'electricity') total += Number(consumed.kWh) || 0;
  }
  return total;
}

// ---------------------------------------------------------------------------
// Read-only flowsheet (schema v2): the solved case graph, flows per kg of primary product.
// Parallel streams between the same two nodes are merged; zero flows are dropped. Numbers
// are rounded to FLOW_SIG_FIGS (display only — the recipe fields above stay exact).

const FLOW_SIG_FIGS = 3;
const FLOW_MIN_PER_KG = 1e-6;
const ACRONYMS = new Set(['swro', 'pem', 'asu', 'dac', 'dri', 'mto', 'ft', 'sx', 'ew', 'med', 'msf', 'nh3', 'h2', 'co2', 'o2', 'n2', 'pv', 'reo', 'ndpr', 'dle', 'mg', 'si', 'pls', 'ticl4', 'ree', 'h2o2']);
const FORMULA = { nh3: 'NH₃', h2: 'H₂', co2: 'CO₂', o2: 'O₂', n2: 'N₂', ticl4: 'TiCl₄', h2o2: 'H₂O₂' };

const roundFlow = v => (Math.abs(v) < 1e-12 ? 0 : Number(Number(v).toPrecision(FLOW_SIG_FIGS)));

// Readable names for flowsheet boxes whose ids are abbreviations (the Pathways diagram shows these;
// boxes fit ~19 characters, and hovering a box shows its unit). Anything not listed is humanized.
const NODE_LABELS = {
  chrom: 'Chromatography', sx: 'Solvent extraction', ndpr: 'NdPr oxide', dytb: 'Dy/Tb oxides',
  'mg-si': 'Silicon smelting', eva: 'EVA encapsulant', kroll: 'Kroll reduction',
  'iac-leach': 'Ionic-clay leach', liquor: 'Leach liquor', module: 'PV module', 'poly-product': 'Polysilicon',
  gluconic: 'Gluconic acid', mto: 'Methanol→olefins', 'mto-water': 'MTO water',
  asu: 'Air separation', swro: 'Desalination', dac: 'Direct air capture',
  dri: 'DRI shaft furnace', 'ft-liquids': 'Fischer–Tropsch', 'copper-ew': 'Electrowinning',
  'carbon-synthesis': 'CO₂ electrolysis cells', carbonation: 'Caustic carbonation', chlorinator: 'Rutile chlorinator',
  'magnesium-cells': 'Magnesium cells',
  carbonylation: 'Carbonylation', 'vam-reactor': 'VAM reactor', 'eva-line': 'EVA + film line',
  'pe-reactor': 'PE reactor', mtp: 'Methanol→propylene', 'pp-reactor': 'PP reactor', 'vcm-pvc': 'VCM + PVC', hydration: 'Ethylene hydration', 'eo-meg': 'EO + glycol', mta: 'Methanol→aromatics', 'px-oxidation': 'PX oxidation', polycondensation: 'PET polycondensation',
  'pls-feed': 'Copper leach (PLS)', minerals: 'Brine minerals', 'chlor-alkali': 'Chlor-alkali',
};

function humanize(id) {
  if (NODE_LABELS[id]) return NODE_LABELS[id];
  const words = String(id).replace(/([a-z])([A-Z])/g, '$1-$2').split(/[-_\s]+/).filter(Boolean);
  return words.map((w, i) => {
    const lw = w.toLowerCase();
    if (FORMULA[lw]) return FORMULA[lw];
    if (ACRONYMS.has(lw)) return lw.toUpperCase();
    return i === 0 ? lw[0].toUpperCase() + lw.slice(1) : lw;
  }).join(' ');
}

function nodeKind(unit) {
  if (unit === 'material-source' || unit === 'consumable-source') return 'source';
  if (unit === 'material-sink' || unit === 'consumable-sink') return 'sink';
  if (unit === 'electricity-source') return 'electricity';
  if (unit === 'electrical-bus') return 'bus';
  if (unit === 'heat-source') return 'heat';
  if (/sink$/.test(unit)) return 'sink';
  return 'converter';
}

function topSubstances(stream) {
  if (stream.kind !== 'material' || !stream.mol) return null;
  return Object.entries(stream.mol)
    .map(([sub, mol]) => [sub, mol * (SUBSTANCES[sub]?.molarMassG || 0) / 1000])
    .filter(([, kg]) => kg > 0)
    .sort((a, b) => b[1] - a[1]);
}

function flowsheetFor(definition, solved, nodeCapex, primarySinks, saleSinks, kg, nodeVarOm = new Map(), nodeSource = new Map()) {
  const nodes = definition.graph.nodes;
  const edgesByKey = new Map();
  for (const item of solved.streams || []) {
    const stream = item?.stream;
    if (!stream) continue;
    const from = item.from.node;
    const to = item.to.node;
    const kind = stream.kind === 'electricity' ? 'electricity' : stream.kind === 'heat' ? 'heat' : 'material';
    const amount = streamAmount(stream) / kg;
    if (!(amount > FLOW_MIN_PER_KG)) continue;
    const key = `${from}>${to}>${kind}`;
    // An outlet whose temperature is its feed's (pumps, blowers, RO): the plant design re-derives it
    // when the recipe is redesigned at another site.
    const fromUnit = nodes.find(n => n.id === from)?.unit;
    const followsFeed = OUTLET_CONDITIONS[fromUnit]?.[item.from.port]?.T_C === 'feed';
    const edge = edgesByKey.get(key) || { from, to, kind, amount: 0, subs: new Map(), phases: new Map(), tw: 0, pMax: null, followsFeed };
    edge.amount += amount;
    // Stream conditions for the plant design: dominant phase, mass-weighted temperature, highest
    // pressure (units set their outlet conditions; see OUTLET_CONDITIONS in engine/units.js).
    if (kind === 'material') {
      if (stream.phase) edge.phases.set(stream.phase, (edge.phases.get(stream.phase) || 0) + amount);
      edge.tw = Number.isFinite(stream.T_C) ? edge.tw + stream.T_C * amount : NaN;
      if (Number.isFinite(stream.P_bar)) edge.pMax = Math.max(edge.pMax ?? -Infinity, stream.P_bar);
    }
    for (const [sub, m] of topSubstances(stream) || []) edge.subs.set(sub, (edge.subs.get(sub) || 0) + m / kg);
    edgesByKey.set(key, edge);
  }
  const edges = [...edgesByKey.values()].map(e => {
    const out = { from: e.from, to: e.to, kind: e.kind };
    if (e.followsFeed && e.kind === 'material') out.followsFeed = true;
    if (e.kind === 'material') {
      out.kgPerKg = roundFlow(e.amount);
      const subs = [...e.subs.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3)
        .filter(([, m]) => m / e.amount >= 0.001);
      if (subs.length) out.substances = subs.map(([sub, m]) => [sub, roundFlow(m)]);
      if (e.phases.size) out.phase = [...e.phases.entries()].sort((a, b) => b[1] - a[1])[0][0];
      if (Number.isFinite(e.tw) && e.amount > 0) out.T_C = roundFlow(e.tw / e.amount);
      if (Number.isFinite(e.pMax)) out.P_bar = roundFlow(e.pMax);
    } else {
      out.kWhPerKg = roundFlow(e.amount);
    }
    return out;
  });
  const linked = new Set(edges.flatMap(e => [e.from, e.to]));
  const outNodes = [];
  for (const node of nodes) {
    const kind = nodeKind(node.unit);
    if (!linked.has(node.id) && kind !== 'converter') continue;
    const out = { id: node.id, unit: node.unit, kind, label: humanize(node.id) };
    if (kind === 'source' && node.siteResource) out.resource = node.siteResource; // its feed conditions' key
    if (kind === 'sink') out.disposition = primarySinks.has(node.id) ? 'product' : saleSinks.has(node.id) ? 'coproduct' : 'waste';
    if (kind === 'converter') {
      const kWh = Number(solved.nodes[node.id]?.consumed?.electricity?.kWh) || 0;
      if (kWh / kg > FLOW_MIN_PER_KG) out.kWhPerKg = roundFlow(kWh / kg);
      const capex = nodeCapex.get(node.id) || 0;
      if (capex > 0) out.capexUsdPerKgDay = roundFlow(capex / kg);
      // The plant size its cost was quoted for, in kg/day of this product (the pack's sourcePlantKgPerDay
      // over the unit's own capacity basis at this case's size).
      const src = nodeSource.get(node.id);
      if (capex > 0 && src) out.capexRefKgPerDay = roundFlow(src.sourcePlant * kg / src.basis);
      const varOm = nodeVarOm.get(node.id) || 0;
      if (varOm / kg > FLOW_MIN_PER_KG) out.variableOmUsdPerKg = roundFlow(varOm / kg);
    }
    outNodes.push(out);
  }
  return { nodes: outNodes, edges };
}

// Demo cases whose units are fixed at bench capacities (100 kg/day packs around a ~5 kg/day plant,
// i.e. oversized 7–100×): size them to a real output with engine/size.js before reducing to a recipe.
const SIZE_TO = {
  'methanol.js': { product: 'methanol', rate: 1000 },
  'sabatier.js': { product: 'CH4', rate: 1000 },
  'coastal.js': { product: 'CH4', rate: 1000 },
};

function analyseCase(file, factoryName, factory) {
  const sizing = SIZE_TO[file];
  const { result: definition, regions } = withTeaInstrumentation(() => (sizing
    ? sizeToProduct({ ...sizing, definition: factory() }).definition
    : factory()));
  // Feeds at their battery-limit conditions: the case's site climate, or its reference site's.
  const fallback = CASE_SITE_FALLBACK[file] ? sitesById().get(CASE_SITE_FALLBACK[file]) : null;
  withFeedConditions(definition, Number.isFinite(definition.site?.latitude) ? definition.site : fallback);
  const solved = solveOperation(definition);
  if (!solved?.convergence?.converged) throw new Error('baseline solve did not converge');
  const econ = evaluateEconomics(definition, solved);
  const config = definition.economics || {};
  const nodes = definition.graph.nodes;
  const byId = Object.fromEntries(nodes.map(n => [n.id, n]));
  const periodDays = econ.periodDays;

  // Sales grouped by TEA product key.
  const sales = new Map();
  for (const sink of econ.sinks.filter(s => s.disposition === 'sale')) {
    const key = byId[sink.id]?.economics?.__teaKey ?? null;
    const product = key && tea.prices[key] ? key : null;
    const groupKey = product || sink.id;
    const prev = sales.get(groupKey) || { product, sinkIds: [], kgPerDay: 0, revenuePerDay: 0 };
    prev.sinkIds.push(sink.id);
    prev.kgPerDay += sink.amountPerDay;
    prev.revenuePerDay += sink.annualRevenue / periodDays;
    sales.set(groupKey, prev);
  }
  const saleSinks = new Set(econ.sinks.filter(s => s.disposition === 'sale').map(s => s.id));
  const totalRevenue = [...sales.values()].reduce((s, x) => s + x.revenuePerDay, 0);
  const sizable = [...sales.entries()].filter(([, s]) => {
    if (!s.product || !SIZE_ALIAS[s.product] || !(s.kgPerDay > 0)) return false;
    try { sizeToProduct({ product: SIZE_ALIAS[s.product], rate: s.kgPerDay, definition: factory() }); return true; } catch { return false; }
  });
  let primaries = sizable.filter(([, s]) => totalRevenue <= 0 || s.revenuePerDay / totalRevenue >= PRIMARY_MIN_REVENUE_SHARE);
  if (!primaries.length) {
    const best = [...sales.entries()].filter(([, s]) => s.kgPerDay > 0).sort((a, b) => b[1].revenuePerDay - a[1].revenuePerDay)[0];
    if (!best) throw new Error('no sale product with positive flow');
    primaries = [best];
  }

  // Non-PV converters (per-node fold through evaluateEconomics so capex/O&M are the engine's).
  const converters = [];
  const nodeCapex = new Map();
  const nodeVarOm = new Map(); // $/day of variable O&M per converter
  const nodeSource = new Map(); // converter → { sourcePlant, basis }: the quoted plant size and this case's capacity, in the pack's unit
  let pvCapex = 0;
  for (const node of nodes) {
    const one = evaluateEconomics({ ...definition, graph: { nodes: [node], edges: [] } }, solved);
    const fixedOM = one.breakdown.fixedOM;
    const variableOM = one.breakdown.variableOM;
    if (!(one.installedCapex > 0 || fixedOM > 0 || variableOM > 0)) continue;
    if (node.unit === 'electricity-source') { pvCapex += one.installedCapex; continue; }
    nodeCapex.set(node.id, one.installedCapex);
    if (variableOM > 0) nodeVarOm.set(node.id, variableOM / econ.periodDays);
    const ec = nodeEconomics(node, config);
    if (Number(ec.sourcePlantKgPerDay) > 0 && Number(ec.capexRate) > 0 && one.installedCapex > 0) {
      nodeSource.set(node.id, { sourcePlant: Number(ec.sourcePlantKgPerDay), basis: one.installedCapex / Number(ec.capexRate) });
    }
    const life = Number(ec.assetLifeYears) > 0 ? Number(ec.assetLifeYears) : econ.projectLifeYears;
    converters.push({ id: node.id, cls: techClass(node.unit), capex: one.installedCapex, fixedOM, variableOM, life });
  }
  const nonPvCapex = converters.reduce((s, c) => s + c.capex, 0);
  if (Math.abs(nonPvCapex + pvCapex - econ.installedCapex) > 1e-6 * Math.max(1, econ.installedCapex)) {
    throw new Error(`per-node capex ${nonPvCapex + pvCapex} != engine installedCapex ${econ.installedCapex}`);
  }
  const fixedOM = converters.reduce((s, c) => s + c.fixedOM, 0);
  const variableOMAnnual = converters.reduce((s, c) => s + c.variableOM, 0) + econ.breakdown.disposalCost;
  const capexByTech = { process: 0, electrolyzer: 0, dac: 0, desal: 0, storage: 0 };
  for (const c of converters) capexByTech[c.cls] += c.capex;
  const lifeWeighted = nonPvCapex > 0 ? converters.reduce((s, c) => s + c.capex * c.life, 0) / nonPvCapex : econ.projectLifeYears;

  // Feeds (material + consumable sources) and energy.
  const feeds = [];
  let heatKWh = 0;
  let gridPower = false;
  for (const node of nodes) {
    const r = solved.nodes[node.id] || {};
    const ec = nodeEconomics(node, config);
    if (node.unit === 'heat-source') { heatKWh += streamAmount(r.supplied); continue; }
    if (node.unit === 'electricity-source') { if (ec.unitCost != null && Number(ec.unitCost) > 0) gridPower = true; continue; }
    if (node.unit !== 'material-source' && node.unit !== 'consumable-source') continue;
    const amount = streamAmount(r.supplied);
    const id = node.economics?.__teaKind === 'cost' ? node.economics.__teaKey : (node.sourcePreset || node.id);
    // Sorbent / catalyst makeup is a consumable (costed, but not a bought chemical intermediate).
    const origin = node.unit === 'consumable-source' ? 'consumable' : ORIGIN[id] || ORIGIN[node.sourcePreset] || ORIGIN[node.id] || 'intermediate';
    const purchased = !ON_SITE_ORIGINS.has(origin) && ec.unitCost != null;
    feeds.push({
      id,
      amount,
      usdPerKg: Number(ec.unitCost) || 0,
      freightUsdPerKg: Number(ec.freightUsdPerKg) || 0,
      origin,
      purchased,
      consumable: node.unit === 'consumable-source',
    });
  }
  const elecKWh = electricityKWh(definition, solved);
  const feedMass = feeds.reduce((s, f) => s + f.amount, 0);
  const infiniteMass = feeds.filter(f => INFINITE_ORIGINS.has(f.origin)).reduce((s, f) => s + f.amount, 0);
  const caseNotes = `${definition.site?.notes || ''} ${definition.notes || ''}`;

  const stem = file.replace(/\.js$/, '');
  const siteId = definition.site?.id || null;
  const uniqueRegions = [...new Set(regions)];
  const refRegion = definition.site?.region || definition.region || (uniqueRegions.length === 1 ? uniqueRegions[0] : null);

  return primaries.map(([groupKey, primary]) => {
    const kg = primary.kgPerDay;
    // Plain-language caveats shown with the recipe in the app.
    const caveats = [];
    if (primaries.length > 1) caveats.push(`One of ${primaries.length} main products: the whole plant is counted per kg of ${primary.product}`);
    if (/total-energy/.test(caseNotes)) caveats.push('Process heat is counted as electricity');
    const purchasedIntermediates = feeds.filter(f => f.origin === 'intermediate' && f.purchased).map(f => f.id);
    if (purchasedIntermediates.length) caveats.push(`Buys ${purchasedIntermediates.join(', ')}`);
    if (gridPower) caveats.push('The plant model runs on grid power; the simulator powers it with on-site PV');
    if (heatKWh > 0) caveats.push('Sorbent regeneration heat counted at a screening $/kWh');
    if (kg < 50) caveats.push(`Modelled at demo scale (${Number(kg.toPrecision(2))} kg/day)`);
    const coproducts = [...sales.entries()]
      .filter(([k]) => k !== groupKey)
      .map(([k, s]) => ({
        id: s.product || k,
        product: s.product,
        kgPerKg: s.kgPerDay / kg,
        usdPerKg: s.kgPerDay > 0 ? s.revenuePerDay / s.kgPerDay : 0,
      }))
      .sort((a, b) => a.id.localeCompare(b.id));
    return {
      id: primaries.length > 1 ? `${stem}-${primary.product}` : stem,
      name: NAMES[file] || stem,
      product: primary.product,
      case: { file: `cases/${file}`, factory: factoryName },
      refSiteId: resolveSiteId(siteId) ?? CASE_SITE_FALLBACK[file] ?? null,
      refRegion,
      refOutputKgPerDay: kg,
      electricityKWhPerKg: elecKWh / kg,
      heatKWhPerKg: heatKWh / kg,
      feeds: feeds.filter(f => f.amount > 0).map(f => ({
        id: f.id, kgPerKg: f.amount / kg, usdPerKg: f.usdPerKg, freightUsdPerKg: f.freightUsdPerKg,
        origin: f.origin, purchased: f.purchased,
      })),
      coproducts,
      capexByTechUsdPerKgDay: Object.fromEntries(Object.entries(capexByTech).map(([k, v]) => [k, v / kg])),
      fixedOmFracPerYear: nonPvCapex > 0 ? fixedOM / nonPvCapex : 0,
      variableOmUsdPerKg: variableOMAnnual / periodDays / kg,
      assetLifeYears: lifeWeighted,
      infiniteSourceShare: feedMass > 0 ? infiniteMass / feedMass : 1,
      ...(definition.landHaPerKgDay > 0 ? { landHaPerKgDay: definition.landHaPerKgDay } : {}),
      ...(definition.landInPlantCost ? { landInPlantCost: true } : {}),
      quality: 'screening',
      notes: caveats.length ? `${caveats.join('. ')}.` : 'Screening plant model.',
      flowsheet: flowsheetFor(definition, solved, nodeCapex, new Set(primary.sinkIds), saleSinks, kg, nodeVarOm, nodeSource),
    };
  });
}

export function buildPathways() {
  const files = fs.readdirSync(path.join(ROOT, 'cases')).filter(f => f.endsWith('.js') && !f.startsWith('_')).sort();
  const pathways = [];
  const skipped = [];
  let caseCount = 0;
  for (const file of files) {
    if (SKIP[file]) { skipped.push({ file: `cases/${file}`, reason: SKIP[file] }); continue; }
    try {
      const mod = require(path.join(ROOT, 'cases', file));
      const factoryName = Object.keys(mod).find(k => /^create\w*Case$/.test(k));
      if (!factoryName) { skipped.push({ file: `cases/${file}`, reason: 'no create…Case factory export' }); continue; }
      pathways.push(...analyseCase(file, factoryName, mod[factoryName]));
      caseCount += 1;
    } catch (error) {
      skipped.push({ file: `cases/${file}`, reason: `threw: ${error.message}` });
    }
  }
  pathways.sort((a, b) => a.id.localeCompare(b.id));
  return { pathways: deepRound(pathways), caseCount, skipped };
}

export function currentGitSha() {
  try { return execSync('git rev-parse --short HEAD', { cwd: ROOT, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { return null; }
}

// JSON.stringify(value, null, 2), except that each flowsheet node / edge sits on one line
// (keeps data/pathways.js readable and its size down).
function stringifyData(value, indent = '', key = null, parentKey = null) {
  const inline = parentKey === 'flowsheet' && (key === 'nodes' || key === 'edges');
  if (Array.isArray(value)) {
    if (!value.length) return '[]';
    const next = indent + '  ';
    const items = value.map(v => (inline ? JSON.stringify(v) : stringifyData(v, next, null, key)));
    return `[\n${items.map(i => next + i).join(',\n')}\n${indent}]`;
  }
  if (value && typeof value === 'object') {
    const entries = Object.entries(value);
    if (!entries.length) return '{}';
    const next = indent + '  ';
    return `{\n${entries.map(([k, v]) => `${next}${JSON.stringify(k)}: ${stringifyData(v, next, k, key)}`).join(',\n')}\n${indent}}`;
  }
  return JSON.stringify(value);
}

export function renderModule({ pathways, caseCount, skipped }, gitSha = null) {
  const data = { PATHWAYS: pathways, GENERATED_FROM: { gitSha, caseCount, skipped }, SCHEMA_VERSION };
  const skipLines = skipped.map(s => `//   ${s.file}: ${s.reason}`).join('\n') || '//   (none)';
  return `// Generated by scripts/build-pathways.mjs — do not edit by hand.
// Per-kg-product recipes reduced from each cases/*.js baseline solve + evaluateEconomics
// (PV CAPEX excluded; non-PV CAPEX per kg/day of primary product, split by technology class).
// Cases: ${caseCount}; pathways: ${pathways.length}. Skipped:
${skipLines}
(function exposePathways(root, data) {
  const freeze = value => {
    if (value && typeof value === 'object') { Object.values(value).forEach(freeze); Object.freeze(value); }
    return value;
  };
  freeze(data);
  if (typeof module === 'object' && module.exports) module.exports = data;
  else root.FoundryPathways = data;
})(globalThis, ${stringifyData(data)});
`;
}

export function normalizeForCompare(source) {
  return source.replace(/"gitSha": (null|"[^"]*")/, '"gitSha": null');
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const built = buildPathways();
  if (process.argv.includes('--check')) {
    const fresh = normalizeForCompare(renderModule(built));
    const current = fs.existsSync(OUT_FILE) ? normalizeForCompare(fs.readFileSync(OUT_FILE, 'utf8')) : '';
    if (fresh !== current) { console.error('data/pathways.js is stale; run node scripts/build-pathways.mjs'); process.exit(1); }
    console.log('data/pathways.js is up to date');
  } else {
    fs.writeFileSync(OUT_FILE, renderModule(built, currentGitSha()));
    console.log(`wrote ${path.relative(ROOT, OUT_FILE)}: ${built.pathways.length} pathways from ${built.caseCount} cases; skipped ${built.skipped.length}`);
  }
}
