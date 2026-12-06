const { SUBSTANCES } = require('../engine/model');
const tea = require('../data/tea-screening.js');
const { MEJILLONES_PVGIS_URL: PVGIS_URL, MEJILLONES_URL, projectEconomics, material, right, nodeFinder, clone, solarPowerNode, powerToBusEdge } = require('./_shared.js');
const DAILY_PV_ED = 5.27;
const CARBON_KG_PER_DAY = 1000;
// Today's cell (engine/designs/carbon.js 'today'): 1.86 V at 0.2 A/cm² and 95% faradaic efficiency
// (17.5 kWh/kg C; measured Li₂CO₃ cells run 12.8–20.5 at 0.05–0.3 A/cm²) + 1.0 for harvest and feed.
const SEC_CARBON = 18.5;
const FEED_MARGIN = 1.05;
const REGION = 'Atacama/Chile';
const MOLTEN_CARBONATE_ENERGY = 'https://www.scienceopen.com/document_file/03b78e09-3c4c-4bc6-88c0-aba165890036/PubMedCentral/03b78e09-3c4c-4bc6-88c0-aba165890036.pdf';
const LICHT_STRONTIUM_2024 = 'https://pmc.ncbi.nlm.nih.gov/articles/PMC11408528/';
const NURAINI_2025 = 'https://www.sciencedirect.com/science/article/pii/S136403212400830X';
const PRM_CALCINED_COKE = 'https://prmelements.io/calcined-petcoke-cpc-market-overview-2021-2025/';

// CO₂ → C + O₂ in one molten-carbonate cell at ~750 °C: no hydrogen, no water. Carbon grows on the
// cathode, oxygen leaves at the anode, CO₂ redissolves in the melt.
function createCo2CarbonCase() {
  const carbonMol = CARBON_KG_PER_DAY * 1000 / SUBSTANCES.C.molarMassG;
  const co2Kg = carbonMol * SUBSTANCES.CO2.molarMassG / 1000 * FEED_MARGIN;
  const kWhPerDay = CARBON_KG_PER_DAY * SEC_CARBON;
  const solarKWp = kWhPerDay / DAILY_PV_ED * 1.02;
  const power = { kind: 'electricity', kWh: solarKWp * DAILY_PV_ED };
  const definition = {
    economics: projectEconomics(),
    graph: {
      nodes: [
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
        { id: 'cell-oxygen', unit: 'material-sink', economics: tea.bindSale('oxygen', { region: REGION }) },
      ],
      edges: [
        { from: { node: 'co2-feed', port: 'out' }, to: { node: 'carbon-synthesis', port: 'co2' } },
        powerToBusEdge(),
        { from: { node: 'power-bus', port: 'out' }, to: { node: 'carbon-synthesis', port: 'electricity' } },
        { from: { node: 'carbon-synthesis', port: 'carbon' }, to: { node: 'carbon-product', port: 'in' } },
        { from: { node: 'carbon-synthesis', port: 'oxygen' }, to: { node: 'cell-oxygen', port: 'in' } },
      ],
    },
    operation: {
      setpoints: { 'carbon-synthesis': CARBON_KG_PER_DAY },
      priorities: { 'power-bus': ['carbon-synthesis'] },
    },
  };
  const node = nodeFinder(definition);
  node('power').siteResource = 'electricity';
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
        evidence: 'PVGIS-ERA5 annual average 5.27 kWh/kWp·day (E_y 1923.52 from frozen data/pvgis-mejillones.json) × array sized to 1000 kg carbon/day × 18.5 kWh/kg with 2% margin. No electricity purchase. Not a SEN interconnection or port lease.',
      },
      co2: {
        stream: clone(node('co2-feed').params.stream),
        quality: 'user-assumption',
        evidence: 'Purchased industrial CO₂ assumed available at screening $0.05/kg plant-gate. FEED_MARGIN 1.05 on the stoichiometric 1 mol CO₂ per mol C. Not DAC and not a merchant-gas contract.',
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
      gridImport: right('grid', 'unverified', 'Unverified grid access; zero authorized imports. Plant uses on-site PV sized to the cells.', [
        { label: 'Wikipedia: Mejillones (context, not an interconnection)', url: MEJILLONES_URL },
      ]),
      co2Purchase: right('purchase', 'assumed', 'Purchased industrial CO₂ assumed available at screening $0.05/kg; not DAC and not a merchant-gas contract'),
    },
    evidence: [
      { label: 'Mejillones geography', url: MEJILLONES_URL },
      { label: 'Solar: PVGIS-ERA5, 2005–2023 monthly at Mejillones (−23.100, −70.448); annual E_y 1923.52 kWh/kWp, totals.fixed E_d 5.27', url: PVGIS_URL },
      { label: '"Electrochemical conversion of CO₂ into value-added carbon with desirable structures via molten carbonates electrolysis" — Li₂CO₃ at 750 °C, 12,800–20,500 kWh/t carbon at 50–300 mA/cm²', url: MOLTEN_CARBONATE_ENERGY },
      { label: 'Licht group 2024, A new electrolyte for molten carbonate decarbonization — 0.6 A/cm² at 770 °C in 64% SrCO₃ / 35% Li₂CO₃', url: LICHT_STRONTIUM_2024 },
      { label: "Nur'aini et al. 2025, Comparative analysis of molten salt electrolytes for solid carbon production — faradaic efficiency up to 94.9% in molten carbonate", url: NURAINI_2025 },
      { label: 'PRM Elements — calcined petcoke FOB ~$418/t 2024, ~$470/t 2025 (screening carbon sale $0.50/kg, not a contract)', url: PRM_CALCINED_COKE },
    ],
    notes: 'Purchased CO₂ → solid carbon + oxygen at the Mejillones map point, by electrolysis in molten carbonate (CO₂ → C + O₂, four electrons per carbon; floor 9.1 kWh/kg). Laboratory and pilot scale only: the numbers are today\'s cell of engine/designs/carbon.js (pure Li₂CO₃, 0.2 A/cm², 1.86 V). No hydrogen and no water. FEED_MARGIN 1.05 on the CO₂. Not a plant quote.',
  };
  return definition;
}

module.exports = { createCo2CarbonCase };
