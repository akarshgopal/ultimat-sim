const { SUBSTANCES } = require('../engine/model');
const tea = require('../data/tea-screening.js');
const { MEJILLONES_PVGIS_URL: PVGIS_URL, MEJILLONES_URL, projectEconomics, material, right, nodeFinder, clone, solarPowerNode, powerToBusEdge } = require('./_shared.js');
const DAILY_PV_ED = 5.27;
const MG_KG_PER_DAY = 1000;
// Cell 13 kWh/kg (Norsk Hydro cell 12–13) + 5 screening for drying the chloride to anhydrous feed and melting it.
const SEC_MG = 18;
const FEED_MARGIN = 1.05;
const REGION = 'Atacama/Chile';
const USGS_MG_METAL_2026 = 'https://pubs.usgs.gov/periodicals/mcs2026/mcs2026-magnesium-metal.pdf';
const USGS_MG_COMPOUNDS = 'https://pubs.usgs.gov/periodicals/mcs2025/mcs2025-magnesium-compounds.pdf';
const MG_ELECTROLYSIS_REVIEW = 'https://www.jstage.jst.go.jp/article/matertrans/66/7/66_MT-MB2024014/_html/-char/en';
const TELGERAFCHI_MG_2023 = 'https://doi.org/10.3389/fchem.2023.1192202';

// MgCl₂ → Mg + Cl₂. Magnesium metal by molten-salt electrolysis of the magnesium chloride that
// brine and sea-salt plants make; the chlorine is a sold coproduct.
function createMgElectrolysisCase() {
  const mgMol = MG_KG_PER_DAY * 1000 / SUBSTANCES.Mg.molarMassG;
  const chlorideKg = mgMol * SUBSTANCES.MgCl2.molarMassG / 1000 * FEED_MARGIN;
  const kWhPerDay = MG_KG_PER_DAY * SEC_MG;
  const solarKWp = kWhPerDay / DAILY_PV_ED * 1.02;
  const power = { kind: 'electricity', kWh: solarKWp * DAILY_PV_ED };
  const definition = {
    economics: projectEconomics(),
    graph: {
      nodes: [
        { id: 'magnesium-chloride-feed', unit: 'material-source', sourcePreset: 'magnesiumChloride', params: { stream: material('MgCl2', chlorideKg) }, economics: tea.bindCost('magnesium-chloride-feed') },
        solarPowerNode(power, solarKWp, REGION),
        { id: 'power-bus', unit: 'electrical-bus' },
        {
          id: 'magnesium-cells',
          unit: 'magnesium-smelter',
          capacity: MG_KG_PER_DAY,
          params: { electricityKWhPerKg: SEC_MG },
          economics: tea.bindCapexPack('magnesium-smelter', { capacity: MG_KG_PER_DAY, region: REGION }),
        },
        { id: 'magnesium-product', unit: 'material-sink', economics: tea.bindSale('magnesium-metal', { region: REGION }) },
        { id: 'chlorine-product', unit: 'material-sink', economics: tea.bindSale('chlorine', { region: REGION }) },
      ],
      edges: [
        { from: { node: 'magnesium-chloride-feed', port: 'out' }, to: { node: 'magnesium-cells', port: 'magnesiumChloride' } },
        powerToBusEdge(),
        { from: { node: 'power-bus', port: 'out' }, to: { node: 'magnesium-cells', port: 'electricity' } },
        { from: { node: 'magnesium-cells', port: 'magnesium' }, to: { node: 'magnesium-product', port: 'in' } },
        { from: { node: 'magnesium-cells', port: 'chlorine' }, to: { node: 'chlorine-product', port: 'in' } },
      ],
    },
    operation: {
      setpoints: { 'magnesium-cells': MG_KG_PER_DAY },
      priorities: { 'power-bus': ['magnesium-cells'] },
    },
  };
  const node = nodeFinder(definition);
  node('power').siteResource = 'electricity';
  node('magnesium-chloride-feed').siteResource = 'magnesiumChloride';
  definition.site = {
    id: 'chile-mejillones-mg-electrolysis',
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
        evidence: 'PVGIS-ERA5 annual average 5.27 kWh/kWp·day (E_y 1923.52 from frozen data/pvgis-mejillones.json) × array sized to 1000 kg Mg/day × 18 kWh/kg with 2% margin. No electricity purchase. Not a SEN interconnection or port lease.',
      },
      magnesiumChloride: {
        stream: clone(node('magnesium-chloride-feed').params.stream),
        quality: 'user-assumption',
        evidence: 'Purchased magnesium chloride assumed available at screening $0.08/kg of MgCl₂, the price the brine plants sell their magnesium coproduct for. FEED_MARGIN 1.05 on the stoich 1 mol MgCl₂ / mol Mg. Not a brine plant and not a contract.',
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
      gridImport: right('grid', 'unverified', 'Unverified grid access; zero authorized imports. Plant uses on-site PV sized to the magnesium cell and feed-drying SEC.', [
        { label: 'Wikipedia: Mejillones (context, not an interconnection)', url: MEJILLONES_URL },
      ]),
      magnesiumChloridePurchase: right('purchase', 'assumed', 'Purchased magnesium chloride assumed available at screening $0.08/kg; not a brine plant and not a contract', [
        { label: 'USGS MCS 2025 magnesium compounds (brine-compound family; screening purchase, not a contract)', url: USGS_MG_COMPOUNDS },
      ]),
    },
    evidence: [
      { label: 'Mejillones geography', url: MEJILLONES_URL },
      { label: 'Solar: PVGIS-ERA5, 2005–2023 monthly at Mejillones (−23.100, −70.448); annual E_y 1923.52 kWh/kWp, totals.fixed E_d 5.27', url: PVGIS_URL },
      { label: 'Review on electrolytic processes for magnesium metal production, Mater. Trans. 66(7) 2025 — Norsk Hydro cell 12.0–13.0 kWh/kg Mg, I.G. Farben 15.0–18.0, Alcan multipolar 10.5–11.5', url: MG_ELECTROLYSIS_REVIEW },
      { label: 'Telgerafchi et al. 2023, Front. Chem. 11:1192202 — cites Rutherford et al. 2021: 20,000 t/y potline, capital $11,000 per t/a', url: TELGERAFCHI_MG_2023 },
      { label: 'USGS MCS 2026 magnesium metal — European free market 2025e $2,500/t; world primary production 1,100 kt', url: USGS_MG_METAL_2026 },
    ],
    notes: 'Purchased magnesium chloride → magnesium metal + chlorine at the Mejillones map point. Stoich MgCl₂ → Mg + Cl₂ with FEED_MARGIN 1.05 on the purchase; 2.92 kg chlorine per kg Mg sold at the chlor-alkali screening price. SEC 18 kWh/kg Mg = cell 13 (Norsk Hydro cell 12–13 kWh/kg) + 5 screening for drying the bought chloride to anhydrous cell feed and melting it, all as electricity; the feed is counted as MgCl₂ mass, so the water of a hexahydrate is outside the mass balance. CAPEX $4,000/(kg Mg/day) is the Rutherford et al. 2021 potline estimate ($11,000 per annual tonne), which is for an MgO fluoride-melt cell and is used here as the nearest published figure. Not a Pidgeon (silicothermic) plant, not US Magnesium. Cash sign whatever falls out. Not bankable. Chile CAPEX× 1.05 on the cell house + solar-pv.',
  };
  return definition;
}

module.exports = { createMgElectrolysisCase };
