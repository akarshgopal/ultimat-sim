// Shared case-builder helpers. Every helper returns a fresh object so a case can mutate its
// definition without leaking into other cases.
const { SUBSTANCES, streamMassKg } = require('../engine/model');
const tea = require('../data/tea-screening.js');

// Mejillones, Antofagasta (−23.100, −70.448) — shared site for the Chilean coast cases.
const MEJILLONES_PVGIS_URL = 'https://re.jrc.ec.europa.eu/api/v5_3/PVcalc?lat=-23.100&lon=-70.448&peakpower=1&loss=14&angle=23&aspect=180&outputformat=json';
const MEJILLONES_URL = 'https://en.wikipedia.org/wiki/Mejillones';
const MILLERO_URL = 'https://doi.org/10.1016/j.dsr.2007.10.001';
const WOA_URL = 'https://doi.org/10.25923/70qt-9574';
// Ambient-air preset ratios from the flowsheet air source (N₂-dominated).
const AIR_N2 = 788163;
const AIR_O2 = 211409;
const AIR_CO2 = 428;

function projectEconomics() {
  return { periodDays: 365, projectLifeYears: 20, discountRate: 0.08 };
}

// Single-substance material stream at 25 °C / 1 bar from a mass in kg.
function material(substance, kg, phase = 'solid') {
  return {
    kind: 'material',
    mol: { [substance]: kg * 1000 / SUBSTANCES[substance].molarMassG },
    phase,
    T_C: 25,
    P_bar: 1,
  };
}

// Liquid stream from a seawater/brine assay (ions_g_per_kg + mol_per_kg) and a total mass in kg;
// water is the mass balance after dissolved salts.
function streamFromAssay(assay, massKg) {
  const gPerKg = assay.ions_g_per_kg;
  const molPerKg = assay.mol_per_kg;
  const saltMassKg = Object.values(gPerKg).reduce((sum, grams) => sum + grams, 0) / 1000 * massKg;
  const mol = {
    H2O: (massKg - saltMassKg) * 1000 / SUBSTANCES.H2O.molarMassG,
  };
  for (const [id, amount] of Object.entries(molPerKg)) mol[id] = amount * massKg;
  return { kind: 'material', phase: 'liquid', T_C: 25, P_bar: 1, mol };
}

function scaleMaterial(stream, targetKg) {
  const factor = targetKg / streamMassKg(stream);
  return { ...stream, mol: Object.fromEntries(Object.entries(stream.mol).map(([id, mol]) => [id, mol * factor])) };
}

// 1e6 mol of dry gas at co2Ppm CO₂; the balance splits O₂/N₂ by oxygenShare.
function gasFromCo2Ppm(co2Ppm, oxygenShare) {
  if (!Number.isFinite(co2Ppm) || co2Ppm < 0 || co2Ppm > 1e6) {
    throw new Error('co2Ppm must be between 0 and 1,000,000');
  }
  const co2Mol = co2Ppm;
  const balanceMol = 1e6 - co2Mol;
  return {
    kind: 'material',
    mol: { CO2: co2Mol, O2: balanceMol * oxygenShare, N2: balanceMol * (1 - oxygenShare) },
    phase: 'gas',
    T_C: 25,
    P_bar: 1,
  };
}

// Ambient air carrying nitrogenKg of N₂.
function airFromNitrogenKg(nitrogenKg) {
  const n2Mol = nitrogenKg * 1000 / SUBSTANCES.N2.molarMassG;
  return {
    kind: 'material',
    mol: {
      N2: n2Mol,
      O2: n2Mol * AIR_O2 / AIR_N2,
      CO2: n2Mol * AIR_CO2 / AIR_N2,
    },
    phase: 'gas',
    T_C: 25,
    P_bar: 1,
  };
}

// ---------------------------------------------------------------------------------------------
// Feed conditions at the battery limit. Site feeds take the site's climate (data/site-climate.js:
// ERA5 air temperature and elevation, NOAA OISST sea temperature); bought fluids arrive at standard
// delivery conditions. Applied to every material source of a case and to the site resource it draws
// on (the solver requires the two to match). Conditions change no mass, energy or cost: they are the
// starting point of the stream conditions the plant design reads.
const FeedConditions = require('../engine/feed-conditions.js');
const { DELIVERED, feedConditions } = FeedConditions;
const siteClimate = location => FeedConditions.siteClimate(location, require('../data/site-climate.js').PLACES);

// Set every material source of a case definition (and the site resource it draws on) to its feed
// conditions. location: { latitude, longitude } (default: the case's own site).
function withFeedConditions(definition, location = definition.site) {
  const climate = siteClimate(location);
  const resources = definition.site?.resources || {};
  for (const node of definition.graph?.nodes || []) {
    const stream = node.params?.stream;
    if (!/source$/.test(node.unit) || stream?.kind !== 'material') continue;
    // The plant model takes the annual mean; seasonal ranges are for the plant design layer.
    const { T_summer_C: _s, T_winter_C: _w, ...c } = feedConditions(node.siteResource || node.id, climate);
    node.params.stream = { ...stream, ...c };
    const resource = node.siteResource ? resources[node.siteResource] : null;
    if (resource?.stream?.kind === 'material') resource.stream = { ...resource.stream, ...c };
  }
  definition.feedConditions = climate.source;
  return definition;
}

function right(kind, status, note, evidence) {
  return {
    kind,
    status,
    authorize: status === 'authorized' || status === 'assumed',
    note,
    ...(evidence ? { evidence } : {}),
  };
}

function nodeFinder(definition) {
  return id => definition.graph.nodes.find(item => item.id === id);
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

// On-site solar PV electricity source, CAPEX bound to the solar-pv pack.
function solarPowerNode(power, solarKWp, region) {
  return { id: 'power', unit: 'electricity-source', params: { stream: power }, economics: tea.bindCapexPack('solar-pv', { capacity: solarKWp, region }) };
}

function powerToBusEdge() {
  return { from: { node: 'power', port: 'out' }, to: { node: 'power-bus', port: 'in' } };
}

// A one-converter recipe on its own array at Mejillones: purchased feeds → one unit → product and
// byproducts. spec = { id, name, unit, nodeId, kgPerDay, sec, productSubstance,
//   feeds: [{ id, port, substance, phase, molPerProductMol, costKey, preset, margin, about }],
//   product: { port, sinkId, saleKey }, byproducts: [{ port, sinkId, saleKey }] (no saleKey: vented),
//   notes, evidence }.
function singleUnitCase(spec) {
  const REGION = 'Atacama/Chile';
  const DAILY_PV_ED = 5.27;
  const productMol = spec.kgPerDay * 1000 / SUBSTANCES[spec.productSubstance].molarMassG;
  const feeds = spec.feeds.map(feed => ({
    ...feed,
    margin: feed.margin ?? 1.05,
    kg: productMol * feed.molPerProductMol * SUBSTANCES[feed.substance].molarMassG / 1000 * (feed.margin ?? 1.05),
  }));
  const solarKWp = spec.kgPerDay * spec.sec / DAILY_PV_ED * 1.02;
  const power = { kind: 'electricity', kWh: solarKWp * DAILY_PV_ED };
  const sinks = [spec.product, ...(spec.byproducts || [])];
  const definition = {
    economics: projectEconomics(),
    graph: {
      nodes: [
        ...feeds.map(feed => ({
          id: feed.id, unit: 'material-source', sourcePreset: feed.preset,
          params: { stream: material(feed.substance, feed.kg, feed.phase || 'solid') },
          economics: tea.bindCost(feed.costKey || feed.id),
        })),
        solarPowerNode(power, solarKWp, REGION),
        { id: 'power-bus', unit: 'electrical-bus' },
        {
          id: spec.nodeId, unit: spec.unit, capacity: spec.kgPerDay,
          params: { electricityKWhPerKg: spec.sec },
          economics: tea.bindCapexPack(spec.unit, { capacity: spec.kgPerDay, region: REGION }),
        },
        ...sinks.map(sink => ({
          id: sink.sinkId, unit: 'material-sink',
          economics: sink.saleKey ? tea.bindSale(sink.saleKey, sink === spec.product ? { region: REGION } : {}) : { disposition: 'vent' },
        })),
      ],
      edges: [
        ...feeds.map(feed => ({ from: { node: feed.id, port: 'out' }, to: { node: spec.nodeId, port: feed.port } })),
        powerToBusEdge(),
        { from: { node: 'power-bus', port: 'out' }, to: { node: spec.nodeId, port: 'electricity' } },
        ...sinks.map(sink => ({ from: { node: spec.nodeId, port: sink.port }, to: { node: sink.sinkId, port: 'in' } })),
      ],
    },
    operation: {
      setpoints: { [spec.nodeId]: spec.kgPerDay },
      priorities: { 'power-bus': [spec.nodeId] },
    },
  };
  const node = nodeFinder(definition);
  node('power').siteResource = 'electricity';
  for (const feed of feeds) node(feed.id).siteResource = feed.id;
  definition.site = {
    id: `chile-mejillones-${spec.id}`,
    name: 'Mejillones, Chile',
    latitude: -23.1,
    longitude: -70.448,
    region: REGION,
    solarKWp,
    dailyPVKWhPerKWp: DAILY_PV_ED,
    resources: {
      electricity: {
        stream: clone(node('power').params.stream),
        quality: 'literature-estimate',
        evidence: `PVGIS-ERA5 annual average 5.27 kWh/kWp·day (E_y 1923.52 from frozen data/pvgis-mejillones.json) × array sized to ${spec.kgPerDay} kg/day × ${spec.sec} kWh/kg with 2% margin. No electricity purchase. Not a SEN interconnection or port lease.`,
      },
      ...Object.fromEntries(feeds.map(feed => [feed.id, {
        stream: clone(node(feed.id).params.stream),
        quality: 'user-assumption',
        evidence: `${feed.about} Feed margin ${feed.margin} on the stoichiometric ${feed.molPerProductMol} mol per mol of product. Not a contract.`,
      }])),
    },
    meteo: {
      dailyPVKWhPerKWp: DAILY_PV_ED,
      quality: 'cited',
      source: 'PVGIS-ERA5',
      retrieved: '2026-09-14',
      cite: {
        label: 'PVGIS-ERA5, 2005–2023 monthly at Mejillones (−23.100, −70.448); frozen data/pvgis-mejillones.json E_y 1923.52, totals.fixed E_d 5.27',
        url: MEJILLONES_PVGIS_URL,
      },
      notes: 'Frozen PVGIS-ERA5 totals.fixed E_d 5.27 kWh/kWp·day and E_y 1923.52 kWh/kWp from data/pvgis-mejillones.json, retrieved 2026-09-14. Not a plant pyranometer.',
    },
    rights: {
      gridImport: right('grid', 'unverified', `Unverified grid access; zero authorized imports. Plant uses on-site PV sized to the ${spec.name} SEC.`, [
        { label: 'Wikipedia: Mejillones (context, not an interconnection)', url: MEJILLONES_URL },
      ]),
      ...Object.fromEntries(feeds.map(feed => [`${feed.id}-purchase`, right('purchase', 'assumed', `${feed.about} Not a contract.`)])),
    },
    evidence: [
      { label: 'Mejillones geography', url: MEJILLONES_URL },
      { label: 'Solar: PVGIS-ERA5, 2005–2023 monthly at Mejillones (−23.100, −70.448); annual E_y 1923.52 kWh/kWp, totals.fixed E_d 5.27', url: MEJILLONES_PVGIS_URL },
      ...(spec.evidence || []),
    ],
    notes: `${spec.notes} Cash sign whatever falls out. Not bankable. Chile CAPEX× 1.05 on the process island + solar-pv.`,
  };
  return definition;
}

module.exports = {
  singleUnitCase,
  MEJILLONES_PVGIS_URL,
  MEJILLONES_URL,
  MILLERO_URL,
  WOA_URL,
  projectEconomics,
  material,
  streamFromAssay,
  scaleMaterial,
  gasFromCo2Ppm,
  airFromNitrogenKg,
  right,
  nodeFinder,
  clone,
  solarPowerNode,
  powerToBusEdge,
  siteClimate,
  feedConditions,
  withFeedConditions,
  DELIVERED,
};
