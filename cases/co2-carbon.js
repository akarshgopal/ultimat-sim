const { SUBSTANCES } = require('../engine/model');
const tea = require('../data/tea-screening.js');
const { MEJILLONES_PVGIS_URL: PVGIS_URL, MEJILLONES_URL, projectEconomics, material, right, nodeFinder, clone, solarPowerNode, powerToBusEdge } = require('./_shared.js');
const DAILY_PV_ED = 5.27;
const CARBON_KG_PER_DAY = 1000;
// Pyrolysis heat 4.8 kWh/kg C (Parkinson et al.: 327 MW for 68 t/h carbon) + methanation ancillaries
// 1.4 (1 kWh/kg CH₄ × 1.336 kg CH₄ per kg C).
const SEC_CARBON = 6.2;
const FEED_MARGIN = 1.05;
const REGION = 'Atacama/Chile';
const PARKINSON_PYROLYSIS = 'https://www.osti.gov/servlets/purl/1533129';
const THEMA_2019 = 'https://doi.org/10.1016/j.rser.2019.06.030';
const IEA_H2 = 'https://www.iea.org/reports/global-hydrogen-review-2024';
const PRM_CALCINED_COKE = 'https://prmelements.io/calcined-petcoke-cpc-market-overview-2021-2025/';

// Net CO₂ + 2 H₂ → C + 2 H₂O: Sabatier methanation, then methane pyrolysis with the pyrolysis
// hydrogen recycled to the methanator. One combined unit, so the flowsheet has no recycle loop.
function createCo2CarbonCase() {
  const carbonMol = CARBON_KG_PER_DAY * 1000 / SUBSTANCES.C.molarMassG;
  const hydrogenKg = carbonMol * 2 * SUBSTANCES.H2.molarMassG / 1000 * FEED_MARGIN;
  const co2Kg = carbonMol * SUBSTANCES.CO2.molarMassG / 1000 * FEED_MARGIN;
  const kWhPerDay = CARBON_KG_PER_DAY * SEC_CARBON;
  const solarKWp = kWhPerDay / DAILY_PV_ED * 1.02;
  const power = { kind: 'electricity', kWh: solarKWp * DAILY_PV_ED };
  const definition = {
    economics: projectEconomics(),
    graph: {
      nodes: [
        { id: 'hydrogen-feed', unit: 'material-source', sourcePreset: 'hydrogen', params: { stream: material('H2', hydrogenKg, 'gas') }, economics: tea.bindCost('hydrogen-feed') },
        { id: 'co2-feed', unit: 'material-source', sourcePreset: 'co2', params: { stream: material('CO2', co2Kg, 'gas') }, economics: tea.bindCost('co2-feed') },
        solarPowerNode(power, solarKWp, REGION),
        { id: 'power-bus', unit: 'electrical-bus' },
        {
          id: 'carbon-synthesis',
          unit: 'co2-carbon',
          capacity: CARBON_KG_PER_DAY,
          params: { electricityKWhPerKg: SEC_CARBON },
          economics: tea.bindCapexPack('co2-carbon', { capacity: CARBON_KG_PER_DAY, region: REGION }),
        },
        { id: 'carbon-product', unit: 'material-sink', economics: tea.bindSale('carbon', { region: REGION }) },
        { id: 'process-water', unit: 'material-sink', economics: { disposition: 'vent' } },
      ],
      edges: [
        { from: { node: 'hydrogen-feed', port: 'out' }, to: { node: 'carbon-synthesis', port: 'hydrogen' } },
        { from: { node: 'co2-feed', port: 'out' }, to: { node: 'carbon-synthesis', port: 'co2' } },
        powerToBusEdge(),
        { from: { node: 'power-bus', port: 'out' }, to: { node: 'carbon-synthesis', port: 'electricity' } },
        { from: { node: 'carbon-synthesis', port: 'carbon' }, to: { node: 'carbon-product', port: 'in' } },
        { from: { node: 'carbon-synthesis', port: 'water' }, to: { node: 'process-water', port: 'in' } },
      ],
    },
    operation: {
      setpoints: { 'carbon-synthesis': CARBON_KG_PER_DAY },
      priorities: { 'power-bus': ['carbon-synthesis'] },
    },
  };
  const node = nodeFinder(definition);
  node('power').siteResource = 'electricity';
  node('hydrogen-feed').siteResource = 'hydrogen';
  node('co2-feed').siteResource = 'co2';
  definition.site = {
    id: 'chile-mejillones-co2-carbon',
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
        evidence: 'PVGIS-ERA5 annual average 5.27 kWh/kWp·day (E_y 1923.52 from frozen data/pvgis-mejillones.json) × array sized to 1000 kg carbon/day × 6.2 kWh/kg with 2% margin. No electricity purchase. Not a SEN interconnection or port lease.',
      },
      hydrogen: {
        stream: clone(node('hydrogen-feed').params.stream),
        quality: 'user-assumption',
        evidence: 'Purchased industrial/grey–blue H₂ assumed available at screening $2.00/kg plant-gate. FEED_MARGIN 1.05 on the net 2 mol H₂ / mol C. Not an electrolyzer path and not a DOE $1/kg goal.',
      },
      co2: {
        stream: clone(node('co2-feed').params.stream),
        quality: 'user-assumption',
        evidence: 'Purchased industrial CO₂ assumed available at screening $0.05/kg plant-gate. FEED_MARGIN 1.05 on the stoich 1 mol CO₂ / mol C. Not DAC and not a merchant-gas contract.',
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
      gridImport: right('grid', 'unverified', 'Unverified grid access; zero authorized imports. Plant uses on-site PV sized to the pyrolysis heat and methanation ancillaries.', [
        { label: 'Wikipedia: Mejillones (context, not an interconnection)', url: MEJILLONES_URL },
      ]),
      hydrogenPurchase: right('purchase', 'assumed', 'Purchased H₂ assumed available at screening $2.00/kg; not green electrolyzer LCOH and not a contract', [
        { label: 'IEA Global Hydrogen Review 2024 (industrial/grey–blue H₂ family; screening purchase, not a contract)', url: IEA_H2 },
      ]),
      co2Purchase: right('purchase', 'assumed', 'Purchased industrial CO₂ assumed available at screening $0.05/kg; not DAC and not a merchant-gas contract'),
    },
    evidence: [
      { label: 'Mejillones geography', url: MEJILLONES_URL },
      { label: 'Solar: PVGIS-ERA5, 2005–2023 monthly at Mejillones (−23.100, −70.448); annual E_y 1923.52 kWh/kWp, totals.fixed E_d 5.27', url: PVGIS_URL },
      { label: 'Parkinson et al., Techno-economic analysis of methane pyrolysis in molten metals (OSTI 1533129) — 327 MW electric-arc heat for 68 t/h carbon (4.8 kWh/kg C; 175 MW net of 90% sensible-heat recovery); TCI $772M', url: PARKINSON_PYROLYSIS },
      { label: 'Thema, Bauer & Sterner 2019 Power-to-Gas status review (methanation CAPEX family)', url: THEMA_2019 },
      { label: 'PRM Elements — calcined petcoke FOB ~$418/t 2024, ~$470/t 2025 (screening carbon sale $0.50/kg, not a contract)', url: PRM_CALCINED_COKE },
    ],
    notes: 'Purchased H₂ + purchased CO₂ → solid carbon at the Mejillones map point. Net CO₂ + 2 H₂ → C + 2 H₂O with FEED_MARGIN 1.05 on purchases: Sabatier methanation (CO₂ + 4 H₂ → CH₄ + 2 H₂O) then methane pyrolysis (CH₄ → C + 2 H₂) with the pyrolysis hydrogen returned to the methanator, modelled as one combined unit — the 1.336 kg CH₄ and 0.336 kg recycle H₂ per kg C stay inside it; water vented. SEC 6.2 kWh/kg C = pyrolysis 4.8 (Parkinson et al. electric-arc molten-metal TEA before heat recovery; reaction minimum 74.9 kJ/mol = 1.73 kWh/kg C) + methanation ancillaries 1.4; the methanation heat is not credited. CAPEX is the sabatier pack plus the Parkinson world-scale pyrolysis plant per kg of carbon. No plant runs the two steps as one loop, and the carbon grade (black, coke or graphite) is not modelled: it is sold as a calcined-coke substitute at screening $0.50/kg, below its hydrogen cost alone ($0.67 per kg C at $2.00/kg H₂). Cash sign whatever falls out. Not bankable. Chile CAPEX× 1.05 on the carbon island + solar-pv.',
  };
  return definition;
}

module.exports = { createCo2CarbonCase };
