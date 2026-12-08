(function exposeFootprint(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.FlowsheetFootprint = api;
})(globalThis, () => {
const SQM_PER_ACRE = 4046.8564224;
const SQM_PER_HA = 10000;
const DEFAULT_PANEL_EFFICIENCY = 20;
const GCR_MIN = 0.05;
const GCR_MAX = 0.95;
const SPACING_MIN = 0.82;
const SPACING_MAX = 1.35;
// Winter-noon sun elevation at the 35.05° reference latitude where base GCRs apply.
const REFERENCE_WINTER_NOON_ELEVATION_DEG = 31.51;
const AXIAL_OBLIQUITY_DEG = 23.44;

const MOUNTING = Object.freeze({
  fixed: {
    id: 'fixed',
    label: 'fixed tilt',
    baseGcr: 0.45,
    spacingLatitudeSensitivity: 0.45,
  },
  ew: {
    id: 'ew',
    label: 'east-west',
    baseGcr: 0.75,
    spacingLatitudeSensitivity: 0.18,
  },
  single: {
    id: 'single',
    label: 'single-axis tracker',
    baseGcr: 0.30,
    spacingLatitudeSensitivity: 0.60,
  },
  dual: {
    id: 'dual',
    label: 'dual-axis tracker',
    baseGcr: 0.22,
    spacingLatitudeSensitivity: 0.55,
  },
});

const PROCESS_LABELS = Object.freeze({
  electrolyzer: 'Electrolyzer',
  dac: 'DAC',
  'dac-solid': 'Solid-sorbent DAC',
  'dac-liquid': 'Liquid-solvent DAC',
  'dac-electroswing': 'Electro-swing DAC',
  battery: 'Battery yard',
  'material-buffer': 'Buffer tank',
  'intake-pump': 'Intake pump',
  'gas-blower': 'Gas blower',
  sabatier: 'Methane plant',
  methanol: 'Methanol plant',
  swro: 'SWRO',
  med: 'MED',
  msf: 'MSF',
  desal: 'Desalination',
  'brine-minerals': 'Brine minerals',
  asu: 'Air separation',
  ammonia: 'Haber–Bosch',
  urea: 'Urea',
  mto: 'MTO',
  'ft-liquids': 'FT liquids',
  'mg-si': 'MG-Si furnace',
  polysilicon: 'Polysilicon (Siemens)',
  'bayer-alumina': 'Bayer alumina',
  'pv-module': 'PV module (BOM)',
  'float-glass': 'Float glass',
  cement: 'Cement kiln',
  'lime-kiln': 'Lime kiln',
  'copper-ew': 'Copper SX-EW',
  'aluminium-smelter': 'Aluminium smelter',
  'hydrogen-dri': 'Hydrogen DRI',
  'pellet-plant': 'Iron-ore pellet plant',
  'titanium-kroll': 'Titanium Kroll',
  'pe-polymerization': 'Polyethylene plant',
  'mtp': 'Methanol-to-propylene',
  'pp-polymerization': 'Polypropylene plant',
  'vcm-pvc': 'VCM and PVC plant',
  'ethylene-hydration': 'Ethylene hydration',
  'meg-plant': 'Ethylene oxide and glycol',
  'mta-px': 'Methanol-to-aromatics',
  'pta-oxidation': 'Terephthalic acid plant',
  'pet-polycondensation': 'PET plant',
  'acetic-acid': 'Acetic acid plant',
  'vam': 'Vinyl acetate plant',
  'eva-film': 'EVA copolymer and film line',
  'soda-ash-carbonation': 'Soda ash carbonation',
  'co2-carbon': 'CO₂ electrolysis cells',
  'magnesium-smelter': 'Magnesium cells',
  'ticl4-chlorination': 'Rutile chlorination',
  'iac-leach': 'Ionic-clay REE',
  'ree-chromatography': 'ARC-1 chromatography',
  'ree-sx': 'REE SX (peer)',
  bioforge: 'Bioforge',
});

const SOLAR_EVIDENCE = Object.freeze([
  Object.freeze({
    label: 'NREL Ong et al. 2013 PV land-use (GCR / acres per MWac)',
    url: 'https://www.nrel.gov/docs/fy13osti/56290.pdf',
  }),
  Object.freeze({
    label: 'NREL SAM: ground area = module area ÷ GCR',
    url: 'https://sam.nrel.gov/images/web_page_files/sam-help-2023-10-31.pdf',
  }),
]);

// Named pad intensities. Mid of published ranges where a range is cited.
const PROCESS_INTENSITIES = Object.freeze({
  electrolyzer: Object.freeze({
    id: 'electrolyzer',
    label: PROCESS_LABELS.electrolyzer,
    // PtX Hub electrolysis plant pad 0.048–0.095 m²/kW (excl. renewables).
    basis: 'allocatedKW',
    intensity: 0.072,
    unitLabel: 'm²/kW allocated',
    range: Object.freeze([0.048, 0.095]),
    floorM2: 24,
    quality: 'cited',
    evidence: Object.freeze([
      Object.freeze({
        label: 'PtX Hub 2024 land-use briefing (electrolysis 0.048–0.095 m²/kW)',
        url: 'https://ptx-hub.org/wp-content/uploads/2024/02/International-PtX-Hub_202402_Sustainability-Briefing-3_land-use.pdf',
      }),
    ]),
  }),
  'dac-solid': Object.freeze({
    id: 'dac-solid',
    label: PROCESS_LABELS['dac-solid'],
    basis: 'tCO2PerYear',
    intensity: 1.12,
    unitLabel: 'm²/(tCO₂·y)',
    range: Object.freeze([0.1, 1.12]),
    floorM2: 36,
    quality: 'cited',
    evidence: Object.freeze([
      Object.freeze({
        label: 'NASEM 2019 / Frontiers 2025 TVSA land 1.12 m²/(t·y)',
        url: 'https://www.frontiersin.org/journals/climate/articles/10.3389/fclim.2025.1558396/full',
      }),
    ]),
  }),
  'dac-liquid': Object.freeze({
    id: 'dac-liquid',
    label: PROCESS_LABELS['dac-liquid'],
    basis: 'tCO2PerYear',
    intensity: 7.0,
    unitLabel: 'm²/(tCO₂·y)',
    range: Object.freeze([6.1, 7.0]),
    floorM2: 36,
    quality: 'cited',
    evidence: Object.freeze([
      Object.freeze({
        label: 'NASEM 2019 AGW/liquid solvent land ~6–7 m²/(t·y)',
        url: 'https://www.frontiersin.org/journals/climate/articles/10.3389/fclim.2025.1558396/full',
      }),
    ]),
  }),
  'dac-electroswing': Object.freeze({
    id: 'dac-electroswing',
    label: PROCESS_LABELS['dac-electroswing'],
    basis: 'tCO2PerYear',
    intensity: 1.12,
    unitLabel: 'm²/(tCO₂·y)',
    range: Object.freeze([1.12, 1.12]),
    floorM2: 36,
    quality: 'screening',
    evidence: Object.freeze([
      Object.freeze({
        label: 'Frontiers 2025 assumes ESA ≈ TVSA 1.12 m²/(t·y); no commercial ESA-DAC plot survey',
        url: 'https://www.frontiersin.org/journals/climate/articles/10.3389/fclim.2025.1558396/full',
      }),
    ]),
  }),
  dac: Object.freeze({
    id: 'dac',
    label: PROCESS_LABELS.dac,
    basis: 'tCO2PerYear',
    intensity: 1.12,
    unitLabel: 'm²/(tCO₂·y)',
    range: Object.freeze([0.1, 1.12]),
    floorM2: 36,
    quality: 'cited',
    evidence: Object.freeze([
      Object.freeze({
        label: 'NASEM 2019 / Frontiers 2025 TVSA default 1.12 m²/(t·y)',
        url: 'https://www.frontiersin.org/journals/climate/articles/10.3389/fclim.2025.1558396/full',
      }),
    ]),
  }),
  sabatier: Object.freeze({
    id: 'sabatier',
    label: PROCESS_LABELS.sabatier,
    // Audi e-gas Werlte 4,100 m² plot; 350 m³/h SNG; subtract cited PEM pad.
    basis: 'kgPerHour',
    intensity: 15.0,
    unitLabel: 'm²/(kg CH₄/h)',
    range: Object.freeze([14.6, 16.3]),
    floorM2: 9,
    quality: 'cited',
    evidence: Object.freeze([
      Object.freeze({
        label: 'Audi e-gas Werlte: 4,100 m² plot (electrolysis + methanation)',
        url: 'https://www.automotiveworld.com/news/world-premiere-audi-opens-power-to-gas-facility/',
      }),
      Object.freeze({
        label: 'IEA Bioenergy: 6 MWel + 350 m³/h SNG → 251 kg/h; 4,100/251=16 m²/(kg/h); minus PEM 0.072 m²/kW×6 MW=432 m² → 15 m²/(kg CH₄/h) methanation+BOP',
        url: 'https://task44.ieabioenergy.com/wp-content/uploads/sites/12/2021/12/Task-44-Best-Practice_e-gas-Werlte_Germany.pdf',
      }),
    ]),
  }),
  methanol: Object.freeze({
    id: 'methanol',
    label: PROCESS_LABELS.methanol,
    basis: 'kgPerHour',
    intensity: 1.9,
    unitLabel: 'm²/(kg MeOH/h)',
    range: Object.freeze([0.69, 3.1]),
    floorM2: 12,
    quality: 'cited',
    evidence: Object.freeze([
      Object.freeze({
        label: 'IGP Myrtle Grove: 140 acres for 7.2 Mt/y (4×1.8 Mt/y) → 0.69 m²/(kg/h)',
        url: 'https://www.ogj.com/refining-processing/gas-processing/new-plants/article/17296020/louisiana-approves-grassroots-methanol-complex',
      }),
      Object.freeze({
        label: 'Methanex Geismar G3: 156-acre site for 1.8 Mt/y → 3.1 m²/(kg/h); mid of 0.69–3.1 is 1.9',
        url: 'https://www.areadevelopment.com/newsItems/7-22-2019/methanex-geismar-louisiana.shtml',
      }),
    ]),
  }),
  swro: Object.freeze({
    id: 'swro',
    label: PROCESS_LABELS.swro,
    basis: 'm3PerDay',
    intensity: 0.18,
    unitLabel: 'm²/(m³/d)',
    range: Object.freeze([0.16, 0.20]),
    floorM2: 16,
    quality: 'cited',
    evidence: Object.freeze([
      Object.freeze({
        label: 'Sorek I / literature SWRO 0.16–0.20 m²/(m³/d)',
        url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC8953854/',
      }),
    ]),
  }),
  med: Object.freeze({
    id: 'med',
    label: PROCESS_LABELS.med,
    basis: 'm3PerDay',
    intensity: 0.16,
    unitLabel: 'm²/(m³/d)',
    range: Object.freeze([0.16, 0.16]),
    floorM2: 16,
    quality: 'cited',
    evidence: Object.freeze([
      Object.freeze({
        label: 'SIDEM Az-Zour North MED: <80,000 m² for 107 MIGD (486,400 m³/d) → <0.164 m²/(m³/d)',
        url: 'https://www.sidem-desalination.com/az-zour-north-phase-1-iwpp',
      }),
    ]),
  }),
  msf: Object.freeze({
    id: 'msf',
    label: PROCESS_LABELS.msf,
    basis: 'm3PerDay',
    intensity: 0.45,
    unitLabel: 'm²/(m³/d)',
    range: Object.freeze([0.35, 0.55]),
    floorM2: 16,
    quality: 'screening',
    evidence: Object.freeze([
      Object.freeze({
        label: 'Ras Al-Khair MSF evaporator 123×33.7 m for 91,000 m³/d → 0.046 m²/(m³/d) vessel only; full plant plot not published',
        url: 'https://www.desalination.biz/desalination/record-breaking-msf-desalination-unit-sails-for-saudi/',
      }),
    ]),
  }),
  desal: Object.freeze({
    id: 'desal',
    label: PROCESS_LABELS.desal,
    basis: 'm3PerDay',
    intensity: 0.18,
    unitLabel: 'm²/(m³/d)',
    range: Object.freeze([0.16, 0.20]),
    floorM2: 16,
    quality: 'cited',
    evidence: Object.freeze([
      Object.freeze({
        label: 'Default desal = SWRO 0.16–0.20 m²/(m³/d)',
        url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC8953854/',
      }),
    ]),
  }),
  'brine-minerals': Object.freeze({
    id: 'brine-minerals',
    label: PROCESS_LABELS['brine-minerals'],
    basis: 'feedTonnesPerDay',
    intensity: 15.0,
    unitLabel: 'm²/(t feed/d)',
    range: Object.freeze([15.0, 15.0]),
    floorM2: 20,
    quality: 'cited',
    evidence: Object.freeze([
      Object.freeze({
        label: 'Smackover Lithium SWA CPF: 118 acres for 200,000 bbl/d (1,325 m³/h) brine → 15 m²/(t feed/d) at 1 t/m³',
        url: 'https://www.finanznachrichten.de/nachrichten-2025-09/66346851-standard-lithium-smackover-lithium-announces-positive-definitive-feasibility-study-results-for-its-south-west-arkansas-project-399.htm',
      }),
    ]),
  }),
  asu: Object.freeze({
    id: 'asu',
    label: PROCESS_LABELS.asu,
    basis: 'tonnesPerDay',
    intensity: 6.5,
    unitLabel: 'm²/(t N₂/d)',
    range: Object.freeze([6.5, 6.5]),
    floorM2: 14,
    quality: 'cited',
    evidence: Object.freeze([
      Object.freeze({
        label: 'Coega Green Ammonia EIA: ASU ~1.6 ha for 900,000 t N₂/y → 6.5 m²/(t N₂/d)',
        url: 'https://cdn.sanity.io/files/b0ecix6u/production/c87656422bca19568b505b0fe25d4c51130a197f.pdf',
      }),
    ]),
  }),
  ammonia: Object.freeze({
    id: 'ammonia',
    label: PROCESS_LABELS.ammonia,
    basis: 'tonnesPerDay',
    intensity: 4.3,
    unitLabel: 'm²/(t NH₃/d)',
    range: Object.freeze([4.3, 9.1]),
    floorM2: 18,
    quality: 'cited',
    evidence: Object.freeze([
      Object.freeze({
        label: 'Coega Green Ammonia EIA: HB loop ~1.4 ha for 1.2 Mt NH₃/y → 4.3 m²/(t/d); loop+storage 3.0 ha → 9.1',
        url: 'https://cdn.sanity.io/files/b0ecix6u/production/c87656422bca19568b505b0fe25d4c51130a197f.pdf',
      }),
    ]),
  }),
  urea: Object.freeze({
    id: 'urea',
    label: PROCESS_LABELS.urea,
    basis: 'kgPerHour',
    intensity: 3,
    unitLabel: 'm²/(kg urea/h)',
    range: Object.freeze([1, 8]),
    floorM2: 30,
    quality: 'screening',
    evidence: Object.freeze([
      Object.freeze({
        label: 'Screening urea island pad 3 m²/(kg urea/h) (range 1–8); not a plot survey and not a Stamicarbon layout. IEA ammonia/fertilizer family is commodity context.',
        url: 'https://www.iea.org/reports/ammonia-technology-roadmap',
      }),
    ]),
  }),
  mto: Object.freeze({
    id: 'mto',
    label: PROCESS_LABELS.mto,
    basis: 'kgPerHour',
    intensity: 3,
    unitLabel: 'm²/(kg ethylene/h)',
    range: Object.freeze([1, 8]),
    floorM2: 30,
    quality: 'screening',
    evidence: Object.freeze([
      Object.freeze({
        label: 'Screening MTO island pad 3 m²/(kg ethylene/h) (range 1–8); not a plot survey and not a UOP layout. Chen 2022 MTO TEA is the CAPEX family, not a measured pad.',
        url: 'https://doi.org/10.1016/j.jtice.2021.07.039',
      }),
    ]),
  }),
  'ft-liquids': Object.freeze({
    id: 'ft-liquids',
    label: PROCESS_LABELS['ft-liquids'],
    basis: 'kgPerHour',
    intensity: 3,
    unitLabel: 'm²/(kg liquid/h)',
    range: Object.freeze([1, 8]),
    floorM2: 30,
    quality: 'screening',
    evidence: Object.freeze([
      Object.freeze({
        label: 'Screening FT-liquids island pad 3 m²/(kg liquid/h) (range 1–8); not a plot survey and not a Sasol/Shell layout. IEA Future of Hydrogen FT is the CAPEX family, not a measured pad.',
        url: 'https://www.iea.org/reports/the-future-of-hydrogen',
      }),
    ]),
  }),
  'mg-si': Object.freeze({
    id: 'mg-si',
    label: PROCESS_LABELS['mg-si'],
    basis: 'kgPerHour',
    intensity: 8,
    unitLabel: 'm²/(kg Si/h)',
    range: Object.freeze([4, 12]),
    floorM2: 40,
    quality: 'screening',
    evidence: Object.freeze([
      Object.freeze({
        label: 'Screening MG-Si SAF pad 8 m²/(kg Si/h) (range 4–12); not a plot survey. MDPI 2026 TEA comparison is the 11–13 kWh/kg electrical family, not a measured layout.',
        url: 'https://www.mdpi.com/1996-1073/19/9/2023',
      }),
    ]),
  }),
  'aluminium-smelter': Object.freeze({
    id: 'aluminium-smelter',
    label: PROCESS_LABELS['aluminium-smelter'],
    basis: 'kgPerHour',
    intensity: 6,
    unitLabel: 'm²/(kg Al/h)',
    range: Object.freeze([3, 10]),
    floorM2: 40,
    quality: 'screening',
    evidence: Object.freeze([
      Object.freeze({
        label: 'Screening Hall–Héroult pad 6 m²/(kg Al/h) (range 3–10); not a measured plot. USGS MCS aluminum is commodity context, not a surveyed smelter layout.',
        url: 'https://pubs.usgs.gov/periodicals/mcs2025/mcs2025-aluminum.pdf',
      }),
    ]),
  }),
  'bayer-alumina': Object.freeze({
    id: 'bayer-alumina',
    label: PROCESS_LABELS['bayer-alumina'],
    basis: 'kgPerHour',
    intensity: 12,
    unitLabel: 'm²/(kg alumina/h)',
    range: Object.freeze([6, 24]),
    floorM2: 40,
    quality: 'screening',
    evidence: Object.freeze([
      Object.freeze({
        label: 'Screening Bayer alumina pad 12 m²/(kg alumina/h) (range 6–24); not a plot survey. IAI metallurgical-alumina energy intensity is the ~10–12 GJ/t family, not a measured layout.',
        url: 'https://international-aluminium.org/statistics/metallurgical-alumina-refining-energy-intensity/',
      }),
    ]),
  }),
  polysilicon: Object.freeze({
    id: 'polysilicon',
    label: PROCESS_LABELS.polysilicon,
    basis: 'kgPerHour',
    intensity: 10,
    unitLabel: 'm²/(kg poly-Si/h)',
    range: Object.freeze([6, 16]),
    floorM2: 40,
    quality: 'screening',
    evidence: Object.freeze([
      Object.freeze({
        label: 'Screening Siemens poly pad 10 m²/(kg poly-Si/h) (range 6–16); not a plot survey. Fraunhofer ISE is the 60–71 kWh/kg SEC family, not a measured layout.',
        url: 'https://www.ise.fraunhofer.de/content/dam/ise/en/documents/publications/studies/25_en_ISE_Report_Analysis-of-the-Electricity-Consumption-for-the-Production-of-Electronic-Grade-Polysilicon.pdf',
      }),
    ]),
  }),
  'pv-module': Object.freeze({
    id: 'pv-module',
    label: PROCESS_LABELS['pv-module'],
    basis: 'kgPerHour',
    intensity: 4,
    unitLabel: 'm²/(kg module/h)',
    range: Object.freeze([2, 8]),
    floorM2: 40,
    quality: 'screening',
    evidence: Object.freeze([
      Object.freeze({
        label: 'Screening module-fab pad 4 m²/(kg module/h) (range 2–8); not a plot survey. Fraunhofer ISE Photovoltaics Report is the 11.6 kg/m² mass-share family, not a measured layout.',
        url: 'https://www.ise.fraunhofer.de/content/dam/ise/de/documents/publications/studies/Photovoltaics-Report.pdf',
      }),
    ]),
  }),
  'float-glass': Object.freeze({
    id: 'float-glass',
    label: PROCESS_LABELS['float-glass'],
    basis: 'kgPerHour',
    intensity: 4,
    unitLabel: 'm²/(kg glass/h)',
    range: Object.freeze([1, 12]),
    floorM2: 40,
    quality: 'screening',
    evidence: Object.freeze([
      Object.freeze({
        label: 'Screening float-line pad 4 m²/(kg glass/h) (range 1–12); not a plot survey. Glass for Europe LCA is the gate-to-gate mass/energy family, not a measured layout.',
        url: 'https://glassforeurope.com/wp-content/uploads/2018/04/Life-Cycle-Assessment.pdf',
      }),
    ]),
  }),
  cement: Object.freeze({
    id: 'cement',
    label: PROCESS_LABELS.cement,
    basis: 'kgPerHour',
    intensity: 4,
    unitLabel: 'm²/(kg cement/h)',
    range: Object.freeze([1, 12]),
    floorM2: 40,
    quality: 'screening',
    evidence: Object.freeze([
      Object.freeze({
        label: 'Screening dry-process cement-island pad 4 m²/(kg cement/h) (range 1–12); not a plot survey and not a quarry. USGS MCS cement is commodity context, not a measured kiln layout.',
        url: 'https://pubs.usgs.gov/periodicals/mcs2026/mcs2026-cement.pdf',
      }),
    ]),
  }),
  'lime-kiln': Object.freeze({
    id: 'lime-kiln',
    label: PROCESS_LABELS['lime-kiln'],
    basis: 'kgPerHour',
    intensity: 2,
    unitLabel: 'm²/(kg lime/h)',
    range: Object.freeze([0.5, 6]),
    floorM2: 40,
    quality: 'screening',
    evidence: Object.freeze([
      Object.freeze({
        label: 'Screening pad for a shaft-kiln lime plant, 2 m²/(kg lime/h) (range 0.5–6): half the cement island, with no raw mill, rotary kiln or cement mill. An estimate, not a plot survey and not a quarry.',
        url: 'https://pubs.usgs.gov/periodicals/mcs2026/mcs2026-lime.pdf',
      }),
    ]),
  }),
  'copper-ew': Object.freeze({
    id: 'copper-ew',
    label: PROCESS_LABELS['copper-ew'],
    basis: 'kgPerHour',
    intensity: 4,
    unitLabel: 'm²/(kg Cu/h)',
    range: Object.freeze([1, 12]),
    floorM2: 40,
    quality: 'screening',
    evidence: Object.freeze([
      Object.freeze({
        label: 'Screening SX-EW tankhouse pad 4 m²/(kg Cu/h) (range 1–12); not a plot survey and not a heap pad. USGS MCS copper is commodity context, not a measured tankhouse layout.',
        url: 'https://pubs.usgs.gov/periodicals/mcs2026/mcs2026-copper.pdf',
      }),
    ]),
  }),
  'hydrogen-dri': Object.freeze({
    id: 'hydrogen-dri',
    label: PROCESS_LABELS['hydrogen-dri'],
    basis: 'kgPerHour',
    intensity: 2,
    unitLabel: 'm²/(kg Fe/h)',
    range: Object.freeze([0.5, 8]),
    floorM2: 40,
    quality: 'screening',
    evidence: Object.freeze([
      Object.freeze({
        label: 'Screening H₂-DRI shaft pad 2 m²/(kg Fe/h) (range 0.5–8); not a plot survey. USGS MCS iron ore / iron-and-steel are commodity context, not a measured Midrex layout.',
        url: 'https://pubs.usgs.gov/periodicals/mcs2025/mcs2025-iron-ore.pdf',
      }),
    ]),
  }),
  'pellet-plant': Object.freeze({
    id: 'pellet-plant',
    label: PROCESS_LABELS['pellet-plant'],
    basis: 'kgPerHour',
    intensity: 0.7,
    unitLabel: 'm²/(kg pellets/h)',
    range: Object.freeze([0.3, 3]),
    floorM2: 40,
    quality: 'screening',
    evidence: Object.freeze([
      Object.freeze({
        label: 'Screening pellet plant pad 0.7 m²/(kg pellets/h) (range 0.3–3): ~30 ha incl. stockyards for a 4 Mt/y straight-grate plant (≈ 457 t/h); not a plot survey. USGS MCS iron ore is commodity context, not a measured layout.',
        url: 'https://pubs.usgs.gov/periodicals/mcs2025/mcs2025-iron-ore.pdf',
      }),
    ]),
  }),
  'titanium-kroll': Object.freeze({
    id: 'titanium-kroll',
    label: PROCESS_LABELS['titanium-kroll'],
    basis: 'kgPerHour',
    intensity: 8,
    unitLabel: 'm²/(kg Ti/h)',
    range: Object.freeze([2, 20]),
    floorM2: 40,
    quality: 'screening',
    evidence: Object.freeze([
      Object.freeze({
        label: 'Screening Kroll pad 8 m²/(kg Ti/h) (range 2–20); not a plot survey. USGS MCS titanium is commodity context, not a measured TIMET layout.',
        url: 'https://pubs.usgs.gov/periodicals/mcs2025/mcs2025-titanium.pdf',
      }),
    ]),
  }),
  'pe-polymerization': Object.freeze({
    id: 'pe-polymerization',
    label: PROCESS_LABELS['pe-polymerization'],
    basis: 'kgPerHour',
    intensity: 3,
    unitLabel: 'm²/(kg/h)',
    range: Object.freeze([1, 8]),
    floorM2: 40,
    quality: 'screening',
    evidence: Object.freeze([
      Object.freeze({ label: 'Screening pad 3 m²/(kg/h) (range 1–8) for reactor, recycle-gas loop, degassing, extruder and pellet silos, set beside the methanol and MTO islands of this file; not a plot survey.', url: null }),
    ]),
  }),
  'mtp': Object.freeze({
    id: 'mtp',
    label: PROCESS_LABELS['mtp'],
    basis: 'kgPerHour',
    intensity: 15,
    unitLabel: 'm²/(kg/h)',
    range: Object.freeze([5, 30]),
    floorM2: 40,
    quality: 'screening',
    evidence: Object.freeze([
      Object.freeze({ label: 'Screening pad 15 m²/(kg/h) (range 5–30) for the MTO island of this file, set beside the methanol and MTO islands of this file; not a plot survey.', url: null }),
    ]),
  }),
  'pp-polymerization': Object.freeze({
    id: 'pp-polymerization',
    label: PROCESS_LABELS['pp-polymerization'],
    basis: 'kgPerHour',
    intensity: 3,
    unitLabel: 'm²/(kg/h)',
    range: Object.freeze([1, 8]),
    floorM2: 40,
    quality: 'screening',
    evidence: Object.freeze([
      Object.freeze({ label: 'Screening pad 3 m²/(kg/h) (range 1–8) for loop reactors, flash and degassing, extruder and pellet silos, set beside the methanol and MTO islands of this file; not a plot survey.', url: null }),
    ]),
  }),
  'vcm-pvc': Object.freeze({
    id: 'vcm-pvc',
    label: PROCESS_LABELS['vcm-pvc'],
    basis: 'kgPerHour',
    intensity: 10,
    unitLabel: 'm²/(kg/h)',
    range: Object.freeze([4, 25]),
    floorM2: 40,
    quality: 'screening',
    evidence: Object.freeze([
      Object.freeze({ label: 'Screening pad 10 m²/(kg/h) (range 4–25) for chlorination, oxychlorination, EDC cracker, VCM distillation, polymerization and drying, set beside the methanol and MTO islands of this file; not a plot survey.', url: null }),
    ]),
  }),
  'ethylene-hydration': Object.freeze({
    id: 'ethylene-hydration',
    label: PROCESS_LABELS['ethylene-hydration'],
    basis: 'kgPerHour',
    intensity: 6,
    unitLabel: 'm²/(kg/h)',
    range: Object.freeze([2, 15]),
    floorM2: 40,
    quality: 'screening',
    evidence: Object.freeze([
      Object.freeze({ label: 'Screening pad 6 m²/(kg/h) (range 2–15) for reactor loop, recycle compressor and distillation train, set beside the methanol and MTO islands of this file; not a plot survey.', url: null }),
    ]),
  }),
  'meg-plant': Object.freeze({
    id: 'meg-plant',
    label: PROCESS_LABELS['meg-plant'],
    basis: 'kgPerHour',
    intensity: 8,
    unitLabel: 'm²/(kg/h)',
    range: Object.freeze([3, 20]),
    floorM2: 40,
    quality: 'screening',
    evidence: Object.freeze([
      Object.freeze({ label: 'Screening pad 8 m²/(kg/h) (range 3–20) for oxide reactors, absorber and stripper, CO₂ wash, glycol reactor and evaporators, set beside the methanol and MTO islands of this file; not a plot survey.', url: null }),
    ]),
  }),
  'mta-px': Object.freeze({
    id: 'mta-px',
    label: PROCESS_LABELS['mta-px'],
    basis: 'kgPerHour',
    intensity: 20,
    unitLabel: 'm²/(kg/h)',
    range: Object.freeze([8, 40]),
    floorM2: 40,
    quality: 'screening',
    evidence: Object.freeze([
      Object.freeze({ label: 'Screening pad 20 m²/(kg/h) (range 8–40) for the MTO island of this file plus the xylene loop, set beside the methanol and MTO islands of this file; not a plot survey.', url: null }),
    ]),
  }),
  'pta-oxidation': Object.freeze({
    id: 'pta-oxidation',
    label: PROCESS_LABELS['pta-oxidation'],
    basis: 'kgPerHour',
    intensity: 8,
    unitLabel: 'm²/(kg/h)',
    range: Object.freeze([3, 20]),
    floorM2: 40,
    quality: 'screening',
    evidence: Object.freeze([
      Object.freeze({ label: 'Screening pad 8 m²/(kg/h) (range 3–20) for oxidation, solvent recovery, purification and drying, set beside the methanol and MTO islands of this file; not a plot survey.', url: null }),
    ]),
  }),
  'pet-polycondensation': Object.freeze({
    id: 'pet-polycondensation',
    label: PROCESS_LABELS['pet-polycondensation'],
    basis: 'kgPerHour',
    intensity: 6,
    unitLabel: 'm²/(kg/h)',
    range: Object.freeze([2, 15]),
    floorM2: 40,
    quality: 'screening',
    evidence: Object.freeze([
      Object.freeze({ label: 'Screening pad 6 m²/(kg/h) (range 2–15) for esterifiers, polycondensation finishers, chip cutters and solid-state towers, set beside the methanol and MTO islands of this file; not a plot survey.', url: null }),
    ]),
  }),
  'acetic-acid': Object.freeze({
    id: 'acetic-acid',
    label: PROCESS_LABELS['acetic-acid'],
    basis: 'kgPerHour',
    intensity: 6,
    unitLabel: 'm²/(kg/h)',
    range: Object.freeze([2, 15]),
    floorM2: 40,
    quality: 'screening',
    evidence: Object.freeze([
      Object.freeze({ label: 'Screening pad 6 m²/(kg/h) (range 2–15) for shift reactor, carbonylation reactor, flasher and three columns, set beside the methanol and MTO islands of this file; not a plot survey.', url: null }),
    ]),
  }),
  'vam': Object.freeze({
    id: 'vam',
    label: PROCESS_LABELS['vam'],
    basis: 'kgPerHour',
    intensity: 8,
    unitLabel: 'm²/(kg/h)',
    range: Object.freeze([3, 20]),
    floorM2: 40,
    quality: 'screening',
    evidence: Object.freeze([
      Object.freeze({ label: 'Screening pad 8 m²/(kg/h) (range 3–20) for reactor, recycle compressor, CO₂ wash and four columns, set beside the methanol and MTO islands of this file; not a plot survey.', url: null }),
    ]),
  }),
  'eva-film': Object.freeze({
    id: 'eva-film',
    label: PROCESS_LABELS['eva-film'],
    basis: 'kgPerHour',
    intensity: 6,
    unitLabel: 'm²/(kg/h)',
    range: Object.freeze([2, 15]),
    floorM2: 40,
    quality: 'screening',
    evidence: Object.freeze([
      Object.freeze({ label: 'Screening pad 6 m²/(kg/h) (range 2–15) for compressors, tubular reactor in its bay, separators, extruder and film lines, set beside the methanol and MTO islands of this file; not a plot survey.', url: null }),
    ]),
  }),
  'soda-ash-carbonation': Object.freeze({
    id: 'soda-ash-carbonation',
    label: PROCESS_LABELS['soda-ash-carbonation'],
    basis: 'kgPerHour',
    intensity: 2,
    unitLabel: 'm²/(kg Na₂CO₃/h)',
    range: Object.freeze([0.5, 6]),
    floorM2: 40,
    quality: 'screening',
    evidence: Object.freeze([
      Object.freeze({ label: 'Screening carbonation, crystallizer and dryer pad 2 m²/(kg soda ash/h) (range 0.5–6), set beside the urea and methanol islands of this file; not a plot survey.', url: null }),
    ]),
  }),
  'co2-carbon': Object.freeze({
    id: 'co2-carbon',
    label: PROCESS_LABELS['co2-carbon'],
    basis: 'kgPerHour',
    intensity: 8,
    unitLabel: 'm²/(kg C/h)',
    range: Object.freeze([2, 20]),
    floorM2: 40,
    quality: 'screening',
    evidence: Object.freeze([
      Object.freeze({ label: "Screening cell-house pad 8 m²/(kg C/h) (range 2–20): today's cell makes 5.1 kg C per m² of cathode a day, so 4.7 m² of cathode per kg C/h; plates hung 1 m deep at ~15 cm pitch put ~7 m² of cathode over each m² of cell floor (0.7 m² of cell), and a cell house with aisles, cranes, rectifiers and the carbon press, wash and dryer takes roughly ten times its cells, as the magnesium cell house of this file does. Not a plot survey; no plant exists.", url: null }),
    ]),
  }),
  'magnesium-smelter': Object.freeze({
    id: 'magnesium-smelter',
    label: PROCESS_LABELS['magnesium-smelter'],
    basis: 'kgPerHour',
    intensity: 8,
    unitLabel: 'm²/(kg Mg/h)',
    range: Object.freeze([2, 20]),
    floorM2: 40,
    quality: 'screening',
    evidence: Object.freeze([
      Object.freeze({
        label: 'Screening magnesium cell house, feed dryer and casthouse pad 8 m²/(kg Mg/h) (range 2–20), the same as the Kroll island; not a plot survey. USGS MCS magnesium metal is commodity context, not a measured layout.',
        url: 'https://pubs.usgs.gov/periodicals/mcs2026/mcs2026-magnesium-metal.pdf',
      }),
    ]),
  }),
  'ticl4-chlorination': Object.freeze({
    id: 'ticl4-chlorination',
    label: PROCESS_LABELS['ticl4-chlorination'],
    basis: 'kgPerHour',
    intensity: 2,
    unitLabel: 'm²/(kg TiCl₄/h)',
    range: Object.freeze([0.5, 6]),
    floorM2: 40,
    quality: 'screening',
    evidence: Object.freeze([
      Object.freeze({ label: 'Screening chlorinator, condensation and distillation pad 2 m²/(kg TiCl₄/h) (range 0.5–6), equal to the Kroll island per kg of titanium; not a plot survey.', url: null }),
    ]),
  }),
  'iac-leach': Object.freeze({
    id: 'iac-leach',
    label: PROCESS_LABELS['iac-leach'],
    basis: 'kgPerHour',
    intensity: 20,
    unitLabel: 'm²/(kg REO/h)',
    range: Object.freeze([10, 40]),
    floorM2: 40,
    quality: 'screening',
    evidence: Object.freeze([
      Object.freeze({
        label: 'Screening ionic-clay leach pad ~20 m²/(kg REO/h) (range 10–40); not a plot survey. Deng & Kendall 2019 is the LCI intensity family, not a measured layout.',
        url: 'https://doi.org/10.1007/s11367-019-01582-1',
      }),
    ]),
  }),
  'ree-chromatography': Object.freeze({
    id: 'ree-chromatography',
    label: PROCESS_LABELS['ree-chromatography'],
    basis: 'kgPerHour',
    intensity: 15,
    unitLabel: 'm²/(kg REO/h)',
    range: Object.freeze([8, 30]),
    floorM2: 40,
    quality: 'screening',
    evidence: Object.freeze([
      Object.freeze({
        label: 'Screening chromatography pad ~15 m²/(kg REO/h) (range 8–30); not a plot survey. Andersson IECR 2014 MCSGP is productivity, not a measured layout.',
        url: 'https://doi.org/10.1021/ie5023223',
      }),
    ]),
  }),
  'ree-sx': Object.freeze({
    id: 'ree-sx',
    label: PROCESS_LABELS['ree-sx'],
    basis: 'kgPerHour',
    intensity: 20,
    unitLabel: 'm²/(kg REO/h)',
    range: Object.freeze([10, 40]),
    floorM2: 50,
    quality: 'screening',
    evidence: Object.freeze([
      Object.freeze({
        label: 'Screening SX mixer-settler pad ~20 m²/(kg REO/h) (range 10–40), larger than the chromatography claim. Not a plot survey. Talens Peiró JOM 2013 is SX electricity, not a measured layout.',
        url: 'https://link.springer.com/article/10.1007/s11837-013-0719-8',
      }),
      Object.freeze({
        label: 'Honaker / NETL 2020 coal-to-REE plant (full-plant context; pad intensity is screening, not a surveyed layout)',
        url: 'https://www.netl.doe.gov/sites/default/files/2020-10/20VPRREE_Honaker_2.pdf',
      }),
    ]),
  }),
  bioforge: Object.freeze({
    id: 'bioforge',
    label: PROCESS_LABELS.bioforge,
    basis: 'kgPerHour',
    intensity: 5.4,
    unitLabel: 'm²/(kg gluconic/h)',
    range: Object.freeze([3, 12]),
    floorM2: 40,
    quality: 'screening',
    evidence: Object.freeze([
      Object.freeze({
        label: 'Screening Bioforge pad 5.4 m²/(kg gluconic/h) from 500,000 sq ft building / EA 75 kta ≈ 5.4; range 3–12. The 34-acre parcel is not this intensity. Not a plot survey.',
        url: 'https://www.adm.com/en-us/news/news-releases/2024/4/solugen-breaks-ground-on-bioforge-marshall-facility-bolstering-u-s.--biomanufacturing-capabilities/',
      }),
      Object.freeze({
        label: 'DOE EA-2246 Solugen Inc. Bioforge Marshall Project — 75 kta gluconic nameplate (building area family, not a surveyed layout)',
        url: 'https://www.energy.gov/nepa/doeea-2246-solugen-inc-bioforge-marshall-project-marshall-minnesota',
      }),
    ]),
  }),
  battery: Object.freeze({
    id: 'battery',
    label: PROCESS_LABELS.battery,
    // ~0.02 acre/MWh ≈ 81 m²/MWh (Convergent planning rule of thumb).
    basis: 'mwh',
    intensity: 81.0,
    unitLabel: 'm²/MWh',
    range: Object.freeze([40.0, 120.0]),
    floorM2: 20,
    quality: 'cited',
    evidence: Object.freeze([
      Object.freeze({
        label: 'Convergent ~0.02 acre/MWh BESS planning rule (~81 m²/MWh)',
        url: 'https://terraprosolutions.com/battery-storage-land-requirements-what-developers-and-landowners-must-know/',
      }),
    ]),
  }),
  'material-buffer': Object.freeze({
    id: 'material-buffer',
    label: PROCESS_LABELS['material-buffer'],
    // Screening pad+dike band ~0.5–2 m²/m³ water-eq; mid 1.0 m²/t capacity.
    basis: 'capacityTonnes',
    intensity: 1.0,
    unitLabel: 'm²/t capacity',
    range: Object.freeze([0.5, 2.0]),
    floorM2: 9,
    quality: 'screening',
    evidence: Object.freeze([
      Object.freeze({
        label: 'Screening tank-farm pad+dike ~0.5–2 m²/m³ (API/NFPA spacing order); use 1.0 m²/t capacity — not a surveyed plot',
        url: 'https://www.epa.gov/sites/default/files/2014-03/documents/uspguide.pdf',
      }),
    ]),
  }),
  'intake-pump': Object.freeze({
    id: 'intake-pump',
    label: PROCESS_LABELS['intake-pump'],
    // Screening pump skid + manifold pad; not a surveyed plot.
    basis: 'capacityM3Day',
    intensity: 0.15,
    unitLabel: 'm²/(m³/day)',
    range: Object.freeze([0.05, 0.4]),
    floorM2: 6,
    quality: 'screening',
    evidence: Object.freeze([
      Object.freeze({
        label: 'Screening open-intake / transfer pump skid pad ~0.05–0.4 m²/(m³/day); floor 6 m² — not a surveyed plot',
        url: 'https://www.matche.com/equipcost/PumpCentr.html',
      }),
    ]),
  }),
  'gas-blower': Object.freeze({
    id: 'gas-blower',
    label: PROCESS_LABELS['gas-blower'],
    basis: 'capacityNm3Day',
    intensity: 0.002,
    unitLabel: 'm²/(Nm³/day)',
    range: Object.freeze([0.0005, 0.01]),
    floorM2: 6,
    quality: 'screening',
    evidence: Object.freeze([
      Object.freeze({
        label: 'Screening process fan / blower pad ~0.0005–0.01 m²/(Nm³/day); floor 6 m² — not a surveyed plot',
        url: 'https://doi.org/10.1016/j.joule.2018.05.006',
      }),
    ]),
  }),
});

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function finiteNumber(value, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function mountingSpec(key) {
  return MOUNTING[key] || MOUNTING.fixed;
}

function resolveMounting(opts = {}) {
  return mountingSpec(opts.mounting || opts.mountingType);
}

function winterNoonElevationDeg(latitude) {
  const lat = finiteNumber(latitude, 0);
  const winterDeclination = lat >= 0 ? -AXIAL_OBLIQUITY_DEG : AXIAL_OBLIQUITY_DEG;
  return Math.max(6, 90 - Math.abs(lat - winterDeclination));
}

function latitudeSpacingMultiplier(latitude, sensitivity) {
  const absLat = Math.abs(finiteNumber(latitude, 0));
  return clamp(1 + sensitivity * (absLat / 45 - 0.5), SPACING_MIN, SPACING_MAX);
}

function winterNoonSpacingMultiplier(latitude, sensitivity) {
  const elevation = winterNoonElevationDeg(latitude);
  const sunAngleRatio = REFERENCE_WINTER_NOON_ELEVATION_DEG / elevation;
  return clamp(sunAngleRatio ** sensitivity, SPACING_MIN, SPACING_MAX);
}

function layoutSpacingMultiplier(latitude, opts = {}) {
  if (!Number.isFinite(Number(latitude))) return 1;
  const mounting = resolveMounting(opts);
  const sensitivity = finiteNumber(
    opts.spacingLatitudeSensitivity,
    mounting.spacingLatitudeSensitivity
  );
  const model = opts.gcrModel || 'latitude';
  if (model === 'winter-noon') return winterNoonSpacingMultiplier(latitude, sensitivity);
  return latitudeSpacingMultiplier(latitude, sensitivity);
}

function groundCoverageRatio(opts = {}) {
  const mounting = resolveMounting(opts);
  const baseGcr = clamp(
    finiteNumber(opts.baseGcr, mounting.baseGcr),
    GCR_MIN,
    GCR_MAX
  );
  const multiplier = layoutSpacingMultiplier(opts.latitude, {
    mounting: mounting.id,
    gcrModel: opts.gcrModel,
    spacingLatitudeSensitivity: opts.spacingLatitudeSensitivity,
  });
  const gcr = clamp(baseGcr / multiplier, GCR_MIN, GCR_MAX);
  return { baseGcr, gcr, layoutSpacingMultiplier: multiplier, mounting };
}

function panelAreaM2(solarKWp, panelEfficiency) {
  const kwp = Math.max(0, finiteNumber(solarKWp));
  const efficiency = Math.max(0.1, finiteNumber(panelEfficiency, DEFAULT_PANEL_EFFICIENCY));
  const systemSizeMW = kwp / 1000;
  return systemSizeMW * 1e6 / ((efficiency / 100) * 1000);
}

function estimateSolar(solarKWp, opts = {}) {
  const efficiency = Math.max(
    0.1,
    finiteNumber(opts.panelEfficiency, DEFAULT_PANEL_EFFICIENCY)
  );
  const coverage = groundCoverageRatio(opts);
  const area = panelAreaM2(solarKWp, efficiency);
  const landArea = coverage.gcr > 0 ? area / coverage.gcr : 0;
  return {
    panelAreaM2: area,
    gcr: coverage.gcr,
    baseGcr: coverage.baseGcr,
    layoutSpacingMultiplier: coverage.layoutSpacingMultiplier,
    landAreaM2: landArea,
    acres: landArea / SQM_PER_ACRE,
    ha: landArea / SQM_PER_HA,
    mounting: coverage.mounting.id,
    panelEfficiency: efficiency,
    quality: 'cited',
    evidence: SOLAR_EVIDENCE,
  };
}

function estimateSolarLandHa(solarKWp, opts = {}) {
  return estimateSolar(solarKWp, opts).ha;
}

function activityOf(solved, id) {
  return Math.max(0, finiteNumber(solved?.nodes?.[id]?.activity));
}

function consumedElectricityKWh(solved, id) {
  return finiteNumber(solved?.nodes?.[id]?.consumed?.electricity?.kWh, NaN);
}

function installedSolarKWp(site, graph) {
  const fromSite = finiteNumber(site?.solarKWp);
  if (fromSite > 0) return fromSite;
  return (graph?.nodes || [])
    .filter(node => node.unit === 'solar-pv')
    .reduce((sum, node) => sum + Math.max(0, finiteNumber(node.params?.capacityKW)), 0);
}

function intensitySpec(unit) {
  return PROCESS_INTENSITIES[unit] || null;
}

function padAreaFromIntensity(spec, driver) {
  const value = Math.max(0, finiteNumber(driver));
  if (!(value > 0) || !spec) return 0;
  const area = value * finiteNumber(spec.intensity);
  const floor = Math.max(0, finiteNumber(spec.floorM2));
  return Math.max(floor, area);
}

function padElectrolyzer(node, solved) {
  const activity = activityOf(solved, node.id);
  if (!(activity > 0)) return 0;
  const consumed = consumedElectricityKWh(solved, node.id);
  const sec = finiteNumber(node.params?.secKWhPerKgH2, 52);
  const dailyKWh = Number.isFinite(consumed) && consumed > 0 ? consumed : activity * sec;
  return padAreaFromIntensity(intensitySpec('electrolyzer'), dailyKWh / 24);
}

// Annual tCO2 from daily kg activity.
function padDac(node, solved, periodDays) {
  return padAreaFromIntensity(intensitySpec(node.unit), activityOf(solved, node.id) * periodDays / 1000);
}

// Pad sized from solved daily activity; `divisor` converts it to the spec basis
// (24: kg/d -> kg/h, 1000: kg/d -> t/d, 1: m³/d).
function padFromActivity(unit, divisor) {
  const spec = intensitySpec(unit);
  return (node, solved) => padAreaFromIntensity(spec, activityOf(solved, node.id) / divisor);
}

// Pad sized from installed capacity (m³/d for pumps, Nm³/d for blowers).
function padFromCapacity(unit) {
  const spec = intensitySpec(unit);
  return node => padAreaFromIntensity(spec, node.capacity);
}

function padBatteryKWh(batteryKWh) {
  return padAreaFromIntensity(intensitySpec('battery'), batteryKWh / 1000);
}

function padBuffer(node) {
  const kg = finiteNumber(node.params?.capacityKg ?? node.capacity);
  return padAreaFromIntensity(intensitySpec('material-buffer'), kg / 1000);
}

const PER_HOUR_UNITS = [
  'sabatier', 'methanol', 'urea', 'mto', 'ft-liquids', 'mg-si', 'polysilicon', 'pv-module',
  'float-glass', 'cement', 'lime-kiln', 'copper-ew', 'hydrogen-dri', 'pellet-plant', 'titanium-kroll',
  'soda-ash-carbonation', 'co2-carbon', 'magnesium-smelter', 'ticl4-chlorination',
  'acetic-acid', 'vam', 'eva-film',
  'pe-polymerization', 'mtp', 'pp-polymerization', 'vcm-pvc', 'ethylene-hydration', 'meg-plant', 'mta-px', 'pta-oxidation', 'pet-polycondensation',
  'bayer-alumina', 'aluminium-smelter', 'iac-leach', 'ree-chromatography', 'ree-sx', 'bioforge',
];

const PROCESS_PADS = Object.freeze({
  electrolyzer: padElectrolyzer,
  dac: padDac,
  'dac-solid': padDac,
  'dac-liquid': padDac,
  'dac-electroswing': padDac,
  ...Object.fromEntries(PER_HOUR_UNITS.map(unit => [unit, padFromActivity(unit, 24)])),
  ...Object.fromEntries(['swro', 'med', 'msf', 'desal'].map(unit => [unit, padFromActivity(unit, 1)])),
  ...Object.fromEntries(['brine-minerals', 'asu', 'ammonia'].map(unit => [unit, padFromActivity(unit, 1000)])),
  'material-buffer': padBuffer,
  'intake-pump': padFromCapacity('intake-pump'),
  'gas-blower': padFromCapacity('gas-blower'),
});

// Every unit with a pad (and 'battery') has an intensity spec.
function processRecord(node, areaM2) {
  const spec = intensitySpec(node.unit);
  return {
    id: node.id,
    label: node.label || spec.label,
    unit: node.unit,
    areaM2,
    quality: spec.quality,
    evidence: spec.evidence,
    intensity: {
      value: spec.intensity,
      unitLabel: spec.unitLabel,
      range: [...spec.range],
      basis: spec.basis,
    },
  };
}

function processPads({ graph, solved, site, params = {} } = {}) {
  const periodDays = Math.max(1, finiteNumber(params.periodDays, 365));
  const processes = [];
  for (const node of graph?.nodes || []) {
    const areaFn = PROCESS_PADS[node.unit];
    if (!areaFn) continue;
    const areaM2 = areaFn(node, solved, periodDays);
    if (!(areaM2 > 0)) continue;
    processes.push(processRecord(node, areaM2));
  }

  const siteBatteryKWh = finiteNumber(site?.storage?.batteryKWh);
  if (siteBatteryKWh > 0) {
    processes.push(processRecord({ id: 'site-battery', unit: 'battery' }, padBatteryKWh(siteBatteryKWh)));
  } else {
    for (const node of graph?.nodes || []) {
      if (node.unit !== 'battery') continue;
      const areaM2 = padBatteryKWh(activityOf(solved, node.id));
      if (!(areaM2 > 0)) continue;
      processes.push(processRecord(node, areaM2));
    }
  }

  processes.sort((left, right) => right.areaM2 - left.areaM2 || String(left.id).localeCompare(String(right.id)));
  return processes;
}

function solarAssumptions(solar, opts) {
  const mounting = mountingSpec(solar.mounting);
  const model = opts.gcrModel || 'latitude';
  const assumptions = [
    `Panel efficiency ${solar.panelEfficiency}% (screening default unless overridden).`,
    `${mounting.label} base GCR ${solar.baseGcr}; land = panel area / GCR (NREL SAM / Ong et al.).`,
    'Panel area m² = (kWp / 1000) × 1e6 / ((η / 100) × 1000).',
  ];
  if (model === 'winter-noon') {
    assumptions.push(
      'Location-aware GCR uses winter-noon elevation: elevation = max(6, 90 − |lat − winter declination ±23.44°|); '
      + `spacing = clamp((${REFERENCE_WINTER_NOON_ELEVATION_DEG} / elevation)^k, ${SPACING_MIN}, ${SPACING_MAX}); `
      + `GCR = clamp(baseGCR / spacing, ${GCR_MIN}, ${GCR_MAX}).`
    );
  } else {
    assumptions.push(
      `Location-aware GCR: layoutSpacingMultiplier = clamp(1 + k × (|lat| / 45 − 0.5), ${SPACING_MIN}, ${SPACING_MAX}) `
      + `with k = ${mounting.spacingLatitudeSensitivity} for ${mounting.label}; `
      + `GCR = clamp(baseGCR / multiplier, ${GCR_MIN}, ${GCR_MAX}).`
    );
  }
  if (!Number.isFinite(Number(opts.latitude))) {
    assumptions.push('No site latitude: spacing multiplier = 1 (unadjusted base GCR).');
  }
  return assumptions;
}

function intensityAssumptionLine(spec) {
  if (!spec) return '';
  const range = spec.range ? ` (range ${spec.range[0]}–${spec.range[1]})` : '';
  return `${spec.label}: ${spec.intensity} ${spec.unitLabel}${range}, quality=${spec.quality}.`;
}

function estimateFootprint({ site, graph, solved, params = {} } = {}) {
  const options = {
    ...site?.footprint,
    ...params,
    latitude: params.latitude ?? site?.latitude,
    longitude: params.longitude ?? site?.longitude,
    panelEfficiency: params.panelEfficiency ?? site?.footprint?.panelEfficiency,
    mounting: params.mounting ?? site?.footprint?.mounting ?? params.mountingType,
    baseGcr: params.baseGcr ?? site?.footprint?.baseGcr,
    gcrModel: params.gcrModel ?? site?.footprint?.gcrModel,
    periodDays: params.periodDays ?? site?.footprint?.periodDays,
  };
  const solarKWp = installedSolarKWp(site, graph);
  const solar = estimateSolar(solarKWp, options);
  const processes = processPads({ graph, solved, site, params: options });
  const processAreaM2 = processes.reduce((sum, item) => sum + item.areaM2, 0);
  const totalAreaM2 = solar.landAreaM2 + processAreaM2;
  const assumptions = [
    ...solarAssumptions(solar, options),
    'Process pads use cited or screening intensities × solved activity — not surveyed equipment layouts.',
  ];
  const usedUnits = [...new Set(processes.map(item => item.unit))];
  for (const unit of usedUnits) {
    const line = intensityAssumptionLine(intensitySpec(unit));
    if (line) assumptions.push(line);
  }
  if (processes.length) {
    assumptions.push(
      `Active process pads: ${processes.map(item => `${item.label} ${Math.round(item.areaM2)} m²`).join('; ')}.`
    );
  }
  return {
    solar,
    processes,
    processAreaM2,
    totalAreaM2,
    totalAcres: totalAreaM2 / SQM_PER_ACRE,
    totalHa: totalAreaM2 / SQM_PER_HA,
    assumptions,
  };
}

return {
  SQM_PER_ACRE,
  SQM_PER_HA,
  PROCESS_INTENSITIES,
  layoutSpacingMultiplier,
  groundCoverageRatio,
  estimateSolar,
  estimateSolarLandHa,
  estimateFootprint,
};
});
