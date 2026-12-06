const { SUBSTANCES } = require('../engine/model');
const tea = require('../data/tea-screening.js');
const { MEJILLONES_PVGIS_URL: PVGIS_URL, MEJILLONES_URL, projectEconomics, material, right, nodeFinder, clone, solarPowerNode, powerToBusEdge } = require('./_shared.js');
const DAILY_PV_ED = 5.27;
const SODA_ASH_KG_PER_DAY = 1000;
// Evaporation, crystallization and drying as electricity (screening; the carbonation itself is exothermic).
const SEC_SODA_ASH = 0.4;
const FEED_MARGIN = 1.05;
const REGION = 'Atacama/Chile';
const USGS_SODA_ASH = 'https://pubs.usgs.gov/periodicals/mcs2026/mcs2026-soda-ash.pdf';

// 2 NaOH + CO₂ → Na₂CO₃ + H₂O. Soda ash from caustic soda and carbon dioxide, so a chlor-alkali
// plant and a CO₂ source on the same site can feed a glass furnace.
function createSodaAshCase() {
  const sodaAshMol = SODA_ASH_KG_PER_DAY * 1000 / SUBSTANCES.Na2CO3.molarMassG;
  const causticKg = sodaAshMol * 2 * SUBSTANCES.NaOH.molarMassG / 1000 * FEED_MARGIN;
  const co2Kg = sodaAshMol * SUBSTANCES.CO2.molarMassG / 1000 * FEED_MARGIN;
  const kWhPerDay = SODA_ASH_KG_PER_DAY * SEC_SODA_ASH;
  const solarKWp = kWhPerDay / DAILY_PV_ED * 1.02;
  const power = { kind: 'electricity', kWh: solarKWp * DAILY_PV_ED };
  const definition = {
    economics: projectEconomics(),
    graph: {
      nodes: [
        { id: 'caustic-feed', unit: 'material-source', sourcePreset: 'caustic', params: { stream: material('NaOH', causticKg, 'liquid') }, economics: tea.bindCost('caustic-feed') },
        { id: 'co2-feed', unit: 'material-source', sourcePreset: 'co2', params: { stream: material('CO2', co2Kg, 'gas') }, economics: tea.bindCost('co2-feed') },
        solarPowerNode(power, solarKWp, REGION),
        { id: 'power-bus', unit: 'electrical-bus' },
        {
          id: 'carbonation',
          unit: 'soda-ash-carbonation',
          capacity: SODA_ASH_KG_PER_DAY,
          params: { electricityKWhPerKg: SEC_SODA_ASH },
          economics: tea.bindCapexPack('soda-ash-carbonation', { capacity: SODA_ASH_KG_PER_DAY, region: REGION }),
        },
        { id: 'soda-ash-product', unit: 'material-sink', economics: tea.bindSale('soda-ash', { region: REGION }) },
        { id: 'process-water', unit: 'material-sink', economics: { disposition: 'vent' } },
      ],
      edges: [
        { from: { node: 'caustic-feed', port: 'out' }, to: { node: 'carbonation', port: 'caustic' } },
        { from: { node: 'co2-feed', port: 'out' }, to: { node: 'carbonation', port: 'carbonDioxide' } },
        powerToBusEdge(),
        { from: { node: 'power-bus', port: 'out' }, to: { node: 'carbonation', port: 'electricity' } },
        { from: { node: 'carbonation', port: 'sodaAsh' }, to: { node: 'soda-ash-product', port: 'in' } },
        { from: { node: 'carbonation', port: 'water' }, to: { node: 'process-water', port: 'in' } },
      ],
    },
    operation: {
      setpoints: { carbonation: SODA_ASH_KG_PER_DAY },
      priorities: { 'power-bus': ['carbonation'] },
    },
  };
  const node = nodeFinder(definition);
  node('power').siteResource = 'electricity';
  node('caustic-feed').siteResource = 'caustic';
  node('co2-feed').siteResource = 'co2';
  definition.site = {
    id: 'chile-mejillones-soda-ash',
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
        evidence: 'PVGIS-ERA5 annual average 5.27 kWh/kWp·day (E_y 1923.52 from frozen data/pvgis-mejillones.json) × array sized to 1000 kg soda ash/day × 0.4 kWh/kg with 2% margin. No electricity purchase. Not a SEN interconnection or port lease.',
      },
      caustic: {
        stream: clone(node('caustic-feed').params.stream),
        quality: 'user-assumption',
        evidence: 'Purchased caustic soda (counted as 100% NaOH) assumed available at screening $0.45/kg plant-gate, the caustic sale price. FEED_MARGIN 1.05 on the stoich 2 mol NaOH / mol Na₂CO₃. Not a chlor-alkali plant and not a contract.',
      },
      co2: {
        stream: clone(node('co2-feed').params.stream),
        quality: 'user-assumption',
        evidence: 'Purchased industrial CO₂ assumed available at screening $0.05/kg plant-gate. FEED_MARGIN 1.05 on the stoich 1 mol CO₂ / mol Na₂CO₃. Not DAC and not a merchant-gas contract.',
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
      gridImport: right('grid', 'unverified', 'Unverified grid access; zero authorized imports. Plant uses on-site PV sized to the soda-ash SEC.', [
        { label: 'Wikipedia: Mejillones (context, not an interconnection)', url: MEJILLONES_URL },
      ]),
      causticPurchase: right('purchase', 'assumed', 'Purchased caustic soda assumed available at screening $0.45/kg; not a chlor-alkali plant and not a contract'),
      co2Purchase: right('purchase', 'assumed', 'Purchased industrial CO₂ assumed available at screening $0.05/kg; not DAC and not a merchant-gas contract'),
    },
    evidence: [
      { label: 'Mejillones geography', url: MEJILLONES_URL },
      { label: 'Solar: PVGIS-ERA5, 2005–2023 monthly at Mejillones (−23.100, −70.448); annual E_y 1923.52 kWh/kWp, totals.fixed E_d 5.27', url: PVGIS_URL },
      { label: 'USGS MCS 2026 soda ash — f.o.b. mine/plant 2025e $150/t; world production 71 Mt (natural 19 Mt, synthetic 52 Mt)', url: USGS_SODA_ASH },
    ],
    notes: 'Purchased caustic soda + purchased CO₂ → soda ash at the Mejillones map point. Stoich 2 NaOH + CO₂ → Na₂CO₃ + H₂O with FEED_MARGIN 1.05 on purchases; water vented. Caustic is counted as 100% NaOH, so the liquor water it arrives in is outside the mass balance; SEC 0.4 kWh/kg is a screening electricity-as-total-energy figure for evaporating that water, crystallizing and drying. Soda ash is not made this way commercially (trona, Solvay and Hou processes are): at the screening prices the caustic alone ($0.34 per kg of ash) costs more than the ash sells for ($0.15/kg), so this recipe only pays where caustic is a surplus co-product. CAPEX intensity is a screening order of magnitude. Cash sign whatever falls out. Not bankable. Chile CAPEX× 1.05 on the carbonation island + solar-pv.',
  };
  return definition;
}

module.exports = { createSodaAshCase };
