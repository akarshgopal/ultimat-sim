// CO₂-to-liquids Fischer–Tropsch island: reverse water-gas shift (CO₂ + H₂ ⇌ CO + H₂O) → cobalt
// low-temperature FT (CO + 2H₂ → –CH₂– + H₂O) → wax hydrocracking → C₅+ liquids, with the tail gas
// (unconverted CO₂ and CO, H₂, C₁–C₄ lights) recycled to the RWGS reactor, where most lights are
// reformed, and a small purge.
//
// The recipe (data/pathways.js 'ft-liquids', 'green-ft') prices the island at IEA's 890 USD/kW of
// liquid and 0.22 kWh/kg of electricity, and its mass balance is pure stoichiometry: every carbon of
// CO₂ lands in the product (12 CO₂ + 37 H₂ → C₁₂H₂₆ + 24 H₂O). A real loop loses carbon to the purge
// and, when the RWGS furnace burns tail gas for its 900 °C heat, to the furnace; it needs that heat
// (+41 kJ/mol CO₂), compresses H₂ and CO₂ to loop pressure, and makes ~152 kJ/mol of 210 °C steam in
// the FT reactor. This model builds the island from that:
//   RWGS equilibrium (van 't Hoff) per pass → loop carbon balance to steady state (recycle, purge,
//   furnace fuel, lights reforming) → carbon efficiency → feed factors for H₂ and CO₂ (inputFactors) →
//   heat and compression kWh, steam-turbine credit → RWGS tubes (alloy, sized by heat flux), FT tubes
//   (boiling water, sized by catalyst and heat removal), compressors, exchangers, separation and
//   hydrocracker → installed $ per kg/day (24 h nameplate), kWh per kg, idiot index.
// The product is the recipe's C₁₂H₂₆ diesel proxy: all C₅+ liquids after hydrocracking (diesel, jet,
// naphtha) count as product. Commodity prices come from data/bom.js; catalyst raw materials it lacks
// are in DEFAULTS.extraCommodities. Screening grade.
(function exposeFischerTropschDesign(root, factory) {
  const api = factory(typeof require === 'function' ? require('../../data/bom.js') : root.FoundryBom);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    root.FoundryDesigns = root.FoundryDesigns || {};
    root.FoundryDesigns[api.id] = api;
  }
})(globalThis, Bom => {
  const R = 8.314462618; // J/(mol·K)
  const NM3_PER_MOL = 0.022414;
  const M_PRODUCT = 170.34; // g/mol C₁₂H₂₆, the recipe's product
  const C_PER_KG = 12 / (M_PRODUCT / 1000); // 70.45 mol C per kg product
  const H2_PER_C = 37 / 12; // recipe stoichiometry: CO₂ → CO (1 H₂) and CO → CH₂.₁₇ (2.08 H₂)
  const STEEL_DENSITY = 7850;
  const SCALE_EXPONENT = 0.85; // engine/company.js DEFAULTS.scale
  const SCALE_FLOOR = 0.4;
  // RWGS CO₂ + H₂ ⇌ CO + H₂O: ΔH° = +41.2 kJ/mol, ΔG°298 = +28.6 kJ/mol (constant ΔH, screening).
  const RWGS_DH = 41200;
  const RWGS_DS = (41200 - 28600) / 298.15;
  const DRM_DH = 247000; // CH₄ + CO₂ → 2CO + 2H₂, per mol CH₄ (the lights reformed in the RWGS section)
  const SR_DH = 206000; // steam reforming per mol C (CH₄ + H₂O → CO + 3H₂; recycled naphtha, screening)
  const FT_DH = 152000; // −ΔH per mol CH₂ at 220 °C
  // Lower heating values (J/mol) of the tail gas, for the fired furnace: CO, H₂, lights per mol C.
  const LHV = Object.freeze({ CO: 283000, H2: 242000, lightsPerC: 700000 });

  // Recipe basis: data/pathways.js 'ft-liquids' and 'green-ft' (same node): $465 per kg/day at 1 t/day,
  // 0.22 kWh/kg, all carbon of the CO₂ to product.
  const RECIPE = Object.freeze({
    'ft-liquids': Object.freeze({ usdPerKgDay: 465, kWhPerKg: 0.22, refKgPerDay: 1000, pathwayId: 'ft-liquids', alsoPathways: Object.freeze(['green-ft']), carbonEfficiency: 1 }),
  });

  const DEFAULTS = Object.freeze({
    operation: 'sun-following', // 'sun-following' (flexible: true) | 'baseload' (firmed by the simulator)
    scaleKgPerDay: null, // nameplate kg diesel/day (the naphtha comes with it); null → 100 × the recipe reference (the scoreboard plant)
    pressureBar: 25, // loop pressure (RWGS and FT; cobalt LTFT 20–30 bar)
    h2SupplyBar: 1.05, // lean electrolyzer is atmospheric; a pressurized stack gives ~30 bar
    co2SupplyBar: 1.05, // DAC desorbs at ~1 bar; bought CO₂ arrives vaporized at ~15 bar
    // RWGS section
    rwgsTemperatureC: 900,
    rwgsHeating: 'electric', // 'electric' (resistance-heated tubes) | 'fired' (furnace burning tail gas: carbon lost)
    rwgsH2ToCo2: 3, // inlet H₂ : CO₂ (fresh + recycle)
    lightsReformed: 0.8, // share of the recycled C₁–C₄ reformed to syngas per pass (with CO₂, dry reforming)
    recuperatorApproachK: 120, // feed/effluent recuperator: the heater lifts the feed the last ΔT
    electricHeaterEfficiency: 0.95,
    furnaceEfficiency: 0.85, // fired: radiant + convection section
    rwgsHeatFluxKWPerM2: 40, // tube wall flux: electric ~30–60, fired reformer tubes ~50–80
    rwgsTubeIdMm: 100,
    rwgsTubeLengthM: 10,
    rwgsAllowableMPa: 12, // alloy 800H / HP-Nb at ~950 °C wall, creep-limited (ASME II-D order)
    rwgsGhsvPerH: 15000,
    // FT section (cobalt, multi-tubular, boiling water)
    ftTemperatureC: 220,
    asfAlpha: 0.9, // Anderson–Schulz–Flory chain-growth probability (Co LTFT 0.85–0.93)
    methaneExcess: 0.04, // methane above ASF (cobalt makes more C₁ than ASF predicts)
    coConversionPerPass: 0.6,
    catalystProductivity: 0.2, // kg C₅+ per kg catalyst per hour (Co fixed bed 0.1–0.3)
    catalystBulkKgPerM3: 1000,
    catalystLifeYears: 4,
    ftTubeIdMm: 25,
    ftTubeLengthM: 10,
    ftHeatTransferU: 250, // W/m²K bed-to-wall
    coolantDeltaK: 12, // reactor minus boiling-water temperature
    crackYield: 0.92, // wax (C₂₁+) to liquid in the hydrocracker; the rest to lights
    crackDieselShare: 0.8, // of the cracked wax, to middle distillate (diesel/jet); the rest to naphtha
    // Share of the naphtha sent back to a pre-reformer ahead of the shift (steam-reformed to syngas: more
    // diesel per kg of CO₂, at the cost of reforming heat and a bigger loop) instead of being sold.
    naphthaRecycle: 0,
    // C₅–C₉ naphtha is sold as a co-product (steam-cracker feed): CFR Japan ≈ $630–700/t in 2024
    // (Platts / Argus order), below diesel's $0.90/kg. Middle distillate (C₁₀–C₂₀, jet included) is the product.
    naphthaUsdPerKg: 0.65,
    hydrocrackH2KgPerKgWax: 0.012,
    purgeFraction: 0.02, // of the tail gas, to flare (holds loop inerts and unreformed lights)
    loopPressureDropBar: 3,
    // Steam (210 °C, ~19 bar) from the FT exotherm
    steamRecovery: 0.9,
    productHeatKWhPerKg: 0.12, // distillation and hydrocracker preheat, from the steam
    steamTurbine: true, // condensing turbine on the surplus steam
    steamTurbineEfficiency: 0.2, // heat → electricity, saturated 19 bar to 0.1 bar
    steamTurbineUsdPerKW: 500,
    otherKWhPerKg: 0.06, // pumps, air coolers, product workup
    // Hot standby (sun-following)
    offHoursPerDay: 16,
    standbyWPerKgDay: 0.6, // insulation losses held at ~200 °C overnight, per kg/day of nameplate
    cyclingCatalystLifeFactor: 0.75,
    minTurndown: 0.3,
    moduleKgPerDay: 50000,
    turndownModules: 4,
    discountRate: 0.08,
    lifeYears: 25,
    steelAllowableMPa: 118,
    // Catalyst raw materials not in data/bom.js ($/kg), screening 2024.
    extraCommodities: Object.freeze({
      cobalt: 33, // LME cobalt 2024 ≈ $26–35k/t
      alumina: 0.45,
    }),
    compressor: Object.freeze({
      isentropicEfficiency: 0.75,
      maxStageRatio: 3,
      suctionC: 40,
      steelKgPerKWAt1MW: 35,
      sizeExponent: -0.25,
      motorCopperKgPerKW: 0.6,
      motorSteelKgPerKW: 3,
      gasFactor: Object.freeze({ H2: 1, CO2: 0.6, syngas: 0.8 }),
    }),
    vfdUsdPerKW: 45,
    heaterPowerUsdPerKW: 60, // transformer + thyristor supply for the electric RWGS
    burnerUsdPerKW: 25, // fired: burners, fans, stack per kW of fired duty
    hx: Object.freeze({ gasGasU: 250, condenserU: 400, approachK: 20, condenserLmtdK: 15, kgPerM2: 30 }),
    separationSteelKgPerKgDay: 0.35, // hot / cold separators, hydrocracker, product column, tanks (lumped)
    separationStainlessKgPerKgDay: 0.05,
    labourUsdPerHour: 40,
    manufacturing: Object.freeze({
      reactor: 3, rwgs: 4, vessels: 3, hx: 3, compressor: 15, motor: 3, catalyst: 3, insulation: 2, civil: 1.5,
    }),
    installFactor: 1.3,
    pipingSteelFraction: 0.5,
    concreteKgPerKgSteel: 3,
    fixedUsdPerTrain: 300000,
    trainHoursPerTrain: 600,
    fixedRefKgPerDay: 100000,
    fixedScaleExponent: 0.3,
  });

  // 'today': a stick-built baseload train with a fired RWGS furnace burning tail gas (the e-fuels
  // demonstrators' layout), no steam turbine, a pressurized electrolyzer and today's markups.
  // 'lean': electric RWGS with lights reformed and a 2% purge, sun-following modules in hot standby,
  // steam turbine on the surplus FT steam, shop-built at small-module markups.
  const PRESETS = Object.freeze({
    today: Object.freeze({
      label: 'Today: stick-built baseload loop, fired RWGS furnace on tail gas',
      params: Object.freeze({
        operation: 'baseload',
        h2SupplyBar: 30,
        rwgsHeating: 'fired',
        lightsReformed: 0.5,
        purgeFraction: 0.03,
        asfAlpha: 0.88,
        catalystProductivity: 0.12,
        steamTurbine: false,
        manufacturing: { reactor: 6, rwgs: 8, vessels: 6, hx: 6, compressor: 70, motor: 5, catalyst: 5, insulation: 3, civil: 2.5 },
        installFactor: 2.4,
        pipingSteelFraction: 1.0,
        concreteKgPerKgSteel: 6,
        separationSteelKgPerKgDay: 0.6,
        separationStainlessKgPerKgDay: 0.1,
        fixedUsdPerTrain: 3.0e6,
        trainHoursPerTrain: 8000,
        turndownModules: 1,
        moduleKgPerDay: 3.0e6,
        minTurndown: 0.5,
      }),
    }),
    lean: Object.freeze({
      label: 'Lean sun-following: electric RWGS, lights and most naphtha reformed, steam turbine, small modules',
      // Recycle 60% of the naphtha to the pre-reformer: what is left (~0.16 kg per kg diesel) fits even the
      // low estimate of the world naphtha market at world diesel scale, so the diesel cost does not hang on
      // that estimate (docs/designs/fischer-tropsch.md: 40% is cheaper if the IEA's larger market holds).
      params: Object.freeze({ operation: 'sun-following', naphthaRecycle: 0.6 }),
    }),
  });

  const CONTROLS = Object.freeze([
    { key: 'operation', label: 'Operation', options: [['sun-following', 'Sun-following (flexible, hot standby at night)'], ['baseload', 'Baseload (firmed by batteries + H₂ buffer)']] },
    { key: 'rwgsHeating', label: 'RWGS heating', options: [['electric', 'Electric (resistance-heated tubes)'], ['fired', 'Fired furnace on tail gas (burns carbon)']] },
    { key: 'pressureBar', label: 'Loop pressure', unit: 'bar', min: 10, max: 40, step: 1, hint: 'cobalt LTFT 20–30 bar; higher → smaller vessels, more feed compression' },
    { key: 'rwgsTemperatureC', label: 'RWGS temperature', unit: '°C', min: 700, max: 1000, step: 10, hint: 'hotter → more CO₂ converted per pass, less recycle, more heat and alloy' },
    { key: 'asfAlpha', label: 'Chain growth (ASF α)', unit: '', min: 0.8, max: 0.95, step: 0.005, hint: 'higher → fewer lights, more wax to crack' },
    { key: 'purgeFraction', label: 'Tail-gas purge', unit: '', min: 0.005, max: 0.2, step: 0.005, hint: 'carbon lost to flare vs lights and inerts building up in the loop' },
    { key: 'lightsReformed', label: 'Lights reformed per pass', unit: '', min: 0, max: 0.95, step: 0.05, hint: 'C₁–C₄ turned back into syngas in the RWGS section' },
    { key: 'naphthaRecycle', label: 'Naphtha recycled', unit: '', min: 0, max: 1, step: 0.05, hint: 'share of the naphtha steam-reformed back to syngas: more diesel per kg CO₂, more heat; the rest is sold' },
    { key: 'h2SupplyBar', label: 'H₂ supply pressure', unit: 'bar', min: 1, max: 40, step: 1, hint: 'atmospheric lean electrolyzer vs ~30 bar pressurized stack' },
    { key: 'co2SupplyBar', label: 'CO₂ supply pressure', unit: 'bar', min: 1, max: 40, step: 1, hint: 'DAC ~1 bar; bought CO₂ vaporized at ~15 bar' },
    { key: 'scaleKgPerDay', label: 'Plant scale', unit: 'kg/day', min: 1000, max: 5e6, step: 1000, hint: 'nameplate liquids per day' },
  ]);

  // ---------------------------------------------------------------- helpers
  function merge(params = {}) {
    const p = { ...DEFAULTS, ...params };
    for (const key of ['extraCommodities', 'compressor', 'hx', 'manufacturing']) p[key] = { ...DEFAULTS[key], ...(params[key] || {}) };
    for (const k of ['pressureBar', 'h2SupplyBar', 'co2SupplyBar', 'rwgsTemperatureC', 'asfAlpha', 'purgeFraction', 'lightsReformed']) p[k] = Number(p[k]);
    return p;
  }
  function price(material, p) {
    if (Bom.COMMODITIES[material]) return Bom.COMMODITIES[material].usdPerKg;
    if (p.extraCommodities[material] != null) return p.extraCommodities[material];
    throw new Error(`unknown material: ${material}`);
  }
  function replacementPvFactor(life, p) {
    let pv = 0;
    for (let t = life; t < p.lifeYears - 1e-9; t += life) pv += (1 + p.discountRate) ** -t;
    return pv;
  }
  function waterPsatBar(tC) {
    return (10 ** (8.14019 - 1810.94 / (244.485 + tC))) * 133.322 / 1e5;
  }
  function wallM(pBar, dM, allowableMPa, corrosionMm, minMm) {
    const P = pBar / 10;
    return Math.max(minMm / 1000, (P * dM) / (2 * allowableMPa - 1.2 * P) + corrosionMm / 1000);
  }
  function compressionJPerMol(pIn, pOut, gamma, p) {
    if (!(pOut > pIn * 1.0001)) return { jPerMol: 0, stages: 0 };
    const ratio = pOut / pIn;
    const stages = Math.max(1, Math.ceil(Math.log(ratio) / Math.log(p.compressor.maxStageRatio) - 1e-9));
    const T = 273.15 + p.compressor.suctionC;
    return { jPerMol: (stages * gamma / (gamma - 1) * R * T * (ratio ** ((gamma - 1) / (gamma * stages)) - 1)) / p.compressor.isentropicEfficiency, stages };
  }
  function compressorKgPerKW(kW, p) {
    return p.compressor.steelKgPerKWAt1MW * Math.max(kW / 1000, 0.01) ** p.compressor.sizeExponent;
  }
  function turndownLoss(minTurndown, modules) {
    const floor = minTurndown / Math.max(1, modules);
    let total = 0;
    let lost = 0;
    for (let i = 0; i < 1000; i += 1) {
      const load = Math.min(1, Math.sin(Math.PI * (i + 0.5) / 1000) / 0.75);
      total += load;
      if (load < floor) lost += load;
    }
    return lost / total;
  }

  // ---------------------------------------------------------------- physics
  function rwgsK(tC) {
    const T = tC + 273.15;
    return Math.exp(-(RWGS_DH - T * RWGS_DS) / (R * T));
  }
  // Equilibrium CO₂ conversion of an inlet { co2, h2, co } (mol; water knocked out upstream). Equimolar,
  // so pressure-independent.
  function rwgsEquilibrium(inlet, tC) {
    const K = rwgsK(tC);
    const { co2, h2, co = 0 } = inlet;
    let lo = 0;
    let hi = Math.min(co2, h2) * (1 - 1e-12);
    for (let i = 0; i < 100; i += 1) {
      const x = (lo + hi) / 2;
      if ((co + x) * x - K * (co2 - x) * (h2 - x) > 0) hi = x; else lo = x;
    }
    const x = (lo + hi) / 2;
    return { extent: x, conversion: x / co2, K };
  }
  // Carbon split of converted CO by Anderson–Schulz–Flory chain growth (weight ≈ carbon fraction),
  // with methane above ASF and C₂₁+ wax hydrocracked to liquid at crackYield.
  // The liquids split into naphtha (C₅–C₉) and middle distillate sold as diesel (C₁₀–C₂₀); cracked wax
  // goes crackDieselShare to distillate, the rest to naphtha.
  function ftSelectivity(alpha, methaneExcess, crackYield, crackDieselShare = DEFAULTS.crackDieselShare) {
    const W = n => n * (1 - alpha) ** 2 * alpha ** (n - 1);
    let lights = 0;
    let naphtha = 0;
    let distillate = 0;
    for (let n = 1; n <= 4; n += 1) lights += W(n);
    for (let n = 5; n <= 9; n += 1) naphtha += W(n);
    for (let n = 10; n <= 20; n += 1) distillate += W(n);
    const wax = Math.max(0, 1 - lights - naphtha - distillate);
    const scale = 1 - methaneExcess;
    const waxC = wax * scale;
    const cracked = waxC * crackYield;
    const dieselC = distillate * scale + cracked * crackDieselShare;
    const naphthaC = naphtha * scale + cracked * (1 - crackDieselShare);
    const product = dieselC + naphthaC;
    return { lights: 1 - product, product, diesel: dieselC, naphtha: naphthaC, dieselShare: dieselC / product, wax: waxC, methane: W(1) * scale + methaneExcess, crackedToLights: waxC * (1 - crackYield) };
  }

  // Steady-state loop per mol/s of fresh CO₂: recycle tail gas to RWGS; purge φ to flare; a fired furnace
  // burns tail gas (β) for the RWGS heat. Returns flows per mol fresh carbon and the carbon efficiency.
  function loop(p) {
    const sel = ftSelectivity(p.asfAlpha, p.methaneExcess, p.crackYield, p.crackDieselShare);
    const X = p.coConversionPerPass;
    const rho = p.lightsReformed;
    const fired = p.rwgsHeating === 'fired';
    const cpGas = 31; // J/(mol·K), syngas average
    const nr = Math.min(1, Math.max(0, Number(p.naphthaRecycle) || 0));
    let rec = { co2: 0, co: 0, lights: 0, naphtha: 0 };
    let beta = 0;
    let s = null;
    for (let i = 0; i < 400; i += 1) {
      const inCo2 = 1 + rec.co2;
      const h2 = p.rwgsH2ToCo2 * inCo2;
      const eq = rwgsEquilibrium({ co2: inCo2, h2, co: rec.co }, p.rwgsTemperatureC);
      // Dry reforming of the lights, CH₄ + CO₂ → 2CO + 2H₂ (per mol lights carbon), on what the shift left.
      const reformed = Math.min(rho * rec.lights, inCo2 - eq.extent);
      // Recycled naphtha: fully steam-reformed in a pre-reformer ahead of the shift (CₙHₘ + nH₂O → nCO +
      // (n + m/2)H₂, steam from the FT steam system), one CO per carbon.
      const naphthaReformed = rec.naphtha;
      const outCo = rec.co + eq.extent + 2 * reformed + naphthaReformed;
      const outCo2 = inCo2 - eq.extent - reformed;
      const outLights = rec.lights - reformed;
      const converted = X * outCo;
      const dieselC = converted * sel.diesel;
      const naphthaMade = converted * sel.naphtha;
      const naphthaKept = naphthaMade * (1 - nr);
      const product = dieselC + naphthaKept; // sold liquids
      const lightsMade = converted * sel.lights;
      const tail = { co2: outCo2, co: outCo - converted, lights: outLights + lightsMade };
      const tailC = tail.co2 + tail.co + tail.lights;
      // RWGS duty: reaction + reforming + the last ΔT of sensible heat (the recuperator does the rest).
      const inletMol = inCo2 + h2 + rec.co + rec.lights + rec.naphtha;
      const dutyW = eq.extent * RWGS_DH + reformed * DRM_DH + naphthaReformed * SR_DH + inletMol * cpGas * p.recuperatorApproachK;
      if (fired) {
        // Fuel: tail gas at its LHV (H₂ in the tail ≈ 2 per CO left plus 3 per mol lights C), to cover the duty.
        const tailLhvPerC = (tail.co * (LHV.CO + 2 * LHV.H2) + tail.lights * LHV.lightsPerC + tail.co2 * 0) / Math.max(tailC, 1e-12);
        beta = Math.min(0.9, dutyW / p.furnaceEfficiency / Math.max(tailLhvPerC * tailC, 1e-12));
      }
      const keep = Math.max(0, 1 - p.purgeFraction - beta);
      // Recycled naphtha is a liquid sent back, not tail gas: no purge, no furnace.
      const next = { co2: tail.co2 * keep, co: tail.co * keep, lights: tail.lights * keep, naphtha: naphthaMade * nr };
      s = { eq, inCo2, h2, inletMol, outCo, converted, product, dieselC, naphthaMade, naphthaKept, naphthaReformed, lightsMade, tail, tailC, dutyW, reformed, beta, keep, sel };
      const d = Math.abs(next.co2 - rec.co2) + Math.abs(next.co - rec.co) + Math.abs(next.lights - rec.lights) + Math.abs(next.naphtha - rec.naphtha);
      rec = next;
      if (d < 1e-12) break;
    }
    const recycledC = rec.co2 + rec.co + rec.lights + rec.naphtha;
    return {
      ...s,
      // Of the liquids sold: diesel (middle distillate) share, and everything the FT reactor makes per
      // unit of sold liquids (recycled naphtha included), which sizes the reactor and workup.
      dieselShare: s.dieselC / Math.max(s.product, 1e-12),
      madePerSold: (s.dieselC + s.naphthaMade) / Math.max(s.product, 1e-12),
      recycle: rec,
      recycleRatio: recycledC, // mol recycled carbon per mol fresh CO₂
      carbonEfficiency: s.product, // mol product C per mol fresh CO₂ (steady state)
      purgedC: s.tailC * p.purgeFraction,
      burnedC: s.tailC * s.beta,
      lightsShareInRecycle: rec.lights / Math.max(recycledC, 1e-12),
    };
  }

  // ---------------------------------------------------------------- design
  function recipeAt(S) {
    const r = RECIPE['ft-liquids'];
    const sf = Math.max(SCALE_FLOOR, Math.min(1, (S / r.refKgPerDay) ** (SCALE_EXPONENT - 1)));
    return { usdPerKgDay: r.usdPerKgDay * sf, kWhPerKg: r.kWhPerKg, scaleFactor: sf };
  }

  function design(params = {}) {
    const p = merge(params);
    const S = Number(p.scaleKgPerDay) > 0 ? Number(p.scaleKgPerDay) : 100 * RECIPE['ft-liquids'].refKgPerDay;
    const flexible = p.operation !== 'baseload';
    const fired = p.rwgsHeating === 'fired';
    const L = loop(p);
    const ce = L.carbonEfficiency;
    // Per kg product: fresh carbon and hydrogen (H₂ in proportion to carbon, plus hydrocracking).
    // The plant makes S kg/day of diesel (middle distillate) and, with it, naphtha: S / ds kg/day of liquids.
    // Everything is per kg of diesel, the recipe's product; the naphtha is a co-product.
    const ds = L.dieselShare;
    const liqPerDiesel = 1 / ds;
    const naphthaKgPerKg = liqPerDiesel - 1;
    const freshCMolPerKg = C_PER_KG / ce * liqPerDiesel;
    const hydrocrackH2Kg = p.hydrocrackH2KgPerKgWax * L.sel.wax / L.sel.product * liqPerDiesel;
    const h2KgPerKg = C_PER_KG * H2_PER_C / ce * 2.016 / 1000 * liqPerDiesel + hydrocrackH2Kg;
    const co2KgPerKg = freshCMolPerKg * 44.01 / 1000;
    const recipeH2 = C_PER_KG * H2_PER_C * 2.016 / 1000;
    const recipeCo2 = C_PER_KG * 44.01 / 1000;
    const inputFactors = { H2: h2KgPerKg / recipeH2, CO2: co2KgPerKg / recipeCo2 };

    // Plant rates at nameplate (24 h basis), mol/s.
    const kgPerS = S / 86400; // diesel
    const liqKgPerS = kgPerS * liqPerDiesel;
    const freshMolS = freshCMolPerKg * kgPerS; // fresh CO₂
    const per = x => x * freshMolS; // loop quantities are per mol fresh CO₂
    const kWh = W => W / 1000 / (kgPerS * 3600); // W at nameplate → kWh per kg

    // Energy.
    const rwgsDutyW = per(L.dutyW);
    const heaterElecW = fired ? 0 : rwgsDutyW / p.electricHeaterEfficiency;
    const h2Comp = compressionJPerMol(p.h2SupplyBar, p.pressureBar, 1.41, p);
    const co2Comp = compressionJPerMol(p.co2SupplyBar, p.pressureBar, 1.29, p);
    const recComp = compressionJPerMol(p.pressureBar - p.loopPressureDropBar, p.pressureBar, 1.38, p);
    const h2MolS = h2KgPerKg * kgPerS * 1000 / 2.016;
    const recycleMolS = per(L.recycleRatio) * 3; // tail gas: ~2 H₂ per recycled carbon ride along
    const h2KW = h2MolS * h2Comp.jPerMol / 1000;
    const co2KW = freshMolS * co2Comp.jPerMol / 1000;
    const recKW = recycleMolS * recComp.jPerMol / 1000;
    const ftHeatW = per(L.converted) * FT_DH;
    const steamW = ftHeatW * p.steamRecovery;
    const surplusSteamW = Math.max(0, steamW - p.productHeatKWhPerKg * liqKgPerS * 3.6e6);
    const turbineW = p.steamTurbine ? surplusSteamW * p.steamTurbineEfficiency : 0;
    const kWhParts = {
      rwgsHeat: kWh(heaterElecW),
      h2Compression: kWh(h2KW * 1000),
      co2Compression: kWh(co2KW * 1000),
      recycle: kWh(recKW * 1000),
      other: p.otherKWhPerKg * liqPerDiesel,
      standby: flexible ? p.standbyWPerKgDay * p.offHoursPerDay / 1000 * liqPerDiesel : 0,
      steamTurbine: -kWh(turbineW),
    };
    const kWhPerKg = Object.values(kWhParts).reduce((a, b) => a + b, 0);

    // Equipment.
    const trains = Math.max(Math.ceil(S / p.moduleKgPerDay), flexible ? Math.max(1, p.turndownModules) : 1);
    const trainScale = (S / trains / p.fixedRefKgPerDay) ** p.fixedScaleExponent;
    const mf = p.manufacturing;
    const parts = [];
    const add = (part, material, kgPlant, manufacturing, note) => {
      const kg = kgPlant / S;
      const usdMaterials = kg * price(material, p);
      parts.push({ part, material, kg, usdMaterials, manufacturing, usd: usdMaterials * manufacturing, note });
    };
    const bought = (part, usdPlant, note) => parts.push({ part, material: null, kg: null, usdMaterials: 0, manufacturing: null, usd: usdPlant / S, note });

    // RWGS: alloy tubes sized by wall heat flux (fired tubes also sit in a refractory box).
    const dR = p.rwgsTubeIdMm / 1000;
    const tR = wallM(p.pressureBar, dR, p.rwgsAllowableMPa, 1, 6);
    const rwgsAreaM2 = rwgsDutyW / (p.rwgsHeatFluxKWPerM2 * 1000);
    const rwgsTubes = Math.max(1, Math.ceil(rwgsAreaM2 / (Math.PI * dR * p.rwgsTubeLengthM)));
    const rwgsTubeKg = rwgsTubes * p.rwgsTubeLengthM * Math.PI * (dR + tR) * tR * STEEL_DENSITY;
    // Alloy 800H ≈ 32% Ni, rest stainless-grade Fe–Cr.
    const alloyKg = rwgsTubeKg;
    add('RWGS tubes, alloy 800H (Ni share)', 'nickel', alloyKg * 0.32, mf.rwgs, `${rwgsTubes.toLocaleString('en-US')} × ${p.rwgsTubeIdMm} mm × ${p.rwgsTubeLengthM} m, ${(tR * 1000).toFixed(1)} mm wall at ${p.pressureBar} bar, ${p.rwgsTemperatureC} °C; ${(rwgsAreaM2).toFixed(0)} m² at ${p.rwgsHeatFluxKWPerM2} kW/m²`);
    add('RWGS tubes, alloy 800H (Fe–Cr share)', 'stainless-steel', alloyKg * 0.68, mf.rwgs, '');
    const boxKg = rwgsAreaM2 * (fired ? 120 : 60); // casing steel per m² of tube (fired: radiant box + convection)
    add(fired ? 'Furnace casing and convection section' : 'Heater casing and bus bars', 'steel', boxKg, mf.vessels, fired ? 'radiant box, convection bank, stack' : 'insulated enclosure');
    add(fired ? 'Furnace refractory' : 'Heater insulation', 'refractory', rwgsAreaM2 * (fired ? 400 : 150), mf.insulation, '');
    if (fired) bought('Burners, fans, stack', rwgsDutyW / 1000 / p.furnaceEfficiency * p.burnerUsdPerKW, `$${p.burnerUsdPerKW}/kW fired`);
    else bought('Heater power supply (transformer, thyristors)', heaterElecW / 1000 * p.heaterPowerUsdPerKW, `${(heaterElecW / 1e6).toFixed(1)} MW at $${p.heaterPowerUsdPerKW}/kW`);
    // RWGS catalyst (Ni or Mo₂C screening: priced as 15% Ni on alumina).
    const rwgsCatM3 = per(L.inletMol) * 3600 * NM3_PER_MOL / p.rwgsGhsvPerH;
    const rwgsCatKg = rwgsCatM3 * 1000;
    const rwgsCatUsdPerKg = 0.15 * price('nickel', p) + 0.85 * price('alumina', p);
    // FT reactor: catalyst for the productivity; tubes the larger of catalyst volume and heat-removal area.
    const madePerDiesel = liqPerDiesel * L.madePerSold; // C₅+ the FT reactor makes per kg diesel sold
    const catKg = (S * madePerDiesel / 24) / p.catalystProductivity;
    const vCat = catKg / p.catalystBulkKgPerM3;
    const d = p.ftTubeIdMm / 1000;
    const t = wallM(p.pressureBar, d, p.steelAllowableMPa, 0.5, 1.5);
    const areaReq = ftHeatW / (p.ftHeatTransferU * p.coolantDeltaK);
    const vTubes = Math.max(vCat, areaReq * d / 4);
    const nTubes = Math.max(1, Math.ceil(vTubes / (Math.PI / 4 * d * d * p.ftTubeLengthM)));
    const heatLimited = areaReq * d / 4 > vCat;
    const tubeKg = nTubes * p.ftTubeLengthM * Math.PI * (d + t) * t * STEEL_DENSITY;
    const steamBar = waterPsatBar(p.ftTemperatureC - p.coolantDeltaK);
    const pitch = 1.3 * (d + 2 * t);
    const shellMaxD = 4;
    const perShell = Math.max(1, Math.floor((Math.PI / 4 * shellMaxD ** 2) / (0.866 * pitch ** 2 * 1.1)));
    const shells = Math.ceil(nTubes / perShell);
    const D = Math.sqrt((nTubes / shells * 0.866 * pitch ** 2 * 1.1) / (Math.PI / 4));
    const shellT = wallM(Math.max(steamBar, p.pressureBar), D, p.steelAllowableMPa, 1.5, 8);
    const shellKg = shells * (Math.PI * D * (p.ftTubeLengthM + 0.5 * D) * shellT + 2 * Math.PI / 4 * D * D * shellT * 1.2) * STEEL_DENSITY;
    const tsT = Math.max(0.03, 0.25 * D * Math.sqrt((Math.max(steamBar, p.pressureBar) / 10) / p.steelAllowableMPa));
    const tubesheetKg = shells * 2 * Math.PI / 4 * D * D * tsT * 0.6 * STEEL_DENSITY;
    add('FT reactor tubes', 'steel', tubeKg, mf.reactor, `${nTubes.toLocaleString('en-US')} × ${p.ftTubeIdMm} mm × ${p.ftTubeLengthM} m${heatLimited ? ' (sized by heat removal)' : ' (sized by catalyst)'}`);
    add('FT reactor shells and heads', 'steel', shellKg, mf.reactor, `${shells} × Ø${D.toFixed(2)} m, boiling water at ${steamBar.toFixed(0)} bar`);
    add('FT tubesheets', 'steel', tubesheetKg, mf.reactor, `${(tsT * 1000).toFixed(0)} mm`);
    // Catalyst charges: Co 20% / Pt 0.05% / alumina (FT); Ni/alumina (RWGS).
    const ftCatUsdPerKg = 0.2 * price('cobalt', p) + 0.0005 * price('platinum', p) + 0.8 * price('alumina', p);
    parts.push({ part: 'FT catalyst charge (20% Co, 0.05% Pt / Al₂O₃)', material: 'catalyst', kg: catKg / S, usdMaterials: catKg / S * ftCatUsdPerKg, manufacturing: mf.catalyst, usd: catKg / S * ftCatUsdPerKg * mf.catalyst, note: `${vCat.toFixed(1)} m³ at ${p.catalystProductivity} kg/kg·h` });
    parts.push({ part: 'RWGS catalyst charge', material: 'catalyst', kg: rwgsCatKg / S, usdMaterials: rwgsCatKg / S * rwgsCatUsdPerKg, manufacturing: mf.catalyst, usd: rwgsCatKg / S * rwgsCatUsdPerKg * mf.catalyst, note: `${rwgsCatM3.toFixed(1)} m³ at ${p.rwgsGhsvPerH} h⁻¹` });
    // Compressors.
    const compressors = [
      { name: 'H₂ feed compressor', kW: h2KW, stages: h2Comp.stages, gas: 'H2' },
      { name: 'CO₂ feed compressor', kW: co2KW, stages: co2Comp.stages, gas: 'CO2' },
      { name: 'Tail-gas recycle compressor', kW: recKW, stages: recComp.stages, gas: 'syngas' },
    ];
    for (const c of compressors) {
      if (!(c.kW > 0)) continue;
      const kgPerKW = compressorKgPerKW(c.kW / trains, p) * (p.compressor.gasFactor[c.gas] ?? 1);
      add(c.name, 'steel', c.kW * kgPerKW, mf.compressor, `${c.kW.toFixed(0)} kW in ${trains} × ${(c.kW / trains).toFixed(0)} kW, ${c.stages} stage(s)`);
      add(`${c.name} motor`, 'copper', c.kW * p.compressor.motorCopperKgPerKW, mf.motor, 'windings');
      add(`${c.name} motor iron`, 'steel', c.kW * p.compressor.motorSteelKgPerKW, mf.motor, 'electrical steel + frame');
    }
    const compKW = compressors.reduce((a, c) => a + c.kW, 0);
    if (flexible) bought('Variable-speed drives', compKW * p.vfdUsdPerKW, `$${p.vfdUsdPerKW}/kW: 20–100% turndown`);
    // Exchangers: RWGS recuperator (alloy share 20%), syngas cooler / water knock-out, FT product condenser.
    const cpGas = 31;
    const recupW = per(L.inletMol) * cpGas * (p.rwgsTemperatureC - p.recuperatorApproachK - 40);
    const coolerW = per(L.inletMol) * cpGas * (p.recuperatorApproachK + 150) + per(L.eq.extent) * 40700;
    const condW = per(L.converted) * 40700 + per(L.inletMol) * cpGas * 150;
    const hxM2 = recupW / (p.hx.gasGasU * p.recuperatorApproachK) + coolerW / (p.hx.condenserU * 60) + condW / (p.hx.condenserU * p.hx.condenserLmtdK);
    add('Heat exchangers (recuperator, syngas cooler, condensers)', 'steel', hxM2 * p.hx.kgPerM2 * 0.8, mf.hx, `${(hxM2 / S * 1000).toFixed(1)} m² per t/day`);
    add('Recuperator hot end (stainless)', 'stainless-steel', hxM2 * p.hx.kgPerM2 * 0.2, mf.hx, '');
    add('Separation, hydrocracker, product column, tanks', 'steel', p.separationSteelKgPerKgDay * S * madePerDiesel, mf.vessels, `${p.separationSteelKgPerKgDay} kg steel per kg/day of liquids (lumped)`);
    add('Separation: alloy service', 'stainless-steel', p.separationStainlessKgPerKgDay * S * madePerDiesel, mf.vessels, '');
    if (L.naphthaReformed > 0) add('Naphtha pre-reformer', 'stainless-steel', S * madePerDiesel * 0.02, mf.rwgs, `${(p.naphthaRecycle * 100).toFixed(0)}% of the naphtha reformed back to syngas ahead of the shift`);
    add('Steam drum', 'steel', Math.max(500, ftHeatW / 1e6 * 400), mf.vessels, `${steamBar.toFixed(0)} bar`);
    if (p.steamTurbine && turbineW > 0) bought('Steam turbine generator', turbineW / 1000 * p.steamTurbineUsdPerKW, `${(turbineW / 1e6).toFixed(1)} MW on the surplus FT steam`);
    const equipSteel = parts.filter(x => x.material === 'steel' || x.material === 'stainless-steel').reduce((a, x) => a + x.kg * S, 0);
    add('Loop piping, valves, structure', 'steel', equipSteel * p.pipingSteelFraction, mf.vessels, `${p.pipingSteelFraction}× equipment steel`);
    if (flexible) add('Hot-standby insulation', 'refractory', S * liqPerDiesel * 0.05, mf.insulation, 'loop held at ~200 °C overnight');
    bought('Controls, analyzers, safety, engineering', trains * p.fixedUsdPerTrain * trainScale, `${trains} train(s) × $${(p.fixedUsdPerTrain * trainScale / 1e3).toFixed(0)}k`);
    bought('Assembly & commissioning labour', trains * p.trainHoursPerTrain * trainScale * p.labourUsdPerHour, `${(p.trainHoursPerTrain * trainScale).toFixed(0)} h per train`);
    const steelTotal = parts.filter(x => x.material === 'steel' || x.material === 'stainless-steel').reduce((a, x) => a + x.kg, 0);
    add('Foundations', 'concrete', steelTotal * p.concreteKgPerKgSteel * S, mf.civil, `${p.concreteKgPerKgSteel} kg per kg steel`);

    const equipmentUsd = parts.reduce((a, x) => a + x.usd, 0);
    const installUsd = equipmentUsd * (p.installFactor - 1);
    parts.push({ part: `Install (×${p.installFactor})`, material: null, kg: null, usdMaterials: 0, manufacturing: null, usd: installUsd, note: 'piping erection, E&I, civil works, commissioning' });
    const installedUsdPerKgDay = equipmentUsd + installUsd;
    const life = p.catalystLifeYears * (flexible ? p.cyclingCatalystLifeFactor : 1);
    const charges = (catKg * ftCatUsdPerKg + rwgsCatKg * rwgsCatUsdPerKg) / S * mf.catalyst;
    const replacementPv = charges * replacementPvFactor(life, p);
    const materialsUsdPerKgDay = parts.reduce((a, x) => a + x.usdMaterials, 0);
    const capexUsdPerKgDay = installedUsdPerKgDay + replacementPv;
    const rec = recipeAt(S);
    const capexFactor = capexUsdPerKgDay / rec.usdPerKgDay;
    const energyFactor = kWhPerKg / RECIPE['ft-liquids'].kWhPerKg;
    const lostShare = flexible ? turndownLoss(p.minTurndown, trains) : 0;
    const fmt = (x, dgt = 0) => Number(x).toLocaleString('en-US', { maximumFractionDigits: dgt, minimumFractionDigits: dgt });
    const kpis = [
      { label: 'Installed', value: `$${fmt(installedUsdPerKgDay)} per kg/day`, sub: `recipe at this scale $${fmt(rec.usdPerKgDay)}; ×${capexFactor.toFixed(2)} incl. catalyst replacements` },
      { label: 'Carbon efficiency', value: `${(ce * 100).toFixed(1)}% CO₂ → liquids`, sub: `purge ${(L.purgedC * 100).toFixed(1)}%${fired ? `, furnace fuel ${(L.burnedC * 100).toFixed(1)}%` : ''} of fresh carbon; recipe 100%` },
      { label: 'Energy', value: `${kWhPerKg.toFixed(2)} kWh/kg`, sub: `RWGS heat ${kWhParts.rwgsHeat.toFixed(2)}, compression ${(kWhParts.h2Compression + kWhParts.co2Compression + kWhParts.recycle).toFixed(2)}, turbine −${(-kWhParts.steamTurbine).toFixed(2)}; recipe 0.22` },
      { label: 'Loop', value: `${(L.eq.conversion * 100).toFixed(0)}% CO₂ per RWGS pass`, sub: `recycle ${L.recycleRatio.toFixed(1)} mol C per fresh mol; lights ${(L.sel.lights * 100).toFixed(1)}% of FT carbon (α ${p.asfAlpha})` },
      { label: 'Per kg diesel', value: `${h2KgPerKg.toFixed(3)} kg H₂, ${co2KgPerKg.toFixed(2)} kg CO₂`, sub: `+ ${naphthaKgPerKg.toFixed(2)} kg naphtha at $${p.naphthaUsdPerKg}/kg; recipe ${recipeH2.toFixed(3)} H₂, ${recipeCo2.toFixed(2)} CO₂, no naphtha` },
      { label: 'Idiot index', value: `${(installedUsdPerKgDay / materialsUsdPerKgDay).toFixed(1)}×`, sub: `materials $${fmt(materialsUsdPerKgDay, 1)} per kg/day` },
    ];
    return {
      params: p,
      unit: 'ft-liquids',
      product: 'diesel',
      basis: 'per kg diesel/day (24 h nameplate; naphtha co-product with it)',
      scaleKgPerDay: S,
      flexible,
      loop: L,
      carbonEfficiency: ce,
      dieselShare: ds,
      naphthaKgPerKg,
      feed: { h2KgPerKg, co2KgPerKg, recipeH2KgPerKg: recipeH2, recipeCo2KgPerKg: recipeCo2, hydrocrackH2Kg },
      inputFactors,
      reactors: { rwgs: { tubes: rwgsTubes, areaM2: rwgsAreaM2, dutyMW: rwgsDutyW / 1e6, catalystM3: rwgsCatM3 }, ft: { nTubes, shells, heatLimited, catalystKg: catKg, steamBar } },
      compressors,
      parts,
      equipmentUsdPerKgDay: equipmentUsd,
      installedUsdPerKgDay,
      catalystReplacementPvUsdPerKgDay: replacementPv,
      capexUsdPerKgDay,
      materialsUsdPerKgDay,
      idiotIndex: installedUsdPerKgDay / materialsUsdPerKgDay,
      kWhPerKg,
      kWhParts,
      turndown: { modules: trains, minTurndown: p.minTurndown, lostShare },
      recipe: { ...RECIPE['ft-liquids'], atScale: rec },
      vsRecipe: { capexFactor, energyFactor, materialsFactor: materialsUsdPerKgDay / rec.usdPerKgDay },
      kpis,
    };
  }

  function simulatorOverride(params = {}) {
    const d = design(params);
    const S = d.scaleKgPerDay;
    const lo = design({ ...params, scaleKgPerDay: S / 10 }).capexUsdPerKgDay;
    const hi = design({ ...params, scaleKgPerDay: S * 10 }).capexUsdPerKgDay;
    const e = 1 + Math.log10(hi / lo) / 2;
    return {
      'ft-liquids': {
        capexFactor: d.vsRecipe.capexFactor,
        refMultiple: S / RECIPE['ft-liquids'].refKgPerDay,
        scaleExponent: Number.isFinite(e) ? Math.min(1, Math.max(0.2, e)) : undefined,
        energyFactor: d.vsRecipe.energyFactor,
        materialsFactor: d.vsRecipe.materialsFactor,
        flexible: d.flexible,
        // The loop's real carbon efficiency: more H₂ and CO₂ per kg than the recipe's stoichiometry. The
        // simulator scales each input's supply chain (bought feed, or the electrolyzer that makes it).
        inputFactors: { ...d.inputFactors },
        // The loop's water grows with the liquids it makes; its naphtha is sold beside the diesel.
        outputFactors: { H2O: 1 / d.dieselShare },
        // The recipe's variable O&M is catalyst and chemicals; the design capitalizes the FT and RWGS
        // catalyst replacements, so the recipe's line would count them twice.
        variableOmFactor: 0,
        coproductOutputs: [{ id: 'naphtha', product: 'naphtha', label: 'FT naphtha', substance: 'C12H26', kgPerKg: d.naphthaKgPerKg, usdPerKg: d.params.naphthaUsdPerKg }],
      },
    };
  }

  function sweep(params, key, values) {
    return values.map(v => {
      const d = design({ ...params, [key]: v });
      return { [key]: v, installedUsdPerKgDay: d.installedUsdPerKgDay, kWhPerKg: d.kWhPerKg, capexFactor: d.vsRecipe.capexFactor, carbonEfficiency: d.carbonEfficiency, recycleRatio: d.loop.recycleRatio };
    });
  }

  // A knob the abundance scoreboard chooses per scenario (the app builds an override at each value): how
  // much naphtha to reform rather than sell depends on how much the world naphtha market absorbs, which
  // only the world-scale scoreboard sees.
  const SCOREBOARD_CHOICE = Object.freeze({ key: 'naphthaRecycle', values: Object.freeze([0, 0.2, 0.4, 0.6, 0.8, 1]) });

  return {
    id: 'fischer-tropsch',
    SCOREBOARD_CHOICE,
    name: 'CO₂-to-liquids Fischer–Tropsch island',
    summary: 'Electric reverse water-gas shift and cobalt Fischer–Tropsch with tail-gas recycle and lights reforming, priced from its loop carbon balance, heat and compression, and bill of materials; its real carbon efficiency sets the H₂ and CO₂ it needs.',
    units: ['ft-liquids'],
    product: 'diesel',
    RECIPE,
    DEFAULTS,
    PRESETS,
    CONTROLS,
    design,
    simulatorOverride,
    sweep,
    rwgsK,
    rwgsEquilibrium,
    ftSelectivity,
    loop,
  };
});
