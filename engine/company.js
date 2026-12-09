// Company build-out simulator.
//
// Simulates one company, year by year, that builds solar-powered plants turning
// quasi-infinite feedstocks (seawater, brine, air, crustal rock, sunlight) into
// materials. Each plant is a pathway recipe (per-kg-product electricity, feeds,
// capex by technology class — see data/pathways.js) placed at a site (solar
// yield, land price, resource tags). Every year the company:
//   1. brings plants that finished construction online,
//   2. operates all plants at that year's realized prices (price falls with the
//      company's share of the world market — data/markets.js),
//   3. services debt and banks cash,
//   4. spends available equity (plus debt) on the most profitable new plants,
//      subject to a market-share ceiling and a build-rate limit.
// Costs fall over time: each technology class has an exogenous yearly decline
// (global market) plus Wright's-law learning on the company's own cumulative
// deployment; process capex per unit also falls with plant size (scale
// exponent). PV is sized per site from the plant's daily electricity.
//
// Screening model: constant real prices/costs within a plant's life, no tax, no
// inflation, no seasonal storage (daily-average energy as in the source cases),
// purchased intermediates stay purchased. Not a bankable forecast.
(function exposeCompany(root, factory) {
  const node = typeof require === 'function';
  const api = factory(
    node ? require('./utilization') : root.FoundryUtilization,
    node ? require('./plant-design') : root.FoundryPlantDesign,
    node ? require('./feed-conditions') : root.FoundryFeedConditions,
    () => (node ? require('../data/site-climate.js').PLACES : root.FoundrySiteClimate?.PLACES),
  );
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.FoundryCompany = api;
})(globalThis, (Utilization, PlantDesign, FeedConditions, climatePlaces) => {
  const TECH_CLASSES = Object.freeze(['process', 'electrolyzer', 'dac', 'desal', 'storage']);
  const INFINITE_ORIGINS = Object.freeze(['ocean', 'brine', 'air', 'crust', 'water']);

  const DEFAULTS = Object.freeze({
    // What the company builds next, among plants it can afford:
    //  'abundance' — material abundance through feasible economics. Every plant must pay back its
    //                capital at the discount rate (NPV ≥ 0, PI ≥ build.minProfitabilityIndex). Among
    //                those, build the one with the most lifetime material, counting both the plant's
    //                own tonnes and the tonnes its surplus (NPV) will fund when reinvested:
    //                  score = own kg over life + λ × NPV
    //                where λ is this year's best lifetime kg per capex dollar among feasible plants.
    //                Absolute (not per dollar): money is already enforced by affordability, and the
    //                yearly build-slot limit would otherwise fill with tiny high-margin plants.
    //                Pure tonnes-per-dollar is myopic: thin-margin bulk plants fund no growth, so it
    //                ends with less material than chasing profit.
    //  'profit'    — the highest-NPV plant (for comparison).
    objective: 'abundance',
    // How the abundance objective ranks feasible plants: 'resource-weighted' divides lifetime material
    // value by the share of this year's equity, construction capacity and remaining site solar used;
    // 'absolute' ranks by lifetime material value alone.
    abundanceScore: 'resource-weighted',
    startYear: 2027,
    years: 25,
    finance: Object.freeze({
      initialEquityUsd: 25e6,
      equityRaises: Object.freeze([]), // [{ year, usd }]
      discountRate: 0.08,
      debtFraction: 0.5, // share of each plant's capex financed by debt
      debtRate: 0.07,
      debtTermYears: 15,
      cashReserveUsd: 0,
    }),
    build: Object.freeze({
      leadTimeYears: 1,
      // Construction capacity: capex the organisation can put in the ground per year. It starts at
      // initialBuildUsdPerYear and next year's capacity is (1 + buildGrowthPerYear) × this year's
      // actual capex (never below the start): a company can only scale construction it is doing.
      initialBuildUsdPerYear: 250e6,
      buildGrowthPerYear: 0.5,
      // Construction capacity left idle (markets or site solar bind, not the crews) is not lost at once:
      // next year keeps at least this share of this year's capacity.
      buildCapacityRetention: 0.8,
      maxPlantsPerYear: null, // optional hard cap on plant count per year (null = none)
      maxMarketShare: 0.1, // company share of world demand per product (null = no cap)
      minProfitabilityIndex: 0, // NPV / capex hurdle
      sizeMultiples: Object.freeze([1, 10, 100, 1000, 5000]), // × pathway reference output (capped at maxPlantKgPerDay)
      maxPlantKgPerDay: 5e6,
      allowPathways: null, // null = all; else array of pathway ids
      allowSites: null, // null = all; else array of site ids
      // Solar per site: at most this share of the site's suitable land (site.suitableLandKm2, from the
      // World Bank/ESMAP Level 1 land in its catchment) at pv.landHaPerKWp, and optionally a flat cap.
      landUseShare: 0.02,
      maxPvGWpPerSite: null,
      // Only build plants whose every feed comes from ocean/brine/air/rock/water or a captive
      // supplier: forces make-not-buy and skips plants that would still buy an intermediate.
      infiniteSourcesOnly: false,
      // Let each plant choose among the solar arrays on offer (pv.variants) instead of the scenario's one.
      // Off by default: the year-by-year picker takes trackers while capital binds and spends the land
      // that binds later (docs/designs/solar-array.md), so a land-bound company ends with less material.
      arrayPerPlant: false,
      // How the picker weighs a plant's land. false: against all the solar room left this year. true or a
      // number: against that room rationed evenly over the years left (× the number). 'adaptive' (default):
      // the weight rises from the first toward the second only as last year's land take, continued over
      // the years left, approaches the room that remains. Over 25 years it matches `false` within 0.1%
      // where land does not bind and ends 6% higher where it binds hardest (docs/designs/solar-array.md).
      landForesight: 'adaptive',
      landForesightGrowth: 1, // 'adaptive': yearly growth assumed for the land take
    }),
    scale: Object.freeze({
      exponent: 0.85, // process capex ∝ size^exponent (PV stays linear/modular)
      floorFactor: 0.4, // per-unit capex never falls below this × reference
    }),
    pv: Object.freeze({
      // IRENA Renewable Power Generation Costs in 2025 (p. 61): global weighted-average total installed
      // cost of utility-scale PV commissioned in 2025, USD 667/kW in 2025 dollars (708 for 2024 and 794
      // for 2023 on the same basis). ≈ $0.041/kWh at 2,000 kWh/kWp·yr with an 8%/25-yr CRF.
      // Think in $/kWh: pvCapexFromLcoe / solarLcoe convert between the two.
      // This is the world average; each site pays its own market's price (regional, below).
      capexUsdPerKWp: 667,
      // Where an array is built moves its price more than any year of decline: the world average is
      // mostly China's volume, and the sunny coasts the scoreboard picks cost more. A site pays its
      // country's 2025 price where IRENA 2025 publishes one (Figure 3.2, p. 63), else its region's
      // weighted average (Table 3.1, p. 62), as a ratio to the world average × the scenario's price.
      // Applies to the market price only: a designed array (pv.array set) prices itself from its parts,
      // the same everywhere.
      regionalPrices: true,
      regional: Object.freeze({
        worldUsdPerKWp: 667,
        byCountry: Object.freeze({
          CHN: 533, IND: 545, BRA: 672, ESP: 690, SAU: 725, DEU: 850, FRA: 860, AUS: 913, ITA: 1017,
          THA: 1073, TUR: 1095, KOR: 1121, POL: 1145, USA: 1180, UZB: 640,
        }),
        byRegion: Object.freeze({
          africa: 837, 'central-america-caribbean': 931, eurasia: 998, europe: 823, oceania: 921,
          // "Other Asia": every Asian country but China and India, the Gulf and the Levant included.
          'other-asia': 882, 'other-north-america': 887, 'other-south-america': 867,
        }),
        // The sites' countries (ISO 3166 alpha-3) without a country price, by IRENA region.
        regionOf: Object.freeze({
          ARE: 'other-asia', QAT: 'other-asia', OMN: 'other-asia', JOR: 'other-asia', ISR: 'other-asia', PAK: 'other-asia',
          EGY: 'africa', MAR: 'africa', ESH: 'africa', MRT: 'africa', LBY: 'africa', TUN: 'africa', ETH: 'africa',
          ERI: 'africa', DJI: 'africa', NAM: 'africa', ZAF: 'africa',
          CHL: 'other-south-america', ARG: 'other-south-america', BOL: 'other-south-america', PER: 'other-south-america',
          MEX: 'other-north-america',
        }),
        // Upkeep at a site: the all-in O&M (insurance and asset management included) that IRENA 2025's
        // LCOE takes, USD 21.26/kW·yr in OECD countries and 11.23 elsewhere (p. 69), as a share of the
        // site's own 2025 price, so it moves with the scenario's price as the world-average share does.
        upkeepUsdPerKWpYear: Object.freeze({ oecd: 21.26, other: 11.23 }),
        oecd: Object.freeze([
          'AUS', 'AUT', 'BEL', 'CAN', 'CHL', 'COL', 'CRI', 'CZE', 'DNK', 'EST', 'FIN', 'FRA', 'DEU', 'GRC', 'HUN', 'ISL', 'IRL', 'ISR', 'ITA',
          'JPN', 'KOR', 'LVA', 'LTU', 'LUX', 'MEX', 'NLD', 'NZL', 'NOR', 'POL', 'PRT', 'SVK', 'SVN', 'ESP', 'SWE', 'CHE', 'TUR', 'GBR', 'USA',
        ]),
      }),
      // O&M as a share of capex per year, so cheaper PV is cheaper to run: $20/kWp·yr on $667/kWp, the
      // bottom-up estimate of engine/designs/solar-array.js, inside IRENA 2025's all-in $11.23 (non-OECD)
      // to $21.26 (OECD) per kW·yr (p. 69). Used where a site has no market price (regional, above).
      fixedOmFracPerYear: 20 / 667,
      lcoeRefYieldKWhPerKWpYear: 2000, // reference sunbelt yield for quoting $/kWh
      lifeYears: 25,
      exogenousDeclinePerYear: 0.06,
      floorUsdPerKWp: 250,
      landHaPerKWp: 0.0016, // 1.6 ha/MWp fixed-tilt screening
      // A designed array's mounting and losses (engine/designs/solar-array.js pvOverride().array): each
      // site's typical days are then derived from its frozen fixed-mounting yield (engine/utilization.js
      // arrayMonths). null = the frozen PVGIS mounting and its 14% system loss.
      array: null,
      // The scoreboard's other arrays to choose from per material, and what this one is: see abundanceScoreboard.
      variants: null,
      choice: null,
    }),
    tech: Object.freeze({
      process: Object.freeze({ exogenousDeclinePerYear: 0.01, learningRate: 0.1, seedUsd: 100e6, floorFraction: 0.5 }),
      electrolyzer: Object.freeze({ exogenousDeclinePerYear: 0.08, learningRate: 0.18, seedUsd: 50e6, floorFraction: 0.2 }),
      dac: Object.freeze({ exogenousDeclinePerYear: 0.05, learningRate: 0.15, seedUsd: 50e6, floorFraction: 0.25 }),
      desal: Object.freeze({ exogenousDeclinePerYear: 0.01, learningRate: 0.05, seedUsd: 50e6, floorFraction: 0.6 }),
      storage: Object.freeze({ exogenousDeclinePerYear: 0.06, learningRate: 0.1, seedUsd: 50e6, floorFraction: 0.3 }),
    }),
    defaultLandUsdPerHa: 2000,
    // Scenario lever: multiplies equipment capex (process, electrolyzer, DAC, desal classes; not
    // PV or storage). 0.1 = equipment 10× cheaper than the recipes' screening packs.
    equipmentCostMultiplier: 1,
    // Engineered unit designs (engine/designs/*.js; contract in engine/designs/README.md):
    // { units: { <flowsheet unit>: { capexFactor, energyFactor, … } } }. Each re-prices that unit in
    // every recipe flowsheet that contains it (other units in the same cost class are untouched).
    // Factors are exact at refMultiple × the recipe's reference output, the plant size the
    // abundance scoreboard prices; a unit's scaleExponent carries them to other sizes.
    designs: Object.freeze({ units: Object.freeze({}), refMultiple: 100 }),
    // Overland haulage from an inland site to its port (site.portDistanceKm), charged on products,
    // coproducts and bought feeds. World Bank (Iimi 2023): a full 20 t truck over 100 km ≈ US$91,
    // i.e. ~$0.046 per t·km; Lao PDR ~$0.06. Screening $0.05.
    logistics: Object.freeze({ inlandUsdPerTKm: 0.05 }),
    // Idiot-index squeeze (Musk: installed cost ÷ raw-material cost). With a target T, every cost
    // class is capped at its materials floor × T: price = min(today's price after learning and
    // decline, floor × T). floors come from data/bom.js (the app's store passes them in):
    //   pv / battery / thermalStore / h2Storage: { materialsUsdPerUnit } ($/kWp, $/kWh, $/kWh_th, $/kg H₂)
    //   electrolyzer / desal / dac / process:     { floorFraction } (materials $ per $ of today's recipe capex)
    // target null = today's prices (no squeeze).
    // Optional bom = { commodities: { material: usdPerKg }, classes: { cls: { lines: [{ material, kgPerUnit }],
    // todayUsdPerUnit, absolute: bool } } } makes the floors live (the Terraform loop): each year the
    // floors are re-priced at commodity prices lowered by the relief the company's own supply caused
    // in the matching market last year (commodityMarkets: material → market key, with a weight for
    // partial links such as cement in concrete).
    idiotIndex: Object.freeze({
      target: null,
      floors: Object.freeze({}),
      bom: null,
      commodityMarkets: Object.freeze({
        steel: { market: 'steel', weight: 1 },
        aluminium: { market: 'aluminium', weight: 1 },
        copper: { market: 'copper-cathode', weight: 1 },
        'solar-glass': { market: 'float-glass', weight: 1 },
        polysilicon: { market: 'polysilicon', weight: 1 },
        'lithium-carbonate': { market: 'lithium', weight: 1 },
        concrete: { market: 'cement', weight: 0.3 },
      }),
    }),
    // Solar-only utilization and storage design (engine/utilization.js): flexible units are sized
    // for the hours the sun shines, baseload units are firmed with batteries / thermal stores,
    // intermediates between them are buffered. Recipes without a flowsheet keep 24 h costing.
    utilization: Utilization.DEFAULTS,
    // Seasonal fixes (engine/plant-design.js seasonalNeeds, from each site's monthly air and sea
    // temperatures), priced into every plant: chilled-water trim for coolers the hottest months' cooling
    // medium cannot reach, extra RO membrane area for the coldest feed (vs the recipes' 25 °C rating), and
    // heat tracing on water lines where the coldest month is ≤ 2 °C. Capex takes the process class's
    // cost factor; electricity is priced at the plant's own levelized $/kWh. Screening prices:
    seasonal: Object.freeze({
      enabled: true,
      chillerUsdPerKWth: 300, // packaged industrial water chillers, installed ~$900–1,200 per ton of refrigeration
      chillerCop: 4, // water-cooled chiller at hot-month condensing conditions
      roAreaShareOfRoCapex: 0.15, // membranes, pressure vessels and their skids as a share of an SWRO train's installed cost
      tracingUsdPerM: 150, // self-regulating electric tracing + insulation, installed, per m of traced line
      // (run lengths from the plant's plot layout: engine/plant-design.js plantLayout)
      tracingWPerM: 30, // tracing power while running (months with mean air ≤ 5 °C)
    }),
    // Interconnecting piping: every material line's run from the plot layout (engine/plant-design.js
    // plantLayout: unit pads from published land intensities along a pipe rack), sized for velocity and a
    // pressure-drop budget, and the electricity to make its Darcy–Weisbach drop up (ΔP / (ρ·η) per kg
    // moved), priced at the plant's own levelized $/kWh and reported as energy.
    // The lines and the rack are also priced as outside-battery-limits capex (each unit's installed price
    // covers its own piping, not the runs between units): line steel (Sch 40 / standard wall, ducts in
    // 6 mm plate) fabricated and erected, and the rack's structure.
    piping: Object.freeze({
      enabled: true, frictionFactor: 0.018, fittingsAllowance: 0.5, pumpEfficiency: 0.7, liquidBarPer100m: 0.5, gasBarPer100m: 0.25, gasShareOfPPer100m: 0.02,
      pipeUsdPerKg: 10, // carbon-steel process piping, fabricated, erected, tested, insulated where needed (~$8–15/kg)
      hdpeUsdPerKg: 6, // HDPE water and brine lines, butt-fused and laid (~$4–8/kg installed)
      rackKgPerM: 200, // single-level pipe rack structure per metre (~150–300 kg/m)
      rackUsdPerKg: 5, // structural steel, fabricated and erected
    }),
    // Hydrogen compression. Recipe units that take H₂ (FT, and synthesis loops without an engineered
    // design) assume it arrives at h2BasisBar, as from a pressurized PEM stack or a pipeline; their energy
    // covers compression from there. When the electrolyzer delivers lower (the lean atmospheric design:
    // designs.units.electrolyzer.outletP_bar), the gap is priced here: multistage intercooled compression
    // (isothermal basis, 40 °C) and a compressor at a flat installed $/kW of shaft power. Engineered H₂
    // consumer designs (Haber-Bosch, synthesis, DRI shaft) price their own compression from the supply
    // pressure, so they are not priced again.
    compression: Object.freeze({
      enabled: true,
      h2SupplyBar: 30, // recipe electrolyzer (pressurized PEM) delivery pressure
      h2BasisBar: 30, // what recipe H₂ consumers assume
      isothermalEfficiency: 0.7, // multistage intercooled reciprocating, isothermal basis (as the designs)
      suctionC: 40,
      // Installed $ per kW shaft. DOE HDSAM's H₂ compressor curve gives ~$2,600/kW uninstalled at 1 MW
      // and falls with size; flat screening value, scale economies not claimed.
      compressorUsdPerKW: 2500,
    }),
    // Make-vs-buy for purchased intermediates (see planIntegration). feedProducts maps a
    // recipe's purchased feed id to the product key a captive supplier pathway makes.
    // CO₂ is made by the DAC recipe (dac-co2) once it undercuts $0.05–0.13/kg purchased CO₂.
    integration: Object.freeze({
      enabled: true,
      mode: 'cheaper', // 'cheaper': make only when it beats buying; 'always': make whenever a supplier fits
      // Levels of captive supply under one plant (a supplier may itself make one of its feeds on site).
      maxDepth: 3,
      // A byproduct made anywhere on the site feeds a neighbour that would otherwise buy that product,
      // before either touches the market.
      internalByproducts: true,
      feedProducts: Object.freeze({
        'hydrogen-feed': 'hydrogen',
        'ammonia-feed': 'ammonia',
        'methanol-feed': 'methanol',
        'float-glass': 'float-glass',
        'co2-feed': 'co2',
        // Bayer-process caustic from a chlor-alkali cell room on the same site (its chlorine and hydrogen are sold).
        'caustic-makeup': 'caustic',
        'soda-ash': 'soda-ash',
        'caustic-feed': 'caustic',
        'carbon-reductant': 'carbon',
        'carbon-feed': 'carbon',
        'titanium-tetrachloride': 'titanium-tetrachloride',
        'magnesium-metal': 'magnesium-metal',
        'chlorine-feed': 'chlorine',
        'magnesium-chloride-feed': 'magnesium',
        // The polymer chain: olefins, oxygen and the PET intermediates.
        'ethylene-feed': 'ethylene',
        'propylene-feed': 'propylene',
        'oxygen-feed': 'oxygen',
        'paraxylene-feed': 'paraxylene',
        'pta-feed': 'pta',
        'meg-feed': 'meg',
        // The module's encapsulant: acetic acid → vinyl acetate → EVA film.
        'acetic-acid-feed': 'acetic-acid',
        'vinyl-acetate-feed': 'vinyl-acetate',
        'eva-encapsulant': 'eva',
      }),
      // Products a site can also get as the coproduct of a unit it builds to sell something else:
      // product → the pathways allowed to supply it that way. The unit is sized so its coproduct covers the
      // feed, and its main product is sold (chlorine for PVC from a cell room that sells caustic).
      coproductSuppliers: Object.freeze({
        chlorine: Object.freeze(['chlor-alkali']),
      }),
    }),
    // Products that draw on the same world market (see data/markets.js notes): shares and
    // headroom are computed on the group key's demand.
    marketGroups: Object.freeze({
      'ndpr-oxide-separated': 'ndpr-oxide',
      'light-reo': 'other-reo',
    }),
    minPriceFraction: 0.05,
    // Upkeep: a recipe's variable O&M per kg is part consumables (per kg at any size) and part people.
    // 'staffed' counts the people: operators per shift = sqrt(baseTerm + solidsTerm × solids steps² +
    // stepTerm × steps) (Turton et al., Analysis, Synthesis and Design of Chemical Processes, eq. 8.3;
    // solids steps are the units of a recipe fed from rock or brine, × trains^0.25), where steps
    // are the site's converter units, each counted × sqrt(size / trainKgPerDay) above that size (so staff
    // grow with the 0.25 power of capacity, Peters & Timmerhaus), over every unit on the site
    // under one root: neighbours share a control room. × operatorsPerPosition (shift cover) × loaded wage
    // × labourMultiplier (supervision, laboratory, plant overhead, administration: Turton's 2.73 × C_OL).
    // Never more than the recipe's own allowance, so small plants are unchanged.
    // 'flat' keeps the recipe's constant per kg.
    upkeep: Object.freeze({
      model: 'staffed',
      consumablesShare: 0.3,
      baseTerm: 6.29,
      stepTerm: 0.23,
      solidsTerm: 31.7,
      trainKgPerDay: 100000,
      operatorsPerPosition: 4.5,
      operatorUsdPerYear: 60000,
      labourMultiplier: 2.73,
    }),
  });

  function merge(base, override) {
    if (override == null) return base;
    if (Array.isArray(base) || Array.isArray(override) || typeof base !== 'object' || typeof override !== 'object') {
      return override;
    }
    const out = { ...base };
    for (const [key, value] of Object.entries(override)) {
      out[key] = value !== undefined && base[key] !== null && typeof base[key] === 'object' && !Array.isArray(base[key])
        ? merge(base[key], value)
        : value;
    }
    return out;
  }

  function annuityFactor(rate, years) {
    if (!(years > 0)) return 0;
    if (!(rate > 0)) return years;
    return (1 - (1 + rate) ** -years) / rate;
  }

  function wrightExponent(learningRate) {
    if (!(learningRate > 0) || learningRate >= 1) return 0;
    return -Math.log2(1 - learningRate);
  }

  // Cost multiplier for a technology class in a given year.
  function techCostFactor(techCfg, yearIndex, companyCumRefUsd) {
    const exo = (1 - (techCfg.exogenousDeclinePerYear || 0)) ** Math.max(0, yearIndex);
    const b = wrightExponent(techCfg.learningRate);
    const seed = techCfg.seedUsd > 0 ? techCfg.seedUsd : 1;
    const learn = (1 + Math.max(0, companyCumRefUsd) / seed) ** -b;
    return Math.max(techCfg.floorFraction ?? 0, exo * learn);
  }

  // Solar electricity price ↔ PV capex. O&M is a fixed share of capex, so a $/kWh target moves
  // capex and O&M together. Quoted at the reference yield; a site's own price scales with
  // refYield / siteYield.
  function pvOmFraction(pvCfg) {
    return Number(pvCfg.fixedOmFracPerYear) || 0;
  }
  function solarLcoe(pvCfg, financeCfg, capexUsdPerKWp = pvCfg.capexUsdPerKWp, yieldKWhPerKWpYear = pvCfg.lcoeRefYieldKWhPerKWpYear) {
    const crf = 1 / annuityFactor(financeCfg.discountRate, pvCfg.lifeYears);
    return (capexUsdPerKWp * (crf + pvOmFraction(pvCfg))) / yieldKWhPerKWpYear;
  }
  function pvCapexFromLcoe(usdPerKWh, pvCfg, financeCfg) {
    const crf = 1 / annuityFactor(financeCfg.discountRate, pvCfg.lifeYears);
    return (usdPerKWh * pvCfg.lcoeRefYieldKWhPerKWpYear) / (crf + pvOmFraction(pvCfg));
  }

  function pvCapexUsdPerKWp(pvCfg, yearIndex) {
    const exo = pvCfg.capexUsdPerKWp * (1 - (pvCfg.exogenousDeclinePerYear || 0)) ** Math.max(0, yearIndex);
    return Math.max(pvCfg.floorUsdPerKWp || 0, exo);
  }

  // A site's solar price as a multiple of the scenario's world-average price (DEFAULTS.pv.regional): its
  // country's 2025 price, else its region's, over the world average. 1 for a designed array, which
  // prices itself from its parts, and with regional prices off.
  function pvSiteFactor(pvCfg, site) {
    const usd = siteMarketUsdPerKWp(pvCfg, site);
    return usd ? usd / pvCfg.regional.worldUsdPerKWp : 1;
  }
  // A site's 2025 market price of solar (USD/kWp): its country's, else its region's; null where neither
  // is known, for a designed array, and with regional prices off.
  function siteMarketUsdPerKWp(pvCfg, site) {
    const r = pvCfg?.regional;
    if (!pvCfg?.regionalPrices || pvCfg.array || !(r?.worldUsdPerKWp > 0) || !site) return null;
    const usd = r.byCountry?.[site.country] ?? r.byRegion?.[r.regionOf?.[site.country]];
    return usd > 0 ? usd : null;
  }
  // A site's solar upkeep per year as a share of its solar capital: IRENA's all-in upkeep for the site's
  // group (OECD or not) over the site's own 2025 price; the scenario's share where the site has no price.
  function pvSiteOmFraction(pvCfg, site) {
    const usd = siteMarketUsdPerKWp(pvCfg, site);
    const om = pvCfg?.regional?.upkeepUsdPerKWpYear;
    if (!usd || !om) return pvOmFraction(pvCfg);
    return (pvCfg.regional.oecd?.includes(site.country) ? om.oecd : om.other) / usd;
  }
  // This year's PV price at a site: the year's price × the site's factor, no dearer than the
  // idiot-index squeeze allows.
  function sitePvUsdPerKWp(ctx, site) {
    const f = pvSiteFactor(ctx.cfg.pv, site);
    return f === 1 ? ctx.pvUsdPerKWp : squashUsd(ctx.cfg, 'pv', ctx.pvUsdPerKWp * f, ctx.floors);
  }

  function scaleFactor(scaleCfg, sizeKgPerDay, refKgPerDay) {
    if (!(sizeKgPerDay > 0) || !(refKgPerDay > 0)) return 1;
    const f = (sizeKgPerDay / refKgPerDay) ** ((scaleCfg.exponent ?? 1) - 1);
    return Math.max(scaleCfg.floorFactor ?? 0, Math.min(1, f));
  }

  // Scale factor per cost class. A recipe unit whose plant cost was quoted for a plant of known size
  // (flowsheet node capexRefKgPerDay, in kg/day of the product) follows the scale law from that size, so
  // a smaller plant costs more per unit than the quote and a larger one less; the class's other capex
  // follows it from the recipe's reference size (sf). Designed units are priced by their designs.
  function classScaleFactors(pathway, cfg, sizeKgPerDay, perKgDay, sf) {
    const out = {};
    const designed = cfg.designs?.units || {};
    const e = cfg.scale.exponent ?? 1;
    const anchored = {};
    for (const n of pathway.flowsheet?.nodes || []) {
      const usd = Number(n.capexUsdPerKgDay);
      const ref = Number(n.capexRefKgPerDay);
      if (n.kind !== 'converter' || !(usd > 0) || !(ref > 0) || Number(designed[n.unit]?.capexFactor) > 0) continue;
      const cls = Utilization.UNIT_TECH[n.unit] || 'process';
      const f = Math.max(cfg.scale.floorFactor ?? 0, (sizeKgPerDay / ref) ** (e - 1));
      const a = anchored[cls] || (anchored[cls] = { usd: 0, scaled: 0 });
      a.usd += usd;
      a.scaled += usd * f;
    }
    for (const [cls, a] of Object.entries(anchored)) {
      const total = Number(perKgDay[cls]) || 0;
      if (total > 0) out[cls] = (Math.max(0, total - a.usd) * sf + a.scaled) / total;
    }
    return out;
  }

  // Upkeep (DEFAULTS.upkeep): the share of a recipe's variable O&M that is consumables; the rest is people.
  function upkeepConsumablesShare(cfg) {
    return cfg.upkeep?.model === 'staffed' ? Math.min(1, Math.max(0, Number(cfg.upkeep.consumablesShare) || 0)) : 1;
  }
  // A plant's own units at their staffing weight: each converter × sqrt(size / one train) above a train,
  // with size counted on everything the plant ships (so one hub counts the same under any of its
  // products); units of a recipe fed from rock or brine also count as solids steps, × trains^0.25.
  function upkeepSteps(pathway, cfg, sizeKgPerDay) {
    const ownSteps = (pathway.flowsheet?.nodes || []).filter(node => node.kind === 'converter').length || 1;
    const shippedKgPerDay = sizeKgPerDay * (1 + (pathway.coproducts || []).reduce((t, co) => t + (Number(co.kgPerKg) || 0), 0));
    const trains = Math.max(1, shippedKgPerDay / (Number(cfg.upkeep?.trainKgPerDay) || Infinity));
    const solids = (pathway.feeds || []).some(feed => feed.origin === 'crust' || feed.origin === 'brine');
    return { steps: ownSteps * Math.sqrt(trains), solidsSteps: solids ? ownSteps * trains ** 0.25 : 0 };
  }
  // A site crew's yearly cost over its steps (Turton eq. 8.3; see DEFAULTS.upkeep).
  function crewUsdPerYear(k, steps, solidsSteps) {
    const operatorsPerShift = Math.sqrt(k.baseTerm + k.solidsTerm * solidsSteps ** 2 + k.stepTerm * steps);
    return { operatorsPerShift, usd: operatorsPerShift * k.operatorsPerPosition * k.operatorUsdPerYear * k.labourMultiplier };
  }

  // Each kind of capital's yearly charge per $ as evaluatePlant charges it (the annuity over the plant
  // life, plus the kind's own upkeep and, for a store that wears out sooner, its replacement reserve),
  // relative to solar's: the weights under which the plant design minimises the yearly cost per unit of
  // output (Utilization.designPlant costs.weights).
  function designWeights(pathway, cfg, util, pvOmFrac = pvOmFraction(cfg.pv)) {
    const life = Math.max(1, Math.min(Number(pathway.assetLifeYears) || cfg.pv.lifeYears, cfg.pv.lifeYears));
    const crf = 1 / Math.max(annuityFactor(cfg.finance.discountRate, life), 1e-12);
    const solar = crf + pvOmFrac;
    const store = s => crf + (Number(s?.fixedOmFrac) || 0) + Math.max(0, 1 / Math.max(1, Number(s?.lifeYears) || life) - 1 / life);
    return {
      equipment: (crf + (Number(pathway.fixedOmFracPerYear) || 0)) / solar,
      battery: store(util.battery) / solar,
      thermal: store(util.thermal) / solar,
      buffer: crf / solar,
    };
  }
  // The plant design trades storage and oversizing against output (Utilization.designPlant). A crew paid by
  // the year does not shrink when the plant makes less, so it rides on that output too (when the operators
  // cost less than the recipes' allowance; above it the crew is the allowance, per kg). Captive suppliers do
  // not: they are scaled to what the plant uses (evaluatePlant).
  // Returned as capex at the yearly charge per $ of capex (capital recovery + PV upkeep), so the design can
  // add it to the capex it divides by output.
  function designFixedUsd(pathway, cfg, sizeKgPerDay, integration, variableOmDelta, pvOmFrac = pvOmFraction(cfg.pv)) {
    if (cfg.upkeep?.model !== 'staffed') return 0;
    let { steps, solidsSteps } = upkeepSteps(pathway, cfg, sizeKgPerDay);
    let allowanceUsd = sizeKgPerDay * 365 * Math.max(0, (Number(pathway.variableOmUsdPerKg) || 0) + variableOmDelta) * (1 - upkeepConsumablesShare(cfg));
    for (const { unit } of integration) {
      steps += unit.upkeep.steps;
      solidsSteps += unit.upkeep.solidsSteps;
      allowanceUsd += unit.upkeep.allowanceUsd;
    }
    const crew = crewUsdPerYear(cfg.upkeep, steps, solidsSteps).usd;
    if (!(crew < allowanceUsd)) return 0;
    const life = Math.max(1, Math.min(Number(pathway.assetLifeYears) || cfg.pv.lifeYears, cfg.pv.lifeYears));
    return crew / (1 / Math.max(annuityFactor(cfg.finance.discountRate, life), 1e-12) + pvOmFrac);
  }

  // A site's solar ceiling (kWp): its suitable land × build.landUseShare at pv.landHaPerKWp, and at
  // most build.maxPvGWpPerSite when set. Sites without land data have only the flat cap.
  function sitePvCapKWp(site, cfg) {
    const share = Number(cfg.build.landUseShare);
    const land = site?.suitableLandKm2 > 0 && share > 0
      ? (site.suitableLandKm2 * share * 100) / cfg.pv.landHaPerKWp
      : Infinity;
    const flat = Number(cfg.build.maxPvGWpPerSite) > 0 ? cfg.build.maxPvGWpPerSite * 1e6 : Infinity;
    return Math.min(land, flat);
  }

  function marketDemandT(market, year) {
    if (!market) return Infinity;
    const base = Number(market.worldDemandTPerYear);
    if (!(base > 0)) return Infinity;
    const g = Number(market.growthPerYear) || 0;
    return base * (1 + g) ** (year - (Number(market.demandYear) || year));
  }

  // A market with a price ladder sells at the tier of its marginal buyer: the tier the company's
  // share has reached, highest-paying buyers first. Otherwise the price falls linearly with share.
  function ladderPrice(ladder, share) {
    let cum = 0;
    for (const tier of ladder) {
      cum += tier.share;
      if (share < cum - 1e-12) return tier.usdPerKg;
    }
    return ladder[ladder.length - 1].usdPerKg;
  }
  // A regional ladder (tiers with `countries`; the tier without is everywhere else) is for a material that
  // sells near where it is made: a plant gets its own region's price, whatever the company sells elsewhere,
  // falling with the company's share of that region as an unladdered market's does, until its sales reach
  // the region's whole demand; past that, the lowest tier's price.
  function regionalTier(ladder, country) {
    if (!country || !ladder?.some(t => t.countries)) return null;
    return ladder.find(t => t.countries?.includes(country)) || ladder.find(t => !t.countries) || ladder[ladder.length - 1];
  }
  function realizedPrice(cfg, market, fallbackUsdPerKg, share, country) {
    const tier = regionalTier(market?.priceLadder, country);
    if (tier) {
      // Inside its region the price gives way as in an unladdered market, with the region as the market.
      const inTier = Math.max(0, share) / tier.share;
      if (inTier >= 1 - 1e-12) return Math.min(...market.priceLadder.map(t => t.usdPerKg));
      return tier.usdPerKg * Math.max(cfg.minPriceFraction, 1 - (Number(market.priceElasticity) || 0) * inTier);
    }
    if (market?.priceLadder?.length) return ladderPrice(market.priceLadder, Math.max(0, share));
    const p0 = market && Number(market.priceUsdPerKg) > 0 ? Number(market.priceUsdPerKg) : Number(fallbackUsdPerKg) || 0;
    const elasticity = market ? Number(market.priceElasticity) || 0 : 0;
    return p0 * Math.max(cfg.minPriceFraction, 1 - elasticity * Math.max(0, share));
  }

  // ---------------------------------------------------------------------------
  // Sites and pathway/site compatibility

  // Build site rows from the repo's preset catalog + frozen PVGIS yields.
  // deps: { sitePresets, pvgisSites, landPriceAt?(lat, lon) → { usdPerHa } | number }
  function buildSites(deps = {}) {
    const presets = deps.sitePresets || [];
    const pvgis = deps.pvgisSites;
    const sites = [];
    for (const preset of presets) {
      const solar = pvgis?.frozenSolarFor?.(preset);
      const pvKWhPerKWpDay = Number(solar?.dailyPVKWhPerKWp);
      if (!(pvKWhPerKWpDay > 0)) continue;
      let landUsdPerHa = null;
      if (typeof deps.landPriceAt === 'function') {
        try {
          const land = deps.landPriceAt(preset.latitude, preset.longitude);
          const value = typeof land === 'number' ? land : Number(land?.usdPerHa);
          if (value > 0) landUsdPerHa = value;
        } catch {
          landUsdPerHa = null;
        }
      }
      sites.push({
        id: preset.id,
        name: preset.name,
        region: preset.region || null,
        latitude: preset.latitude,
        longitude: preset.longitude,
        kind: preset.kind || null,
        coastal: Boolean(preset.assayId),
        seawaterAssayId: preset.assayId || null,
        brineAssayId: preset.brineAssayId || null,
        pvKWhPerKWpDay,
        pvSource: solar?.source || null,
        landUsdPerHa,
        capexMultiplier: 1,
      });
    }
    return sites;
  }

  function feedOrigins(pathway) {
    return new Set((pathway.feeds || []).map(feed => feed.origin));
  }

  function siteAllowsPathway(site, pathway, sitesById) {
    const origins = feedOrigins(pathway);
    if (origins.has('brine')) {
      // Brine recipes are assay-specific: only sites sharing the reference site's brine.
      if (site.id === pathway.refSiteId) return true;
      const ref = sitesById.get(pathway.refSiteId);
      return Boolean(ref?.brineAssayId && site.brineAssayId === ref.brineAssayId);
    }
    // Seawater recipes need a coast. Inland sites host the rest and pay overland freight to a port
    // (logistics.inlandUsdPerTKm × site.portDistanceKm) on what they sell and buy.
    if (origins.has('ocean') && !site.coastal) return false;
    return true;
  }

  // ---------------------------------------------------------------------------
  // Plant economics

  // Recipe capex per kg/day by class, with designed units re-priced from their flowsheet share.
  // out.designed[cls] = { usd, nodes: [{ usd, floorUsd, scaleExponent }] }: each designed unit's own
  // capex in that class, its raw-materials floor (designs.units.<unit>.materialsFactor × recipe capex;
  // null = not squeezed) so the class-wide idiot-index cap does not squeeze a design a second time,
  // and its own scale law (see evaluatePlant).
  function capexByTech(pathway, cfg) {
    const out = { designed: null };
    for (const cls of TECH_CLASSES) out[cls] = Number(pathway.capexByTechUsdPerKgDay?.[cls]) || 0;
    const units = cfg.designs?.units;
    if (units && pathway.flowsheet?.nodes) {
      for (const node of pathway.flowsheet.nodes) {
        const d = units[node.unit];
        const factor = Number(d?.capexFactor);
        if (node.kind !== 'converter' || !(factor > 0)) continue;
        const cls = Utilization.UNIT_TECH[node.unit] || 'process';
        const recipe = Number(node.capexUsdPerKgDay) || 0;
        out[cls] = Math.max(0, out[cls] + recipe * (factor - 1));
        out.designed = out.designed || {};
        const slot = out.designed[cls] || (out.designed[cls] = { usd: 0, nodes: [] });
        slot.usd += recipe * factor;
        slot.nodes.push({
          nodeId: node.id,
          usd: recipe * factor,
          floorUsd: Number(d.materialsFactor) > 0 ? recipe * d.materialsFactor : null,
          scaleExponent: Number(d.scaleExponent) > 0 ? Math.min(1, Math.max(0.2, Number(d.scaleExponent))) : null,
          refMultiple: Number(d.refMultiple) > 0 ? Number(d.refMultiple) : null,
        });
      }
    }
    return out;
  }

  // Designed units can scale the recipe's consumables feed (e.g. DAC sorbent makeup) and their own
  // share of variable O&M (flowsheet node.variableOmUsdPerKg).
  function designedOpex(pathway, cfg) {
    const designUnits = cfg.designs?.units || {};
    let consumablesFactor = 1;
    let variableOmDelta = 0;
    const feedFactors = {};
    for (const node of pathway.flowsheet?.nodes || []) {
      const d = designUnits[node.unit];
      if (!d || node.kind !== 'converter') continue;
      if (Number(d.consumablesFactor) >= 0) consumablesFactor *= Number(d.consumablesFactor);
      for (const [id, f] of Object.entries(d.feedFactors || {})) if (Number(f) >= 0) feedFactors[id] = (feedFactors[id] ?? 1) * Number(f);
      if (Number(d.variableOmFactor) >= 0) variableOmDelta += (Number(node.variableOmUsdPerKg) || 0) * (Number(d.variableOmFactor) - 1);
    }
    // Multiplier on a feed's kg per kg (designs.units.<unit>.feedFactors, consumablesFactor).
    const feedFactor = id => (feedFactors[id] ?? 1) * (id === 'consumables' ? consumablesFactor : 1);
    return { variableOmDelta, feedFactor };
  }

  // A designed unit that needs more of an input per kg of product than its recipe
  // (designs.units.<unit>.inputFactors: { <substance>: factor }, e.g. a Fischer–Tropsch loop's real carbon
  // efficiency: { H2: 1.03, CO2: 1.02 }) scales that input's supply chain: a bought feed's kg per kg, or
  // the unit that makes it (an electrolyzer: its capex, kWh, variable O&M, its own feeds such as the
  // seawater behind its RO, and its co-products such as O₂), and so on upstream. The extra input leaves
  // the designed unit as a purge to flare (a waste sink), so every unit still balances. Returns the
  // pathway unchanged when no designed unit asks for more (memoized per pathway and design set).
  const designedPathwayCache = new WeakMap();
  function designedPathway(pathway, cfg) {
    const units = cfg.designs?.units;
    const fs = pathway?.flowsheet;
    if (!units || !fs?.nodes?.length) return pathway;
    let byUnits = designedPathwayCache.get(pathway);
    if (!byUnits) designedPathwayCache.set(pathway, byUnits = new WeakMap());
    if (byUnits.has(units)) return byUnits.get(units);
    const moves = d => Object.values(d?.inputFactors || {}).some(f => Number(f) > 0 && Math.abs(Number(f) - 1) > 1e-12)
      || (d?.coproductOutputs || []).some(c => Number(c.kgPerKg) > 0);
    const wanted = fs.nodes.filter(n => n.kind === 'converter' && moves(units[n.unit]));
    if (!wanted.length) {
      byUnits.set(units, pathway);
      return pathway;
    }

    const nodes = fs.nodes.map(n => ({ ...n }));
    const edges = fs.edges.map(e => ({ ...e, substances: e.substances ? e.substances.map(([k, v]) => [k, v]) : e.substances }));
    const byId = new Map(nodes.map(n => [n.id, n]));
    const feeds = (pathway.feeds || []).map(f => ({ ...f }));
    const coproducts = (pathway.coproducts || []).map(c => ({ ...c }));
    const capexByTech = { ...(pathway.capexByTechUsdPerKgDay || {}) };
    let electricity = Number(pathway.electricityKWhPerKg) || 0;
    let variableOm = Number(pathway.variableOmUsdPerKg) || 0;
    const mass = e => (e.substances || []).reduce((t, [, v]) => t + v, 0);
    const scaleEdge = (e, f) => {
      if (e.substances) e.substances = e.substances.map(([k, v]) => [k, v * f]);
      if (Number.isFinite(e.kgPerKg)) e.kgPerKg *= f;
      if (Number.isFinite(e.kWhPerKg)) e.kWhPerKg *= f;
    };
    const amountOf = (e, sub) => (e.substances || []).filter(([k]) => k === sub).reduce((t, [, v]) => t + v, 0);
    // Add `delta` kg per kg to material edge e (its whole mix scales) and supply it from upstream.
    const supply = (e, delta, depth = 0) => {
      const before = mass(e);
      if (!(before > 0) || !(Math.abs(delta) > 0) || depth > 8) return;
      const g = 1 + delta / before;
      const main = (e.substances || []).slice().sort((a, b) => b[1] - a[1])[0]?.[0];
      // What u sends its consumers of that substance (by-product streams to sinks are not demand).
      const u = byId.get(e.from);
      const toConsumers = u ? edges.filter(x => x.from === u.id && x.kind === 'material' && byId.get(x.to)?.kind !== 'sink')
        .reduce((t, x) => t + amountOf(x, main), 0) : 0;
      const extra = amountOf(e, main) * (g - 1);
      const sourceOut = u?.kind === 'source' ? edges.filter(x => x.from === u.id && x.kind === 'material').reduce((t, x) => t + mass(x), 0) : 0;
      scaleEdge(e, g);
      if (!u) return;
      if (u.kind === 'source') {
        // The feed grows by this line's share of what the source sends.
        const feed = feeds.find(f => f.id === u.id || f.id === u.sourcePreset);
        if (feed && sourceOut > 0) feed.kgPerKg *= 1 + delta / sourceOut;
        return;
      }
      if (u.kind !== 'converter' || !(toConsumers > 0)) return;
      // u makes that much more of the substance: every one of its flows, and its size, grow with it.
      const outs = edges.filter(x => x.from === u.id && x.kind === 'material' && x !== e);
      const su = 1 + extra / toConsumers;
      const was = { capex: Number(u.capexUsdPerKgDay) || 0, kWh: Number(u.kWhPerKg) || 0, vom: Number(u.variableOmUsdPerKg) || 0 };
      for (const k of ['capexUsdPerKgDay', 'kWhPerKg', 'variableOmUsdPerKg']) if (Number(u[k]) > 0) u[k] = Number(u[k]) * su;
      const cls = Utilization.UNIT_TECH[u.unit] || 'process';
      capexByTech[cls] = (capexByTech[cls] || 0) + was.capex * (su - 1);
      const addedKWh = was.kWh * (su - 1);
      electricity += addedKWh;
      variableOm += was.vom * (su - 1);
      // Its other outputs, and what they feed: a co-product sale grows with it.
      for (const x of outs) {
        const sink = byId.get(x.to);
        const old = mass(x);
        scaleEdge(x, su);
        if (sink?.kind === 'sink' && sink.disposition === 'coproduct') {
          const c = coproducts.find(cp => Math.abs(cp.kgPerKg - old) <= 0.02 * old);
          if (c) c.kgPerKg *= su;
        }
      }
      // Its power, and its inputs, upstream.
      for (const x of edges.filter(y => y.to === u.id)) {
        if (x.kind === 'electricity') {
          scaleEdge(x, su);
          const bus = edges.find(y => y.kind === 'electricity' && y.to === x.from && Number.isFinite(y.kWhPerKg));
          if (bus) bus.kWhPerKg += addedKWh;
        } else if (x.kind === 'material') supply(x, mass(x) * (su - 1), depth + 1);
      }
    };
    for (const n of wanted) {
      const d = units[n.unit];
      const factors = d.inputFactors || {};
      const extraIn = []; // [substance, kg per kg]
      for (const e of edges.filter(x => x.to === n.id && x.kind === 'material')) {
        const main = (e.substances || []).slice().sort((a, b) => b[1] - a[1])[0];
        const f = Number(factors[main?.[0]]);
        if (!(f > 0) || Math.abs(f - 1) < 1e-12) continue;
        const delta = mass(e) * (f - 1);
        supply(e, delta);
        extraIn.push([main[0], delta]);
      }
      // Outputs that grow with the unit (outputFactors, by dominant substance), and co-products it adds
      // (coproductOutputs: a sold stream, e.g. FT naphtha beside the diesel).
      let extraOut = 0;
      for (const e of edges.filter(x => x.from === n.id && x.kind === 'material')) {
        const main = (e.substances || []).slice().sort((a, b) => b[1] - a[1])[0];
        const f = Number(d.outputFactors?.[main?.[0]]);
        if (!(f > 0) || Math.abs(f - 1) < 1e-12) continue;
        extraOut += mass(e) * (f - 1);
        scaleEdge(e, f);
      }
      for (const c of d.coproductOutputs || []) {
        const kg = Number(c.kgPerKg);
        if (!(kg > 0)) continue;
        const id = `${n.id}-${c.id}`;
        nodes.push({ id, unit: 'material-sink', kind: 'sink', label: c.label || c.id, disposition: 'coproduct' });
        edges.push({ from: n.id, to: id, kind: 'material', kgPerKg: kg, substances: [[c.substance || c.id, kg]], phase: c.phase || 'liquid', T_C: 40, P_bar: 1 });
        coproducts.push({ id: c.id, product: c.product || null, kgPerKg: kg, usdPerKg: Number(c.usdPerKg) || 0 });
        extraOut += kg;
      }
      // What the extra input does not leave as product, water or co-product goes to flare, in the
      // proportions it came in.
      const inKg = extraIn.reduce((t, [, kg]) => t + kg, 0);
      const purgeKg = inKg - extraOut;
      if (!(purgeKg > 1e-12) || !(inKg > 0)) continue;
      const purge = extraIn.filter(([, kg]) => kg > 0).map(([sub, kg]) => [sub, kg * purgeKg / inKg]);
      const id = `${n.id}-purge`;
      nodes.push({ id, unit: 'material-sink', kind: 'sink', label: `${n.label || n.unit} purge to flare`, disposition: 'waste' });
      // Straight to the flare at the unit's temperature: nothing cools a purge.
      const unitT = PlantDesign?.temperatureOf && PlantDesign?.typeOf ? PlantDesign.temperatureOf(PlantDesign.typeOf(n.unit).T) : null;
      edges.push({ from: n.id, to: id, kind: 'material', kgPerKg: purgeKg, substances: purge, phase: 'gas', T_C: unitT ?? 40, P_bar: 1.05 });
    }
    const out = {
      ...pathway,
      electricityKWhPerKg: electricity,
      variableOmUsdPerKg: variableOm,
      feeds,
      coproducts,
      capexByTechUsdPerKgDay: capexByTech,
      flowsheet: { ...fs, nodes, edges },
    };
    byUnits.set(units, out);
    return out;
  }

  // ---- Supply pressure. A designed H₂ or CO₂ consumer (Haber-Bosch, synthesis, DRI, Fischer–Tropsch)
  // compresses its feed from whatever pressure it arrives at, but its override is one set of factors for
  // every recipe, computed at one supply pressure (its h2SupplyBar / co2SupplyBar). withSupplyCurves()
  // records the factors across a ladder of supply pressures (supplyCurves: { H2: { refBar, points:
  // [[bar, capexFactor, energyFactor]] } }), and asBuiltPathway() reads them at the pressure the input
  // really has in each plant: on-site from an electrolyzer at that design's outlet (the recipe PEM: 30
  // bar), bought at its delivery pressure (H₂ 30 bar, CO₂ 15 bar), made in-house at the captive
  // supplier's outlet (DAC CO₂ ~1 bar). Plain data, so the config still crosses to the worker.
  const SUPPLY_LADDER_BAR = Object.freeze([1.05, 2, 4, 8, 15, 30, 60]);
  function withSupplyCurves(design, params, keys) {
    const base = design.simulatorOverride(params);
    for (const [substance, key] of Object.entries(keys || {})) {
      if (!key || !(key in (design.DEFAULTS || {}))) continue;
      const refBar = Number(params[key] ?? design.DEFAULTS[key]);
      const at = SUPPLY_LADDER_BAR.map(bar => [bar, design.simulatorOverride({ ...params, [key]: bar })]);
      for (const unit of Object.keys(base)) {
        const points = at.map(([bar, o]) => [bar, o[unit].capexFactor, o[unit].energyFactor]);
        const moves = points.some(([, c, e]) => Math.abs(c - points[0][1]) > 1e-9 * c || Math.abs(e - points[0][2]) > 1e-9 * e);
        if (!moves) continue;
        base[unit].supplyCurves = { ...(base[unit].supplyCurves || {}), [substance]: { refBar, points } };
      }
    }
    return base;
  }
  // Factors at a supply pressure: linear in ln(bar), held flat beyond the ladder.
  function curveAt(points, bar) {
    const x = Math.log(bar);
    if (x <= Math.log(points[0][0])) return [points[0][1], points[0][2]];
    for (let i = 1; i < points.length; i += 1) {
      const [b1, c1, e1] = points[i];
      if (x <= Math.log(b1)) {
        const [b0, c0, e0] = points[i - 1];
        const t = (x - Math.log(b0)) / (Math.log(b1) - Math.log(b0));
        return [c0 + (c1 - c0) * t, e0 + (e1 - e0) * t];
      }
    }
    const last = points[points.length - 1];
    return [last[1], last[2]];
  }
  const mainOf = e => (e.substances || []).slice().sort((a, b) => b[1] - a[1])[0]?.[0];
  // Captive suppliers by pathway id, for the pressure they deliver at.
  const supplierMaps = new WeakMap();
  function supplierLookup(suppliers) {
    if (!suppliers) return new Map();
    if (!supplierMaps.has(suppliers)) supplierMaps.set(suppliers, new Map([...suppliers.values()].flat().map(p => [p.id, p])));
    return supplierMaps.get(suppliers);
  }
  // The pressure an input edge's substance arrives at in this plant.
  function supplyBarOf(fs, edge, cfg, integration, supplierById) {
    const units = cfg.designs?.units || {};
    const electrolyzerBar = bar => Number(units.electrolyzer?.outletP_bar) || bar;
    const from = fs.nodes.find(n => n.id === edge.from);
    if (from?.unit === 'electrolyzer') return electrolyzerBar(Number(edge.P_bar) || cfg.compression.h2SupplyBar);
    if (from?.kind === 'source') {
      const item = (integration || []).find(i => i.feedId === from.id || i.feedId === from.sourcePreset);
      const supplier = item && supplierById.get(item.supplierId);
      if (supplier?.flowsheet) {
        // The supplier's product line, from the unit that makes it.
        const sub = mainOf(edge);
        const sinkIds = new Set(supplier.flowsheet.nodes.filter(n => n.kind === 'sink' && n.disposition === 'product').map(n => n.id));
        const out = supplier.flowsheet.edges.find(e => sinkIds.has(e.to) && mainOf(e) === sub);
        if (out) {
          const maker = supplier.flowsheet.nodes.find(n => n.id === out.from);
          return maker?.unit === 'electrolyzer' ? electrolyzerBar(Number(out.P_bar) || 30) : Number(out.P_bar) || 1;
        }
      }
    }
    return Number(edge.P_bar) || 1;
  }
  // The designed pathway with each supply-sensitive designed unit's capex and kWh re-read at the pressure
  // its H₂ and CO₂ really arrive at (memoized per designed pathway and pressure set).
  const asBuiltCache = new WeakMap();
  function asBuiltPathway(recipePathway, cfg, integration, supplierById = new Map()) {
    const designed = designedPathway(recipePathway, cfg);
    const units = cfg.designs?.units;
    const fs = designed?.flowsheet;
    if (!units || !fs?.nodes?.length) return designed;
    const changes = [];
    for (const n of fs.nodes) {
      const curves = n.kind === 'converter' ? units[n.unit]?.supplyCurves : null;
      if (!curves) continue;
      const d = units[n.unit];
      let cf = d.capexFactor;
      let ef = d.energyFactor;
      const bars = {};
      for (const [sub, c] of Object.entries(curves)) {
        const edge = fs.edges.find(e => e.to === n.id && e.kind === 'material' && mainOf(e) === sub);
        if (!edge) continue;
        const bar = supplyBarOf(fs, edge, cfg, integration, supplierById);
        bars[sub] = bar;
        if (Math.abs(Math.log(bar / c.refBar)) < 1e-9) continue;
        const [ca, ea] = curveAt(c.points, bar);
        const [cr, er] = curveAt(c.points, c.refBar);
        cf += ca - cr;
        ef += ea - er;
      }
      const capexRatio = d.capexFactor > 0 ? Math.max(0, cf) / d.capexFactor : 1;
      const energyRatio = d.energyFactor > 0 ? Math.max(0, ef) / d.energyFactor : 1;
      if (Math.abs(capexRatio - 1) > 1e-12 || Math.abs(energyRatio - 1) > 1e-12) changes.push({ id: n.id, unit: n.unit, capexRatio, energyRatio, bars });
    }
    if (!changes.length) return designed;
    const key = changes.map(c => `${c.id}:${c.capexRatio}:${c.energyRatio}`).join('|');
    let byKey = asBuiltCache.get(designed);
    if (!byKey) asBuiltCache.set(designed, byKey = new Map());
    if (byKey.has(key)) return byKey.get(key);
    const nodes = fs.nodes.map(n => ({ ...n }));
    const capexByTech = { ...(designed.capexByTechUsdPerKgDay || {}) };
    let electricity = Number(designed.electricityKWhPerKg) || 0;
    const supplyBars = {};
    for (const c of changes) {
      const n = nodes.find(x => x.id === c.id);
      const cls = Utilization.UNIT_TECH[n.unit] || 'process';
      const capex = Number(n.capexUsdPerKgDay) || 0;
      const kWh = Number(n.kWhPerKg) || 0;
      n.capexUsdPerKgDay = capex * c.capexRatio;
      n.kWhPerKg = kWh * c.energyRatio;
      capexByTech[cls] = (capexByTech[cls] || 0) + capex * (c.capexRatio - 1);
      electricity += kWh * (c.energyRatio - 1);
      supplyBars[c.id] = c.bars;
    }
    const out = { ...designed, electricityKWhPerKg: electricity, capexByTechUsdPerKgDay: capexByTech, supplyBars, flowsheet: { ...fs, nodes } };
    byKey.set(key, out);
    return out;
  }

  // Utilization config with designed units' energy factors folded into unitEnergyScale (memoized).
  const utilCache = new WeakMap();
  function utilFor(cfg) {
    if (utilCache.has(cfg)) return utilCache.get(cfg);
    const base = cfg.utilization || Utilization.DEFAULTS;
    const energy = {};
    for (const [unit, d] of Object.entries(cfg.designs?.units || {})) {
      if (Number(d?.energyFactor) > 0) energy[unit] = d.energyFactor;
    }
    // A designed solar array (pv.array, from engine/designs/solar-array.js) sets every site's typical days.
    const array = cfg.pv?.array || null;
    const util = Utilization.mergeCfg(Object.keys(energy).length || array
      ? { ...base, unitEnergyScale: { ...(base.unitEnergyScale || {}), ...energy }, ...(array ? { array } : {}) }
      : base);
    utilCache.set(cfg, util);
    return util;
  }

  // ---------------------------------------------------------------------------
  // Vertical integration (make vs buy)
  //
  // A plant that buys an intermediate (H₂, NH₃, methanol, glass, …) can instead get it from a
  // captive supplier unit built at the same site — another pathway whose product is that
  // intermediate. The supplier's capex, PV, land, opex and its own coproduct sales (e.g.
  // electrolyzer O₂) join the plant; the feed purchase disappears; the intermediate never
  // touches the market. The plant integrates a feed only when the supplier's levelized cost
  // (net of its coproducts) beats the purchase price + freight that year, so integration
  // switches on as PV and electrolyzers get cheaper. A supplier may itself make one of its feeds on
  // site, down to integration.maxDepth levels; a pathway never supplies itself, directly or through
  // a chain. Byproducts made anywhere on the site feed neighbours that would otherwise buy that
  // product (netInternalByproducts).

  // Dominant stored substance of an intermediate product, for buffer costing.
  const PRODUCT_SUBSTANCE = Object.freeze({ hydrogen: 'H2', ammonia: 'NH3', methanol: 'CH3OH' });

  function captiveSuppliers(cfg, pathways) {
    const byProduct = new Map();
    if (!cfg.integration?.enabled) return byProduct;
    for (const pathway of pathways) {
      if (!(cfg.integration.maxDepth > 1) && (pathway.feeds || []).some(feed => feed.origin === 'intermediate' && feed.purchased)) continue;
      if (!byProduct.has(pathway.product)) byProduct.set(pathway.product, []);
      byProduct.get(pathway.product).push(pathway);
    }
    return byProduct;
  }

  function planIntegration(pathway, site, sizeKgPerDay, ctx) {
    const plan = [];
    const feedProducts = ctx.cfg.integration?.feedProducts || {};
    const depth = ctx.integrationDepth || 0;
    if (!ctx.suppliers?.size || depth >= (ctx.cfg.integration.maxDepth ?? 1)) return plan;
    const chain = [...(ctx.integrationChain || []), pathway.id];
    const unitCtx = { ...ctx, integrationDepth: depth + 1, integrationChain: chain, sellsProduct: false };
    const coproductSuppliers = ctx.cfg.integration?.coproductSuppliers || {};
    // The plant's own byproducts come first: a supplier makes only what they leave short.
    // The byproducts of the plants above come first too (a snapshot: the netting in evaluatePlant does
    // the accounting, so a stream promised to two units is used once and the other buys).
    const own = new Map([...(ctx.byproductPool || [])].map(([product, v]) => [product, { ...v }]));
    if (ctx.cfg.integration.internalByproducts) {
      for (const co of pathway.coproducts || []) {
        const kg = (Number(co.kgPerKg) || 0) * sizeKgPerDay;
        if (!co.product || !(kg > 0)) continue;
        const had = own.get(co.product);
        own.set(co.product, { kg: kg + (had?.kg || 0), usdPerKg: ctx.priceFor(co.product, co.usdPerKg, kg * 365) });
      }
    }
    unitCtx.byproductPool = own;
    // A designed unit's feedFactors scale (or remove) a feed: the captive supplier makes what is needed.
    const { feedFactor } = designedOpex(pathway, ctx.cfg);
    for (const feed of pathway.feeds || []) {
      if (!feed.purchased || feed.origin !== 'intermediate') continue;
      const product = feedProducts[feed.id];
      const candidates = product ? ctx.suppliers.get(product) || [] : [];
      const needKgPerDay = (Number(feed.kgPerKg) || 0) * feedFactor(feed.id) * sizeKgPerDay;
      const buyUsdPerKg = (Number(feed.usdPerKg) || 0) + (Number(feed.freightUsdPerKg) || 0);
      const always = ctx.cfg.integration.mode === 'always' || ctx.cfg.build.infiniteSourcesOnly;
      // (Sold instead when the market pays more than the feed costs delivered: netInternal's rule.)
      const mine = own.get(product);
      const fromOwn = mine && (mine.usdPerKg <= buyUsdPerKg || ctx.cfg.build.infiniteSourcesOnly) ? Math.min(needKgPerDay, mine.kg) : 0;
      if (fromOwn > 0) mine.kg -= fromOwn;
      const kgPerDay = needKgPerDay - fromOwn;
      // Fully (or all but) covered by the plant's own byproduct: nothing to build.
      if (!(kgPerDay > 1e-5 * needKgPerDay)) continue;
      let best = null;
      for (const supplier of candidates) {
        if (chain.includes(supplier.id)) continue;
        if (ctx.sitesById && !siteAllowsPathway(site, supplier, ctx.sitesById)) continue;
        const unit = evaluatePlant(supplier, site, kgPerDay, unitCtx);
        // Cost of making the intermediate, net of the supplier's own coproduct sales.
        if (!best || unit.lcopUsdPerKg < best.unit.lcopUsdPerKg) best = { supplier, unit };
      }
      if (best && (always || best.unit.lcopUsdPerKg < buyUsdPerKg)) {
        plan.push({
          feedId: feed.id,
          product,
          supplierId: best.supplier.id,
          kgPerDay,
          // Share of the feed the supplier makes (the rest is the plant's own byproduct).
          share: kgPerDay / needKgPerDay,
          makeUsdPerKg: best.unit.lcopUsdPerKg,
          makeGrossUsdPerKg: best.unit.grossCostUsdPerKg,
          buyUsdPerKg,
          unit: best.unit,
        });
        continue;
      }
      // No unit makes it more cheaply as its product: a unit that makes it beside something it sells.
      let co = null;
      // Only for the plant being built: a captive unit's feed may yet be met by a neighbour's byproduct
      // (the titanium loop's chlorine), which this plan cannot see.
      for (const id of depth === 0 ? coproductSuppliers[product] || [] : []) {
        const supplier = [...ctx.suppliers.values()].flat().find(p => p.id === id);
        const stream = supplier && (supplier.coproducts || []).find(c => c.product === product && c.kgPerKg > 0);
        if (!stream || chain.includes(id)) continue;
        if (ctx.sitesById && !siteAllowsPathway(site, supplier, ctx.sitesById)) continue;
        const supplierKgPerDay = kgPerDay / stream.kgPerKg;
        const unit = evaluatePlant(supplier, site, supplierKgPerDay, { ...unitCtx, sellsProduct: true });
        // What the stream costs this plant: the credit the unit gives up by not selling it, less the
        // margin the unit earns on its own product.
        const credit = ctx.priceFor(product, stream.usdPerKg, kgPerDay * 365);
        const mainUsdPerKg = ctx.priceFor(supplier.product, null, supplierKgPerDay * 365);
        const makeUsdPerKg = credit + (unit.lcopUsdPerKg - mainUsdPerKg) / stream.kgPerKg;
        if (!co || makeUsdPerKg < co.makeUsdPerKg) co = { supplier, unit, supplierKgPerDay, makeUsdPerKg };
      }
      if (co && (always || co.makeUsdPerKg < buyUsdPerKg)) {
        plan.push({
          feedId: feed.id,
          product,
          supplierId: co.supplier.id,
          kgPerDay,
          // The feed stays on the plant's list and is met by the unit's coproduct (netted in evaluatePlant).
          share: 0,
          coproduct: true,
          soldProduct: co.supplier.product,
          supplierKgPerDay: co.supplierKgPerDay,
          makeUsdPerKg: co.makeUsdPerKg,
          makeGrossUsdPerKg: co.unit.grossCostUsdPerKg,
          buyUsdPerKg,
          unit: co.unit,
        });
      }
    }
    return plan;
  }

  // The plant's plot layout (engine/plant-design.js plantLayout) with sun-following units' pads at their
  // nameplate: memoized per operating profile (one per as-built pathway and design set) on size and the
  // solar design's nameplate factor, so the many evaluations of one plant share it.
  const layoutMemo = new WeakMap();
  function layoutFor(pathway, sizeKgPerDay, design, profile) {
    if (!PlantDesign?.plantLayout) return null;
    const sunFollowing = design?.strategy === 'sun-following';
    const owner = profile || pathway;
    let memo = layoutMemo.get(owner);
    if (!memo) layoutMemo.set(owner, (memo = new Map()));
    const key = `${sizeKgPerDay}|${sunFollowing ? design.flexNameplateFactor : 1}`;
    if (memo.has(key)) return memo.get(key);
    const out = PlantDesign.plantLayout(pathway, sizeKgPerDay, id => (sunFollowing && profile?.modes?.[id] === 'flex' ? design.flexNameplateFactor : 1));
    if (memo.size >= 4096) memo.delete(memo.keys().next().value);
    memo.set(key, out);
    return out;
  }

  // A plant's line pressure-drop energy and line lengths (engine/plant-design.js lineEnergy): each line at
  // its design rate (a sun-following unit's lines at its nameplate factor), split at the design's buffers
  // (sun-following in, steady out), at the site's conditions, as the plant design draws them. Memoized
  // per operating profile (one per as-built pathway and design set) on what else the answer depends on:
  // site, size, the solar design's nameplate factor and buffers, the electrolyzer's outlet, the piping basis.
  const pipingMemo = new WeakMap();
  const pipingBasisKey = new WeakMap();
  function pipingEnergy(pathway, site, sizeKgPerDay, cfg, design, profile) {
    const sunFollowing = design?.strategy === 'sun-following';
    let buffers = '';
    if (sunFollowing) (profile?.buffers || []).forEach((b, i) => { if (design.buffers?.[i]?.kg > 0) buffers += i + ','; });
    if (!pipingBasisKey.has(cfg.piping)) pipingBasisKey.set(cfg.piping, JSON.stringify(cfg.piping));
    const key = `${site.id}|${sizeKgPerDay}|${sunFollowing ? design.flexNameplateFactor : 1}|${buffers}|${cfg.designs?.units?.electrolyzer?.outletP_bar ?? ''}|${pipingBasisKey.get(cfg.piping)}`;
    // On the operating profile (rebuilt whenever the design set changes which units follow the sun),
    // which is itself per pathway; the pathway when there is none.
    const owner = profile || pathway;
    let memo = pipingMemo.get(owner);
    if (!memo) pipingMemo.set(owner, (memo = new Map()));
    if (memo.has(key)) return memo.get(key);
    const rateOf = id => (sunFollowing && profile?.modes?.[id] === 'flex' ? design.flexNameplateFactor : 1);
    const splitAt = sunFollowing ? new Set((profile?.buffers || []).filter((b, i) => design.buffers?.[i]?.kg > 0).map(b => b.from + '>' + b.to)) : null;
    const conditions = PlantDesign.lineConditions ? PlantDesign.lineConditions(pathway, climateAt(site), cfg.designs?.units) : null;
    const out = PlantDesign.lineEnergy(pathway, sizeKgPerDay, cfg.piping, rateOf, splitAt, conditions) || null;
    if (memo.size >= 4096) memo.delete(memo.keys().next().value);
    memo.set(key, out);
    return out;
  }

  // NPV at build: capex now, constant annual cash from first operation (after the lead time).
  // A site's climate (null when it has none: the recipe's annual-mean conditions stand) and the seasonal
  // fixes a recipe needs there.
  const climateBySite = new Map();
  function climateAt(site) {
    if (!FeedConditions) return null;
    const key = `${site.latitude},${site.longitude}`;
    if (!climateBySite.has(key)) {
      const places = climatePlaces();
      if (!places) return null; // climate data not loaded (yet): do not remember the miss
      let climate = null;
      try { climate = FeedConditions.siteClimate(site, places); } catch { climate = null; }
      climateBySite.set(key, climate);
    }
    return climateBySite.get(key);
  }
  function seasonalNeedsAt(pathway, site) {
    if (!PlantDesign?.seasonalNeeds) return null;
    const climate = climateAt(site);
    return climate?.seasonal ? PlantDesign.seasonalNeeds(pathway, climate) : null;
  }

  // Units whose engineered designs compress H₂ from its supply pressure themselves.
  const H2_DESIGNED_CONSUMERS = new Set(['ammonia', 'methanol', 'sabatier', 'mto', 'hydrogen-dri', 'ft-liquids']);
  // H₂ flows into recipe consumers that arrive below the pressure they need, per kg of product. A consumer
  // needs its unit type's lowest operating pressure, capped at the recipes' basis (above it the recipe's own
  // energy covers the rest): a shaft furnace or Sabatier reactor near 1 bar needs none.
  // { supplyBar, basisBar, kWhPerKgH2 (mean per kg H₂), consumers: [{ consumer, host, kgH2PerKg, toBar, kWhPerKgH2 }] } or null.
  function compressionNeeds(pathway, cfg, integration) {
    const c = cfg.compression;
    if (!c?.enabled || !pathway.flowsheet?.nodes?.length) return null;
    const designs = cfg.designs?.units || {};
    const supplyBar = Number(designs.electrolyzer?.outletP_bar) || c.h2SupplyBar;
    if (!(supplyBar < c.h2BasisBar)) return null;
    const byId = new Map(pathway.flowsheet.nodes.map(n => [n.id, n]));
    const recipeConsumer = n => n?.kind === 'converter' && !(H2_DESIGNED_CONSUMERS.has(n.unit) && designs[n.unit]);
    const h2Of = e => (e.substances || []).find(([sub]) => sub === 'H2')?.[1] ?? 0;
    const consumers = [];
    // On-site electrolysis…
    for (const e of pathway.flowsheet.edges) {
      if (e.kind !== 'material') continue;
      const from = byId.get(e.from);
      const to = byId.get(e.to);
      if (from?.unit !== 'electrolyzer' || !recipeConsumer(to)) continue;
      const kg = h2Of(e);
      if (kg > 0) consumers.push({ consumer: to.id, unit: to.unit, host: from.id, kgH2PerKg: kg });
    }
    // …and H₂ made in-house by a captive electrolysis supplier for a bought-H₂ feed.
    for (const item of integration || []) {
      if (item.product !== 'hydrogen') continue;
      const src = PlantDesign?.sourceNodeFor ? PlantDesign.sourceNodeFor(pathway.flowsheet, item.feedId) : null;
      for (const e of pathway.flowsheet.edges.filter(x => x.kind === 'material' && x.from === src)) {
        const to = byId.get(e.to);
        if (!recipeConsumer(to)) continue;
        const kg = h2Of(e);
        if (kg > 0) consumers.push({ consumer: to.id, unit: to.unit, host: to.id, kgH2PerKg: kg });
      }
    }
    const RT_OVER_M = 8.314 * (c.suctionC + 273.15) / 2.016; // kJ per kg H₂ per unit ln(P2/P1)
    const needed = [];
    for (const { unit, ...x } of consumers) {
      const lo = PlantDesign?.pressureRange ? PlantDesign.pressureRange(PlantDesign.typeOf(unit).P)?.lo : null;
      const toBar = Math.min(c.h2BasisBar, lo ?? c.h2BasisBar);
      // The same rule the plant design draws a compressor by: a small step is blower duty in the unit.
      if (PlantDesign?.needsMachine ? !PlantDesign.needsMachine(supplyBar, toBar) : !(toBar > supplyBar)) continue;
      needed.push({ ...x, toBar, kWhPerKgH2: RT_OVER_M * Math.log(toBar / supplyBar) / c.isothermalEfficiency / 3600 });
    }
    if (!needed.length) return null;
    const kgH2 = needed.reduce((t, x) => t + x.kgH2PerKg, 0);
    const kWhPerKgH2 = needed.reduce((t, x) => t + x.kgH2PerKg * x.kWhPerKgH2, 0) / kgH2;
    return { supplyBar, basisBar: c.h2BasisBar, kWhPerKgH2, consumers: needed };
  }

  // Sun-following share of each class from per-unit installed $ (unit id → $) and unit modes.
  function flexShares(pathway, unitUsd, modes, extraClass = {}, shares = null) {
    const unitClassOf = new Map((pathway.flowsheet?.nodes || []).map(n => [n.id, Utilization.UNIT_TECH[n.unit] || 'process']));
    for (const [id, cls] of Object.entries(extraClass)) unitClassOf.set(id, cls);
    const flex = {};
    const all = {};
    for (const [id, usd] of Object.entries(unitUsd)) {
      const cls = id.startsWith('balance:') ? id.slice(8) : null;
      const key = cls || unitClassOf.get(id);
      if (!key) continue;
      all[key] = (all[key] || 0) + usd;
      const f = cls ? 0 : shares?.[id] ?? (modes?.[id] === 'flex' ? 1 : 0);
      if (f > 0) flex[key] = (flex[key] || 0) + usd * f;
    }
    const out = {};
    for (const key of Object.keys(all)) out[key] = all[key] > 0 ? (flex[key] || 0) / all[key] : 0;
    return out;
  }

  function plantNpv(cfg, capexUsd, annualCash, af) {
    const r = cfg.finance.discountRate;
    return -capexUsd + (annualCash * af) / (1 + r) ** (cfg.build.leadTimeYears || 0);
  }

  // A captive unit's size, output, solar, land and capital × f: the share of it a plant folds in
  // (evaluatePlant scales each unit to what the plant uses). Its cost per kg does not change.
  function scaleSupplierPlant(plant, f) {
    const times = obj => Object.fromEntries(Object.entries(obj).map(([k, v]) => [k, typeof v === 'number' ? v * f : v]));
    return {
      ...plant,
      sizeKgPerDay: plant.sizeKgPerDay * f,
      annualKg: plant.annualKg * f,
      pvKWp: plant.pvKWp * f,
      landHa: plant.landHa * f,
      capex: { ...times(plant.capex), byTech: times(plant.capex.byTech) },
    };
  }
  function scaleCaptive(items, f) {
    return (items || []).map(item => ({ ...item, integration: scaleCaptive(item.integration, f), supplierPlant: scaleSupplierPlant(item.supplierPlant, f) }));
  }

  // ctx: a yearContext() result; its optional suppliers (Map product → pathways) and sitesById enable
  // integration.
  function evaluatePlant(recipePathway, site, sizeKgPerDay, ctx) {
    const { cfg } = ctx;
    // Make vs buy first: where an input comes from sets the pressure it arrives at.
    const designed = designedPathway(recipePathway, cfg);
    const integration = planIntegration(designed, site, sizeKgPerDay, ctx);
    const integrated = new Set(integration.map(item => item.feedId));
    const pathway = asBuiltPathway(recipePathway, cfg, integration, supplierLookup(ctx.suppliers));
    const sf = scaleFactor(cfg.scale, sizeKgPerDay, pathway.refOutputKgPerDay);
    const perKgDay = capexByTech(pathway, cfg);
    const sfByClass = classScaleFactors(pathway, cfg, sizeKgPerDay, perKgDay, sf);
    const siteMult = Number(site.capexMultiplier) || 1;
    // Solar at this site's own market price and upkeep (pvSiteFactor, pvSiteOmFraction), not the world average.
    const pvUsdAtSite = sitePvUsdPerKWp(ctx, site) * siteMult;
    const pvOmFrac = pvSiteOmFraction(cfg.pv, site);

    const processByTech = {};
    const refCapexByTech = {};
    let processCapex = 0;
    const target = cfg.idiotIndex?.target > 0 ? cfg.idiotIndex.target : null;
    const designRefMultiple = Number(cfg.designs?.refMultiple) || 100;
    // Installed $ of each flowsheet unit at 24 h nameplate (before the solar resize): designed units at
    // their own price, recipe units sharing the rest of their class by recipe capex. Class capex no unit
    // carries goes to 'balance:<class>'.
    const unitCapex24 = {};
    const toUnits = (cls, recipeUsd, designedUsdById) => {
      const recipeNodes = (pathway.flowsheet?.nodes || []).filter(n => n.kind === 'converter'
        && (Utilization.UNIT_TECH[n.unit] || 'process') === cls && !(n.id in designedUsdById) && Number(n.capexUsdPerKgDay) > 0);
      const w = recipeNodes.reduce((t, n) => t + Number(n.capexUsdPerKgDay), 0);
      if (w > 0) for (const n of recipeNodes) unitCapex24[n.id] = recipeUsd * Number(n.capexUsdPerKgDay) / w;
      else if (recipeUsd > 0) unitCapex24['balance:' + cls] = recipeUsd;
      Object.assign(unitCapex24, designedUsdById);
    };
    for (const cls of TECH_CLASSES) {
      // Recipe units take the class factor (learning × equipment, squeezed to the class floor).
      // Designed units take learning × equipment only, squeezed to their own materials floor.
      const d = perKgDay.designed?.[cls];
      // $ per kg/day at this plant size, before the site multiplier.
      let usdPerKgDay = perKgDay[cls] * (ctx.costFactors[cls] ?? 1) * (sfByClass[cls] ?? sf);
      let recipePart = usdPerKgDay;
      const designedById = {};
      if (d && cls !== 'storage') {
        const raw = ctx.rawFactors?.[cls] ?? ctx.costFactors[cls] ?? 1;
        const rest = Math.max(0, perKgDay[cls] - d.usd);
        // The class's recipe capex after the designed units: its anchored units keep their own law.
        const restSf = sfByClass[cls] != null && rest > 0 ? (sfByClass[cls] * perKgDay[cls] - sf * d.usd) / rest : sf;
        usdPerKgDay = rest * (ctx.costFactors[cls] ?? 1) * Math.max(0, restSf);
        recipePart = usdPerKgDay;
        for (const n of d.nodes) {
          let designed = n.usd * raw;
          // Same rule as recipe units: squeezed only when the class has a materials floor configured.
          if (target && n.floorUsd != null && ctx.floors?.[cls]) designed = Math.min(designed, n.floorUsd * target);
          // A design's factors are exact at its reference size (refMultiple × the recipe's reference
          // output) and follow its own scale law from there: (size / ref)^(scaleExponent − 1), or the
          // engine's law when it has none.
          const ref = (n.refMultiple ?? designRefMultiple) * pathway.refOutputKgPerDay;
          // The exponent is fitted over ref/10…ref×10; outside that range it is held flat (no further
          // economies or diseconomies are claimed).
          const scale = scaleFactor(cfg.scale, ref, pathway.refOutputKgPerDay) * (n.scaleExponent
            ? Math.min(10, Math.max(0.1, sizeKgPerDay / ref)) ** (n.scaleExponent - 1)
            : scaleFactor(cfg.scale, sizeKgPerDay, pathway.refOutputKgPerDay) / scaleFactor(cfg.scale, ref, pathway.refOutputKgPerDay));
          usdPerKgDay += designed * scale;
          designedById[n.nodeId] = (designedById[n.nodeId] || 0) + designed * scale * sizeKgPerDay * siteMult;
        }
      }
      const value = usdPerKgDay * sizeKgPerDay * siteMult;
      if (cls !== 'storage') toUnits(cls, recipePart * sizeKgPerDay * siteMult, designedById);
      processByTech[cls] = value;
      refCapexByTech[cls] = perKgDay[cls] * sizeKgPerDay;
      processCapex += value;
    }
    // Seasonal fixes at this site, priced as equipment before the solar resize (so a sun-following RO
    // train's margin is oversized with it). Keys 'seasonal:…' sit beside the units in unitCapex24.
    const sc = cfg.seasonal;
    const needs = sc?.enabled ? seasonalNeedsAt(pathway, site) : null;
    const seasonalClass = {};
    const seasonalModes = {};
    const seasonal = { chillerKWth: 0, chillerKWthByHost: {}, chillerUsd: 0, roUsd: 0, tracingUsd: 0, tracedLines: 0, tracedLengthM: 0, energyKWhPerYear: 0, energyUsdPerYear: 0 };
    if (needs) {
      const f = (ctx.costFactors.process ?? 1) * siteMult;
      // host: the flowsheet unit a fix belongs to; it is resized with that unit (sun-following → nameplate).
      const add = (id, cls, usd, host) => {
        if (!(usd > 0)) return;
        unitCapex24[id] = (unitCapex24[id] || 0) + usd;
        processByTech[cls] += usd;
        processCapex += usd;
        // Reference $ for the company's learning (cumulative deployment), as for recipe capex.
        refCapexByTech[cls] += usd / Math.max(ctx.costFactors[cls] ?? 1, 1e-9) / siteMult;
        seasonalClass[id] = cls;
        seasonalModes[id] = host;
      };
      for (const [host, kWPerKgDay] of Object.entries(needs.chillerKWthPerKgDayByHost)) {
        const kW = kWPerKgDay * sizeKgPerDay;
        const usd = kW * sc.chillerUsdPerKWth * f;
        seasonal.chillerKWthByHost[host] = kW;
        seasonal.chillerKWth += kW;
        seasonal.chillerUsd += usd;
        add('seasonal:chiller:' + host, 'process', usd, host);
      }
      for (const r of needs.ro) {
        const usd = (unitCapex24[r.nodeId] || 0) * r.extraArea * sc.roAreaShareOfRoCapex;
        seasonal.roUsd += usd;
        add('seasonal:ro:' + r.nodeId, Utilization.UNIT_TECH.swro || 'desal', usd, r.nodeId);
      }
      seasonal.tracedLines = needs.tracedLines;
      // Heat tracing is priced below, once the solar design sets each unit's pad (and so each run).
    }
    // Hydrogen compression a recipe consumer needs because its H₂ arrives below the recipes' basis.
    const comp = compressionNeeds(pathway, cfg, integration);
    const compression = comp ? { ...comp, shaftKW: 0, usd: 0, energyKWhPerYear: 0, energyUsdPerYear: 0, byConsumer: {} } : null;
    if (comp) {
      const f = (ctx.costFactors.process ?? 1) * siteMult;
      for (const c of comp.consumers) {
        // Shaft kW at the 24 h H₂ rate; a sun-following host's compressor is oversized with it below.
        const kW = c.kgH2PerKg * sizeKgPerDay / 24 * c.kWhPerKgH2;
        const usd = kW * cfg.compression.compressorUsdPerKW * f;
        const id = 'compression:' + c.consumer;
        unitCapex24[id] = (unitCapex24[id] || 0) + usd;
        processByTech.process += usd;
        processCapex += usd;
        refCapexByTech.process += usd / Math.max(ctx.costFactors.process ?? 1, 1e-9) / siteMult;
        seasonalClass[id] = 'process';
        seasonalModes[id] = c.host;
        compression.byConsumer[c.consumer] = { kW24: kW, kgH2PerKg: c.kgH2PerKg, host: c.host };
      }
    }
    // Solar-only utilization: resize equipment for sun hours, add storage, derate output.
    const util = utilFor(cfg);
    const profile = util.enabled ? Utilization.operatingProfile(pathway, util, cfg.designs?.units) : null;
    // A seasonal fix runs like its host unit (a sun-following unit's chiller and RO margin are oversized
    // with it); tracing is steady.
    const unitModes = { ...(profile?.modes || {}) };
    for (const [id, host] of Object.entries(seasonalModes)) unitModes[id] = host && profile?.modes?.[host] === 'flex' ? 'flex' : 'base';
    // A designed unit (e.g. electrolyzer) can change the recipe's kWh/kg (utilization.unitEnergyScale).
    const kWhPerKg = (Number(pathway.electricityKWhPerKg) || 0) + (Number(pathway.heatKWhPerKg) || 0)
      + (profile ? profile.energyDeltaKWhPerKg : 0);
    let design = null;
    let pvKWp;
    const unitCapexUsd = { ...unitCapex24 };
    if (profile && site.pvKWhPerKWpDay > 0) {
      const capex24ByClass = {};
      for (const cls of TECH_CLASSES) if (cls !== 'storage') capex24ByClass[cls] = processByTech[cls];
      const storageFactor = ctx.costFactors.storage ?? 1;
      const opexDesign = designedOpex(pathway, cfg);
      const fixedUsd = designFixedUsd(pathway, cfg, sizeKgPerDay, integration, opexDesign.variableOmDelta, pvOmFrac);
      // Designs depend on this year's costs: cache them for the year. Make or buy sets supply pressures and
      // the costs that ride on output, so it is part of the design.
      const designKey = pathway.id + '|' + site.id + '|' + sizeKgPerDay + '|' + integration.map(item => item.supplierId + ':' + item.share).join(',') + '|' + Math.round(fixedUsd);
      design = ctx.designCache?.get(designKey);
      if (!design) {
        design = Utilization.designPlant(profile, site, sizeKgPerDay, {
          fixedUsd,
          weights: designWeights(pathway, cfg, util, pvOmFrac),
          pvUsdPerKWp: pvUsdAtSite,
          batteryUsdPerKWh: (ctx.storagePrices?.battery ?? util.battery.usdPerKWh * storageFactor) * siteMult,
          thermalUsdPerKWh: (ctx.storagePrices?.thermal ?? util.thermal.usdPerKWh * storageFactor) * siteMult,
          steamUsdPerKWh: (ctx.storagePrices?.steam ?? util.steamStore.usdPerKWh * storageFactor) * siteMult,
          bufferUsdPerKg: ctx.storagePrices
            ? Object.fromEntries(Object.entries(ctx.storagePrices.bufferUsdPerKg).map(([k, v]) => [k, v * siteMult]))
            : null,
          capex24ByClass,
          // With designed units, split each class between sun-following and steady units by the
          // units' own prices, not by recipe capex × capexFactor.
          flexShareByClass: perKgDay.designed || Object.keys(seasonalClass).length ? flexShares(pathway, unitCapex24, unitModes, seasonalClass, profile.flexCapexShare) : null,
        }, util);
        ctx.designCache?.set(designKey, design);
      }
      processCapex = 0;
      for (const cls of TECH_CLASSES) {
        if (cls !== 'storage') {
          const before = processByTech[cls];
          processByTech[cls] = design.capexByClass[cls] || 0;
          if (before > 0) refCapexByTech[cls] *= processByTech[cls] / before;
        }
      }
      processByTech.storage += design.storageUsd;
      refCapexByTech.storage += design.storageUsd / Math.max(storageFactor, 1e-9) / siteMult;
      for (const cls of TECH_CLASSES) processCapex += processByTech[cls];
      pvKWp = design.pvKWp;
      // Each unit after the solar resize: sun-following units at the design's nameplate factor.
      for (const [id, usd] of Object.entries(unitCapex24)) {
        const f = profile.flexCapexShare?.[id] ?? (unitModes[id] === 'flex' ? 1 : 0);
        unitCapexUsd[id] = usd * (design.strategy === 'sun-following' ? 1 + f * (design.flexNameplateFactor - 1) : 1);
      }
    } else {
      const yieldKWhPerKWpDay = Utilization.siteYieldKWhPerKWpDay(site, util);
      pvKWp = yieldKWhPerKWpDay > 0 ? (kWhPerKg * sizeKgPerDay) / yieldKWhPerKWpDay : 0;
    }
    // Heat tracing: each traced line's run on the plot layout, with sun-following units' pads at their
    // nameplate. Steady balance of plant, so it is added after the solar resize (as a steady item it would
    // have passed through it unchanged).
    if (needs?.tracedEdges?.length && PlantDesign?.plantLayout) {
      const runs = layoutFor(pathway, sizeKgPerDay, design, profile)?.lineLengthM;
      seasonal.tracedLengthM = needs.tracedEdges.reduce((t, i) => t + (runs?.[i] || 0), 0);
      const usd = seasonal.tracedLengthM * sc.tracingUsdPerM * (ctx.costFactors.process ?? 1) * siteMult;
      seasonal.tracingUsd = usd;
      if (usd > 0) {
        unitCapex24['seasonal:tracing'] = usd;
        unitCapexUsd['seasonal:tracing'] = usd;
        processByTech.process += usd;
        processCapex += usd;
        refCapexByTech.process += usd / Math.max(ctx.costFactors.process ?? 1, 1e-9) / siteMult;
      }
    }
    // Interconnecting lines and the pipe rack (outside battery limits), sized at the design rate like the
    // lines' pressure drop: steady balance of plant, added after the solar resize.
    let pipingCapex = 0;
    if (cfg.piping?.enabled && PlantDesign?.lineEnergy) {
      const lines = pipingEnergy(pathway, site, sizeKgPerDay, cfg, design, profile);
      if (lines) {
        const f = (ctx.costFactors.process ?? 1) * siteMult;
        // A rack carries the steel lines; HDPE water and brine lines are laid at grade.
        const rackM = lines.steelKg > 0 ? lines.rackM : 0;
        pipingCapex = ((lines.steelKg || 0) * cfg.piping.pipeUsdPerKg + (lines.hdpeKg || 0) * cfg.piping.hdpeUsdPerKg + rackM * cfg.piping.rackKgPerM * cfg.piping.rackUsdPerKg) * f;
        if (pipingCapex > 0) {
          unitCapex24['piping:interconnect'] = pipingCapex;
          unitCapexUsd['piping:interconnect'] = pipingCapex;
          processByTech.process += pipingCapex;
          processCapex += pipingCapex;
          refCapexByTech.process += pipingCapex / Math.max(ctx.costFactors.process ?? 1, 1e-9) / siteMult;
        }
      }
    }
    const outputFactor = design ? design.outputFactor : 1;
    const annualKg = sizeKgPerDay * 365 * outputFactor;
    let pvCapex = pvKWp * pvUsdAtSite;
    // Land beyond the PV array that the process itself covers, bought at the site's land price and
    // counted against the site's land ceiling with the array: the plant's plot on its layout (unit pads
    // at their design rate along the pipe rack, gaps and tank farm included), and any process area the
    // recipe carries besides (evaporation ponds).
    const plotHa = layoutFor(pathway, sizeKgPerDay, design, profile)?.plotHa || 0;
    const recipeLandHa = (Number(pathway.landHaPerKgDay) || 0) * sizeKgPerDay;
    const processLandHa = recipeLandHa + plotHa;
    let landHa = pvKWp * cfg.pv.landHaPerKWp + processLandHa;
    const landUsdPerHa = site.landUsdPerHa > 0 ? site.landUsdPerHa : cfg.defaultLandUsdPerHa;
    // Where the recipe's plant cost already holds its own ground (salt ponds on a tidal-flat lease), that
    // area still counts against the site's land ceiling but is not bought a second time.
    let landCapex = (landHa - (pathway.landInPlantCost ? recipeLandHa : 0)) * landUsdPerHa;
    let electricityKWhPerYear = kWhPerKg * annualKg;

    let feedUsdPerKg = 0;
    const feedsKgPerYear = [];
    const { variableOmDelta, feedFactor } = designedOpex(pathway, cfg);
    const purchasedIntermediates = [];
    for (const feed of pathway.feeds || []) {
      const kgPerKg = (Number(feed.kgPerKg) || 0) * feedFactor(feed.id);
      // A captive supplier makes its share of an integrated feed; the rest (the plant's own byproduct,
      // netted below) stays on the feed list.
      const madeShare = integrated.has(feed.id) ? integration.find(item => item.feedId === feed.id).share ?? 1 : 0;
      const openKgPerKg = kgPerKg * (1 - madeShare);
      if (!(openKgPerKg > 1e-12)) continue; // a design can remove a feed (factor 0)
      const usdPerKg = feed.purchased ? (Number(feed.usdPerKg) || 0) + (Number(feed.freightUsdPerKg) || 0) : 0;
      feedsKgPerYear.push({ id: feed.id, origin: feed.origin || 'unknown', kg: openKgPerKg * annualKg, ...(feed.purchased ? { usdPerKg } : null) });
      if (!feed.purchased) continue;
      if (feed.origin === 'intermediate') purchasedIntermediates.push(feed.id);
      feedUsdPerKg += openKgPerKg * usdPerKg;
    }
    // Recipe fixed O&M applies to process equipment; stores carry their own O&M (below).
    const storageUsd = design ? design.storageUsd : 0;
    // PV O&M scales with PV capex (constant O&M/capex ratio), so cheap solar is cheap to run too.
    let pvOm = pvCapex * pvOmFrac;
    let storageOm = design ? design.storageFixedOmUsdPerYear : 0;
    let equipmentOm = (processCapex - storageUsd) * (Number(pathway.fixedOmFracPerYear) || 0);
    let feedCost = annualKg * feedUsdPerKg;
    // Upkeep: consumables per kg, and people counted over the site (staffedLabour); see DEFAULTS.upkeep.
    const flatUpkeep = annualKg * Math.max(0, (Number(pathway.variableOmUsdPerKg) || 0) + variableOmDelta);
    const staffed = cfg.upkeep?.model === 'staffed';
    const consumablesShare = upkeepConsumablesShare(cfg);
    const crewSteps = upkeepSteps(pathway, cfg, sizeKgPerDay);
    const upkeep = {
      steps: crewSteps.steps,
      solidsSteps: crewSteps.solidsSteps,
      allowanceUsd: flatUpkeep * (1 - consumablesShare),
      consumablesUsd: flatUpkeep * consumablesShare,
      labourUsd: 0,
      operatorsPerShift: null,
    };
    let otherVariable = upkeep.consumablesUsd;

    // Inland sites haul their product, coproducts and bought feeds to and from a port (in other O&M).
    const haulUsdPerKg = (Number(site.portDistanceKm) || 0) * (cfg.logistics?.inlandUsdPerTKm ?? 0) / 1000;
    if (haulUsdPerKg > 0) {
      const boughtKgPerKg = feedsKgPerYear.reduce((t, f) => t + (f.origin === 'intermediate' || f.origin === 'crust' || f.origin === 'consumable' ? f.kg : 0), 0) / Math.max(annualKg, 1e-12);
      // A captive supplier's product stays on site.
      const soldKgPerKg = (ctx.integrationDepth > 0 && !ctx.sellsProduct ? 0 : 1) + (pathway.coproducts || []).reduce((t, co) => t + (Number(co.kgPerKg) || 0), 0);
      otherVariable += annualKg * haulUsdPerKg * (soldKgPerKg + boughtKgPerKg);
    }

    const price = ctx.priceFor(pathway.product, null, annualKg, site.country);
    const sales = [{ product: pathway.product, kgPerYear: annualKg, fallbackUsdPerKg: null }];
    let coproductRevenue = 0;
    for (const co of pathway.coproducts || []) {
      const coKg = (Number(co.kgPerKg) || 0) * annualKg;
      coproductRevenue += coKg * ctx.priceFor(co.product, co.usdPerKg, coKg);
      sales.push({ product: co.product || null, id: co.id, kgPerYear: coKg, fallbackUsdPerKg: co.usdPerKg });
    }
    const internalUse = [];

    // Fold captive supplier units into this plant. The plant life is the capex-weighted life of its
    // equipment; stores are excluded because they are replaced on their own schedule (reserve below).
    let lifeCapexWeighted = (processCapex - storageUsd) * (Number(pathway.assetLifeYears) || cfg.pv.lifeYears);
    let lifeWeight = processCapex - storageUsd;
    for (const item of integration) {
      const u = item.unit;
      // The unit is planned at this plant's nameplate need, but each runs on its own design: a firmed
      // plant at 84% of nameplate fed by a sun-following unit that delivers its whole nameplate would
      // take only 84% of what the unit makes. A designer sizes the unit to what the plant uses, so the
      // unit is scaled to that: its capital, energy, upkeep, inputs and coproducts by use ÷ make (linear:
      // the unit's own economy of scale over that range is left out). Its surplus is not sold as a profit
      // that would lower this plant's cost, and a shortfall is not free. A unit built for its coproduct
      // (item.coproduct) sells its own product and is taken as planned.
      let s = 1;
      if (!item.coproduct) {
        const feed = (pathway.feeds || []).find(f => f.id === item.feedId);
        const needKg = (Number(feed?.kgPerKg) || 0) * feedFactor(item.feedId) * (item.share ?? 1) * annualKg;
        item.needKgPerYear = needKg;
        item.madeKgPerYear = u.annualKg;
        s = u.annualKg > 0 ? needKg / u.annualKg : 0;
        item.sizedFactor = s;
        // A unit that makes nothing (no sun on its design): the feed is bought.
        if (!(u.annualKg > 0) && needKg > 0) {
          feedCost += needKg * item.buyUsdPerKg;
          feedsKgPerYear.push({ id: item.feedId, origin: feed?.origin || 'intermediate', kg: needKg, usdPerKg: item.buyUsdPerKg, shortfallOf: item.supplierId });
          if (!purchasedIntermediates.includes(item.feedId)) purchasedIntermediates.push(item.feedId);
          otherVariable += needKg * haulUsdPerKg;
        }
      }
      for (const cls of TECH_CLASSES) {
        processByTech[cls] += u.capex.byTech[cls] * s;
        refCapexByTech[cls] += u.refCapexByTech[cls] * s;
      }
      processCapex += u.capex.process * s;
      pvKWp += u.pvKWp * s;
      pvCapex += u.capex.pv * s;
      landHa += u.landHa * s;
      landCapex += u.capex.land * s;
      electricityKWhPerYear += u.electricityKWhPerYear * s;
      pvOm += u.costParts.pvOm * s;
      storageOm += (u.costParts.storageOm + u.costParts.storageReplacement) * s;
      equipmentOm += u.costParts.equipmentOm * s;
      feedCost += u.costParts.feedCost * s;
      // The supplier's people join this site's crew (counted once, below): its steps do not scale.
      otherVariable += (u.costParts.otherVariable - u.upkeep.labourUsd) * s;
      upkeep.steps += u.upkeep.steps;
      upkeep.solidsSteps += u.upkeep.solidsSteps;
      upkeep.allowanceUsd += u.upkeep.allowanceUsd * s;
      upkeep.consumablesUsd += u.upkeep.consumablesUsd * s;
      coproductRevenue += u.coproductRevenue * s;
      // A unit built for its coproduct sells its own product.
      if (item.coproduct) {
        coproductRevenue += u.sales[0].kgPerYear * ctx.priceFor(u.sales[0].product, null, u.sales[0].kgPerYear);
        sales.push({ ...u.sales[0] });
      }
      for (const sale of u.sales.slice(1)) sales.push({ ...sale, kgPerYear: sale.kgPerYear * s });
      for (const feed of u.feedsKgPerYear) feedsKgPerYear.push({ ...feed, kg: feed.kg * s, via: item.feedId });
      for (const id of u.purchasedIntermediates) if (!purchasedIntermediates.includes(id)) purchasedIntermediates.push(id);
      for (const use of u.internalUse) internalUse.push({ ...use, kgPerYear: use.kgPerYear * s });
      lifeCapexWeighted += u.capex.process * s * u.lifeYears;
      lifeWeight += u.capex.process * s;
      // A sun-following captive supplier feeding a steady consumer: buffer the intermediate
      // through the supplier's off-hours.
      const flh = u.utilization?.flexFullLoadHoursPerDay;
      if (profile?.hasBase && Number.isFinite(flh) && flh < 24) {
        const substance = PRODUCT_SUBSTANCE[item.product] || 'default';
        const prices = ctx.storagePrices?.bufferUsdPerKg;
        const kg = item.kgPerDay * outputFactor * (24 - flh) / 24;
        const usd = kg * (prices
          ? (prices[substance] ?? prices.default)
          : (util.bufferUsdPerKg[substance] ?? util.bufferUsdPerKg.default) * (ctx.costFactors.storage ?? 1)) * siteMult;
        item.bufferKg = kg;
        item.bufferUsd = usd;
        processByTech.storage += usd;
        refCapexByTech.storage += usd / Math.max(ctx.costFactors.storage ?? 1, 1e-9) / siteMult;
        processCapex += usd;
      }
    }
    // Byproducts feed neighbours before either touches the market: the purchase and the sale both go.
    if (cfg.integration?.enabled && cfg.integration.internalByproducts) {
      const feedProducts = cfg.integration.feedProducts || {};
      for (const feed of feedsKgPerYear) {
        const product = feedProducts[feed.id];
        if (!product || !(feed.usdPerKg >= 0) || !(feed.kg > 0)) continue;
        for (let i = 1; i < sales.length && feed.kg > 0; i += 1) {
          const sale = sales[i];
          if (sale.product !== product || !(sale.kgPerYear > 0)) continue;
          // A remainder under 1e-5 of either stream is recipe rounding: the loop is closed.
          const closes = Math.abs(feed.kg - sale.kgPerYear) < 1e-5 * Math.max(feed.kg, sale.kgPerYear);
          const kg = Math.min(feed.kg, sale.kgPerYear);
          const saleUsdPerKg = ctx.priceFor(sale.product, sale.fallbackUsdPerKg, sale.kgPerYear);
          // Unless the market pays more for it than the feed costs delivered (and buying is allowed).
          if (saleUsdPerKg > feed.usdPerKg && !cfg.build.infiniteSourcesOnly) continue;
          const fedKg = closes ? feed.kg : kg;
          feedCost -= fedKg * feed.usdPerKg;
          if (feed.via) {
            const item = integration.find(x => x.feedId === feed.via);
            item.nettedFeedUsd = (item.nettedFeedUsd || 0) + fedKg * feed.usdPerKg;
          }
          // Neither is hauled to or from the port.
          if (haulUsdPerKg > 0) otherVariable -= kg * haulUsdPerKg * (feed.origin === 'intermediate' || feed.origin === 'crust' || feed.origin === 'consumable' ? 2 : 1);
          feed.kg -= fedKg;
          sale.kgPerYear -= closes ? sale.kgPerYear : kg;
          internalUse.push({ feedId: feed.id, product, kgPerYear: kg, savedUsdPerKg: feed.usdPerKg - saleUsdPerKg });
        }
      }
      for (let i = feedsKgPerYear.length - 1; i >= 0; i -= 1) if (!(feedsKgPerYear[i].kg > 1e-9 * annualKg)) feedsKgPerYear.splice(i, 1);
      for (let i = sales.length - 1; i >= 1; i -= 1) if (!(sales[i].kgPerYear > 1e-9 * annualKg)) sales.splice(i, 1);
      for (let i = purchasedIntermediates.length - 1; i >= 0; i -= 1) {
        if (!feedsKgPerYear.some(feed => feed.id === purchasedIntermediates[i] && feed.usdPerKg >= 0)) purchasedIntermediates.splice(i, 1);
      }
      // What is left is sold, each stream priced once at the volume that reaches its market (as repriceEval does).
      if (internalUse.length) {
        coproductRevenue = 0;
        for (let i = 1; i < sales.length; i += 1) coproductRevenue += sales[i].kgPerYear * ctx.priceFor(sales[i].product, sales[i].fallbackUsdPerKg, sales[i].kgPerYear);
      }
    }
    // The site's people: one crew over every unit, never more than the recipes' own allowance.
    upkeep.labourUsd = upkeep.allowanceUsd;
    if (staffed && upkeep.allowanceUsd > 0) {
      const crew = crewUsdPerYear(cfg.upkeep, upkeep.steps, upkeep.solidsSteps);
      upkeep.operatorsPerShift = crew.operatorsPerShift;
      upkeep.labourUsd = Math.min(upkeep.allowanceUsd, crew.usd);
    }
    otherVariable += upkeep.labourUsd;
    const capexTotal = processCapex + pvCapex + landCapex;
    const processLife = lifeWeight > 0 ? lifeCapexWeighted / lifeWeight : (Number(pathway.assetLifeYears) || cfg.pv.lifeYears);
    const life = Math.max(1, Math.min(processLife, cfg.pv.lifeYears));
    // Replacement reserve for stores that wear out within the plant's life.
    const storageReplacementUsdPerYear = design
      ? design.batteryUsd * Math.max(0, 1 / design.batteryLifeYears - 1 / life)
        + design.thermalUsd * Math.max(0, 1 / design.thermalLifeYears - 1 / life)
      : 0;
    // Seasonal and compression electricity at the plant's own levelized $/kWh (before either load is added),
    // as variable O&M.
    const ownUsdPerKWh = electricityKWhPerYear > 0
      ? ((pvCapex + landCapex + processByTech.storage) / Math.max(annuityFactor(cfg.finance.discountRate, life), 1e-12) + pvOm + storageOm + storageReplacementUsdPerYear) / electricityKWhPerYear
      : 0;
    if (needs && electricityKWhPerYear > 0) {
      const usdPerKWh = ownUsdPerKWh;
      seasonal.energyKWhPerYear = needs.chillerKWhThPerKg / sc.chillerCop * annualKg
        + seasonal.tracedLengthM * sc.tracingWPerM * needs.tracingHoursPerYear / 1000;
      seasonal.energyUsdPerYear = seasonal.energyKWhPerYear * usdPerKWh;
      // In opex as variable O&M (bought from the plant's own PV system), reported as energy.
      otherVariable += seasonal.energyUsdPerYear;
      electricityKWhPerYear += seasonal.energyKWhPerYear;
    }
    // Compression electricity, at the same price.
    if (compression && electricityKWhPerYear > 0) {
      compression.energyKWhPerYear = compression.consumers.reduce((t, c) => t + c.kgH2PerKg * c.kWhPerKgH2, 0) * annualKg;
      compression.energyUsdPerYear = compression.energyKWhPerYear * ownUsdPerKWh;
      otherVariable += compression.energyUsdPerYear;
      electricityKWhPerYear += compression.energyKWhPerYear;
    }
    // Line pressure drop, at the same price: each line at its design rate (a sun-following unit's lines at
    // its nameplate factor, as the plant design draws them).
    let piping = null;
    // The lines are reported (and their capex itemized) whenever there are any; their energy is priced
    // where the plant uses electricity at all.
    if (cfg.piping?.enabled && PlantDesign?.lineEnergy) {
      const h = pipingEnergy(pathway, site, sizeKgPerDay, cfg, design, profile);
      if (h) {
        const priced = electricityKWhPerYear > 0;
        piping = { lineM: h.lineM, rackM: h.rackM, steelKg: h.steelKg, hdpeKg: h.hdpeKg, capexUsd: pipingCapex, kWhPerKg: priced ? h.kWhPerKg : 0, energyKWhPerYear: priced ? h.kWhPerKg * annualKg : 0, energyUsdPerYear: 0 };
        piping.energyUsdPerYear = piping.energyKWhPerYear * ownUsdPerKWh;
        otherVariable += piping.energyUsdPerYear;
        electricityKWhPerYear += piping.energyKWhPerYear;
      }
    }
    const addedEnergyUsd = seasonal.energyUsdPerYear + (compression?.energyUsdPerYear || 0) + (piping?.energyUsdPerYear || 0);
    const fixedOm = pvOm + storageOm + equipmentOm + storageReplacementUsdPerYear;
    const variableOm = feedCost + otherVariable;
    const opex = fixedOm + variableOm;
    const revenue = annualKg * price + coproductRevenue;
    const annualCash = revenue - opex;
    const af = annuityFactor(cfg.finance.discountRate, life);
    const npv = plantNpv(cfg, capexTotal, annualCash, af);
    const crf = af > 0 ? 1 / af : 0;
    // Gross: full plant cost per kg of primary product. Net (LCOP): after crediting coproduct
    // revenue — can go negative for multi-product plants (e.g. brine hubs) whose coproducts pay for everything.
    const grossCost = annualKg > 0 ? (capexTotal * crf + opex) / annualKg : Infinity;
    const coproductCredit = annualKg > 0 ? coproductRevenue / annualKg : 0;
    const lcop = grossCost - coproductCredit;
    // Cost per kg by driver. Energy = PV + land + stores, captive buffers included (capital recovery
    // + O&M + replacements): what cheaper electricity would cut. effectiveEnergyUsdPerKWh is that
    // over the kWh used.
    const energyAnnual = (pvCapex + landCapex + processByTech.storage) * crf + pvOm + storageOm + storageReplacementUsdPerYear
      + addedEnergyUsd;
    const equipmentAnnual = (processCapex - processByTech.storage) * crf + equipmentOm;
    const perKg = v => (annualKg > 0 ? v / annualKg : Infinity);
    const costBreakdownUsdPerKg = {
      energy: perKg(energyAnnual),
      equipment: perKg(equipmentAnnual),
      feedstock: perKg(feedCost),
      other: perKg(otherVariable - addedEnergyUsd),
    };
    return {
      pathwayId: pathway.id,
      product: pathway.product,
      siteId: site.id,
      sizeKgPerDay,
      annualKg,
      scaleFactor: sf,
      scaleFactorByClass: sfByClass,
      capex: { total: capexTotal, process: processCapex, byTech: processByTech, pv: pvCapex, land: landCapex },
      refCapexByTech,
      // Installed $ per flowsheet unit (id → $), summing with 'balance:<class>' entries to the process
      // classes of this plant alone (captive suppliers and storage excluded).
      unitCapexUsd,
      // Seasonal fixes priced into this plant (also in unitCapexUsd as 'seasonal:…' and in other O&M).
      seasonal: needs ? {
        ...seasonal,
        // Installed amounts, after the solar resize (a sun-following host's chiller and RO margin are
        // oversized with it), so they match unitCapexUsd and the plant's capex.
        chillerUsd: Object.entries(unitCapexUsd).filter(([k]) => k.startsWith('seasonal:chiller:')).reduce((t, [, v]) => t + v, 0),
        roUsd: Object.entries(unitCapexUsd).filter(([k]) => k.startsWith('seasonal:ro:')).reduce((t, [, v]) => t + v, 0),
        tracingUsd: unitCapexUsd['seasonal:tracing'] || 0,
        chillerKWthByHost: Object.fromEntries(Object.entries(seasonal.chillerKWthByHost).map(([h, kW]) => [h, kW * (unitModes['seasonal:chiller:' + h] === 'flex' && design?.strategy === 'sun-following' ? design.flexNameplateFactor : 1)])),
        chillerKWth: Object.entries(seasonal.chillerKWthByHost).reduce((t, [h, kW]) => t + kW * (unitModes['seasonal:chiller:' + h] === 'flex' && design?.strategy === 'sun-following' ? design.flexNameplateFactor : 1), 0),
        medium: needs.medium.kind,
      } : null,
      // H₂ compression priced into this plant (unitCapexUsd 'compression:<consumer>', energy in other O&M).
      // Interconnecting lines: run, rack, and the electricity their pressure drop takes.
      piping,
      compression: compression ? {
        supplyBar: compression.supplyBar, basisBar: compression.basisBar, kWhPerKgH2: compression.kWhPerKgH2,
        consumers: compression.consumers,
        usd: Object.entries(unitCapexUsd).filter(([k]) => k.startsWith('compression:')).reduce((t, [, v]) => t + v, 0),
        shaftKW: Object.entries(compression.byConsumer).reduce((t, [c, b]) => t + b.kW24 * (unitModes['compression:' + c] === 'flex' && design?.strategy === 'sun-following' ? design.flexNameplateFactor : 1), 0),
        energyKWhPerYear: compression.energyKWhPerYear, energyUsdPerYear: compression.energyUsdPerYear,
      } : null,
      pvKWp,
      landHa,
      // The plant's land in solar-array kWp equivalent: what it takes from the site's land ceiling.
      landKWp: landHa / cfg.pv.landHaPerKWp,
      electricityKWhPerYear,
      opex: { total: opex, fixed: fixedOm, variable: variableOm },
      priceUsdPerKg: price,
      revenue,
      coproductRevenue,
      annualCash,
      lifeYears: life,
      npv,
      profitabilityIndex: capexTotal > 0 ? npv / capexTotal : 0,
      lcopUsdPerKg: lcop,
      grossCostUsdPerKg: grossCost,
      costBreakdownUsdPerKg,
      energyKWhPerKg: annualKg > 0 ? electricityKWhPerYear / annualKg : 0,
      effectiveEnergyUsdPerKWh: electricityKWhPerYear > 0 ? energyAnnual / electricityKWhPerYear : 0,
      costParts: { pvOm, storageOm, storageReplacement: storageReplacementUsdPerYear, equipmentOm, feedCost, otherVariable },
      coproductCreditUsdPerKg: coproductCredit,
      marginUsdPerKg: price - lcop,
      sales,
      materialKgPerYear: sales.reduce((sum, sale) => sum + (!ctx.isMaterial || ctx.isMaterial(sale.product) ? sale.kgPerYear : 0), 0),
      feedsKgPerYear,
      purchasedIntermediates,
      // Byproducts used on site instead of sold: { feedId, product, kgPerYear, savedUsdPerKg }.
      internalUse,
      // People and consumables behind the recipe's variable O&M (DEFAULTS.upkeep), captive suppliers included.
      upkeep,
      // supplierPlant: the captive unit as this plant folded it in (a captive unit can differ from the same
      // pathway built on its own: it takes no coproduct supplier of its own), scaled to what the plant uses
      // (sizedFactor; a unit built for its coproduct is taken as planned), its own captive units with it.
      integration: integration.map(({ unit, ...item }) => {
        const s = item.sizedFactor ?? 1;
        return {
          ...item,
          integration: scaleCaptive(unit.integration, s),
          supplierPlant: scaleSupplierPlant({
            sizeKgPerDay: unit.sizeKgPerDay,
            annualKg: unit.annualKg,
            lcopUsdPerKg: unit.lcopUsdPerKg,
            pvKWp: unit.pvKWp,
            landHa: unit.landHa,
            capex: unit.capex,
          }, s),
        };
      }),
      utilization: design ? {
        strategy: design.strategy,
        outputFactor: design.outputFactor,
        flexFullLoadHoursPerDay: design.flexFullLoadHoursPerDay,
        flexNameplateFactor: design.flexNameplateFactor,
        batteryKWh: design.batteryKWh,
        thermalKWh: design.thermalKWh,
        bufferUsd: design.bufferUsd,
        buffers: design.buffers,
        storageUsd: design.storageUsd,
        batteryUsd: design.batteryUsd,
        thermalUsd: design.thermalUsd,
        // The plant's heat rides a battery (true) or a brick store taking thermalStoreFactor × the priced brick.
        heatOnBattery: design.heatOnBattery,
        thermalStoreFactor: design.thermalStoreFactor,
        saltStoreShare: design.saltStoreShare,
        storageReplacementUsdPerYear,
        alternatives: design.alternatives,
        blocks: design.blocks,
      } : null,
    };
  }

  // ---------------------------------------------------------------------------
  // Simulation

  const mergeConfig = override => merge(DEFAULTS, override || {});

  function allowedPathways(cfg, pathways) {
    return (pathways || []).filter(p => p.refOutputKgPerDay > 0
      && (!cfg.build.allowPathways || cfg.build.allowPathways.includes(p.id)));
  }

  // sitesById covers every input site (brine recipes look up their reference site even when it is
  // not buildable); sites are the buildable ones.
  function normalizeInputs(input) {
    const cfg = mergeConfig(input.config);
    const sites = (input.sites || []).filter(site => site.pvKWhPerKWpDay > 0
      && (!cfg.build.allowSites || cfg.build.allowSites.includes(site.id)));
    return {
      cfg,
      markets: input.markets || {},
      sites,
      sitesById: new Map((input.sites || []).map(s => [s.id, s])),
      pathways: allowedPathways(cfg, input.pathways),
    };
  }

  function createState(cfg) {
    return {
      cash: cfg.finance.initialEquityUsd,
      equityInUsd: cfg.finance.initialEquityUsd,
      loans: [], // { principal, payment, yearsLeft }
      plants: [], // { id, pathwayId, siteId, product, sizeKgPerDay, builtYear, onlineYear, lifeYears, capexUsd, eval }
      cumRefUsd: Object.fromEntries(TECH_CLASSES.map(cls => [cls, 0])),
      lastReliefByMarket: {}, // market → price relief caused by the company last year (Terraform loop)
      nextId: 1,
      buildCapacityUsd: Number.isFinite(cfg.build.initialBuildUsdPerYear) ? cfg.build.initialBuildUsdPerYear : Infinity,
    };
  }

  // Materials floors for this year. With a bom, re-price each class's bill of materials at commodity
  // prices reduced by last year's market relief from the company's own supply; else static floors.
  function liveFloors(cfg, reliefByMarket) {
    const ii = cfg.idiotIndex || {};
    if (!ii.bom?.classes || !ii.bom?.commodities) return { floors: ii.floors || {}, commodityFactors: {} };
    const commodityFactors = {};
    for (const material of Object.keys(ii.bom.commodities)) {
      const link = ii.commodityMarkets?.[material];
      const relief = link ? (reliefByMarket?.[link.market] || 0) * (link.weight ?? 1) : 0;
      commodityFactors[material] = Math.max(0, 1 - relief);
    }
    const floors = {};
    for (const [cls, row] of Object.entries(ii.bom.classes)) {
      if (!row) continue;
      let materials = 0;
      for (const line of row.lines || []) {
        materials += (Number(line.kgPerUnit) || 0) * (Number(ii.bom.commodities[line.material]) || 0) * (commodityFactors[line.material] ?? 1);
      }
      // Materials the lines do not itemize (a design's bought-in parts), at today's prices.
      materials += Number(row.fixedMaterialsUsdPerUnit) || 0;
      floors[cls] = row.absolute
        ? { materialsUsdPerUnit: materials }
        : { floorFraction: row.todayUsdPerUnit > 0 ? materials / row.todayUsdPerUnit : 0 };
    }
    return { floors, commodityFactors };
  }

  // Cap a cost at its materials floor × the target idiot index (absolute $ per unit).
  function squashUsd(cfg, cls, usd, floors = cfg.idiotIndex?.floors) {
    const target = cfg.idiotIndex?.target;
    const materials = floors?.[cls]?.materialsUsdPerUnit;
    return target > 0 && materials > 0 ? Math.min(usd, materials * target) : usd;
  }
  // Same for a cost factor relative to today's recipe price (floorFraction = materials / today).
  function squashFactor(cfg, cls, factor, floors = cfg.idiotIndex?.floors) {
    const target = cfg.idiotIndex?.target;
    const ff = floors?.[cls]?.floorFraction;
    return target > 0 && ff > 0 ? Math.min(factor, ff * target) : factor;
  }

  function yearContext(cfg, markets, state, yearIndex, year, committedKg, extras = {}) {
    const costFactors = {};
    const rawFactors = {};
    const equipment = Number.isFinite(cfg.equipmentCostMultiplier) ? cfg.equipmentCostMultiplier : 1;
    const { floors, commodityFactors } = liveFloors(cfg, state.lastReliefByMarket);
    for (const cls of TECH_CLASSES) {
      const learned = techCostFactor(cfg.tech[cls] || {}, yearIndex, state.cumRefUsd[cls]);
      rawFactors[cls] = cls === 'storage' ? learned : learned * equipment;
      costFactors[cls] = cls === 'storage' ? learned : squashFactor(cfg, cls, learned * equipment, floors);
    }
    const pvUsdPerKWp = squashUsd(cfg, 'pv', pvCapexUsdPerKWp(cfg.pv, yearIndex), floors);
    // Storage prices for this year: learning/decline on the storage class, then the squeeze.
    const util = utilFor(cfg);
    const sf = costFactors.storage;
    const bufferUsdPerKg = {};
    for (const [substance, usd] of Object.entries(util.bufferUsdPerKg)) {
      bufferUsdPerKg[substance] = substance === 'H2'
        ? squashUsd(cfg, 'h2Storage', usd * sf, floors)
        : usd * squashFactor(cfg, 'process', sf, floors);
    }
    const storagePrices = {
      battery: squashUsd(cfg, 'battery', util.battery.usdPerKWh * sf, floors),
      thermal: squashUsd(cfg, 'thermalStore', util.thermal.usdPerKWh * sf, floors),
      // No materials floor is priced for the salt store: its salt alone, at 1.5× its price, costs about what
      // the whole brick store does at the frontier, so the design keeps brick there.
      steam: util.steamStore.usdPerKWh * sf,
      bufferUsdPerKg,
    };
    const shareOf = (product, extraKg = 0) => {
      const group = marketGroupOf(cfg, product);
      const demandT = marketDemandT(markets[group], year);
      if (!Number.isFinite(demandT)) return 0;
      return (groupKg(cfg, committedKg, group) + extraKg) / 1000 / demandT;
    };
    const priceFor = (product, fallback, extraKg = 0, country = null) => {
      if (!product && !(fallback > 0)) return 0;
      return realizedPrice(cfg, product ? markets[product] : null, fallback, shareOf(product, extraKg), country);
    };
    // Share-ceiling cap in kg/year per market group, memoized for the year.
    const caps = new Map();
    // null/undefined/'' means no share cap, as for the other optional build caps; 0 still means none allowed.
    const maxShare = cfg.build.maxMarketShare == null || cfg.build.maxMarketShare === '' ? Infinity : Number(cfg.build.maxMarketShare);
    const capKg = group => {
      if (!caps.has(group)) {
        const demandT = marketDemandT(markets[group], year);
        caps.set(group, Number.isFinite(demandT) && Number.isFinite(maxShare) ? maxShare * demandT * 1000 : Infinity);
      }
      return caps.get(group);
    };
    // Material counts toward abundance only if it serves a world market (by-product water does not).
    const isMaterial = product => Boolean(product && markets[marketGroupOf(cfg, product)]);
    return { cfg, yearIndex, year, costFactors, rawFactors, pvUsdPerKWp, storagePrices, floors, commodityFactors, priceFor, shareOf, capKg, isMaterial, designCache: new Map(), ...extras };
  }

  function marketGroupOf(cfg, product) {
    return (product && cfg.marketGroups?.[product]) || product;
  }

  // group → [group, ...member products], memoized per config object.
  const groupMembersCache = new WeakMap();
  function groupMembers(cfg, group) {
    let byGroup = groupMembersCache.get(cfg);
    if (!byGroup) {
      byGroup = new Map();
      for (const [member, target] of Object.entries(cfg.marketGroups || {})) {
        if (!byGroup.has(target)) byGroup.set(target, [target]);
        byGroup.get(target).push(member);
      }
      groupMembersCache.set(cfg, byGroup);
    }
    return byGroup.get(group) || [group];
  }

  function groupKg(cfg, kgByProduct, group) {
    let total = 0;
    for (const product of groupMembers(cfg, group)) total += kgByProduct[product] || 0;
    return total;
  }

  function addTo(map, key, value) {
    if (!key) return;
    map[key] = (map[key] || 0) + value;
  }

  // Committed annual kg per sold product of every plant not yet retired (operating or under
  // construction): drives share caps and prices for new builds.
  function committedOutput(state, year) {
    const out = {};
    for (const plant of state.plants) {
      if (year >= plant.onlineYear + plant.lifeYears) continue;
      for (const sale of plant.eval.sales) addTo(out, sale.product, sale.kgPerYear);
    }
    return out;
  }

  function candidateSizes(cfg, pathway) {
    const sizes = new Set();
    for (const m of cfg.build.sizeMultiples) {
      const size = Math.min(cfg.build.maxPlantKgPerDay, pathway.refOutputKgPerDay * m);
      if (size > 0) sizes.add(size);
    }
    return [...sizes].sort((a, b) => a - b);
  }

  // Market groups a pathway's plants can sell into, including captive suppliers' coproducts.
  function candidateGroups(cfg, pathway, suppliers) {
    const groups = productGroups(cfg, pathway);
    const feedProducts = cfg.integration?.feedProducts || {};
    const seen = new Set([pathway.id]);
    // Every level of captive supply: a supplier's supplier sells its byproducts beside the plant too.
    const walk = (p, depth) => {
      if (depth >= (cfg.integration?.maxDepth ?? 1)) return;
      for (const feed of p.feeds || []) {
        for (const supplier of suppliers.get(feedProducts[feed.id]) || []) {
          if (seen.has(supplier.id)) continue;
          seen.add(supplier.id);
          for (const group of productGroups(cfg, supplier)) groups.add(group);
          walk(supplier, depth + 1);
        }
      }
    };
    walk(pathway, 0);
    return groups;
  }

  function productGroups(cfg, pathway) {
    const groups = new Set([marketGroupOf(cfg, pathway.product)]);
    for (const co of pathway.coproducts || []) if (co.product) groups.add(marketGroupOf(cfg, co.product));
    return groups;
  }

  // Every product a plant sells (primary, coproducts, captive suppliers' coproducts) must stay
  // under the share ceiling.
  function salesFit(cfg, ctx, ev, committedKg) {
    if (!ev.salesByGroup) {
      const add = new Map();
      for (const sale of ev.sales) {
        if (!sale.product) continue;
        const group = marketGroupOf(cfg, sale.product);
        add.set(group, (add.get(group) || 0) + sale.kgPerYear);
      }
      ev.salesByGroup = [...add];
    }
    for (const [group, kg] of ev.salesByGroup) {
      if (groupKg(cfg, committedKg, group) + kg > ctx.capKg(group)) return false;
    }
    return true;
  }

  // Per-run candidate structure: compatible sites and size ladder per pathway.
  function buildCandidates(cfg, pathways, sites, sitesById, suppliers) {
    return pathways.map(pathway => ({
      pathway,
      group: marketGroupOf(cfg, pathway.product),
      groups: candidateGroups(cfg, pathway, suppliers),
      sites: sites.filter(site => siteAllowsPathway(site, pathway, sitesById)),
      sizes: candidateSizes(cfg, pathway),
    })).filter(item => item.sites.length && item.sizes.length);
  }

  // Re-price a cached plant evaluation after market shares moved: costs, design and integration
  // are market-independent for the year; only prices, revenue and NPV change.
  function repriceEval(ev, ctx) {
    const price = ctx.priceFor(ev.product, null, ev.annualKg, ctx.sitesById?.get(ev.siteId)?.country);
    let coproductRevenue = 0;
    for (let i = 1; i < ev.sales.length; i += 1) {
      const sale = ev.sales[i];
      coproductRevenue += sale.kgPerYear * ctx.priceFor(sale.product, sale.fallbackUsdPerKg, sale.kgPerYear);
    }
    const revenue = ev.annualKg * price + coproductRevenue;
    const annualCash = revenue - ev.opex.total;
    const npv = plantNpv(ctx.cfg, ev.capex.total, annualCash, annuityFactor(ctx.cfg.finance.discountRate, ev.lifeYears));
    const coproductCredit = ev.annualKg > 0 ? coproductRevenue / ev.annualKg : 0;
    const lcop = ev.grossCostUsdPerKg - coproductCredit;
    return {
      ...ev,
      priceUsdPerKg: price,
      revenue,
      coproductRevenue,
      annualCash,
      npv,
      profitabilityIndex: ev.capex.total > 0 ? npv / ev.capex.total : 0,
      lcopUsdPerKg: lcop,
      coproductCreditUsdPerKg: coproductCredit,
      marginUsdPerKg: price - lcop,
    };
  }

  const lifetimeKgPerUsd = ev => (ev.capex.total > 0 ? (ev.materialKgPerYear * ev.lifeYears) / ev.capex.total : 0);

  // cache: pathway id → Map(site|size → { ev, stamp }); an evaluation's costs hold for the year, and a
  // stale stamp (a build moved one of its markets) only re-prices it.
  function pickBuild(cfg, ctx, candidates, committedKg, budgetUsd, sitePvKWp, cache, capexRoomUsd) {
    const capOf = site => sitePvCapKWp(site, cfg);
    // The flat per-site cap (build.maxPvGWpPerSite) counts each plant in its own array's kWp; the land
    // ceiling counts land, in the scenario array's kWp (ctx.siteOwnKWp: what the flat cap has used).
    const flatCap = Number(cfg.build.maxPvGWpPerSite) > 0 ? cfg.build.maxPvGWpPerSite * 1e6 : Infinity;
    const arrayCtxs = [{ ctx, choice: ctx.arrays?.length ? cfg.pv.choice || null : null }, ...(ctx.arrays || [])];
    // A plant on another array: its land in the scenario array's kWp (the unit of the sites' ceilings).
    const onArray = (ev, a, i) => {
      ev.ownLandKWp = ev.landKWp;
      if (i > 0) ev.landKWp = ev.landHa / cfg.pv.landHaPerKWp;
      ev.arrayChoice = a.choice;
      return ev;
    };
    // Pass 1: feasible (NPV ≥ 0, hurdle met) and affordable options; per pathway × site, sizes
    // are ascending and stop at the first that breaks a site or market ceiling.
    const feasible = [];
    for (const { pathway, group, sites: pathwaySites, sizes } of candidates) {
      let pathwayCache = cache.get(pathway.id);
      if (!pathwayCache) {
        pathwayCache = new Map();
        cache.set(pathway.id, pathwayCache);
      }
      const headroomKg = ctx.capKg(group) - groupKg(cfg, committedKg, group);
      if (!(headroomKg > 0)) continue;
      const stamp = cache.stamps.get(pathway.id) || 0;
      for (const site of pathwaySites) {
        const pvRoomKWp = capOf(site) - (sitePvKWp[site.id] || 0);
        if (!(pvRoomKWp > 0)) continue;
        for (const size of sizes) {
          if (size * 365 > headroomKg) break;
          const key = site.id + '|' + size;
          let entry = pathwayCache.get(key);
          if (!entry) {
            // The plant on the scenario's array and on each other array on offer (ctx.arrays): separate
            // options, so the score below weighs a tracker's longer day against the land it takes.
            // A plant that makes a feed on site also comes as the plant that buys it: the captive unit's
            // byproducts may have no room left in their markets when the plant's own product still does.
            const evs = [];
            arrayCtxs.forEach((a, i) => {
              const ev = onArray(evaluatePlant(pathway, site, size, a.ctx), a, i);
              ev.ctxIndex = i;
              evs.push(ev);
              if (ev.integration.length && a.ctx.cfg.integration.mode !== 'always' && !cfg.build.infiniteSourcesOnly) {
                const bought = onArray(evaluatePlant(pathway, site, size, { ...a.ctx, suppliers: null }), a, i);
                bought.ctxIndex = i;
                evs.push(bought);
              }
            });
            entry = { evs, stamp };
            pathwayCache.set(key, entry);
          } else if (entry.stamp !== stamp) {
            entry = { evs: entry.evs.map(ev => Object.assign(repriceEval(ev, arrayCtxs[ev.ctxIndex].ctx), { ctxIndex: ev.ctxIndex })), stamp };
            pathwayCache.set(key, entry);
          }
          let fits = false;
          for (const ev of entry.evs) {
            if (ev.landKWp > pvRoomKWp) continue;
            if (ev.ownLandKWp > flatCap - (ctx.siteOwnKWp?.[site.id] || 0)) continue;
            if (cfg.build.infiniteSourcesOnly && ev.purchasedIntermediates.length) continue;
            fits = true;
            if (!(ev.npv >= 0) || ev.profitabilityIndex < cfg.build.minProfitabilityIndex) continue;
            if (ev.capex.total * (1 - cfg.finance.debtFraction) > budgetUsd) continue;
            if (ev.capex.total > capexRoomUsd) continue;
            feasible.push(ev);
          }
          if (!fits) break;
        }
      }
    }
    if (!feasible.length) return null;
    // Pass 2: score, then take the best option that also fits every market it sells into.
    let score;
    if (cfg.objective === 'profit') {
      score = ev => ev.npv;
    } else {
      let lambda = 0;
      for (const ev of feasible) lambda = Math.max(lambda, lifetimeKgPerUsd(ev));
      const value = ev => ev.materialKgPerYear * ev.lifeYears + lambda * ev.npv;
      if (cfg.abundanceScore === 'absolute') {
        score = value;
      } else {
        // Resource-weighted (multi-knapsack greedy): lifetime material value per share of this
        // year's scarce resources it uses — equity budget, construction capacity, and the solar
        // room left across all sites. Whichever is tightest dominates: capital early, solar later.
        let pvRoom = 0;
        const seen = new Set();
        for (const c of candidates) {
          for (const site of c.sites) {
            if (seen.has(site.id)) continue;
            seen.add(site.id);
            pvRoom += Math.max(0, capOf(site) - (sitePvKWp[site.id] || 0));
          }
        }
        const debtFree = 1 - cfg.finance.debtFraction;
        // build.landForesight: ration the remaining solar room evenly over the years left, so land that
        // will bind later weighs on this year's choice (true or 1: the years left; a positive number scales it).
        // 'adaptive': the weight rises from 1 toward the years left only as land use comes on course to
        // run out: last year's land take, continued (× build.landForesightGrowth a year) over the years
        // left, against the room that remains. While capital binds and land is plentiful it stays near 1.
        const yearsLeft = Math.max(1, cfg.years - ctx.yearIndex);
        let landWeight = 1;
        if (cfg.build.landForesight === 'adaptive') {
          const g = Math.max(1, Number(cfg.build.landForesightGrowth) || 1);
          const ahead = g === 1 ? yearsLeft : (g ** yearsLeft - 1) / (g - 1);
          const scarcity = pvRoom > 0 && Number.isFinite(pvRoom) ? Math.min(1, ((ctx.lastLandKWp || 0) * ahead) / pvRoom) : 0;
          landWeight = 1 + (yearsLeft - 1) * scarcity;
        } else {
          const foresight = cfg.build.landForesight === true ? 1 : Math.max(0, Number(cfg.build.landForesight) || 0);
          if (foresight > 0) landWeight = yearsLeft * foresight;
        }
        score = ev => {
          const use = (budgetUsd > 0 ? ev.capex.total * debtFree / budgetUsd : 0)
            + (Number.isFinite(capexRoomUsd) && capexRoomUsd > 0 ? ev.capex.total / capexRoomUsd : 0)
            + (Number.isFinite(pvRoom) && pvRoom > 0 ? landWeight * ev.landKWp / pvRoom : 0);
          return use > 0 ? value(ev) / use : value(ev);
        };
      }
    }
    // Best-scoring option that also fits every market it sells into. Linear argmax with
    // rejection (salesFit rarely fails), instead of sorting every option on every pick.
    const scores = feasible.map(score);
    for (;;) {
      let bestIndex = -1;
      for (let i = 0; i < feasible.length; i += 1) {
        if (!(scores[i] > -Infinity)) continue;
        if (bestIndex < 0) { bestIndex = i; continue; }
        const d = scores[i] - scores[bestIndex];
        // Near-ties go to the larger plant: with size-independent costs every size scores within a
        // fraction of a percent (a plant's own output nudges its price), and a myopic pick would
        // otherwise build thousands of the smallest.
        const tie = Math.abs(d) <= 1e-3 * Math.max(Math.abs(scores[i]), Math.abs(scores[bestIndex]));
        // The same plant on two arrays, tied: the one on less land.
        const bigger = feasible[i].sizeKgPerDay !== feasible[bestIndex].sizeKgPerDay
          ? feasible[i].sizeKgPerDay > feasible[bestIndex].sizeKgPerDay
          : feasible[i].pathwayId === feasible[bestIndex].pathwayId && feasible[i].siteId === feasible[bestIndex].siteId
            && feasible[i].landKWp < feasible[bestIndex].landKWp;
        if (tie ? bigger : d > 0) bestIndex = i;
      }
      if (bestIndex < 0) return null;
      if (salesFit(cfg, ctx, feasible[bestIndex], committedKg)) return feasible[bestIndex];
      scores[bestIndex] = -Infinity;
    }
  }

  function simulateCompany(input = {}) {
    const { cfg, markets, sites, sitesById, pathways } = normalizeInputs(input);
    const pathwaysById = new Map(pathways.map(p => [p.id, p]));
    const state = createState(cfg);
    const timeline = [];
    let minCash = state.cash;
    const suppliers = captiveSuppliers(cfg, pathways);
    const candidates = buildCandidates(cfg, pathways, sites, sitesById, suppliers);
    // Other solar arrays on offer per plant (pv.variants, from the array design's choice of mounting), with
    // build.arrayPerPlant: each plant may be built on the scenario's array or on one of these.
    const arrays = (cfg.build.arrayPerPlant ? cfg.pv?.variants || [] : []).map(v => {
      const vCfg = mergeConfig({ ...(input.config || {}), pv: { ...v.pv, variants: null }, idiotIndex: { ...(input.config?.idiotIndex || {}), ...(v.idiotIndex || {}) } });
      return { choice: v.choice, cfg: vCfg, suppliers: captiveSuppliers(vCfg, pathways) };
    });
    let cumulativeMaterialT = 0;

    // input.onProgress(yearsDone, yearsTotal): optional, for progress reporting (the app's worker).
    const onProgress = typeof input.onProgress === 'function' ? input.onProgress : null;
    for (let yearIndex = 0; yearIndex < cfg.years; yearIndex += 1) {
      if (onProgress) onProgress(yearIndex, cfg.years);
      const year = cfg.startYear + yearIndex;
      const raise = (cfg.finance.equityRaises || []).filter(item => item.year === year)
        .reduce((sum, item) => sum + (Number(item.usd) || 0), 0);
      state.cash += raise;
      state.equityInUsd += raise;

      // 1–2. Operate plants online this year at prices set by operating output share.
      const operating = state.plants.filter(plant => plant.onlineYear <= year
        && year < plant.onlineYear + plant.lifeYears);
      const operatingKg = {};
      for (const plant of operating) {
        for (const sale of plant.eval.sales) addTo(operatingKg, sale.product, sale.kgPerYear);
      }
      const opCtx = yearContext(cfg, markets, state, yearIndex, year, operatingKg);
      let revenue = 0;
      let opex = 0;
      const revenueByProduct = {};
      const priceByProduct = {};
      const feedTByOrigin = {};
      const captiveTByProduct = {};
      let pvKWp = 0;
      let landHa = 0;
      let electricityKWh = 0;
      for (const plant of operating) {
        let plantRevenue = 0;
        for (const sale of plant.eval.sales) {
          const price = opCtx.priceFor(sale.product, sale.fallbackUsdPerKg, 0, sale.product === plant.eval.product ? opCtx.sitesById?.get(plant.eval.siteId)?.country : null);
          plantRevenue += sale.kgPerYear * price;
          addTo(revenueByProduct, sale.product || sale.id, sale.kgPerYear * price);
          if (sale.product) priceByProduct[sale.product] = price;
        }
        const addCaptive = items => {
          for (const item of items || []) {
            addTo(captiveTByProduct, item.product, item.kgPerDay * 365 / 1000);
            addCaptive(item.integration);
          }
        };
        addCaptive(plant.eval.integration);
        // Opex is fixed at build (fixed O&M on built capex; feed prices static).
        revenue += plantRevenue;
        opex += plant.eval.opex.total;
        pvKWp += plant.eval.pvKWp;
        landHa += plant.eval.landHa;
        electricityKWh += plant.eval.electricityKWhPerYear;
        for (const feed of plant.eval.feedsKgPerYear) addTo(feedTByOrigin, feed.origin, feed.kg / 1000);
      }

      // 3. Debt service.
      let debtService = 0;
      let interest = 0;
      for (const loan of state.loans) {
        if (loan.yearsLeft <= 0) continue;
        const int = loan.principal * cfg.finance.debtRate;
        const pay = Math.min(loan.payment, loan.principal + int);
        loan.principal = Math.max(0, loan.principal + int - pay);
        loan.yearsLeft -= 1;
        debtService += pay;
        interest += int;
      }
      const operatingCash = revenue - opex;
      state.cash += operatingCash - debtService;

      // 4. Build.
      const committedKg = committedOutput(state, year);
      const built = [];
      let capexSpent = 0;
      let debtRaised = 0;
      let budget = Math.max(0, state.cash - cfg.finance.cashReserveUsd);
      const sitePvKWp = {};
      const siteOwnKWp = {};
      for (const plant of state.plants) {
        if (year < plant.onlineYear + plant.lifeYears) {
          sitePvKWp[plant.siteId] = (sitePvKWp[plant.siteId] || 0) + plant.eval.landKWp;
          siteOwnKWp[plant.siteId] = (siteOwnKWp[plant.siteId] || 0) + (plant.eval.ownLandKWp ?? plant.eval.landKWp);
        }
      }
      // Cost factors are fixed for the year (this year's learning lowers next year's costs);
      // prices read committedKg live, so only evaluations touching a built plant's markets go stale.
      const ctx = yearContext(cfg, markets, state, yearIndex, year, committedKg, { suppliers, sitesById });
      ctx.siteOwnKWp = siteOwnKWp;
      ctx.lastLandKWp = state.lastLandKWp || 0;
      let landBuiltKWp = 0;
      ctx.arrays = arrays.map(a => ({ choice: a.choice, ctx: yearContext(a.cfg, markets, state, yearIndex, year, committedKg, { suppliers: a.suppliers, sitesById }) }));
      const cache = new Map();
      cache.stamps = new Map(); // pathway id → price-staleness stamp (see repriceEval)
      const buildCapacityUsd = state.buildCapacityUsd;
      const maxPlants = Number.isFinite(cfg.build.maxPlantsPerYear) ? cfg.build.maxPlantsPerYear : 10000;
      for (let n = 0; n < maxPlants; n += 1) {
        const choice = pickBuild(cfg, ctx, candidates, committedKg, budget, sitePvKWp, cache, buildCapacityUsd - capexSpent);
        if (!choice) break;
        const pathway = pathwaysById.get(choice.pathwayId);
        const debt = choice.capex.total * cfg.finance.debtFraction;
        const equity = choice.capex.total - debt;
        budget -= equity;
        state.cash -= equity;
        capexSpent += choice.capex.total;
        if (debt > 0) {
          const term = cfg.finance.debtTermYears;
          const payment = debt / annuityFactor(cfg.finance.debtRate, term);
          state.loans.push({ principal: debt, payment, yearsLeft: term });
          debtRaised += debt;
        }
        for (const cls of TECH_CLASSES) state.cumRefUsd[cls] += choice.refCapexByTech[cls];
        const plant = {
          id: state.nextId++,
          pathwayId: pathway.id,
          siteId: choice.siteId,
          product: pathway.product,
          sizeKgPerDay: choice.sizeKgPerDay,
          builtYear: year,
          onlineYear: year + (cfg.build.leadTimeYears || 0),
          lifeYears: choice.lifeYears,
          capexUsd: choice.capex.total,
          arrayChoice: choice.arrayChoice || null,
          eval: choice,
        };
        state.plants.push(plant);
        const touched = new Set(choice.sales.filter(sale => sale.product).map(sale => marketGroupOf(cfg, sale.product)));
        for (const other of candidates) {
          if (![...other.groups].some(group => touched.has(group))) continue;
          // Its markets moved: cached costs stay valid for the year; prices are refreshed on next use.
          cache.stamps.set(other.pathway.id, (cache.stamps.get(other.pathway.id) || 0) + 1);
        }
        sitePvKWp[plant.siteId] = (sitePvKWp[plant.siteId] || 0) + choice.landKWp;
        siteOwnKWp[plant.siteId] = (siteOwnKWp[plant.siteId] || 0) + (choice.ownLandKWp ?? choice.landKWp);
        landBuiltKWp += choice.landKWp;
        for (const sale of choice.sales) addTo(committedKg, sale.product, sale.kgPerYear);
        built.push({
          plantId: plant.id,
          pathwayId: plant.pathwayId,
          siteId: plant.siteId,
          product: plant.product,
          sizeKgPerDay: plant.sizeKgPerDay,
          capexUsd: choice.capex.total,
          npvUsd: choice.npv,
          lcopUsdPerKg: choice.lcopUsdPerKg,
          priceUsdPerKg: choice.priceUsdPerKg,
          integration: choice.integration,
          arrayChoice: choice.arrayChoice || null,
        });
      }

      state.lastLandKWp = landBuiltKWp;
      // Next year's construction capacity grows from what was actually built this year.
      if (Number.isFinite(cfg.build.initialBuildUsdPerYear)) {
        state.buildCapacityUsd = Math.max(
          cfg.build.initialBuildUsdPerYear,
          capexSpent * (1 + (cfg.build.buildGrowthPerYear || 0)),
          Number.isFinite(buildCapacityUsd) ? buildCapacityUsd * (cfg.build.buildCapacityRetention || 0) : 0,
        );
      }
      const debtOutstanding = state.loans.reduce((sum, loan) => sum + loan.principal, 0);
      const bookValue = state.plants.reduce((sum, plant) => {
        const age = year + 1 - plant.builtYear;
        return sum + plant.capexUsd * Math.max(0, 1 - age / (plant.lifeYears + (plant.onlineYear - plant.builtYear)));
      }, 0);
      minCash = Math.min(minCash, state.cash);
      const outputTByProduct = {};
      const shareByProduct = {};
      const shareByMarket = {};
      const demandTByMarket = {};
      for (const [product, kg] of Object.entries(operatingKg)) {
        outputTByProduct[product] = kg / 1000;
        const group = marketGroupOf(cfg, product);
        const demandT = marketDemandT(markets[group], year);
        shareByProduct[product] = Number.isFinite(demandT) ? groupKg(cfg, operatingKg, group) / 1000 / demandT : null;
        if (Number.isFinite(demandT)) {
          shareByMarket[group] = shareByProduct[product];
          demandTByMarket[group] = demandT;
        }
      }
      const priceReliefByMarket = {};
      // A market group's relief is that of its largest-selling member, against the group's own price.
      const reliefKg = {};
      for (const [product, price] of Object.entries(priceByProduct)) {
        const group = marketGroupOf(cfg, product);
        const p0 = Number(markets[group]?.priceUsdPerKg ?? markets[product]?.priceUsdPerKg);
        const t = outputTByProduct[product] || 0;
        if (!(p0 > 0) || (reliefKg[group] ?? -1) >= t) continue;
        reliefKg[group] = t;
        priceReliefByMarket[group] = Math.max(0, 1 - price / p0);
      }
      const materialTPerYear = Object.entries(outputTByProduct)
        .reduce((sum, [product, t]) => sum + (markets[marketGroupOf(cfg, product)] ? t : 0), 0);
      cumulativeMaterialT += materialTPerYear;
      // The Terraform loop: this year's relief re-prices next year's materials floors.
      state.lastReliefByMarket = priceReliefByMarket;
      timeline.push({
        year,
        materialTPerYear,
        cumulativeMaterialT,
        priceReliefByMarket,
        equityRaisedUsd: raise,
        revenueUsd: revenue,
        opexUsd: opex,
        operatingCashUsd: operatingCash,
        interestUsd: interest,
        debtServiceUsd: debtService,
        capexUsd: capexSpent,
        buildCapacityUsd: Number.isFinite(buildCapacityUsd) ? buildCapacityUsd : null,
        debtRaisedUsd: debtRaised,
        cashUsd: state.cash,
        debtUsd: debtOutstanding,
        bookValueUsd: bookValue,
        netAssetsUsd: state.cash + bookValue - debtOutstanding,
        plantsOperating: operating.length,
        plantsTotal: state.plants.length,
        built,
        outputTByProduct,
        revenueByProduct,
        priceByProduct,
        shareByProduct,
        shareByMarket,
        demandTByMarket,
        feedTByOrigin,
        captiveTByProduct,
        pvGWp: pvKWp / 1e6,
        landHa,
        electricityTWh: electricityKWh / 1e9,
        pvCapexUsdPerKWp: opCtx.pvUsdPerKWp,
        solarUsdPerKWh: solarLcoe(cfg.pv, cfg.finance, opCtx.pvUsdPerKWp),
        costFactors: { ...opCtx.costFactors },
        rawFactors: { ...opCtx.rawFactors },
        storagePrices: opCtx.storagePrices,
        commodityPriceFactors: { ...opCtx.commodityFactors },
        materialsFloors: Object.fromEntries(Object.entries(opCtx.floors || {}).map(([cls, f]) => [cls, f.materialsUsdPerUnit ?? f.floorFraction])),
      });
    }

    const last = timeline[timeline.length - 1] || {};
    return {
      config: cfg,
      timeline,
      plants: state.plants.map(plant => ({
        id: plant.id,
        pathwayId: plant.pathwayId,
        siteId: plant.siteId,
        product: plant.product,
        sizeKgPerDay: plant.sizeKgPerDay,
        builtYear: plant.builtYear,
        onlineYear: plant.onlineYear,
        retireYear: plant.onlineYear + plant.lifeYears, // first year it no longer operates
        capexUsd: plant.capexUsd,
        pvKWp: plant.eval.pvKWp,
        landHa: plant.eval.landHa,
        // The solar array the plant was built on, when the array design offers a choice.
        arrayChoice: plant.arrayChoice || null,
        npvAtBuildUsd: plant.eval.npv,
        integration: plant.eval.integration,
      })),
      summary: {
        objective: cfg.objective,
        years: cfg.years,
        finalMaterialTPerYear: last.materialTPerYear || 0,
        cumulativeMaterialT: last.cumulativeMaterialT || 0,
        materialsCount: Object.keys(last.outputTByProduct || {}).length,
        equityInUsd: state.equityInUsd,
        totalCapexUsd: state.plants.reduce((sum, plant) => sum + plant.capexUsd, 0),
        plants: state.plants.length,
        finalRevenueUsd: last.revenueUsd || 0,
        finalOperatingCashUsd: last.operatingCashUsd || 0,
        finalNetAssetsUsd: last.netAssetsUsd || 0,
        equityMultiple: state.equityInUsd > 0 ? (last.netAssetsUsd || 0) / state.equityInUsd : null,
        minCashUsd: minCash,
        finalPvGWp: last.pvGWp || 0,
        finalLandHa: last.landHa || 0,
        productsMade: Object.keys(last.outputTByProduct || {}),
      },
    };
  }

  // Best evaluation of a pathway over the compatible sites; better(a, b) is true when a beats b.
  // Skips plants that still buy an intermediate when build.infiniteSourcesOnly is set.
  function bestSite(pathway, sites, sizeKgPerDay, ctx, better) {
    let best = null;
    for (const site of sites) {
      if (!siteAllowsPathway(site, pathway, ctx.sitesById)) continue;
      const ev = evaluatePlant(pathway, site, sizeKgPerDay, ctx);
      if (ctx.cfg.build.infiniteSourcesOnly && ev.purchasedIntermediates.length) continue;
      if (!best || better(ev, best)) best = ev;
    }
    return best;
  }

  // Static snapshot: best site per pathway at a given size multiple, year 0 costs, no market share.
  // The plant size a ranking or the scoreboard prices a recipe at: `multiple` × its reference output, or,
  // with `atSourceSize`, the size of the plant its costliest-to-shrink unit was priced from where that is
  // larger (a unit's `capexRefKgPerDay`, in kg/day of the recipe's product). A cement line is judged at
  // 2 Mt/yr, not at 100 t/day, which nobody builds.
  function rankSizeKgPerDay(cfg, pathway, multiple, atSourceSize) {
    let size = pathway.refOutputKgPerDay * multiple;
    if (atSourceSize) {
      for (const n of pathway.flowsheet?.nodes || []) if (Number(n.capexRefKgPerDay) > size) size = Number(n.capexRefKgPerDay);
    }
    return Math.min(cfg.build.maxPlantKgPerDay, size);
  }

  function rankOpportunities(input = {}, opts = {}) {
    const { cfg, markets, sites, sitesById, pathways } = normalizeInputs(input);
    const yearIndex = Number(opts.yearIndex) || 0;
    const state = createState(cfg);
    const ctx = yearContext(cfg, markets, state, yearIndex, cfg.startYear + yearIndex, {}, {
      suppliers: captiveSuppliers(cfg, pathways),
      sitesById,
    });
    const multiple = Number(opts.sizeMultiple) || 1;
    const rows = [];
    const only = opts.pathwayIds ? new Set(opts.pathwayIds) : null;
    for (const pathway of pathways) {
      if (only && !only.has(pathway.id)) continue;
      const size = rankSizeKgPerDay(cfg, pathway, multiple, opts.atSourceSize);
      const best = bestSite(pathway, opts.siteFilter ? sites.filter(opts.siteFilter) : sites, size, ctx, (a, b) => a.lcopUsdPerKg < b.lcopUsdPerKg);
      if (!best) continue;
      const infinite = (pathway.feeds || []).reduce((sum, feed) => sum
        + (INFINITE_ORIGINS.includes(feed.origin) ? Number(feed.kgPerKg) || 0 : 0), 0);
      const totalFeed = (pathway.feeds || []).reduce((sum, feed) => sum + (Number(feed.kgPerKg) || 0), 0);
      rows.push({
        ...best,
        name: pathway.name,
        electricityKWhPerKg: pathway.electricityKWhPerKg,
        infiniteSourceShare: pathway.infiniteSourceShare ?? (totalFeed > 0 ? infinite / totalFeed : 1),
        worldDemandT: marketDemandT(markets[pathway.product], ctx.year),
      });
    }
    rows.sort((a, b) => b.marginUsdPerKg / (b.priceUsdPerKg || 1) - a.marginUsdPerKg / (a.priceUsdPerKg || 1));
    return rows;
  }

  // One pathway at one site in a given year, with no company market share (list prices).
  // Cost factors and PV price default to the exogenous decline only (no company learning);
  // pass opts.costFactors / rawFactors / storagePrices / pvUsdPerKWp (a simulateCompany timeline
  // row) to price that year as the simulation did. Integration (make vs buy) follows cfg.integration.
  // Returns evaluatePlant()'s result, or null when the pathway/site is unknown or incompatible.
  function evaluateAtYear(input, pathwayId, siteId, sizeKgPerDay, yearIndex = 0, opts = {}) {
    const { cfg, markets, sitesById, pathways } = normalizeInputs(input);
    const pathway = (input.pathways || []).find(p => p.id === pathwayId);
    const site = sitesById.get(siteId);
    if (!pathway || !site || !siteAllowsPathway(site, pathway, sitesById)) return null;
    const ctx = yearContext(cfg, markets, createState(cfg), yearIndex, cfg.startYear + yearIndex, {}, {
      suppliers: captiveSuppliers(cfg, pathways),
      sitesById,
    });
    if (opts.costFactors) ctx.costFactors = { ...ctx.costFactors, ...opts.costFactors };
    if (opts.rawFactors) ctx.rawFactors = { ...ctx.rawFactors, ...opts.rawFactors };
    if (opts.storagePrices) ctx.storagePrices = opts.storagePrices;
    if (Number.isFinite(opts.pvUsdPerKWp)) ctx.pvUsdPerKWp = opts.pvUsdPerKWp;
    return evaluatePlant(pathway, site, sizeKgPerDay, ctx);
  }

  // ---------------------------------------------------------------------------
  // Energy break-even: the solar electricity price ($/kWh at the reference yield) at which each
  // pathway's best site (highest NPV) reaches NPV = 0 at year-0 equipment, feedstock and storage costs.
  //   limitedBy 'not-energy': even free electricity does not make it feasible (equipment, feedstock
  //     or price is the barrier); breakevenUsdPerKWh = null.
  //   limitedBy 'feasible-at-any-price': still feasible at opts.maxUsdPerKWh; breakevenUsdPerKWh = that cap.
  //   limitedBy 'energy': breakevenUsdPerKWh found by bisection.
  function energyBreakevens(input = {}, opts = {}) {
    const base = mergeConfig(input.config);
    const maxUsdPerKWh = opts.maxUsdPerKWh ?? 0.5;
    const sizeMultiple = Number(opts.sizeMultiple) || 100;
    const allSites = (input.sites || []).filter(s => s.pvKWhPerKWpDay > 0
      && (!base.build.allowSites || base.build.allowSites.includes(s.id)));
    const sitesById = new Map((input.sites || []).map(s => [s.id, s]));
    const pathways = allowedPathways(base, input.pathways);
    const ids = opts.pathwayIds ? new Set(opts.pathwayIds) : null;
    const suppliers = captiveSuppliers(base, pathways);
    // A break-even unlocks a market's whole tonnage, so a laddered market is priced at its bulk
    // (bottom) tier here, not at the premium tier a single plant could sell into.
    const markets = Object.fromEntries(Object.entries(input.markets || {}).map(([k, m]) => [k, m?.priceLadder?.length
      ? { ...m, priceLadder: null, priceUsdPerKg: m.priceLadder[m.priceLadder.length - 1].usdPerKg, priceElasticity: 0 }
      : m]));
    const ctxFor = usdPerKWh => {
      // The electricity price is the scanned variable, so the idiot-index squeeze must not cap PV here
      // (it still applies to equipment and storage).
      const cfg = merge(base, {
        pv: { capexUsdPerKWp: pvCapexFromLcoe(usdPerKWh, base.pv, base.finance), floorUsdPerKWp: 0 },
        idiotIndex: {
          floors: { ...(base.idiotIndex?.floors || {}), pv: undefined },
          bom: base.idiotIndex?.bom ? { ...base.idiotIndex.bom, classes: { ...base.idiotIndex.bom.classes, pv: undefined } } : null,
        },
      });
      return yearContext(cfg, markets, createState(cfg), 0, cfg.startYear, {}, { suppliers, sitesById });
    };
    const bestAt = (pathway, ctx) => bestSite(pathway, allSites,
      rankSizeKgPerDay(base, pathway, sizeMultiple, opts.atSourceSize !== false), ctx, (a, b) => a.npv > b.npv);
    const ctxCache = new Map();
    const ctxAt = usdPerKWh => {
      const key = usdPerKWh.toPrecision(6);
      if (!ctxCache.has(key)) ctxCache.set(key, ctxFor(usdPerKWh));
      return ctxCache.get(key);
    };
    const rows = [];
    const todayUsdPerKWh = solarLcoe(base.pv, base.finance);
    for (const pathway of pathways) {
      if (ids && !ids.has(pathway.id)) continue;
      const atZero = bestAt(pathway, ctxAt(0));
      if (!atZero) continue;
      const today = bestAt(pathway, ctxAt(todayUsdPerKWh));
      const row = {
        pathwayId: pathway.id,
        product: pathway.product,
        siteId: atZero.siteId,
        energyKWhPerKg: today?.energyKWhPerKg ?? atZero.energyKWhPerKg,
        todayUsdPerKWh,
        today: today ? { npv: today.npv, lcopUsdPerKg: today.lcopUsdPerKg, priceUsdPerKg: today.priceUsdPerKg, costBreakdownUsdPerKg: today.costBreakdownUsdPerKg, effectiveEnergyUsdPerKWh: today.effectiveEnergyUsdPerKWh, siteId: today.siteId } : null,
        atFreeEnergy: { npv: atZero.npv, lcopUsdPerKg: atZero.lcopUsdPerKg, costBreakdownUsdPerKg: atZero.costBreakdownUsdPerKg },
        breakevenUsdPerKWh: null,
        limitedBy: null,
      };
      if (!(atZero.npv >= 0)) {
        row.limitedBy = 'not-energy';
      } else if (bestAt(pathway, ctxAt(maxUsdPerKWh)).npv >= 0) {
        row.breakevenUsdPerKWh = maxUsdPerKWh;
        row.limitedBy = 'feasible-at-any-price';
      } else {
        // Bisection on log price: NPV falls monotonically with the electricity price.
        let lo = Math.log(1e-5);
        let hi = Math.log(maxUsdPerKWh);
        for (let i = 0; i < 28; i += 1) {
          const mid = (lo + hi) / 2;
          if (bestAt(pathway, ctxFor(Math.exp(mid))).npv >= 0) lo = mid; else hi = mid;
        }
        row.breakevenUsdPerKWh = Math.exp(lo);
        row.limitedBy = 'energy';
      }
      rows.push(row);
    }
    rows.sort((a, b) => (b.breakevenUsdPerKWh ?? -1) - (a.breakevenUsdPerKWh ?? -1));
    return rows;
  }

  // ---------------------------------------------------------------------------
  // Abundance scoreboard: for every world material market, can the company make it from sun, air,
  // water and rock below today's price, and if not, what stands in the way?
  //   status  'abundant'   best pathway's cost ≤ abundantCostRatio × today's price (default ½)
  //           'feasible'   NPV ≥ 0 at today's price
  //           'blocked'    a pathway exists but does not pay back its capital
  //           'coproduct'  only made as another plant's coproduct (volume follows the main product)
  //           'no-pathway' nothing in the library makes it
  //   costItems: the best pathway's cost per kg split into single items, largest first: each
  //   flowsheet unit's equipment (by its capex share, after designs.units), each purchased feed,
  //   energy (PV + storage + land) and other O&M. blocker = costItems[0], i.e. what to design (a
  //   unit), make cheaper (a feed) or power more cheaply (energy) next for this material.
  // Year 0, best site (lowest LCOP), plants at opts.sizeMultiple (default 100) × reference size or at their
  // source plant's size where that is larger (opts.atSourceSize, default true), no
  // company market share.
  function abundanceScoreboard(input = {}, opts = {}) {
    const cfg = mergeConfig(input.config);
    const atSourceSize = opts.atSourceSize !== false;
    const baseCfg = cfg;
    const markets = input.markets || {};
    const pathways = input.pathways || [];
    const abundantRatio = opts.abundantCostRatio ?? 0.5;
    // Design choices the scoreboard makes (designs.units.<unit>.variants: [{ choice, override }], built by
    // the app from a design's SCOREBOARD_CHOICE, e.g. how much FT naphtha to reform rather than sell). The
    // scoreboard asks whether a material's whole world demand can be made, which a single plant's
    // economics cannot see (a co-product market saturates only at world scale), so each recipe with such
    // a unit is also ranked under each variant and the row keeps the cheapest at world scale.
    const cfgOf = new Map(); // ranked row → the config it was evaluated with (when not the base)
    const regional = []; // regional markets: each tier's best plant among its own sites
    // Every recipe ranked under one config, its unit variants included; `tag` marks rows not on the base.
    const rankUnder = (config, merged, isBase, tag) => {
      const rows = rankOpportunities({ ...input, config }, { sizeMultiple: opts.sizeMultiple || 100, atSourceSize });
      if (!isBase) for (const r of rows) cfgOf.set(r, merged);
      const units = merged.designs?.units || {};
      for (const [unit, d] of Object.entries(units)) {
        const ids = pathways.filter(p => p.flowsheet?.nodes?.some(n => n.unit === unit)).map(p => p.id);
        if (!ids.length || !d?.variants?.length) continue;
        // One design declares a choice today; a second in the same recipe would need the combinations.
        for (const r of rows) if (ids.includes(r.pathwayId) && d.choice) r.designChoice = { unit, ...d.choice };
        for (const v of d.variants) {
          const vConfig = { ...(config || {}), designs: { ...(config?.designs || {}), units: { ...units, [unit]: v.override } } };
          const vMerged = mergeConfig(vConfig);
          for (const r of rankOpportunities({ ...input, config: vConfig }, { sizeMultiple: opts.sizeMultiple || 100, atSourceSize, pathwayIds: ids })) {
            r.designChoice = { unit, ...v.choice };
            cfgOf.set(r, vMerged);
            rows.push(r);
          }
        }
      }
      if (tag) for (const r of rows) r.arrayChoice = tag;
      // A regional market is made in each region for that region: its best site there, not the world's.
      for (const [key, market] of Object.entries(input.markets || {})) {
        const ladder = market?.priceLadder;
        if (!ladder?.some(t => t.countries)) continue;
        const listed = new Set(ladder.flatMap(t => t.countries || []));
        const ids = pathways.filter(p => marketGroupOf(merged, p.product) === key).map(p => p.id);
        for (const tier of ladder) {
          // `anySite` marks a region the site list does not represent: its row asks whether the best
          // site anywhere reaches that region's price, though a plant there still sells at it.
          const siteFilter = tier.anySite ? () => true : tier.countries ? s => tier.countries.includes(s.country) : s => !listed.has(s.country);
          for (const r of rankOpportunities({ ...input, config }, { sizeMultiple: opts.sizeMultiple || 100, atSourceSize, pathwayIds: ids, siteFilter })) {
            r.regionTier = `${key}:${tier.id}`;
            if (!isBase) cfgOf.set(r, merged);
            if (tag) r.arrayChoice = tag;
            regional.push(r);
          }
        }
      }
      return rows;
    };
    // The solar array is a choice per material too (pv.variants: [{ choice, pv, idiotIndex }], built by the
    // app from the array design's SCOREBOARD_CHOICE): trackers run sun-following equipment longer, tents
    // and flat arrays cost and occupy less. Each recipe is ranked on each array and the row keeps the
    // cheapest. The company simulation builds every plant on the scenario's one array.
    const arrayVariants = cfg.pv?.variants || [];
    const ranked = rankUnder(input.config, cfg, true, arrayVariants.length ? cfg.pv.choice || null : null);
    for (const v of arrayVariants) {
      const config = { ...(input.config || {}), pv: { ...v.pv, variants: null }, idiotIndex: { ...(input.config?.idiotIndex || {}), ...(v.idiotIndex || {}) } };
      ranked.push(...rankUnder(config, mergeConfig(config), false, v.choice));
    }
    const groupOf = product => marketGroupOf(cfg, product);
    const coproductOf = new Map();
    for (const p of pathways) {
      for (const co of p.coproducts || []) {
        const g = groupOf(co.product);
        if (g && !coproductOf.has(g)) coproductOf.set(g, p.id);
      }
    }
    const costItems = (pathway, ev, cfg = cfgOf.get(ev) || baseCfg) => {
      const units = cfg.designs?.units || {};
      const b = ev.costBreakdownUsdPerKg;
      const items = [];
      // 'hydrogen-feed' → 'hydrogen', 'pls-copper' → 'pls copper'.
      const FEED_NAMES = { 'pls-copper': 'copper leach solution (PLS)' };
      const feedName = id => FEED_NAMES[id] || id.replace(/-feed$/, '').replace(/-/g, ' ');
      // Feeds made in-house are one item each (the captive unit's full cost per kg of product);
      // equipment, energy and other O&M of the plant itself are what remains.
      let inHouse = 0;
      for (const item of ev.integration || []) {
        // Less the feeds it takes from the site's own byproducts instead of buying.
        const usd = Math.max(0, ((item.supplierKgPerDay ?? item.kgPerDay) / ev.sizeKgPerDay) * item.makeGrossUsdPerKg - (item.nettedFeedUsd || 0) / ev.annualKg);
        inHouse += usd;
        items.push({ kind: 'feed', id: item.feedId, label: item.coproduct ? `${feedName(item.feedId)} from an on-site ${item.supplierId} unit (its ${item.soldProduct} is sold)` : `${feedName(item.feedId)} made in-house`, usdPerKg: usd, supplierId: item.supplierId });
      }
      const purchased = [];
      // What the plant itself still buys, after its captive units and its own byproducts.
      for (const feed of ev.feedsKgPerYear || []) {
        if (feed.via || !(feed.usdPerKg >= 0)) continue;
        const usd = feed.kg * feed.usdPerKg / ev.annualKg;
        if (usd > 0) purchased.push({ kind: 'feed', id: feed.id, label: `Bought ${feedName(feed.id)}`, usdPerKg: usd });
      }
      const own = b.equipment + b.energy + b.other;
      const ownScale = own > 0 ? Math.max(0, own - inHouse + (b.feedstock - purchased.reduce((a, i) => a + i.usdPerKg, 0))) / own : 1;
      const equipment = b.equipment * ownScale;
      const nodes = (pathway.flowsheet?.nodes || []).filter(n => n.kind === 'converter' && n.capexUsdPerKgDay > 0);
      const capex = nodes.map(n => n.capexUsdPerKgDay * (Number(units[n.unit]?.capexFactor) > 0 ? units[n.unit].capexFactor : 1));
      const total = capex.reduce((x, y) => x + y, 0);
      if (total > 0) {
        nodes.forEach((n, i) => items.push({ kind: 'unit', id: n.unit, label: n.label || n.unit,
          usdPerKg: equipment * capex[i] / total, designed: Boolean(units[n.unit]) }));
      } else if (equipment > 0) {
        items.push({ kind: 'unit', id: 'equipment', label: 'Process equipment', usdPerKg: equipment, designed: false });
      }
      items.push(...purchased);
      if (b.energy > 0) items.push({ kind: 'energy', id: 'energy', label: 'Electricity (PV + storage + land)', usdPerKg: b.energy * ownScale });
      if (b.other > 0) items.push({ kind: 'other', id: 'other', label: 'Other O&M', usdPerKg: b.other * ownScale });
      return items.sort((x, y) => y.usdPerKg - x.usdPerKg);
    };
    // The scoreboard asks whether a material's whole world demand can be made this way, so a plant's
    // coproduct credit is only good up to what the coproduct's own world market can absorb: making
    // 100 Mt/yr of H2 yields ~790 Mt/yr of O2 against a 300 Mt/yr oxygen market. Credit on the excess
    // is removed from the plant's net cost (and NPV, at the plant's own scale and life).
    const worldScale = r => {
      const demandKg = marketDemandT(markets[groupOf(r.product)], cfg.startYear) * 1000;
      if (!Number.isFinite(demandKg) || !(r.annualKg > 0) || !r.sales?.length) return r;
      const kgPerKg = new Map();
      const creditPerKg = new Map();
      for (const sale of r.sales.slice(1)) {
        const g = sale.product ? groupOf(sale.product) : null;
        if (!g || g === groupOf(r.product) || !markets[g]) continue;
        const perKg = sale.kgPerYear / r.annualKg;
        kgPerKg.set(g, (kgPerKg.get(g) || 0) + perKg);
        creditPerKg.set(g, (creditPerKg.get(g) || 0) + perKg * realizedPrice(cfg, markets[sale.product] || markets[g], sale.fallbackUsdPerKg, 0));
      }
      let cut = 0;
      for (const [g, perKg] of kgPerKg) {
        const coDemandKg = marketDemandT(markets[g], cfg.startYear) * 1000;
        if (!Number.isFinite(coDemandKg) || !(perKg > 0)) continue;
        const sellable = Math.min(1, coDemandKg / (demandKg * perKg));
        cut += creditPerKg.get(g) * (1 - sellable);
      }
      if (!(cut > 0)) return r;
      const npv = r.npv - (cut * r.annualKg * annuityFactor(cfg.finance.discountRate, r.lifeYears))
        / (1 + cfg.finance.discountRate) ** (cfg.build.leadTimeYears || 0);
      return { ...r, lcopUsdPerKg: r.lcopUsdPerKg + cut, coproductCreditUsdPerKg: r.coproductCreditUsdPerKg - cut,
        marginUsdPerKg: r.marginUsdPerKg - cut, npv, unsellableCoproductUsdPerKg: cut };
    };
    const pathwayById = new Map(pathways.map(p => [p.id, p]));
    const rows = [];
    for (const [key, market] of Object.entries(markets)) {
      // A co-product-only market (naphtha beside FT diesel) caps credit (worldScale) but is not a row.
      if (groupOf(key) !== key || !(market.worldDemandTPerYear > 0) || market.coproductOnly) continue;
      const options = ranked.filter(r => groupOf(r.product) === key && r.priceUsdPerKg > 0).map(r => {
        const w = worldScale(r);
        if (cfgOf.has(r)) cfgOf.set(w, cfgOf.get(r));
        return w;
      });
      const best = options.reduce((a, r) => (!a || r.lcopUsdPerKg / r.priceUsdPerKg < a.lcopUsdPerKg / a.priceUsdPerKg ? r : a), null);
      const row = {
        product: key,
        name: market.name || key,
        worldDemandT: marketDemandT(market, cfg.startYear),
        priceUsdPerKg: Number(market.priceUsdPerKg) || null,
        status: best ? 'blocked' : coproductOf.has(key) ? 'coproduct' : 'no-pathway',
        pathwayId: best?.pathwayId ?? coproductOf.get(key) ?? null,
        pathwayCount: new Set(options.map(r => r.pathwayId)).size,
      };
      const detail = best => {
        const b = best.costBreakdownUsdPerKg;
        const usedCfg = cfgOf.get(best) || cfg;
        const items = costItems(asBuiltPathway(pathwayById.get(best.pathwayId), usedCfg, best.integration, supplierLookup(captiveSuppliers(usedCfg, pathways))), best, usedCfg);
        return {
          siteId: best.siteId,
          sizeKgPerDay: best.sizeKgPerDay,
          lcopUsdPerKg: best.lcopUsdPerKg,
          // Coproduct credit the plant would earn on its own but that world markets cannot absorb.
          unsellableCoproductUsdPerKg: best.unsellableCoproductUsdPerKg || 0,
          costRatio: best.lcopUsdPerKg / best.priceUsdPerKg,
          npv: best.npv,
          energyKWhPerKg: best.energyKWhPerKg,
          effectiveEnergyUsdPerKWh: best.effectiveEnergyUsdPerKWh,
          costBreakdownUsdPerKg: b,
          // Cost per kg with the energy line removed: the floor no electricity price can beat.
          nonEnergyUsdPerKg: best.lcopUsdPerKg - b.energy,
          costItems: items,
          blocker: items[0] || null,
          // The design choice the scoreboard made for this material, if any (e.g. { unit: 'ft-liquids', naphthaRecycle: 0.4 }).
          designChoice: best.designChoice || null,
          // The array the scoreboard chose for this material, when the array design offers a choice (e.g. { mount: 'tracker' }).
          arrayChoice: best.arrayChoice || null,
        };
      };
      if (best) {
        Object.assign(row, detail(best));

        if (best.npv >= 0) row.status = row.costRatio <= abundantRatio ? 'abundant' : 'feasible';
      }
      if (best && market.priceLadder?.length) {
        // One row per buyer tier, judged at that tier's price.
        for (const tier of market.priceLadder) {
          // A regional tier is judged on the best plant among its own sites; with none there, on the world's best.
          const local = regional.filter(r => r.regionTier === `${key}:${tier.id}`).map(r => {
            const w = worldScale(r);
            if (cfgOf.has(r)) cfgOf.set(w, cfgOf.get(r));
            return w;
          }).reduce((a, r) => (!a || r.lcopUsdPerKg < a.lcopUsdPerKg ? r : a), null);
          const ratio = (local || best).lcopUsdPerKg / tier.usdPerKg;
          rows.push({
            ...row,
            ...(local ? { ...detail(local), pathwayId: local.pathwayId } : {}),
            key: `${key}:${tier.id}`,
            tier: tier.id,
            name: `${row.name} — ${tier.label}`,
            worldDemandT: row.worldDemandT * tier.share,
            priceUsdPerKg: tier.usdPerKg,
            costRatio: ratio,
            status: ratio <= abundantRatio ? 'abundant' : ratio <= 1 ? 'feasible' : 'blocked',
            ...(tier.electric ? { electric: tier.electric } : {}),
          });
        }
        continue;
      }
      row.key = key;
      rows.push(row);
    }
    // A tier that only burns the product is a demand for energy: judge it against electricity doing the
    // same job, at the electricity price of the scoreboard plant that runs the same way (tier.electric).
    for (const r of rows) {
      if (!r.electric) continue;
      const like = rows.filter(x => x.product === r.electric.like && x.effectiveEnergyUsdPerKWh > 0 && !x.electric)
        .reduce((a, x) => (!a || x.effectiveEnergyUsdPerKWh < a.effectiveEnergyUsdPerKWh ? x : a), null);
      if (!like) continue;
      const usdPerKg = r.electric.kWhPerKg * like.effectiveEnergyUsdPerKWh;
      const ratio = usdPerKg / r.priceUsdPerKg;
      const item = { kind: 'energy', id: 'energy', label: r.electric.label, usdPerKg };
      Object.assign(r, {
        servedBy: 'electricity',
        energyService: true,
        pathwayId: null,
        siteId: like.siteId,
        lcopUsdPerKg: usdPerKg,
        unsellableCoproductUsdPerKg: 0,
        costRatio: ratio,
        energyKWhPerKg: r.electric.kWhPerKg,
        effectiveEnergyUsdPerKWh: like.effectiveEnergyUsdPerKWh,
        costBreakdownUsdPerKg: { energy: usdPerKg },
        nonEnergyUsdPerKg: 0,
        costItems: [item],
        blocker: item,
        designChoice: null,
        arrayChoice: null,
        status: ratio <= abundantRatio ? 'abundant' : ratio <= 1 ? 'feasible' : 'blocked',
      });
    }
    rows.sort((a, b) => b.worldDemandT - a.worldDemandT);
    // Tonnage burned for energy is not a demand for the material: it is listed, judged against
    // electricity, and left out of the material totals and the blocker list.
    const sumT = pred => rows.filter(r => !r.energyService && pred(r)).reduce((t, r) => t + r.worldDemandT, 0);
    const energyRows = rows.filter(r => r.energyService);
    const ok = r => r.status === 'feasible' || r.status === 'abundant';
    const totalT = sumT(() => true);
    const feasibleT = sumT(ok);
    const abundantT = sumT(r => r.status === 'abundant');
    // World tonnage held back by each blocker (blocked markets only): the priority list.
    const blockers = new Map();
    for (const r of rows) {
      if (r.status !== 'blocked' || !r.blocker || r.energyService) continue;
      const u = r.blocker.kind + ':' + r.blocker.id;
      const e = blockers.get(u) || { kind: r.blocker.kind, id: r.blocker.id, label: r.blocker.label, worldDemandT: 0, products: [] };
      e.worldDemandT += r.worldDemandT;
      if (!e.products.includes(r.product)) e.products.push(r.product);
      blockers.set(u, e);
    }
    return {
      rows,
      totals: {
        worldDemandT: totalT,
        feasibleT,
        abundantT,
        blockedT: sumT(r => r.status === 'blocked'),
        uncoveredT: sumT(r => r.status === 'no-pathway' || r.status === 'coproduct'),
        feasibleShare: totalT > 0 ? feasibleT / totalT : 0,
        abundantShare: totalT > 0 ? abundantT / totalT : 0,
        markets: rows.length - energyRows.length,
        feasibleMarkets: rows.filter(r => !r.energyService && ok(r)).length,
        energyServiceT: energyRows.reduce((t, r) => t + r.worldDemandT, 0),
        energyServiceFeasibleT: energyRows.filter(ok).reduce((t, r) => t + r.worldDemandT, 0),
      },
      blockers: [...blockers.values()].sort((a, b) => b.worldDemandT - a.worldDemandT),
    };
  }

  return {
    DEFAULTS,
    TECH_CLASSES,
    solarLcoe,
    pvCapexFromLcoe,
    pvSiteFactor,
    pvSiteOmFraction,
    squashUsd,
    liveFloors,
    squashFactor,
    energyBreakevens,
    abundanceScoreboard,
    INFINITE_ORIGINS,
    annuityFactor,
    techCostFactor,
    pvCapexUsdPerKWp,
    scaleFactor,
    marketDemandT,
    sitePvCapKWp: (site, config) => sitePvCapKWp(site, merge(DEFAULTS, config || {})),
    realizedPrice,
    buildSites,
    siteAllowsPathway,
    marketGroupOf: (product, config) => marketGroupOf(mergeConfig(config), product),
    evaluatePlant,
    designedOpex,
    designedPathway,
    asBuiltPathway,
    withSupplyCurves,
    evaluateAtYear,
    simulateCompany,
    rankOpportunities,
    rankSizeKgPerDay,
    mergeConfig,
  };
});
