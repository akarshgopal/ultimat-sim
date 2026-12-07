const { SUBSTANCES } = require('../engine/model');
const tea = require('../data/tea-screening.js');
const { MEJILLONES_PVGIS_URL: PVGIS_URL, MEJILLONES_URL, projectEconomics, material, right, nodeFinder, clone, solarPowerNode, powerToBusEdge } = require('./_shared.js');
const DAILY_PV_ED = 5.27;
const TICL4_KG_PER_DAY = 1000;
// Gas handling, condensation and distillation (screening; the chlorination is exothermic).
const SEC_TICL4 = 0.5;
const FEED_MARGIN = 1.05;
const REGION = 'Atacama/Chile';
const USGS_TI_MINERALS_2026 = 'https://pubs.usgs.gov/periodicals/mcs2026/mcs2026-titanium-minerals.pdf';
const USGS_TI_2026 = 'https://pubs.usgs.gov/periodicals/mcs2026/mcs2026-titanium.pdf';
const PRM_CALCINED_COKE = 'https://prmelements.io/calcined-petcoke-cpc-market-overview-2021-2025/';

// TiO₂ + 2 Cl₂ + C → TiCl₄ + CO₂. Carbochlorination of rutile: the titanium tetrachloride the
// Kroll case buys, from rutile, chlorine and coke.
function createTicl4Case() {
  const ticl4Mol = TICL4_KG_PER_DAY * 1000 / SUBSTANCES.TiCl4.molarMassG;
  const rutileKg = ticl4Mol * SUBSTANCES.TiO2.molarMassG / 1000 * FEED_MARGIN;
  const chlorineKg = ticl4Mol * 2 * SUBSTANCES.Cl2.molarMassG / 1000 * FEED_MARGIN;
  const carbonKg = ticl4Mol * SUBSTANCES.C.molarMassG / 1000 * FEED_MARGIN;
  const kWhPerDay = TICL4_KG_PER_DAY * SEC_TICL4;
  const solarKWp = kWhPerDay / DAILY_PV_ED * 1.02;
  const power = { kind: 'electricity', kWh: solarKWp * DAILY_PV_ED };
  const definition = {
    economics: projectEconomics(),
    graph: {
      nodes: [
        { id: 'rutile-feed', unit: 'material-source', sourcePreset: 'rutile', params: { stream: material('TiO2', rutileKg) }, economics: tea.bindCost('rutile', { freight: 'bulk-dry-shortsea' }) },
        { id: 'chlorine-feed', unit: 'material-source', sourcePreset: 'chlorine', params: { stream: material('Cl2', chlorineKg, 'gas') }, economics: tea.bindCost('chlorine-feed') },
        { id: 'carbon-feed', unit: 'material-source', sourcePreset: 'carbon', params: { stream: material('C', carbonKg) }, economics: tea.bindCost('carbon-feed') },
        solarPowerNode(power, solarKWp, REGION),
        { id: 'power-bus', unit: 'electrical-bus' },
        {
          id: 'chlorinator',
          unit: 'ticl4-chlorination',
          capacity: TICL4_KG_PER_DAY,
          params: { electricityKWhPerKg: SEC_TICL4 },
          economics: tea.bindCapexPack('ticl4-chlorination', { capacity: TICL4_KG_PER_DAY, region: REGION }),
        },
        { id: 'ticl4-product', unit: 'material-sink', economics: tea.bindSale('titanium-tetrachloride', { region: REGION }) },
        // The chlorinator's CO₂ is sold (or, beside a carbon cell, goes back to it: the carbon circulates).
        { id: 'process-co2', unit: 'material-sink', economics: tea.bindSale('co2') },
      ],
      edges: [
        { from: { node: 'rutile-feed', port: 'out' }, to: { node: 'chlorinator', port: 'rutile' } },
        { from: { node: 'chlorine-feed', port: 'out' }, to: { node: 'chlorinator', port: 'chlorine' } },
        { from: { node: 'carbon-feed', port: 'out' }, to: { node: 'chlorinator', port: 'carbon' } },
        powerToBusEdge(),
        { from: { node: 'power-bus', port: 'out' }, to: { node: 'chlorinator', port: 'electricity' } },
        { from: { node: 'chlorinator', port: 'titaniumTetrachloride' }, to: { node: 'ticl4-product', port: 'in' } },
        { from: { node: 'chlorinator', port: 'carbonDioxide' }, to: { node: 'process-co2', port: 'in' } },
      ],
    },
    operation: {
      setpoints: { chlorinator: TICL4_KG_PER_DAY },
      priorities: { 'power-bus': ['chlorinator'] },
    },
  };
  const node = nodeFinder(definition);
  node('power').siteResource = 'electricity';
  node('rutile-feed').siteResource = 'rutile';
  node('chlorine-feed').siteResource = 'chlorine';
  node('carbon-feed').siteResource = 'carbon';
  definition.site = {
    id: 'chile-mejillones-ticl4',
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
        evidence: 'PVGIS-ERA5 annual average 5.27 kWh/kWp·day (E_y 1923.52 from frozen data/pvgis-mejillones.json) × array sized to 1000 kg TiCl₄/day × 0.5 kWh/kg with 2% margin. No electricity purchase. Not a SEN interconnection or port lease.',
      },
      rutile: {
        stream: clone(node('rutile-feed').params.stream),
        quality: 'user-assumption',
        evidence: 'Purchased rutile concentrate (≥ 95% TiO₂, counted as TiO₂) assumed available at $1.14/kg f.o.b. (USGS MCS 2026, 2025e $1,140/t) plus screening bulk-dry-shortsea freight $0.03/kg (not a voyage quote). FEED_MARGIN 1.05 on the stoich 1 mol TiO₂ / mol TiCl₄. Not a mine contract.',
      },
      chlorine: {
        stream: clone(node('chlorine-feed').params.stream),
        quality: 'user-assumption',
        evidence: 'Purchased chlorine assumed available at screening $0.30/kg plant-gate, the chlorine sale price; assumes a chlor-alkali or magnesium cell nearby because chlorine ships poorly. FEED_MARGIN 1.05 on the stoich 2 mol Cl₂ / mol TiCl₄. Not a contract.',
      },
      carbon: {
        stream: clone(node('carbon-feed').params.stream),
        quality: 'user-assumption',
        evidence: 'Purchased calcined petroleum coke at $0.47/kg plant-gate, the carbon sale price: the 2025 trade-weighted FOB price (~$470/t, PRM Elements). FEED_MARGIN 1.05 on the stoich 1 mol C / mol TiCl₄. Not a coke contract.',
      },
    },
    meteo: {
      dailyPVKWhPerKWp: DAILY_PV_ED,
      quality: 'cited',
      source: 'PVGIS-ERA5',
      retrieved: '2026-09-14',
      cite: {
        label: 'PVGIS-ERA5, 2005–2023 monthly at Mejillones (−23.100, −70.448); frozen data/pvgis-mejillones.json E_y 1923.52, totals.fixed E_d 5.27',
        url: PVGIS_URL,
      },
      notes: 'Frozen PVGIS-ERA5 totals.fixed E_d 5.27 kWh/kWp·day and E_y 1923.52 kWh/kWp from data/pvgis-mejillones.json, retrieved 2026-09-14. Not a plant pyranometer.',
    },
    rights: {
      gridImport: right('grid', 'unverified', 'Unverified grid access; zero authorized imports. Plant uses on-site PV sized to the chlorination ancillaries.', [
        { label: 'Wikipedia: Mejillones (context, not an interconnection)', url: MEJILLONES_URL },
      ]),
      rutilePurchase: right('purchase', 'assumed', 'Purchased rutile concentrate assumed available at $1.14/kg f.o.b.; not a mine contract', [
        { label: 'USGS MCS 2026 titanium mineral concentrates — rutile ≥ 95% TiO₂ f.o.b. Australia 2025e $1,140/t', url: USGS_TI_MINERALS_2026 },
      ]),
      chlorinePurchase: right('purchase', 'assumed', 'Purchased chlorine assumed available at screening $0.30/kg; not a contract'),
      carbonPurchase: right('purchase', 'assumed', 'Purchased calcined coke at the 2025 trade-weighted FOB price, $0.47/kg; not a contract', [
        { label: 'PRM Elements — calcined petcoke FOB ~$418/t 2024, ~$470/t 2025', url: PRM_CALCINED_COKE },
      ]),
    },
    evidence: [
      { label: 'Mejillones geography', url: MEJILLONES_URL },
      { label: 'Solar: PVGIS-ERA5, 2005–2023 monthly at Mejillones (−23.100, −70.448); annual E_y 1923.52 kWh/kWp, totals.fixed E_d 5.27', url: PVGIS_URL },
      { label: 'USGS MCS 2026 titanium mineral concentrates — rutile ≥ 95% TiO₂ f.o.b. Australia 2025e $1,140/t; world rutile mine production 450 kt TiO₂', url: USGS_TI_MINERALS_2026 },
      { label: 'USGS MCS 2026 titanium — world sponge production 2025e 370,000 t (the TiCl₄ market this recipe supplies)', url: USGS_TI_2026 },
      { label: 'PRM Elements — calcined petcoke FOB ~$418/t 2024, ~$470/t 2025 (coke purchase at $0.47/kg)', url: PRM_CALCINED_COKE },
    ],
    notes: 'Purchased rutile + purchased chlorine + purchased coke → titanium tetrachloride at the Mejillones map point. Stoich TiO₂ + 2 Cl₂ + C → TiCl₄ + CO₂ with FEED_MARGIN 1.05 on purchases; CO₂ vented (0.23 kg per kg TiCl₄). Rutile is counted as TiO₂, so the ≤ 5% gangue and the iron and other chloride wastes it makes are not modelled; real chlorinators burn more coke to a CO/CO₂ mix. SEC 0.5 kWh/kg is screening electricity for gas handling, condensation and distillation — the chlorination is exothermic. CAPEX intensity is a screening order of magnitude (no published chlorination-section cost found). TiCl₄ sale is the same screening $1.50/kg the Kroll case pays. Rutile carries screening bulk-dry-shortsea freight $0.03/kg. Not a chloride-pigment plant. Cash sign whatever falls out. Not bankable. Chile CAPEX× 1.05 on the chlorination island + solar-pv.',
  };
  return definition;
}

module.exports = { createTicl4Case };
