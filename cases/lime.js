const tea = require('../data/tea-screening.js');
const { MEJILLONES_PVGIS_URL: PVGIS_URL, MEJILLONES_URL, projectEconomics, material, right, nodeFinder, clone, solarPowerNode, powerToBusEdge } = require('./_shared.js');
const DAILY_PV_ED = 5.27;
const LIME_KG_PER_DAY = 1000;
// Energy as electricity per kg of quicklime, from the electric kiln's heat balance
// (engine/designs/electric-lime-kiln.js, 'today'): 3.88 GJ/t of kiln heat (calcination 3.02, lime heat
// not returned 0.33, exhaust 0.23, shell 0.30; fuel-fired shaft kilns use 3.6–4.2) through heaters at
// 95%, plus 0.06 kWh/kg for the quarry, crushing, screening, fans and dispatch.
const SEC_LIME = 1.19;
// 95% CaO product: 0.95 × 100.0868/56.0774 + 0.05 kg of stone per kg.
const LIMESTONE_KG_PER_KG = 1.7455;
// Stone lost as fines under the kiln's size range.
const FEED_MARGIN = 1.1;
const REGION = 'Atacama/Chile';
const USGS_LIME = 'https://pubs.usgs.gov/periodicals/mcs2026/mcs2026-lime.pdf';
const EU_LIME_BENCHMARK = 'https://climate.ec.europa.eu/system/files/2016-11/bm_study-lime_en.pdf';
const ZEQL = 'https://www.globalcement.com/news/19719-thyssenkrupp-polysius-to-supply-kiln-for-zero-emission-quicklime-plant';
const LC3_INDIA_2016 = 'https://lc3.ch/wp-content/uploads/2023/03/An-economic-analysis-of-the-production-of-limestone-calcined-clay-cement-in-India-2016.pdf';

function createLimeCase() {
  const limestoneKg = LIME_KG_PER_DAY * LIMESTONE_KG_PER_KG * FEED_MARGIN;
  const kWhPerDay = LIME_KG_PER_DAY * SEC_LIME;
  const solarKWp = kWhPerDay / DAILY_PV_ED * 1.02;
  const electricityKWh = solarKWp * DAILY_PV_ED;
  const limestone = material('CaCO3', limestoneKg);
  const power = { kind: 'electricity', kWh: electricityKWh };
  const definition = {
    economics: projectEconomics(),
    graph: {
      nodes: [
        { id: 'limestone-feed', unit: 'material-source', sourcePreset: 'limestone', params: { stream: limestone }, economics: tea.bindCost('quarried-limestone') },
        solarPowerNode(power, solarKWp, REGION),
        { id: 'power-bus', unit: 'electrical-bus' },
        {
          id: 'lime-kiln',
          unit: 'lime-kiln',
          capacity: LIME_KG_PER_DAY,
          params: { electricityKWhPerKg: SEC_LIME },
          economics: tea.bindCapexPack('lime-kiln', { capacity: LIME_KG_PER_DAY, region: REGION }),
        },
        { id: 'lime-product', unit: 'material-sink', economics: tea.bindSale('lime', { region: REGION, freight: 'inland-truck-short' }) },
        { id: 'process-co2', unit: 'material-sink', economics: { disposition: 'vent' } },
      ],
      edges: [
        { from: { node: 'limestone-feed', port: 'out' }, to: { node: 'lime-kiln', port: 'limestone' } },
        powerToBusEdge(),
        { from: { node: 'power-bus', port: 'out' }, to: { node: 'lime-kiln', port: 'electricity' } },
        { from: { node: 'lime-kiln', port: 'lime' }, to: { node: 'lime-product', port: 'in' } },
        { from: { node: 'lime-kiln', port: 'carbonDioxide' }, to: { node: 'process-co2', port: 'in' } },
      ],
    },
    operation: {
      setpoints: { 'lime-kiln': LIME_KG_PER_DAY },
      priorities: { 'power-bus': ['lime-kiln'] },
    },
  };
  const node = nodeFinder(definition);
  node('power').siteResource = 'electricity';
  node('limestone-feed').siteResource = 'limestone';
  definition.site = {
    id: 'chile-mejillones-lime',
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
        evidence: 'PVGIS-ERA5 annual average 5.27 kWh/kWp·day (E_y 1923.52 from frozen data/pvgis-mejillones.json) × array sized to 1000 kg quicklime/day × 1.19 kWh/kg with 2% margin. No electricity purchase.',
      },
      limestone: {
        stream: clone(node('limestone-feed').params.stream),
        quality: 'user-assumption',
        evidence: 'High-calcium limestone from a captive quarry a few km from the kiln at the cement recipe\'s screening $0.003/kg delivered (LC3 India 2016: Rs 200/t), with 10% lost as undersize. Chemical-grade stone is scarcer than cement-grade and no deposit is held.',
      },
    },
    meteo: {
      dailyPVKWhPerKWp: DAILY_PV_ED,
      quality: 'cited',
      source: 'PVGIS-ERA5',
      retrieved: '2026-09-21',
      cite: {
        label: 'PVGIS-ERA5, 2005–2023 monthly at Mejillones (−23.1, −70.448); frozen data/pvgis-mejillones.json E_y 1923.52, totals.fixed E_d 5.27',
        url: PVGIS_URL,
      },
      notes: 'Frozen PVGIS-ERA5 totals.fixed E_d 5.27 kWh/kWp·day and E_y 1923.52 kWh/kWp from data/pvgis-mejillones.json. Not a plant pyranometer.',
    },
    rights: {
      gridImport: right('grid', 'unverified', 'Unverified grid access; zero authorized imports. Plant uses on-site PV sized to the kiln.', [
        { label: 'Wikipedia: Mejillones (context, not an interconnection)', url: MEJILLONES_URL },
      ]),
      quarry: right('concession', 'unverified', 'Captive high-calcium limestone quarry assumed within a few km of the kiln; no quarry concession is held', [
        { label: 'LC3 India 2016 — limestone delivered to the plant Rs 200/t (screening $0.003/kg)', url: LC3_INDIA_2016 },
      ]),
    },
    evidence: [
      { label: 'Mejillones geography', url: MEJILLONES_URL },
      { label: 'Solar: PVGIS-ERA5, 2005–2023 monthly at Mejillones (−23.1, −70.448); annual E_y 1923.52 kWh/kWp, totals.fixed E_d 5.27', url: PVGIS_URL },
      { label: 'EU lime benchmark study (Ecofys/Fraunhofer for the European Commission), table 3 — parallel-flow regenerative kilns 3.6–4.2 GJ/t lime; rotary kilns with preheater 5.1–7.8', url: EU_LIME_BENCHMARK },
      { label: 'USGS MCS 2026 lime — quicklime average value at plant 2025e $260/t; world production 420 Mt', url: USGS_LIME },
      { label: 'Global Cement (5 Aug 2025) — first commercial electric lime kiln: SMA Mineral, Norway, 40,000 t/yr, due 2027', url: ZEQL },
      { label: 'LC3 India 2016 — limestone delivered to the plant Rs 200/t; own-quarry stone screening $0.003/kg', url: LC3_INDIA_2016 },
    ],
    notes: 'Own-quarry high-calcium limestone → quicklime (95% CaO) in an electrically heated kiln at the Mejillones map point. CaCO3 → CaO + CO2: 1.7455 kg stone and 0.7455 kg CO2 per kg of product, 10% more stone quarried for undersize. The kiln burns nothing, so the CO2 leaves undiluted; it is vented here, not sold. SEC 1.19 kWh/kg is the today plant of the electric kiln design (engine/designs/electric-lime-kiln.js): 3.88 GJ/t of kiln heat, inside the 3.6–4.2 GJ/t of parallel-flow regenerative shaft kilns (EU lime benchmark study), through heaters at 95%, plus 0.06 kWh/kg for the quarry, crushing, fans and dispatch. The plant cost is that of a fuel-fired plant × 1.05 for electric heat (see the pack). No electric lime kiln runs commercially yet; the first is due in Norway in 2027. Sale binds the bottom rung of the lime ladder ($0.08/kg, an estimate), net of screening truck freight $0.01/kg; the US rung is the USGS $0.26/kg. Not hydrated lime, not dolime. Not bankable.',
  };
  return definition;
}

module.exports = { createLimeCase };
