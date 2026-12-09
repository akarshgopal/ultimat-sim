(function exposeFoundryMarkets(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.FoundryMarkets = api;
})(globalThis, () => {
// World-market sizes and reference prices for the multi-year company simulator.
//
// One row per SALE product key of TeaScreening.prices (feed/input-only keys such as
// water are excluded). Unlike
// TeaScreening.demand (regional offtake caps), these rows are WORLD markets, used to
// cap growth by market share and to lower realized price as the company's share rises:
//
//   share         = companyTonnes / worldDemandTPerYear
//   realizedPrice = priceUsdPerKg × (1 − priceElasticity × share)
//
// A market with a priceLadder instead sells to buyers in tiers, highest price first: each tier
// is { id, label, usdPerKg, share } (shares sum to 1). The realized price is the tier of the
// marginal buyer at the company's share, and the scoreboard counts each tier's tonnage on its
// own. priceUsdPerKg is then the bulk (bottom) tier, and priceElasticity is unused.
//
// priceUsdPerKg copies TeaScreening.prices[key].value so the simulator and the screening
// TEA agree.
// `basis` states what the tonnage counts; it is chosen to match what the price is per kg
// of (e.g. lithium is LCE because the screening price is an LCE proxy).
// priceElasticity is always screening (deep commodity ~0.3, thin specialty ~0.8–1.0).
// quality 'cited' means the tonnage is a specific named-source/year figure (possibly with
// a stated stoichiometric/unit conversion); 'screening' means order-of-magnitude or
// market-research estimates. growthPerYear is screening unless the note says otherwise.
// Screening, not bankable market studies.

const SCHEMA_VERSION = 1;

const USGS_LI_2026 = 'https://pubs.usgs.gov/periodicals/mcs2026/mcs2026-lithium.pdf';
const USGS_BR_2026 = 'https://pubs.usgs.gov/periodicals/mcs2026/mcs2026-bromine.pdf';
const USGS_K_2026 = 'https://pubs.usgs.gov/periodicals/mcs2026/mcs2026-potash.pdf';
const USGS_SALT_2026 = 'https://pubs.usgs.gov/periodicals/mcs2026/mcs2026-salt.pdf';
const USGS_GYP_2026 = 'https://pubs.usgs.gov/periodicals/mcs2026/mcs2026-gypsum.pdf';
const USGS_MG_2026 = 'https://pubs.usgs.gov/periodicals/mcs2026/mcs2026-magnesium-compounds.pdf';
const USGS_N_2026 = 'https://pubs.usgs.gov/periodicals/mcs2026/mcs2026-nitrogen.pdf';
const USGS_SI_2026 = 'https://pubs.usgs.gov/periodicals/mcs2026/mcs2026-silicon.pdf';
const USGS_AL_2026 = 'https://pubs.usgs.gov/periodicals/mcs2026/mcs2026-aluminum.pdf';
const USGS_CEMENT_2026 = 'https://pubs.usgs.gov/periodicals/mcs2026/mcs2026-cement.pdf';
const USGS_LIME_2026 = 'https://pubs.usgs.gov/periodicals/mcs2026/mcs2026-lime.pdf';
const USGS_CU_2026 = 'https://pubs.usgs.gov/periodicals/mcs2026/mcs2026-copper.pdf';
const USGS_STEEL_2026 = 'https://pubs.usgs.gov/periodicals/mcs2026/mcs2026-iron-steel.pdf';
const USGS_TI_2026 = 'https://pubs.usgs.gov/periodicals/mcs2026/mcs2026-titanium.pdf';
const SMM_TI_NOV_2025 = 'https://news.metal.com/newscontent/103651011/November-Titanium-Market-Review:-Sustained-Pressure-Amid-Broad-Based-Demand-Weakness-[SMM-Analysis]';
const USGS_REE_2026 = 'https://pubs.usgs.gov/periodicals/mcs2026/mcs2026-rare-earths.pdf';
const IEA_H2_2025 = 'https://www.iea.org/reports/global-hydrogen-review-2025/demand';
const IEA_CO2_USE_2019 = 'https://www.iea.org/reports/putting-co2-to-use';
const IEA_GAS_2025 = 'https://www.iea.org/reports/global-energy-review-2025/natural-gas';
const IEA_GAS_2025_ES = 'https://www.iea.org/reports/gas-2025/executive-summary';
const METHANEX_2024 = 'https://www.methanex.com/wp-content/uploads/2024-Annual-Report-MDA-Only.pdf';
const METHANOL_INST = 'https://www.methanol.org/methanol-price-supply-demand';
const INDEXBOX_ETHYLENE = 'https://www.indexbox.io/blog/ethylene-world-market-overview-2024-4/';
const ICIS_ETHYLENE = 'https://icis.com/explore/resources/news/2024/09/17/11032070/blog-global-ethylene-12-months-later-nothing-seems-to-have-changed';
const DTN_UREA_IFA = 'https://www.dtnpf.com/agriculture/web/ag/crops/article/2025/12/12/2026-nitrogen-prices-will-determined';
const CHEMANALYST_CAUSTIC = 'https://www.chemanalyst.com/industry-report/caustic-soda-market-681';
const INDEXBOX_CAUSTIC = 'https://www.indexbox.io/blog/caustic-soda-world-market-overview-2024-5/';
const RSC_OXYGEN = 'https://edu.rsc.org/download?ac=11070';
const TSE_ASU = 'https://thundersaidenergy.com/2023/05/31/industrial-gases-air-separation-units/';
const IEA_OMR_MAY2026 = 'https://iea.blob.core.windows.net/assets/2b89a47b-34a2-40e0-90ff-68f7ccd80715/-13MAY2026__OilMarketReport_publicversion.pdf';
const CME_NAPHTHA = 'https://www.cmegroup.com/markets/energy/refined-products/japan-cf-naphtha-platts-swap.html';
const BNN_DIESEL = 'https://bnnbloomberg.ca/investing/2024/11/05/diesel-set-for-growing-glut-as-demand-falters';
const IEA_GER_2026_OIL = 'https://www.iea.org/reports/global-energy-review-2026/oil';
const BERNREUTER_POLYSI_2025 = 'https://www.bernreuter.com/newsroom/press-releases/polysilicon-industry-is-risking-new-shortage/';
const TAIYANG_POLYSI_2024 = 'https://taiyangnews.info/business/china-dominates-2024-global-polysilicon-production';
const SMM_NDPR_2024 = 'https://news.metal.com/newscontent/103121180/2024-Rare-Earth-Market-Dynamics-Review-and-Future-Outlook-[SMM-Analysis]';
const SPGLOBAL_NDPR_2026 = 'https://www.spglobal.com/content/dam/spglobal/global-assets/en/special-reports/critical-mineral-market-reports/Market%20Report%20-%20NdPr%20-%2008052026.pdf';
const ARGUS_REE_2025 = 'https://www.argusmedia.com/metals-platform/newsandanalysis/article/2641705-Viewpoint--China-s-rare-earth-sector-faces-tough-2025';
const CHEMANALYST_GLUCONATE = 'https://chemanalyst.com/industry-report/sodium-gluconate-market-2894';
const MP_H2O2 = 'https://pdf.marketpublishers.com/globalinfo/global-hydrogen-peroxide-gir.pdf';
const CTA_H2O2 = 'https://www.chemtradeasia.com/market-insights/solvay-hydrogen-peroxide-supply-chain';
const PVMAG_PVPS_TRENDS_2025 = 'https://www.pv-magazine.com/2025/10/17/thirty-five-countries-now-operate-gw-scale-annual-pv-markets/';
const PVPS_TRENDS_2025 = 'https://iea-pvps.org/wp-content/uploads/2025/12/Trends-2025-FS.pdf';
const MIDREX_DRI_2024 = 'https://www.midrex.com/company-news/140-8-mt-of-dri-produced-globally-in-2024';
const FREEDONIA_FLAT_GLASS = 'https://www.freedoniagroup.com/World-Flat-Glass.html';
const USGS_SODA_ASH_2026 = 'https://pubs.usgs.gov/periodicals/mcs2026/mcs2026-soda-ash.pdf';
const USGS_MG_METAL_2026 = 'https://pubs.usgs.gov/periodicals/mcs2026/mcs2026-magnesium-metal.pdf';
const USGS_TI_MINERALS_2026 = 'https://pubs.usgs.gov/periodicals/mcs2026/mcs2026-titanium-minerals.pdf';
const SMM_CALCINED_COKE = 'https://news.metal.com/newscontent/103281656-supply-demand-imbalance-analysis-of-calcined-coke-market-trends-smm-aluminum-industry-conference';
const PRM_CALCINED_COKE = 'https://prmelements.io/calcined-petcoke-cpc-market-overview-2021-2025/';
const CHEMANALYST_CARBON_BLACK = 'https://www.chemanalyst.com/industry-report/carbon-black-market-440';
const WORLDSTEEL_SRO_2026 = 'https://worldsteel.org/media/press-releases/2026/worldsteel-short-range-outlook-april-2026/';

// Unit conversions used below (stated so rows are reproducible).
const LI_TO_LCE = 5.323; // t Li2CO3 per t Li
const K2O_IN_MOP = 0.60; // standard muriate of potash grade, t K2O per t product
const N_TO_NH3 = 17.031 / 14.007; // t NH3 per t N
const PV_KG_PER_KWP = 52.7; // 11.6 kg/m² ÷ 0.220 kW/m² — same as TeaScreening pv-module price note

const TI_ROADMAP = 'https://roadmap.terraformindustries.com/';
const KG_CH4_PER_MMBTU = 1055.06 / 55.5; // HHV 55.5 MJ/kg → 19.0 kg/MMBtu

// What bulk gas is used for: IEA World Energy Balances Highlights, world, natural gas, 2023 (TJ, net
// calorific). Power is electricity, CHP and heat plants; heat is industry, buildings and agriculture, the
// energy industry's own use and losses, and transport (mostly pipeline compressors); feedstock is non-energy
// use. A burned tier is a demand for energy, not for methane, so the scoreboard judges it against solar
// electricity doing the same job (`electric`): kWh that replace one kg of gas, at the electricity price of a
// scoreboard plant that runs the same way (`like`). Both are set against the best gas plant, not the fleet:
// a 60% combined cycle (50 MJ/kg LHV → 8.3 kWh of electricity per kg) and a 100% efficient burner replaced
// by resistance heat with no heat pump (13.9 kWh/kg). Power pays what a smelter pays for round-the-clock
// electricity; heat pays what an electric lime kiln pays, whose heat all comes through a brick heat store at
// 950 °C. That is hotter than most of the heat gas is burned for, so it is the dear end; a cement kiln is
// not the comparison because nearly half its electricity is plasma and motors, which need a battery.
const GAS_LHV_KWH_PER_KG = 50 / 3.6;
const BULK_GAS_USES = [
  { id: 'power', label: 'burned for power', tj: 41248735 + 14467160 + 2720088, electric: { kWhPerKg: 0.6 * GAS_LHV_KWH_PER_KG, like: 'aluminium', label: 'Round-the-clock solar electricity in place of a gas power station' } },
  { id: 'heat', label: 'burned for heat', tj: 28355933 + 19522562 + 9062908 + 552676 + 4978 + 174353 + 12980408 + 1327393 + 857420 + 1066216 + 6474479, electric: { kWhPerKg: GAS_LHV_KWH_PER_KG, like: 'lime', label: 'Solar electric heat with a heat store in place of a gas burner' } },
  { id: 'feedstock', label: 'chemical feedstock', tj: 7506665 },
];
const BULK_GAS_TJ = BULK_GAS_USES.reduce((a, u) => a + u.tj, 0);

// Terraform Industries' methane price ladder ($/MMBtu, market $/yr), as tiers of world demand.
function methaneLadder() {
  const tiers = [
    ['packaged', 'Pure methane, packaged', 495, 180e6],
    ['off-grid', 'Remote / off-grid, displacing diesel', 45, 23e9],
    ['rng', 'Renewable natural gas, western US (RIN + LCFS)', 35, 71e9],
    ['lng-asia', 'Asian LNG spot (JKM)', 19, 114e9],
    ['lng-europe', 'European gas (TTF)', 16, 63e9],
    ['bulk', 'Bulk pipeline gas (Henry Hub)', 3, 427e9],
  ].map(([id, label, usdPerMMBtu, usdPerYear]) => ({ id, label, usdPerKg: usdPerMMBtu / KG_CH4_PER_MMBTU, t: usdPerYear / usdPerMMBtu * KG_CH4_PER_MMBTU / 1000 }));
  const total = tiers.reduce((a, x) => a + x.t, 0);
  return tiers.flatMap(({ t, ...x }) => (x.id === 'bulk'
    ? BULK_GAS_USES.map(u => Object.freeze({ ...x, id: `bulk-${u.id}`, label: `${x.label}, ${u.label}`, share: t / total * u.tj / BULK_GAS_TJ, ...(u.electric ? { electric: Object.freeze(u.electric) } : {}) }))
    : [Object.freeze({ ...x, share: t / total })]));
}

const MARKETS = {
  lithium: {
    name: 'Lithium chemicals (LCE)',
    basis: 'LCE (Li₂CO₃ equivalent)',
    worldDemandTPerYear: 290000 * LI_TO_LCE, // ≈ 1.54 Mt LCE
    demandYear: 2025,
    growthPerYear: 0.12,
    priceUsdPerKg: 9,
    priceBandUsdPerKg: [8, 30],
    priceElasticity: 0.9,
    quality: 'cited',
    sources: [
      { label: 'USGS MCS 2026 Lithium — world mine production 2025e 290,000 t Li content (222,000 t in 2024)', url: USGS_LI_2026 },
      { label: 'IEA Global Critical Minerals Outlook 2025 — outlook for key minerals (lithium demand growth family)', url: 'https://www.iea.org/reports/global-critical-minerals-outlook-2025/outlook-for-key-minerals' },
    ],
    note: 'USGS 290 kt Li × 5.323 = ~1.54 Mt LCE, matching the TeaScreening LCE-proxy price ($9/kg, USGS 2025). Growth 12%/y is screening (USGS +31% 2024→25; IEA scenarios several-fold by 2030); thin, volatile market.',
  },
  bromine: {
    name: 'Bromine',
    basis: 'Br₂ (bromine content)',
    worldDemandTPerYear: 430000,
    demandYear: 2025,
    growthPerYear: 0.02,
    priceUsdPerKg: 3.1,
    priceBandUsdPerKg: [2, 5],
    priceElasticity: 0.9,
    quality: 'cited',
    sources: [{ label: 'USGS MCS 2026 Bromine — world production 2025e ~430,000 t (US withheld)', url: USGS_BR_2026 }],
    note: 'USGS world total excludes withheld US output (Albemarle/LANXESS, a large share of capacity), so the true market is somewhat larger. Concentrated oligopoly market (Israel, Jordan, China, US); growth screening.',
  },
  potash: {
    name: 'Potash (muriate of potash, KCl)',
    basis: 'MOP product (60% K₂O)',
    worldDemandTPerYear: 49e6 / K2O_IN_MOP, // ≈ 82 Mt product
    demandYear: 2025,
    growthPerYear: 0.025,
    priceUsdPerKg: 0.3475,
    priceBandUsdPerKg: [0.25, 0.6],
    priceElasticity: 0.4,
    quality: 'cited',
    sources: [{ label: 'USGS MCS 2026 Potash — world mine production 2025e 49 Mt K₂O equivalent (46.7 Mt in 2024)', url: USGS_K_2026 }],
    note: 'USGS 49 Mt K₂O ÷ 0.60 = ~82 Mt MOP-equivalent product, matching the per-kg-muriate screening price. Includes some SOP/other forms; growth from USGS 2024→25 (+5%) tempered to a trend value.',
  },
  salt: {
    name: 'Salt (NaCl, all grades)',
    basis: 'NaCl (all grades, gross)',
    worldDemandTPerYear: 270e6,
    demandYear: 2025,
    growthPerYear: 0.01,
    priceUsdPerKg: 0.054,
    priceBandUsdPerKg: [0.03, 0.1],
    priceElasticity: 0.3,
    // Bulk salt is worth less than its freight over any distance, so a works sells at its own region's price.
    priceLadder: [
      { id: 'us', label: 'United States (USGS rock salt value at the mine)', usdPerKg: 0.054, share: 40 / 270, countries: ['USA'] },
      { id: 'seaborne', label: 'Rest of the world (Asian import contract less ocean freight)', usdPerKg: 0.042, share: 230 / 270 },
    ].map(Object.freeze),
    quality: 'screening',
    sources: [
      { label: 'USGS MCS 2026 Salt — world production 2025e 270 Mt (275 Mt in 2024); US production 40 Mt; rock salt $54/t f.o.b. mine', url: USGS_SALT_2026 },
      { label: 'Canaccord Genuity, BCI Minerals March quarter 2025 — salt imported into Asia ex China ~US$56/t CIF, China US$50/t CIF', url: 'https://www.bciminerals.com.au/wp-content/uploads/2026/01/UTF-8Canaccord_Genuity__BCI_Minerals_MarQ25_report.pdf' },
    ],
    note: 'All grades incl. rock salt for de-icing. Sold in regions. The US tier is the 40 Mt the US produces, at the USGS rock salt value at the mine. Everywhere else a works is priced as an exporter into Asia, the largest seaborne market: contracts of US$50–56/t delivered in early 2025, less about $12/t of ocean freight from Western Australia (the freight is an estimate, not a quote) leaves $42/t at the port. Inland prices in India and China are lower still; a buyer next door (a chlor-alkali plant) pays the delivered price and is the exception.',
  },
  gypsum: {
    name: 'Gypsum (crude)',
    basis: 'crude gypsum (mined, gross)',
    worldDemandTPerYear: 160e6,
    demandYear: 2025,
    growthPerYear: 0.01,
    priceUsdPerKg: 0.013,
    priceBandUsdPerKg: [0.01, 0.04],
    priceElasticity: 0.3,
    quality: 'cited',
    sources: [{ label: 'USGS MCS 2026 Gypsum — world mine production 2025e 160 Mt (162 Mt in 2024)', url: USGS_GYP_2026 }],
    note: 'Mined gypsum only; synthetic (FGD) gypsum adds supply not counted here. Low value-to-weight, so the reachable market is freight-limited and regional; growth screening.',
  },
  magnesium: {
    name: 'Magnesium compounds (brine Mg / MgCl₂ proxy)',
    basis: 'magnesite gross weight (Mg-compound market proxy)',
    worldDemandTPerYear: 21e6,
    demandYear: 2025,
    growthPerYear: 0.01,
    priceUsdPerKg: 0.08,
    priceBandUsdPerKg: [0.04, 0.3],
    priceElasticity: 0.5,
    quality: 'screening',
    sources: [{ label: 'USGS MCS 2026 Magnesium Compounds — world magnesite mine production 2025e 21 Mt gross weight', url: USGS_MG_2026 }],
    note: 'Proxy: USGS magnesite tonnage stands in for the Mg-compound market (MgO/MgCl₂/Mg(OH)₂ from magnesite, brine and seawater); not the same basis as the MgCl₂·6H₂O screening price, hence screening. Not Mg metal (~1.1 Mt/y).',
  },
  chlorine: {
    name: 'Chlorine (Cl₂)',
    basis: 'Cl₂',
    worldDemandTPerYear: 77e6,
    demandYear: 2025,
    growthPerYear: 0.025,
    priceUsdPerKg: 0.3,
    priceBandUsdPerKg: [0.03, 0.75],
    priceElasticity: 0.8,
    quality: 'screening',
    sources: [
      { label: 'Euro Chlor, Our industry — European members produced ~8.0 Mt chlorine in a year', url: 'https://www.eurochlor.org/production' },
      { label: 'Intratec chlorine prices — Europe $503/t, US $723/t (April 2026)', url: 'https://www.intratec.us/solutions/primary-commodity-prices/commodity/chlorine-prices' },
    ],
    note: 'World chlorine ~75–80 Mt/yr (secondary market-research estimate; China ~45–50% of capacity), ~77 Mt used. Made 0.89 kg per kg of caustic soda. Price $0.30/kg screening between near-zero Chinese and ~$0.5–0.7/kg European and US prices; chlorine ships poorly, so the reachable market is local (high elasticity). Screening.',
  },
  caustic: {
    name: 'Caustic soda (NaOH)',
    basis: 'NaOH (100% basis)',
    worldDemandTPerYear: 80e6,
    demandYear: 2024,
    growthPerYear: 0.025,
    priceUsdPerKg: 0.45,
    priceBandUsdPerKg: [0.3, 0.6],
    priceElasticity: 0.4,
    quality: 'screening',
    sources: [
      { label: 'ChemAnalyst caustic soda market — ~80 Mt market volume 2024', url: CHEMANALYST_CAUSTIC },
      { label: 'IndexBox world caustic soda market overview 2024 — ~75 Mt production 2024', url: INDEXBOX_CAUSTIC },
    ],
    note: 'Market-research estimates (75–83 Mt) disagree on basis; ~80 Mt used. Chlor-alkali coproduct: supply follows chlorine demand. Screening.',
  },
  ammonia: {
    name: 'Ammonia (NH₃)',
    basis: 'NH₃',
    worldDemandTPerYear: 160e6 * N_TO_NH3, // ≈ 194 Mt NH3
    demandYear: 2025,
    growthPerYear: 0.015,
    priceUsdPerKg: 0.496,
    priceBandUsdPerKg: [0.3, 0.7],
    priceElasticity: 0.4,
    quality: 'cited',
    sources: [{ label: 'USGS MCS 2026 Nitrogen (fixed)—Ammonia — world plant production 2025e 160 Mt N content', url: USGS_N_2026 }],
    note: 'USGS 160 Mt N × 17.03/14.01 = ~194 Mt NH₃. Most ammonia is captive (urea/nitrates); traded merchant NH₃ is ~10% of that, so effective share for a merchant seller is higher. Growth screening.',
  },
  oxygen: {
    name: 'Oxygen (industrial, all purities)',
    basis: 'O₂',
    worldDemandTPerYear: 300e6,
    demandYear: 2023,
    growthPerYear: 0.03,
    priceUsdPerKg: 0.05,
    priceBandUsdPerKg: [0.02, 0.15],
    priceElasticity: 0.5,
    quality: 'screening',
    sources: [
      { label: 'RSC Chemistry fact file — world oxygen production ~240 Mt/y (undated)', url: RSC_OXYGEN },
      { label: 'Thunder Said Energy — industrial gases / air separation units (~400 Mt/y O₂, 2023)', url: TSE_ASU },
    ],
    note: 'Midpoint of an undated RSC 240 Mt/y and Thunder Said Energy ~400 Mt/y estimate; mostly captive on-site ASU supply to steel/chemicals, so the pipeline/merchant market reachable from one site is far smaller. Screening.',
  },
  co2: {
    name: 'Carbon dioxide (industrial use)',
    basis: 'CO₂',
    worldDemandTPerYear: 230e6,
    demandYear: 2019,
    growthPerYear: 0.015,
    priceUsdPerKg: 0.05,
    priceBandUsdPerKg: [0.02, 0.15],
    priceElasticity: 0.5,
    quality: 'cited',
    sources: [
      { label: 'IEA 2019 Putting CO₂ to Use — around 230 Mt CO₂ used each year (urea ~130 Mt, EOR ~70–80 Mt)', url: IEA_CO2_USE_2019 },
    ],
    note: 'World CO₂ use ~230 Mt/y (IEA 2019), mostly captive at ammonia/urea plants and EOR; merchant liquid CO₂ (food, beverage, greenhouses, welding) is a few tens of Mt at a screening ~$50–130/t delivered (band $20–150/t; not a quoted series). Reference price copies TeaScreening co2 ($0.05/kg = the co2-feed purchase price) so make-vs-buy compares like with like. Growth screening.',
  },
  methane: {
    name: 'Methane (synthetic natural gas)',
    basis: 'CH₄ / natural gas mass (~0.72 kg/m³)',
    worldDemandTPerYear: 4300e9 * 0.72 / 1000, // ≈ 3.1 Gt
    demandYear: 2024,
    growthPerYear: 0.015,
    priceUsdPerKg: 0.16,
    priceBandUsdPerKg: [0.15, 1.5],
    priceElasticity: 0.3,
    priceLadder: methaneLadder(),
    quality: 'screening',
    sources: [
      { label: 'IEA Global Energy Review 2025 — natural gas demand +2.7% (+115 bcm) in 2024', url: IEA_GAS_2025 },
      { label: 'IEA Gas 2025 — demand growth slowed to <1% in 2025', url: IEA_GAS_2025_ES },
      { label: 'Terraform Industries scale-up roadmap — methane price ladder ($/MMBtu and market $/yr per buyer tier), company estimates', url: TI_ROADMAP },
      { label: 'IEA World Energy Balances Highlights — world natural gas by flow, 2023: electricity, CHP and heat plants 58.4 EJ, final and own-use combustion 80.4 EJ, non-energy use 7.5 EJ', url: 'https://www.iea.org/data-and-statistics/data-product/world-energy-balances-highlights' },
    ],
    note: 'World gas ~4,300 bcm (implied by IEA +115 bcm = +2.7%) × 0.72 kg/m³ ≈ 3.1 Gt. Sold down Terraform Industries\' price ladder: packaged pure methane $495/MMBtu, off-grid $45, western-US RNG $35, Asian LNG spot $19, European gas $16, bulk Henry Hub $3 (≈ $0.16/kg); its tier market sizes sum to ~2.9 Gt and are rescaled to this demand. 92% of the tonnage is bulk gas at $3/MMBtu. Company estimates, screening. The bulk tier is split by what the gas is for (IEA 2023): 40% burned for power, 55% burned for heat, 5% chemical feedstock. The burned tiers are demands for energy, and the scoreboard judges them against solar electricity made where the gas would be burned; it does not price moving that electricity. Feedstock gas mostly becomes ammonia, methanol and hydrogen, which have their own rows.',
  },
  methanol: {
    name: 'Methanol',
    basis: 'CH₃OH',
    worldDemandTPerYear: 97e6,
    demandYear: 2024,
    growthPerYear: 0.03,
    priceUsdPerKg: 0.36,
    priceBandUsdPerKg: [0.25, 0.55],
    priceElasticity: 0.4,
    quality: 'cited',
    sources: [
      { label: 'Methanex 2024 Annual Report (MD&A) — global methanol demand ~97 Mt in 2024', url: METHANEX_2024 },
      { label: 'Methanol Institute — methanol price, supply and demand (2024 demand +2–3%)', url: METHANOL_INST },
    ],
    note: 'Methanex 97 Mt includes China captive coal-to-olefins; Argus merchant-only is ~90.5 Mt. Growth ~2–3%/y per Methanol Institute/Argus.',
  },
  ethylene: {
    name: 'Ethylene',
    basis: 'C₂H₄',
    worldDemandTPerYear: 144e6,
    demandYear: 2024,
    growthPerYear: 0.03,
    priceUsdPerKg: 0.8,
    priceBandUsdPerKg: [0.5, 1.1],
    priceElasticity: 0.4,
    quality: 'screening',
    sources: [
      { label: 'IndexBox world ethylene market overview 2024 — ~144 Mt production 2024', url: INDEXBOX_ETHYLENE },
      { label: 'ICIS blog — global ethylene capacity/demand balance (Sept 2024)', url: ICIS_ETHYLENE },
    ],
    note: 'IndexBox 142–144 Mt; other trade estimates run to ~170–190 Mt against >220 Mt capacity, so this is a conservative low-end market. Mostly captive to polymer plants. Screening.',
  },
  diesel: {
    name: 'Diesel / gasoil',
    basis: 'diesel (~0.835 t/m³)',
    worldDemandTPerYear: 28e6 * 365 * 0.158987 * 0.835, // ≈ 1.36 Gt
    demandYear: 2024,
    growthPerYear: 0,
    priceUsdPerKg: 0.73,
    priceBandUsdPerKg: [0.7, 1.1],
    priceElasticity: 0.3,
    quality: 'screening',
    sources: [
      { label: 'BNN Bloomberg (Nov 2024) — global diesel consumption >28 million b/d; IEA expected gasoil to fall in 2024', url: BNN_DIESEL },
      { label: 'IEA Global Energy Review 2026 — oil: gasoline and diesel demand virtually unchanged in 2025', url: IEA_GER_2026_OIL },
    ],
    note: '28 Mb/d × 0.159 m³/bbl × 0.835 t/m³ × 365 ≈ 1.36 Gt; secondary-press figure, hence screening. Flat-to-declining demand (road peak).',
  },
  naphtha: {
    name: 'Naphtha',
    basis: 'naphtha (light + heavy, steam-cracker and reformer feed)',
    worldDemandTPerYear: 7.204e6 * 365 * 0.158987 * 0.70, // ≈ 293 Mt in 2024
    demandYear: 2024,
    growthPerYear: 0.015, // 6.69 mb/d (2019) → 7.20 mb/d (2024)
    priceUsdPerKg: 0.65,
    priceBandUsdPerKg: [0.5, 0.95],
    priceElasticity: 0.3,
    quality: 'screening',
    // Only a co-product here (Fischer–Tropsch naphtha beside the diesel): no recipe makes it as its product,
    // so it is not a scoreboard row; its demand caps how much co-product credit a diesel plant can claim.
    coproductOnly: true,
    sources: [
      { label: 'IEA Oil Market Report, 13 May 2026 — global demand by product: naphtha 7,204 kb/d in 2024 (6,690 in 2019)', url: IEA_OMR_MAY2026 },
      { label: 'CME Japan C&F Naphtha (Platts) swap — price family; screening $0.65/kg 2024 mid', url: CME_NAPHTHA },
    ],
    note: '7.204 mb/d × 0.159 m³/bbl × 0.70 t/m³ × 365 ≈ 293 Mt in 2024 (IEA). Price band spans 2024 lows (~$520/t) to 2026 highs (~$950/t CFR Japan); screening.',
  },
  urea: {
    name: 'Urea',
    basis: 'urea (granular/prilled product)',
    worldDemandTPerYear: 201e6,
    demandYear: 2024,
    growthPerYear: 0.02,
    priceUsdPerKg: 0.423,
    priceBandUsdPerKg: [0.3, 0.55],
    priceElasticity: 0.4,
    quality: 'cited',
    sources: [{ label: 'DTN Global Fertilizer Outlook (Dec 2025) citing IFA — urea production 201 Mt in 2024, +3% y/y', url: DTN_UREA_IFA }],
    note: 'IFA figure via DTN; IndexBox reports ~142 Mt on a different basis. Includes technical/DEF urea. Growth ~2%/y screening (IFA +3% 2024).',
  },
  silicon: {
    name: 'Silicon metal (metallurgical grade)',
    basis: 'Si content (silicon metal, excl. ferrosilicon)',
    worldDemandTPerYear: 4.6e6,
    demandYear: 2025,
    growthPerYear: 0.03,
    priceUsdPerKg: 3.97,
    priceBandUsdPerKg: [2, 4.5],
    priceElasticity: 0.6,
    quality: 'cited',
    sources: [{ label: 'USGS MCS 2026 Silicon — world silicon metal production 2025e 4.6 Mt Si content (5.5 Mt in 2024)', url: USGS_SI_2026 }],
    note: 'Silicon metal only (ferrosilicon is a further ~5.0 Mt Si). China ~87% of output; 2025 dip reflects Chinese curtailments. Growth screening.',
  },
  aluminium: {
    name: 'Aluminium (primary)',
    basis: 'primary aluminium metal',
    worldDemandTPerYear: 74e6,
    demandYear: 2025,
    growthPerYear: 0.025,
    priceUsdPerKg: 2.87,
    priceBandUsdPerKg: [2, 3.5],
    priceElasticity: 0.3,
    quality: 'cited',
    sources: [{ label: 'USGS MCS 2026 Aluminum — world smelter production 2025e 74 Mt (72.8 Mt in 2024)', url: USGS_AL_2026 }],
    note: 'Primary smelter output only; secondary (recycled) aluminium adds roughly another third to total supply. Deep LME market.',
  },
  polysilicon: {
    name: 'Polysilicon (solar grade)',
    basis: 'polysilicon (Si)',
    worldDemandTPerYear: 1.9e6,
    demandYear: 2024,
    growthPerYear: 0.05,
    priceUsdPerKg: 6,
    priceBandUsdPerKg: [4, 10],
    priceElasticity: 0.7,
    quality: 'screening',
    sources: [
      { label: 'Bernreuter Research (Jun 2025) — polysilicon industry is risking new shortage (China capacity 3.25 Mt end-2024; 400 kt inventory)', url: BERNREUTER_POLYSI_2025 },
      { label: 'TaiyangNews — China dominates 2024 global polysilicon production (93.5% share)', url: TAIYANG_POLYSI_2024 },
    ],
    note: 'Order-of-magnitude production estimate (~1.9 Mt) consistent with ~728 GW of 2024 modules at ~2 g/W plus inventory build; nameplate capacity (~3.5 Mt) is far above demand. Screening.',
  },
  'ndpr-oxide': {
    name: 'NdPr oxide (in mixed RE concentrate, payable)',
    basis: 'NdPr oxide contained',
    worldDemandTPerYear: 97000,
    demandYear: 2024,
    growthPerYear: 0.06,
    priceUsdPerKg: 48.3,
    priceBandUsdPerKg: [30, 100],
    priceElasticity: 0.9,
    quality: 'screening',
    sources: [
      { label: 'SMM 2024 rare earth market dynamics review and outlook — global Pr-Nd oxide demand ~97,100 t (2024)', url: SMM_NDPR_2024 },
      { label: 'S&P Global NdPr market report (Aug 2026) — NdPr demand +32% 2025→2030', url: SPGLOBAL_NDPR_2026 },
    ],
    note: 'Same world NdPr market as ndpr-oxide-separated; price here is the 0.70-payability MREC value from TeaScreening. SMM forecast-year figure, hence screening; growth ~6%/y from S&P +32% over 5 years.',
  },
  'other-reo': {
    name: 'Other rare-earth oxides (Longnan basket, payable)',
    basis: 'REO (non-NdPr oxides, value-weighted basket)',
    worldDemandTPerYear: 290000,
    demandYear: 2025,
    growthPerYear: 0.03,
    priceUsdPerKg: 33.61,
    priceBandUsdPerKg: [15, 60],
    priceElasticity: 1.0,
    quality: 'screening',
    sources: [{ label: 'USGS MCS 2026 Rare Earths — world mine production 2025e 390,000 t REO', url: USGS_REE_2026 }],
    note: 'USGS 390 kt REO minus ~100 kt NdPr ≈ 290 kt. Tonnage is mostly oversupplied La/Ce while the basket price is driven by heavies, so value-weighted headroom is much thinner than tonnage implies — hence elasticity 1.0. Screening.',
  },
  'ndpr-oxide-separated': {
    name: 'NdPr oxide (separated, 99%)',
    basis: 'NdPr oxide',
    worldDemandTPerYear: 97000,
    demandYear: 2024,
    growthPerYear: 0.06,
    priceUsdPerKg: 69,
    priceBandUsdPerKg: [50, 130],
    priceElasticity: 0.9,
    quality: 'screening',
    sources: [
      { label: 'SMM 2024 rare earth market dynamics review and outlook — global Pr-Nd oxide demand ~97,100 t (2024)', url: SMM_NDPR_2024 },
      { label: 'S&P Global NdPr market report (Aug 2026) — NdPr demand +32% 2025→2030', url: SPGLOBAL_NDPR_2026 },
    ],
    note: 'Same market as ndpr-oxide (do not add both as separate headroom). Thin, China-dominated, policy-driven price. Screening.',
  },
  'dytb-oxide': {
    name: 'Dy + Tb oxides (Longnan-weighted)',
    basis: 'Dy₂O₃ + Tb₄O₇',
    worldDemandTPerYear: 4200,
    demandYear: 2024,
    growthPerYear: 0.06,
    priceUsdPerKg: 340.19,
    priceBandUsdPerKg: [200, 1000],
    priceElasticity: 1.0,
    quality: 'screening',
    sources: [{ label: 'Argus Viewpoint: China’s rare earth sector faces tough 2025 — China Dy oxide ~3,500 t and Tb oxide ~650 t output 2024', url: ARGUS_REE_2025 }],
    note: 'Chinese supply (~3,500 t Dy₂O₃ + ~650 t Tb₄O₇, with >1,200 t combined surplus) used as a world-market proxy. Very thin: a single producer moves price. Screening.',
  },
  'light-reo': {
    name: 'Light/other REO excl. NdPr and Dy/Tb (payable)',
    basis: 'REO (non-NdPr, non-DyTb oxides)',
    worldDemandTPerYear: 286000,
    demandYear: 2025,
    growthPerYear: 0.02,
    priceUsdPerKg: 17.5,
    priceBandUsdPerKg: [5, 35],
    priceElasticity: 1.0,
    quality: 'screening',
    sources: [{ label: 'USGS MCS 2026 Rare Earths — world mine production 2025e 390,000 t REO', url: USGS_REE_2026 }],
    note: 'other-reo tonnage (~290 kt) minus ~4 kt Dy/Tb. Dominated by oversupplied La/Ce; the basket value sits in Sm/Gd/Ho etc., so effective headroom is small. Do not stack with other-reo. Screening.',
  },
  gluconic: {
    name: 'Gluconic acid / gluconates',
    basis: 'gluconic acid equivalent',
    worldDemandTPerYear: 680000 * (196.16 / 218.14), // ≈ 610 kt
    demandYear: 2022,
    growthPerYear: 0.0365,
    priceUsdPerKg: 0.515,
    priceBandUsdPerKg: [0.4, 1.2],
    priceElasticity: 0.8,
    quality: 'screening',
    sources: [{ label: 'ChemAnalyst sodium gluconate market — ~680 kt 2022, 3.65% CAGR to ~975 kt by 2032', url: CHEMANALYST_GLUCONATE }],
    note: 'Sodium gluconate 680 kt × 196/218 ≈ 610 kt gluconic-acid equivalent (gluconate dominates the market; free acid is smaller). Single market-research source. Screening.',
  },
  'hydrogen-peroxide': {
    name: 'Hydrogen peroxide',
    basis: 'H₂O₂ (100% basis)',
    worldDemandTPerYear: 6.2e6,
    demandYear: 2024,
    growthPerYear: 0.03,
    priceUsdPerKg: 0.674,
    priceBandUsdPerKg: [0.4, 1.0],
    priceElasticity: 0.5,
    quality: 'screening',
    sources: [
      { label: 'GlobalInfoResearch via MarketPublishers — global H₂O₂ production ~6.19 Mt (100% basis) 2024', url: MP_H2O2 },
      { label: 'ChemtradeAsia — Solvay hydrogen peroxide supply chain (~7.7 Mt 2024, basis unstated)', url: CTA_H2O2 },
    ],
    note: 'Market-research estimates 6.2–7.7 Mt. TeaScreening price is IndexBox US export value with unstated concentration; if that is ~50–70% solution the 100%-basis price is higher. Screening.',
  },
  'pv-module': {
    name: 'PV modules',
    basis: 'module mass (52.7 kg/kWp)',
    worldDemandTPerYear: 728e6 * PV_KG_PER_KWP / 1000, // 728 GW → ≈ 38 Mt
    demandYear: 2024,
    growthPerYear: 0.03,
    priceUsdPerKg: 2.85,
    priceBandUsdPerKg: [1.9, 3.8],
    priceElasticity: 0.5,
    quality: 'cited',
    sources: [
      { label: 'pv magazine on IEA PVPS Trends 2025 — global module production 728 GW in 2024 (+18.5%)', url: PVMAG_PVPS_TRENDS_2025 },
      { label: 'IEA PVPS Trends in PV Applications 2025 (fact sheet)', url: PVPS_TRENDS_2025 },
    ],
    note: '728 GW × 52.7 kg/kWp (11.6 kg/m² ÷ 0.220 kW/m², the TeaScreening price conversion; at 21% efficiency ~55 kg/kWp) ≈ 38 Mt. 2025 production ~722 GW (flat) with ~1.4–1.5 TW capacity, so growth is screening.',
  },
  steel: {
    name: 'DRI / HBI (direct-reduced iron)',
    basis: 'DRI/HBI (metallic iron product)',
    worldDemandTPerYear: 140.8e6,
    demandYear: 2024,
    growthPerYear: 0.04,
    priceUsdPerKg: 0.4,
    priceBandUsdPerKg: [0.3, 0.5],
    priceElasticity: 0.4,
    quality: 'cited',
    sources: [
      { label: 'Midrex World DRI Statistics — 140.8 Mt DRI produced globally in 2024 (+3.8%)', url: MIDREX_DRI_2024 },
      { label: 'USGS MCS 2026 Iron and Steel — world raw steel 1,900 Mt and pig iron 1,300 Mt 2025e (downstream ceiling)', url: USGS_STEEL_2026 },
      { label: 'worldsteel Short Range Outlook April 2026 — steel demand growth 2026–27', url: WORLDSTEEL_SRO_2026 },
    ],
    note: 'Key `steel` is priced as DRI/HBI, so the market is DRI (mostly captive; merchant HBI is ~10–15%). Pig iron (~1.3 Gt) is the substitutable ceiling as H₂-DRI displaces blast furnaces. DRI grew ~30% 2019→24; steel demand ~flat.',
  },
  titanium: {
    name: 'Titanium sponge',
    basis: 'Ti sponge',
    worldDemandTPerYear: 370000,
    demandYear: 2025,
    growthPerYear: 0.03,
    priceUsdPerKg: 6.65,
    priceBandUsdPerKg: [6, 13.3],
    priceElasticity: 0.8,
    // Two buyer tiers, highest price first, split by where the sponge is made (China 260,000 t of 370,000):
    // aerospace-grade and Chinese industrial sponge are largely separate markets.
    priceLadder: [
      { id: 'outside-china', label: 'Outside China (US landed import value)', usdPerKg: 12, share: 110000 / 370000 },
      { id: 'china', label: 'China (Grade 0 sponge, FOB)', usdPerKg: 6.65, share: 260000 / 370000 },
    ].map(Object.freeze),
    quality: 'cited',
    sources: [
      { label: 'USGS MCS 2026 Titanium and Titanium Dioxide — world sponge production 2025e 370,000 t (China 260,000 t; US withheld); sponge price (US landed duty-paid import value) 2025e $12/kg', url: USGS_TI_2026 },
      { label: 'SMM, November titanium market review (2 Dec 2025): Grade 0 sponge 46,000–47,000 yuan/t, FOB $6,650/t as of 28 Nov', url: SMM_TI_NOV_2025 },
    ],
    note: 'Sold down two tiers: sponge made outside China (~30%; Japan, Saudi Arabia, Kazakhstan, Russia, mostly aerospace grade) at the USGS US landed import value, $12/kg in 2025e; Chinese sponge (~70%) at SMM\'s Grade 0 FOB $6.65/kg. The tiers follow where the sponge is made, as a proxy for who buys it. Thin market; growth screening.',
  },
  'soda-ash': {
    name: 'Soda ash (sodium carbonate)',
    basis: 'Na₂CO₃',
    worldDemandTPerYear: 71e6,
    demandYear: 2025,
    growthPerYear: 0.02,
    priceUsdPerKg: 0.15,
    priceBandUsdPerKg: [0.13, 0.21],
    priceElasticity: 0.3,
    quality: 'cited',
    sources: [{ label: 'USGS MCS 2026 Soda Ash — world production 2025e 71 Mt (natural 19 Mt, synthetic 52 Mt; 70.6 Mt in 2024); f.o.b. value $133–211/t over 2021–25', url: USGS_SODA_ASH_2026 }],
    note: 'World production of natural and synthetic ash; China ~38 Mt, mostly synthetic. Glass takes about half (45% of US use). Prices fell in 2025 on new natural-ash capacity in Inner Mongolia. Deep bulk market; growth screening.',
  },
  polyethylene: {
    name: 'Polyethylene (HDPE and LLDPE)',
    basis: '(C₂H₄)ₙ',
    worldDemandTPerYear: 117000000,
    demandYear: 2023,
    growthPerYear: 0.03,
    priceUsdPerKg: 0.85,
    priceBandUsdPerKg: [0.8, 1.1],
    priceElasticity: 0.4,
    quality: 'screening',
    sources: [{ label: 'Opportimes, 17 Apr 2024 (Braskem, citing CMA) — global demand in 2023: PE 117 Mt, PP 85 Mt, PVC 46 Mt', url: 'https://www.opportimes.com/en/braskem-production-and-global-demand-for-pe-pp-and-pvc/' },
      { label: 'Argus — about 65% of ethylene is consumed into PE and 71% of propylene into PP', url: 'https://www.argusmedia.com/en/news-and-insights/market-opinion-and-analysis-blog/steam-cracker-capacity-addition-relief-in-sight' },
      { label: 'ICIS blog, March 2024 — global polyethylene demand about 126 Mt in 2024', url: 'https://www.icis.com/explore/resources/news/2024/03/25/10983673/blog-global-2024-pe-demand-could-have-been-74m-tonnes-lower-if-incomes-population-drive-market' },
      { label: 'Argus Global Polyethylene, 3 Oct 2025 — LLDPE and HDPE film $830–890/t cfr China', url: 'https://view.argusmedia.com/rs/584-BUW-606/images/CHE-Sample-Report-Argus%20Global%20Polyethylene%20%282025-10-03%29.pdf?version=0' }],
    note: 'HDPE, LLDPE and LDPE together; about 65% of ethylene ends here (Argus), so this market and the ethylene market overlap. Demand is CMA\'s 2023 figure as Braskem reports it (119 Mt for 2024 in Braskem\'s annual filing, seen only in a search snippet; ICIS 126 Mt). Screening.',
  },
  propylene: {
    name: 'Propylene',
    basis: 'C₃H₆',
    worldDemandTPerYear: 137000000,
    demandYear: 2025,
    growthPerYear: 0.04,
    priceUsdPerKg: 0.755,
    priceBandUsdPerKg: [0.7, 0.95],
    priceElasticity: 0.4,
    quality: 'screening',
    sources: [{ label: 'IMARC propylene pricing report — global propylene volume 137.1 Mt in 2025', url: 'https://www.imarcgroup.com/propylene-pricing-report' },
      { label: 'S&P Global chemical trends H1 2026, propylene — PP to propylene spread $75/t', url: 'https://www.spglobal.com/energy/en/news-research/special-reports/chemicals/chemical-trends-h1-2026/rationalisation/propylene' }],
    note: 'Two thirds goes to polypropylene, so this market and the polypropylene market overlap. Volume from a market-research summary, screening.',
  },
  polypropylene: {
    name: 'Polypropylene',
    basis: '(C₃H₆)ₙ',
    worldDemandTPerYear: 85000000,
    demandYear: 2023,
    growthPerYear: 0.04,
    priceUsdPerKg: 0.83,
    priceBandUsdPerKg: [0.78, 1],
    priceElasticity: 0.4,
    quality: 'screening',
    sources: [{ label: 'Opportimes, 17 Apr 2024 (Braskem, citing CMA) — global demand in 2023: PE 117 Mt, PP 85 Mt, PVC 46 Mt', url: 'https://www.opportimes.com/en/braskem-production-and-global-demand-for-pe-pp-and-pvc/' },
      { label: 'Plastics Europe, Plastics – the Fast Facts 2025 — PP 19.0% of 430.9 Mt of plastics made in 2024 (recycled included)', url: 'https://plasticseurope.org/de/wp-content/uploads/sites/3/2025/10/PE_TheFacts_25_digital-A4.pdf' }],
    note: 'CMA\'s 2023 demand as Braskem reports it (87 Mt for 2024 in Braskem\'s annual filing, seen only in a search snippet); Plastics Europe\'s 2024 share gives 82 Mt made, recycled included. Screening.',
  },
  pvc: {
    name: 'PVC (suspension resin)',
    basis: '(C₂H₃Cl)ₙ',
    worldDemandTPerYear: 46000000,
    demandYear: 2023,
    growthPerYear: 0.03,
    priceUsdPerKg: 0.72,
    priceBandUsdPerKg: [0.65, 0.9],
    priceElasticity: 0.4,
    quality: 'screening',
    sources: [{ label: 'Opportimes, 17 Apr 2024 (Braskem, citing CMA) — global demand in 2023: PE 117 Mt, PP 85 Mt, PVC 46 Mt', url: 'https://www.opportimes.com/en/braskem-production-and-global-demand-for-pe-pp-and-pvc/' },
      { label: 'IndexBox world PVC market overview — consumption 42 Mt in 2024', url: 'https://www.indexbox.io/blog/polyvinyl-chloride-world-market-overview-2024-10/' },
      { label: 'ChemAnalyst PVC market — demand nearly 57 Mt in 2024', url: 'https://www.chemanalyst.com/industry-report/polyvinyl-chloride-pvc-market-60' }],
    note: 'CMA\'s 2023 demand as Braskem reports it (48 Mt for 2024 in Braskem\'s annual filing, seen only in a search snippet); market-research figures run from 42 to 57 Mt. PVC is the largest single use of chlorine (57% of the polymer is chlorine). Screening.',
  },
  ethanol: {
    name: 'Ethanol',
    basis: 'C₂H₅OH',
    worldDemandTPerYear: 93000000,
    demandYear: 2024,
    growthPerYear: 0.02,
    priceUsdPerKg: 0.55,
    priceBandUsdPerKg: [0.5, 0.7],
    priceElasticity: 0.4,
    quality: 'screening',
    sources: [{ label: 'Renewable Fuels Association — world fuel ethanol production 31.1 billion gallons in 2024 (≈ 93 Mt)', url: 'https://ethanolrfa.org/markets-and-statistics/annual-ethanol-production' },
      { label: 'farmdoc daily, 4 Mar 2026 — ethanol $1.50–1.70 per gallon at Iowa plants', url: 'https://farmdocdaily.illinois.edu/wp-content/uploads/2026/03/fdd030426.pdf' }],
    note: 'Fuel ethanol only, nearly all fermented from maize and sugar cane; industrial and beverage alcohol are not counted. Synthetic ethanol from ethylene is a few percent of today\'s supply.',
  },
  meg: {
    name: 'Ethylene glycol (MEG)',
    basis: 'C₂H₆O₂',
    worldDemandTPerYear: 32000000,
    demandYear: 2024,
    growthPerYear: 0.04,
    priceUsdPerKg: 0.45,
    priceBandUsdPerKg: [0.42, 0.6],
    priceElasticity: 0.4,
    quality: 'screening',
    sources: [{ label: 'Zhengzhou Commodity Exchange PTA handbook — 0.335 t MEG per t PET', url: 'https://english.czce.com.cn/en/rootfiles/2023/03/30/1681344050124601-1681344050137474.pdf' },
      { label: 'ChemOrbis, 31 Dec 2025 — MEG $450/t cfr China', url: 'https://www.chemorbis.com/en/premium-plastics-news/Asian-PET-bottle-markets-wrap-up-2025-firm-on-cost-support-demand-recovery-still-absent/2025/12/31/956552' }],
    note: 'Demand is the PET market of this file × 0.335 t MEG per t PET (about 32 Mt); antifreeze and other uses are not counted, and market-research summaries put the total nearer 36 Mt. Overlaps the PET market.',
  },
  paraxylene: {
    name: 'Paraxylene',
    basis: 'C₈H₁₀',
    worldDemandTPerYear: 62600000,
    demandYear: 2024,
    growthPerYear: 0.04,
    priceUsdPerKg: 0.86,
    priceBandUsdPerKg: [0.73, 1],
    priceElasticity: 0.4,
    quality: 'screening',
    sources: [{ label: 'Towards Chem and Materials via GlobeNewswire, July 2025 — paraxylene volume about 62.6 Mt in 2024', url: 'https://www.globenewswire.com/news-release/2025/07/08/3111956/0/en/paraxylene-market-volume-to-hit-96-40-million-tons-by-2034-say-towards-chem-and-materials.html' },
      { label: 'ChemOrbis, 31 Dec 2025 — paraxylene $860/t cfr China', url: 'https://www.chemorbis.com/en/premium-plastics-news/Asian-PET-bottle-markets-wrap-up-2025-firm-on-cost-support-demand-recovery-still-absent/2025/12/31/956552' }],
    note: 'Nearly all goes to terephthalic acid, so this market and the PET market overlap. Volume from a market-research summary, screening.',
  },
  pta: {
    name: 'Purified terephthalic acid (PTA)',
    basis: 'C₈H₆O₄',
    worldDemandTPerYear: 80000000,
    demandYear: 2024,
    growthPerYear: 0.04,
    priceUsdPerKg: 0.625,
    priceBandUsdPerKg: [0.55, 0.75],
    priceElasticity: 0.4,
    quality: 'screening',
    sources: [{ label: 'Zhengzhou Commodity Exchange PTA handbook — world PTA capacity 114.4 Mt in 2021; 0.855 t PTA per t PET', url: 'https://english.czce.com.cn/en/rootfiles/2023/03/30/1681344050124601-1681344050137474.pdf' },
      { label: 'ChemOrbis, 31 Dec 2025 — PTA $625/t cfr China', url: 'https://www.chemorbis.com/en/premium-plastics-news/Asian-PET-bottle-markets-wrap-up-2025-firm-on-cost-support-demand-recovery-still-absent/2025/12/31/956552' }],
    note: 'Demand is the PET market of this file × 0.855 t PTA per t PET (about 80 Mt), against 114 Mt of capacity in 2021. All of it goes to polyester.',
  },
  pet: {
    name: 'PET (polyester: fibre and bottle resin)',
    basis: '(C₁₀H₈O₄)ₙ',
    worldDemandTPerYear: 95000000,
    demandYear: 2024,
    growthPerYear: 0.04,
    priceUsdPerKg: 0.78,
    priceBandUsdPerKg: [0.72, 0.95],
    priceElasticity: 0.4,
    quality: 'screening',
    sources: [{ label: 'Textile Exchange Materials Market Report 2025 — polyester fibre about 78 Mt in 2024, 12% of it recycled', url: 'https://textileexchange.org/knowledge-center/reports/materials-market-report-2025/' },
      { label: 'CZapp — bottle-grade PET capacity 34.7 Mt in 2022, consumption about 26 Mt in 2023', url: 'https://www.czapp.com/analyst-insights/czapp-explains-global-pet-resin-capacity-and-projects/' }],
    note: 'Virgin polyester fibre (~69 Mt of the 78 Mt, the rest recycled) plus bottle resin (~26 Mt). Film and engineering grades not counted.',
  },
  'acetic-acid': {
    name: 'Acetic acid',
    basis: 'CH₃COOH',
    worldDemandTPerYear: 16000000,
    demandYear: 2024,
    growthPerYear: 0.03,
    priceUsdPerKg: 0.45,
    priceBandUsdPerKg: [0.3, 0.6],
    priceElasticity: 0.4,
    quality: 'screening',
    sources: [{ label: 'Energy Aspects, Acetic Acid — acetic acid took 7.3% of the 111.8 Mt of methanol made in 2024', url: 'https://www.energyaspects.com/resources/insights/acetic-acid' },
      { label: 'ChemAnalyst acetic acid market — global demand about 18.5 Mt in 2023 (search-result figure; the page now shows only market value)', url: 'https://chemanalyst.com/industry-report/acetic-acid-market-609' },
      { label: 'SunSirs acetic acid, China spot 3,306.67 CNY/t on 6 Dec 2026', url: 'https://www.sunsirs.com/uk/prodetail-218.html' }],
    note: 'Energy Aspects: 7.3% of 2024 methanol (8.2 Mt) went to acetic acid, 15.2 Mt at 0.537 t methanol per t (Chiyoda); carbonylation makes nearly all of it, so about 16 Mt. Market reports say 17.5–18.5 Mt (search snippets). A third goes to vinyl acetate and a fifth to terephthalic acid solvent make-up. Screening.',
  },
  'vinyl-acetate': {
    name: 'Vinyl acetate monomer',
    basis: 'C₄H₆O₂',
    worldDemandTPerYear: 6900000,
    demandYear: 2024,
    growthPerYear: 0.03,
    priceUsdPerKg: 0.84,
    priceBandUsdPerKg: [0.73, 1.2],
    priceElasticity: 0.4,
    quality: 'screening',
    sources: [{ label: 'ChemAnalyst vinyl acetate market — demand about 6.9 Mt in 2024 (search-result figure; another report says 8.3 Mt in 2025)', url: 'https://www.chemanalyst.com/industry-report/vinyl-acetate-monomer-market-605' },
      { label: 'Mysteel, 16 Jun 2026 — China\'s vinyl acetate capacity up 8% to 4.19 Mt/y', url: 'https://www.mysteel.net/news/5128377-china-vac-capacity-up-8-yoy-to-419-mln-ty-in-2026' },
      { label: 'Mysteel, 24 Aug 2026 — China\'s July VAM exports: average export price $841.8/t', url: 'https://www.mysteel.net/news/5137802-chinas-july-vam-exports-drop-245-mom' },
      { label: 'ChemAnalyst vinyl acetate prices — Q3 2026: USA FOB Texas $1,193/t, Japan $1,074/t, Saudi Arabia $958/t', url: 'https://www.chemanalyst.com/Pricing-data/vinyl-acetate-monomer-34' }],
    note: 'Polyvinyl acetate and alcohol, EVA and coatings. Demand is a search-result figure; two market reports disagree (6.9 and 8.3 Mt), and China alone has 4.19 Mt/y of capacity (Mysteel). Price: China\'s July 2026 export average, $0.84/kg; US, Japanese and Saudi FOB prices ran $0.96–1.19. Screening.',
  },
  eva: {
    name: 'EVA encapsulant film (solar)',
    basis: 'EVA film, 28% vinyl acetate',
    worldDemandTPerYear: 1750000,
    demandYear: 2025,
    growthPerYear: 0.1,
    priceUsdPerKg: 1.5,
    priceBandUsdPerKg: [1.4, 1.8],
    priceElasticity: 0.4,
    quality: 'screening',
    sources: [{ label: 'First Applied (Hangzhou First) 2025 annual report — 2,810M m² of film sold for CNY 13,963M, over half the market', url: 'https://pdf.dfcfw.com/pdf/H2_AN202604081821063392_1.pdf' },
      { label: 'SunSirs, 15 Apr 2026 — PV encapsulant film takes 50–60% of China\'s EVA demand', url: 'https://www.sunsirs.com/uk/detail_news-32107.html' },
      { label: 'SunSirs, 6 Nov 2025 — China\'s EVA consumption about 3.6 Mt in 2025', url: 'https://www.sunsirs.com/uk/detail_news-27730.html' },
      { label: 'HIUV IPO prospectus (2020) — clear EVA film 0.42–0.51 kg/m², 2017–H1 2020', url: 'https://pdf.dfcfw.com/pdf/H2_AN202011051426941191_1.pdf' },
      { label: 'China PV encapsulation film report — global encapsulant shipments about 3.8 bn m² in 2025 (unattributed trade report; indicative)', url: 'https://faxiangongchang.com/en/reports/china-pv-encapsulation-film-2026' }],
    note: '3.8 bn m² of encapsulant film in 2025 (an unattributed trade report) at 0.46 kg/m² (HIUV 0.42–0.51, 2017–2020; InfoLink 0.46–0.48 in 2022) ≈ 1.75 Mt, EVA and POE together. Bracket: PV takes 50–60% of China\'s 3.6 Mt of EVA (SunSirs), 1.8–2.2 Mt; First Applied sold 2.81 bn m² at over half the market, so all encapsulant film is under about 5.6 bn m² (2.6 Mt). Almost all of it goes into PV modules, so this market sits inside the module market. Price: First Applied\'s 2025 average, 4.97 CNY/m² before VAT, $1.50/kg at 0.46 kg/m² and 7.1875 CNY/USD; SMM\'s film quotes ($1.51–1.77/kg, VAT basis unstated) set the band. Screening.',
  },
  carbon: {
    name: 'Solid carbon (calcined coke and carbon black uses)',
    basis: 'carbon (calcined petroleum coke + carbon black)',
    worldDemandTPerYear: 44e6,
    demandYear: 2024,
    growthPerYear: 0.03,
    priceUsdPerKg: 0.47,
    priceBandUsdPerKg: [0.4, 1.6],
    priceElasticity: 0.5,
    quality: 'screening',
    sources: [
      { label: 'SMM — calcined petroleum coke used for aluminium production 30.09 Mt in 2024 (+0.77 Mt)', url: SMM_CALCINED_COKE },
      { label: 'ChemAnalyst carbon black market — about 14 Mt in 2024, +4.1%/y forecast', url: CHEMANALYST_CARBON_BLACK },
      { label: 'PRM Elements — calcined petcoke trade-weighted FOB ~$418/t 2024, ~$470/t 2025', url: PRM_CALCINED_COKE },
    ],
    note: '30 Mt calcined petroleum coke for aluminium anodes (SMM) + ~14 Mt carbon black (market-research estimate), hence screening. Priced as calcined coke ($0.50/kg); carbon black sells for ~$1–1.6/kg but needs particle grades the recipe does not model. Metallurgical coke and coal reductants (hundreds of Mt) are a larger, cheaper market not counted.',
  },
  'magnesium-metal': {
    name: 'Magnesium metal (primary)',
    basis: 'Mg metal',
    worldDemandTPerYear: 1.1e6,
    demandYear: 2025,
    growthPerYear: 0.03,
    priceUsdPerKg: 2.5,
    priceBandUsdPerKg: [2.3, 7],
    priceElasticity: 0.7,
    quality: 'cited',
    sources: [{ label: 'USGS MCS 2026 Magnesium Metal — world primary smelter production 2025e 1,100 kt (China 950 kt); European free market 2025e $2,500/t, US spot Western $3.20/lb', url: USGS_MG_METAL_2026 }],
    note: 'Primary smelter output; China makes ~86% of it, mostly by the Pidgeon (silicothermic) process. Die castings and aluminium alloying are the main uses; titanium sponge reduction recycles most of its magnesium. The US price sits far above the European one behind duties. Growth screening.',
  },
  'titanium-tetrachloride': {
    name: 'Titanium tetrachloride (for titanium sponge)',
    basis: 'TiCl₄',
    worldDemandTPerYear: 370000 * 189.679 / 47.867, // ≈ 1.47 Mt TiCl₄ for 370 kt sponge
    demandYear: 2025,
    growthPerYear: 0.03,
    priceUsdPerKg: 1.5,
    priceBandUsdPerKg: [1, 2],
    priceElasticity: 0.8,
    quality: 'screening',
    sources: [
      { label: 'USGS MCS 2026 Titanium and Titanium Dioxide — world sponge production 2025e 370,000 t (× 3.96 kg TiCl₄ per kg Ti)', url: USGS_TI_2026 },
      { label: 'USGS MCS 2026 Titanium Mineral Concentrates — rutile ≥ 95% TiO₂ f.o.b. Australia 2025e $1,140/t (feed cost)', url: USGS_TI_MINERALS_2026 },
    ],
    note: 'The TiCl₄ that world sponge output consumes (370 kt Ti × 189.68/47.87). Nearly all of it is made inside sponge plants, and chloride-route TiO₂ pigment plants make and burn several times more, so the merchant market is thin; tonnage and the $1.50/kg price are screening.',
  },
  'float-glass': {
    name: 'Flat (float) glass incl. solar glass',
    basis: 'flat glass mass',
    worldDemandTPerYear: 135e6,
    demandYear: 2024,
    growthPerYear: 0.028,
    priceUsdPerKg: 0.42,
    priceBandUsdPerKg: [0.3, 0.6],
    priceElasticity: 0.5,
    quality: 'screening',
    sources: [{ label: 'Freedonia Global Flat Glass — demand +2.8%/y to 16.0 billion m² in 2030', url: FREEDONIA_FLAT_GLASS }],
    note: 'Back-cast 16.0e9 m² (2030) at 2.8%/y ≈ 13.5e9 m² in 2024 × ~10 kg/m² (4 mm) ≈ 135 Mt. Solar glass (the priced product) is ~26 Mt of that (728 GW × 52.7 kg/kWp × 0.6745 glass share). Screening.',
  },
  cement: {
    name: 'Cement (Portland, grey)',
    basis: 'cement',
    worldDemandTPerYear: 3.8e9,
    demandYear: 2025,
    growthPerYear: 0.005,
    priceUsdPerKg: 0.04,
    priceBandUsdPerKg: [0.035, 0.2],
    priceElasticity: 0.3,
    // Regional buyer tiers, highest price first: cement hardly travels, so each region sells at its own price.
    // The only Chinese site here is a Tibetan salt lake far from any cement buyer, so China's row is judged on
    // the best site anywhere (`anySite`): it asks whether solar cement can reach China's price at all.
    priceLadder: [
      { id: 'high-income', label: 'US, Europe, Japan (US mill value)', usdPerKg: 0.16, share: 0.3 / 3.8, countries: ['USA', 'ESP', 'AUS', 'ISR'] },
      { id: 'india-rest', label: 'India and the rest of the world', usdPerKg: 0.08, share: 1.8 / 3.8 },
      { id: 'china', label: 'China (bulk P.O 42.5)', usdPerKg: 0.04, share: 1.7 / 3.8, countries: ['CHN'], anySite: true },
    ].map(Object.freeze),
    quality: 'cited',
    sources: [
      { label: 'USGS MCS 2026 Cement — world production 2025e 3.8 Gt; China ~1.7 Gt, India ~0.47 Gt; US mill value 2025e $160/t', url: USGS_CEMENT_2026 },
      { label: 'National Bureau of Statistics of China, market prices of means of production, Dec 1–10 2025 — P.O 42.5 cement bulk 281.5 yuan/t, bagged 329.5 yuan/t', url: 'https://www.stats.gov.cn/english/PressRelease/202512/t20251224_1962138.html' },
      { label: 'Business Standard (Nov 2025) — all-India average cement ₹355–365 per 50 kg bag in Q2 FY26', url: 'https://www.business-standard.com/industry/news/top-cement-companies-post-strong-q2-on-better-realisations-volumes-125112001093_1.html' },
    ],
    note: 'Sold down regional buyer tiers: US/EU/Japan (~0.3 Gt) at the USGS US mill value $160/t; India and the rest of the world (~1.8 Gt) at ~$80/t (all-India ₹355–365 per bag ≈ ₹7,200/t ≈ $82/t retail; Southeast Asia, Middle East, Africa and Latin America span ~$45–120/t, screening); China (~1.7 Gt) at bulk P.O 42.5 ~281 yuan/t ≈ $40/t (NBS). Very freight-limited: reachable market is regional (~300 km by land).',
  },
  lime: {
    name: 'Quicklime',
    basis: 'quicklime',
    worldDemandTPerYear: 420e6,
    demandYear: 2025,
    growthPerYear: 0.005,
    priceUsdPerKg: 0.08,
    priceBandUsdPerKg: [0.06, 0.26],
    priceElasticity: 0.3,
    // Regional buyer tiers, highest price first: lime slakes in damp air and is sold within a few hundred km of the kiln.
    priceLadder: [
      { id: 'us', label: 'United States (USGS value at plant)', usdPerKg: 0.26, share: 15 / 420, countries: ['USA'] },
      { id: 'high-income', label: 'Europe, Japan, Korea, Canada, Australia (below the EU import unit value)', usdPerKg: 0.15, share: 32 / 420, countries: ['ESP', 'AUS', 'ISR'] },
      { id: 'rest', label: 'China and the rest of the world (below the cheapest export unit values)', usdPerKg: 0.08, share: 373 / 420 },
    ].map(Object.freeze),
    quality: 'screening',
    sources: [
      { label: 'USGS MCS 2026 Lime — world production 2025e 420 Mt (China 310 Mt, India 17 Mt, US 15 Mt); US quicklime average value at plant 2025e $260/t', url: USGS_LIME_2026 },
      { label: 'IndexBox, quicklime European Union 2024 — export unit value $188/t, import $161/t', url: 'https://www.indexbox.io/blog/quicklime-european-union-market-overview-2024-2/' },
      { label: 'IndexBox, quicklime world 2024 — export unit value $154/t; Germany $222/t, China $87/t', url: 'https://www.indexbox.io/blog/quicklime-world-market-overview-2024-6/' },
      { label: 'IndexBox, quicklime Asia-Pacific 2024 — export $108/t, import $113/t', url: 'https://www.indexbox.io/blog/quicklime-asia-pacific-market-overview-2024-4/' },
    ],
    note: 'Sold in regions: a plant sells at the price of the region it stands in. The US tier is 15 Mt at the USGS average value at the plant, $260/t in 2025 ($133/t in 2021, so the price has doubled in four years). Outside the US no kiln-gate average was found, only customs unit values (IndexBox, 2024), which are prices at the border and so above the kiln gate. Europe, Japan, Korea, Canada and Australia, 32 Mt (USGS country production), are set at $150/t, under the EU import unit value of $161/t and export value of $188/t; nothing was found for Australia, Japan or Korea alone. The remaining 373 Mt are set at $80/t, under China\'s export value of $87/t and level with Russia\'s $80/t. Steelmaking is the largest use, then chemicals, flue-gas treatment, construction and water treatment.',
  },
  'copper-cathode': {
    name: 'Refined copper cathode',
    basis: 'refined Cu',
    worldDemandTPerYear: 29e6,
    demandYear: 2025,
    growthPerYear: 0.03,
    priceUsdPerKg: 9.7,
    priceBandUsdPerKg: [8, 11],
    priceElasticity: 0.3,
    quality: 'cited',
    sources: [{ label: 'USGS MCS 2026 Copper — world refinery production 2025e 29 Mt (27.6 Mt in 2024); mine 23 Mt', url: USGS_CU_2026 }],
    note: 'Refined output incl. secondary; SX-EW cathode is ~15–20% of refined supply. Deep LME market; growth screening (electrification).',
  },
  hydrogen: {
    name: 'Hydrogen (merchant + captive)',
    basis: 'H₂',
    worldDemandTPerYear: 100e6,
    demandYear: 2024,
    growthPerYear: 0.02,
    priceUsdPerKg: 2,
    priceBandUsdPerKg: [1, 6],
    priceElasticity: 0.5,
    quality: 'cited',
    sources: [{ label: 'IEA Global Hydrogen Review 2025 — demand: almost 100 Mt in 2024 (+2%)', url: IEA_H2_2025 }],
    note: 'Reference price is TeaScreening hydrogen ($2.00/kg grey–blue blend, equal to the hydrogen-feed purchase). ~85% is captive on-site (refining, ammonia, methanol); merchant H₂ is a few Mt. Low-emissions H₂ <1 Mt.',
  },
};

return { MARKETS, SCHEMA_VERSION };
});
