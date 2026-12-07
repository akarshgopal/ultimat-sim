// Solar array for a solar-only plant — parametric design of the thing every recipe runs on.
//
// Electricity (PV + storage + land) is the largest cost item of most materials in the abundance
// scoreboard, and until this design it was an input: $667/kWp today (IRENA 2025), a tenth of that at
// the frontier. This module builds the array up from what it is made of and how it is put in the
// ground, so the price of a kWh at the plant's bus is an output:
//   • the module — glass, silicon, silver or copper metallization, encapsulant, frame, and the factories'
//     conversion cost — per m², carried to a kWp by its efficiency;
//   • the mounting — fixed equator-facing tables, single-axis trackers, low east-west tents, or modules
//     laid flat — as steel per m² of module scaled with the wind load, and the land each needs;
//   • the wiring — string cable, and the feeder from the field to the plant's bus sized at its economic
//     ohmic loss (thinner as the array gets cheaper), on a DC bus at string voltage or through
//     inverters, transformers and a grid connection;
//   • putting it there — labour hours per m², site preparation, engineering, margin;
//   • what it yields — the mounting's geometry and module temperature against the site's frozen PVGIS
//     yield (engine/utilization.js, checked against PVGIS), and a loss stack item by item in place of
//     PVGIS's 14%: soiling at the mounting's tilt and cleaning, wiring, conversion, ageing;
//   • what it costs to keep — cleaning, inspection, insurance, inverter replacement.
// A cheaper mounting usually yields less and peaks harder at noon; a tracker costs steel and land but
// runs the plant's equipment more hours. `compareMounts` shows that trade at a reference site.
//
// The array delivers power at the plant's bus: AC behind inverters ('ac'), or DC at string voltage
// ('dc'). What couples a load to that bus (an electrolyzer's direct-DC stack sizing, DC-DC converter or
// rectifier) belongs to the load's own design (engine/designs/electrolyzer.js `coupling`).
//
// Basis: per kWp (DC, STC). Screening-grade; every assumption is in DEFAULTS with its source.
// Sources: IEA PVPS T12-33:2026 (life-cycle inventories: module, mounting and cable masses), ITRPV 17th
// ed. 2026 (silver, polysilicon, efficiency), IRENA Renewable Power Generation Costs 2023–2025 (installed
// cost, its split and upkeep), NREL Q1 2022–2024 benchmarks (labour hours, O&M), OPIS/InfoLink module spot prices 2026,
// EN 1991-1-4 Table 7.6 (wind force on monopitch canopies), Ilse et al. 2019 (soiling), PVGIS 5.3.
(function exposeSolarArrayDesign(root, factory) {
  const node = typeof module === 'object' && module.exports;
  const api = factory(
    node ? require('../../data/bom.js') : root.FoundryBom,
    node ? require('../utilization.js') : root.FoundryUtilization,
  );
  if (node) module.exports = api;
  else (root.FoundryDesigns = root.FoundryDesigns || {})[api.id] = api;
})(globalThis, (Bom, Utilization) => {
  const price = material => Bom.COMMODITIES[material].usdPerKg;
  // The simulator's own solar input (engine/company.js DEFAULTS.pv): what the factors are relative to.
  const RECIPE = Object.freeze({ usdPerKWp: 667, fixedOmUsdPerKWpYear: 20, landHaPerKWp: 0.0016, lifeYears: 25, systemLoss: 0.14, refYieldKWhPerKWpYear: 2000 });
  const GLASS_KG_PER_M2_MM = 2.5;
  // Conductors: resistivity (Ω·m at ~60 °C operating) × density (kg/m³).
  const CONDUCTOR = Object.freeze({
    aluminium: Object.freeze({ rho: 3.3e-8, density: 2700 }),
    copper: Object.freeze({ rho: 2.0e-8, density: 8960 }),
  });
  // Mountings. Steel for fixed tables and east-west tents is sized from the wind load (`structure`); a
  // tracker's is the published mass per m² of module at the reference wind (IEA PVPS T12-33:2026 §3.6 field
  // data 7.6 kg/m²; NREL 9.5), and a flat array has only edge anchors and a perimeter. rearVentilation:
  // how much of a free-standing module's rear convection the mounting keeps (tents are open at the ends
  // and along the ridge gap, with the ground close beneath); onGround: the rear loses heat into the soil
  // instead; frontWind: wind at the glass against a table's. A tracker's torque tubes, bearings and
  // dampers cost more to make per kg than a table's roll-formed sections (fabricationFactor; Nextracker's
  // FY2025 revenue is ~$0.087/W, ~$2.3 per kg of structure), and its moving parts need upkeep.
  const MOUNTS = Object.freeze({
    fixed: Object.freeze({ label: 'Fixed tables facing the equator', driveUsdPerM2: 0, gcr: 0.45, tiltDeg: 20, rearVentilation: 1, laborFactor: 1, prepFactor: 1 }),
    tracker: Object.freeze({ label: 'Single-axis trackers (horizontal north-south axis)', steelKgPerM2: 8.5, fabricationFactor: 1.6, omUsdPerM2Year: 0.25, driveUsdPerM2: 2.2, gcr: 0.33, tiltDeg: 0, rearVentilation: 1, soilingFactor: 0.8, laborFactor: 1.15, prepFactor: 1 }),
    'east-west': Object.freeze({ label: 'Low east-west tents', driveUsdPerM2: 0, gcr: 0.9, tiltDeg: 10, rearVentilation: 0.5, laborFactor: 0.8, prepFactor: 1.5 }),
    flat: Object.freeze({ label: 'Laid flat on graded ground', steelKgPerM2: 0.6, driveUsdPerM2: 0, gcr: 0.95, tiltDeg: 0, onGround: true, frontWind: 0.9, laborFactor: 0.6, prepFactor: 2.5 }),
  });

  // ---- structure: steel per m² of module from the wind load (fixed tables and east-west tents)
  // Overall wind force coefficient of a free-standing monopitch canopy, uplift, empty underneath
  // (EN 1991-1-4:2005 Table 7.6, c_f minimum at blockage 0), by roof angle.
  const CANOPY_CF = Object.freeze([[0, 0.5], [5, 0.7], [10, 0.9], [15, 1.1], [20, 1.3], [25, 1.6], [30, 1.8]]);
  function canopyCf(tiltDeg) {
    const t = Math.max(0, Math.min(30, tiltDeg));
    for (let i = 1; i < CANOPY_CF.length; i += 1) {
      const [a, ca] = CANOPY_CF[i - 1];
      const [b, cb] = CANOPY_CF[i];
      if (t <= b) return ca + (cb - ca) * (t - a) / (b - a);
    }
    return CANOPY_CF[CANOPY_CF.length - 1][1];
  }
  // A member in bending under a line load w (kN/m) over span L (m), simply supported: the section modulus
  // it needs (cm³) and the mass per metre of a cold-formed C or sigma section with that modulus
  // (mass ∝ W^(2/3): an 80 × 40 × 2 mm C is 8 cm³ at 2.5 kg/m).
  function structure(p, mountKey, tiltDeg) {
    const q = 0.613 * p.designWindMs ** 2 / 1000; // kPa, gust velocity pressure
    const pressure = q * canopyCf(tiltDeg) * p.windLoadFactor; // kPa on the module plane, factored
    const kgPerM = (momentKNm, minCm3 = 0) => p.sectionKgPerMAt1Cm3 * Math.max(minCm3, (momentKNm * 1e3) / p.steelYieldMPa) ** (2 / 3);
    const tilt = tiltDeg * Math.PI / 180;
    const L = p.moduleLengthM;
    const W = p.moduleWidthM;
    const parts = [];
    if (mountKey === 'east-west') {
      // Tents: modules in portrait on each face, their ends on rails along the ridges and valleys; a post
      // every two modules under each rail.
      const span = 2 * W;
      const railLoad = pressure * L * Math.cos(tilt); // each rail carries half a module from either side
      const rail = kgPerM(railLoad * span ** 2 / 8) / L; // 1/L m of rail per m² of module
      const height = p.tentClearanceM + L * Math.sin(tilt) / 2; // mean post height above ground
      const lateral = pressure * Math.sin(tilt) * L * span; // kN on a post: one face's horizontal push
      const post = kgPerM(lateral * height, p.minPileCm3) * p.pileFactor * (height + p.tentEmbedM) / (L * span);
      parts.push(['rails', rail], ['posts', post]);
    } else {
      // Fixed tables: rows of landscape modules on purlins, rafters every few metres, two posts a rafter.
      const chord = p.tableRows * W;
      const purlins = p.tableRows + 1;
      const purlinLoad = pressure * chord / purlins;
      const purlin = kgPerM(purlinLoad * p.rafterSpacingM ** 2 / 8) * purlins / chord;
      const rafterLoad = pressure * p.rafterSpacingM;
      const postSpan = 0.6 * chord; // rafter between its two posts, cantilevered beyond
      const rafter = kgPerM(rafterLoad * postSpan ** 2 / 8) / p.rafterSpacingM;
      const height = p.tableClearanceM + chord * Math.sin(tilt) / 2;
      const lateral = pressure * Math.sin(tilt) * chord * p.rafterSpacingM / 2; // per post
      const post = kgPerM(lateral * height, p.minPileCm3) * p.pileFactor * (height + p.tableEmbedM) * 2 / (chord * p.rafterSpacingM);
      parts.push(['purlins', purlin], ['rafters', rafter], ['posts', post]);
    }
    const members = parts.reduce((t, [, kg]) => t + kg, 0);
    return { kgPerM2: members * (1 + p.fittingsAllowance), pressureKPa: pressure, parts: Object.fromEntries(parts) };
  }

  // ---- module temperature: a heat balance per m² of module. Heat leaves the front by convection and
  // radiation to the sky, and the rear by convection (as far as air can pass behind) and radiation to
  // the ground, or into the soil when the module lies on it. The rise above air per kW/m² in the plane
  // is 1000 / (the sum of those conductances), in the sense of Faiman's model (PVGIS free-standing c-Si:
  // 26.9 + 6.2·wind W/m²K, about 40 at 2 m/s, i.e. 25 K per kW/m²).
  function thermalRise(p, mountKey) {
    const m = MOUNTS[mountKey] || MOUNTS.fixed;
    const front = p.frontConductance * (m.frontWind ?? 1);
    const rear = m.onGround ? p.soilConductance : p.rearConvection * m.rearVentilation + p.rearRadiation;
    return { front, rear, kPerKWm2: 1000 / (front + rear) };
  }

  // ---- soiling against tilt, from the soiling station at Mesa, Arizona (Arizona State University):
  //   Virkar 2016, Table 3: relative loss accumulated over three rain-free periods (71 days, 2015–16), %,
  //   at eight tilts; Cano 2011: % of a month's insolation lost in January–March 2011 at three tilts.
  // One curve a·(1 + r·exp(−tilt/τ)) fitted to both in log space, each set with its own scale (they
  // measure different things over different seasons; only the shape is shared): rms residual 7%.
  // Relative to 20°: 1.56 flat, 1.20 at 10°, 0.89 at 30°. Trackers shed dust as they turn and stow.
  const SOILING_DATA = Object.freeze({
    virkar2016: Object.freeze([[0, 6.6], [5, 6.7], [10, 5.4], [15, 5.6], [30, 4.7], [35, 3.8], [40, 4.1], [45, 4.0]]),
    cano2011: Object.freeze([[0, 2.02], [23, 1.05], [33, 0.96]]),
  });
  const SOILING_FIT = Object.freeze({ r: 1.04, tauDeg: 16.25 });
  function soilingFactor(tiltDeg, mountKey) {
    if (mountKey === 'tracker') return MOUNTS.tracker.soilingFactor;
    const f = t => 1 + SOILING_FIT.r * Math.exp(-t / SOILING_FIT.tauDeg);
    return f(Math.max(0, tiltDeg)) / f(20);
  }

  const DEFAULTS = Object.freeze({
    // ---- module
    efficiency: 0.245, // module efficiency at STC (ITRPV 17: TOPCon 23.5% in 2025 mass production; best 24.8%)
    frontGlassMm: 2.0,
    backGlassMm: 2.0, // 0 = polymer backsheet
    backsheetKgPerM2: 0.46, // when there is no back glass (IEA PVPS: PVF + PET)
    encapsulantKgPerM2: 1.06, // EVA/POE, both layers (IEA PVPS T12-33 Table 3)
    otherPolymerKgPerM2: 0.19, // edge seal silicone, junction-box plastics
    moduleCopperKgPerM2: 0.133, // ribbons, junction box, leads (IEA PVPS: 1.16% of the laminate)
    polysiliconGPerW: 1.5, // incl. kerf (ITRPV 17: ~1.7–1.9 g/W in 2025, 1.27–1.39 projected)
    silverMgPerW: 1.5, // copper-metallized cells (Fraunhofer ISE 2025 lab SHJ 1.4 mg/W; LONGi 21 GW copper line 2026)
    metallizationCopperMgPerW: 30, // copper paste or plating in silver's place
    frameAlKgPerM2: 0, // frameless laminate clamped to the structure (framed: 1.07 kg/m² aluminium)
    glassMfg: 1.05, // solar glass is priced tempered and coated already
    cellMaterialsMfg: 1, // silicon and metals at commodity price; the factories are the conversion line
    frameMfg: 1.6, // extruded, anodized frame ÷ ingot
    polymerMfg: 1.5, // film extrusion
    moduleConversionUsdPerKWp: 30, // ingot, wafer, cell and module factories: depreciation, energy, labour, consumables, margin
    // ---- mounting
    mount: 'east-west',
    tiltDeg: null, // null = the mounting's own
    gcr: null, // ground coverage ratio (module area ÷ land); null = the mounting's own
    designWindMs: 40, // 3-s gust the structure is sized for; steel ∝ (V / 40)^(4/3) (bending members under a load ∝ V²)
    structureMfg: 1.4, // galvanized roll-formed sections ÷ hot-rolled coil (China fixed racking tender 2025: CNY 0.21/W ≈ $0.70/kg)
    clampAlKgPerM2: 0.1, // module clamps and rails (IEA PVPS: 2.9% of a table)
    // structural sizing of tables and tents (`structure`); calibrated on the IEA PVPS fixed 20° table, 9.73 kg/m²
    moduleLengthM: 2.38,
    moduleWidthM: 1.134,
    windLoadFactor: 1.5, // partial factor on wind action
    steelYieldMPa: 355,
    sectionKgPerMAt1Cm3: 0.625, // cold-formed C/sigma: kg/m = this × (section modulus, cm³)^(2/3)
    minPileCm3: 6, // lightest section that survives driving
    pileFactor: 2.5, // driven posts against a bending member of the same modulus: thicker wall, corrosion allowance
    fittingsAllowance: 0.15, // bracing, splices, bolts
    tableRows: 3,
    rafterSpacingM: 3,
    tableClearanceM: 0.8,
    tableEmbedM: 1.8,
    tentClearanceM: 0.5,
    tentEmbedM: 1.2,
    // module heat balance (`thermalRise`), W/m²K
    frontConductance: 20, // front glass to air and sky
    rearConvection: 16, // rear to air, fully ventilated
    rearRadiation: 4, // rear to the ground beneath
    soilConductance: 4, // into dry sand over a day: effusivity ~600 W·s½/m²K × √(2π/day) ≈ 5, less a contact gap
    // ---- wiring
    bus: 'dc', // 'dc': the field feeds the plant's DC bus at string voltage; 'ac': inverters, transformers, grid connection
    systemVoltage: 1500, // V; 2,000 V systems certified 2025
    vmpShare: 0.82, // string operating voltage ÷ system voltage (cold-morning Voc sets the string length)
    stringCopperKgPerM2: 0.06, // module-lead leapfrog wiring and short jumpers
    stringAlKgPerM2: 0.12, // aluminium trunk harness in place of copper homeruns
    cableMfg: 3, // insulated, stranded, laid cable ÷ conductor metal
    feederMetal: 'aluminium',
    blockMWp: 20, // field served by one bus or inverter station; the feeder's mean run is to its centre
    routingFactor: 1.2, // cable run ÷ straight distance
    ohmicLossAtPeak: null, // null = the economic optimum for this array's cost; else a fraction
    protectionUsdPerKWp: 4, // combiners, fuses, disconnects, earthing, monitoring
    inverterUsdPerKWp: 0, // 'ac' bus only: central inverters
    mvStationUsdPerKWp: 0, // 'ac' bus only: MV transformers, switchgear, AC collection
    gridUsdPerKWp: 0, // 'ac' bus only: substation, gen-tie, interconnection
    acLoadShare: 0.15, // 'dc' bus: share of the plant's power that motors and drives take through inverters
    auxInverterUsdPerKW: 15, // string inverters >300 kW, China 2025 tenders ~RMB 0.1/W
    powerElectronicsMaterialsFraction: 0.25,
    // ---- putting it there
    laborHPerM2: 0.11, // all site labour per m² of module on a fixed table (prefabricated east-west: 400–500 h/MWp)
    laborUsdPerH: 12, // burdened, sunbelt
    equipmentUsdPerM2: 2, // construction plant and logistics
    sitePrepUsdPerM2Land: 0.5, // clearing, grading, drainage, roads, fence (× the mounting's own factor)
    landOverhead: 1.1, // roads, setbacks, the bus corridor
    softShare: 0.1, // engineering, permits, contingency, margin, interest during construction ÷ hard costs
    // ---- losses (fractions of DC energy; PVGIS's 14% in the frozen yields is replaced by this stack)
    soilingPerDay: 0.003, // at ≥20° tilt (Ilse 2019 medians: Egypt 0.13, Saudi Arabia 0.22, UAE 0.37 %/day)
    cleaningIntervalDays: 3, // robotic dry cleaning
    cleaningRecovery: 0.95,
    mismatchLoss: 0.02, // module mismatch, light-induced degradation, connectors
    firstYearLoss: 0.01,
    degradationPerYear: 0.005, // Jordan & Kurtz medians 0.5–0.6 %/yr; n-type warranties 0.35–0.40
    inverterLoss: 0.015,
    transformerLoss: 0.015, // MV transformer and AC collection
    clippingLoss: 0,
    unavailability: 0.005,
    tempCoeffPerK: -0.0029, // TOPCon (datasheets −0.26 to −0.29 %/°C)
    thermalKPerKWm2: null, // null = the mounting's own
    // ---- keeping it
    cleaningUsdPerM2PerClean: 0.004, // autonomous robots (Exosun, Middle East: ~$4/kWp·yr at ~45 cleans)
    inspectionUsdPerHaYear: 400, // vegetation, security, drainage
    staffUsdPerKWpYear: 1.2, // monitoring, technicians, spares (IRENA 2024 survey: China $3.2/kW·yr all-in)
    insuranceFrac: 0.0025, // of installed cost per year (NREL)
    inverterLifeYears: 15,
    lifeYears: 25,
    discountRate: 0.08, // for the $/kWh this design quotes (the simulation uses its own)
  });

  const PRESETS = Object.freeze({
    today: Object.freeze({
      label: 'Today: grid-connected utility plant, world average (IRENA 2025, $667/kW)',
      params: Object.freeze({
        efficiency: 0.215,
        polysiliconGPerW: 2.0,
        silverMgPerW: 10,
        metallizationCopperMgPerW: 0,
        frameAlKgPerM2: 1.07,
        // Module ~$0.145/W with the materials above: Europe's 2025 high-efficiency module price was
        // $0.15/Wp (pvXchange, in IRENA 2025 p. 65). Calibrates the preset to IRENA's $667/kW (2025).
        moduleConversionUsdPerKWp: 70,
        mount: 'fixed',
        gcr: 0.3,
        structureMfg: 2.6,
        bus: 'ac',
        stringCopperKgPerM2: 0.29, // 6 mm² copper string cable, 5 m per m² of module (IEA PVPS §3.7.2)
        stringAlKgPerM2: 0,
        cableMfg: 4,
        blockMWp: 4,
        ohmicLossAtPeak: 0.015,
        protectionUsdPerKWp: 12,
        inverterUsdPerKWp: 40,
        mvStationUsdPerKWp: 35,
        gridUsdPerKWp: 60,
        acLoadShare: 0,
        laborHPerM2: 0.7, // NREL benchmark: 0.7 direct hours per m²
        laborUsdPerH: 26,
        equipmentUsdPerM2: 9,
        softShare: 0.19,
        soilingPerDay: 0.002,
        cleaningIntervalDays: 14,
        cleaningRecovery: 0.9,
        clippingLoss: 0.005,
        firstYearLoss: 0,
        unavailability: 0.005,
        tempCoeffPerK: -0.0035,
        cleaningUsdPerM2PerClean: 0.03,
        inspectionUsdPerHaYear: 1500,
        staffUsdPerKWpYear: 10.5,
      }),
    }),
    lean: Object.freeze({
      label: 'Lean solar-plant target: frameless modules in low east-west tents on a DC bus, no grid',
      params: Object.freeze({}),
    }),
    'lean-2026': Object.freeze({
      label: 'Buildable now: 2026 TOPCon modules at spot price, east-west tents on a DC bus',
      params: Object.freeze({
        efficiency: 0.235,
        polysiliconGPerW: 1.8,
        silverMgPerW: 10,
        metallizationCopperMgPerW: 0,
        frameAlKgPerM2: 1.07,
        moduleConversionUsdPerKWp: 40, // lands on the Nov 2026 TOPCon export price, ~$0.106/W
      }),
    }),
  });

  const CONTROLS = Object.freeze([
    { key: 'mount', label: 'Mounting', options: Object.entries(MOUNTS).map(([k, m]) => [k, m.label]) },
    { key: 'bus', label: 'Plant bus', options: [['dc', 'DC at string voltage, no grid'], ['ac', 'AC: inverters, transformers, grid connection']] },
    { key: 'efficiency', label: 'Module efficiency', min: 0.18, max: 0.3, step: 0.005, hint: 'Sets the m² of glass, steel, wire and labour per kWp' },
    { key: 'silverMgPerW', label: 'Silver', unit: 'mg/W', min: 0, max: 15, step: 0.5, hint: 'TOPCon ~10 mg/W in 2025; copper metallization ~1.5' },
    { key: 'moduleConversionUsdPerKWp', label: 'Module factories (conversion)', unit: '$/kWp', min: 10, max: 200, step: 5, hint: 'Everything in the module price that is not raw material' },
    { key: 'designWindMs', label: 'Design wind gust', unit: 'm/s', min: 25, max: 70, step: 1, hint: 'Structure steel grows as V^(4/3)' },
    { key: 'blockMWp', label: 'Field per bus or inverter station', unit: 'MWp', min: 1, max: 200, step: 1, hint: 'Larger blocks mean longer low-voltage feeders' },
    { key: 'laborHPerM2', label: 'Site labour', unit: 'h/m²', min: 0.03, max: 1, step: 0.01, hint: 'NREL 0.7; prefabricated east-west ~0.1' },
    { key: 'softShare', label: 'Engineering, margin, contingency', min: 0, max: 0.4, step: 0.01, hint: 'As a share of hard costs' },
    { key: 'soilingPerDay', label: 'Soiling rate at ≥20° tilt', unit: '/day', min: 0, max: 0.01, step: 0.0005 },
    { key: 'cleaningIntervalDays', label: 'Cleaning interval', unit: 'days', min: 1, max: 60, step: 1 },
    { key: 'degradationPerYear', label: 'Degradation', unit: '/yr', min: 0.002, max: 0.01, step: 0.0005 },
  ]);

  function merge(params = {}) {
    return { ...DEFAULTS, ...params };
  }

  const crf = (rate, years) => (rate > 0 ? rate / (1 - (1 + rate) ** -years) : 1 / years);

  // Reference site for the yield and $/kWh this design quotes: 24° latitude, the simulator's reference
  // 2,000 kWh/kWp·yr on a fixed 20° equator-facing mounting (close to Dakhla's frozen PVGIS year).
  const REFERENCE_SITE = Object.freeze({
    id: 'reference-24N', latitude: 24, pvKWhPerKWpDay: 2000 / 365, pvTiltDeg: 20, pvAzimuthDeg: 0,
    pvMonthlyKWhPerKWpDay: Object.freeze([5.0, 5.5, 5.95, 5.95, 5.85, 5.65, 5.55, 5.6, 5.5, 5.3, 5.0, 4.75].map(v => v * (2000 / 365) / 5.4667)),
  });

  // The loss stack: each item a fraction of the energy reaching it, and their product against PVGIS's 14%.
  function lossStack(p, soilFactor, ohmicAtPeak) {
    const soilRate = p.soilingPerDay * soilFactor;
    // Soiling builds linearly between cleans; a clean recovers `cleaningRecovery` of it.
    const peak = soilRate * p.cleaningIntervalDays / Math.max(p.cleaningRecovery, 0.05);
    const soiling = Math.min(0.3, peak * (1 - p.cleaningRecovery / 2));
    const items = [
      ['Soiling', soiling, `${(soilRate * 100).toFixed(2)} %/day at this tilt, cleaned every ${p.cleaningIntervalDays} days`],
      ['Mismatch, LID, connectors', p.mismatchLoss, ''],
      // Ohmic loss ∝ I²: over a sunny day the energy lost is about 0.6 of the loss at peak power.
      ['Wiring', ohmicAtPeak * 0.6, `${(ohmicAtPeak * 100).toFixed(2)}% at peak power`],
      ['Ageing', p.firstYearLoss + p.degradationPerYear * (p.lifeYears - 1) / 2, `first year ${(p.firstYearLoss * 100).toFixed(1)}%, then ${(p.degradationPerYear * 100).toFixed(2)} %/yr, averaged over ${p.lifeYears} years`],
      ['Unavailability', p.unavailability, ''],
    ];
    if (p.bus === 'ac') {
      items.push(['Inverters', p.inverterLoss, ''], ['Transformers, AC collection', p.transformerLoss, ''], ['Clipping', p.clippingLoss, '']);
    } else if (p.acLoadShare > 0) {
      items.push(['Inverters for AC loads', p.acLoadShare * p.inverterLoss, `${(p.acLoadShare * 100).toFixed(0)}% of the power`]);
    }
    const kept = items.reduce((t, [, loss]) => t * (1 - loss), 1);
    return { items: items.map(([label, loss, note]) => ({ label, loss, note })), systemLoss: 1 - kept, lossFactor: kept / (1 - RECIPE.systemLoss) };
  }

  function design(params = {}) {
    const p = merge(params);
    const mount = MOUNTS[p.mount] || MOUNTS.fixed;
    const tiltDeg = p.tiltDeg ?? mount.tiltDeg;
    const gcr = p.gcr ?? mount.gcr;
    const m2 = 1 / p.efficiency; // m² of module per kWp
    const landM2 = (m2 / gcr) * p.landOverhead;
    const rows = [];
    const lines = {}; // material → kg per kWp, for the idiot-index floor
    const add = (group, part, material, kg, manufacturing, note) => {
      const usdMaterials = kg * price(material);
      lines[material] = (lines[material] || 0) + kg;
      rows.push({ group, part, material, kg, usdMaterials, manufacturing, usd: usdMaterials * manufacturing, note });
    };
    // A bought-in or labour row: no mass of its own, a materials share of its price.
    const bought = (group, part, usd, materialsFraction, note) => {
      if (usd > 0) rows.push({ group, part, material: null, kg: null, usdMaterials: usd * materialsFraction, manufacturing: null, usd, note });
    };

    // ---- module
    add('module', 'Front glass', 'solar-glass', p.frontGlassMm * GLASS_KG_PER_M2_MM * m2, p.glassMfg, `${p.frontGlassMm} mm`);
    if (p.backGlassMm > 0) add('module', 'Back glass', 'solar-glass', p.backGlassMm * GLASS_KG_PER_M2_MM * m2, p.glassMfg, `${p.backGlassMm} mm`);
    else add('module', 'Backsheet', 'polymer', p.backsheetKgPerM2 * m2, p.polymerMfg, 'PVF + PET');
    add('module', 'Encapsulant, edge seal, junction box', 'polymer', (p.encapsulantKgPerM2 + p.otherPolymerKgPerM2) * m2, p.polymerMfg, 'EVA/POE');
    add('module', 'Polysilicon', 'polysilicon', p.polysiliconGPerW, p.cellMaterialsMfg, `${p.polysiliconGPerW} g/W incl. kerf`);
    if (p.silverMgPerW > 0) add('module', 'Silver metallization', 'silver', p.silverMgPerW / 1000, p.cellMaterialsMfg, `${p.silverMgPerW} mg/W`);
    add('module', 'Ribbons, leads' + (p.metallizationCopperMgPerW > 0 ? ', copper metallization' : ''), 'copper', p.moduleCopperKgPerM2 * m2 + p.metallizationCopperMgPerW / 1000, p.cellMaterialsMfg, '');
    if (p.frameAlKgPerM2 > 0) add('module', 'Frame', 'aluminium', p.frameAlKgPerM2 * m2, p.frameMfg, 'anodized extrusion');
    bought('module', 'Ingot, wafer, cell and module factories', p.moduleConversionUsdPerKWp, 0, 'conversion: depreciation, energy, labour, consumables, margin');
    const moduleUsd = rows.reduce((t, r) => t + r.usd, 0);

    // ---- mounting
    // Tables and tents are sized from the wind load; trackers and flat arrays scale a reference mass.
    const sized = p.mount === 'fixed' || p.mount === 'east-west' ? structure(p, p.mount, tiltDeg) : null;
    const steelPerM2 = sized ? sized.kgPerM2 : mount.steelKgPerM2 * (p.designWindMs / 40) ** (4 / 3);
    const steelKg = steelPerM2 * m2;
    add('mounting', 'Structure and piles', 'steel', steelKg, p.structureMfg * (mount.fabricationFactor || 1), `${steelPerM2.toFixed(1)} kg per m² of module at ${p.designWindMs} m/s`);
    if (p.clampAlKgPerM2 > 0) add('mounting', 'Clamps and rails', 'aluminium', p.clampAlKgPerM2 * m2, p.frameMfg, '');
    bought('mounting', 'Tracker drives and controls', mount.driveUsdPerM2 * m2, 0.3, 'motors, slew drives, controllers');

    // ---- wiring: strings, then the feeder to the bus at its economic loss
    if (p.stringCopperKgPerM2 > 0) add('wiring', 'String cable (copper)', 'copper', p.stringCopperKgPerM2 * m2, p.cableMfg, '');
    if (p.stringAlKgPerM2 > 0) add('wiring', 'String trunk harness (aluminium)', 'aluminium', p.stringAlKgPerM2 * m2, p.cableMfg, '');
    const upstreamUsd = rows.reduce((t, r) => t + r.usd, 0); // what a lost kW has to be replaced with
    const blockLandM2 = p.blockMWp * 1000 * landM2;
    const feederRunM = 0.5 * Math.sqrt(blockLandM2) * p.routingFactor; // mean distance to the block's centre
    const vmp = p.systemVoltage * p.vmpShare;
    const metal = CONDUCTOR[p.feederMetal] || CONDUCTOR.aluminium;
    // Two conductors of run L carrying P at V with loss fraction f: mass = 4·ρ·density·L²·P / (f·V²).
    // Mass goes with the run squared: over a square block, the mean squared run to its centre is 7/6 of
    // the mean run squared.
    const kgPerKWpAtUnitLoss = (7 / 6) * 4 * metal.rho * metal.density * feederRunM ** 2 * 1000 / vmp ** 2;
    const feederUsdPerKg = price(p.feederMetal) * p.cableMfg;
    // Minimize cable + the array needed to make the loss up (energy loss ≈ 0.6 × the loss at peak).
    const optimalLoss = Math.sqrt(kgPerKWpAtUnitLoss * feederUsdPerKg / Math.max(0.6 * upstreamUsd, 1e-9));
    const feederLoss = Math.min(0.05, Math.max(0.002, p.ohmicLossAtPeak ?? optimalLoss));
    add('wiring', `Feeder to the ${p.bus === 'ac' ? 'inverter station' : 'plant bus'} (${p.feederMetal})`, p.feederMetal, kgPerKWpAtUnitLoss / feederLoss, p.cableMfg, `${Math.round(feederRunM)} m mean run at ${Math.round(vmp)} V, ${(feederLoss * 100).toFixed(2)}% loss at peak`);
    const stringLoss = 0.004; // module leads and string runs
    bought('wiring', 'Combiners, protection, earthing, monitoring', p.protectionUsdPerKWp, p.powerElectronicsMaterialsFraction, '');
    const inverterUsd = p.bus === 'ac' ? p.inverterUsdPerKWp : p.acLoadShare * p.auxInverterUsdPerKW;
    bought('wiring', p.bus === 'ac' ? 'Central inverters' : 'Inverters for the plant\'s AC loads', inverterUsd, p.powerElectronicsMaterialsFraction, p.bus === 'ac' ? '' : `${(p.acLoadShare * 100).toFixed(0)}% of the power`);
    if (p.bus === 'ac') {
      bought('wiring', 'MV transformers, switchgear, AC collection', p.mvStationUsdPerKWp, p.powerElectronicsMaterialsFraction, '');
      bought('wiring', 'Substation, gen-tie, interconnection', p.gridUsdPerKWp, 0.15, '');
    }

    // ---- putting it there
    const laborH = p.laborHPerM2 * mount.laborFactor * m2;
    bought('installation', 'Site labour', laborH * p.laborUsdPerH, 0, `${laborH.toFixed(2)} h per kWp at $${p.laborUsdPerH}/h`);
    bought('installation', 'Construction plant and logistics', p.equipmentUsdPerM2 * m2, 0.1, '');
    bought('installation', 'Site preparation: grading, drainage, roads, fence', p.sitePrepUsdPerM2Land * mount.prepFactor * landM2, 0.1, `${landM2.toFixed(1)} m² of land per kWp`);
    const hardUsd = rows.reduce((t, r) => t + r.usd, 0);
    bought('soft', 'Engineering, permits, contingency, margin', hardUsd * p.softShare, 0, `${(p.softShare * 100).toFixed(0)}% of hard costs`);

    const installedUsdPerKWp = rows.reduce((t, r) => t + r.usd, 0);
    const materialsUsdPerKWp = rows.reduce((t, r) => t + r.usdMaterials, 0);

    // ---- yield
    const losses = lossStack(p, soilingFactor(tiltDeg, p.mount), feederLoss + stringLoss);
    const array = {
      mount: p.mount, tiltDeg, gcr, maxAngleDeg: 60,
      tempCoeffPerK: p.tempCoeffPerK, thermalKPerKWm2: p.thermalKPerKWm2 ?? thermalRise(p, p.mount).kPerKWm2, lossFactor: losses.lossFactor,
    };
    const months = Utilization.arrayMonths(REFERENCE_SITE, array);
    const yieldKWhPerKWpYear = months.reduce((t, m) => t + m.days * m.energy, 0);
    const geometryFactor = yieldKWhPerKWpYear / losses.lossFactor / RECIPE.refYieldKWhPerKWpYear;
    // Hours a day a load sized at half the array's rating runs at full power: how peaky the day is.
    const halfLoadHours = months.reduce((t, m) => {
      let h = 0;
      for (const v of m.profile) h += Math.min(v, 0.5) * 0.5;
      return t + m.days * h;
    }, 0) / 365 / 0.5;

    // ---- keeping it
    const cleansPerYear = 365 / p.cleaningIntervalDays;
    const om = [
      ['Cleaning', p.cleaningUsdPerM2PerClean * cleansPerYear * m2],
      ['Inspection, vegetation, security', p.inspectionUsdPerHaYear * landM2 / 1e4],
      ['Staff, monitoring, spares', p.staffUsdPerKWpYear],
      ['Insurance', p.insuranceFrac * installedUsdPerKWp],
      // The first set is in the installed cost; the rest of the life's sets are a reserve.
      ['Inverter replacement', inverterUsd * Math.max(0, p.lifeYears / p.inverterLifeYears - 1) / p.lifeYears],
      ['Tracker upkeep', (mount.omUsdPerM2Year || 0) * m2],
    ].map(([label, usd]) => ({ label, usd }));
    const omUsdPerKWpYear = om.reduce((t, o) => t + o.usd, 0);
    const fixedOmFracPerYear = omUsdPerKWpYear / installedUsdPerKWp;
    const landHaPerKWp = landM2 / 1e4;
    const usdPerKWh = installedUsdPerKWp * (crf(p.discountRate, p.lifeYears) + fixedOmFracPerYear) / yieldKWhPerKWpYear;
    const recipeUsdPerKWh = RECIPE.usdPerKWp * (crf(p.discountRate, RECIPE.lifeYears) + RECIPE.fixedOmUsdPerKWpYear / RECIPE.usdPerKWp) / RECIPE.refYieldKWhPerKWpYear;
    const byGroup = g => rows.filter(r => r.group === g).reduce((t, r) => t + r.usd, 0);
    const bom = rows.slice().sort((a, b) => b.usd - a.usd);
    return {
      params: p,
      basis: 'per kWp',
      mountLabel: mount.label,
      bom,
      lines: Object.entries(lines).map(([material, kgPerUnit]) => ({ material, kgPerUnit })),
      groups: { module: byGroup('module'), mounting: byGroup('mounting'), wiring: byGroup('wiring'), installation: byGroup('installation'), soft: byGroup('soft') },
      moduleUsdPerKWp: moduleUsd,
      installedUsdPerKWp,
      materialsUsdPerKWp,
      idiotIndex: installedUsdPerKWp / materialsUsdPerKWp,
      modulesM2PerKWp: m2,
      landHaPerKWp,
      feeder: { runM: feederRunM, lossAtPeak: feederLoss, optimalLoss, kgPerKWp: kgPerKWpAtUnitLoss / feederLoss, vmp },
      losses,
      array,
      geometryFactor,
      yieldKWhPerKWpYear,
      yieldFactor: yieldKWhPerKWpYear / RECIPE.refYieldKWhPerKWpYear,
      halfLoadHours,
      om,
      omUsdPerKWpYear,
      fixedOmFracPerYear,
      lifeYears: p.lifeYears,
      usdPerKWh,
      recipeUsdPerKWh,
      flexible: true,
      vsRecipe: { capexFactor: installedUsdPerKWp / RECIPE.usdPerKWp, yieldFactor: yieldKWhPerKWpYear / RECIPE.refYieldKWhPerKWpYear, energyPriceFactor: usdPerKWh / recipeUsdPerKWh },
      kpis: [
        { label: 'Installed', value: `$${installedUsdPerKWp.toFixed(0)}/kWp`, sub: `module $${moduleUsd.toFixed(0)} · mounting $${byGroup('mounting').toFixed(0)} · wiring $${byGroup('wiring').toFixed(0)} · installation $${byGroup('installation').toFixed(0)} · soft $${byGroup('soft').toFixed(0)}` },
        { label: 'Electricity at the bus', value: `${(usdPerKWh * 100).toFixed(2)} ¢/kWh`, sub: `reference site, ${(p.discountRate * 100).toFixed(0)}% over ${p.lifeYears} years · simulator default ${(recipeUsdPerKWh * 100).toFixed(2)} ¢` },
        { label: 'Yield', value: `${Math.round(yieldKWhPerKWpYear).toLocaleString('en-US')} kWh`, sub: `per kWp a year at the reference site · geometry ×${geometryFactor.toFixed(3)} · losses ${(losses.systemLoss * 100).toFixed(1)}% (PVGIS default 14%) · ${halfLoadHours.toFixed(1)} h/day at half rating` },
        { label: 'Idiot index', value: `${(installedUsdPerKWp / materialsUsdPerKWp).toFixed(1)}×`, sub: `raw materials $${materialsUsdPerKWp.toFixed(0)} per kWp` },
        { label: 'Land', value: `${(landHaPerKWp * 1000).toFixed(2)} ha/MWp`, sub: `ground coverage ${(gcr * 100).toFixed(0)}% · ${m2.toFixed(2)} m² of module per kWp` },
        { label: 'Upkeep', value: `$${omUsdPerKWpYear.toFixed(1)}/kWp·yr`, sub: om.filter(o => o.usd > 0.05).map(o => `${o.label.toLowerCase()} ${o.usd.toFixed(1)}`).join(' · ') },
      ],
    };
  }

  // The same array on each mounting, at the reference site: $/kWp, yield, $/kWh, land, peakiness.
  function compareMounts(params = {}) {
    return Object.keys(MOUNTS).map(mount => {
      // The mounting in use keeps its own tilt and spacing; the others take their defaults.
      const d = design(mount === (params.mount ?? DEFAULTS.mount) ? params : { ...params, mount, tiltDeg: null, gcr: null, thermalKPerKWm2: null });
      return { mount, label: MOUNTS[mount].label, installedUsdPerKWp: d.installedUsdPerKWp, yieldKWhPerKWpYear: d.yieldKWhPerKWpYear, usdPerKWh: d.usdPerKWh, landHaPerKWp: d.landHaPerKWp, halfLoadHours: d.halfLoadHours };
    });
  }

  // What the simulator takes: config.pv fields (engine/company.js). capex, upkeep, land, life, the
  // array's bill of materials for the idiot-index floor, and its mounting and losses for the yield.
  function pvOverride(params) {
    const d = design(params);
    return {
      capexUsdPerKWp: d.installedUsdPerKWp,
      materialsUsdPerKWp: d.materialsUsdPerKWp,
      fixedOmFracPerYear: d.fixedOmFracPerYear,
      landHaPerKWp: d.landHaPerKWp,
      lifeYears: d.lifeYears,
      lines: d.lines,
      array: d.array,
      // The yield the simulator quotes $/kWh at (its reference site, on this array).
      lcoeRefYieldKWhPerKWpYear: d.yieldKWhPerKWpYear,
    };
  }

  return {
    id: 'solar-array',
    kind: 'energy', // re-prices the plant's solar supply (config.pv), not a flowsheet unit
    name: 'Solar array',
    summary: 'The array every plant runs on, built up from its bill of materials: module, mounting, wiring, installation, losses and upkeep give the price of a kWh at the plant\'s bus.',
    units: [],
    product: null,
    RECIPE,
    MOUNTS,
    REFERENCE_SITE,
    DEFAULTS,
    PRESETS,
    CONTROLS,
    // The mounting is the abundance scoreboard's choice per material (unless the user sets one): tents for
    // the cheapest kWp on the least land, trackers for the longest day. reset: knobs a mounting brings itself.
    SCOREBOARD_CHOICE: Object.freeze({ key: 'mount', values: Object.freeze(['east-west', 'tracker']), reset: Object.freeze({ tiltDeg: null, gcr: null, thermalKPerKWm2: null }) }),
    design,
    lossStack,
    structure,
    canopyCf,
    thermalRise,
    soilingFactor,
    SOILING_DATA,
    SOILING_FIT,
    compareMounts,
    pvOverride,
    simulatorOverride: () => ({}),
  };
});
