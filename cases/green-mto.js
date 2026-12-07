const { SUBSTANCES } = require('../engine/model');
const assay = require('../data/atacama-pacific-seawater.js');
const tea = require('../data/tea-screening.js');
const { MEJILLONES_PVGIS_URL: PVGIS_URL, MEJILLONES_URL, MILLERO_URL, WOA_URL, projectEconomics, material, streamFromAssay, right, nodeFinder, clone, solarPowerNode, powerToBusEdge } = require('./_shared.js');
const DAILY_PV_ED = 5.27;
const ETHYLENE_KG_PER_DAY = 1000;
// 2.96 kg methanol per kg of olefin (DMTO, Shenhua Baotou) and the IEA average 2.64 kWh/kg: engine/units.js mto.
const SEC_MTO = 2.64;
const METHANOL_PER_KG = 2.96;
const SEC_MEOH = 0.5;
const SEC_H2 = 52;
const SEC_SWRO = 3.5;
const FEED_MARGIN = 1.05;
const RECOVERY = 0.45;
const PRODUCT_DENSITY_KG_M3 = 1000;
const FEED_DENSITY_KG_M3 = assay.density_kg_per_L * 1000;
const REGION = 'Atacama/Chile';
const CHEN_MTO = 'https://doi.org/10.1016/j.jtice.2021.07.039';
const IRENA_MEOH = 'https://www.irena.org/publications/2021/Jan/Innovation-Outlook-Renewable-Methanol';
const ARGUS_ETHYLENE = 'https://www.argusmedia.com/-/media/project/argusmedia/mainsite/english/documents-and-files/sample-reports/argus-ethylene-and-derivatives.pdf';
const IEA_ETHYLENE = 'https://www.iea.org/data-and-statistics/charts/annual-ethylene-capacitydemand-growth-and-regional-price-developments-2015-2020';
const SINOPEC_MTO = 'https://www.yokogawa.com/library/resources/references/stable-operation-and-proactive-maintenance-realized-at-new-coal-chemical-plant-in-china/';
const TIAN_DMTO = 'https://pubs.acs.org/doi/10.1021/acscatal.5b00007';
const IEA_PETCHEM_ANNEX = 'https://iea.blob.core.windows.net/assets/bde8f9aa-d14e-412b-a8c2-fc90f6650eff/The_Future_of_Petrochemicals_Methodological_Annex.pdf';
const IEA_DAC = 'https://www.iea.org/reports/direct-air-capture-2022/executive-summary';
const IEA_H2 = 'https://www.iea.org/reports/global-hydrogen-review-2024';
const DOE_H2 = 'https://www.energy.gov/eere/fuelcells/hydrogen-production-electrolysis';

function createGreenMtoCase() {
  const methanolKg = ETHYLENE_KG_PER_DAY * METHANOL_PER_KG;
  const h2Kg = methanolKg * 3 * SUBSTANCES.H2.molarMassG / SUBSTANCES.CH3OH.molarMassG;
  const co2Kg = methanolKg * SUBSTANCES.CO2.molarMassG / SUBSTANCES.CH3OH.molarMassG * FEED_MARGIN;
  const waterKg = h2Kg * SUBSTANCES.H2O.molarMassG / SUBSTANCES.H2.molarMassG;
  const swroProductM3 = waterKg / PRODUCT_DENSITY_KG_M3 * FEED_MARGIN;
  const feedM3 = swroProductM3 / RECOVERY;
  const seawaterKg = feedM3 * FEED_DENSITY_KG_M3;
  const kWhPerDay = h2Kg * SEC_H2 + swroProductM3 * SEC_SWRO + methanolKg * SEC_MEOH + ETHYLENE_KG_PER_DAY * SEC_MTO;
  const solarKWp = kWhPerDay / DAILY_PV_ED * 1.02;
  const electricityKWh = solarKWp * DAILY_PV_ED;
  const carbonDioxide = material('CO2', co2Kg, 'gas');
  const seawater = streamFromAssay(assay, seawaterKg);
  const power = { kind: 'electricity', kWh: electricityKWh };
  const definition = {
    economics: projectEconomics(),
    graph: {
      nodes: [
        { id: 'co2-feed', unit: 'material-source', sourcePreset: 'co2', params: { stream: carbonDioxide }, economics: tea.bindCost('co2-feed') },
        { id: 'seawater', unit: 'material-source', sourcePreset: 'seawater', params: { stream: seawater }, economics: tea.bindCost('seawater', { region: REGION }) },
        solarPowerNode(power, solarKWp, REGION),
        { id: 'power-bus', unit: 'electrical-bus' },
        {
          id: 'swro',
          unit: 'swro',
          capacity: swroProductM3,
          params: { recovery: RECOVERY, secKWhPerM3: SEC_SWRO, feedDensityKgM3: FEED_DENSITY_KG_M3, productDensityKgM3: PRODUCT_DENSITY_KG_M3 },
          economics: tea.bindCapexPack('swro', { capacity: swroProductM3, region: REGION }),
        },
        {
          id: 'electrolyzer',
          unit: 'electrolyzer',
          capacity: h2Kg,
          params: { secKWhPerKgH2: SEC_H2 },
          economics: tea.bindCapexPack('electrolyzer', { capacity: h2Kg, region: REGION }),
        },
        {
          id: 'methanol',
          unit: 'methanol',
          capacity: methanolKg,
          params: { electricityKWhPerKg: SEC_MEOH, wasteHeatKWhPerKg: 0.43, wasteHeatT_C: 250 },
          economics: tea.bindCapexPack('methanol', { capacity: methanolKg, region: REGION }),
        },
        {
          id: 'mto',
          unit: 'mto',
          capacity: ETHYLENE_KG_PER_DAY,
          params: { electricityKWhPerKg: SEC_MTO },
          economics: tea.bindCapexPack('mto', { capacity: ETHYLENE_KG_PER_DAY, region: REGION }),
        },
        { id: 'ethylene-product', unit: 'material-sink', economics: tea.bindSale('ethylene', { region: REGION }) },
        { id: 'electrolyzer-oxygen', unit: 'material-sink', economics: tea.bindSale('oxygen', { region: REGION }) },
        { id: 'brine', unit: 'material-sink', economics: { disposition: 'vent' } },
        { id: 'waterReject', unit: 'material-sink', economics: { disposition: 'vent' } },
        { id: 'methanol-water', unit: 'material-sink', economics: { disposition: 'vent' } },
        { id: 'mto-byproducts', unit: 'material-sink', economics: { disposition: 'vent' } },
        { id: 'mto-water', unit: 'material-sink', economics: { disposition: 'vent' } },
        { id: 'waste-heat', unit: 'heat-sink', economics: { disposition: 'vent' } },
      ],
      edges: [
        { from: { node: 'co2-feed', port: 'out' }, to: { node: 'methanol', port: 'co2' } },
        { from: { node: 'seawater', port: 'out' }, to: { node: 'swro', port: 'feed' } },
        { from: { node: 'swro', port: 'product' }, to: { node: 'electrolyzer', port: 'water' } },
        { from: { node: 'swro', port: 'brine' }, to: { node: 'brine', port: 'in' } },
        { from: { node: 'electrolyzer', port: 'hydrogen' }, to: { node: 'methanol', port: 'hydrogen' } },
        { from: { node: 'electrolyzer', port: 'oxygen' }, to: { node: 'electrolyzer-oxygen', port: 'in' } },
        { from: { node: 'electrolyzer', port: 'waterReject' }, to: { node: 'waterReject', port: 'in' } },
        { from: { node: 'methanol', port: 'methanol' }, to: { node: 'mto', port: 'methanol' } },
        { from: { node: 'methanol', port: 'water' }, to: { node: 'methanol-water', port: 'in' } },
        { from: { node: 'methanol', port: 'wasteHeat' }, to: { node: 'waste-heat', port: 'in' } },
        { from: { node: 'mto', port: 'ethylene' }, to: { node: 'ethylene-product', port: 'in' } },
        { from: { node: 'mto', port: 'byproducts' }, to: { node: 'mto-byproducts', port: 'in' } },
        { from: { node: 'mto', port: 'water' }, to: { node: 'mto-water', port: 'in' } },
        powerToBusEdge(),
        { from: { node: 'power-bus', port: 'out' }, to: { node: 'electrolyzer', port: 'electricity' } },
        { from: { node: 'power-bus', port: 'out' }, to: { node: 'methanol', port: 'electricity' } },
        { from: { node: 'power-bus', port: 'out' }, to: { node: 'mto', port: 'electricity' } },
        { from: { node: 'power-bus', port: 'out' }, to: { node: 'swro', port: 'electricity' } },
      ],
    },
    operation: {
      setpoints: { electrolyzer: h2Kg, methanol: methanolKg, mto: ETHYLENE_KG_PER_DAY, swro: swroProductM3 },
      priorities: { 'power-bus': ['electrolyzer', 'methanol', 'mto', 'swro'] },
    },
  };
  const node = nodeFinder(definition);
  node('power').siteResource = 'electricity';
  node('co2-feed').siteResource = 'co2';
  node('seawater').siteResource = 'seawater';
  definition.site = {
    id: 'chile-mejillones-green-mto',
    name: 'Mejillones, Antofagasta, Chile',
    latitude: -23.1,
    longitude: -70.448,
    region: REGION,
    solarKWp,
    dailyPVKWhPerKWp: DAILY_PV_ED,
    resources: {
      electricity: {
        stream: clone(node('power').params.stream),
        quality: 'literature-estimate',
        evidence: 'PVGIS-ERA5 annual average 5.27 kWh/kWp·day (E_y 1923.52 from frozen data/pvgis-mejillones.json) × array sized to SWRO 3.5 kWh/m³ + electrolyzer 52 kWh/kg H₂ + methanol 0.5 kWh/kg + MTO 2.64 kWh/kg with 2% margin. No electricity purchase. Not a SEN interconnection or port lease.',
      },
      co2: {
        stream: clone(node('co2-feed').params.stream),
        quality: 'user-assumption',
        evidence: 'Purchased industrial CO₂ assumed available at screening $0.05/kg. Not DAC full chain (coastal methanol.js remains the DAC demo) and not a merchant-gas contract.',
      },
      seawater: {
        stream: clone(node('seawater').params.stream),
        quality: 'cited',
        evidence: 'SE Pacific / Atacama coast multi-ion assay from frozen data/atacama-pacific-seawater.js (Millero/Pilson S=35 scaled 34.9/35). Basin typical, not a Mejillones intake permit sample.',
      },
    },
    meteo: {
      dailyPVKWhPerKWp: DAILY_PV_ED,
      quality: 'cited',
      source: 'PVGIS-ERA5',
      retrieved: '2026-09-14',
      cite: {
        label: 'PVGIS-ERA5, 2005–2023 monthly at Mejillones (−23.100, −70.448); frozen data/pvgis-mejillones.json E_y 1923.52, E_d 5.27',
        url: PVGIS_URL,
      },
      notes: 'Frozen PVGIS-ERA5 totals.fixed E_d 5.27 kWh/kWp·day and E_y 1923.52 kWh/kWp from data/pvgis-mejillones.json, retrieved 2026-09-14. Not a plant-measured irradiance series.',
    },
    assay: {
      kind: 'seawater',
      assayId: 'atacama-pacific-seawater',
      density_kg_per_L: assay.density_kg_per_L,
      summary: 'SE Pacific / Atacama coast ~34.9 g/kg, Millero/Pilson S=35 majors scaled 34.9/35; multi-ion, not a NaCl proxy or Mejillones intake sample',
      quality: 'cited',
      salinity_g_per_kg: assay.salinity_g_per_kg,
      evidence: assay.evidence.map(item => ({ ...item })),
    },
    rights: {
      gridImport: right('grid', 'unverified', 'Unverified grid access; zero authorized imports. Plant uses on-site PV sized to SWRO + PEM + methanol + MTO.', [
        { label: 'Wikipedia: Mejillones (context, not an interconnection)', url: MEJILLONES_URL },
      ]),
      co2Purchase: right('purchase', 'assumed', 'Purchased industrial CO₂ assumed available at screening $0.05/kg; not DAC full chain', [
        { label: 'IEA Direct Air Capture 2022 (family contrast; this purchase is industrial CO₂, not DAC full chain)', url: IEA_DAC },
      ]),
      seawaterIntake: right('intake', 'assumed', 'Pacific access is a screening assumption, not a Mejillones intake permit', [
        { label: 'Millero et al. 2008 assay context for the assumed intake volume', url: MILLERO_URL },
      ]),
      seawaterDischarge: right('discharge', 'assumed', 'Assumed so the screening cash gate can run; no Pacific outfall permit is on file', [
        { label: 'Wikipedia: Mejillones (context, not an outfall permit)', url: MEJILLONES_URL },
      ]),
    },
    evidence: [
      { label: 'Mejillones industrial geography', url: MEJILLONES_URL },
      { label: 'Solar: PVGIS-ERA5, 2005–2023 monthly; annual E_y 1923.52 kWh/kWp, E_d 5.27', url: PVGIS_URL },
      { label: 'Chen et al. 2022 industrial-scale MTO TEA (TCI $371.35 MM / 740 kt/y olefins → $183/(kg olefin/day); not a UOP quote)', url: CHEN_MTO },
      { label: 'Yokogawa — Sinopec Zhongyuan S-MTO 600 kt/y (capacity context)', url: SINOPEC_MTO },
      { label: 'Tian, Wei, Ye, Liu, ACS Catal. 2015 — Shenhua Baotou DMTO: 2.96 t methanol per t of ethylene and propylene in a 72 h test', url: TIAN_DMTO },
      { label: 'IEA, The Future of Petrochemicals, methodological annex — Table A.5: methanol-to-olefins fuel 11.4, steam −2.1, electricity 0.2 GJ/t (average)', url: IEA_PETCHEM_ANNEX },
      { label: 'Argus ethylene sample (commodity-band context; screening ethylene $0.80/kg, not a contract)', url: ARGUS_ETHYLENE },
      { label: 'IEA ethylene regional price family (screening mid, not a contract)', url: IEA_ETHYLENE },
      { label: 'IRENA renewable methanol (synthesis-island family; methanol pack $200/(kg/day) unchanged)', url: IRENA_MEOH },
      { label: 'Millero et al. 2008, Deep-Sea Research I: reference composition of seawater at S=35 (DOI)', url: MILLERO_URL },
      { label: 'NOAA NCEI World Ocean Atlas 2023 Volume 2: Salinity (DOI)', url: WOA_URL },
      { label: 'IEA Global Hydrogen Review 2024 (electrolytic H₂ family context; this demo is on-site PEM, not a purchased grey/blue H₂ contract)', url: IEA_H2 },
      { label: 'DOE hydrogen production electrolysis (PEM/alkaline family; screening 52 kWh/kg H₂, not a vendor meter)', url: DOE_H2 },
    ],
    notes: 'On-site SWRO + PEM H₂ + purchased industrial CO₂ → methanol → screening ethylene proxy at Mejillones. Not purchased MeOH (that remains cases/mto.js). Not DAC (coastal methanol.js remains the DAC demo). Stoich CO₂ + 3 H₂ → CH₃OH + H₂O, then 2.96 kg methanol per kg of olefin (DMTO), counted as all-ethylene, with the C4+, fuel gas and coke burned for no credit. SEC 2.64 kWh/kg is the IEA average MTO energy counted as electricity; electrolyzer 52 kWh/kg H₂ dominates energy. Cash sign whatever falls out. Not bankable. Not UOP. Not a green-ethylene premium. Not FT. Chile CAPEX× 1.05. Sell O₂ at screening $0.05/kg. O₂ stays plant-gate because volume is above the Linde 15–200 t/y tanker tariff band (not a tariff for that scale).',
  };
  return definition;
}

module.exports = { createGreenMtoCase };
