(function exposeTeaScreening(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.TeaScreening = api;
})(globalThis, () => {
// Screening TEA intensities, offtake caps, and price bands for Foundry cash gates.
// Mid of a cited band + note. Never bankable quotes; do not invent contracts.
//
// CAPEX formula (packs): installedCapex = capexIntensity × capacity
//   × (capacity / refCapacity)^(scaleExponent − 1)  when scaleExponent and refCapacity are set;
//   otherwise installedCapex = capexIntensity × capacity (exponent omitted).
// Regional CAPEX× (capexMultiplierByRegion): screening labor/construction/EPC location
// factor vs US Gulf-ish 1.0. bindCapexPack({ region }) uses
//   capexIntensity_region = pack.capexIntensity × multiplier[region]
//   (unmapped `default` omitted → 1). solar-pv may instead use a cited regional TIC
// overlay in solarCapexByRegion (IRENA solar module/BOS spread is wider than process-plant
// labor — do not stack that overlay with the damped multiplier).
// Binders expose intensity as capexRate so evaluateEconomics uses rate × node.capacity,
// except solar-pv which precomputes installedCapex because kWp is not electricity-source capacity.
// Demand caps are regional offtake ceilings keyed by demandByRegion (me-levant default),
// not plant contracts. Fuels/chemicals outside a cited regional series copy me-levant
// only with inherit:'me-levant' plus a note — never a silent copy. bindSale(key, { region })
// / getDemandForRegion(region) map SITE_PRESETS.region strings onto those tables.
// Optional screening freight $/kg (`freightBands` / `getFreight(id)`): bindSale / bindCost
// extra.freight attaches a cited transport adder. Default binds stay plant-gate
// (freightUsdPerKg absent). bindCost keeps unitCost as material; economics adds
// freightUsdPerKg into purchases and breakdown.freight. bindSale nets seller-paid
// freight from unitPrice (gateUnitPrice keeps the plant-gate). Screening FOB vs
// landed — not a routing/GIS model and not a carrier contract.

function row(value, unit, quality, source, note, evidence) {
  return { value, unit, quality, source, note, evidence };
}

const USGS_LI = 'https://pubs.usgs.gov/periodicals/mcs2025/mcs2025-lithium.pdf';
const USGS_LI_2026 = 'https://pubs.usgs.gov/periodicals/mcs2026/mcs2026-lithium.pdf';
const USGS_BR = 'https://pubs.usgs.gov/periodicals/mcs2024/mcs2024-bromine.pdf';
const USGS_BR_2026 = 'https://pubs.usgs.gov/periodicals/mcs2026/mcs2026-bromine.pdf';
const USGS_K = 'https://pubs.usgs.gov/periodicals/mcs2024/mcs2024-potash.pdf';
const USGS_K_2026 = 'https://pubs.usgs.gov/periodicals/mcs2026/mcs2026-potash.pdf';
const USGS_SALT = 'https://pubs.usgs.gov/periodicals/mcs2025/mcs2025-salt.pdf';
const USGS_SALT_2026 = 'https://pubs.usgs.gov/periodicals/mcs2026/mcs2026-salt.pdf';
const USGS_GYP = 'https://pubs.usgs.gov/periodicals/mcs2025/mcs2025-gypsum.pdf';
const USGS_GYP_2026 = 'https://pubs.usgs.gov/periodicals/mcs2026/mcs2026-gypsum.pdf';
const USGS_MG = 'https://pubs.usgs.gov/periodicals/mcs2025/mcs2025-magnesium-compounds.pdf';
const USGS_MG_2026 = 'https://pubs.usgs.gov/periodicals/mcs2026/mcs2026-magnesium-compounds.pdf';
const USGS_SI = 'https://pubs.usgs.gov/periodicals/mcs2025/mcs2025-silicon.pdf';
const USGS_AL = 'https://pubs.usgs.gov/periodicals/mcs2025/mcs2025-aluminum.pdf';
const USGS_BAUXITE = 'https://pubs.usgs.gov/periodicals/mcs2025/mcs2025-bauxite-alumina.pdf';
const IAI_ALUMINA_ENERGY = 'https://international-aluminium.org/statistics/metallurgical-alumina-refining-energy-intensity/';
const USGS_SILICA = 'https://www.usgs.gov/centers/national-minerals-information-center/silica-statistics-and-information';
const USGS_SODA_ASH = 'https://pubs.usgs.gov/periodicals/mcs2026/mcs2026-soda-ash.pdf';
const USGS_SAND_IND = 'https://pubs.usgs.gov/periodicals/mcs2026/mcs2026-sand-industrial.pdf';
const USGS_STONE = 'https://pubs.usgs.gov/periodicals/mcs2026/mcs2026-stone-crushed.pdf';
const LC3_INDIA_2016 = 'https://lc3.ch/wp-content/uploads/2023/03/An-economic-analysis-of-the-production-of-limestone-calcined-clay-cement-in-India-2016.pdf';
const USGS_CEMENT = 'https://pubs.usgs.gov/periodicals/mcs2026/mcs2026-cement.pdf';
const USGS_LIME = 'https://pubs.usgs.gov/periodicals/mcs2026/mcs2026-lime.pdf';
const EU_LIME_BENCHMARK = 'https://climate.ec.europa.eu/system/files/2016-11/bm_study-lime_en.pdf';
const USGS_COPPER = 'https://pubs.usgs.gov/periodicals/mcs2026/mcs2026-copper.pdf';
const SANTA_CRUZ_PFS_2026 = 'https://www.sec.gov/Archives/edgar/data/1879016/000110465926109810/tm2625798d1_ex99-1.htm';
const MARIMACA_DFS_2025 = 'https://marimaca.com/wp-content/uploads/2026/07/25-10-09-Marimaca-Oxide-Deposit-NI-43-101-Technical-Report-Feasibility-Study_FINAL.pdf';
const EL_PILAR_FS_2022 = 'https://www.sec.gov/Archives/edgar/data/1001838/000155837022002995/scco-20211231ex9692df9bd.pdf';
const GUNNISON_PEA_2024 = 'https://minedocs.com/27/Gunnison-PEA-11012024.pdf';
const CU_EW_SEC_PRACTICE = 'https://pressbooks.bccampus.ca/hydrometallurgy/chapter/copper-electrowinning-practice/';
const IPCC_CEMENT_CO2 = 'https://www.ipcc-nggip.iges.or.jp/public/2006gl/pdf/3_Volume3/V3_2_Ch2_Mineral_Industry.pdf';
const IEA_CEMENT_ARCHIVE = 'https://web.archive.org/web/20230528230323/https://www.iea.org/reports/cement';
const ECRA_CEMENT_2022 = 'https://api.ecra-online.org/fileadmin/files/tp/ECRA_Technology_Papers_2022.pdf';
const IEA_ETSAP_CEMENT = 'https://iea-etsap.org/E-TechDS/PDF/I03_cement_June_2010_GS-gct.pdf';
const CEMENT_CAPEX_BENCH = 'https://www.cementequipment.org/cement-technical-package/package-tools/76038938-capex-of-cement-companies/';
const CEMEX_SOLID_TIC = 'https://mb.com.ph/2022/02/12/solid-cement-to-pursue-323-m-expansion/';
const SAMARKAND_CEMENT_TIC = 'https://www.globalcement.com/news/item/16382-china-energy-international-group-samarkand-cement-installs-kiln-at-upcoming-samarkand-cement-plant';
const DUGONG_CEMENT_TIC = 'https://www.globalcement.com/news/11756-dugong-cimentos-announces-upcoming-1-8mt-yr-integrated-cement-plant-in-mozambique';
const GFE_FLOAT_LCA = 'https://glassforeurope.com/wp-content/uploads/2018/04/Life-Cycle-Assessment.pdf';
const BURROWS_PV_GLASS = 'https://doi.org/10.1016/j.solmat.2014.09.028';
const DOE_AL = 'https://www.energy.gov/sites/prod/files/2013/11/f4/al_roadmap.pdf';
const MDPI_MGSI = 'https://www.mdpi.com/1996-1073/19/9/2023';
const NREL_SOLAR_2025 = 'https://www.nrel.gov/docs/';
const REW_POLYSI = 'https://www.renewableenergyworld.com/solar/advancements-in-the-commercial-production-of-polysilicon/';
const FRAUNHOFER_POLYSI = 'https://www.ise.fraunhofer.de/content/dam/ise/en/documents/publications/studies/25_en_ISE_Report_Analysis-of-the-Electricity-Consumption-for-the-Production-of-Electronic-Grade-Polysilicon.pdf';
const FRAUNHOFER_PV_REPORT = 'https://www.ise.fraunhofer.de/content/dam/ise/de/documents/publications/studies/Photovoltaics-Report.pdf';
const USGS_AG = 'https://pubs.usgs.gov/periodicals/mcs2026/mcs2026-silver.pdf';
const USGS_IRON_ORE = 'https://pubs.usgs.gov/periodicals/mcs2025/mcs2025-iron-ore.pdf';
const SR_SAGUENAY_PFS_RELEASE = 'https://www.stockwatch.com/News/Item/Z-C!SR-3523298/C/SR?fmt=orig';
const SR_SAGUENAY_PFS_NEWS = 'https://thedeepdive.ca/strategic-resources-reports-npv8-of-us957-million-for-iron-pellet-project/';
const ISIJ_PELLET_ENERGY = 'https://www.jstage.jst.go.jp/article/isijinternational/54/3/54_596/_html/-char/en';
const USGS_STEEL = 'https://pubs.usgs.gov/periodicals/mcs2025/mcs2025-iron-steel.pdf';
const USGS_TI = 'https://pubs.usgs.gov/periodicals/mcs2025/mcs2025-titanium.pdf';
const USGS_TI_2026 = 'https://pubs.usgs.gov/periodicals/mcs2026/mcs2026-titanium.pdf';
const SMM_TI_NOV_2025 = 'https://news.metal.com/newscontent/103651011/November-Titanium-Market-Review:-Sustained-Pressure-Amid-Broad-Based-Demand-Weakness-[SMM-Analysis]';
const USGS_MG_METAL = 'https://pubs.usgs.gov/periodicals/mcs2025/mcs2025-magnesium-metal.pdf';
const USGS_MG_METAL_2026 = 'https://pubs.usgs.gov/periodicals/mcs2026/mcs2026-magnesium-metal.pdf';
const USGS_TI_MINERALS_2026 = 'https://pubs.usgs.gov/periodicals/mcs2026/mcs2026-titanium-minerals.pdf';
// Review on electrolytic processes for magnesium metal production, Mater. Trans. 66(7), 2025.
const MG_ELECTROLYSIS_REVIEW = 'https://www.jstage.jst.go.jp/article/matertrans/66/7/66_MT-MB2024014/_html/-char/en';
// Telgerafchi et al. 2023, Front. Chem. 11:1192202 (cites the Rutherford et al. 2021 20 kt/y TEA).
const TELGERAFCHI_MG_2023 = 'https://doi.org/10.3389/fchem.2023.1192202';
const SMM_CALCINED_COKE = 'https://news.metal.com/newscontent/103281656-supply-demand-imbalance-analysis-of-calcined-coke-market-trends-smm-aluminum-industry-conference';
const PRM_CALCINED_COKE = 'https://prmelements.io/calcined-petcoke-cpc-market-overview-2021-2025/';
const NREL_DLE = 'https://doi.org/10.2172/1782801';
const NREL_ATB_DOI = 'https://doi.org/10.25984/2377191';
const DOE_H2 = 'https://www.energy.gov/eere/fuelcells/hydrogen-production-electrolysis';
const NREL_PEM = 'https://www.nrel.gov/docs/fy24osti/87625.pdf';
const IEA_NH3 = 'https://www.iea.org/reports/ammonia-technology-roadmap';
const USGS_N = 'https://pubs.usgs.gov/periodicals/mcs2025/mcs2025-nitrogen.pdf';
const USGS_N_2026 = 'https://pubs.usgs.gov/periodicals/mcs2026/mcs2026-nitrogen.pdf';
const WB_PINK_JAN_2026 = 'https://thedocs.worldbank.org/en/doc/18675f1d1639c7a34d463f59263ba0a2-0050012025/related/CMO-Pink-Sheet-January-2026.pdf';
const EIA_ULSD_NYH = 'https://fred.stlouisfed.org/series/ADFUELNYH';
const METHANEX_Q4_2025 = 'https://www.methanex.com/wp-content/uploads/Q4-2025.pdf';
const WB_PINK = 'https://www.worldbank.org/en/research/commodity-markets';
const IEA_H2 = 'https://www.iea.org/reports/global-hydrogen-review-2024';
const IEA_DAC = 'https://www.iea.org/reports/direct-air-capture-2022/executive-summary';
const IEA_CO2_USE = 'https://www.iea.org/reports/putting-co2-to-use';
const NASEM_DAC = 'https://doi.org/10.17226/25259';
const EIA_HH = 'https://www.eia.gov/dnav/ng/hist/rngwhhdm.htm';
const GHAFFOUR_2013 = 'https://doi.org/10.1016/j.desal.2013.08.011';
const VOUTCHKOV_2018 = 'https://doi.org/10.1016/j.desal.2017.10.033';
const THEMA_2019 = 'https://doi.org/10.1016/j.rser.2019.06.030';
const IRENA_MEOH = 'https://www.irena.org/publications/2021/Jan/Innovation-Outlook-Renewable-Methanol';
const CHEN_MTO_2022 = 'https://doi.org/10.1016/j.jtice.2021.07.039';
const ARGUS_ETHYLENE = 'https://www.argusmedia.com/-/media/project/argusmedia/mainsite/english/documents-and-files/sample-reports/argus-ethylene-and-derivatives.pdf';
const IEA_ETHYLENE = 'https://www.iea.org/data-and-statistics/charts/annual-ethylene-capacitydemand-growth-and-regional-price-developments-2015-2020';
const SINOPEC_MTO_YOKOGAWA = 'https://www.yokogawa.com/library/resources/references/stable-operation-and-proactive-maintenance-realized-at-new-coal-chemical-plant-in-china/';
const IEA_H2_FUTURE = 'https://www.iea.org/reports/the-future-of-hydrogen';
const IEA_H2_FUTURE_ANNEX = 'https://iea.blob.core.windows.net/assets/29b027e5-fefc-47df-aed0-456b1bb38844/IEA-The-Future-of-Hydrogen-Assumptions-Annex_CORR.pdf';
const EIA_DIESEL = 'https://www.eia.gov/petroleum/gasdiesel/';
const CME_NAPHTHA = 'https://www.cmegroup.com/markets/energy/refined-products/japan-cf-naphtha-platts-swap.html';
const TE_NAPHTHA = 'https://tradingeconomics.com/commodity/naphtha';
const IPCC_FUEL_NCV = 'https://www.ipcc-nggip.iges.or.jp/public/2006gl/pdf/2_Volume2/V2_1_Ch1_Introduction.pdf';
const IEA_ELEC = 'https://www.iea.org/reports/electricity-2024';
const IEA_ELEC_2026 = 'https://www.iea.org/reports/electricity-2026';
const EIA_EPA = 'https://www.eia.gov/electricity/annual/';
const TT_GCMI = 'https://publications.turnerandtownsend.com/global-construction-market-intelligence-2026/methodology';
const IRENA_COSTS_2023 = 'https://www.irena.org/Publications/2024/Sep/Renewable-Power-Generation-Costs-in-2023';
const IRENA_COSTS_2024 = 'https://www.irena.org/Publications/2025/Jun/Renewable-Power-Generation-Costs-in-2024';
const IRENA_COSTS_2025 = 'https://www.irena.org/-/media/Files/IRENA/Agency/Publication/2026/Jul/IRENA_TEC_RPGC_in_2025_2026.pdf';
const WB_ICP = 'https://www.worldbank.org/en/programs/icp/brief/ICP2021';
const UNCTAD_TRANSPORT = 'https://unctad.org/publication/trade-and-transport-dataset';
const WB_FREIGHT_LOGISTICS = 'https://documents1.worldbank.org/curated/en/620801468168857019/pdf/558370PUB0cost1C0disclosed071221101.pdf';
const LINDE_LOX_TANKER = 'https://static.prd.echannel.linde.com/wcsstore/SE_REN_Industrial_Gas_Store/pdf/Prislista_Flytande_gaser_Industri_2024_01.pdf';
const DEFAULT_DEMAND_REGION_ID = 'me-levant';
const DEMAND_REGION_LABELS = {
  'me-levant': 'Dead Sea / Levant screening offtake (Red Sea and Arabian Sea inherit). Not a plant offtake contract.',
  gulf: 'Gulf screening offtake. Mineral ceilings use USGS MCS Gulf/Oman/Saudi production or non-producer proxies, not Dead Sea tables. Fuels/chemicals without a cited Gulf series inherit me-levant (inherit:me-levant on those rows). Not a DEWA/EWEC/KAHRAMAA contract.',
  'chile-atacama': 'Atacama / Chile screening offtake. Lithium ceiling reflects USGS Chile mine-production order (supply-side, not a contract) — not a silent ME Li cap. Other minerals and fuels/chemicals inherit me-levant (inherit:me-levant on those rows). Not a plant offtake contract.',
  australia: 'Australia screening offtake. Mineral ceilings use USGS MCS Australia production/trade proxies (Li is hard-rock spodumene, not a Lake Mackay brine offtake). Fuels/chemicals without a cited Australia series inherit me-levant (inherit:me-levant on those rows). Not a plant offtake contract.',
  europe: 'Europe screening offtake. Mineral ceilings use USGS MCS Europe production/trade proxies (Portugal Li, Germany/Spain potash, etc.). Fuels/chemicals without a cited Europe series inherit me-levant (inherit:me-levant on those rows). Not a plant offtake contract.',
  india: 'India screening offtake. Mineral ceilings use USGS MCS India production/trade proxies. Fuels/chemicals without a cited India series inherit me-levant (inherit:me-levant on those rows). Not a plant offtake contract.',
  texas: 'Texas / US Gulf screening offtake. US West / California (Imperial Valley geothermal) inherits this US table. Mineral ceilings use USGS MCS US production/trade proxies (Arkansas Br, US salt/gypsum; US Li withheld). Fuels/chemicals without a cited US series inherit me-levant (inherit:me-levant on those rows). Not a plant offtake contract.',
  'southern-africa': 'Southern Africa screening offtake. Mineral ceilings use USGS MCS non-producer / Namibia-removed Li proxies, not Dead Sea tables. Fuels/chemicals without a cited regional series inherit me-levant (inherit:me-levant on those rows). Not a plant offtake contract.',
  'asia-china': 'China / Asia screening offtake (Tibet / Zabuye and Qinghai / Qaidam). Mineral ceilings use USGS MCS China production proxies, not Dead Sea tables. Fuels/chemicals without a cited China series inherit me-levant (inherit:me-levant on those rows). Not a plant offtake contract and not a silent ME-Levant inherit.',
  default: 'Default screening offtake for unmapped site.region. Copies Dead Sea / Middle East tables with inherit:me-levant on every row. Not a plant offtake contract.',
};
const DEMAND_REGION = DEMAND_REGION_LABELS[DEFAULT_DEMAND_REGION_ID];
const EDITOR_DEMAND_DEFAULT = 1e6; // kg/y screening editor seed; not unlimited offtake
// SITE_PRESETS.region / site-search Dead Sea 'Levant' → demandByRegion id. Unknown → default.
const REGION_STRING_TO_ID = {
  Levant: 'me-levant',
  Gulf: 'gulf',
  'Red Sea': 'me-levant',
  'Arabian Sea': 'me-levant',
  'Atacama/Chile': 'chile-atacama',
  'Bolivia / Uyuni': 'chile-atacama',
  'China / Qaidam': 'asia-china',
  Australia: 'australia',
  India: 'india',
  'Texas/US Gulf': 'texas',
  // Marshall Bioforge alias: Texas/US industrial power $0.06/kWh and CAPEX× 1.0.
  // Not an Xcel tariff and not a Minnesota location factor. Do not add a Midwest power row or CAPEX×.
  'US Midwest': 'texas',
  'US West / California': 'texas',
  'US West / Utah': 'default',
  'US West / Nevada': 'texas',
  'Argentina / Puna': 'chile-atacama',
  'Argentina / Patagonia': 'chile-atacama',
  'China / Tibet': 'asia-china',
  'Mexico / Baja': 'default',
  'Mexico / Sonora': 'default',
  Peru: 'chile-atacama',
  'North Africa': 'default',
  'Southern Africa': 'southern-africa',
  Europe: 'europe',
};

const prices = {
  hydrogen: row(
    2.00, '$/kg', 'screening', 'industrial/grey–blue H2 market price',
    'Sale at the same screening industrial/grey–blue blend H₂ price the cases pay for purchased hydrogen-feed ($2.00/kg), so make-vs-buy compares like with like. Not a green premium and not a DOE $1/kg goal.',
    [{ label: 'IEA Global Hydrogen Review 2024 (industrial/grey–blue H₂ family; screening $2.00/kg)', url: IEA_H2 }]
  ),
  lithium: row(
    9, '$/kg', 'cited', 'USGS MCS 2026 lithium',
    'USGS MCS 2026: battery-grade Li₂CO₃ annual average $9,000/t in 2025 (2024: $11,800/t; spot c.i.f. China rose from ~$9,300/t in the second half). Model product is Li salt / LiCl-like — LCE proxy, not a LiCl contract.',
    [{ label: 'USGS Mineral Commodity Summaries 2026 — Lithium (battery-grade Li₂CO₃ $9,000/t, 2025)', url: USGS_LI_2026 }]
  ),
  bromine: row(
    3.1, '$/kg', 'cited', 'USGS MCS 2024 bromine',
    'USGS MCS 2024 bromine import unit value ~$3.10/kg (2023). Screening offtake, not a Br₂ contract.',
    [{ label: 'USGS Mineral Commodity Summaries 2024 — Bromine (import unit value ~$3.10/kg, 2023)', url: USGS_BR }]
  ),
  potash: row(
    0.3475, '$/kg', 'cited', 'World Bank Pink Sheet, 2025 average',
    'World Bank Pink Sheet (January 2026): potassium chloride (muriate of potash), granular spot CFR Brazil, 2025 average $347.5/t of product ($295.1 in 2024, $383.2 in 2023). USGS MCS 2026 puts US MOP at $600/t K₂O f.o.b. mine (≈$366/t of 61% K₂O product). Not a KCl contract.',
    [
      { label: 'World Bank Commodity Price Data (Pink Sheet), January 2026 — potassium chloride $347.5/t, 2025', url: WB_PINK_JAN_2026 },
      { label: 'USGS Mineral Commodity Summaries 2026 — Potash (MOP $600/t K₂O f.o.b. mine, 2025e)', url: USGS_K_2026 },
    ]
  ),
  salt: row(
    0.054, '$/kg', 'cited', 'USGS MCS 2026 salt, rock salt 2025e',
    'USGS MCS 2026: US rock salt average unit value f.o.b. mine $54/t in 2025e ($52.95 in 2024), the bulk grade a solar-salt field competes with for chemical and de-icing use. USGS values US solar salt at $150/t, but that average includes pelleted and packaged salt, so the bulk rock-salt value is used. Not a contract.',
    [{ label: 'USGS Mineral Commodity Summaries 2026 — Salt (rock salt $54/t, solar salt $150/t incl. packaged, 2025e)', url: USGS_SALT_2026 }]
  ),
  gypsum: row(
    0.013, '$/kg', 'cited', 'USGS MCS 2026 gypsum, crude 2025e',
    'USGS MCS 2026: crude gypsum annual average $13/t f.o.b. mine in 2025e ($12 in 2024). Calcined gypsum is $62/t; the brine hub sells crude. Not a wallboard quote.',
    [{ label: 'USGS Mineral Commodity Summaries 2026 — Gypsum (crude $13/t f.o.b. mine, 2025e)', url: USGS_GYP_2026 }]
  ),
  magnesium: row(
    0.08, '$/kg', 'screening', 'brine Mg compound band',
    'Brine Mg compound / MgCl₂·hexahydrate commodity band far below Mg metal; do not use Mg-metal prices. Mid ~$0.08/kg screening.',
    [{ label: 'USGS MCS magnesium compounds (family; brine compound screening mid $0.08/kg — not Mg-metal)', url: USGS_MG }]
  ),
  chlorine: row(
    0.30, '$/kg', 'screening', 'chlorine merchant band',
    'Chlorine ~$0.30/kg screening: Europe ~$0.45–0.50/kg and the US ~$0.59–0.72/kg (Intratec, IMARC 2026), while China, which holds about half the capacity, often prices chlorine near zero because caustic drives production. Chlorine ships poorly, so most is used next to the cell. Not a contract.',
    [{ label: 'Intratec chlorine prices — Europe (CIF Germany) $503/t, US $723/t, April 2026', url: 'https://www.intratec.us/solutions/primary-commodity-prices/commodity/chlorine-prices' },
      { label: 'IMARC chlorine pricing report — Europe $0.45/kg, North America $0.59/kg, March 2026', url: 'https://www.imarcgroup.com/chlorine-pricing-report' }]
  ),
  caustic: row(
    0.45, '$/kg', 'screening', 'NaOH commodity band',
    'NaOH ~$300–600/t commodity band; mid $0.45/kg screening. Not a caustic contract.',
    [{ label: 'NaOH ~$300–600/t commodity band (screening mid $0.45/kg)', url: null }]
  ),
  ammonia: row(
    0.496, '$/kg', 'cited', 'USGS MCS 2026 nitrogen, Gulf Coast 2025e',
    'USGS MCS 2026: average ammonia price f.o.b. US Gulf Coast $450 per short ton in 2025e = $496/t ($440 in 2024, $470 in 2023, $1,070 in 2022; weekly range in 2025 $357–492 through September). Not an offtake quote.',
    [{ label: 'USGS Mineral Commodity Summaries 2026 — Nitrogen (fixed), ammonia $450/short ton f.o.b. Gulf Coast, 2025e', url: USGS_N_2026 }]
  ),
  oxygen: row(
    0.05, '$/kg', 'screening', 'industrial O2',
    'Industrial O₂ screening ~$0.05/kg. Not a merchant-gas contract.',
    [{ label: 'Industrial oxygen screening $0.05/kg', url: null }]
  ),
  co2: row(
    0.05, '$/kg', 'screening', 'industrial CO2 merchant price',
    'Sale at the same screening industrial CO₂ price the cases pay for purchased co2-feed ($0.05/kg, ~$50/t), so make-vs-buy compares like with like. Merchant/industrial CO₂ trades ~$50–130/t delivered; bulk pipeline/EOR CO₂ is cheaper. Not a DAC-removal credit and not a merchant-gas contract.',
    [{ label: 'IEA 2019 Putting CO₂ to Use — ~230 Mt/y CO₂ used; screening merchant price $0.05/kg, not a contract', url: IEA_CO2_USE }]
  ),
  methane: row(
    0.16, '$/kg', 'screening', 'bulk gas at Henry Hub ~$3/MMBtu',
    'Bulk pipeline gas at Henry Hub ~$3/MMBtu → $0.16/kg (HHV 55.5 MJ/kg, 19 kg/MMBtu). This is the bottom rung of the methane price ladder in data/markets.js, where premium buyers (packaged gas, off-grid, RNG, LNG spot) pay more for a small share of the tonnage.',
    [{ label: 'EIA Henry Hub natural gas spot price (monthly)', url: EIA_HH }]
  ),
  methanol: row(
    0.36, '$/kg', 'cited', 'Methanex average realized price, 2025',
    'Methanex, the largest methanol seller (9.5 Mt sold in 2025), reports an average realized price of $361/t for 2025 ($355 in 2024), after contract discounts and across all regions. Spot CFR China ran lower (Argus: ~$300/t in March to ~$260/t in October 2025). Not a plant quote.',
    [{ label: 'Methanex Q4 2025 report — average realized price $361/t for 2025', url: METHANEX_Q4_2025 }]
  ),
  ethylene: row(
    0.8, '$/kg', 'screening', 'commodity ethylene band',
    'Screening mid of recent commodity ethylene ~$0.50–1.10/kg (USGC often lower, Asia/Europe contract higher). Not a contract.',
    [
      { label: 'Argus Ethylene and Derivatives sample (USGC/Asia/Europe prints; screening mid $0.80/kg, not a contract)', url: ARGUS_ETHYLENE },
      { label: 'IEA ethylene regional price family (2015–2020 chart; screening mid, not a contract)', url: IEA_ETHYLENE },
    ]
  ),
  diesel: row(
    0.73, '$/kg', 'cited', 'EIA NY Harbor ULSD spot, 2025 average',
    'EIA: New York Harbor ultra-low-sulfur No. 2 diesel spot, 2025 annual average $2.329/gal ($2.426 in 2024), at ~3.2 kg/gal = $0.73/kg. A wholesale spot price before distribution and tax, which is what a producer is paid. Not a green e-diesel premium and not a contract.',
    [
      { label: 'EIA via FRED — NY Harbor ULSD No. 2 diesel spot, annual ($2.329/gal in 2025)', url: EIA_ULSD_NYH },
      { label: 'EIA gasoline and diesel fuel update', url: EIA_DIESEL },
    ]
  ),
  naphtha: row(
    0.65, '$/kg', 'screening', 'petrochemical naphtha band',
    'Screening mid of naphtha CFR Japan / China ~$520–700/t in 2024 (Platts Japan C&F naphtha family). Sold as steam-cracker feed; FT naphtha is paraffinic. Not a contract.',
    [
      { label: 'CME Japan C&F Naphtha (Platts) swap (price family; screening mid $0.65/kg, not a contract)', url: CME_NAPHTHA },
      { label: 'Trading Economics naphtha (CFR Japan) price history (screening band, not a contract)', url: TE_NAPHTHA },
    ]
  ),
  urea: row(
    0.423, '$/kg', 'cited', 'World Bank Pink Sheet, 2025 average',
    'World Bank Pink Sheet (January 2026): urea, prill spot f.o.b. Middle East, 2025 average $422.7/t ($338.3 in 2024, $358.0 in 2023). Not a contract.',
    [{ label: 'World Bank Commodity Price Data (Pink Sheet), January 2026 — urea $422.7/t, 2025', url: WB_PINK_JAN_2026 }]
  ),
  water: row(
    0.001, '$/kg', 'screening', 'process water',
    'Process-water sale screening $0.001/kg. Not a municipal or concession tariff.',
    [{ label: 'Process water screening $0.001/kg', url: null }]
  ),
  silicon: row(
    3.97, '$/kg', 'cited', 'USGS MCS 2025 silicon metal',
    'USGS MCS 2025 silicon metal 180 ¢/lb (2024e) × 2.20462 lb/kg = 3.97 $/kg. Metallurgical-grade silicon metal, not polysilicon and not a contract.',
    [{ label: 'USGS Mineral Commodity Summaries 2025 — Silicon (silicon metal 180 ¢/lb 2024e → 3.97 $/kg)', url: USGS_SI }]
  ),
  aluminium: row(
    2.87, '$/kg', 'cited', 'USGS MCS 2025 aluminum ingot',
    'USGS MCS 2025 U.S. market spot 130 ¢/lb (2024e) × 2.20462 = 2.87 $/kg. Primary aluminium ingot, not a contract.',
    [{ label: 'USGS Mineral Commodity Summaries 2025 — Aluminum (U.S. market spot 130 ¢/lb 2024e → 2.87 $/kg)', url: USGS_AL }]
  ),
  polysilicon: row(
    6, '$/kg', 'screening', 'NREL Spring 2025 Solar Industry Update family',
    'Solar-grade polysilicon spot screening, not USGS silicon metal ($3.97/kg) and not a contract. NREL Spring 2025 Solar Industry Update family: global SoG spot rose Q1 2025 from ~$5.54 to ~$6.24/kg; screening mid $6/kg.',
    [{ label: 'NREL Spring 2025 Solar Industry Update — global poly spot ~$5.54→$6.24/kg Q1 2025; screening mid $6/kg', url: NREL_SOLAR_2025 }]
  ),
  'ndpr-oxide': row(
    48.30, '$/kg', 'screening', 'USGS MCS 2026 NdPr oxide × 0.70 payability',
    'USGS MCS 2026 NdPr oxide 99% min 2025e $69/kg × payability 0.70 because SX is not modeled. Screening, not a contract. Meteoric Caldeira 2024 scoping used ~70% of contained oxide value for MREC — company scoping, not a market print.',
    [
      { label: 'USGS Mineral Commodity Summaries 2026 — Rare earths (NdPr oxide 99% min 2025e $69/kg)', url: 'https://pubs.usgs.gov/periodicals/mcs2026/mcs2026-rare-earths.pdf' },
      { label: 'Meteoric Resources Caldeira scoping — ~70% contained-oxide payability for MREC (company scoping, not a market print)', url: 'https://wcsecure.weblink.com.au/pdf/MEI/02825639.pdf' },
    ]
  ),
  'other-reo': row(
    33.61, '$/kg', 'screening', 'Longnan other-oxide basket × 0.70 payability',
    'Weighted Deng & Kendall 2019 Table 1 Longnan other-oxide basket (listed points 91.07; Tm 2025e value 0) at USGS MCS 2026 separated 2025e quotes × payability 0.70 because SX is not modeled. Unrounded (4372.174/91.07)×0.70 = 33.606564…; stored 33.61 $/kg. Screening, not a contract.',
    [
      { label: 'USGS Mineral Commodity Summaries 2026 — Rare earths', url: 'https://pubs.usgs.gov/periodicals/mcs2026/mcs2026-rare-earths.pdf' },
      { label: 'USGS Mineral Commodity Summaries 2026 — Rare earths (heavy)', url: 'https://pubs.usgs.gov/periodicals/mcs2026/mcs2026-rare-earths-heavy.pdf' },
      { label: 'USGS Mineral Commodity Summaries 2026 — Yttrium', url: 'https://pubs.usgs.gov/periodicals/mcs2026/mcs2026-yttrium.pdf' },
      { label: 'Meteoric Resources Caldeira scoping — ~70% contained-oxide payability for MREC (company scoping, not a market print)', url: 'https://wcsecure.weblink.com.au/pdf/MEI/02825639.pdf' },
    ]
  ),
  'ndpr-oxide-separated': row(
    69, '$/kg', 'screening', 'USGS MCS 2026 NdPr oxide 99% min 2025e',
    'USGS MCS 2026 NdPr oxide 99% min 2025e $69/kg. Separated-oxide screening because this block is the separation, so the 0.70 MREC haircut is NOT applied. Still not a contract and not a purity certificate.',
    [{ label: 'USGS Mineral Commodity Summaries 2026 — Rare earths (NdPr oxide 99% min 2025e $69/kg)', url: 'https://pubs.usgs.gov/periodicals/mcs2026/mcs2026-rare-earths.pdf' }]
  ),
  'dytb-oxide': row(
    340.19, '$/kg', 'screening', 'Longnan Tb4O7+Dy2O3 basket at USGS separated quotes',
    'Unrounded (1.13×1010 + 7.48×239) / 8.61 = 2929.02/8.61. Longnan published points × existing usgsSeparatedUsdPerKg for Tb4O7 and Dy2O3. Screening basket, not a contract.',
    [
      { label: 'USGS Mineral Commodity Summaries 2026 — Rare earths', url: 'https://pubs.usgs.gov/periodicals/mcs2026/mcs2026-rare-earths.pdf' },
      { label: 'USGS Mineral Commodity Summaries 2026 — Rare earths (heavy)', url: 'https://pubs.usgs.gov/periodicals/mcs2026/mcs2026-rare-earths-heavy.pdf' },
    ]
  ),
  'light-reo': row(
    17.50, '$/kg', 'screening', 'Longnan light-REO basket minus Dy/Tb at USGS separated quotes',
    'Unrounded (4372.174 − 2929.02) / (91.07 − 8.61) = 1443.154/82.46. Same USGS Longnan other-oxide basket minus Dy/Tb. Tm value stays 0. Screening, not a contract.',
    [
      { label: 'USGS Mineral Commodity Summaries 2026 — Rare earths', url: 'https://pubs.usgs.gov/periodicals/mcs2026/mcs2026-rare-earths.pdf' },
      { label: 'USGS Mineral Commodity Summaries 2026 — Rare earths (heavy)', url: 'https://pubs.usgs.gov/periodicals/mcs2026/mcs2026-rare-earths-heavy.pdf' },
      { label: 'USGS Mineral Commodity Summaries 2026 — Yttrium', url: 'https://pubs.usgs.gov/periodicals/mcs2026/mcs2026-yttrium.pdf' },
    ]
  ),
  gluconic: row(
    0.515, '$/kg', 'screening', 'ChemAnalyst China Q1 2025 gluconic acid',
    'ChemAnalyst China Q1 2025 average USD 515/MT as repeated at OpenPR. Asia spot screening, not a US contract. Keep 0.515; do not round. No regional overlay.',
    [{ label: 'OpenPR / ChemAnalyst China Q1 2025 gluconic acid average USD 515/MT (Asia spot screening, not a US contract)', url: 'https://www.openpr.com/news/4394627/track-gluconic-acid-price-index-historical-and-forecast' }]
  ),
  'hydrogen-peroxide': row(
    0.674, '$/kg', 'screening', 'IndexBox US 2024 average H2O2 export price',
    'IndexBox US 2024 average export price $674/t. Concentration basis not stated — screening, not the Nov 2024 $950/t 70% Illinois quote, not 100% equivalent. No regional overlay.',
    [{ label: 'IndexBox hydrogen peroxide United States market overview 2024 — US 2024 average export price $674/t', url: 'https://www.indexbox.io/blog/hydrogen-peroxide-united-states-market-overview-2024-3/' }]
  ),
  'pv-module': row(
    2.85, '$/kg', 'screening', 'module ASP $0.15/W × 1000 / 52.7 kg/kWp',
    'Screening module ASP mid of recent utility bands (~$0.10–0.20/W) at $0.15/W × (1000 W/kWp) / 52.7 kg/kWp = $2.85/kg, where 52.7 = 11.6 kg/m² ÷ 0.220 kW/m² (Fraunhofer 2021 module mass + ~220 W/m² modern module power-density screening). Not a Tier-1 contract and not China spot.',
    [
      { label: 'Fraunhofer ISE Photovoltaics Report (module mass 11.6 kg/m² family; screening ASP derivation)', url: FRAUNHOFER_PV_REPORT },
      { label: 'NREL Solar Industry Update family (module ASP context ~$0.10–0.20/W; screening mid $0.15/W)', url: NREL_SOLAR_2025 },
    ]
  ),
  steel: row(
    0.40, '$/kg', 'screening', 'HBI / DRI iron band',
    'Hot-briquetted / DRI iron mid of recent ~$350–450/t bands ($0.40/kg). Screening, not a Platts HBI contract and not an EAF melt-shop quote.',
    [
      { label: 'USGS MCS 2025 iron and steel (commodity-family context; screening HBI/DRI mid $0.40/kg of ~$350–450/t, not a Platts contract)', url: USGS_STEEL },
      { label: 'USGS MCS 2025 iron ore (feed-family context; DRI product price is screening, not a mine quote)', url: USGS_IRON_ORE },
      { label: 'World Bank commodity markets / pink sheet (metals family context; screening HBI/DRI mid of ~$350–450/t, not a contract)', url: WB_PINK },
    ]
  ),
  titanium: row(
    6.65, '$/kg', 'cited', 'Chinese Grade 0 sponge FOB: the bottom of the titanium price ladder',
    'Titanium sponge sells at two prices (the ladder in data/markets.js). China makes 70% of the world\'s sponge (260,000 of 370,000 t in 2025e) and sells Grade 0 at FOB $6,650/t (SMM, 28 Nov 2025; 46,000–47,000 yuan/t at home). Sponge bought outside China (Japan, Saudi Arabia and Kazakhstan supply the US; mostly aerospace grade) costs the USGS US landed duty-paid import value, $11.10, $11.10, $12.30, $13.30 and 2025e $12/kg. This row is the bottom rung. Not a TIMET contract.',
    [
      { label: 'SMM, November titanium market review (2 Dec 2025): Grade 0 sponge 46,000–47,000 yuan/t, FOB $6,650/t as of 28 Nov', url: SMM_TI_NOV_2025 },
      { label: 'USGS MCS 2026 titanium: sponge price (US landed duty-paid import value) 2021–25e $11.10 / 11.10 / 12.30 / 13.30 / 12 per kg; world sponge 370,000 t, China 260,000 t', url: USGS_TI_2026 },
    ]
  ),
  'float-glass': row(
    0.42, '$/kg', 'screening', 'solar float/AR glass band',
    'Solar float/AR glass ~$2.50–4.00/m² mid $3.25 / 7.8242 kg glass per m² (0.6745×11.6 Fraunhofer mass share) ≈ $0.42/kg. Same screening band as the existing purchased-glass cost; this is the manufactured-glass sale, not a retune of that purchase. Not a Guardian/Xinyi quote and not a green premium.',
    [
      { label: 'Fraunhofer ISE Photovoltaics Report (glass mass share 0.6745 of 11.6 kg/m²; $/m² band is screening)', url: FRAUNHOFER_PV_REPORT },
      { label: 'Glass for Europe LCA of float glass (commodity float family; sale uses the existing solar-glass screening band)', url: GFE_FLOAT_LCA },
    ]
  ),
  lime: row(
    0.08, '$/kg', 'screening', 'below the cheapest 2024 export unit values (China $87/t, Russia $80/t)',
    'Quicklime outside the US and Europe, the bottom rung of the lime ladder in data/markets.js: $80/t. Customs unit values compiled by IndexBox for 2024: China exports $87/t, Russia $80/t, Asia-Pacific exports $108/t and imports $113/t, India imports $109/t CIF (2023), world exports $154/t. These are prices at the border, which include some freight and lean to better grades, so the price at a kiln gate is lower; no published kiln-gate average outside the US was found. The US rung: USGS MCS 2026 lime, average value of quicklime at the plant 2025e $260/t (2021–24: $132.8 / $149.9 / $184.6 / $261.4, so the price has doubled in four years and may not hold). Bulk quicklime, not hydrated lime ($280/t) and not a bagged retail price.',
    [
      { label: 'IndexBox, quicklime world market overview 2024 — export unit value $154/t; Germany $222/t, China $87/t', url: 'https://www.indexbox.io/blog/quicklime-world-market-overview-2024-6/' },
      { label: 'IndexBox, quicklime Europe 2024 — export $185/t, import $163/t; Russia exports $80/t', url: 'https://www.indexbox.io/blog/quicklime-europe-market-overview-2024-4/' },
      { label: 'IndexBox, quicklime Asia-Pacific 2024 — export $108/t, import $113/t', url: 'https://www.indexbox.io/blog/quicklime-asia-pacific-market-overview-2024-4/' },
      { label: 'USGS MCS 2026 lime — quicklime average value at plant 2025e $260/t; US production 15 Mt worth about $4.0 billion (the US rung of the markets.js ladder, not the value used here)', url: USGS_LIME },
    ]
  ),
  cement: row(
    0.04, '$/kg', 'screening', 'bulk cement in China, the bottom of the cement price ladder',
    'Bulk P.O 42.5 cement in China ~281 yuan/t ≈ $0.04/kg (NBS, Dec 2025): the bottom rung of the regional cement ladder in data/markets.js, where the US/EU/Japan (USGS mill value $160/t) and India/rest of world (~$80/t) pay more. For contrast, USGS MCS 2026 cement average mill unit value 2025e $160/t → $0.16/kg. Portland, blended, and masonry mill value f.o.b. plant; 2021–24 prints $127 / $139 / $152 / $160. Screening grey cement sale, not a bagged retail quote and not a clinker export contract. Gypsum ~5% is omitted from the unit so this mill value is a CEM I / portland proxy on a clinker island.',
    [
      { label: 'National Bureau of Statistics of China, market prices of means of production, Dec 1–10 2025 — P.O 42.5 cement bulk 281.5 yuan/t (the value used, ≈ $0.04/kg)', url: 'https://www.stats.gov.cn/english/PressRelease/202512/t20251224_1962138.html' },
      { label: 'USGS MCS 2026 cement — average mill unit value 2025e $160/t (the US/EU/Japan rung of the markets.js ladder, not the value used here)', url: USGS_CEMENT },
    ]
  ),
  'copper-cathode': row(
    9.70, '$/kg', 'screening', 'USGS MCS 2026 LME grade A cash 2025e',
    'USGS MCS 2026 copper LME grade A cash annual average 2025e 440 ¢/lb → $4.40/lb → $9.70/kg. Chile/LME cathode, not the US producer COMEX+premium 2025e 490 ¢/lb ($10.80/kg) and not a COMEX spot. Screening LME-grade SX-EW cathode sale, not a brand premium and not a 2026 spot print.',
    [
      { label: 'USGS MCS 2026 copper — LME grade A cash 2025e 440 ¢/lb; screening $9.70/kg, not a COMEX+premium contract', url: USGS_COPPER },
    ]
  ),
  'soda-ash': row(
    0.15, '$/kg', 'cited', 'USGS MCS 2026 soda ash 2025e',
    'USGS MCS 2026 soda ash average unit value of sales (natural source, f.o.b. mine or plant) 2025e $150/t → $0.15/kg ($169/t in 2024, $211/t in 2023). The same value as the soda-ash purchase row, so make-vs-buy compares like with like. Natural (trona) ash sets this price; synthetic ash and ash made from caustic cost more. Not a contract.',
    [{ label: 'USGS Mineral Commodity Summaries 2026 — Soda ash (f.o.b. mine/plant 2025e $150/t; 2024 $169.35/t)', url: USGS_SODA_ASH }]
  ),
  polyethylene: row(
    0.85, '$/kg', 'screening', 'Argus Global Polyethylene, 3 Oct 2025',
    'Argus Global Polyethylene 3 Oct 2025: LLDPE $840–870/t and HDPE film $830–890/t, cfr China → $0.85/kg. Spot assessment, not a contract.',
    [{ label: 'Argus Global Polyethylene sample report, 3 Oct 2025 — LLDPE $840–870/t, HDPE film $830–890/t cfr China', url: 'https://view.argusmedia.com/rs/584-BUW-606/images/CHE-Sample-Report-Argus%20Global%20Polyethylene%20%282025-10-03%29.pdf?version=0' }]
  ),
  propylene: row(
    0.755, '$/kg', 'screening', 'polypropylene less the PP–propylene spread',
    '$0.755/kg: polypropylene raffia cfr China ~$830/t in late 2025 (the polypropylene row) less the PP–propylene spread S&P Global reports ($75/t on 7 Nov 2025). Not a contract.',
    [{ label: 'S&P Global chemical trends H1 2026, propylene — PP raffia cfr China to propylene spread $75/t on 7 Nov 2025', url: 'https://www.spglobal.com/energy/en/news-research/special-reports/chemicals/chemical-trends-h1-2026/rationalisation/propylene' }]
  ),
  polypropylene: row(
    0.83, '$/kg', 'screening', 'PP raffia cfr China, late 2025',
    'Screening $0.83/kg: polypropylene raffia cfr China $820–840/t in October 2025 (trade-press assessments), $775/t fob China at the end of 2025. Not a contract.',
    [{ label: 'S&P Global chemical trends H1 2026, propylene — PP raffia cfr China price family and spread to propylene', url: 'https://www.spglobal.com/energy/en/news-research/special-reports/chemicals/chemical-trends-h1-2026/rationalisation/propylene' }]
  ),
  pvc: row(
    0.72, '$/kg', 'screening', 'S&P Global, PVC cfr India, Feb 2026',
    'S&P Global: suspension PVC about $720/t cfr India on 25 Feb 2026 → $0.72/kg. Spot assessment, not a contract.',
    [{ label: 'S&P Global, 27 Feb 2026 — India PVC duty probe; suspension PVC cfr India price', url: 'https://www.spglobal.com/energy/en/news-research/latest-news/chemicals/022726-india-initiates-countervailing-duty-probe-into-china-origin-pvc-suspension-resin-imports' }]
  ),
  ethanol: row(
    0.55, '$/kg', 'screening', 'farmdoc daily, Iowa plant prices 2025',
    'Fuel ethanol $1.50–1.70 per gallon at Iowa plants through 2025 (farmdoc daily) ≈ $0.50–0.57/kg at 2.99 kg per gallon. Screening $0.55/kg, not a contract.',
    [{ label: 'farmdoc daily, University of Illinois, 4 Mar 2026 — ethanol plant prices and margins', url: 'https://farmdocdaily.illinois.edu/wp-content/uploads/2026/03/fdd030426.pdf' }]
  ),
  meg: row(
    0.45, '$/kg', 'screening', 'ChemOrbis, MEG cfr China, Dec 2025',
    'ChemOrbis, 31 Dec 2025: MEG $450/t cfr China → $0.45/kg. Spot assessment, not a contract.',
    [{ label: 'ChemOrbis, 31 Dec 2025 — Asian PET chain: MEG $450/t, PTA $625/t, paraxylene $860/t cfr China', url: 'https://www.chemorbis.com/en/premium-plastics-news/Asian-PET-bottle-markets-wrap-up-2025-firm-on-cost-support-demand-recovery-still-absent/2025/12/31/956552' }]
  ),
  paraxylene: row(
    0.86, '$/kg', 'screening', 'ChemOrbis, paraxylene cfr China, Dec 2025',
    'ChemOrbis, 31 Dec 2025: spot paraxylene $860/t cfr China → $0.86/kg (2025 low about $735/t in April). Spot assessment, not a contract.',
    [{ label: 'ChemOrbis, 31 Dec 2025 — Asian PET chain: paraxylene $860/t cfr China', url: 'https://www.chemorbis.com/en/premium-plastics-news/Asian-PET-bottle-markets-wrap-up-2025-firm-on-cost-support-demand-recovery-still-absent/2025/12/31/956552' }]
  ),
  pta: row(
    0.625, '$/kg', 'screening', 'ChemOrbis, PTA cfr China, Dec 2025',
    'ChemOrbis, 31 Dec 2025: PTA $625/t cfr China → $0.625/kg. Spot assessment, not a contract.',
    [{ label: 'ChemOrbis, 31 Dec 2025 — Asian PET chain: PTA $625/t cfr China', url: 'https://www.chemorbis.com/en/premium-plastics-news/Asian-PET-bottle-markets-wrap-up-2025-firm-on-cost-support-demand-recovery-still-absent/2025/12/31/956552' }]
  ),
  pet: row(
    0.78, '$/kg', 'screening', 'bottle-grade PET fob China, 2025',
    'Screening $0.78/kg: bottle-grade PET $750–800/t fob China through 2025 (trade-press summaries; ChemOrbis year-end wrap for the chain). Not a contract.',
    [{ label: 'ChemOrbis, 31 Dec 2025 — Asian PET bottle markets wrap up 2025', url: 'https://www.chemorbis.com/en/premium-plastics-news/Asian-PET-bottle-markets-wrap-up-2025-firm-on-cost-support-demand-recovery-still-absent/2025/12/31/956552' }]
  ),
  'acetic-acid': row(
    0.45, '$/kg', 'screening', 'SunSirs China spot, Dec 2026; 2025 export values',
    'China spot 3,307 CNY/t on 6 Dec 2026 (SunSirs) is $0.49/kg at the 7 Dec 2026 central parity of 6.7073 CNY/USD (SAFE), or $0.44/kg if the quote includes China\'s 13% VAT, which SunSirs does not say. 2025 export values were about $300/t from China and $474/t from the US → $0.45/kg. Spot, not a contract.',
    [{ label: 'SunSirs acetic acid, China spot 3,306.67 CNY/t on 6 Dec 2026', url: 'https://www.sunsirs.com/uk/prodetail-218.html' },
      { label: 'SAFE / CFETS central parity — 670.73 CNY per 100 USD on 7 Dec 2026', url: 'https://www.safe.gov.cn/AppStructured/hlw/RMBQuery.do' },
      { label: 'Credence Research plant report — 2025 export values: China about $300/t, US about $474/t', url: 'https://www.credenceresearch.com/plant-projects/vinyl-acetate-monomer-manufacturing-plant-project-report' }]
  ),
  'vinyl-acetate': row(
    0.84, '$/kg', 'screening', 'Mysteel China export average, Jul 2026',
    'China\'s average export price was $841.8/t in July 2026 (Mysteel), down from $1,181/t in June after a second-quarter spike; ChemAnalyst\'s third-quarter 2026 averages were $1,193/t FOB Texas, $1,074/t FOB Tokyo and $958/t FOB Al Jubail. The cheapest traded source sets the price: $0.84/kg. Not a contract.',
    [{ label: 'Mysteel, 24 Aug 2026 — China\'s July VAM exports: average export price $841.8/t, from $1,181/t in June', url: 'https://www.mysteel.net/news/5137802-chinas-july-vam-exports-drop-245-mom' },
      { label: 'ChemAnalyst vinyl acetate prices — Q3 2026 averages: USA FOB Texas $1,193/t, Japan FOB Tokyo $1,073.67/t, Saudi Arabia FOB Al Jubail $957.67/t', url: 'https://www.chemanalyst.com/Pricing-data/vinyl-acetate-monomer-34' },
      { label: 'Credence Research plant report — merchant VAM about $730/t Asia, $930/t US Gulf Coast (2025 basis)', url: 'https://www.credenceresearch.com/plant-projects/vinyl-acetate-monomer-manufacturing-plant-project-report' }]
  ),
  eva: row(
    1.5, '$/kg', 'screening', 'First Applied 2025 film revenue per m²; SMM film and resin quotes',
    'Solar encapsulant film at $1.50/kg, the same as the eva-encapsulant purchase row of this file, so make-vs-buy compares like with like. First Applied, which sells over half the world\'s film, took CNY 13,963M for 2,810M m² in 2025: 4.97 CNY/m² before VAT (EVA, POE and co-extruded film together), 10.8 CNY/kg at 0.46 kg/m², $1.50/kg at the 2025 average of 7.1875 CNY/USD. SMM quoted EVA film at 12,300–12,700 CNY/t through 2025 ($1.51–1.56/kg if that includes 13% VAT, $1.71–1.77 if not) and PV-grade resin at 10,000–10,400 CNY/t; resin was 11,300 CNY/t on 13 Oct 2026. Screening.',
    [{ label: 'First Applied (Hangzhou First) 2025 annual report, p. 26 — film revenue CNY 13,962.99M for 2,810.10M m² sold', url: 'https://pdf.dfcfw.com/pdf/H2_AN202604081821063392_1.pdf' },
      { label: 'SMM Weekly Review, 6 Nov 2025 — EVA film 12,500–12,700 CNY/t; PV-grade EVA resin 10,000–10,250 CNY/t', url: 'https://news.metal.com/newscontent/103608624/[SMM-Weekly-Review]-Raw-Material-Market-Sees-Strong-Bearish-Sentiment-Film-Prices-Fall-Under-Pressure' },
      { label: 'SMM PV flash, 13 Oct 2026 — PV-grade EVA resin settlement raised to 11,300 CNY/t', url: 'https://news.metal.com/newscontent/104154877-smm-pv-flash-pv-grade-eva-rally-continues' },
      { label: 'HIUV IPO prospectus (2020) — clear EVA film 0.42–0.51 kg/m², 2017–H1 2020', url: 'https://pdf.dfcfw.com/pdf/H2_AN202011051426941191_1.pdf' },
      { label: 'US Federal Reserve G.5A — CNY per USD annual averages: 7.1875 (2025), 7.1957 (2024), 7.0809 (2023)', url: 'https://www.federalreserve.gov/releases/g5a/current/' }]
  ),
  carbon: row(
    0.47, '$/kg', 'cited', 'calcined petroleum coke, 2025 trade-weighted FOB',
    'Solid carbon sold as a calcined-coke substitute (anodes, reductant, recarburizer) at the 2025 calcined petroleum coke price: ~$470/t trade-weighted FOB (PRM Elements; ~$418/t in 2024, $710/t in 2022). Carbon black is a dearer, smaller market (~$1–1.6/kg) that needs a grade this model does not make. Screening, not a contract and not a carbon-black price.',
    [
      { label: 'PRM Elements — calcined petcoke market overview 2021–2025 (trade-weighted FOB ~$710/t 2022, ~$418/t 2024, ~$470/t 2025)', url: PRM_CALCINED_COKE },
      { label: 'DOE aluminium industry roadmap (anode-carbon family; the carbon-anode purchase row uses the same $0.50/kg)', url: DOE_AL },
    ]
  ),
  'magnesium-metal': row(
    2.50, '$/kg', 'cited', 'USGS MCS 2026 magnesium metal, European free market 2025e',
    'USGS MCS 2026 magnesium metal, European free market annual average 2025e $2,500/t → $2.50/kg ($2,850/t in 2024, $3,240/t in 2023). The same value as the magnesium-metal purchase row. US spot Western is far higher (2025e $3.20/lb ≈ $7.05/kg) behind duties. Mg metal, not the brine magnesium-chloride sale at $0.08/kg. Not a contract.',
    [{ label: 'USGS Mineral Commodity Summaries 2026 — Magnesium metal (European free market 2025e $2,500/t; US spot Western $3.20/lb)', url: USGS_MG_METAL_2026 }]
  ),
  'titanium-tetrachloride': row(
    1.50, '$/kg', 'screening', 'TiCl4 intermediate; same value as the purchase row',
    'Sale at the same screening $1.50/kg the Kroll case pays for purchased TiCl₄, so make-vs-buy compares like with like. No public price series was found: most TiCl₄ is made and used inside chloride-pigment and sponge plants. The feed cost floor is ~$0.74/kg (0.42 kg rutile at $1.14/kg + 0.75 kg chlorine at $0.30/kg + coke). Screening, not a contract.',
    [
      { label: 'USGS MCS 2026 titanium mineral concentrates (rutile f.o.b. Australia 2025e $1,140/t — feed cost floor, not a TiCl₄ price)', url: USGS_TI_MINERALS_2026 },
      { label: 'USGS MCS 2026 titanium (sponge family context; TiCl₄ is mostly captive)', url: USGS_TI_2026 },
    ]
  ),
};

const costs = {
  power: row(
    0.04, '$/kWh', 'screening', 'industrial power band',
    'Utility / industrial power screening mid (~$30–50/MWh band). Not a PPA.',
    [{ label: 'Industrial power ~$30–50/MWh screening mid ($0.04/kWh); not a PPA', url: null }]
  ),
  brine: row(
    0.0005, '$/kg', 'screening', 'concession/pumping OOM',
    'Concession / pumping order-of-magnitude. Not a lease quote.',
    [{ label: 'Brine concession/pumping screening $0.0005/kg; not a lease quote', url: null }]
  ),
  water: row(
    0.001, '$/kg', 'screening', 'process water',
    'Process water screening. Not a municipal or concession tariff.',
    [{ label: 'Process water screening $0.001/kg', url: null }]
  ),
  seawater: row(
    0.001, '$/kg', 'screening', 'seawater intake',
    'Seawater intake screening (aligned with process-water OOM). Not an intake tariff.',
    [{ label: 'Seawater intake screening $0.001/kg; not an intake tariff', url: null }]
  ),
  'salt-feed': row(
    0.054, '$/kg', 'cited', 'USGS MCS 2026 salt, rock salt 2025e',
    'Purchased salt at the salt sale price of this file (USGS rock salt $54/t f.o.b. mine, 2025e), so make-vs-buy compares like with like. Not a local quote.',
    [{ label: 'USGS Mineral Commodity Summaries 2026 — Salt (rock salt $54/t, 2025e)', url: USGS_SALT_2026 }]
  ),
  'ammonia-feed': row(
    0.496, '$/kg', 'cited', 'purchase at the ammonia price',
    'Purchase at the ammonia sale price of this file (USGS f.o.b. Gulf Coast $450/short ton = $496/t, 2025e). Not a fertilizer NH₃ contract.',
    [{ label: 'USGS Mineral Commodity Summaries 2026 — Nitrogen (fixed), ammonia $450/short ton f.o.b. Gulf Coast, 2025e', url: USGS_N_2026 }]
  ),
  'methanol-feed': row(
    0.36, '$/kg', 'cited', 'purchase at the methanol price',
    'Purchase at the methanol sale price of this file (Methanex average realized price $361/t, 2025). Not a methanol contract.',
    [{ label: 'Methanex Q4 2025 report — average realized price $361/t for 2025', url: METHANEX_Q4_2025 }]
  ),
  'co2-feed': row(
    0.05, '$/kg', 'screening', 'industrial CO2 purchase',
    'Screening industrial CO₂ purchase $0.05/kg (~$50/t). Not DAC full chain and not a merchant-gas contract.',
    [{ label: 'Industrial CO₂ purchase screening $0.05/kg; not DAC full chain', url: IEA_DAC }]
  ),
  quartz: row(
    0.08, '$/kg', 'screening', 'silicon-grade quartzite lump',
    'Silicon-grade quartzite lump screening (~$80/t), above construction sand. Not a quarry quote.',
    [{ label: 'USGS silica / industrial sand statistics (family cite; screening $0.08/kg quartzite lump, not a quarry quote)', url: USGS_SILICA }]
  ),
  'silica-sand': row(
    0.04, '$/kg', 'screening', 'USGS industrial sand 2025e',
    'USGS MCS 2026 industrial sand and gravel average unit value 2025e $36/t → round $0.04/kg. Frac-sand-weighted industrial average, not a glass-sand contract and not the silicon-grade quartzite lump at $0.08/kg.',
    [{ label: 'USGS MCS 2026 sand and gravel (industrial) — 2025e average unit value $36/t; screening glass-sand $0.04/kg, not a quarry quote', url: USGS_SAND_IND }]
  ),
  'soda-ash': row(
    0.15, '$/kg', 'screening', 'USGS soda ash 2025e',
    'USGS MCS 2026 soda ash average unit value of sales (natural source, f.o.b. mine or plant) 2025e $150/t → $0.15/kg. Not a Solvay/trona contract.',
    [{ label: 'USGS MCS 2026 soda ash — 2025e f.o.b. mine/plant $150/t; screening $0.15/kg, not a contract', url: USGS_SODA_ASH }]
  ),
  limestone: row(
    0.02, '$/kg', 'screening', 'USGS crushed stone 2025e',
    'USGS MCS 2026 crushed stone average unit value 2025e $18.50/t → round $0.02/kg. Carbonate-stone proxy for GfE limestone+dolomite; not a chemical-lime contract and not USGS lime ~$260/t quicklime.',
    [{ label: 'USGS MCS 2026 stone (crushed) — 2025e average unit value $18.50/t; screening limestone $0.02/kg, not a quarry quote', url: USGS_STONE }]
  ),
  'kiln-clay': row(
    0.02, '$/kg', 'screening', 'USGS crushed stone / common clay family',
    'Kiln clay/shale/silica corrective screening $0.02/kg, same bulk-quarry family as crushed stone 2025e $18.50/t. Not kaolin, not glass-sand ($0.04), and not a retune of limestone.',
    [{ label: 'USGS MCS 2026 stone (crushed) — 2025e $18.50/t; screening kiln-clay/shale $0.02/kg, not a clay-pit contract', url: USGS_STONE }]
  ),
  'quarried-limestone': row(
    0.003, '$/kg', 'screening', 'LC3 India 2016: limestone delivered to the plant Rs 200/t',
    'Own-quarry limestone at an integrated cement plant: drilled, blasted, loaded and conveyed from a captive quarry a few km away. LC3 India economic analysis (2016) assumes limestone delivered at the plant Rs 200/t (≈ $3/t) and lower-grade limestone Rs 100/t; screening $0.003/kg. The quarry equipment is in the cement capex pack (quarry-to-pack TICs); this is its operating cost. Not the USGS crushed-stone sale price ($18.50/t), which carries a quarry\'s margin and aggregate grading.',
    [
      { label: 'Bishnoi & Maity (2016), An economic analysis of the production of limestone calcined clay cement in India — limestone delivered Rs 200/t', url: LC3_INDIA_2016 },
      { label: 'USGS MCS 2026 stone (crushed) — 2025e sale value $18.50/t (the price a buyer pays, for contrast)', url: USGS_STONE },
    ]
  ),
  'quarried-clay': row(
    0.003, '$/kg', 'screening', 'same captive-quarry cost as quarried-limestone',
    'Own-quarry kiln clay/shale/silica corrective at an integrated cement plant, at the same screening $0.003/kg as its limestone (LC3 India 2016: limestone delivered Rs 200/t). The quarry equipment is in the cement capex pack. Not kaolin.',
    [{ label: 'Bishnoi & Maity (2016), LC3 economic analysis, India — limestone delivered Rs 200/t; clay at the same screening cost', url: LC3_INDIA_2016 }]
  ),
  'pls-copper': row(
    9.36, '$/kg', 'screening', 'contained Cu in PLS at 96.5% of USGS LME 2025e',
    'Purchased contained copper in pregnant leach solution at 96.5% of USGS MCS 2026 LME grade A cash 2025e $9.70/kg → $9.36/kg. Standard copper contained-metal payable (96.5%, 1% min deduction) applied as ore/PLS payable basis — PLS is not seaborne concentrate and this is not a TC/RC smelter ticket (2025 benchmark TC $21.25/t is the smelter path). Not a heap-ore FOB and not a retune of the cathode sale.',
    [
      { label: 'USGS MCS 2026 copper — LME grade A cash 2025e 440 ¢/lb; 96.5% payable on contained Cu in PLS → screening $9.36/kg', url: USGS_COPPER },
    ]
  ),
  'carbon-reductant': row(
    0.25, '$/kg', 'screening', 'SAF coal/coke/charcoal mix',
    'Coal/coke/charcoal mix for a submerged-arc MG-Si furnace. Screening, not an anode quote.',
    [{ label: 'USGS MCS 2025 silicon (family; SAF reductant screening $0.25/kg, not an anode quote)', url: USGS_SI }]
  ),
  'carbon-anode': row(
    0.50, '$/kg', 'screening', 'Hall–Héroult anode carbon',
    'Hall–Héroult anode carbon screening $0.50/kg. Not a calcined-coke contract.',
    [{ label: 'DOE aluminium industry roadmap (family; anode-carbon screening $0.50/kg, not a calcined-coke contract)', url: DOE_AL }]
  ),
  bauxite: row(
    0.0315, '$/kg', 'cited', 'USGS MCS crude dry bauxite import unit value',
    'USGS MCS bauxite-and-alumina crude dry bauxite import unit value ~$31–32/t (2024–2025e): $0.0315/kg. Not a mine contract and not a concession.',
    [{ label: 'USGS MCS 2025 bauxite and alumina (crude dry bauxite import unit value ~$31–32/t, not a mine contract)', url: USGS_BAUXITE }]
  ),
  'caustic-makeup': row(
    0.45, '$/kg', 'screening', 'NaOH commodity band',
    'Same $/kg as the existing caustic product price (NaOH ~$300–600/t mid $0.45/kg). Bayer makeup purchase, not a second invented price and not a caustic contract.',
    [{ label: 'NaOH ~$300–600/t commodity band (screening mid $0.45/kg); same row as caustic product price', url: null }]
  ),
  'ionic-clay': row(
    0.005, '$/kg', 'screening', 'soft ionic-clay mining OOM',
    'Soft ionic-clay mining ~$5/t ($0.005/kg). Quality screening. Deng & Kendall 2019 grade band context; not a contract and not a Serra Verde mining cost.',
    [{ label: 'Deng & Kendall 2019 ionic-clay LCI (DOI) — grade-band context; mining cost is screening $5/t, not a table quote', url: 'https://doi.org/10.1007/s11367-019-01582-1' }]
  ),
  'ammonium-sulfate': row(
    0.30, '$/kg', 'screening', 'fertilizer-grade ammonium sulfate',
    'Fertilizer-grade (NH₄)₂SO₄ ~$300/t ($0.30/kg). Quality screening. Not a contract.',
    [{ label: 'Fertilizer-grade ammonium sulfate screening ~$300/t; not a contract', url: null }]
  ),
  'mixed-reo-concentrate': row(
    34.54, '$/kg', 'screening', 'USGS separated basket × 0.70 payability for mixed concentrate',
    'Unrounded 0.70 × (6.20×69 + 4372.174) / 97.27. USGS separated basket × Meteoric-style 0.70 payability because the purchase is mixed concentrate, not separated oxides. Not a Maglut toll, not a contract.',
    [
      { label: 'USGS Mineral Commodity Summaries 2026 — Rare earths', url: 'https://pubs.usgs.gov/periodicals/mcs2026/mcs2026-rare-earths.pdf' },
      { label: 'USGS Mineral Commodity Summaries 2026 — Rare earths (heavy)', url: 'https://pubs.usgs.gov/periodicals/mcs2026/mcs2026-rare-earths-heavy.pdf' },
      { label: 'USGS Mineral Commodity Summaries 2026 — Yttrium', url: 'https://pubs.usgs.gov/periodicals/mcs2026/mcs2026-yttrium.pdf' },
      { label: 'Meteoric Resources Caldeira scoping — ~70% contained-oxide payability for MREC (company scoping, not a market print)', url: 'https://wcsecure.weblink.com.au/pdf/MEI/02825639.pdf' },
    ]
  ),
  dextrose: row(
    0.84, '$/kg', 'screening', 'Tridge US 2024 dextrose export low',
    'Tridge US 2024 export low $0.84/kg. Not an ADM transfer price. Do not invent a Midwest plant-gate price.',
    [{ label: 'Tridge US dextrose export prices (2024 low $0.84/kg; not an ADM transfer price)', url: 'https://dir.tridge.com/prices/dextrose/US' }]
  ),
  silver: row(
    1221.73, '$/kg', 'cited', 'USGS MCS 2026 silver bullion 2025e',
    'USGS MCS 2026 silver bullion 2025e average $38/troy oz × (1/0.0311034768 kg/troy oz) = 1221.73 $/kg. Cited bullion, not a paste contract and not a fabricator quote.',
    [{ label: 'USGS Mineral Commodity Summaries 2026 — Silver (bullion 2025e average $38/troy oz → 1221.73 $/kg)', url: USGS_AG }]
  ),
  'float-glass': row(
    0.42, '$/kg', 'screening', 'solar float/AR glass band',
    'Solar float/AR glass ~$2.50–4.00/m² mid $3.25 / 7.8242 kg glass per m² (0.6745×11.6 Fraunhofer mass share) ≈ $0.42/kg. Screening, not a Guardian/Xinyi quote.',
    [{ label: 'Fraunhofer ISE Photovoltaics Report (glass mass share 0.6745 of 11.6 kg/m²; $/m² band is screening)', url: FRAUNHOFER_PV_REPORT }]
  ),
  'eva-encapsulant': row(
    1.5, '$/kg', 'screening', 'First Applied 2025 film revenue per m² (as the eva sale row)',
    'Solar encapsulant film bought at $1.50/kg, the eva sale price of this file: First Applied\'s 2025 average of 4.97 CNY/m² before VAT at 0.46 kg/m² and 7.1875 CNY/USD. Screening, not a contract.',
    [{ label: 'First Applied (Hangzhou First) 2025 annual report, p. 26 — film revenue CNY 13,962.99M for 2,810.10M m² sold', url: 'https://pdf.dfcfw.com/pdf/H2_AN202604081821063392_1.pdf' },
      { label: 'US Federal Reserve G.5A — CNY per USD annual averages: 7.1875 (2025), 7.1957 (2024), 7.0809 (2023)', url: 'https://www.federalreserve.gov/releases/g5a/current/' }]
  ),
  'iron-ore': row(
    0.13, '$/kg', 'screening', 'DR-grade pellet-feed concentrate: 62% Fe index + DR-grade premium',
    'Purchased DR-grade pellet-feed concentrate (~67.5% Fe, SiO₂+Al₂O₃ ≲ 3.5%; e.g. magnetite concentrate) — the feed of an own pellet plant (pack pellet-plant), not lump/fines charged straight to a shaft and not finished pellets. Screening $130/dmt plant-gate: the Strategic Resources Port Saguenay DR pellet PFS (Mar 2024) buys concentrate at the 62% Fe CFR China index ($100/dmt) + DR-grade premium (65–62%) $35/dmt + Fe differential; its cash cost is $156/dmt pellets incl. $16/dmt conversion → ~$140/dmt delivered concentrate. Here $0.13 + screening inland-truck-short $0.01/kg = $140/t. 62% Fe index ~$99–112/t over 2024–25 (World Bank pink sheet; USGS MCS). Finished DR pellets trade at index + ~$70/dmt DR premium ≈ $150–180/t, which this concentrate + pellet-plant reproduces. Not a mine contract.',
    [
      { label: 'Strategic Resources Port Saguenay pellet plant PFS release (12 Mar 2024): 62% CFR $100/dmt, DR-grade premium (65–62%) $35/dmt, DR pellet premium $70/dmt, cash cost $156/dmt incl. concentrate, conversion $16.31/dmt', url: SR_SAGUENAY_PFS_RELEASE },
      { label: 'World Bank commodity markets / pink sheet (iron ore 62% Fe CFR China, 2024 avg ~$109/dmt)', url: WB_PINK },
      { label: 'USGS MCS 2025 iron ore (commodity context; not a mine contract)', url: USGS_IRON_ORE },
    ]
  ),
  'hydrogen-feed': row(
    2.00, '$/kg', 'screening', 'industrial/grey–blue H2 purchase',
    'Purchase at screening industrial/grey–blue blend H₂ ($2.00/kg). Not a DOE $1/kg goal, not full green electrolyzer LCOH, and not an electrolyzer demo.',
    [
      { label: 'IEA Global Hydrogen Review 2024 (industrial/grey–blue H₂ family; screening purchase $2.00/kg, not green LCOH and not a DOE $1/kg goal)', url: IEA_H2 },
      { label: 'DOE hydrogen production electrolysis (family contrast only; this purchase is not an electrolyzer path)', url: DOE_H2 },
    ]
  ),
  'titanium-tetrachloride': row(
    1.50, '$/kg', 'screening', 'purchased TiCl4 intermediate',
    'Screening TiCl₄ purchase $1.50/kg. Not a chloride-process plant from rutile and not a TIMET/VSMPO quote. USGS titanium family is commodity context for the metal, not a TiCl₄ contract.',
    [
      { label: 'USGS MCS 2025 titanium (commodity-family context; screening TiCl₄ purchase, not a chloride-process plant)', url: USGS_TI },
      { label: 'USGS MCS 2026 titanium (family context; TiCl₄ is a purchased intermediate in this demo)', url: USGS_TI_2026 },
    ]
  ),
  'magnesium-metal': row(
    2.50, '$/kg', 'screening', 'USGS MCS magnesium metal',
    'Screening Mg metal reductant $2.50/kg. USGS MCS magnesium metal European free market 2025e ~$2,500/t. NOT the brine magnesium-compound sale at $0.08/kg — do not reuse that row for Kroll. US spot Western is higher. Not a US Magnesium contract.',
    [
      { label: 'USGS MCS 2026 magnesium metal (European free market 2025e ~$2,500/t → $2.50/kg; Kroll reductant, not brine Mg-compound)', url: USGS_MG_METAL_2026 },
      { label: 'USGS MCS 2025 magnesium metal (family; screening metal purchase, not the brine compound sale)', url: USGS_MG_METAL },
    ]
  ),
  'caustic-feed': row(
    0.45, '$/kg', 'screening', 'purchase at the caustic screening price',
    'Purchased caustic soda (counted as 100% NaOH) at the same $0.45/kg as the caustic sale price and the Bayer caustic-makeup row (NaOH ~$300–600/t band). Screening, not a caustic contract.',
    [{ label: 'NaOH ~$300–600/t commodity band (screening mid $0.45/kg); same row as caustic product price', url: null }]
  ),
  'chlorine-feed': row(
    0.30, '$/kg', 'screening', 'purchase at the chlorine screening price',
    'Purchased chlorine at the same $0.30/kg as the chlorine sale price (Europe ~$0.45–0.50/kg, US ~$0.59–0.72/kg, China often near zero). Chlorine ships poorly: this assumes a chlor-alkali or magnesium cell nearby. Screening, not a contract.',
    [{ label: 'Intratec chlorine prices — Europe (CIF Germany) $503/t, US $723/t, April 2026', url: 'https://www.intratec.us/solutions/primary-commodity-prices/commodity/chlorine-prices' },
      { label: 'IMARC chlorine pricing report — Europe $0.45/kg, North America $0.59/kg, March 2026', url: 'https://www.imarcgroup.com/chlorine-pricing-report' }]
  ),
  'ethylene-feed': row(
    0.8, '$/kg', 'screening', 'purchase at the ethylene screening price',
    'Purchased polymer-grade ethylene at the same $0.80/kg as the ethylene sale price, so make-vs-buy compares like with like. Ethylene ships poorly: this assumes a cracker or methanol-to-olefins unit nearby. Screening, not a contract.',
    [{ label: 'Same row as the ethylene sale price of this file', url: null }]
  ),
  'propylene-feed': row(
    0.755, '$/kg', 'screening', 'purchase at the propylene screening price',
    'Purchased polymer-grade propylene at the propylene sale price of this file. Screening, not a contract.',
    [{ label: 'S&P Global chemical trends H1 2026, propylene — PP raffia cfr China to propylene spread $75/t on 7 Nov 2025', url: 'https://www.spglobal.com/energy/en/news-research/special-reports/chemicals/chemical-trends-h1-2026/rationalisation/propylene' }]
  ),
  'oxygen-feed': row(
    0.05, '$/kg', 'screening', 'purchase at the oxygen screening price',
    'Purchased oxygen at the same $0.05/kg as the oxygen sale price: over the fence from an air separation unit or an electrolyzer. Screening, not a merchant-gas contract.',
    [{ label: 'Same row as the oxygen sale price of this file', url: null }]
  ),
  'paraxylene-feed': row(
    0.86, '$/kg', 'screening', 'purchase at the paraxylene screening price',
    'Purchased paraxylene at the paraxylene sale price of this file. Screening, not a contract.',
    [{ label: 'ChemOrbis, 31 Dec 2025 — Asian PET chain: paraxylene $860/t cfr China', url: 'https://www.chemorbis.com/en/premium-plastics-news/Asian-PET-bottle-markets-wrap-up-2025-firm-on-cost-support-demand-recovery-still-absent/2025/12/31/956552' }]
  ),
  'pta-feed': row(
    0.625, '$/kg', 'screening', 'purchase at the pta screening price',
    'Purchased purified terephthalic acid at the PTA sale price of this file. Screening, not a contract.',
    [{ label: 'ChemOrbis, 31 Dec 2025 — Asian PET chain: PTA $625/t cfr China', url: 'https://www.chemorbis.com/en/premium-plastics-news/Asian-PET-bottle-markets-wrap-up-2025-firm-on-cost-support-demand-recovery-still-absent/2025/12/31/956552' }]
  ),
  'meg-feed': row(
    0.45, '$/kg', 'screening', 'purchase at the meg screening price',
    'Purchased ethylene glycol at the MEG sale price of this file. Screening, not a contract.',
    [{ label: 'ChemOrbis, 31 Dec 2025 — Asian PET chain: MEG $450/t, PTA $625/t, paraxylene $860/t cfr China', url: 'https://www.chemorbis.com/en/premium-plastics-news/Asian-PET-bottle-markets-wrap-up-2025-firm-on-cost-support-demand-recovery-still-absent/2025/12/31/956552' }]
  ),
  'acetic-acid-feed': row(
    0.45, '$/kg', 'screening', 'purchase at the acetic-acid screening price',
    'Purchased acetic acid at the acetic acid sale price of this file. Screening, not a contract.',
    [{ label: 'SunSirs acetic acid, China spot 3,306.67 CNY/t on 6 Dec 2026', url: 'https://www.sunsirs.com/uk/prodetail-218.html' },
      { label: 'Credence Research plant report — 2025 export values: China about $300/t, US about $474/t', url: 'https://www.credenceresearch.com/plant-projects/vinyl-acetate-monomer-manufacturing-plant-project-report' }]
  ),
  'vinyl-acetate-feed': row(
    0.84, '$/kg', 'screening', 'purchase at the vinyl-acetate screening price',
    'Purchased vinyl acetate at the vinyl acetate sale price of this file. Screening, not a contract.',
    [{ label: 'Credence Research plant report — merchant VAM about $730/t Asia, $930/t US Gulf Coast (2025 basis)', url: 'https://www.credenceresearch.com/plant-projects/vinyl-acetate-monomer-manufacturing-plant-project-report' }]
  ),
  'carbon-feed': row(
    0.47, '$/kg', 'cited', 'purchase at the carbon price',
    'Purchased calcined petroleum coke for the chlorinator at the carbon sale price: ~$470/t trade-weighted FOB in 2025 (PRM Elements; ~$418/t in 2024). Not a coke contract.',
    [{ label: 'PRM Elements — calcined petcoke market overview 2021–2025 (trade-weighted FOB ~$418/t 2024, ~$470/t 2025)', url: PRM_CALCINED_COKE }]
  ),
  'magnesium-chloride-feed': row(
    0.08, '$/kg', 'screening', 'purchase at the brine magnesium-compound sale price',
    'Purchased magnesium chloride at the same $0.08/kg the brine and sea-salt plants sell their magnesium coproduct for (brine Mg compound / MgCl₂ hexahydrate band), counted per kg of MgCl₂. Drying it to anhydrous cell feed is inside the magnesium unit, not this price. Screening; not Mg metal and not a contract.',
    [{ label: 'USGS MCS magnesium compounds (family; brine compound screening mid $0.08/kg — not Mg-metal)', url: USGS_MG }]
  ),
  rutile: row(
    1.14, '$/kg', 'cited', 'USGS MCS 2026 rutile f.o.b. Australia 2025e',
    'USGS MCS 2026 titanium mineral concentrates: rutile, bulk, minimum 95% TiO₂, f.o.b. Australia, 2025e $1,140/t → $1.14/kg ($1,300/t in 2024, $1,460/t in 2023; Fastmarkets annual average). Applied per kg of TiO₂, so the ≤ 5% gangue is ignored. Titanium slag (80–95% TiO₂, $880/t) and synthetic rutile are cheaper feeds not modelled. Not a mine contract.',
    [{ label: 'USGS Mineral Commodity Summaries 2026 — Titanium mineral concentrates (rutile ≥ 95% TiO₂ f.o.b. Australia 2025e $1,140/t)', url: USGS_TI_MINERALS_2026 }]
  ),
};

const freightBands = {
  'chile-coast-container': row(
    0.08, '$/kg', 'screening', 'UNCTAD / World Bank maritime freight family',
    'Chile coastal plant → Pacific container offtake OOM (~$80/t). Screening, not a Maersk quote and not inland truck.',
    [
      { label: 'UNCTAD Trade-and-Transport Dataset (maritime freight family; screening container OOM $80/t, not a voyage quote)', url: UNCTAD_TRANSPORT },
      { label: 'World Bank freight logistics (family cite; screening, not a carrier contract)', url: WB_FREIGHT_LOGISTICS },
    ]
  ),
  'bulk-dry-shortsea': row(
    0.03, '$/kg', 'screening', 'UNCTAD / World Bank bulk short-sea family',
    'Short-sea / dry-bulk screening OOM (~$30/t). Not a voyage quote and not inland truck.',
    [
      { label: 'UNCTAD Trade-and-Transport Dataset (bulk/short-sea family; screening ~$30/t, not a voyage quote)', url: UNCTAD_TRANSPORT },
      { label: 'World Bank freight logistics (family cite; screening, not a carrier contract)', url: WB_FREIGHT_LOGISTICS },
    ]
  ),
  'inland-truck-short': row(
    0.01, '$/kg', 'screening', 'Nova Scotia Public Works bulk gravel short-haul family',
    'Short-haul inland truck screening OOM (~$10/t; ~50–100 km gravel/bulk). Not a carrier contract, not a voyage quote, and not a distance/GIS model. Distinct from bulk-dry-shortsea (ocean).',
    [
      { label: 'Nova Scotia Public Works Truck Rates for Haulage of Bulk Material, Table 1 Standard Gravel Tonne KM Rates, effective Feb 1, 2024 (cumulative CAD $/t by distance; screening ~$10/t ≈ $0.01/kg USD OOM for ~50–100 km)', url: 'https://novascotia.ca/tran/publications/asphalt/Truck_Haul_Rates_2024.pdf' },
    ]
  ),
  'cryo-tanker-short': row(
    0.08, '$/kg', 'screening', 'Linde Sweden 2024 liquid-gas price list (cryogenic tanker transport)',
    'Cryogenic liquid-bulk tanker (LOX/LIN class) 0–100 km bracket 0.86 SEK/kg ≈ $0.082/kg at ~10.5 SEK/USD (Jan 2024), rounded to screening $0.08/kg; tariff band 15–200 t/y; not a pipeline, not tube-trailer, not a carrier contract, not a Chile quote, not a distance/GIS model; liquefaction of gaseous electrolyzer O₂ is NOT modeled (freight-only disclosure — real LOX offtake also needs a liquefier, so this understates cost). Distinct from inland-truck-short (bulk solids).',
    [
      { label: 'Linde Gas AB (Sweden), Flytande gaser, industri price list valid 1 Jan 2024 (cryogenic tanker transport 0–100 km 0.86 SEK/kg; screening $0.08/kg; 15–200 t/y band; not a pipeline)', url: LINDE_LOX_TANKER },
    ]
  ),
  none: row(
    0, '$/kg', 'cited', 'plant-gate',
    'Plant-gate: no screening freight adder. Cited as $0/kg transport.',
    [{ label: 'Plant-gate prices; freight adder none ($0/kg)', url: null }]
  ),
};

// sourcePlantKgPerDay: the size of the plant the capex intensity was quoted for, in the intensity's own
// capacity unit per day. The simulator carries the cost to other plant sizes from there (engine/company.js
// classScaleFactors); without it the cost is taken to apply at the recipe's reference size.
function pack({
  capexIntensity, capexIntensityBand, intensityUnit, scaleExponent, refCapacity, precompute,
  sourcePlantKgPerDay,
  fixedOmPercent, variableOm, assetLifeYears, fixedOmPerCapacity,
  quality, source, note, evidence,
}) {
  return {
    capexIntensity,
    capexIntensityBand: capexIntensityBand ?? null,
    intensityUnit,
    scaleExponent: scaleExponent ?? null,
    refCapacity: refCapacity ?? null,
    sourcePlantKgPerDay: sourcePlantKgPerDay ?? null,
    precompute: Boolean(precompute),
    fixedOmPercent: fixedOmPercent ?? 4,
    variableOm: variableOm ?? 0,
    assetLifeYears: assetLifeYears ?? 20,
    fixedOmPerCapacity: fixedOmPerCapacity ?? null,
    quality,
    source,
    note,
    evidence,
  };
}

const packs = {
  minerals: pack({
    capexIntensity: 12, intensityUnit: '$/(kg brine/day)',
    capexIntensityBand: { low: 3, mid: 12, high: 40 },
    fixedOmPercent: 4, variableOm: 0.01, assetLifeYears: 20,
    quality: 'screening', source: 'NREL DLE TEA Table 3 brine-throughput conversion (OSTI 1782801)',
    note: 'installedCapex = 12 $/ (kg brine/day) × capacity (scale exponent omitted). Screening brine-throughput intensity so CAPEX grows with size. Derived from NREL TEA lithium-from-geothermal-brines (OSTI 1782801 / NREL/TP-5700-79178, doi:10.2172/1782801) Table 3 / Ventura modeled Salton Sea IX: ~$52.3M CAPEX, 20,000 t/y LCE, Li ~400 mg/L, recovery ~90%. LCE/Li ≈ 5.323 → Li mass ≈ 3.76e6 kg/y → brine ≈ 1.04e7 m³/y ≈ 2.86e7 kg brine/day (ρ≈1) → ≈ $1.83 /(kg brine/day) (optimistic modeled). Same NREL table peer PEAs, converted the same way (screening arithmetic, not independent bankable quotes): EnergySource ~$15, Standard Lithium ~$6, Vulcan ~$10, Lake Resources Kachi ~$11, E3 Metals ~$4 /(kg brine/day). Literature DLE brine-throughput band ≈ $2–15 /(kg brine/day). Multi-product Dead Sea minerals hub ≠ Salton Sea Li-only DLE. Screening mid $12 is peer-PEA central (~$10–15); band low $3 / mid $12 / high $40 (conservative FOAK / multi-product uplift). Dead Sea demo scale (1e5 kg brine/day) is cash-positive at this mid because 4% fixed O&M tracks installed CAPEX. Even mid=20 stays cash+; high=40 is cash−. Screening OOM, not bankable.',
    evidence: [
      { label: 'NREL TEA: lithium from geothermal brines (OSTI 1782801 / NREL/TP-5700-79178); Table 3 Ventura IX + same-table peer PEAs (not independent bankable quotes)', url: NREL_DLE, doi: '10.2172/1782801' },
    ],
  }),
  'chlor-alkali': pack({
    capexIntensity: 1500, intensityUnit: '$/(kg NaOH/day)',
    fixedOmPercent: 4, variableOm: 0.05, assetLifeYears: 20,
    quality: 'screening', source: 'chlor-alkali TEA order',
    note: 'installedCapex = 1500 $/ (kg NaOH/day) × capacity (scale exponent omitted). Chlor-alkali plant TEA order (~$1k/(kg/day) is world-scale OOM; this screening intensity is conservative for small plants). Not a vendor quote.',
    evidence: [{ label: 'Chlor-alkali CAPEX intensity screening ~$1500/(kg NaOH/day); not a vendor quote', url: null }],
  }),
  'bromine-recovery': pack({
    capexIntensity: 800, intensityUnit: '$/(kg Br2/day)',
    fixedOmPercent: 4, variableOm: 0.03, assetLifeYears: 20,
    quality: 'screening', source: 'bromine recovery TEA order',
    note: 'installedCapex = 800 $/ (kg Br₂/day) × capacity (scale exponent omitted). Bromine-recovery CAPEX intensity screening. Not a vendor quote.',
    evidence: [{ label: 'Bromine-recovery CAPEX intensity screening ~$800/(kg Br₂/day)', url: null }],
  }),
  'solar-salt-ponds': pack({
    // Mardie as being built: A$1,443M "salt-first" budget for 5.35 Mt/yr of salt, port included, potash plant
    // left out. At 0.65 US$/A$: US$938M → US$175 per t/yr → $64/(kg salt/day); ÷ ~45 kg seawater per kg salt.
    capexIntensity: 64 / 45, intensityUnit: '$/(kg seawater/day)',
    sourcePlantKgPerDay: 45 * 5.35e9 / 365, // Mardie: 5.35 Mt/yr of salt, as seawater processed
    fixedOmPercent: 3, variableOm: 0.0002, assetLifeYears: 30,
    quality: 'screening', source: 'Mardie salt project (Pilbara) as being built: salt-first budget ÷ salt capacity',
    note: 'Solar salt ponds, harvesters, wash plant and port at 14,700 t/day of salt: the Mardie project is being built to a "salt-first" budget of A$1,443M including contingency (Canaccord Genuity, April 2025) for up to 5.35 Mt/yr of industrial salt (BCI Minerals annual report 2025) → A$270 (US$175 at 0.65) per t/yr → $64/(kg salt/day), quoted per kg seawater/day at ~45 kg seawater per kg salt. The 2020 feasibility study had A$779M for 4.4 Mt/yr with a potash plant; the budget has since nearly doubled. The export port is inside the figure, so a small works selling by road is overcharged for a jetty it would not build and undercharged for nothing else known. Cross-check: BCI expects A$286M a year of EBITDA at steady state, a 5.0-year payback on the budget. Variable O&M $0.0002/kg seawater ≈ $9/t salt for harvesting and washing (screening).',
    evidence: [
      { label: 'Canaccord Genuity, BCI Minerals March quarter 2025 — total "salt-first" budget of A$1,443M incl. contingency; Asian salt import contracts ~US$56/t CIF (ex China), China US$50/t CIF', url: 'https://www.bciminerals.com.au/wp-content/uploads/2026/01/UTF-8Canaccord_Genuity__BCI_Minerals_MarQ25_report.pdf' },
      { label: 'BCI Minerals Annual Report 2025 — Mardie up to 5.35 Mt/yr of industrial salt, A$286M EBITDA a year at steady state', url: 'https://www.bciminerals.com.au/wp-content/uploads/2026/01/BCI_Minerals_Annual_Report_2025_DIGITAL_SPREADS_FINAL.pdf' },
      { label: 'Mardie salt and potash project, Australia — 2020 DFS total capex A$779M, 4.4 Mtpa salt + 120 ktpa SOP (superseded)', url: 'https://www.miningweekly.com/article/mardie-salt-and-potash-project-australia-2020-09-25' },
    ],
  }),
  'asu-oxygen': pack({
    // $73/(kg O₂/day) installed (Thunder Said Energy base case $200 per t/yr of oxygen), quoted per
    // kg of N₂ processed because the ASU unit is sized on nitrogen: × 0.297 kg O₂ per kg N₂.
    capexIntensity: 73 * 0.297, intensityUnit: '$/(kg N2/day processed)',
    fixedOmPercent: 3, variableOm: 0, assetLifeYears: 25,
    quality: 'screening', source: 'Thunder Said Energy cryogenic ASU base case',
    note: 'Cryogenic oxygen ASU: installed $200 per t/yr of O₂ ≈ $73/(kg O₂/day), expressed per kg N₂/day processed (0.297 kg O₂ out per kg N₂ at 0.95 O₂ / 0.98 N₂ recovery). Thunder Said Energy base case (oxygen ~$100/t). Screening, not a vendor quote.',
    evidence: [{ label: 'Thunder Said Energy, Costs of cryogenic air separation — base case $200/Tpa capex', url: 'https://thundersaidenergy.com/downloads/cryogenic-air-separation-the-economics/' }],
  }),
  asu: pack({
    capexIntensity: 400, intensityUnit: '$/(kg N2/day)',
    fixedOmPercent: 4, variableOm: 0.02, assetLifeYears: 20,
    quality: 'screening', source: 'ASU TEA order',
    note: 'installedCapex = 400 $/ (kg N₂/day) × capacity (scale exponent omitted). Air-separation CAPEX intensity screening. Not a vendor quote.',
    evidence: [{ label: 'ASU CAPEX intensity screening ~$400/(kg N₂/day)', url: null }],
  }),
  ammonia: pack({
    capexIntensity: 2000, intensityUnit: '$/(kg NH3/day)',
    fixedOmPercent: 4, variableOm: 0.05, assetLifeYears: 20,
    quality: 'screening', source: 'Haber–Bosch / e-ammonia OOM',
    note: 'installedCapex = 2000 $/ (kg NH₃/day) × capacity (scale exponent omitted). Haber–Bosch / e-ammonia CAPEX intensity screening OOM (world-scale is cheaper per kg; small e-NH₃ is not). Not a plant quote.',
    evidence: [{ label: 'IEA Ammonia Technology Roadmap (family cite; screening CAPEX intensity)', url: IEA_NH3 }],
  }),
  urea: pack({
    capexIntensity: 1200, intensityUnit: '$/(kg urea/day)',
    fixedOmPercent: 4, variableOm: 0.03, assetLifeYears: 20,
    quality: 'screening', source: 'small-plant urea island OOM',
    note: 'installedCapex = 1200 $/ (kg urea/day) × capacity (scale exponent omitted). ≈ $3.3k per annual tonne × 365/1000 rounded. Small-plant urea island OOM; world-scale is cheaper; not a Stamicarbon/Saipem quote. Linear intensity.',
    evidence: [
      { label: 'IEA Ammonia Technology Roadmap (fertilizer-family cite; screening urea-island CAPEX intensity, not a Stamicarbon quote)', url: IEA_NH3 },
      { label: 'USGS MCS 2025 nitrogen (fixed) — fertilizer-family context; CAPEX intensity is screening OOM', url: USGS_N },
    ],
  }),
  mto: pack({
    capexIntensity: 365, intensityUnit: '$/(kg olefin/day)',
    fixedOmPercent: 4, variableOm: 0.03, assetLifeYears: 20,
    quality: 'screening', source: 'IEA Future of Petrochemicals annex, $1,000 per t/y; Yankuang 2024 and S-MTO cross-checks',
    note: 'installedCapex = 365 $/(kg olefin/day) × capacity ≈ $1,000 per annual tonne, the IEA Future of Petrochemicals annex figure for methanol-to-olefins (2016 dollars). Cross-checks: Yankuang Energy\'s 2024 filing puts an 800 kt/y MTO unit with 400 kt/y each of PE and PP, 1-butene, a small cracker and offsites at CNY 9.574 bn ($1,660/t·y at 7.1957); taking out this file\'s PE and PP packs at the 0.8 China factor leaves about $810/t·y, $1,010 on the US basis. Sinopec put a 1.8 Mt/y (methanol feed) S-MTO plant at RMB 2.6 bn at 2015 Chinese prices, about $690/t·y of olefin, $870 on the US basis. UOP: about 10% below a steam cracker for the same olefin. Chen et al. 2022 (TCI $371.35M for 740 kt/y of olefins, $501/t·y) is the low end. Yield and energy are the unit\'s (2.96 kg methanol per kg, 2.64 kWh/kg).',
    evidence: [
      { label: 'IEA, The Future of Petrochemicals, methodological annex, Table A.3 — methanol to olefins $1,000 per t/y', url: 'https://iea.blob.core.windows.net/assets/bde8f9aa-d14e-412b-a8c2-fc90f6650eff/The_Future_of_Petrochemicals_Methodological_Annex.pdf' },
      { label: 'Yankuang Energy announcement 临2024-077 (25 Oct 2024) — CNY 9.574 bn for 800 kt/y MTO, 400 kt/y PE, 400 kt/y PP, 15 kt/y 1-butene, 50 kt/y cracking and offsites', url: 'https://newsfile.moomoo.com/public/NN-PersistNoticeAttachment/7781/20241025/11415295-0.PDF' },
      { label: 'ppPLUS S-MTO summary — 1.8 Mt/y S-MTO plant about RMB 2.6 bn at 2015 Chinese prices', url: 'https://portfolio-pplus.com/Technologies/Details/223' },
      { label: 'Chen et al. 2022 industrial-scale MTO TEA — TCI $371.35 MM for 0.367+0.373 MM MTPA olefins (low end)', url: CHEN_MTO_2022, doi: '10.1016/j.jtice.2021.07.039' },
      { label: 'Tian et al., ACS Catal. 2015 — DMTO: 2.96 t methanol per t of ethylene plus propylene at Shenhua Baotou', url: 'https://pubs.acs.org/doi/10.1021/acscatal.5b00007' },
    ],
  }),
  'ft-liquids': pack({
    capexIntensity: 443, intensityUnit: '$/(kg liquid/day)',
    fixedOmPercent: 4, variableOm: 0.03, assetLifeYears: 20,
    quality: 'screening', source: 'IEA Future of Hydrogen FT 890 USD/kWliquid',
    note: 'installedCapex = 443 $/ (kg liquid/day) × capacity (scale exponent omitted). IEA G20 Hydrogen assumptions annex (2019, corr. 2020) Fischer-Tropsch CAPEX 890 USD2017/kW_liquid (today). Converted with IPCC/IEA diesel NCV 43.0 MJ/kg: 890 / (86400/43000) = $443/(kg liquid/day). Synthesis island including RWGS-in-island, not electrolyzer. IEA annual OPEX 4% of CAPEX (house fixedOm); IEA lifetime 30 y, house pack 20. Linear small-plant OOM. Not a Sasol/Shell quote and not a green-premium pack.',
    evidence: [
      { label: 'IEA The Future of Hydrogen (2019) — FT synthesis family; CAPEX 890 USD/kW_liquid in the assumptions annex', url: IEA_H2_FUTURE },
      { label: 'IEA G20 Hydrogen assumptions annex (corr. Dec 2020) — FT CAPEX 890 USD2017/kW_liquid, electricity 0.018 GJe/GJliquid, OPEX 4%/y', url: IEA_H2_FUTURE_ANNEX },
      { label: 'IPCC 2006 Guidelines Vol. 2 Table 1.2 — gas/diesel oil NCV 43.0 TJ/Gg used to convert $/kW_liquid → $/(kg/day)', url: IPCC_FUEL_NCV },
    ],
  }),
  swro: pack({
    capexIntensity: 1500, intensityUnit: '$/(m³/day)',
    fixedOmPercent: 3, variableOm: 0, assetLifeYears: 20,
    quality: 'screening', source: 'SWRO TEA $/m³-d band',
    note: 'installedCapex = 1500 $/ (m³/day) × capacity (scale exponent omitted). Screening mid of large-plant SWRO CAPEX ~$1,000–2,500 per m³/day (Ghaffour 2013; Voutchkov 2018; NREL WaterTAP plant examples e.g. Ashkelon ~$1,400/(m³/d)). Not a vendor quote. Model SWRO capacity is m³/day.',
    evidence: [
      { label: 'Ghaffour et al. 2013 desalination cost review (DOI)', url: GHAFFOUR_2013, doi: '10.1016/j.desal.2013.08.011' },
      { label: 'Voutchkov 2018 SWRO energy/cost family (DOI)', url: VOUTCHKOV_2018, doi: '10.1016/j.desal.2017.10.033' },
    ],
  }),
  electrolyzer: pack({
    capexIntensity: 3250, intensityUnit: '$/(kg H2/day)',
    fixedOmPercent: 3, variableOm: 0.03, assetLifeYears: 10,
    quality: 'screening', source: 'DOE/NREL electrolyzer $/kW band',
    note: 'installedCapex = 3250 $/ (kg H₂/day) × capacity (scale exponent omitted). Derived from DOE/NREL installed PEM band ~$1,500/kW × 52 kWh/kg / 24 h (NREL FY24 PEM manufacturing: installed ~$1,300–1,700/kW). Capacity basis is kg H₂/day (the unit capacity), not kW. PEM 55 kWh/kg is the same OOM. Not a vendor quote.',
    evidence: [
      { label: 'NREL PEM electrolyzer manufacturing cost (FY24; installed ~$1,300–1,700/kW family)', url: NREL_PEM },
      { label: 'DOE hydrogen production: electrolysis (family cite)', url: DOE_H2 },
    ],
  }),
  dac: pack({
    capexIntensity: 800, intensityUnit: '$/(kg CO2/day)',
    fixedOmPercent: 4, variableOm: 0.05, assetLifeYears: 20,
    quality: 'screening', source: 'IEA DAC / NASEM family',
    note: 'installedCapex = 800 $/ (kg CO₂/day) × capacity (scale exponent omitted). Screening from ~$2,200 per t-y CO₂ (800 ≈ 2200 × 365/1000). IEA DAC 2022 and NASEM 2019 are the family; first-of-kind is higher, nth-of-kind lower. Not a plant quote.',
    evidence: [
      { label: 'IEA Direct Air Capture 2022 (family cite; not a plant quote)', url: IEA_DAC },
      { label: 'NASEM 2019 Negative Emissions Technologies — DAC (DOI)', url: NASEM_DAC, doi: '10.17226/25259' },
    ],
  }),
  sabatier: pack({
    capexIntensity: 300, intensityUnit: '$/(kg CH4/day)',
    fixedOmPercent: 3, variableOm: 0.02, assetLifeYears: 20,
    quality: 'screening', source: 'PtG methanation TEA order',
    note: 'installedCapex = 300 $/ (kg CH₄/day) × capacity (scale exponent omitted). Screening from methanation ~$500/kW × CH₄ LHV ~13.9 kWh/kg / 24 h (Thema et al. 2019 PtG review, 300–500 €/kW family). Synthesis island only — not electrolyzer. Not a vendor quote.',
    evidence: [
      { label: 'Thema, Bauer & Sterner 2019 Power-to-Gas status review (DOI)', url: THEMA_2019, doi: '10.1016/j.rser.2019.06.030' },
    ],
  }),
  methanol: pack({
    capexIntensity: 200, intensityUnit: '$/(kg MeOH/day)',
    fixedOmPercent: 3, variableOm: 0.02, assetLifeYears: 20,
    quality: 'screening', source: 'e-methanol synthesis TEA order',
    note: 'installedCapex = 200 $/ (kg MeOH/day) × capacity (scale exponent omitted). Screening synthesis-island intensity (IRENA renewable methanol / CO₂-to-MeOH TEA family, order $100–400/(kg/day) depending on scale). Excludes electrolyzer and DAC. Not a plant quote.',
    evidence: [
      { label: 'IRENA 2021 Innovation Outlook: Renewable Methanol (family cite)', url: IRENA_MEOH },
    ],
  }),
  'mg-si': pack({
    capexIntensity: 3000, intensityUnit: '$/(kg Si/day)',
    fixedOmPercent: 4, variableOm: 0.02, assetLifeYears: 20,
    quality: 'screening', source: 'MG-Si SAF TEA order',
    note: 'installedCapex = 3000 × capacity. ~$8/kg-year world-scale SAF order × 365 ≈ $3000/(kg/day); linear intensity makes a small pilot look cheap; not a vendor quote; electrical SEC is separate (12 kWh/kg). CAPEX is screening OOM, not from the MDPI 2026 TEA comparison tables (that paper is the 11–13 kWh/kg SAF electrical band; they use 12).',
    evidence: [
      { label: 'MDPI Energies 2026 MG-Si TEA comparison (11–13 kWh/kg SAF electrical; they use 12). CAPEX intensity is screening OOM, not a table quote from this paper', url: MDPI_MGSI },
    ],
  }),
  'aluminium-smelter': pack({
    capexIntensity: 1800, intensityUnit: '$/(kg Al/day)',
    fixedOmPercent: 4, variableOm: 0.05, assetLifeYears: 20,
    quality: 'screening', source: 'Hall–Héroult greenfield TEA order',
    note: 'installedCapex = 1800 × capacity. ~$5000 per annual tonne greenfield order → 5000/1000*365 ≈ 1800 $/(kg/day). Hall–Héroult SEC stays 14 kWh/kg on the unit (IAI-class 13–15). Not a vendor quote. Not Bayer refining.',
    evidence: [
      { label: 'DOE aluminium industry roadmap (family; screening CAPEX intensity, not a vendor quote)', url: DOE_AL },
      { label: 'USGS MCS 2025 aluminum (primary-ingot context; not a smelter contract)', url: USGS_AL },
    ],
  }),
  'bayer-alumina': pack({
    capexIntensity: 500, intensityUnit: '$/(kg Al2O3/day)',
    fixedOmPercent: 4, variableOm: 0.03, assetLifeYears: 20,
    quality: 'screening', source: 'greenfield alumina refinery OOM',
    note: 'installedCapex = 500 × capacity. ~$1370 per annual tonne × 365/1000 ≈ 500 $/(kg Al₂O₃/day). Greenfield alumina-refinery order-of-magnitude; linear small-plant intensity. Not a Hydro/Alcoa quote and not a full Bayer train. SEC is the unit param 3.5 kWh/kg (IAI total-energy-as-electricity proxy), not this pack.',
    evidence: [
      { label: 'IAI metallurgical alumina refining energy intensity (family ~10–12 GJ/t; CAPEX intensity is screening OOM, not an IAI CAPEX quote)', url: IAI_ALUMINA_ENERGY },
      { label: 'USGS MCS 2025 bauxite and alumina (commodity context; screening CAPEX ~$1370/t-y → 500 $/(kg/day), not a refinery quote)', url: USGS_BAUXITE },
    ],
  }),
  polysilicon: pack({
    capexIntensity: 31755, intensityUnit: '$/(kg poly-Si/day)',
    sourcePlantKgPerDay: 6.5e6 / 365, // the 6,500 t/y Siemens plant
    fixedOmPercent: 4, variableOm: 0.03, assetLifeYears: 20,
    quality: 'screening', source: 'TCS Siemens plant TEA order',
    note: 'installedCapex = 31755 × capacity. Derived from ~$87 per annual kg installed for a 6,500 t/y TCS Siemens plant ($565M / 6.5e6 kg-y ≈ $87/kg-y; Renewable Energy World / Ceccaroli–Lohne family) × 365 ≈ 31755 $/(kg/day). Linear small-plant intensity; China nth-of-kind is lower — do not retune to force cash+. Not a vendor quote. Not a full TCS/HCl complex.',
    evidence: [
      { label: 'Renewable Energy World — advancements in commercial polysilicon production (TCS Siemens CAPEX family; screening $87/kg-y)', url: REW_POLYSI },
      { label: 'Fraunhofer ISE — electricity consumption for electronic-grade polysilicon (SEC family 60–71 kWh/kg SoG)', url: FRAUNHOFER_POLYSI },
    ],
  }),
  'pv-module': pack({
    capexIntensity: 700, intensityUnit: '$/(kg module/day)',
    fixedOmPercent: 4, variableOm: 0.03, assetLifeYears: 20,
    quality: 'screening', source: 'module-line CAPEX OOM / NREL manufacturing cost family',
    note: 'installedCapex = 700 × capacity. ~$0.10/W module-line CAPEX × 1000 / 52.7 kg/kWp ≈ $1.90/kg-y × 365 ≈ 693 → 700 $/(kg module/day). Linear small-plant intensity; not a GW fab quote. Assembly/laminator island only — not a cell fab. Screening, not bankable.',
    evidence: [
      { label: 'Fraunhofer ISE Photovoltaics Report (module mass 11.6 kg/m² → 52.7 kg/kWp with ~220 W/m²; CAPEX intensity is screening OOM)', url: FRAUNHOFER_PV_REPORT },
      { label: 'NREL manufacturing cost / solar industry update family (module-fab CAPEX OOM; screening $0.10/W → 700 $/(kg/day))', url: NREL_SOLAR_2025 },
    ],
  }),
  'hydrogen-dri': pack({
    capexIntensity: 800, intensityUnit: '$/(kg Fe/day)',
    fixedOmPercent: 4, variableOm: 0.03, assetLifeYears: 20,
    quality: 'screening', source: 'small shaft/DRI island OOM',
    note: 'installedCapex = 800 × capacity. ≈ $2.2k per annual tonne × 365/1000 rounded. Small shaft/DRI island OOM; world-scale Midrex cheaper; linear intensity; not a Midrex/HYBRIT/Tenova quote. SEC is the unit param 0.7 kWh/kg shaft electricity with purchased H₂, not this pack.',
    evidence: [
      { label: 'USGS MCS 2025 iron and steel (commodity-family context; screening DRI-island CAPEX intensity, not a Midrex quote)', url: USGS_STEEL },
      { label: 'IEA Global Hydrogen Review 2024 (H₂-DRI family context; CAPEX intensity is screening OOM, not a plant quote)', url: IEA_H2 },
      { label: 'DOE hydrogen for industry / electrolysis family (contrast only; this pack is a shaft island with purchased H₂, not an electrolyzer)', url: DOE_H2 },
    ],
  }),
  'pellet-plant': pack({
    capexIntensity: 43, intensityUnit: '$/(kg pellets/day)',
    capexIntensityBand: { low: 20, mid: 43, high: 55 },
    fixedOmPercent: 4, variableOm: 0.006, assetLifeYears: 25,
    quality: 'screening', source: 'merchant DR pellet plant PFS (straight grate) TIC / capacity',
    note: 'installedCapex = 43 × capacity (kg fired pellets/day). Strategic Resources Port Saguenay 4 Mdmt/y DR-grade straight-grate (Metso) pellet plant PFS (BBA, AACE Class 5, Q1 2024): US$470M initial incl. $42M contingency → $117.5/(t/yr) × 0.365 ≈ 43 $/(kg/day). Band: Indian-built straight-grate plants ~$50–60/(t/yr) → ~20; integrated pellet + port complexes ~$150/(t/yr) → 55. Scope: balling (discs/drums), straight-grate induration at ~1,250–1,320 °C, screening, stockyard — not a concentrator or regrind mill. Variable O&M $0.006/kg: bentonite binder (~6 kg/t × ~$100/t) + grate bars, refractory and maintenance consumables. The PFS conversion cost $16.31/dmt = gas $2.56 + electricity $2.09 + labour/maintenance/binder ≈ this pack\'s fixed + variable O&M (~$11/t) plus energy. Heat + electricity is the unit param electricityKWhPerKg 0.14 (total-energy-as-electricity: ~0.35 GJ/t magnetite induration + ~35 kWh/t), not this pack. Linear small-plant intensity; 1.5 t/day is not a 4 Mtpa line. Not a Metso/Primetals quote.',
    evidence: [
      { label: 'Strategic Resources Port Saguenay DR pellet PFS release (12 Mar 2024): 4.0 Mdmt/y, US$470M capex (Class 5, incl. $42M contingency), conversion $16.31/dmt (gas $2.56/t, electricity $1.78 + $0.31/t)', url: SR_SAGUENAY_PFS_RELEASE },
      { label: 'The Deep Dive summary of the Port Saguenay PFS (US$470M, 4 Mtpa, DR pellet premium $70/t)', url: SR_SAGUENAY_PFS_NEWS },
      { label: 'ISIJ International 54(3):596 — mining-system energy ~650 MJ/t for magnetite pellets vs ~1,050 MJ/t for hematite pellets (pelletizing heat family)', url: ISIJ_PELLET_ENERGY },
    ],
  }),
  'titanium-kroll': pack({
    capexIntensity: 8000, intensityUnit: '$/(kg Ti/day)',
    fixedOmPercent: 4, variableOm: 0.04, assetLifeYears: 20,
    quality: 'screening', source: 'small Kroll island OOM',
    note: 'installedCapex = 8000 × capacity. ≈ $21.9k per annual tonne × 365/1000 rounded. Small Kroll island OOM; world-scale cheaper; linear intensity; not a TIMET/VSMPO quote. SEC is the unit param 8 kWh/kg with purchased TiCl₄ + Mg metal, not this pack. Not chloride process from rutile and not Mg recycle electrolysis.',
    evidence: [
      { label: 'USGS MCS 2025 titanium (commodity-family context; screening Kroll-island CAPEX intensity, not a TIMET quote)', url: USGS_TI },
      { label: 'USGS MCS 2026 titanium (family context; CAPEX intensity is screening OOM, not a plant quote)', url: USGS_TI_2026 },
    ],
  }),
  'float-glass': pack({
    capexIntensity: 300, intensityUnit: '$/(kg glass/day)',
    sourcePlantKgPerDay: 600000, // the middle of the 500–700 t/day lines the cost range spans
    fixedOmPercent: 4, variableOm: 0.03, assetLifeYears: 20,
    quality: 'screening', source: 'float-line TIC / capacity peer band',
    note: 'installedCapex = 300 × capacity. Burrows & Fthenakis 2015: new Europe/NA float plant typically $150–200M for a 500–700 t/day line → $214–400/(kg/day); mid ~$300. World-scale 1000 t/day is cheaper (~$141–188/(kg/day) from their 192×1000 tpd / $27–36B doubling band). Linear small-plant intensity; not a Guardian/Xinyi quote and not a tin-bath detail. SEC is the unit param 2.5 kWh/kg (GfE 9.0 MJ/kg total-energy-as-electricity), not this pack.',
    evidence: [
      { label: 'Burrows & Fthenakis 2015 Solar Energy Materials & Solar Cells — new float plant $150–200M, typical line 500–700 t/day (DOI 10.1016/j.solmat.2014.09.028)', url: BURROWS_PV_GLASS, doi: '10.1016/j.solmat.2014.09.028' },
      { label: 'Glass for Europe LCA of float glass (gate-to-gate SEC family; CAPEX intensity is the Burrows conversion, not a GfE CAPEX quote)', url: GFE_FLOAT_LCA },
    ],
  }),
  'lime-kiln': pack({
    // The fuel-fired plant's $128 × 1.05 for electric heat (engine/designs/electric-lime-kiln.js, 'today').
    capexIntensity: 134.4, intensityUnit: '$/(kg lime/day)',
    sourcePlantKgPerDay: 200e6 / 365, // Calcem, Peru: 200,000 t/yr
    capexIntensityBand: { low: 59, mid: 134.4, high: 173 },
    // Refractory, wear parts and bags, taken as the cement plant's $5/t.
    fixedOmPercent: 4, variableOm: 0.005, assetLifeYears: 20,
    quality: 'screening', source: 'Calcem (Unacem / Calidra), Peru: new 200,000 t/yr lime plant for US$70M, × 1.05 for electric heat',
    note: 'installedCapex = 134.4 × capacity at 548 t/day: $128 for a fuel-fired plant × 1.05 to heat it with electricity. The $128 is the Calcem plant at Condorcocha, Peru, a new 200,000 t/yr vertical-kiln lime plant for US$70 million, due in 2027 (IDB Invest, Dec 2025). The other whole plant found agrees once scaled: Caltek, Colombia, 90,000 t/yr for US$40M in 2018 is $162 per kg/day at 247 t/day, $144 at 548 t/day by the 0.85 scale law. Kilns added to a plant that already has its quarry, crushing and dispatch cost about half: Carmeuse Winchester, Virginia, two 400 t/day shaft kilns for $45M in 2016 ($56 per kg/day); Graymont Pleasant Gap, Pennsylvania, a 1,200 short ton/day rotary kiln for $69M around 2005 ($63). All four burn fuel. The electric plant is built up from them in engine/designs/electric-lime-kiln.js: the fuel-fired plant less its fuel train (4.6% of the plant) plus electric heaters with their power supply at $240 per kW of heat (an electric air heater in a bottom-up Australian study; generic industrial heaters are quoted at $500–1,000/kW, which would make it × 1.15 to 1.35), giving × 1.05. The split of the kiln section into fuel train, gas handling and kiln is an estimate. No electric lime plant has published its cost: the first commercial electric lime kiln (SMA Mineral with SaltX and thyssenkrupp Polysius, Norway, 40,000 t/yr, €24M from Enova, total cost not published) is due in 2027. Costs are in the dollars of their year, not inflated. Energy is the unit param 1.19 kWh/kg, not this pack.',
    evidence: [
      { label: 'IDB Invest (16 Dec 2025) — Calcem lime plant, Peru: investment of $70 million, initial capacity 200,000 t/yr', url: 'https://idbinvest.org/en/news-media/idb-invest-finances-calcem-boost-lime-production-peru' },
      { label: 'Global Cement (23 Feb 2018) — Grupo Argos and Grupo Calidra inaugurate a US$40M lime plant at Puerto Triunfo, Colombia, 90,000 t/yr', url: 'https://www.globalcement.com/news/7874-grupo-argos-and-grupo-calidra-inaugurate-us-40m-lime-plant' },
      { label: 'Industrial Info (30 Jun 2016) — Carmeuse Winchester, Virginia: $45 million for two 400 t/day vertical lime kilns at an existing plant', url: 'https://www.industrialinfo.com/news/article/carmeuse-commissions-new-lime-kilns-in-virginia--252935' },
      { label: 'Graymont — $69 million kiln at Pleasant Gap, Pennsylvania (capacity 1,200 short tons/day per Industrial Info, 12 Sep 2006)', url: 'https://www.graymont.com/press/graymont-unveils-69-million-investment-in-pleasant-gap/' },
      { label: 'Processes 10(6):1070, Bottom-Up Estimates of the Cost of Supplying High-Temperature Industrial Process Heat from Intermittent Renewable Electricity and Thermal Energy Storage in Australia — electric air heater assumed at US$240/kW_th', url: 'https://www.mdpi.com/2227-9717/10/6/1070' },
      { label: 'Global Cement (5 Aug 2025) — thyssenkrupp Polysius to supply the electric kiln for SMA Mineral\'s 40,000 t/yr zero-emission quicklime plant in Norway; €24M from Enova (total cost not stated)', url: 'https://www.globalcement.com/news/19719-thyssenkrupp-polysius-to-supply-kiln-for-zero-emission-quicklime-plant' },
      { label: 'EU lime benchmark study (Ecofys/Fraunhofer for the European Commission), table 3 — parallel-flow regenerative kilns 3.6–4.2 GJ/t lime (energy family; not a capex source)', url: EU_LIME_BENCHMARK },
    ],
  }),
  cement: pack({
    capexIntensity: 60, intensityUnit: '$/(kg cement/day)',
    sourcePlantKgPerDay: 2e9 / 365, // the published plants make 1.5–3 Mt/yr
    capexIntensityBand: { low: 35, mid: 60, high: 90 },
    // Non-fuel, non-power, non-raw-material variable O&M (refractories, grinding media, explosives,
    // wear parts): ~$5/t. LC3 India 2016 puts the whole cost of clinker at ₹1,100–1,600/t
    // (~$16–24/t) including fuel, power and raw materials, which bounds it.
    fixedOmPercent: 4, variableOm: 0.005, assetLifeYears: 20,
    quality: 'screening', source: 'dry-process grey cement / clinker plant TIC peer band',
    note: 'installedCapex = 60 × capacity at 2 Mt/yr. $/(kg/day) = 0.365 × TIC $M / Mtpa. Published dry-process grey integrated/clinker plants cluster ~$32–79: Dugongo Nacala $192M/2.2 Mtpa cement $32; Samarkand $313M/3 Mtpa $38; PPC Riebeeck $159M/1.5 Mtpa $39 (brownfield); Bamburi Matuga $250M/1.6 Mtpa clinker $57; Cemex Solid original $235M/1.5 Mtpa $57 (2nd line); Dugong Matutuíne $330M/1.8 Mtpa $67; Cemex Solid revised $323M/1.5 $79. Independent industry greenfield $120–250/t-y clinker → $44–91/(kg/day). Screening mid $60. India+40 MW CPP plants and EPC-only equipment contracts excluded. Linear small-plant intensity; 1000 kg/day is not a 5,000 tpd line. SEC is the unit param 1.05 kWh/kg (electricity-as-total-energy), not this pack. Not a quarry concession and not CCUS.',
    evidence: [
      { label: 'Industry greenfield dry-process $120–250 per tonne of annual clinker capacity (quarry-to-pack) → $44–91/(kg/day)', url: CEMENT_CAPEX_BENCH },
      { label: 'Cemex Solid Cement (Antipolo) integrated line 1.5 Mtpa cement; project cost revised $235M → $323M (PSE disclosure) → $57–79/(kg/day)', url: CEMEX_SOLID_TIC },
      { label: 'Samarkand Cement 3 Mt/yr kiln, plant US$313m → $38/(kg/day); OPC M-400/M-500', url: SAMARKAND_CEMENT_TIC },
      { label: 'Dugong Cimentos Matutuíne 1.8 Mt/yr integrated, US$330m → $67/(kg/day)', url: DUGONG_CEMENT_TIC },
      { label: 'IEA-ETSAP cement brief — dry 5-stage preheater/precalciner 1 Mtpa ~€263/t-y (2010 €) as a Western-Europe supporting point, not the pack mid', url: IEA_ETSAP_CEMENT },
      { label: 'IPCC 2006 Vol. 3 Ch. 2 — default 0.52 t process CO2 / t clinker (mass-close family; not a CAPEX quote)', url: IPCC_CEMENT_CO2 },
      { label: 'IEA Cement (archived) — thermal ~3.4–3.5 GJ/t clinker; electricity ~105 kWh/t cement (SEC family; CAPEX is the TIC peer band)', url: IEA_CEMENT_ARCHIVE },
      { label: 'ECRA Technology Papers 2022 — GCCA GNR 2019 grey clinker 3,460 MJ/t; cement electricity ~102 kWh/t (SEC family)', url: ECRA_CEMENT_2022 },
    ],
  }),
  'copper-ew': pack({
    capexIntensity: 750, intensityUnit: '$/(kg Cu/day)',
    sourcePlantKgPerDay: 76e6 / 365, // the 76 kt/y design
    capexIntensityBand: { low: 600, mid: 750, high: 900 },
    fixedOmPercent: 4, variableOm: 0.03, assetLifeYears: 20,
    quality: 'screening', source: 'SX-EW plant line-item TIC / cathode capacity peer band',
    note: 'installedCapex = 750 × capacity. $/(kg/day) = TIC / (tpy × 1000/365). Published SX-EW plant line items with t/y cathode cluster ~$630–880: Ivanhoe Santa Cruz 2026 PFS SX/EW $132M / 76 kt/y design $634; Gunnison 2024 PEA SX-EW plant $145M / 175 Mlb/y $667; Gunnison 2026 PEA SX+TF+EW $170M / 175 Mlb/y $782; Southern Copper El Pilar 2022 FS SX+TF+EW $75.6M / 31,752 t/y $869; Marimaca 2025 DFS SX/TF/EW $121M / 50 kt/y $883. Screening mid $750. Direct SX-EW area costs, not mine/heap/crushing and not allocated project-wide EPCM. Florence remaining $67M excluded (sunk equipment). Whole-project TICs excluded. Linear small-plant intensity; 1000 kg/day is not a 50 kt/y tankhouse. SEC is the unit param 2.2 kWh/kg, not this pack. Not a smelter and not a heap pad.',
    evidence: [
      { label: 'Ivanhoe Electric Santa Cruz S-K 1300 PFS 2026 — SX/EW $132M initial, design 76 kt/y cathode → $634/(kg/day)', url: SANTA_CRUZ_PFS_2026 },
      { label: 'Marimaca Oxide Deposit NI 43-101 DFS 2025 — SX/TF/EW $121M, 50 kt/y cathode → $883/(kg/day)', url: MARIMACA_DFS_2025 },
      { label: 'Southern Copper El Pilar S-K 1300 FS 2022 — SX $24.2M + tank farm $11.7M + EW $39.8M = $75.6M, EW design 31,752 t/y → $869/(kg/day)', url: EL_PILAR_FS_2022 },
      { label: 'Gunnison Open Pit PEA 2024 (M3) — SX-EW plant $145M (SX + tank farm + EW + reagents), 175 Mlb/y → $667/(kg/day)', url: GUNNISON_PEA_2024 },
      { label: 'USGS MCS 2026 copper — LME grade A cash 2025e 440 ¢/lb (sale family; CAPEX is the SX-EW line-item band)', url: USGS_COPPER },
      { label: 'Copper electrowinning practice — typical 1900–2000 kWh/t Cu (SEC family; CAPEX is the TIC peer band)', url: CU_EW_SEC_PRACTICE },
    ],
  }),
  'iac-leach': pack({
    capexIntensity: 18250, intensityUnit: '$/(kg REO/day)',
    fixedOmPercent: 4, variableOm: 0.05, assetLifeYears: 20,
    quality: 'screening', source: 'leach+precip+calcine screening OOM, no SX',
    note: 'installedCapex = 18250 × capacity. ~$50,000 per annual tonne REO × 365/1000 ≈ 18250 $/(kg REO/day). Order-of-magnitude for leach+precip+calcine without SX. Chinese in-situ is lower; a Western greenfield with water treatment is higher. Linear small-plant intensity makes a pilot look cheap — do not retune. Not a Serra Verde financing quote (DFC $565m is not this intensity). Brazil / Goiás is unmapped in capexMultiplierByRegion so CAPEX× stays 1 (do not add a brazil region). Screening, not bankable.',
    evidence: [
      { label: 'Deng & Kendall 2019 ionic-clay LCI (DOI) — intensities, not CAPEX', url: 'https://doi.org/10.1007/s11367-019-01582-1' },
      { label: 'Screening ~$50k per annual tonne REO for leach+precip+calcine without SX → 18250 $/(kg/day)', url: null },
    ],
  }),
  'ree-chromatography': pack({
    capexIntensity: 27375, intensityUnit: '$/(kg separated REO/day)',
    fixedOmPercent: 4, variableOm: 0.05, assetLifeYears: 20,
    quality: 'screening', source: 'ARC-1-style chromatography screening proxy band',
    note: 'installedCapex = 27375 × capacity. proxy band · not a Maglut ARC-1 quote · Maglut has not published kWh/kg or CAPEX. Point $75,000 per annual tonne sits between the repo leach-without-separation screening (~$50,000/t-y, pack iac-leach) and the Honaker/NETL 2020 full coal-to-REE plant ($126 million / 825 t/y ≈ $153,000/t-y). Wide peer band about $25,000–$150,000 per annual tonne. Linear small-plant intensity. Not bankable. US West / California aliases to texas so CAPEX× stays 1. SEC is the unit param 5 kWh/kg, not this pack. The 5 kWh/kg point is the Talens Peiró & Villalba JOM 2013 solvent-extraction electricity order (15.6–22.7 GJ/t REM ≈ 4.3–6.3 kWh/kg), used as a peer proxy because chromatography papers do not publish plant kWh/kg. NETL IX LCI pumping is about 4.24 Wh/kg and is a lab pumping floor, not this default. Andersson et al. IECR 2014 MCSGP reports productivity (~0.38 g/L/h at ~90% yield), not electricity.',
    evidence: [
      { label: 'Talens Peiró & Villalba JOM 2013 — SX electricity order 15.6–22.7 GJ/t REM (peer proxy, not chromatography kWh/kg)', url: 'https://link.springer.com/article/10.1007/s11837-013-0719-8' },
      { label: 'Andersson et al. IECR 2014 MCSGP — productivity (~0.38 g/L/h at ~90% yield), not electricity', url: 'https://doi.org/10.1021/ie5023223' },
      { label: 'NETL IX LCI pumping ~4.24 Wh/kg (lab pumping floor, not this default)', url: 'https://www.osti.gov/servlets/purl/1509123' },
      { label: 'Honaker / NETL 2020 full coal-to-REE plant ($126 million / 825 t/y ≈ $153,000/t-y)', url: 'https://www.netl.doe.gov/sites/default/files/2020-10/20VPRREE_Honaker_2.pdf' },
      { label: 'Ferro-Alloy Resources RNS — US strategic rare earths separation company MOU (company-reported pilot, not a CAPEX quote)', url: 'https://www.investegate.co.uk/announcement/rns/ferro-alloy-resources-limited-npv--far/us-strategic-rare-earths-separation-company-mou/9787733' },
      { label: 'Mining Technology — Maglut chromatography rare-earth processing US (press, not a kWh/kg or CAPEX quote)', url: 'https://www.mining-technology.com/news/maglut-chromatography-rare-earth-processing-us/' },
    ],
  }),
  'ree-sx': pack({
    capexIntensity: 43800, intensityUnit: '$/(kg separated REO/day)',
    fixedOmPercent: 4, variableOm: 0.05, assetLifeYears: 20,
    quality: 'screening', source: 'peer SX separation-island screening',
    note: 'installedCapex = 43800 × capacity. Peer SX separation-island screening. $120,000 per annual tonne × 365/1000 = 43800 $/(kg separated REO/day). Point $120,000/t-y sits above the Maglut chromatography proxy ($75,000/t-y, pack ree-chromatography) and below the Honaker/NETL 2020 full coal-to-REE plant (~$153,000/t-y). Maglut press claims a relative cost advantage versus SX — this pack is the more expensive peer, not a Maglut undercut. Linear small-plant intensity. Not a Lynas/MP Materials/Mountain Pass quote. Not bankable. SEC is the unit param 5.3 kWh/kg (Talens Peiró & Villalba JOM 2013 SX electricity mid of 15.6–22.7 GJ/t REM = 4.33–6.31 kWh/kg → 5.3), not this pack. US West / California aliases to texas so CAPEX× stays 1.',
    evidence: [
      { label: 'Talens Peiró & Villalba JOM 2013 — SX electricity 15.6–22.7 GJ/t REM (native SEC mid 5.3 kWh/kg, not this CAPEX)', url: 'https://link.springer.com/article/10.1007/s11837-013-0719-8' },
      { label: 'Honaker / NETL 2020 full coal-to-REE plant (~$153,000/t-y upper peer; this pack is $120,000/t-y separation-island screening)', url: 'https://www.netl.doe.gov/sites/default/files/2020-10/20VPRREE_Honaker_2.pdf' },
      { label: 'USGS Mineral Commodity Summaries 2026 — Rare earths (separated-oxide price context, not a plant quote)', url: 'https://pubs.usgs.gov/periodicals/mcs2026/mcs2026-rare-earths.pdf' },
      { label: 'ORNL MSX — membrane solvent extraction scale context only; not this CAPEX', url: 'https://www.ornl.gov/publication/process-scale-energy-efficient-membrane-solvent-extraction-process-rare-earth-recycling' },
    ],
  }),
  bioforge: pack({
    capexIntensity: 438, intensityUnit: '$/(kg gluconic/day)',
    sourcePlantKgPerDay: 75e6 / 365, // the 75,000 t/y Marshall facility
    fixedOmPercent: 4, variableOm: 0, assetLifeYears: 20,
    quality: 'screening', source: 'C&EN 8 Nov 2023 Solugen Marshall investment floor',
    note: 'installedCapex = 438 × capacity. C&EN 8 Nov 2023 "at least $90 million" for the then-75,000 t/y Marshall facility. $90e6/75e6 kg/y = $1.20/(kg·y) × 365 = $438/(kg/day). Stated investment floor, not a TIC. DOE LPO $213.6M conditional commitment (Jun 2024) is a loan guarantee, NOT installed CAPEX — do not use it as the intensity. ADM Apr 2024 "up to 120 kta" has no new dollar figure — do not recompute. Linear small-plant intensity. Not bankable. US Midwest aliases to texas so CAPEX× stays 1.0 (Texas/US Gulf baseline); not a Minnesota location factor and not an Xcel tariff.',
    evidence: [
      { label: 'C&EN 8 Nov 2023 — Solugen expand biobased chemical production; "at least $90 million" for then-75,000 t/y Marshall', url: 'https://cen.acs.org/business/biobased-chemicals/Solugen-expand-biobased-chemical-production/101/web/2023/11' },
      { label: 'Solugen — $213.6M DOE LPO conditional commitment (Jun 2024); loan guarantee, not installed CAPEX', url: 'https://solugen.com/blog/2024/06/13/solugen-secures-conditional-commitment-for-213-6m-doe-loan-guarantee-bolstering-u-s-leadership-in-green-manufacturing-and-domestic-chemical-production/' },
      { label: 'DOE EA-2246 Solugen Inc. Bioforge Marshall Project, Marshall, Minnesota', url: 'https://www.energy.gov/nepa/doeea-2246-solugen-inc-bioforge-marshall-project-marshall-minnesota' },
      { label: 'DOE LPO EA/FONSI PDF — Bioforge Marshall', url: 'https://www.energy.gov/sites/default/files/2024-03/Solugen%20LPO%20EA_FONSI_Signed.pdf' },
      { label: 'ADM 8 Apr 2024 — Solugen breaks ground on Bioforge Marshall; "up to 120 kta", no new dollar figure', url: 'https://www.adm.com/en-us/news/news-releases/2024/4/solugen-breaks-ground-on-bioforge-marshall-facility-bolstering-u-s.--biomanufacturing-capabilities/' },
    ],
  }),

  // Utility CAPEX packs (screening). Capacity basis = installed duty (m³/day or Nm³/day).
  'pe-polymerization': pack({
    capexIntensity: 330, intensityUnit: '$/(kg/day)',
    sourcePlantKgPerDay: 260e6 / 365, // the BREF 250 kt/y plant and Unipetrol's 270 kt/y PE3
    fixedOmPercent: 4, variableOm: 0.03, assetLifeYears: 20,
    quality: 'screening', source: 'EU BREF Polymers 2007 plant costs, escalated; Unipetrol PE3',
    note: 'installedCapex = 330 $/(kg PE/day) × capacity ≈ $900 per annual tonne. EU BREF Polymers 2007 Table 3.14 gives a 250 kt/y gas-phase LLDPE plant at $105–114M in 1996–2000 dollars ($440/t·y), roughly doubled to today; the 270 kt/y Unipetrol PE3 unit was a €213M contract (€790/t·y). Energy (the unit param) is the BREF survey of direct energy, 570–700 kWh/t, power and steam together (Hydrocarbon Processing 2010: Hostalen 450 kWh/t of power with extrusion, Spherilene 410); monomer 1.008–1.027 kg/kg. Variable O&M $0.03/kg: catalyst and chemicals $2–10/t for slurry-loop PE (Phillips, 2001 dollars) and $23/t for LDPE (EniChem), plus stabilizers, for which no figure was found (an estimate).',
    evidence: [{ label: 'EU BREF Polymers 2007 — Tables 3.11, 3.13, 3.14: monomer 1,008–1,027 kg/t, direct energy 570–700 kWh/t, gas-phase plant costs', url: 'https://eippcb.jrc.ec.europa.eu/sites/default/files/2019-11/pol_bref_0807.pdf' },
      { label: 'Hydrocarbon Processing, Petrochemical Processes 2010 — polyethylene licences: Hostalen 450 kWh/t incl. extrusion, Mitsui CX 315, Spherilene 410', url: 'https://fenix.tecnico.ulisboa.pt/downloadFile/1689468335700318/Petrochemical%20Processes%202010.pdf' },
      { label: 'Univation UNIPOL PE process — below 25 bar, about 90 °C', url: 'https://www.oilngasprocess.com/petrochemical/polyethylene-process-by-univation-technologies-llc.html' }],
  }),
  'mtp': pack({
    capexIntensity: 365, intensityUnit: '$/(kg/day)',
    fixedOmPercent: 4, variableOm: 0.03, assetLifeYears: 20,
    quality: 'screening', source: 'the mto pack of this file, per kg of light olefin',
    note: 'installedCapex = 365 $/(kg propylene/day) × capacity: the same cost per kg of light olefin as the mto pack (IEA, $1,000 per annual tonne), since methanol-to-propylene and methanol-to-olefins are one kind of plant with a different catalyst and recycle. The unit takes the DMTO yield, 2.96 kg methanol per kg of light olefin (Tian et al. 2015), and burns the by-products for no credit; a dedicated Lurgi MTP plant uses 3.5 kg methanol per kg of propylene and sells 0.39 kg of gasoline and 0.09 of LPG beside it (Koempel & Liebner 2007).',
    evidence: [{ label: 'IEA, The Future of Petrochemicals, methodological annex — Tables A.3 and A.5: methanol-to-olefins $1,000 per t/y, fuel 11.4 GJ/t, steam −2.1, electricity 0.2 GJ/t', url: 'https://iea.blob.core.windows.net/assets/bde8f9aa-d14e-412b-a8c2-fc90f6650eff/The_Future_of_Petrochemicals_Methodological_Annex.pdf' },
      { label: 'Tian et al., ACS Catal. 2015 — DMTO: 2.96 t methanol per t of ethylene plus propylene', url: 'https://pubs.acs.org/doi/10.1021/acscatal.5b00007' },
      { label: 'DMTO technology summary — about 2.97 t methanol per t of ethylene and propylene, 2.6–2.7 for DMTO-II', url: 'https://portfolio-pplus.com/Technologies/Details/275' }],
  }),
  'pp-polymerization': pack({
    capexIntensity: 450, intensityUnit: '$/(kg/day)',
    sourcePlantKgPerDay: 350e6 / 365, // between the BREF polyolefin plants (~250 kt/y) and La Porte's 450 kt/y
    fixedOmPercent: 4, variableOm: 0.03, assetLifeYears: 20,
    quality: 'screening', source: 'Braskem La Porte 2017 and escalated EU BREF plant costs',
    note: 'installedCapex = 450 $/(kg PP/day) × capacity ≈ $1,230 per annual tonne, between the escalated EU BREF Polymers 2007 polyolefin plants (~$900/t·y) and Braskem\'s 450 kt/y La Porte line at $675M ($1,500/t·y, US Gulf, 2017). Energy (the unit param) 0.55 kWh/kg: the Spheripol licensor figures of 80 kWh/t of power and 280 kg/t of steam for polymerization (0.30 kWh/kg all-electric) plus 0.25 for finishing (ExxonMobil: 150–200 kWh/t; whole-plant licence figures less polymerization give 0.2–0.3). Propylene 1.001 kg/kg (licensor); 1.01 here. Variable O&M $0.03/kg: catalyst 0.016–0.025 kg/t (Spheripol) and stabilizers, an estimate.',
    evidence: [{ label: 'LyondellBasell Spheripol process — propylene and comonomer 1.001 t/t, electricity 80 kWh/t, steam 280 kg/t', url: 'https://www.oilngasprocess.com/petrochemical/polypropylene-process-by-lyondellbasell.html' },
      { label: 'Hydrocarbon Processing, Petrochemical Processes 2010 — ExxonMobil PP finishing 150–200 kWh/t; Mitsui PP 320 kWh/t whole plant', url: 'https://fenix.tecnico.ulisboa.pt/downloadFile/1689468335700318/Petrochemical%20Processes%202010.pdf' },
      { label: 'ICIS, June 2017 — Braskem approves $675M, 450 kt/y polypropylene line at La Porte', url: 'https://www.icis.com/resources/news/2017/06/27/10119198/braskem-greenlights-675m-us-pp-project/' },
      { label: 'EU BREF Polymers 2007 — loop reactors at about 70 °C and 4 MPa in liquid propylene', url: 'https://eippcb.jrc.ec.europa.eu/sites/default/files/2019-11/pol_bref_0807.pdf' }],
  }),
  'vcm-pvc': pack({
    capexIntensity: 650, intensityUnit: '$/(kg/day)',
    sourcePlantKgPerDay: 850e6 / 365, // between Ta'ziz's 1.9 Mt/y and Shintech's 380 kt/y (geometric mean)
    fixedOmPercent: 4, variableOm: 0.04, assetLifeYears: 20,
    quality: 'screening', source: 'Ta\'ziz and Shintech integrated PVC projects',
    note: 'installedCapex = 650 $/(kg PVC/day) × capacity (scale exponent omitted) ≈ $1,800 per annual tonne for chlorination, oxychlorination, the EDC cracker, VCM distillation and suspension polymerization. Ta\'ziz (UAE, 2025): $1.99B EPC for 1.9 Mt/y of PVC, EDC, VCM and caustic together (~$1,050 per annual tonne of all products); Shintech Plaquemine phase 2: $1.29B for 380 kt/y more PVC with its upstream (~$3,400/t·y). Feeds per kg VCM (Vinnolit licensor): ethylene 0.459, chlorine 0.575, oxygen 0.139. Energy (the unit param) 2.4 kWh/kg as electricity: VCM 1.1–1.85 (cracker fuel 2.7–4.2 GJ/t, steam, power: Vinnolit and EU BREF LVOC 2017) and suspension PVC 0.75–1.1 (EU BREF Polymers 2007). An electric EDC cracker is assumed; none is in service.',
    evidence: [{ label: 'Westlake Vinnolit EDC/VCM process — per t VCM: ethylene 459 kg, chlorine 575 kg, oxygen 139 kg, fuel gas 2.7 GJ', url: 'https://westlakevinnolit.com/en/licensing/edc-vcm-process/' },
      { label: 'EU BREF Large Volume Organic Chemicals 2017 — Table 11.13 VCM energy; oxychlorination 220–300 °C, 0.4–0.6 MPa', url: 'https://eippcb.jrc.ec.europa.eu/sites/default/files/2019-11/JRC109279_LVOC_Bref.pdf' },
      { label: 'EU BREF Polymers 2007 — Tables 5.9, 5.10: suspension PVC thermal 2–3 GJ/t, power 0.7–1.1 GJ/t', url: 'https://eippcb.jrc.ec.europa.eu/sites/default/files/2019-11/pol_bref_0807.pdf' },
      { label: 'Hydrocarbon Processing, Nov 2025 — Ta\'ziz $1.99B EPC contract for a 1.9 Mt/y PVC complex', url: 'https://hydrocarbonprocessing.com/news/2025/11/ta-ziz-awards-199-b-epc-contract-to-build-one-of-the-world-s-largest-pvc-complexes/' }],
  }),
  'ethylene-hydration': pack({
    capexIntensity: 365, intensityUnit: '$/(kg/day)',
    fixedOmPercent: 4, variableOm: 0.02, assetLifeYears: 20,
    quality: 'screening', source: 'estimate; no published plant cost found',
    note: 'installedCapex = 365 $/(kg ethanol/day) × capacity ≈ $1,000 per annual tonne: an estimate for a 70 bar reactor loop with a large recycle compressor and a distillation and dehydration train, set between the methanol island ($200) and the glycol plant ($550) of this file. No plant cost was found: the one published figure is a student design (Liège, $12.8M grassroots for 30 kt/y, $426/t·y), and Intratec withholds its numbers. Energy (the unit param) 0.83 kWh/kg is ecoinvent\'s inventory, 2.92 MJ of steam and 0.017 kWh of power per kg (Naran Lala; Meyers: 2.5 MJ and 0.096 kWh). Ethylene 0.63 kg/kg (ecoinvent report 22: 1.59 kg ethanol per kg ethylene).',
    evidence: [{ label: 'ecoinvent report 22 (Sutter 2007), ch. 26 — 1.59 kg ethanol per kg ethylene; steam 2.5–2.92 MJ and power 0.017–0.096 kWh per kg', url: 'https://www.researchgate.net/profile/Juergen_Sutter/publication/313054728_Life_Cycle_Inventories_of_Petrochemical_Solvents_Data_v20_Uster_2007/links/5d677f6a299bf11adf29db6b/Life-Cycle-Inventories-of-Petrochemical-Solvents-Data-v20-Uster-2007.pdf' },
      { label: 'ecoinvent 3.11, ethylene hydration — 300 °C, 70 bar, 4% ethylene conversion per pass, 98% selectivity', url: 'https://ecoquery.ecoinvent.org/3.11/cutoff/dataset/9035/documentation' },
      { label: 'Univ. Liège student design — about $12.78M grassroots cost for 30,000 t/y (not plant data)', url: 'https://www.chemeng.uliege.be/upload/docs/application/pdf/2020-10/nouveau_lien_ethanol_1.pdf' }],
  }),
  'meg-plant': pack({
    capexIntensity: 550, intensityUnit: '$/(kg/day)',
    sourcePlantKgPerDay: 750e6 / 365, // MEGlobal's 750 kt/y Oyster Creek plant
    fixedOmPercent: 4, variableOm: 0.03, assetLifeYears: 20,
    quality: 'screening', source: 'MEGlobal Oyster Creek, 750 kt/y',
    note: 'installedCapex = 550 $/(kg MEG/day) × capacity ≈ $1,500 per annual tonne. MEGlobal\'s 750 kt/y Oyster Creek plant was announced at "over $1 billion" ($1,330/t·y) and later described as $2 billion. Other points: Saudi Kayan, about $500M for 700 kt/y in 2008 ($714/t·y); IndianOil Paradip, Rs 5,654 crore for 357 kt/y of glycol with ethylene recovery from refinery gas (2021, about $2,300/t·y). Feeds and energy are the top grade of China\'s cleaner-production standard for EO/EG plants (HJ/T 190-2006): ethylene ≤600 kg, oxygen ≤680 kg and energy ≤213 kg oil equivalent per t (2.48 kWh/kg); China\'s 2023 benchmark is 375 kg coal equivalent (3.05 kWh/kg). Shell gives 0.59–0.65 kg ethylene per kg for conventional plants, 0.51 for OMEGA.',
    evidence: [{ label: 'HJ/T 190-2006 cleaner-production standard, EO/EG — ethylene ≤600/640/680 kg/t, O₂ ≤680/720/780 kg/t, energy ≤213/240/280 kgoe/t', url: 'https://www.expcenter.chemeng.tsinghua.edu.cn/Standards/%E5%9B%BD%E5%86%85%E5%8C%96%E5%AD%A6%E5%93%81%E5%AE%89%E5%85%A8%E7%AE%A1%E7%90%86%E7%9B%B8%E5%85%B3%E6%B3%95%E8%A7%84%E6%A0%87%E5%87%86/%E6%A0%87%E5%87%86/HJ%E6%A0%87%E5%87%86/hjt%20190-2006%20%E6%B8%85%E6%B4%81%E7%94%9F%E4%BA%A7%E6%A0%87%E5%87%86%20%E5%9F%BA%E6%9C%AC%E5%8C%96%E5%AD%A6%E5%8E%9F%E6%96%99%E5%88%B6%E9%80%A0%E4%B8%9A%20%28%E7%8E%AF%E6%B0%A7%E4%B9%99%E7%83%B7%E4%B9%99%E4%BA%8C%E9%86%87%29.pdf' },
      { label: 'NDRC 2023 energy-efficiency benchmarks — ethylene glycol 375 kgce/t benchmark, 470 baseline', url: 'https://www.ndrc.gov.cn/xxgk/zcfb/tz/202307/P020230704381062435004.pdf' },
      { label: 'Shell OMEGA process — 1.95 t MEG per t ethylene against 1.53–1.70 conventional', url: 'https://www.shell.com/business-customers/catalysts-technologies/licensed-technologies/petrochemicals/ethylene-oxide-production/omega-process.html' },
      { label: 'Chemistry World — MEGlobal to build a 750 kt/y glycol plant for over $1 billion', url: 'https://chemistryworld.com/news/meglobal-to-build-1bn-us-petrochemical-plant-/9598.article' },
      { label: 'Industrial Info Resources, 22 Oct 2008 — Saudi Kayan EO/EG, about $500M for 700 kt/y MEG', url: 'https://www.industrialinfo.com/news/article/saudi-kayan-moves-forward-with-construction-of-ethylene-glycol-plant-at-jubail-industrial-city--140258' },
      { label: 'IndianOil, 4 Jan 2021 — Paradip MEG project, Rs 5,654 crore for a 357 kt/y glycol unit and 180 kt/y ethylene recovery', url: 'https://iocl.com/NewsDetails/59001' }],
  }),
  'mta-px': pack({
    capexIntensity: 500, intensityUnit: '$/(kg/day)',
    fixedOmPercent: 4, variableOm: 0.04, assetLifeYears: 20,
    quality: 'screening', source: 'IEA methanol-to-aromatics cost plus a xylene loop (estimate)',
    note: 'installedCapex = 500 $/(kg paraxylene/day) × capacity ≈ $1,370 per annual tonne: the IEA Future of Petrochemicals annex figure of $1,000 per annual tonne of aromatics for methanol-to-aromatics (technology readiness 7), plus an estimate for toluene methylation, xylene isomerization and paraxylene crystallization. No commercial plant runs this route end to end and no capex for one was found. The yield (4.2 kg methanol per kg paraxylene, 57% of the carbon, the rest to light paraffins burned on site for no credit) is an estimate: no public mass balance per kg of paraxylene was found. Tsinghua\'s FMTA gives 3.07 t methanol per t of mixed aromatics with the light ends recycled; without that recycle a 2020 simulation gives about 5.6 t/t. Energy (the unit param) 4 kWh/kg: the IEA\'s methanol-to-aromatics energy (as MTO, 2.64 kWh/kg of aromatics) plus a xylene loop, counted as electricity.',
    evidence: [{ label: 'IEA, The Future of Petrochemicals, methodological annex — Tables A.3 and A.5: methanol-to-aromatics $1,000 per t/y of BTX, energy as methanol-to-olefins', url: 'https://iea.blob.core.windows.net/assets/bde8f9aa-d14e-412b-a8c2-fc90f6650eff/The_Future_of_Petrochemicals_Methodological_Annex.pdf' },
      { label: 'Tsinghua University, 16 Apr 2013 — FMTA: 3.07 t methanol per t of aromatics, with a large hydrogen by-product', url: 'https://www.tsinghua.edu.cn/info/1182/35639.htm' },
      { label: 'Jiang et al., Chem. Eng. Trans. 81 (2020) — MTA simulation: aromatics 40.6 wt% of products without light-ends recycle, LPG 41.2%', url: 'https://www.aidic.it/cet/20/81/076.pdf' }],
  }),
  'pta-oxidation': pack({
    capexIntensity: 150, intensityUnit: '$/(kg/day)',
    sourcePlantKgPerDay: 2500e6 / 365, // one 2.5 Mt/y line at Huizhou
    fixedOmPercent: 4, variableOm: 0.03, assetLifeYears: 20,
    quality: 'screening', source: 'Hengli Huizhou 2 × 2.5 Mt/y PTA, 2020 filing',
    note: 'installedCapex = 150 $/(kg PTA/day) × capacity ≈ $415 per annual tonne on the US basis: Hengli\'s 2 × 2.5 Mt/y Huizhou plant was filed at CNY 11,494.91M with working capital (2020; CNY 2,299/t·y, about $333, ÷ this file\'s 0.8 China factor). Hengli\'s 2.5 Mt/y expansion at Dalian was CNY 3 bn ($174/t·y, an existing site). Fed with oxygen in place of compressed air, so there is no air compressor and no off-gas expander. Paraxylene 0.66 kg/kg (Zhengzhou Commodity Exchange rule 0.655). Energy (the unit param) 0.65 kWh/kg is China\'s 2023 benchmark for PTA, 80 kg coal equivalent per t (IEA 2009 best practice 0.81). Variable O&M $0.03/kg is acetic acid make-up and catalyst: a thesis mass balance loses 0.06 t of acetic acid per t of PTA (search snippet only), which at $0.45/kg would be $0.027/kg alone.',
    evidence: [{ label: 'China Securities Journal, 9 Oct 2020, p. B013 — Hengli Huizhou 2×2.5 Mt/y PTA, total investment CNY 1,149,491 ten-thousand', url: 'https://epaper.cs.com.cn/zgzqb/images/2020-10/09/B013/ZQBXP0131009C.pdf' },
      { label: 'Yicai, 17 Sep 2018 — Hengli: CNY 3 bn to add 2.5 Mt/y of PTA at Dalian', url: 'https://yicaiglobal.com/news/hengli-sets-out-plans-to-become-world-largest-pta-producer' },
      { label: 'NDRC 2023 energy-efficiency benchmarks — PTA 80 kgce/t benchmark, 180 baseline', url: 'https://www.ndrc.gov.cn/xxgk/zcfb/tz/202307/P020230704381062435004.pdf' },
      { label: 'IEA 2009, Chemical and Petrochemical Sector, Table 1 — PTA best practice: electricity 0.3 GJ/t, steam 2.6 GJ/t', url: 'https://iea.blob.core.windows.net/assets/c2d071e4-4142-44f1-8a41-88ece29be439/ChemicalandPetrochemicalSector.pdf' },
      { label: 'Zhengzhou Commodity Exchange PTA handbook — paraxylene about 65.5% of the formula mass', url: 'https://english.czce.com.cn/en/rootfiles/2023/03/30/1681344050124601-1681344050137474.pdf' }],
  }),
  'pet-polycondensation': pack({
    capexIntensity: 180, intensityUnit: '$/(kg/day)',
    sourcePlantKgPerDay: 150e6 / 365, // Engee's 150 kt/y plant
    fixedOmPercent: 4, variableOm: 0.03, assetLifeYears: 20,
    quality: 'screening', source: 'IFC Engee PET 2020; Indorama Decatur 2013; Wankai Chongqing 2021',
    note: 'installedCapex = 180 $/(kg PET/day) × capacity ≈ $490 per annual tonne, for esterification, melt polycondensation and solid-stating. IFC put Engee\'s 150 kt/y continuous-polymerisation plant in Nigeria at about $74M (2020, $493/t·y); Indorama announced its 500 kt/y Decatur plant at $190M (2013, $380/t·y); Wankai\'s 600 kt/y bottle-grade line in Chongqing was budgeted at CNY 1,153.92M with working capital (2021, CNY 1,923/t·y, about $280, $350 on the US basis). Corpus Christi Polymers (1.1 Mt/y PET with 1.3 Mt/y PTA: $1.1B planned, $1.86B spent unfinished, $3.3B estimated by IEEFA) is a stalled megaproject and does not set the number. Feeds per kg PET (Zhengzhou Commodity Exchange): PTA 0.855, MEG 0.335; here 0.865 and 0.335. Energy (the unit param) 1.1 kWh/kg as electricity: EU BREF Polymers 2007 melt phase 2.1–4.5 GJ/t plus solid-stating 0.9 GJ/t (0.83–1.5 kWh/kg).',
    evidence: [{ label: 'IFC project disclosure 39713, 13 May 2020 — Engee PET, about US$74M for 150,000 t/y', url: 'https://disclosures.ifc.org/project-detail/SII/39713/engee-pet-manufacturing-limited' },
      { label: 'Packaging Gateway — Indorama Ventures Decatur, $190M for 500,000 t/y PET resin (announced Mar 2013)', url: 'https://www.packaging-gateway.com/projects/indorama-ventures-pet-resin-manufacturing-alabama/' },
      { label: 'Wankai New Materials IPO prospectus (2021) — 600 kt/y bottle-grade PET, total investment CNY 115,392.02 ten-thousand', url: 'https://pdf.dfcfw.com/pdf/H2_AN202108111509461148_1.PDF' },
      { label: 'EU BREF Polymers 2007 — Tables 10.4, 10.5: PTA 0.825–0.87, glycol 0.32–0.355 t/t; energy 2,087–4,500 MJ/t melt phase, 903–949 MJ/t solid state', url: 'https://eippcb.jrc.ec.europa.eu/sites/default/files/2019-11/pol_bref_0807.pdf' },
      { label: 'Zhengzhou Commodity Exchange PTA handbook — 0.855 t PTA and 0.335 t MEG per t PET', url: 'https://english.czce.com.cn/en/rootfiles/2023/03/30/1681344050124601-1681344050137474.pdf' },
      { label: 'IEEFA, Aug 2024 — Corpus Christi Polymers: $1.1B planned, $1.86B spent, $3.3B estimate', url: 'https://ieefa.org/sites/default/files/2024-08/Corpus%20Christi%20Polymers%20IEEFA%200824.pdf' }],
  }),
  'acetic-acid': pack({
    capexIntensity: 260, intensityUnit: '$/(kg/day)',
    sourcePlantKgPerDay: 800e6 / 365, // Celanese's 800 kt/y plant
    fixedOmPercent: 4, variableOm: 0.02, assetLifeYears: 20,
    quality: 'screening', source: 'Celanese 2019 proposal plus an estimate for the shift reactor',
    note: 'installedCapex = 260 $/(kg acid/day) × capacity ≈ $710 per annual tonne. Celanese proposed an 800 kt/y carbonylation plant for about $425M in 2019 ($530/t·y), buying its CO; a third is added for the reverse water-gas shift that makes CO from CO₂ and hydrogen. That third (about $350 per annual tonne of CO) is an estimate: no installed cost for a stand-alone thermal shift was found; published figures run from tens of euros per t/y (equipment only, scaled up 55× in Concawe\'s e-fuels report) to €510–3,250 for novel routes. Chinese plants are cheaper: Grand Resource\'s 1.5 Mt/y Jieyang plant with CO purification is filed at up to CNY 2.13 bn (about $200/t·y, $250 on the US basis); a 600 kt/y Hainan proposal is CNY 2.6 bn ($670/t·y). Energy (the unit param) 1.4 kWh/kg: Chiyoda Acetica 129 kWh/t of power and 1.6 t/t of 7 bar steam (IEA 2009 best practice 1.28 kWh/kg, Western European average 1.86) plus 0.2 for the shift\'s reaction heat. Variable O&M $0.02/kg is catalyst and methyl iodide make-up, an estimate: no figure was found (ecoinvent leaves the catalyst out).',
    evidence: [{ label: 'Hydrocarbon Processing, Petrochemical Processes 2010 — Chiyoda Acetica: methanol 0.537 t/t, CO 0.50 t/t, power 129 kWh/t, 7 bar steam 1.6 t/t', url: 'https://fenix.tecnico.ulisboa.pt/downloadFile/1689468335700318/Petrochemical%20Processes%202010.pdf' },
      { label: 'IEA 2009, Chemical and Petrochemical Sector, Tables 1 and 13 — acetic acid: best practice 0.5 GJ/t power + 4.1 steam; W. Europe 1.0 + 5.7', url: 'https://iea.blob.core.windows.net/assets/c2d071e4-4142-44f1-8a41-88ece29be439/ChemicalandPetrochemicalSector.pdf' },
      { label: 'KBR/Chiyoda Acetica brochure — yield 99% on methanol, 94% on CO; 170–180 °C, 33–45 bar', url: 'https://www.kbr.com/en/document/3721' },
      { label: 'CHEManager, 29 Jan 2019 — Celanese: 800,000 t/y acetic acid plant, about $425M', url: 'https://chemanager-online.com/en/news/celanese-mulls-us-acetic-acid-plant' },
      { label: 'Grand Resource 2023 annual report — 1.5 Mt/y acetic acid at Jieyang, total investment up to CNY 2.13 bn', url: 'https://pdf.dfcfw.com/pdf/H2_AN202404261631397193_1.pdf' },
      { label: 'Concawe Report 4/24 — e-fuels: RWGS equipment cost in an FT plant', url: 'https://www.concawe.eu/wp-content/uploads/Rpt_24-4-1.pdf' }],
  }),
  'vam': pack({
    capexIntensity: 250, intensityUnit: '$/(kg/day)',
    sourcePlantKgPerDay: 275e6 / 365, // between INEOS's 300 kt/y and Lotte INEOS's 250 kt/y
    fixedOmPercent: 4, variableOm: 0.03, assetLifeYears: 20,
    quality: 'screening', source: 'INEOS Hull 2019 and Lotte INEOS Ulsan 2024 plant budgets',
    note: 'installedCapex = 250 $/(kg VAM/day) × capacity ≈ $685 per annual tonne. INEOS budgeted £150M for a 300 kt/y plant at Hull in 2019 (about $640/t·y; later cancelled); Lotte INEOS budgeted $171.8M for a 250 kt/y third unit at Ulsan in 2024 ($690/t·y, an existing site; on hold since 2025); BP built 250 kt/y at Hull for $100M in 1998 ($400/t·y). A market report puts a 300 kt/y plant at $280–500M. Feeds per kg (the unit reaction): ethylene 0.36, acetic acid 0.71, from the same report (stoichiometric 0.33 and 0.70; a Celanese-era patent gives 0.35 t ethylene per t); the lost ethylene and acid are counted as burned, which takes 0.32 kg oxygen against the report\'s 0.25. No licensor or handbook per-tonne figures were found, so these feed ratios stay a market-report estimate. Energy (the unit param) 1.6 kWh/kg is the IEA 2009 best practice, 3.0 GJ/t of power and 2.8 of steam (Western European average then 2.3 kWh/kg).',
    evidence: [{ label: 'CHEManager, 2019 — INEOS: 300,000 t/y VAM plant at Hull for £150 million', url: 'https://chemanager-online.com/en/news/ineos-1-billion-uk-spending-includes-vam' },
      { label: 'Industrial Info Resources, 24 Jan 2024 — Lotte INEOS VAM Unit 3: US$171.8M for 250,000 t/y more', url: 'https://www.industrialinfo.com/news/article/south-koreas-lotte-ineos-chemicals-to-expand-vam-production--327615' },
      { label: 'Oil & Gas Journal, 23 Nov 1998 — BP Leap process: $100M VAM plant of 250,000 t/y at Hull', url: 'https://www.ogj.com/home/article/17225700/bp-launches-vinyl-acetate-monomer-manufacturing-process' },
      { label: 'IEA 2009, Chemical and Petrochemical Sector, Tables 1 and 13 — VAM best practice: 3 GJ/t power, 2.8 GJ/t steam; W. Europe 3.6 + 4.8', url: 'https://iea.blob.core.windows.net/assets/c2d071e4-4142-44f1-8a41-88ece29be439/ChemicalandPetrochemicalSector.pdf' },
      { label: 'Credence Research plant report — 0.36 t ethylene, 0.71 t acetic acid, 0.25 t O₂ per t VAM; 300 kt/y plant $280–500M', url: 'https://www.credenceresearch.com/plant-projects/vinyl-acetate-monomer-manufacturing-plant-project-report' },
      { label: 'EU LVOC BREF 2017 — 160 °C, 8 barg, Pd/Au on silica', url: 'https://eippcb.jrc.ec.europa.eu/sites/default/files/2019-11/JRC109279_LVOC_Bref.pdf' }],
  }),
  'eva-film': pack({
    capexIntensity: 970, intensityUnit: '$/(kg/day)',
    sourcePlantKgPerDay: 280e6 / 365, // 300 kt/y resin plants and 230 kt/y of film lines, weighted by cost
    fixedOmPercent: 4, variableOm: 0.07, assetLifeYears: 20,
    quality: 'screening', source: 'Hanwha/GS Energy and Jiangsu Sopo EVA plants; First Applied film lines',
    note: 'installedCapex = 970 $/(kg film/day) × capacity ≈ $2,660 per annual tonne on the US basis. Resin plant $1,850/t·y: the mean of Hanwha Solutions and GS Energy\'s 300 kt/y plant in Korea (590 bn KRW, $423M, 2022: $1,410/t·y) and Jiangsu Sopo\'s 300 kt/y tubular PV-grade plant (CNY 3.902 bn, 2023: $1,840/t·y at 7.0809 CNY/USD, $2,300 after this file\'s 0.8 China factor). Film plant $810/t·y: First Applied\'s lines under construction, CNY 1,070M for 500M m²/y with civil works (2.14 CNY per m²/y; Chinese peers 1.65–3.3), at 0.46 kg/m², 7.1875 CNY/USD and ÷ 0.8. Energy (the unit param) 1.6 kWh/kg: 1.15 for the resin (Versalis tubular licence: 0.95 MWh/t of power and 250 kg/t of high-pressure steam; the 1 t/t of low-pressure steam it raises earns nothing here) and 0.45 for the film line (HIUV, audited: 0.19–0.25 kWh/m², 2017–2020). Variable O&M $0.07/kg: 1.17 wt% of peroxide, silane, HALS and UV absorber (Betterial\'s permitted formulation) at about 30 CNY/kg (HIUV purchases, 27.8–51.3) is $0.05/kg; $0.02 for packaging and resin initiator is an estimate.',
    evidence: [{ label: 'Versalis EVA licensing brochure (2022) — tubular: electricity 0.95 MWh/t, HP steam 250 kg/t, LP steam raised 1,000 kg/t; monomer 1,010–1,020 kg/t', url: 'https://www.versalis.eni.com/assets/documents/versalis/it/documentazione/licensing/2022/EVA.pdf' },
      { label: 'EU BREF Polymers 2007, Table 3.10 — EVA: monomer 1,020 kg/t', url: 'https://bureau-industrial-transformation.jrc.ec.europa.eu/sites/default/files/2019-11/pol_bref_0807.pdf' },
      { label: 'HIUV STAR-market IPO, auditor\'s reply to the exchange — film electricity 0.19–0.25 kWh/m², 2017–H1 2020; additive purchases 27.8–51.3 CNY/kg', url: 'https://pdf.dfcfw.com/pdf/H2_AN202009291418167004_1.pdf' },
      { label: 'Betterial Yancheng environmental report (2025) — film line formulation: 25,000 t resin, 150 t cross-linker, 60 t silane, 55 t stabilizer, 30 t UV absorber a year', url: 'https://kfq.yancheng.gov.cn/module/download/downfile.jsp?classid=0&filename=bb8d41c3bc4c46659f590651e0700b13.pdf' },
      { label: 'Jiangsu Sopo, announcement 2023-055 — 300 kt/y tubular PV-grade EVA (28% VA) for CNY 3.902 bn', url: 'https://pdf.dfcfw.com/pdf/H2_AN202312081613639021_1.pdf' },
      { label: 'Hanwha, 7 Sep 2022 — H&G Chemical: 300,000 t/y EVA, 590 bn KRW ($422.6M)', url: 'https://hanwha.com/newsroom/news/press-releases/hanwha-solutions-expands-investment-in-korean-solar-energy-amidst-growing-global-solar-industry.do' },
      { label: 'First Applied (Hangzhou First), 2025 annual report, p. 36 — film lines under construction: CNY 1,070M for 500M m²/y, civil works included', url: 'https://pdf.dfcfw.com/pdf/H2_AN202604081821063392_1.pdf' },
      { label: 'US Federal Reserve G.5A — CNY per USD annual averages: 7.1875 (2025), 7.1957 (2024), 7.0809 (2023)', url: 'https://www.federalreserve.gov/releases/g5a/current/' }],
  }),
  'soda-ash-carbonation': pack({
    capexIntensity: 250, intensityUnit: '$/(kg Na2CO3/day)',
    fixedOmPercent: 4, variableOm: 0.01, assetLifeYears: 20,
    quality: 'screening', source: 'carbonation + crystallizer + dryer OOM',
    note: 'installedCapex = 250 $/(kg Na₂CO₃/day) × capacity (scale exponent omitted). ≈ $685 per annual tonne: a carbonation column, evaporative crystallizer and dryer, placed between the methanol synthesis island ($200) and the float-glass line ($300) of this file. No plant quote or published TEA was found for caustic carbonation, which is not how soda ash is made commercially (trona, Solvay and Hou processes are). Screening order of magnitude, not a vendor quote.',
    evidence: [{ label: 'Screening CAPEX intensity $250/(kg Na₂CO₃/day) for caustic carbonation; no plant quote found', url: null }],
  }),
  'co2-carbon': pack({
    capexIntensity: 2540, intensityUnit: '$/(kg C/day)',
    fixedOmPercent: 4, variableOm: 0.41, assetLifeYears: 20,
    quality: 'screening', source: "engine/designs/carbon.js, 'today' cell bill of materials",
    note: "installedCapex = 2,540 $/(kg C/day) × capacity (scale exponent omitted): the bill of materials of today's molten-carbonate cell in engine/designs/carbon.js (0.2 A/cm², 5.1 kg C per m² of cathode a day; pure Li₂CO₃ melt at $14/kg is two thirds of it), at 5× raw materials and a 1.5 install factor. Variable O&M $0.41/kg C is melt lost with the carbon (0.01 kg/kg) and nickel anodes replaced every 2 years. No plant exists; laboratory and pilot cells only.",
    evidence: [
      { label: '"Electrochemical conversion of CO₂ into value-added carbon with desirable structures via molten carbonates electrolysis" — cell energy 12.8–20.5 kWh/kg C at 50–300 mA/cm²', url: 'https://www.scienceopen.com/document_file/03b78e09-3c4c-4bc6-88c0-aba165890036/PubMedCentral/03b78e09-3c4c-4bc6-88c0-aba165890036.pdf' },
      { label: 'Licht group 2024 — 0.6 A/cm² at 770 °C in a strontium-diluted melt', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC11408528/' },
    ],
  }),
  'magnesium-smelter': pack({
    capexIntensity: 4000, intensityUnit: '$/(kg Mg/day)',
    sourcePlantKgPerDay: 20e6 / 365, // the 20,000 t/y potline
    fixedOmPercent: 4, variableOm: 0.10, assetLifeYears: 20,
    quality: 'screening', source: 'Rutherford 2021 magnesium potline TEA via Telgerafchi 2023',
    note: 'installedCapex = 4000 $/(kg Mg/day) × capacity (scale exponent omitted). $11,000 per annual tonne × 365/1000 = $4,015, rounded: the capital estimate of the Rutherford et al. 2021 TEA for a 20,000 t/y potline of 46 cells at 180 kA, as quoted by Telgerafchi et al. 2023. That TEA is for electrolysis of MgO in a fluoride melt with carbon anodes, used here as the nearest published figure for a chloride potline with its feed dryer and chlorine handling. Variable O&M $0.10/kg covers graphite anodes, flux and cell relining (screening). Not a US Magnesium or Dead Sea Magnesium quote.',
    evidence: [
      { label: 'Telgerafchi et al. 2023, Front. Chem. 11:1192202 — cites the Rutherford et al. 2021 TEA: 20,000 t/y, 46 cells at 180 kA, capital $11,000 per t/a, operating $2,060–3,690/t', url: TELGERAFCHI_MG_2023, doi: '10.3389/fchem.2023.1192202' },
      { label: 'Review on electrolytic processes for magnesium metal production, Mater. Trans. 66(7) 2025 — Norsk Hydro cell 12–13 kWh/kg, I.G. Farben 15–18, Alcan multipolar 10.5–11.5 (energy is the unit param, not this pack)', url: MG_ELECTROLYSIS_REVIEW },
    ],
  }),
  'ticl4-chlorination': pack({
    capexIntensity: 400, intensityUnit: '$/(kg TiCl4/day)',
    fixedOmPercent: 4, variableOm: 0.02, assetLifeYears: 20,
    quality: 'screening', source: 'chlorinator + TiCl4 purification OOM',
    note: 'installedCapex = 400 $/(kg TiCl₄/day) × capacity (scale exponent omitted). ≈ $1,100 per annual tonne of TiCl₄ (≈ $4,300 per annual tonne of contained Ti): a fluidized-bed chlorinator, condensers, vanadium removal and distillation, with chlorine-rated materials. No published plant cost was found for the chlorination section alone (chloride-pigment plant costs are sold as paid reports); this is a screening order of magnitude set at a fifth of the Kroll island of this file per kg of Ti. Not a vendor quote.',
    evidence: [{ label: 'Screening CAPEX intensity $400/(kg TiCl₄/day) for rutile carbochlorination; no plant quote found', url: null }],
  }),
  'intake-pump': pack({
    capexIntensity: 350, intensityUnit: '$/(m³/day)',
    fixedOmPercent: 3, variableOm: 0, assetLifeYears: 20,
    quality: 'screening', source: 'open-intake / transfer pump TEA order',
    note: 'installedCapex = 350 $/ (m³/day) × capacity. Screening mid of open-intake / transfer pump skid ~$150–800/(m³/day) (desal intake + process pump order). Not a vendor quote or head–flow curve. Pump energy (kWh/m³) is a unit param, not this pack.',
    evidence: [
      { label: 'Voutchkov 2018 desalination energy/cost family (DOI) — intake pump CAPEX is screening OOM, not a quote from this paper', url: VOUTCHKOV_2018, doi: '10.1016/j.desal.2017.10.033' },
      { label: 'Matches process equipment — centrifugal pump cost order', url: 'https://www.matche.com/equipcost/PumpCentr.html' },
    ],
  }),
  'gas-blower': pack({
    capexIntensity: 1.5, intensityUnit: '$/(Nm³/day)',
    fixedOmPercent: 3, variableOm: 0, assetLifeYears: 15,
    quality: 'screening', source: 'process fan / blower TEA order',
    note: 'installedCapex = 1.5 $/ (Nm³/day) × capacity. Screening process fan/duct+filter band (~$0.5–5/(Nm³/day)); Keith CE contactor fan alone is cheaper. Not a fan curve or vendor quote. Blower energy (kWh/Nm³) is a unit param, not this pack.',
    evidence: [
      { label: 'Keith et al. 2018 Carbon Engineering (contactor fan OOM; plant blower CAPEX is screening uplift)', url: 'https://doi.org/10.1016/j.joule.2018.05.006' },
      { label: 'IEA Direct Air Capture 2022 (family cite)', url: IEA_DAC },
    ],
  }),
  'solar-pv': pack({
    capexIntensity: 667, intensityUnit: '$/kWp',
    fixedOmPerCapacity: 20, assetLifeYears: 25, precompute: true,
    quality: 'screening', source: 'IRENA Renewable Power Generation Costs in 2025: utility PV, global weighted average',
    note: 'installedCapex = 667 $/kWp × kWp; fixedOM = 20 $/kWp·y × kWp (scale exponent omitted). $667/kW is IRENA\'s global weighted-average total installed cost for utility-scale PV commissioned in 2025, in 2025 dollars (p. 61; $708 for 2024 and $794 for 2023 on the same basis), the figure the company and the scoreboard use (engine/company.js DEFAULTS.pv.capexUsdPerKWp), so the recipe cases and the engine price solar alike. Upkeep $20/kWp·y is the bottom-up estimate of engine/designs/solar-array.js, inside IRENA 2025\'s all-in $11.23 (non-OECD) to $21.26 (OECD) per kW·y (p. 69). Not a vendor quote.',
    evidence: [
      { label: 'IRENA, Renewable Power Generation Costs in 2025 — utility-scale PV global weighted-average total installed cost $667/kW for 2025 projects (2025 USD), p. 61', url: IRENA_COSTS_2025 },
      { label: 'IRENA, Renewable Power Generation Costs in 2023 — the earlier default, $758/kW in 2023 dollars', url: IRENA_COSTS_2023 },
      { label: 'NREL ATB 2024 cost and performance data (DOI; the earlier $1,000/kWp screening order)', url: NREL_ATB_DOI, doi: '10.25984/2377191' },
    ],
  }),
};

const capex = Object.fromEntries(
  ['minerals', 'chlor-alkali', 'bromine-recovery', 'asu', 'ammonia'].map(key => {
    const item = packs[key];
    const snapshot = row(item.capexIntensity, item.intensityUnit, item.quality, item.source, item.note, item.evidence);
    if (item.capexIntensityBand) snapshot.capexIntensityBand = item.capexIntensityBand;
    return [key, snapshot];
  })
);

const demand = {
  lithium: row(
    1e6, 'kg/year', 'screening', 'USGS MCS world Li; ME tiny',
    `Conservative 1,000 t/y LCE-proxy ceiling. USGS MCS 2025 world mine production 2024e ~240,000 t lithium content; Middle East is not a listed producer. ${DEMAND_REGION}`,
    [{ label: 'USGS MCS 2025 lithium — world mine production 2024e ~240,000 t Li content; ME not listed', url: USGS_LI }]
  ),
  bromine: row(
    2e8, 'kg/year', 'screening', 'USGS Dead Sea Br production order',
    `200,000 t/y regional ceiling. USGS MCS world Br ~400 kt; Israel + Jordan Dead Sea are the large regional producers (order 100+ kt each). ${DEMAND_REGION}`,
    [
      { label: 'USGS MCS 2024 bromine (world production order)', url: USGS_BR },
      { label: 'USGS MCS 2026 bromine — Israel/Jordan Dead Sea production order', url: USGS_BR_2026 },
    ]
  ),
  potash: row(
    2e9, 'kg/year', 'screening', 'USGS Israel/Jordan potash',
    `2 Mt/y regional ceiling. USGS MCS 2026: Israel ~2.26 Mt and Jordan ~1.73 Mt K₂O (2024). Ceiling is below combined Dead Sea production. ${DEMAND_REGION}`,
    [{ label: 'USGS MCS 2026 potash — Israel ~2.26 Mt and Jordan ~1.73 Mt K₂O (2024)', url: USGS_K_2026 }]
  ),
  salt: row(
    5e9, 'kg/year', 'screening', 'USGS salt; regional industrial',
    `5 Mt/y regional industrial/agricultural ceiling. USGS salt world production is hundreds of Mt; Dead Sea / ME industrial salt is smaller. ${DEMAND_REGION}`,
    [{ label: 'USGS MCS 2025 salt (world industrial salt family; regional ceiling is screening)', url: USGS_SALT }]
  ),
  gypsum: row(
    1e9, 'kg/year', 'screening', 'USGS gypsum; regional construction',
    `1 Mt/y regional construction/ag ceiling. USGS gypsum world production is ~150 Mt order. ${DEMAND_REGION}`,
    [{ label: 'USGS MCS 2025 gypsum (world production family; regional ceiling is screening)', url: USGS_GYP }]
  ),
  magnesium: row(
    2e8, 'kg/year', 'screening', 'USGS Mg compounds; brine product',
    `200 kt/y regional brine-Mg-compound ceiling, not Mg-metal. USGS magnesium-compounds family; Dead Sea brine Mg compounds exist. ${DEMAND_REGION}`,
    [{ label: 'USGS MCS 2025 magnesium compounds (family; brine-compound ceiling, not metal)', url: USGS_MG }]
  ),
  chlorine: row(
    5e8, 'kg/year', 'screening', 'regional chlorine offtake',
    `500 kt/y regional chlorine offtake screening (chlorine ships poorly, so it is a local market). World ~77 Mt; this is a regional ceiling, not a contract.`,
    [{ label: 'Chlorine regional offtake screening 500 kt/y; not a contract', url: null }]
  ),
  caustic: row(
    1e9, 'kg/year', 'screening', 'regional chlor-alkali offtake',
    `1 Mt/y regional NaOH chemical offtake screening. World chlor-alkali is tens of Mt; this is a ME regional ceiling, not a contract.`,
    [{ label: 'NaOH regional chemical offtake screening 1 Mt/y; not a caustic contract', url: null }]
  ),
  ammonia: row(
    2e9, 'kg/year', 'screening', 'IEA NH3; ME producer region',
    `2 Mt/y regional ceiling. IEA ammonia world ~180 Mt; the Middle East is a large producer/exporter. ${DEMAND_REGION}`,
    [{ label: 'IEA Ammonia Technology Roadmap (world ~180 Mt family; regional ceiling is screening)', url: IEA_NH3 }]
  ),
  urea: row(
    5e7, 'kg/year', 'screening', 'IEA/USGS fertilizer urea; regional ceiling',
    `50 kt/y screening regional ceiling. Fertilizer urea is the main ammonia upgrade; IEA ammonia world ~180 Mt and USGS nitrogen (fixed) are family context. Not a Black Sea / Middle East contract. ${DEMAND_REGION}`,
    [
      { label: 'IEA Ammonia Technology Roadmap (ammonia/fertilizer family; 50 kt/y urea ceiling is screening offtake, not a contract)', url: IEA_NH3 },
      { label: 'USGS MCS 2025 nitrogen (fixed) — fertilizer-family context; 50 kt/y ceiling is screening offtake, not production', url: USGS_N },
    ]
  ),
  oxygen: row(
    1e8, 'kg/year', 'screening', 'merchant O2 ceiling',
    `100 kt/y merchant-O₂ screening ceiling. No USGS industrial-gas series pinned — conservative screening, not a contract.`,
    [{ label: 'Industrial oxygen offtake screening 100 kt/y; not a merchant-gas contract', url: null }]
  ),
  co2: row(
    1e8, 'kg/year', 'screening', 'merchant CO2 offtake',
    `100 kt/y regional merchant-CO₂ ceiling (food/beverage, greenhouses, welding, chemicals). World CO₂ use is ~230 Mt/y (IEA 2019), mostly captive urea and EOR. Not a offtake contract.`,
    [{ label: 'IEA 2019 Putting CO₂ to Use (world ~230 Mt/y used; merchant cap is screening)', url: IEA_CO2_USE }]
  ),
  methane: row(
    1e8, 'kg/year', 'screening', 'green CH4 offtake',
    `100 kt/y regional green-methane fuel/chemical ceiling. Not EIA fossil-gas demand and not a pipeline offtake.`,
    [{ label: 'EIA Henry Hub (fossil-gas contrast only; green-CH₄ cap is screening)', url: EIA_HH }]
  ),
  methanol: row(
    5e8, 'kg/year', 'screening', 'regional MeOH chemical/fuel',
    `500 kt/y regional methanol chemical/fuel ceiling. World MeOH is ~100 Mt; ME conventional capacity is large. This is a screening offtake cap, not a contract.`,
    [{ label: 'IRENA renewable methanol outlook (family; regional offtake cap is screening)', url: IRENA_MEOH }]
  ),
  ethylene: row(
    5e7, 'kg/year', 'screening', 'regional ethylene chemical ceiling',
    `50 kt/y screening regional ceiling. World ethylene is ~180 Mt; this is a tiny offtake slice, not a cracker contract. ${DEMAND_REGION}`,
    [
      { label: 'IEA ethylene capacity/demand family (world-scale context; 50 kt/y ceiling is screening offtake, not a contract)', url: IEA_ETHYLENE },
      { label: 'Argus ethylene family (price context; offtake cap is screening, not a contract)', url: ARGUS_ETHYLENE },
    ]
  ),
  diesel: row(
    1e8, 'kg/year', 'screening', 'regional diesel/gasoil fuel ceiling',
    `100 kt/y screening regional ceiling. World diesel/gasoil is ~1 Gt-class; this is a tiny offtake slice, not a rack contract. ${DEMAND_REGION}`,
    [
      { label: 'EIA gasoline and diesel fuel update (commodity-family context; 100 kt/y ceiling is screening offtake, not a contract)', url: EIA_DIESEL },
      { label: 'World Bank commodity markets / pink sheet (gasoil family; offtake cap is screening, not a contract)', url: WB_PINK },
    ]
  ),
  hydrogen: row(
    1e8, 'kg/year', 'screening', 'IEA H2; green offtake',
    `100 kt/y regional green-H₂ ceiling. IEA global H₂ is ~95 Mt, mostly grey. Not a offtake contract.`,
    [{ label: 'IEA Global Hydrogen Review 2024 (world ~95 Mt family; green offtake cap is screening)', url: IEA_H2 }]
  ),
  water: row(
    1e8, 'kg/year', 'screening', 'local process water',
    `100,000 m³/y local process-water offtake screening. Not a municipal tariff or concession.`,
    [{ label: 'Process-water offtake screening 1e8 kg/y; not a municipal tariff', url: null }]
  ),
  silicon: row(
    5e6, 'kg/year', 'screening', 'USGS MCS silicon metal; small regional ceiling',
    `5 kt/y screening offtake ceiling. USGS MCS 2025 prices metallurgical-grade silicon metal; this is a small regional ceiling, not world production and not a contract.`,
    [{ label: 'USGS MCS 2025 silicon metal (price series; 5 kt/y ceiling is screening offtake, not production)', url: USGS_SI }]
  ),
  aluminium: row(
    2e7, 'kg/year', 'screening', 'USGS MCS aluminum; tiny slice of world smelter',
    `20 kt/y screening offtake ceiling. USGS MCS 2025 world smelter production 2024e ~72 Mt and China ~43 Mt — this ceiling is a tiny slice, not production and not a contract.`,
    [{ label: 'USGS MCS 2025 aluminum — world smelter production 2024e ~72 Mt (China ~43 Mt); 20 kt/y ceiling is screening offtake, not production', url: USGS_AL }]
  ),
  polysilicon: row(
    2e6, 'kg/year', 'screening', 'SoG poly regional ceiling; USGS silicon family context',
    `2 kt/y screening offtake ceiling. Tiny slice of the solar-grade polysilicon market; not world production and not a contract. USGS MCS silicon PDF is commodity-family context — this ceiling is screening offtake, not USGS silicon-metal production.`,
    [{ label: 'USGS MCS 2025 silicon (commodity-family context; 2 kt/y poly ceiling is screening offtake, not USGS silicon-metal production)', url: USGS_SI }]
  ),
  'ndpr-oxide': row(
    5e4, 'kg/year', 'screening', 'NdPr oxide screening regional ceiling',
    `50 t/y screening regional ceiling for the Longnan Nd2O3+Pr6O11 co-product. Not world mine production and not a contract. ${DEMAND_REGION}`,
    [
      { label: 'USGS MCS 2026 rare earths (commodity-family context; 50 t/y NdPr ceiling is screening offtake, not production)', url: 'https://pubs.usgs.gov/periodicals/mcs2026/mcs2026-rare-earths.pdf' },
    ]
  ),
  'other-reo': row(
    2e5, 'kg/year', 'screening', 'mixed other-REO screening regional ceiling',
    `200 t/y screening regional ceiling for the Longnan mixed other-REO basket. Not world mine production and not a contract. ${DEMAND_REGION}`,
    [
      { label: 'USGS MCS 2026 rare earths / heavy / yttrium (commodity-family context; 200 t/y other-REO ceiling is screening offtake, not production)', url: 'https://pubs.usgs.gov/periodicals/mcs2026/mcs2026-rare-earths.pdf' },
    ]
  ),
  'ndpr-oxide-separated': row(
    5e4, 'kg/year', 'screening', 'separated NdPr oxide screening offtake ceiling',
    `50 t/y screening offtake ceiling for separated NdPr oxide. Not a contract, not world production. USGS rare-earths PDF is commodity-family context. ${DEMAND_REGION}`,
    [{ label: 'USGS MCS 2026 rare earths (commodity-family context; 50 t/y separated NdPr ceiling is screening offtake, not production)', url: 'https://pubs.usgs.gov/periodicals/mcs2026/mcs2026-rare-earths.pdf' }]
  ),
  'dytb-oxide': row(
    2e4, 'kg/year', 'screening', 'DyTb oxide screening offtake ceiling',
    `20 t/y screening offtake ceiling for DyTb oxide. Not a contract, not world production. USGS rare-earths PDF is commodity-family context. ${DEMAND_REGION}`,
    [{ label: 'USGS MCS 2026 rare earths (commodity-family context; 20 t/y DyTb ceiling is screening offtake, not production)', url: 'https://pubs.usgs.gov/periodicals/mcs2026/mcs2026-rare-earths.pdf' }]
  ),
  'light-reo': row(
    2e5, 'kg/year', 'screening', 'light REO screening offtake ceiling',
    `200 t/y screening offtake ceiling for light REO (Longnan listed oxides minus NdPr and DyTb). Not a contract, not world production. USGS rare-earths PDF is commodity-family context. ${DEMAND_REGION}`,
    [{ label: 'USGS MCS 2026 rare earths (commodity-family context; 200 t/y light-REO ceiling is screening offtake, not production)', url: 'https://pubs.usgs.gov/periodicals/mcs2026/mcs2026-rare-earths.pdf' }]
  ),
  gluconic: row(
    7.5e7, 'kg/year', 'screening', 'DOE EA-2246 Marshall 75 kta gluconic nameplate',
    `75 kt/y screening offtake ceiling. DOE EA-2246 Marshall phased nameplate 75 kta gluconic acid, used as a global screening offtake ceiling because no regional consumption series is published. Not world market and not a contract. ${DEMAND_REGION}`,
    [
      { label: 'DOE EA-2246 Solugen Inc. Bioforge Marshall Project — phased nameplate 75 kta gluconic acid (screening offtake ceiling, not a contract)', url: 'https://www.energy.gov/nepa/doeea-2246-solugen-inc-bioforge-marshall-project-marshall-minnesota' },
    ]
  ),
  'hydrogen-peroxide': row(
    1e8, 'kg/year', 'screening', 'conservative 100 kt/y H2O2 screening ceiling',
    `100 kt/y screening offtake ceiling, about one tenth of ~1 Mt US 2024 hydrogen peroxide consumption (IndexBox). Not the full market, concentration basis not stated, not a contract. ${DEMAND_REGION}`,
    [
      { label: 'IndexBox hydrogen peroxide United States market overview 2024 (~1 Mt US consumption family; 100 kt/y ceiling is screening, not a contract)', url: 'https://www.indexbox.io/blog/hydrogen-peroxide-united-states-market-overview-2024-3/' },
    ]
  ),
  'pv-module': row(
    5e6, 'kg/year', 'screening', 'PV module screening regional ceiling',
    `5 kt/y screening offtake ceiling (~95 MWp/y at 52.7 kg/kWp). Tiny slice of the module market; not world production and not a contract. Fraunhofer module-mass family is BOM context — this ceiling is screening offtake. ${DEMAND_REGION}`,
    [{ label: 'Fraunhofer ISE Photovoltaics Report (module mass family; 5 kt/y ceiling is screening offtake, not production)', url: FRAUNHOFER_PV_REPORT }]
  ),
  steel: row(
    5e8, 'kg/year', 'screening', 'HBI / DRI iron screening regional ceiling',
    `500 kt/y screening offtake ceiling. Tiny slice of regional DRI/HBI iron; not world steel production and not a Platts HBI contract. USGS iron-ore / iron-and-steel PDFs are commodity-family context — this ceiling is screening offtake. ${DEMAND_REGION}`,
    [
      { label: 'USGS MCS 2025 iron and steel (commodity-family context; 500 kt/y DRI/HBI ceiling is screening offtake, not production)', url: USGS_STEEL },
      { label: 'World Bank commodity markets / pink sheet (metals family context; offtake cap is screening)', url: WB_PINK },
    ]
  ),
  titanium: row(
    2e7, 'kg/year', 'screening', 'Ti sponge screening regional ceiling',
    `20 kt/y screening offtake ceiling. Tiny slice of titanium sponge; not world sponge production and not a TIMET contract. USGS titanium PDF is commodity-family context — this ceiling is screening offtake. ${DEMAND_REGION}`,
    [
      { label: 'USGS MCS 2025 titanium (commodity-family context; 20 kt/y sponge ceiling is screening offtake, not production)', url: USGS_TI },
      { label: 'USGS MCS 2026 titanium (family context; offtake cap is screening, not a TIMET contract)', url: USGS_TI_2026 },
    ]
  ),
  'float-glass': row(
    5e7, 'kg/year', 'screening', 'float / solar glass screening regional ceiling',
    `50 kt/y screening offtake ceiling. Tiny slice of flat glass; a typical 500–700 t/day float line is ~180–255 kt/y. Not world production and not a Guardian/Xinyi contract. Glass for Europe / Burrows family is commodity context — this ceiling is screening offtake. ${DEMAND_REGION}`,
    [
      { label: 'Burrows & Fthenakis 2015 (float-line capacity family; 50 kt/y ceiling is screening offtake, not production)', url: BURROWS_PV_GLASS, doi: '10.1016/j.solmat.2014.09.028' },
      { label: 'Glass for Europe LCA of float glass (commodity-family context; offtake cap is screening)', url: GFE_FLOAT_LCA },
    ]
  ),
  lime: row(
    2e8, 'kg/year', 'screening', 'lime screening regional ceiling',
    '200 kt/y screening offtake ceiling: one 600 t/day kiln line, about 1% of the 15 Mt the US makes a year (USGS MCS 2026). Not a contract.',
    [{ label: 'USGS MCS 2026 lime (US production 15 Mt in 2025e; the 200 kt/y ceiling is screening offtake, not production)', url: USGS_LIME }]
  ),
  cement: row(
    5e8, 'kg/year', 'screening', 'USGS cement screening regional ceiling',
    `500 kt/y screening offtake ceiling. Tiny slice of grey cement; a typical 1.5 Mtpa dry line is ~1.5 Mt/y. USGS MCS 2026 US portland/blended/masonry 2025e ~84 Mt and world ~4 Gt are commodity context — this ceiling is screening offtake, not a mill contract. ${DEMAND_REGION}`,
    [
      { label: 'USGS MCS 2026 cement (commodity-family context; 500 kt/y ceiling is screening offtake, not production)', url: USGS_CEMENT },
    ]
  ),
  'copper-cathode': row(
    5e7, 'kg/year', 'screening', 'SX-EW cathode screening regional ceiling',
    `50 kt/y screening offtake ceiling. One Marimaca-class SX-EW nameplate; USGS MCS 2026 Chile refined copper 2025e ~1.7 Mt and world refinery ~29 Mt are commodity context — this ceiling is screening offtake, not a cathode contract. ${DEMAND_REGION}`,
    [
      { label: 'USGS MCS 2026 copper (commodity-family context; 50 kt/y cathode ceiling is screening offtake, not production)', url: USGS_COPPER },
      { label: 'Marimaca Oxide DFS — 50 kt/y cathode nameplate (capacity family; offtake cap is screening)', url: MARIMACA_DFS_2025 },
    ]
  ),
  'soda-ash': row(
    2e8, 'kg/year', 'screening', 'soda ash regional ceiling',
    `200 kt/y screening offtake ceiling, a small slice of the ~71 Mt/y world soda ash output (USGS MCS 2026, 2025e). Not a contract. ${DEMAND_REGION}`,
    [{ label: 'USGS MCS 2026 soda ash — world production 2025e 71 Mt (natural 19 Mt, synthetic 52 Mt); 200 kt/y ceiling is screening offtake', url: USGS_SODA_ASH }]
  ),
  polyethylene: row(
    2e8, 'kg/year', 'screening', 'polyethylene regional ceiling',
    `200 kt/y screening offtake ceiling, a small slice of the ~117 Mt/y world market (CMA, 2023). Not a contract. ${DEMAND_REGION}`,
    [{ label: 'Opportimes, 17 Apr 2024 (Braskem, citing CMA) — global demand in 2023: PE 117 Mt, PP 85 Mt, PVC 46 Mt', url: 'https://www.opportimes.com/en/braskem-production-and-global-demand-for-pe-pp-and-pvc/' }]
  ),
  propylene: row(
    2e8, 'kg/year', 'screening', 'propylene regional ceiling',
    `200 kt/y screening offtake ceiling, a small slice of the ~137 Mt/y world market. Not a contract. ${DEMAND_REGION}`,
    [{ label: 'IMARC propylene pricing report — global propylene volume 137.1 Mt in 2025', url: 'https://www.imarcgroup.com/propylene-pricing-report' }]
  ),
  polypropylene: row(
    2e8, 'kg/year', 'screening', 'polypropylene regional ceiling',
    `200 kt/y screening offtake ceiling, a small slice of the ~85 Mt/y world market (CMA, 2023). Not a contract. ${DEMAND_REGION}`,
    [{ label: 'Opportimes, 17 Apr 2024 (Braskem, citing CMA) — global demand in 2023: PE 117 Mt, PP 85 Mt, PVC 46 Mt', url: 'https://www.opportimes.com/en/braskem-production-and-global-demand-for-pe-pp-and-pvc/' }]
  ),
  pvc: row(
    2e8, 'kg/year', 'screening', 'pvc regional ceiling',
    `200 kt/y screening offtake ceiling, a small slice of the ~46 Mt/y world market (CMA, 2023). Not a contract. ${DEMAND_REGION}`,
    [{ label: 'Opportimes, 17 Apr 2024 (Braskem, citing CMA) — global demand in 2023: PE 117 Mt, PP 85 Mt, PVC 46 Mt', url: 'https://www.opportimes.com/en/braskem-production-and-global-demand-for-pe-pp-and-pvc/' }]
  ),
  ethanol: row(
    2e8, 'kg/year', 'screening', 'ethanol regional ceiling',
    `200 kt/y screening offtake ceiling, a small slice of the ~93 Mt/y world market. Not a contract. ${DEMAND_REGION}`,
    [{ label: 'Renewable Fuels Association — world fuel ethanol production 31.1 billion gallons in 2024 (≈ 93 Mt)', url: 'https://ethanolrfa.org/markets-and-statistics/annual-ethanol-production' }]
  ),
  meg: row(
    2e8, 'kg/year', 'screening', 'meg regional ceiling',
    `200 kt/y screening offtake ceiling, a small slice of the ~32 Mt/y world market. Not a contract. ${DEMAND_REGION}`,
    [{ label: 'Zhengzhou Commodity Exchange PTA handbook — 0.335 t MEG per t PET', url: 'https://english.czce.com.cn/en/rootfiles/2023/03/30/1681344050124601-1681344050137474.pdf' }]
  ),
  paraxylene: row(
    2e8, 'kg/year', 'screening', 'paraxylene regional ceiling',
    `200 kt/y screening offtake ceiling, a small slice of the ~63 Mt/y world market. Not a contract. ${DEMAND_REGION}`,
    [{ label: 'Towards Chem and Materials via GlobeNewswire, July 2025 — paraxylene volume about 62.6 Mt in 2024', url: 'https://www.globenewswire.com/news-release/2025/07/08/3111956/0/en/paraxylene-market-volume-to-hit-96-40-million-tons-by-2034-say-towards-chem-and-materials.html' }]
  ),
  pta: row(
    2e8, 'kg/year', 'screening', 'pta regional ceiling',
    `200 kt/y screening offtake ceiling, a small slice of the ~80 Mt/y world market. Not a contract. ${DEMAND_REGION}`,
    [{ label: 'Zhengzhou Commodity Exchange PTA handbook — world PTA capacity 114.4 Mt in 2021; 0.855 t PTA per t PET', url: 'https://english.czce.com.cn/en/rootfiles/2023/03/30/1681344050124601-1681344050137474.pdf' }]
  ),
  pet: row(
    2e8, 'kg/year', 'screening', 'pet regional ceiling',
    `200 kt/y screening offtake ceiling, a small slice of the ~95 Mt/y world market. Not a contract. ${DEMAND_REGION}`,
    [{ label: 'Textile Exchange Materials Market Report 2025 — polyester fibre about 78 Mt in 2024, 12% of it recycled', url: 'https://textileexchange.org/knowledge-center/reports/materials-market-report-2025/' }]
  ),
  'acetic-acid': row(
    2e8, 'kg/year', 'screening', 'acetic-acid regional ceiling',
    `200 kt/y screening offtake ceiling, a small slice of the ~16 Mt/y world market. Not a contract. ${DEMAND_REGION}`,
    [{ label: 'Energy Aspects, Acetic Acid — acetic acid took 7.3% of the 111.8 Mt of methanol made in 2024 (≈ 15 Mt of acid)', url: 'https://www.energyaspects.com/resources/insights/acetic-acid' }]
  ),
  'vinyl-acetate': row(
    2e8, 'kg/year', 'screening', 'vinyl-acetate regional ceiling',
    `200 kt/y screening offtake ceiling, a small slice of the ~7 Mt/y world market. Not a contract. ${DEMAND_REGION}`,
    [{ label: 'ChemAnalyst vinyl acetate market — demand about 6.9 Mt in 2024 (search-result figure; another report says 8.3 Mt in 2025)', url: 'https://www.chemanalyst.com/industry-report/vinyl-acetate-monomer-market-605' },
      { label: 'Mysteel, 16 Jun 2026 — China\'s vinyl acetate capacity 4.19 Mt/y', url: 'https://www.mysteel.net/news/5128377-china-vac-capacity-up-8-yoy-to-419-mln-ty-in-2026' }]
  ),
  eva: row(
    2e8, 'kg/year', 'screening', 'eva regional ceiling',
    `200 kt/y screening offtake ceiling, a small slice of the ~1.75 Mt/y world market. Not a contract. ${DEMAND_REGION}`,
    [{ label: 'First Applied (Hangzhou First) 2025 annual report — 2,810M m² of film sold, over half the market', url: 'https://pdf.dfcfw.com/pdf/H2_AN202604081821063392_1.pdf' },
      { label: 'China PV encapsulation film report — global encapsulant shipments about 3.8 bn m² in 2025 (unattributed trade report; indicative)', url: 'https://faxiangongchang.com/en/reports/china-pv-encapsulation-film-2026' }]
  ),
  carbon: row(
    1e8, 'kg/year', 'screening', 'calcined-coke-grade carbon regional ceiling',
    `100 kt/y screening offtake ceiling, a small slice of the ~30 Mt/y of calcined petroleum coke used for aluminium anodes (SMM, 2024). Not a contract. ${DEMAND_REGION}`,
    [{ label: 'SMM — calcined petroleum coke used for aluminium 30.09 Mt in 2024; 100 kt/y ceiling is screening offtake', url: SMM_CALCINED_COKE }]
  ),
  'magnesium-metal': row(
    2e7, 'kg/year', 'screening', 'Mg metal regional ceiling',
    `20 kt/y screening offtake ceiling, a small slice of the ~1.1 Mt/y world primary magnesium output (USGS MCS 2026, 2025e). Not a contract. ${DEMAND_REGION}`,
    [{ label: 'USGS MCS 2026 magnesium metal — world primary production 2025e 1,100 kt (China 950 kt); 20 kt/y ceiling is screening offtake', url: USGS_MG_METAL_2026 }]
  ),
  'titanium-tetrachloride': row(
    8e7, 'kg/year', 'screening', 'TiCl4 regional ceiling',
    `80 kt/y screening offtake ceiling: the TiCl₄ that the 20 kt/y titanium-sponge ceiling of this table consumes (3.96 kg TiCl₄ per kg Ti). Not a contract. ${DEMAND_REGION}`,
    [{ label: 'USGS MCS 2026 titanium (world sponge 2025e 370 kt; 80 kt/y TiCl₄ ceiling is screening offtake)', url: USGS_TI_2026 }]
  ),
};

const MINERAL_DEMAND_KEYS = Object.freeze(['lithium', 'bromine', 'potash', 'salt', 'gypsum', 'magnesium']);
const FUEL_CHEM_DEMAND_KEYS = Object.freeze(['caustic', 'chlorine', 'ammonia', 'oxygen', 'methane', 'methanol', 'hydrogen', 'water', 'gluconic', 'hydrogen-peroxide', 'urea', 'ethylene', 'diesel']);

function cloneDemandRow(item, extraNote, extra = {}) {
  const cloned = {
    value: item.value,
    unit: item.unit,
    quality: item.quality,
    source: item.source,
    note: extraNote ? `${item.note} ${extraNote}` : item.note,
    evidence: item.evidence,
  };
  if (item.inherit) cloned.inherit = item.inherit;
  if (extra.inherit) cloned.inherit = extra.inherit;
  return cloned;
}

function inheritDemand(base, inheritNote, overrides = {}, inheritFrom = DEFAULT_DEMAND_REGION_ID) {
  const out = {};
  for (const [key, item] of Object.entries(base)) {
    out[key] = overrides[key] || cloneDemandRow(item, inheritNote, { inherit: inheritFrom });
  }
  return out;
}

const CHILE_INHERIT_NOTE = 'Inherited me-levant screening offtake; Chile table only regionalizes lithium. Not a plant contract.';
const AUSTRALIA_INHERIT_NOTE = 'Inherited me-levant screening offtake for fuels/chemicals without a cited Australia mineral series. Not a plant contract.';
const DEFAULT_INHERIT_NOTE = 'Inherited me-levant screening offtake (unmapped site.region). Not a plant contract.';
const GULF_INHERIT_NOTE = 'Inherited me-levant screening offtake for Gulf fuels/chemicals without a cited Gulf mineral series. Not a plant contract.';
const EUROPE_INHERIT_NOTE = 'Inherited me-levant screening offtake for Europe fuels/chemicals without a cited Europe mineral series. Not a plant contract.';
const INDIA_INHERIT_NOTE = 'Inherited me-levant screening offtake for India fuels/chemicals without a cited India mineral series. Not a plant contract.';
const TEXAS_INHERIT_NOTE = 'Inherited me-levant screening offtake for Texas / US Gulf fuels/chemicals without a cited US mineral series. Not a plant contract.';
const SOUTHERN_AFRICA_INHERIT_NOTE = 'Inherited me-levant screening offtake for Southern Africa fuels/chemicals without a cited regional mineral series. Not a plant contract.';
const ASIA_CHINA_INHERIT_NOTE = 'Inherited me-levant screening offtake for China/Asia fuels/chemicals without a cited China mineral series. Not a plant contract.';

const demandChile = inheritDemand(demand, CHILE_INHERIT_NOTE, {
  lithium: row(
    2e7, 'kg/year', 'screening', 'USGS MCS Chile Li production order',
    'Conservative 20,000 t/y LCE-proxy ceiling, below USGS MCS 2025 Chile mine production 2024e ~49,000 t lithium content (major producer; world 2024e ~240,000 t). Chile is supply-side — this is not an offtake contract and not a LiCl quote.',
    [{ label: 'USGS MCS 2025 lithium — Chile mine production 2024e ~49,000 t Li content (world 2024e ~240,000 t); not an offtake contract', url: USGS_LI }]
  ),
});

const demandAustralia = inheritDemand(demand, AUSTRALIA_INHERIT_NOTE, {
  lithium: row(
    5e6, 'kg/year', 'screening', 'USGS MCS Australia Li production order',
    'Conservative 5,000 t/y LCE-proxy ceiling, well below USGS MCS 2026 Australia mine production 2025e ~92,000 t lithium content. That production is hard-rock spodumene, not a Lake Mackay brine offtake. Not a plant contract and not a LiCl quote.',
    [{ label: 'USGS MCS 2026 lithium — Australia mine production 2025e ~92,000 t Li content (hard-rock spodumene); not a brine offtake contract', url: USGS_LI_2026 }]
  ),
  bromine: row(
    2e6, 'kg/year', 'screening', 'USGS MCS bromine; Australia not listed',
    'Conservative 2,000 t/y regional ceiling. USGS MCS 2026 bromine world table lists Israel, Jordan, China, India, Japan, Ukraine, and withheld US — Australia is not a listed producer. Not a Dead Sea inherit and not a plant contract.',
    [{ label: 'USGS MCS 2026 bromine — Australia not a listed producer; not a plant offtake', url: USGS_BR_2026 }]
  ),
  potash: row(
    1e8, 'kg/year', 'screening', 'USGS MCS potash; Australia not listed',
    'Conservative 100 kt/y regional ceiling. USGS MCS 2026 potash world table does not list Australia among producers (Canada, Belarus, Russia, China, Germany, Israel, Jordan, …). Not a Dead Sea inherit and not a plant contract.',
    [{ label: 'USGS MCS 2026 potash — Australia not a listed producer; not a plant offtake', url: USGS_K_2026 }]
  ),
  salt: row(
    3e9, 'kg/year', 'screening', 'USGS MCS Australia salt production',
    'Conservative 3 Mt/y regional industrial/export ceiling, below USGS MCS 2026 Australia salt production 2025e ~12 Mt. Solar-salt trade proxy, not a Lake Mackay or Port Hedland offtake contract.',
    [{ label: 'USGS MCS 2026 salt — Australia production 2025e ~12 Mt; not a plant offtake', url: USGS_SALT_2026 }]
  ),
  gypsum: row(
    1e9, 'kg/year', 'screening', 'USGS MCS Australia gypsum production',
    'Conservative 1 Mt/y regional construction/ag ceiling, below USGS MCS 2026 Australia gypsum 2025e ~4.2 Mt. Not a plant offtake contract.',
    [{ label: 'USGS MCS 2026 gypsum — Australia production 2025e ~4.2 Mt; not a plant offtake', url: USGS_GYP_2026 }]
  ),
  magnesium: row(
    5e7, 'kg/year', 'screening', 'USGS MCS Australia magnesite; brine compound',
    'Conservative 50 kt/y brine-Mg-compound ceiling, not Mg-metal and not magnesite offtake. USGS MCS 2026 magnesite Australia 2025e ~400 kt gross. Screening, not a plant contract.',
    [{ label: 'USGS MCS 2026 magnesium compounds — Australia magnesite 2025e ~400 kt gross; brine-compound ceiling, not metal', url: USGS_MG_2026 }]
  ),
});

const demandDefault = inheritDemand(demand, DEFAULT_INHERIT_NOTE);

const demandGulf = inheritDemand(demand, GULF_INHERIT_NOTE, {
  lithium: row(
    5e5, 'kg/year', 'screening', 'USGS MCS lithium; Gulf not listed',
    'Conservative 500 t/y LCE-proxy ceiling. USGS MCS 2026 lithium world table does not list Gulf states as mine producers (Australia, Chile, China, Argentina, …). Not a Dead Sea inherit and not a plant offtake contract.',
    [{ label: 'USGS MCS 2026 lithium — Gulf states not listed as mine producers; not an offtake contract', url: USGS_LI_2026 }]
  ),
  bromine: row(
    5e6, 'kg/year', 'screening', 'USGS MCS bromine; Gulf ≠ Dead Sea',
    'Conservative 5,000 t/y regional ceiling. USGS MCS 2026 bromine producers are Israel, Jordan, China, India, Japan, Ukraine, and withheld US — not KSA/UAE/Qatar. Dead Sea Br is Levant, not Gulf. Not a plant contract.',
    [{ label: 'USGS MCS 2026 bromine — Gulf states not listed; Dead Sea is Levant not Gulf; not a plant offtake', url: USGS_BR_2026 }]
  ),
  potash: row(
    1e8, 'kg/year', 'screening', 'USGS MCS potash; Gulf not listed',
    'Conservative 100 kt/y regional ceiling. USGS MCS 2026 potash lists Israel/Jordan Dead Sea, not Gulf states. Not a Dead Sea inherit and not a plant contract.',
    [{ label: 'USGS MCS 2026 potash — Gulf states not listed as producers; not a plant offtake', url: USGS_K_2026 }]
  ),
  salt: row(
    1e9, 'kg/year', 'screening', 'USGS MCS Saudi salt production',
    'Conservative 1 Mt/y regional industrial ceiling, below USGS MCS 2026 Saudi Arabia salt 2025e ~2.4 Mt. Not a SWCC/DEWA offtake contract.',
    [{ label: 'USGS MCS 2026 salt — Saudi Arabia production 2025e ~2.4 Mt; not a plant offtake', url: USGS_SALT_2026 }]
  ),
  gypsum: row(
    2e9, 'kg/year', 'screening', 'USGS MCS Oman/Saudi gypsum',
    'Conservative 2 Mt/y regional construction ceiling, below USGS MCS 2026 Oman gypsum 2025e ~14 Mt and Saudi Arabia ~3.8 Mt. Not a plant offtake contract.',
    [{ label: 'USGS MCS 2026 gypsum — Oman ~14 Mt and Saudi Arabia ~3.8 Mt (2025e); not a plant offtake', url: USGS_GYP_2026 }]
  ),
  magnesium: row(
    2e7, 'kg/year', 'screening', 'USGS MCS magnesite; Gulf not listed',
    'Conservative 20 kt/y brine-Mg-compound ceiling, not Mg-metal. USGS MCS 2026 magnesite world table does not list Gulf states. Screening, not a plant contract.',
    [{ label: 'USGS MCS 2026 magnesium compounds — Gulf states not listed magnesite producers; brine-compound ceiling, not metal', url: USGS_MG_2026 }]
  ),
});

const demandEurope = inheritDemand(demand, EUROPE_INHERIT_NOTE, {
  lithium: row(
    2e5, 'kg/year', 'screening', 'USGS MCS Portugal Li production order',
    'Conservative 200 t/y LCE-proxy ceiling, below USGS MCS 2026 Portugal mine production 2025e ~380 t lithium content (Europe’s listed producer). Not a brine offtake and not a plant contract.',
    [{ label: 'USGS MCS 2026 lithium — Portugal mine production 2025e ~380 t Li content; not an offtake contract', url: USGS_LI_2026 }]
  ),
  bromine: row(
    5e6, 'kg/year', 'screening', 'USGS MCS bromine; Europe small',
    'Conservative 5,000 t/y regional ceiling. USGS MCS 2026 bromine lists Ukraine ~6,000 t 2025e; Western Europe is not a listed elemental-Br producer. Not a Dead Sea inherit and not a plant contract.',
    [{ label: 'USGS MCS 2026 bromine — Ukraine ~6,000 t 2025e; Western Europe not a listed producer; not a plant offtake', url: USGS_BR_2026 }]
  ),
  potash: row(
    1e9, 'kg/year', 'screening', 'USGS MCS Germany/Spain potash',
    'Conservative 1 Mt/y regional ceiling, below USGS MCS 2026 Germany potash 2025e ~3 Mt K₂O plus Spain ~450 kt. Screening offtake, not a K+S contract.',
    [{ label: 'USGS MCS 2026 potash — Germany ~3 Mt and Spain ~450 kt K₂O (2025e); not a plant offtake', url: USGS_K_2026 }]
  ),
  salt: row(
    8e9, 'kg/year', 'screening', 'USGS MCS Europe salt production',
    'Conservative 8 Mt/y regional industrial ceiling, below USGS MCS 2026 Germany ~15 Mt, Netherlands ~5.4 Mt, Spain ~4 Mt, France ~4.5 Mt, UK ~2.6 Mt, Poland ~4.1 Mt (2025e). Not a plant offtake contract.',
    [{ label: 'USGS MCS 2026 salt — Europe producers (Germany ~15 Mt, Spain ~4 Mt, … 2025e); not a plant offtake', url: USGS_SALT_2026 }]
  ),
  gypsum: row(
    2e9, 'kg/year', 'screening', 'USGS MCS Europe gypsum production',
    'Conservative 2 Mt/y regional construction ceiling, below USGS MCS 2026 Spain gypsum 2025e ~11 Mt, Germany ~4.7 Mt, France ~2.4 Mt. Not a plant offtake contract.',
    [{ label: 'USGS MCS 2026 gypsum — Spain ~11 Mt, Germany ~4.7 Mt, France ~2.4 Mt (2025e); not a plant offtake', url: USGS_GYP_2026 }]
  ),
  magnesium: row(
    5e7, 'kg/year', 'screening', 'USGS MCS Europe magnesite; brine compound',
    'Conservative 50 kt/y brine-Mg-compound ceiling, not Mg-metal. USGS MCS 2026 magnesite 2025e: Austria ~650 kt, Spain ~640 kt, Slovakia ~330 kt, Greece ~130 kt gross. Screening, not a plant contract.',
    [{ label: 'USGS MCS 2026 magnesium compounds — Europe magnesite (Austria/Spain/Slovakia/Greece 2025e); brine-compound ceiling, not metal', url: USGS_MG_2026 }]
  ),
});

const demandIndia = inheritDemand(demand, INDIA_INHERIT_NOTE, {
  lithium: row(
    2e5, 'kg/year', 'screening', 'USGS MCS lithium; India not listed',
    'Conservative 200 t/y LCE-proxy ceiling. USGS MCS 2026 lithium world table does not list India as a mine producer. Not a Dead Sea inherit and not a plant offtake contract.',
    [{ label: 'USGS MCS 2026 lithium — India not listed as a mine producer; not an offtake contract', url: USGS_LI_2026 }]
  ),
  bromine: row(
    3e6, 'kg/year', 'screening', 'USGS MCS India bromine production',
    'Conservative 3,000 t/y regional ceiling, below USGS MCS 2026 India bromine 2025e ~7,000 t. Not a Dead Sea inherit and not a plant contract.',
    [{ label: 'USGS MCS 2026 bromine — India production 2025e ~7,000 t; not a plant offtake', url: USGS_BR_2026 }]
  ),
  potash: row(
    1e8, 'kg/year', 'screening', 'USGS MCS potash; India not listed',
    'Conservative 100 kt/y regional ceiling. USGS MCS 2026 potash world table does not list India among producers. Not a Dead Sea inherit and not a plant contract.',
    [{ label: 'USGS MCS 2026 potash — India not a listed producer; not a plant offtake', url: USGS_K_2026 }]
  ),
  salt: row(
    4e9, 'kg/year', 'screening', 'USGS MCS India salt production',
    'Conservative 4 Mt/y regional industrial ceiling, below USGS MCS 2026 India salt 2025e ~30 Mt. Not a Mundra offtake contract.',
    [{ label: 'USGS MCS 2026 salt — India production 2025e ~30 Mt; not a plant offtake', url: USGS_SALT_2026 }]
  ),
  gypsum: row(
    1e9, 'kg/year', 'screening', 'USGS MCS India gypsum production',
    'Conservative 1 Mt/y regional construction/ag ceiling, below USGS MCS 2026 India gypsum 2025e ~4.3 Mt. Not a plant offtake contract.',
    [{ label: 'USGS MCS 2026 gypsum — India production 2025e ~4.3 Mt; not a plant offtake', url: USGS_GYP_2026 }]
  ),
  magnesium: row(
    2e7, 'kg/year', 'screening', 'USGS MCS India magnesite; brine compound',
    'Conservative 20 kt/y brine-Mg-compound ceiling, not Mg-metal. USGS MCS 2026 India magnesite 2025e ~85 kt gross. Screening, not a plant contract.',
    [{ label: 'USGS MCS 2026 magnesium compounds — India magnesite 2025e ~85 kt gross; brine-compound ceiling, not metal', url: USGS_MG_2026 }]
  ),
});

const demandTexas = inheritDemand(demand, TEXAS_INHERIT_NOTE, {
  lithium: row(
    5e5, 'kg/year', 'screening', 'USGS MCS US lithium; production withheld',
    'Conservative 500 t/y LCE-proxy ceiling. USGS MCS 2026 US lithium mine production is withheld (W); the listed US source is a Nevada brine operation, not a Texas Gulf offtake. Not a plant contract.',
    [{ label: 'USGS MCS 2026 lithium — US mine production withheld (W); Nevada brine, not Texas Gulf; not an offtake contract', url: USGS_LI_2026 }]
  ),
  bromine: row(
    2e7, 'kg/year', 'screening', 'USGS MCS US bromine; production withheld',
    'Conservative 20,000 t/y regional ceiling. USGS MCS 2026: the United States is a leading bromine producer (Arkansas underground brines) but production is withheld (W). Arkansas brines are not a Texas Gulf offtake. Not a Dead Sea inherit and not a plant contract.',
    [{ label: 'USGS MCS 2026 bromine — US production withheld (W); Arkansas brines, not Texas Gulf offtake', url: USGS_BR_2026 }]
  ),
  potash: row(
    2e8, 'kg/year', 'screening', 'USGS MCS US potash production',
    'Conservative 200 kt/y regional ceiling, below USGS MCS 2026 US potash 2025e ~500 kt K₂O. Not a Texas Gulf offtake contract.',
    [{ label: 'USGS MCS 2026 potash — US production 2025e ~500 kt K₂O; not a plant offtake', url: USGS_K_2026 }]
  ),
  salt: row(
    8e9, 'kg/year', 'screening', 'USGS MCS US salt; Texas a top state',
    'Conservative 8 Mt/y regional industrial ceiling, below USGS MCS 2026 US salt 2025e ~40 Mt. Texas is among the top producing States. Screening, not a plant offtake contract.',
    [{ label: 'USGS MCS 2026 salt — US production 2025e ~40 Mt (Texas among top States); not a plant offtake', url: USGS_SALT_2026 }]
  ),
  gypsum: row(
    2e9, 'kg/year', 'screening', 'USGS MCS US gypsum; Texas a leading state',
    'Conservative 2 Mt/y regional construction ceiling, below USGS MCS 2026 US crude gypsum 2025e ~20 Mt. Texas is a leading crude-gypsum State. Not a plant offtake contract.',
    [{ label: 'USGS MCS 2026 gypsum — US crude production 2025e ~20 Mt (Texas a leading State); not a plant offtake', url: USGS_GYP_2026 }]
  ),
  magnesium: row(
    1e8, 'kg/year', 'screening', 'USGS MCS US Mg compounds; seawater/brine',
    'Conservative 100 kt/y brine-Mg-compound ceiling, not Mg-metal. USGS MCS 2026 US magnesium-compounds production 2025e ~400 kt MgO from seawater and brines (CA/DE seawater, MI well brines, UT lake brines) — not a Texas Gulf offtake. Screening, not a plant contract.',
    [{ label: 'USGS MCS 2026 magnesium compounds — US production 2025e ~400 kt MgO (seawater/brines); brine-compound ceiling, not metal', url: USGS_MG_2026 }]
  ),
});

const demandSouthernAfrica = inheritDemand(demand, SOUTHERN_AFRICA_INHERIT_NOTE, {
  lithium: row(
    2e5, 'kg/year', 'screening', 'USGS MCS lithium; Namibia removed',
    'Conservative 200 t/y LCE-proxy ceiling. USGS MCS 2026: Namibia was temporarily removed from lithium mine production owing to legal uncertainties. Zimbabwe ~28,000 t 2025e is not a Walvis Bay / Namibia offtake. Not a plant contract.',
    [{ label: 'USGS MCS 2026 lithium — Namibia temporarily removed from mine production; not a Walvis offtake', url: USGS_LI_2026 }]
  ),
  bromine: row(
    2e6, 'kg/year', 'screening', 'USGS MCS bromine; Southern Africa not listed',
    'Conservative 2,000 t/y regional ceiling. USGS MCS 2026 bromine world table does not list Namibia or South Africa. Not a Dead Sea inherit and not a plant contract.',
    [{ label: 'USGS MCS 2026 bromine — Southern Africa not a listed producer; not a plant offtake', url: USGS_BR_2026 }]
  ),
  potash: row(
    5e7, 'kg/year', 'screening', 'USGS MCS potash; Southern Africa not listed',
    'Conservative 50 kt/y regional ceiling. USGS MCS 2026 potash world table does not list Namibia or South Africa among producers. Not a Dead Sea inherit and not a plant contract.',
    [{ label: 'USGS MCS 2026 potash — Southern Africa not a listed producer; not a plant offtake', url: USGS_K_2026 }]
  ),
  salt: row(
    5e8, 'kg/year', 'screening', 'USGS MCS salt; Southern Africa not listed',
    'Conservative 500 kt/y regional industrial ceiling. USGS MCS 2026 salt country table does not list Namibia or South Africa among the named producers. Not a Namport offtake contract.',
    [{ label: 'USGS MCS 2026 salt — Southern Africa not among named country producers; not a plant offtake', url: USGS_SALT_2026 }]
  ),
  gypsum: row(
    2e8, 'kg/year', 'screening', 'USGS MCS gypsum; Southern Africa not listed',
    'Conservative 200 kt/y regional construction ceiling. USGS MCS 2026 gypsum country table does not list Namibia or South Africa among the named producers. Not a plant offtake contract.',
    [{ label: 'USGS MCS 2026 gypsum — Southern Africa not among named country producers; not a plant offtake', url: USGS_GYP_2026 }]
  ),
  magnesium: row(
    1e7, 'kg/year', 'screening', 'USGS MCS magnesite; Southern Africa not listed',
    'Conservative 10 kt/y brine-Mg-compound ceiling, not Mg-metal. USGS MCS 2026 magnesite world table does not list Namibia or South Africa. Screening, not a plant contract.',
    [{ label: 'USGS MCS 2026 magnesium compounds — Southern Africa not listed magnesite producers; brine-compound ceiling, not metal', url: USGS_MG_2026 }]
  ),
});

const demandAsiaChina = inheritDemand(demand, ASIA_CHINA_INHERIT_NOTE, {
  lithium: row(
    2e7, 'kg/year', 'screening', 'USGS MCS China Li production order',
    'Conservative 20,000 t/y LCE-proxy ceiling, below USGS MCS 2026 China mine production 2025e ~62,000 t lithium content (2024 ~41,400 t). China is a major producer (mineral and brine). National supply-side — not a Zabuye or Qaidam offtake contract and not a LiCl quote.',
    [{ label: 'USGS MCS 2026 lithium — China mine production 2025e ~62,000 t Li content (2024 ~41,400 t); not an offtake contract', url: USGS_LI_2026 }]
  ),
  bromine: row(
    4e7, 'kg/year', 'screening', 'USGS MCS China bromine production',
    'Conservative 40,000 t/y regional ceiling, below USGS MCS 2026 China bromine 2025e ~90,000 t (2024 ~100,000 t). China is a listed producer. Not a Dead Sea inherit and not a plant contract.',
    [{ label: 'USGS MCS 2026 bromine — China production 2025e ~90,000 t (2024 ~100,000 t); not a plant offtake', url: USGS_BR_2026 }]
  ),
  potash: row(
    3e9, 'kg/year', 'screening', 'USGS MCS China potash production',
    'Conservative 3 Mt/y regional ceiling, below USGS MCS 2026 China potash 2025e ~6.3 Mt K₂O. National production (Qinghai is a major district) is not a Qaidam plant offtake contract.',
    [{ label: 'USGS MCS 2026 potash — China production 2025e ~6.3 Mt K₂O; not a plant offtake', url: USGS_K_2026 }]
  ),
  salt: row(
    1e10, 'kg/year', 'screening', 'USGS MCS China salt production',
    'Conservative 10 Mt/y regional industrial ceiling, below USGS MCS 2026 China salt 2025e ~56 Mt. Not a plant offtake contract.',
    [{ label: 'USGS MCS 2026 salt — China production 2025e ~56 Mt; not a plant offtake', url: USGS_SALT_2026 }]
  ),
  gypsum: row(
    2e9, 'kg/year', 'screening', 'USGS MCS China gypsum production',
    'Conservative 2 Mt/y regional construction ceiling, below USGS MCS 2026 China gypsum 2025e ~12 Mt. Not a plant offtake contract.',
    [{ label: 'USGS MCS 2026 gypsum — China production 2025e ~12 Mt; not a plant offtake', url: USGS_GYP_2026 }]
  ),
  magnesium: row(
    1e8, 'kg/year', 'screening', 'USGS MCS China magnesite; brine compound',
    'Conservative 100 kt/y brine-Mg-compound ceiling, not Mg-metal and not magnesite offtake. USGS MCS 2026 China magnesite 2025e ~12.7 Mt gross. Screening, not a plant contract.',
    [{ label: 'USGS MCS 2026 magnesium compounds — China magnesite 2025e ~12.7 Mt gross; brine-compound ceiling, not metal', url: USGS_MG_2026 }]
  ),
  silicon: row(
    5e8, 'kg/year', 'screening', 'USGS MCS silicon metal; China regional ceiling',
    'Conservative 500 kt/y regional MG-Si ceiling. USGS MCS prices metallurgical-grade silicon metal; this is a screening offtake slice, not China production and not a contract.',
    [{ label: 'USGS MCS 2025 silicon metal (price series; 500 kt/y China ceiling is screening offtake, not production)', url: USGS_SI }]
  ),
  aluminium: row(
    2e9, 'kg/year', 'screening', 'USGS MCS aluminum; China regional ceiling',
    'Conservative 2 Mt/y regional primary-aluminium ceiling. USGS MCS 2025 world smelter production 2024e ~72 Mt and China ~43 Mt — this ceiling is a tiny slice of China, not production and not a contract.',
    [{ label: 'USGS MCS 2025 aluminum — world smelter ~72 Mt / China ~43 Mt (2024e); 2 Mt/y China ceiling is screening offtake, not production', url: USGS_AL }]
  ),
  polysilicon: row(
    2e8, 'kg/year', 'screening', 'SoG poly China/Asia ceiling; USGS silicon family context',
    'Conservative 200 kt/y China/Asia solar-grade poly ceiling (China dominates SoG poly). USGS MCS silicon PDF is commodity-family context — this ceiling is screening offtake, not USGS silicon-metal production and not a contract.',
    [{ label: 'USGS MCS 2025 silicon (commodity-family context; 200 kt/y China poly ceiling is screening offtake, not USGS silicon-metal production)', url: USGS_SI }]
  ),
  'pv-module': row(
    5e8, 'kg/year', 'screening', 'PV module China/Asia ceiling',
    'Conservative 500 kt/y China/Asia module ceiling (~9.5 GWp/y at 52.7 kg/kWp). China dominates module assembly. Screening offtake, not a production table and not a contract.',
    [{ label: 'Fraunhofer ISE Photovoltaics Report (module mass family; 500 kt/y China ceiling is screening offtake, not production)', url: FRAUNHOFER_PV_REPORT }]
  ),
  steel: row(
    5e9, 'kg/year', 'screening', 'HBI / DRI iron China/Asia ceiling',
    'Conservative 5 Mt/y China/Asia DRI/HBI ceiling. China dominates crude steel. USGS iron-and-steel PDF is commodity-family context. Screening offtake, not a production table and not a Platts HBI contract.',
    [
      { label: 'USGS MCS 2025 iron and steel (commodity-family context; 5 Mt/y China DRI/HBI ceiling is screening offtake, not production)', url: USGS_STEEL },
      { label: 'World Bank commodity markets / pink sheet (metals family context; China ceiling is screening offtake)', url: WB_PINK },
    ]
  ),
  titanium: row(
    1e8, 'kg/year', 'screening', 'Ti sponge China/Asia ceiling',
    'Conservative 100 kt/y China/Asia titanium-sponge ceiling. China is a large sponge producer. USGS titanium PDF is commodity-family context. Screening offtake, not a production table and not a TIMET contract.',
    [
      { label: 'USGS MCS 2025 titanium (commodity-family context; 100 kt/y China sponge ceiling is screening offtake, not production)', url: USGS_TI },
      { label: 'USGS MCS 2026 titanium (family context; China ceiling is screening offtake, not a TIMET contract)', url: USGS_TI_2026 },
    ]
  ),
  'float-glass': row(
    5e8, 'kg/year', 'screening', 'float / solar glass China/Asia ceiling',
    'Conservative 500 kt/y China/Asia float/solar-glass ceiling. China dominates solar glass. Screening offtake, not a production table and not a Xinyi/Flat Glass Group contract.',
    [
      { label: 'Burrows & Fthenakis 2015 (float-line capacity family; 500 kt/y China ceiling is screening offtake, not production)', url: BURROWS_PV_GLASS, doi: '10.1016/j.solmat.2014.09.028' },
      { label: 'Glass for Europe LCA of float glass (commodity-family context; China ceiling is screening offtake)', url: GFE_FLOAT_LCA },
    ]
  ),
  lime: row(
    2e9, 'kg/year', 'screening', 'lime China/Asia ceiling',
    '2 Mt/y China/Asia screening ceiling against the 310 Mt China makes a year (USGS MCS 2026). Not a contract.',
    [{ label: 'USGS MCS 2026 lime (China 310 Mt in 2025e; the 2 Mt/y ceiling is screening offtake, not production)', url: USGS_LIME }]
  ),
  cement: row(
    5e9, 'kg/year', 'screening', 'USGS cement China/Asia ceiling',
    'Conservative 5 Mt/y China/Asia grey-cement ceiling. USGS MCS 2026 China cement 2024 ~1.9 Gt — this ceiling is a tiny slice, not production and not a mill contract.',
    [
      { label: 'USGS MCS 2026 cement (commodity-family context; 5 Mt/y China ceiling is screening offtake, not production)', url: USGS_CEMENT },
    ]
  ),
  'copper-cathode': row(
    5e8, 'kg/year', 'screening', 'SX-EW cathode China/Asia ceiling',
    'Conservative 500 kt/y China/Asia refined-copper ceiling. USGS MCS 2026 China refinery 2025e ~14 Mt — this ceiling is a tiny slice, not production and not a cathode contract.',
    [
      { label: 'USGS MCS 2026 copper (commodity-family context; 500 kt/y China cathode ceiling is screening offtake, not production)', url: USGS_COPPER },
    ]
  ),
  'ndpr-oxide': row(
    2e6, 'kg/year', 'screening', 'NdPr oxide China/Asia ceiling; ionic-clay supply',
    'Conservative 2,000 t/y China/Asia NdPr-oxide ceiling. China dominates ionic-clay supply. Screening offtake, not a production table and not a contract.',
    [{ label: 'USGS MCS 2026 rare earths (commodity-family context; 2 kt/y China NdPr ceiling is screening offtake, not production)', url: 'https://pubs.usgs.gov/periodicals/mcs2026/mcs2026-rare-earths.pdf' }]
  ),
  'other-reo': row(
    1e7, 'kg/year', 'screening', 'mixed other-REO China/Asia ceiling; ionic-clay supply',
    'Conservative 10,000 t/y China/Asia mixed other-REO ceiling. China dominates ionic-clay supply. Screening offtake, not a production table and not a contract.',
    [{ label: 'USGS MCS 2026 rare earths (commodity-family context; 10 kt/y China other-REO ceiling is screening offtake, not production)', url: 'https://pubs.usgs.gov/periodicals/mcs2026/mcs2026-rare-earths.pdf' }]
  ),
  urea: row(
    5e8, 'kg/year', 'screening', 'IEA/USGS fertilizer urea; China/Asia ceiling',
    'Conservative 500 kt/y China/Asia urea ceiling. China is a large urea producer. IEA ammonia/fertilizer family and USGS nitrogen (fixed) are commodity context. Screening offtake, not a contract and not a silent ME-Levant inherit.',
    [
      { label: 'IEA Ammonia Technology Roadmap (ammonia/fertilizer family; 500 kt/y China urea ceiling is screening offtake, not a contract)', url: IEA_NH3 },
      { label: 'USGS MCS 2025 nitrogen (fixed) — fertilizer-family context; 500 kt/y China ceiling is screening offtake, not production', url: USGS_N },
    ]
  ),
  ethylene: row(
    5e8, 'kg/year', 'screening', 'ethylene China/Asia ceiling; MTO producer region',
    'Conservative 500 kt/y China/Asia ethylene ceiling. China hosts most commercial MTO capacity. IEA ethylene family is commodity context. Screening offtake, not a contract and not a silent ME-Levant inherit.',
    [
      { label: 'IEA ethylene capacity/demand family (commodity context; 500 kt/y China ceiling is screening offtake, not a contract)', url: IEA_ETHYLENE },
      { label: 'Yokogawa — Sinopec Zhongyuan S-MTO 600 kt/y (China MTO capacity-family context; offtake cap is screening)', url: SINOPEC_MTO_YOKOGAWA },
    ]
  ),
  diesel: row(
    1e9, 'kg/year', 'screening', 'diesel/gasoil China/Asia ceiling',
    'Conservative 1 Mt/y China/Asia diesel/gasoil ceiling. China is a large distillate market. EIA/World Bank gasoil family is commodity context. Screening offtake, not a contract and not a silent ME-Levant inherit.',
    [
      { label: 'EIA gasoline and diesel fuel update (commodity context; 1 Mt/y China ceiling is screening offtake, not a contract)', url: EIA_DIESEL },
      { label: 'World Bank commodity markets / pink sheet (gasoil family; China ceiling is screening offtake)', url: WB_PINK },
    ]
  ),
});

const demandByRegion = {
  'me-levant': demand,
  gulf: demandGulf,
  'chile-atacama': demandChile,
  australia: demandAustralia,
  europe: demandEurope,
  india: demandIndia,
  texas: demandTexas,
  'southern-africa': demandSouthernAfrica,
  'asia-china': demandAsiaChina,
  default: demandDefault,
};

const IEA_ELEC_EVIDENCE = [
  { label: 'IEA Electricity 2024 (family; screening industrial tariff overlay, not a PPA)', url: IEA_ELEC },
  { label: 'IEA Electricity 2026 (family; energy-intensive industrial price gaps, not a PPA)', url: IEA_ELEC_2026 },
];

// Screening industrial-power overlays (not a PPA). Default / unmapped keep costs.power ($0.04/kWh).
const powerByRegion = {
  'me-levant': row(
    0.04, '$/kWh', 'screening', 'IEA industrial electricity family',
    'Levant industrial power screening overlay ~$40/MWh (global $30–50/MWh mid). IEA Electricity family order — not an IEC/NEPCO tariff or plant PPA.',
    IEA_ELEC_EVIDENCE
  ),
  gulf: row(
    0.04, '$/kWh', 'screening', 'IEA industrial electricity family',
    'Gulf industrial power screening overlay ~$40/MWh (gas-linked industrial order at the global $30–50/MWh mid). IEA Electricity family order — not a DEWA/EWEC/KAHRAMAA PPA or plant tariff.',
    IEA_ELEC_EVIDENCE
  ),
  'chile-atacama': row(
    0.07, '$/kWh', 'screening', 'IEA industrial electricity family',
    'Chile industrial power screening overlay ~$70/MWh (above the global $30–50/MWh mid). IEA Electricity 2024 family order — not a SEN/SING PPA or plant tariff.',
    IEA_ELEC_EVIDENCE
  ),
  australia: row(
    0.08, '$/kWh', 'screening', 'IEA industrial electricity family',
    'Australia industrial power screening overlay ~$80/MWh (above the global $30–50/MWh mid). IEA Electricity 2024 family order — not an NWIS/SWIS PPA or plant tariff.',
    IEA_ELEC_EVIDENCE
  ),
  europe: row(
    0.10, '$/kWh', 'screening', 'IEA industrial electricity family',
    'Europe industrial power screening overlay ~$100/MWh. IEA Electricity 2026: EU energy-intensive industrial prices remain ~2× US and ~50% above India/China; EU wholesale ~USD 95/MWh (2025). Not a Eurostat contract or plant PPA.',
    IEA_ELEC_EVIDENCE
  ),
  india: row(
    0.07, '$/kWh', 'screening', 'IEA industrial electricity family',
    'India industrial power screening overlay ~$70/MWh (below EU; IEA energy-intensive series uses Andhra Pradesh as the India marker). IEA Electricity family / CEA order — not a DISCOM tariff or plant PPA.',
    IEA_ELEC_EVIDENCE
  ),
  texas: row(
    0.06, '$/kWh', 'screening', 'IEA / EIA industrial electricity family',
    'Texas industrial power screening overlay ~$60/MWh. IEA US energy-intensive series is Texas-based; EIA Electric Power Annual 2024 Texas industrial average ~6.12 ¢/kWh. Not an ERCOT PPA or retail contract.',
    [
      ...IEA_ELEC_EVIDENCE,
      { label: 'EIA Electric Power Annual (Texas industrial average revenue per kWh; not a PPA)', url: EIA_EPA },
    ]
  ),
  'southern-africa': row(
    0.09, '$/kWh', 'screening', 'IEA Electricity family + Eskom/NERSA order',
    'Southern Africa industrial power screening overlay ~$90/MWh (above the global $30–50/MWh mid). IEA Electricity family does not publish a South Africa energy-intensive point on the EU/US/India chart; Eskom/NERSA standard-tariff order sits above that mid (not Megaflex or an NPA quote). Not a plant PPA.',
    IEA_ELEC_EVIDENCE
  ),
  'asia-china': row(
    0.06, '$/kWh', 'screening', 'IEA industrial electricity family',
    'China industrial power screening overlay ~$60/MWh, below the Europe ~$100/MWh overlay and near or below the India ~$70/MWh marker. IEA Electricity 2026 groups India/China energy-intensive prices about 50% below the EU. Not a State Grid, Qinghai, or Tibet tariff and not a PPA.',
    IEA_ELEC_EVIDENCE
  ),
};

// Screening labor/construction/EPC location multipliers vs a US Gulf-ish baseline of 1.0.
// Applied as capexIntensity_region = pack.capexIntensity × multiplier[region] in bindCapexPack.
// Building-cost / ICP / IRENA installed-cost families as direction only; process equipment
// is internationally traded so the construction spread is damped into ~0.7–1.3. Not plant quotes.
// NREL ATB location adjustment is US-only; IEA electrolyzer $/kW is technology-family, not geography.
// solar-pv may use solarCapexByRegion (cited IRENA TIC) instead of this damped multiplier.
// Unmapped `default` omitted → getCapexMultiplierForRegion returns 1.
const CAPEX_LOC_EVIDENCE = [
  { label: 'Turner & Townsend Global Construction Market Intelligence 2026 (location-index / building-cost family; not a process-plant quote)', url: TT_GCMI },
  { label: 'World Bank ICP 2021 construction price levels (family; not a plant quote)', url: WB_ICP },
  { label: 'IRENA Renewable Power Generation Costs in 2024 (regional installed-cost direction only; solar TIC is not the minerals multiplier)', url: IRENA_COSTS_2024 },
];
const capexMultiplierByRegion = {
  'me-levant': row(
    0.85, '×', 'screening', 'labor/construction location proxy',
    'Levant / Dead Sea screening CAPEX intensity vs US Gulf-ish baseline 1.0. Labor/EPC construction-cost proxy: Turner & Townsend GCMI Middle East building costs sit below US/Europe; World Bank ICP MENA construction price levels sit below North America. Process equipment is traded so the construction spread is damped into ~0.7–1.3. Not a Dead Sea plant quote.',
    CAPEX_LOC_EVIDENCE
  ),
  gulf: row(
    0.9, '×', 'screening', 'labor/construction location proxy',
    'Gulf screening CAPEX intensity vs US Gulf-ish baseline 1.0. Labor cheaper than US; imported craft and boom activity can offset. T&T UAE/KSA building costs sit below US coastal cities. Slightly above Levant. Not a DEWA/NEOM/KAHRAMAA plant quote.',
    CAPEX_LOC_EVIDENCE
  ),
  'chile-atacama': row(
    1.05, '×', 'screening', 'labor/construction location proxy',
    'Atacama / Chile screening CAPEX intensity vs US Gulf-ish baseline 1.0. T&T Santiago building costs sit below US coastal cities; Atacama remoteness and imported kit is a small premium vs US Gulf process-plant baseline. Screening, not an SQM/Albemarle quote.',
    CAPEX_LOC_EVIDENCE
  ),
  india: row(
    0.75, '×', 'screening', 'labor/construction location proxy',
    'India screening CAPEX intensity vs US Gulf-ish baseline 1.0. Lowest labor/EPC in this set. T&T Mumbai building costs well below US. IRENA 2025 India utility-PV TIC ~$545/kW vs US ~$1,180/kW (2025 USD) is a wider solar-module/BOS spread — damped to 0.75 for process-plant location. Not a Mundra plant quote.',
    CAPEX_LOC_EVIDENCE
  ),
  australia: row(
    1.15, '×', 'screening', 'labor/construction location proxy',
    'Australia screening CAPEX intensity vs US Gulf-ish baseline 1.0. High labor and preliminaries (T&T Australia/NZ construction-cost family). Screening premium vs US Gulf. Not a Pilbara/Kwinana/Lake Mackay plant quote.',
    CAPEX_LOC_EVIDENCE
  ),
  europe: row(
    1.2, '×', 'screening', 'labor/construction location proxy',
    'Europe screening CAPEX intensity vs US Gulf-ish baseline 1.0. Highest labor/regulation in this set. T&T European building costs sit above Middle East/India. Screening, not a Eurostat contract or plant quote.',
    CAPEX_LOC_EVIDENCE
  ),
  texas: row(
    1.0, '×', 'screening', 'labor/construction location proxy',
    'Texas / US Gulf screening CAPEX intensity = 1.0 (the pack-intensity baseline geography). Not an USGC EPC quote.',
    CAPEX_LOC_EVIDENCE
  ),
  'southern-africa': row(
    0.95, '×', 'screening', 'labor/construction location proxy',
    'Southern Africa screening CAPEX intensity vs US Gulf-ish baseline 1.0. T&T Cape Town/Johannesburg building costs sit below US/Europe and above India. Labor cheaper; imported kit. Screening, not a Namport/Walvis plant quote.',
    CAPEX_LOC_EVIDENCE
  ),
  'asia-china': row(
    0.8, '×', 'screening', 'labor/construction location proxy',
    'China screening CAPEX intensity vs US Gulf-ish baseline 1.0. Coastal and industrial labor sit below the US (T&T / ICP direction). Tibet and Qaidam remoteness offset part of that discount, so the damped process-plant factor is 0.80 — between India 0.75 and Levant 0.85. Not a Zabuye or Qinghai Salt Lake plant quote.',
    CAPEX_LOC_EVIDENCE
  ),
  // default omitted → 1
};

// Cited product-price overlays. Keys absent here stay on the global prices table. Lithium is the
// USGS LCE proxy in every region (Chile is supply-side, not a LiCl contract).
const priceByRegion = {
  'chile-atacama': {
    lithium: row(
      14, '$/kg', 'cited', 'USGS MCS 2025 lithium',
      'USGS MCS 2025 battery-grade Li₂CO₃ annual avg ~$14,000/t (2024e). Model product is Li salt / LiCl-like — LCE proxy for screening, not a LiCl contract. Chile is supply-side (USGS MCS Chile mine-production order); this USGS LCE proxy is not a Chilean offtake contract.',
      [{ label: 'USGS Mineral Commodity Summaries 2025 — Lithium (battery-grade Li₂CO₃ ~$14,000/t 2024e); Chile supply-side, not a LiCl contract', url: USGS_LI }]
    ),
  },
};

// Cited solar-pv TIC overlays. Replaces the pack's $667/kWp × location multiplier for solar-pv
// only — IRENA module/BOS spread is wider than the damped process-plant CAPEX×. Not EPC quotes.
const solarCapexByRegion = {
  india: row(
    545, '$/kWp', 'screening', 'IRENA 2025 India utility-PV TIC',
    'India utility-scale solar TIC screening overlay $545/kWp (IRENA Renewable Power Generation Costs in 2025, p. 62, 2025 USD; vs US $1,180/kW, China $533/kW). Replaces the pack price ($667/kWp) × India 0.75 process-plant CAPEX× for solar-pv only. Not a Mundra EPC quote.',
    [{ label: 'IRENA Renewable Power Generation Costs in 2025, p. 62 — India utility-PV TIC $545/kW for 2025 projects (not a plant quote)', url: IRENA_COSTS_2025 }]
  ),
};

function resolveDemandRegion(region) {
  if (region == null || region === '') return DEFAULT_DEMAND_REGION_ID;
  const raw = String(region).trim();
  if (demandByRegion[raw]) return raw;
  if (REGION_STRING_TO_ID[raw]) return REGION_STRING_TO_ID[raw];
  const lower = raw.toLowerCase();
  for (const [label, id] of Object.entries(REGION_STRING_TO_ID)) {
    if (label.toLowerCase() === lower) return id;
  }
  return 'default';
}

function getDemandForRegion(region) {
  return demandByRegion[resolveDemandRegion(region)];
}

function getCostForRegion(key, region) {
  const id = resolveDemandRegion(region);
  if (key === 'power' && powerByRegion[id]) return powerByRegion[id];
  return must(costs, key, 'cost');
}

function getPriceForRegion(key, region) {
  const id = resolveDemandRegion(region);
  const overlay = priceByRegion[id] && priceByRegion[id][key];
  if (overlay) return overlay;
  const item = must(prices, key, 'price');
  if (key === 'lithium' && id && id !== 'me-levant' && id !== 'default') {
    return {
      ...item,
      note: `${item.note} Regional table ${id}: lithium unit price stays the USGS LCE proxy — not a local LiCl contract.`,
    };
  }
  return item;
}

function getCapexMultiplierForRegion(region) {
  const id = resolveDemandRegion(region);
  const item = capexMultiplierByRegion[id];
  return item && Number.isFinite(Number(item.value)) ? Number(item.value) : 1;
}

function must(map, key, kind) {
  const found = map[key];
  if (!found) throw new Error(`Unknown TEA ${kind} ${key}`);
  return found;
}

function getFreight(id) {
  return must(freightBands, id, 'freight');
}

function attachFreight(bound, extra, role) {
  const freightId = extra && extra.freight;
  if (freightId == null || freightId === '') return bound;
  const band = getFreight(freightId);
  const freightUsdPerKg = Number(band.value) || 0;
  bound.freightUsdPerKg = freightUsdPerKg;
  bound.freightId = freightId;
  if (Array.isArray(band.evidence) && band.evidence.length) {
    bound.evidence = [...(bound.evidence || []), ...band.evidence];
  }
  if (role === 'sale') {
    const gate = Number(bound.unitPrice) || 0;
    bound.gateUnitPrice = gate;
    bound.unitPrice = Math.max(0, gate - freightUsdPerKg);
    bound.note = `${bound.note} Screening seller-paid freight ${freightId} $${freightUsdPerKg}/kg nets plant-gate $${gate}/kg to $${bound.unitPrice}/kg (screening FOB vs landed; not a carrier contract).`;
  } else {
    bound.note = `${bound.note} Screening inbound freight ${freightId} $${freightUsdPerKg}/kg on top of plant-gate unitCost (not a carrier contract).`;
  }
  return bound;
}

function installedCapexFromPack(pack, capacity) {
  const intensity = Number(pack.capexIntensity);
  const size = Number(capacity);
  if (!Number.isFinite(intensity) || !Number.isFinite(size)) return null;
  const exponent = pack.scaleExponent;
  const ref = pack.refCapacity;
  if (Number.isFinite(exponent) && Number.isFinite(ref) && ref > 0 && size > 0) {
    return intensity * size * (size / ref) ** (exponent - 1);
  }
  return intensity * size;
}

function solarCapexOverlay(region) {
  if (region == null || region === '') return null;
  const id = resolveDemandRegion(region);
  return solarCapexByRegion[id] || null;
}

// Tank CAPEX by fluid class ($/m³ capacity). Region multiplies via CAPEX×.
// At ρ=1000 kg/m³, generic $500/m³ ≡ the $0.50/kg water-equivalent fallback.
const MATCH_TANK = 'https://www.matche.com/equipcost/Tank.html';
const EPA_USP = 'https://www.epa.gov/sites/default/files/2014-03/documents/uspguide.pdf';
const tankByFluid = {
  freshwater: {
    id: 'freshwater',
    label: 'Freshwater',
    capexPerM3: 400,
    densityKgM3: 1000,
    quality: 'screening',
    source: 'atmospheric CS water tank TEA order',
    note: 'Screening atmospheric carbon-steel freshwater storage ~$250–600/m³ installed (foundation included). Mid $400/m³. Not a vendor quote.',
    evidence: [
      { label: 'Matches process equipment — atmospheric storage tank cost order', url: MATCH_TANK },
      { label: 'EPA USP guide / tank-farm layout screening', url: EPA_USP },
    ],
  },
  seawater: {
    id: 'seawater',
    label: 'Seawater',
    capexPerM3: 550,
    densityKgM3: 1025,
    quality: 'screening',
    source: 'coated / duplex seawater tank TEA order',
    note: 'Screening seawater storage with coating / duplex uplift vs freshwater (~$400–800/m³). Mid $550/m³. Not a vendor quote.',
    evidence: [
      { label: 'Matches process equipment — atmospheric storage tank cost order (seawater uplift screening)', url: MATCH_TANK },
      { label: 'EPA USP guide / tank-farm layout screening', url: EPA_USP },
    ],
  },
  brine: {
    id: 'brine',
    label: 'Brine',
    capexPerM3: 750,
    densityKgM3: 1200,
    quality: 'screening',
    source: 'brine / high-TDS tank TEA order',
    note: 'Screening brine / high-TDS atmospheric storage with corrosion + density uplift (~$500–1200/m³). Mid $750/m³. Default density 1200 kg/m³ when unspecified. Not a vendor quote.',
    evidence: [
      { label: 'Matches process equipment — atmospheric storage tank cost order (brine uplift screening)', url: MATCH_TANK },
      { label: 'EPA USP guide / tank-farm layout screening', url: EPA_USP },
    ],
  },
  generic: {
    id: 'generic',
    label: 'Generic liquid',
    capexPerM3: 500,
    densityKgM3: 1000,
    quality: 'screening',
    source: '$0.50/kg water-eq fallback',
    note: 'Generic liquid tank screening $500/m³ ≡ $0.50/kg at ρ=1000 kg/m³. Use when fluid class is unknown. Not a vendor quote.',
    evidence: [
      { label: 'Matches process equipment — atmospheric storage tank cost order', url: MATCH_TANK },
      { label: 'EPA USP guide / tank-farm layout screening', url: EPA_USP },
    ],
  },
};
const DEFAULT_TANK_FLUID = 'generic';
const TANK_FLUID_ALIASES = {
  water: 'freshwater',
  freshwater: 'freshwater',
  seawater: 'seawater',
  brine: 'brine',
  generic: 'generic',
  liquid: 'generic',
  unknown: 'generic',
};

function resolveTankFluidClass(raw) {
  if (raw == null || raw === '') return DEFAULT_TANK_FLUID;
  const key = String(raw).trim().toLowerCase();
  return TANK_FLUID_ALIASES[key] || (tankByFluid[key] ? key : DEFAULT_TANK_FLUID);
}

function getTankFluidSpec(fluidClass) {
  return tankByFluid[resolveTankFluidClass(fluidClass)];
}

// UNESCO EOS-80 practical density at 25 °C, 1 atm. S in g/kg.
// The published fit is about 0–42 g/kg; outside that, return null (no extrapolated ρ).
function estimateDensityKgM3FromSalinity(salinityGPerKg) {
  const S = Number(salinityGPerKg);
  if (!Number.isFinite(S) || S < 0 || S > 42) return null;
  const t = 25;
  const rhoW = 999.842594
    + 6.793952e-2 * t
    - 9.095290e-3 * t * t
    + 1.001685e-4 * t ** 3
    - 1.120083e-6 * t ** 4
    + 6.536332e-9 * t ** 5;
  const A = 8.24493e-1 - 4.0899e-3 * t + 7.6438e-5 * t * t - 8.2467e-7 * t ** 3 + 5.3875e-9 * t ** 4;
  const B = -5.72466e-3 + 1.0227e-4 * t - 1.6546e-6 * t * t;
  const C = 4.8314e-4;
  return rhoW + A * S + B * S ** 1.5 + C * S * S;
}

function readAssaySalinityGPerKg(bag) {
  if (!bag || typeof bag !== 'object') return null;
  for (const field of ['salinity_g_per_kg', 'salinity_psu', 'tds_g_per_kg']) {
    if (bag[field] == null || bag[field] === '') continue;
    const n = Number(bag[field]);
    if (Number.isFinite(n) && n >= 0) return { S: n, field };
  }
  if (bag.tds_mg_per_kg != null && bag.tds_mg_per_kg !== '') {
    const n = Number(bag.tds_mg_per_kg);
    if (Number.isFinite(n) && n >= 0) return { S: n / 1000, field: 'tds_mg_per_kg' };
  }
  // tds_mg_per_L is mass/volume, not g/kg. Fixed-point proxy, not a lab density:
  // S0 = mg/L ÷ 1000, then S_{n+1} = mg/L ÷ ρ_UNESCO25(S_n) until |ΔS|≤1e-6 or 12 passes.
  // If any ρ() is null (S outside 0–42), keep the out-of-range salinity for the caller.
  if (bag.tds_mg_per_L != null && bag.tds_mg_per_L !== '') {
    const n = Number(bag.tds_mg_per_L);
    if (Number.isFinite(n) && n >= 0) {
      let S = n / 1000;
      for (let pass = 0; pass < 12; pass += 1) {
        const rho = estimateDensityKgM3FromSalinity(S);
        if (!(rho > 0)) return { S, field: 'tds_mg_per_L', proxy: true };
        const next = n / rho;
        if (Math.abs(next - S) <= 1e-6) return { S: next, field: 'tds_mg_per_L', proxy: true };
        S = next;
      }
      return { S, field: 'tds_mg_per_L', proxy: true };
    }
  }
  return null;
}

// Density hint when an assay has salinity/TDS but no density_kg_per_L.
// In-range → UNESCO 25 °C. Out of range → labeled fluid-class fallback (caller supplies ρ).
// tds_mg_per_L uses the fixed-point proxy above (not a lab density).
function densityHintFromAssay(bag) {
  const read = readAssaySalinityGPerKg(bag);
  if (!read) return null;
  const rho = estimateDensityKgM3FromSalinity(read.S);
  if (rho == null) {
    return {
      densityKgM3: null,
      outOfRange: true,
      source: read.proxy
        ? 'fluid default (TDS mg/L proxy outside UNESCO 0–42 g/kg fit)'
        : 'fluid default (assay salinity outside UNESCO 0–42 g/kg fit)',
    };
  }
  return {
    densityKgM3: rho,
    source: read.proxy
      ? 'salinity estimate (UNESCO 25 °C, TDS mg/L proxy)'
      : 'salinity estimate (UNESCO 25 °C)',
  };
}

/** Screening tank CAPEX: (capacityKg / density) × $/m³ × regional CAPEX×. */
function bindTankCapex(extra = {}) {
  const fluid = getTankFluidSpec(extra.fluidClass);
  const density = Number(extra.densityKgM3);
  const rho = Number.isFinite(density) && density > 0 ? density : fluid.densityKgM3;
  const regionMul = extra.region != null ? getCapexMultiplierForRegion(extra.region) : 1;
  const basePerM3 = Number(extra.capexPerM3);
  const perM3 = (Number.isFinite(basePerM3) && basePerM3 >= 0 ? basePerM3 : fluid.capexPerM3) * regionMul;
  const kg = Math.max(0, Number(extra.capacityKg) || 0);
  const m3 = rho > 0 ? kg / rho : 0;
  const installed = m3 * perM3;
  return {
    installedCapex: installed,
    fixedOMPercent: extra.fixedOMPercent ?? 2,
    variableOM: extra.variableOM ?? 0,
    assetLifeYears: extra.assetLifeYears ?? 25,
    capexPerM3: perM3,
    capexPerKg: rho > 0 ? perM3 / rho : 0,
    fluidClass: fluid.id,
    fluidLabel: fluid.label,
    densityKgM3: rho,
    intensityUnit: '$/m³ capacity',
    quality: fluid.quality,
    source: fluid.source,
    note: `${fluid.note} Regional CAPEX× applied when region is set (here ×${regionMul}).`,
    evidence: fluid.evidence,
    regionMultiplier: regionMul,
  };
}

function bindCapexPack(processKey, extra = {}) {
  const item = must(packs, processKey, 'pack');
  const capacity = extra.capacity;
  const solarOverlay = processKey === 'solar-pv' ? solarCapexOverlay(extra.region) : null;
  const regionMul = extra.region != null && !solarOverlay ? getCapexMultiplierForRegion(extra.region) : 1;
  const merged = {
    ...item,
    scaleExponent: extra.scaleExponent ?? item.scaleExponent,
    refCapacity: extra.refCapacity ?? item.refCapacity,
    capexIntensity: extra.capexIntensity ?? (solarOverlay ? solarOverlay.value : item.capexIntensity * regionMul),
  };
  const scaled = merged.scaleExponent != null && merged.refCapacity != null && Number.isFinite(capacity);
  const precompute = extra.precompute != null ? extra.precompute : (item.precompute || scaled);
  const fields = {
    quality: solarOverlay ? solarOverlay.quality : item.quality,
    source: solarOverlay ? solarOverlay.source : item.source,
    note: solarOverlay ? solarOverlay.note : item.note,
    evidence: solarOverlay ? solarOverlay.evidence : item.evidence,
    capexIntensity: merged.capexIntensity,
    assetLifeYears: extra.assetLifeYears ?? item.assetLifeYears,
    variableOM: extra.variableOM ?? item.variableOm,
  };
  if (item.capexIntensityBand) fields.capexIntensityBand = item.capexIntensityBand;
  if (item.sourcePlantKgPerDay > 0) fields.sourcePlantKgPerDay = item.sourcePlantKgPerDay;
  if (merged.scaleExponent != null) {
    fields.scaleExponent = merged.scaleExponent;
    fields.refCapacity = merged.refCapacity;
  }
  if (item.fixedOmPerCapacity != null && Number.isFinite(capacity) && extra.fixedOM == null) {
    fields.fixedOM = item.fixedOmPerCapacity * capacity;
  } else if (extra.fixedOM != null) {
    fields.fixedOM = extra.fixedOM;
  } else {
    fields.fixedOMPercent = extra.fixedOMPercent ?? item.fixedOmPercent;
  }
  if (extra.installedCapex != null) {
    fields.installedCapex = extra.installedCapex;
  } else if (precompute && Number.isFinite(capacity)) {
    fields.installedCapex = installedCapexFromPack(merged, capacity);
  } else {
    fields.capexRate = extra.capexRate ?? merged.capexIntensity;
  }
  return fields;
}

function bindSale(key, extra = {}) {
  const region = extra && extra.region;
  const item = getPriceForRegion(key, region);
  const cap = must(getDemandForRegion(region), key, 'demand');
  const bound = {
    disposition: 'sale',
    unitPrice: item.value,
    annualDemandLimit: cap.value,
    quality: item.quality,
    source: item.source,
    note: `${item.note} Offtake cap ${cap.value} ${cap.unit}: ${cap.note}`,
    evidence: item.evidence,
    demandRegionId: resolveDemandRegion(region),
  };
  if (cap.inherit) bound.inherit = cap.inherit;
  return attachFreight(bound, extra, 'sale');
}

function bindSaleForRegion(region) {
  return key => bindSale(key, { region });
}

function bindCost(key, extra = {}) {
  const item = getCostForRegion(key, extra && extra.region);
  return attachFreight({
    unitCost: item.value,
    quality: item.quality,
    source: item.source,
    note: item.note,
    evidence: item.evidence,
  }, extra, 'cost');
}

function bindCapex(key, extra = {}) {
  return bindCapexPack(key, extra);
}

function snapshot(map, keys) {
  return keys.map(key => {
    const item = map[key];
    const snap = {
      key,
      value: item.value,
      unit: item.unit,
      quality: item.quality,
      source: item.source,
      note: item.note,
      evidence: item.evidence,
    };
    if (item.inherit) snap.inherit = item.inherit;
    return snap;
  });
}

function snapshotPacks(keys) {
  return keys.map(key => {
    const item = packs[key];
    const snap = {
      key,
      capexIntensity: item.capexIntensity,
      unit: item.intensityUnit,
      scaleExponent: item.scaleExponent,
      refCapacity: item.refCapacity,
      fixedOmPercent: item.fixedOmPercent,
      variableOm: item.variableOm,
      quality: item.quality,
      source: item.source,
      note: item.note,
      evidence: item.evidence,
    };
    if (item.capexIntensityBand) snap.capexIntensityBand = item.capexIntensityBand;
    return snap;
  });
}

function abundanceEvidence(region) {
  const regionId = resolveDemandRegion(region);
  const demandMap = getDemandForRegion(regionId);
  return {
    prices: snapshot(prices, ['lithium', 'bromine', 'potash', 'salt', 'gypsum', 'magnesium', 'caustic', 'ammonia', 'oxygen']),
    costs: ['power', 'brine', 'water', 'salt-feed'].map(key => {
      const item = getCostForRegion(key, regionId);
      return {
        key,
        value: item.value,
        unit: item.unit,
        quality: item.quality,
        source: item.source,
        note: item.note,
        evidence: item.evidence,
      };
    }),
    capex: snapshot(capex, ['minerals', 'chlor-alkali', 'bromine-recovery', 'asu', 'ammonia']),
    packs: snapshotPacks(['minerals', 'chlor-alkali', 'bromine-recovery', 'asu', 'ammonia']),
    demand: snapshot(demandMap, ['lithium', 'bromine', 'potash', 'salt', 'gypsum', 'magnesium', 'caustic', 'ammonia', 'oxygen']),
    demandRegion: DEMAND_REGION_LABELS[regionId],
    demandRegionId: regionId,
  };
}

return {
  prices,
  costs,
  freightBands,
  capex,
  packs,
  demand,
  demandByRegion,
  powerByRegion,
  capexMultiplierByRegion,
  priceByRegion,
  solarCapexByRegion,
  tankByFluid,
  DEFAULT_TANK_FLUID,
  MINERAL_DEMAND_KEYS,
  FUEL_CHEM_DEMAND_KEYS,
  REGION_STRING_TO_ID,
  DEFAULT_DEMAND_REGION_ID,
  DEMAND_REGION_LABELS,
  EDITOR_DEMAND_DEFAULT,
  DEMAND_REGION,
  installedCapexFromPack,
  resolveDemandRegion,
  getDemandForRegion,
  getCostForRegion,
  getPriceForRegion,
  getCapexMultiplierForRegion,
  getFreight,
  resolveTankFluidClass,
  getTankFluidSpec,
  estimateDensityKgM3FromSalinity,
  densityHintFromAssay,
  bindTankCapex,
  bindSale,
  bindSaleForRegion,
  bindCost,
  bindCapex,
  bindCapexPack,
  abundanceEvidence,
};
});
