// Solid carbon from CO₂ — parametric design of a molten-carbonate electrolysis cell, and the two
// hydrogen routes it is judged against.
//
// Carbon is what silicon smelting and TiCl₄ chlorination cannot do without (silica is not reduced by
// hydrogen; rutile chlorinates 40–50× faster on solid carbon than on CO: Barin & Schuler 1980). Taking a
// carbon out of CO₂ moves four electrons however it is done. Three ways to move them:
//   • direct: CO₂ → C + O₂ in molten carbonate at ~750 °C. One cell, no hydrogen, no water, oxygen out.
//     Floor ΔG = 394 kJ/mol = 9.1 kWh/kg C. The cell runs above its thermoneutral voltage (1.02 V), so
//     its own losses keep it hot.
//   • Bosch: CO₂ + 2 H₂ → C + 2 H₂O over iron at ~650 °C. The electrons go through a water electrolyzer
//     (floor 2 × 237 kJ = 11.0 kWh/kg C); the reactor is exothermic but equilibrium-limited, so most of
//     the gas recycles, and the carbon leaves with the iron it grew on.
//   • methane detour: CO₂ + 4 H₂ → CH₄ + 2 H₂O (300 °C), then CH₄ → C + 2 H₂ (>1,000 °C), hydrogen
//     recycled. The same net reaction as Bosch in two reactors, with the methanation heat thrown away
//     at 300 °C and the cracking heat bought at 1,000 °C.
// The recipe (pathway 'co2-carbon') is the direct cell. Basis: per kg carbon. Screening-grade: the cell
// exists at laboratory and pilot scale only; every assumption is in DEFAULTS.
//
// Measured anchors: Li₂CO₃ at 750 °C, 12.8–20.5 kWh/kg C at 0.05–0.3 A/cm² ("Electrochemical conversion
// of CO₂ into value-added carbon with desirable structures via molten carbonates electrolysis"); faradaic efficiency to solid carbon up to 94.9%
// (Nur'aini et al., Renew. Sustain. Energy Rev. 2025); 0.6 A/cm² demonstrated at 770 °C in a
// 64% SrCO₃ / 35% Li₂CO₃ melt (Licht group 2024, PMC11408528).
(function exposeCarbonDesign(root, factory) {
  const api = factory(typeof require === 'function' ? require('../../data/bom.js') : root.FoundryBom);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else (root.FoundryDesigns = root.FoundryDesigns || {})[api.id] = api;
})(globalThis, Bom => {
  const FARADAY = 96485;
  const M_C = 12.011;
  const M_CO2 = 44.0095;
  const M_O2 = 31.9988;
  const M_H2 = 2.01588;
  // Charge per kg of carbon at four electrons per atom, kAh/kg (= kWh/kg per volt).
  const KAH_PER_KG = 4 * FARADAY / M_C / 3600;
  // CO₂ → C + O₂: ΔG ≈ 394 kJ/mol (nearly flat in temperature), ΔH = 393.5 kJ/mol.
  const E_REV_V = 394400 / (4 * FARADAY);
  const E_TN_V = 393500 / (4 * FARADAY);
  const price = name => Bom.COMMODITIES[name].usdPerKg;
  const PROCESS_MATERIALS_FRACTION = Bom.floors().process.floorFraction;

  // Recipe basis (data/pathways.js, pathway 'co2-carbon', unit 'co2-carbon'): TeaScreening 'co2-carbon'
  // $2,540 per kg C/day × Chile 1.05, 18.5 kWh/kg: today's cell below.
  const RECIPE = Object.freeze({
    'co2-carbon': Object.freeze({ usdPerKgDay: 2667, kWhPerKg: 18.5, pathwayId: 'co2-carbon', refKgPerDay: 1000 }),
  });

  // The lean cell. 'today' (PRESETS) overrides it with what has been measured.
  const DEFAULTS = Object.freeze({
    plantKgPerDay: 100000,
    // ---- cell
    currentDensityAPerCm2: 0.3,
    // Electrode overpotentials at low current (measured intercept less E_rev, at 95% faradaic efficiency).
    overpotentialV: 0.18,
    // Area resistance: electrolyte gap ÷ conductivity (Li₂CO₃ ~4 S/cm at 750 °C: 0.25 Ω·cm² per cm) plus
    // electrodes, gas and the growing carbon layer. Measured cells: ~3.3 Ω·cm².
    areaResistanceOhmCm2: 1.0,
    faradaicEfficiency: 0.95,
    cellC: 750,
    // ---- heat
    feedProductExchange: 0.6, // share of the hot oxygen's and carbon's heat returned to the CO₂ feed
    shellLossKWPerM2: 0.15, // wall loss per m² of cathode (insulated box, plates stacked ~2 m² per m² of wall)
    auxKWhPerKg: 0.5, // CO₂ blower, cathode handling, pressing, washing and drying the carbon
    // ---- riding through the night with the current off (the melt is its own heat store)
    maxCellC: 800, // temperature at sunset
    freezeC: 690, // liquidus of the melt plus a margin (Li₂CO₃ alone freezes at 723 °C; mixtures lower)
    nightHours: 16,
    // ---- bill of materials, per m² of cathode
    cathodeSteelKgPerM2: 8,
    anodeKgPerM2: 8,
    anodeMaterial: 'stainless-steel',
    electrolyteGapCm: 1.5,
    electrolyteSumpFactor: 1.5, // melt outside the gap: sump, headspace
    lithiumCarbonateShare: 0.35, // the rest strontium carbonate (demonstrated at 0.6 A/cm²)
    strontiumCarbonateUsdPerKg: 0.9,
    vesselSteelKgPerM2: 30,
    refractoryKgPerM2: 60,
    busbarCopperKgPerM2: 2,
    rectifierUsdPerKW: 40,
    rectifierMaterialsFraction: 0.4,
    harvestUsdPerKgDay: 40, // cathode pulling, hot pressing of entrained melt, wash, dry, CO₂ feed
    manufacturingMultiple: 1.5, // installed ÷ raw materials for the cell itself
    installFactor: 1.1,
    // ---- upkeep
    electrolyteLossKgPerKg: 0.003, // melt leaving on the carbon after pressing and washing
    anodeLifeYears: 5,
    // ---- the hydrogen routes it is compared with
    h2KWhPerKg: 51.5, // lean alkaline electrolyzer on its array (engine/designs/electrolyzer.js)
    boschC: 650,
    boschBar: 1.5,
    boschApproach: 0.3, // single-pass conversion ÷ equilibrium (NASA developmental reactors: under 10% a pass)
    boschRecuperation: 0.9,
    boschLoopDropBar: 0.4,
    boschCarbonPerIronKg: 20, // carbon grown per kg of iron catalyst that leaves with it
    boschUsdPerKgDay: 800 * 1.5 * PROCESS_MATERIALS_FRACTION, // today's guess at 1.5× its materials; no plant exists
    pyrolysisKWhPerKg: 6.2, // 4.8 cracking heat (Parkinson et al.) + 1.4 methanation ancillaries
    pyrolysisUsdPerKgDay: 875 * 1.5 * PROCESS_MATERIALS_FRACTION, // the recipe pair at 1.5× its materials
  });

  const PRESETS = Object.freeze({
    today: Object.freeze({
      label: 'Today: laboratory cell numbers, pure Li₂CO₃, hand-built',
      params: Object.freeze({
        currentDensityAPerCm2: 0.2,
        areaResistanceOhmCm2: 3.28,
        feedProductExchange: 0,
        freezeC: 735,
        shellLossKWPerM2: 0.4,
        auxKWhPerKg: 1.0,
        anodeMaterial: 'nickel',
        electrolyteGapCm: 3,
        lithiumCarbonateShare: 1,
        rectifierUsdPerKW: 120,
        harvestUsdPerKgDay: 250,
        manufacturingMultiple: 5,
        installFactor: 1.5,
        electrolyteLossKgPerKg: 0.01,
        anodeLifeYears: 2,
        boschUsdPerKgDay: 800, // a methanation loop ($401 per kg C/day) twice over for the recycle gas
        boschApproach: 0.2,
        boschRecuperation: 0.8,
        boschCarbonPerIronKg: 10,
        h2KWhPerKg: 59.3,
        pyrolysisUsdPerKgDay: 875,
      }),
    }),
    lean: Object.freeze({ label: 'Lean: narrow gap, strontium-diluted melt, stainless anodes, 1.5× materials', params: Object.freeze({}) }),
  });

  const CONTROLS = Object.freeze([
    { key: 'currentDensityAPerCm2', label: 'Current density', unit: 'A/cm²', min: 0.05, max: 0.8, step: 0.01, hint: 'Higher buys less cell and more volts; too low and the cell cannot keep itself hot' },
    { key: 'areaResistanceOhmCm2', label: 'Cell area resistance', unit: 'Ω·cm²', min: 0.4, max: 4, step: 0.05, hint: 'Measured cells ~3.3; the melt itself is 0.25 per cm of gap' },
    { key: 'faradaicEfficiency', label: 'Faradaic efficiency to carbon', min: 0.7, max: 1, step: 0.01 },
    { key: 'lithiumCarbonateShare', label: 'Lithium carbonate in the melt', min: 0.2, max: 1, step: 0.05, hint: 'The rest is strontium carbonate' },
    { key: 'electrolyteLossKgPerKg', label: 'Melt lost with the carbon', unit: 'kg/kg C', min: 0, max: 0.05, step: 0.001 },
    { key: 'manufacturingMultiple', label: 'Installed ÷ raw materials', min: 1.2, max: 8, step: 0.1 },
  ]);

  const merge = params => ({ ...DEFAULTS, ...(params || {}) });
  const cellVoltage = (p, j = p.currentDensityAPerCm2) => E_REV_V + p.overpotentialV + p.areaResistanceOhmCm2 * j;
  const electrolyteUsdPerKg = p => p.lithiumCarbonateShare * price('lithium-carbonate') + (1 - p.lithiumCarbonateShare) * p.strontiumCarbonateUsdPerKg;

  // Heat per kg of carbon, kWh: what the cell's own losses supply, and what the cell needs.
  function heatBalance(params, j) {
    const p = merge(params);
    const jj = j ?? p.currentDensityAPerCm2;
    const v = cellVoltage(p, jj);
    const kgPerM2Day = jj * 1e4 * 24 / (KAH_PER_KG * 1000) * p.faradaicEfficiency;
    const dT = p.cellC - 25;
    // CO₂ in at 25 °C (1.1 kJ/kg·K); oxygen (1.0) and carbon (1.7) out hot, part of their heat returned.
    const feedKWh = M_CO2 / M_C * 1.1 * dT / 3600;
    const productKWh = (M_O2 / M_C * 1.0 + 1.7) * dT / 3600;
    const sensibleKWh = feedKWh - p.feedProductExchange * Math.min(feedKWh, productKWh);
    const shellKWh = p.shellLossKWPerM2 * 24 / kgPerM2Day;
    const sourceKWh = (v - E_TN_V) * KAH_PER_KG / p.faradaicEfficiency
      // Current that makes no carbon ends as heat too.
      + E_TN_V * KAH_PER_KG * (1 / p.faradaicEfficiency - 1);
    const needKWh = sensibleKWh + shellKWh;
    return { cellVoltage: v, kgPerM2Day, sensibleKWh, shellKWh, needKWh, sourceKWh, heaterKWh: Math.max(0, needKWh - sourceKWh), rejectedKWh: Math.max(0, sourceKWh - needKWh) };
  }

  // A night with the current off: the cell cools from maxCellC on its own heat capacity (melt 1.6,
  // lining 1.0, steel 0.5 kJ/kg·K). It can follow the sun if it is still above its freezing margin at dawn.
  function coast(params) {
    const p = merge(params);
    const meltKg = p.electrolyteGapCm / 100 * 2000 * p.electrolyteSumpFactor;
    const kJPerK = meltKg * 1.6 + p.refractoryKgPerM2 * 1.0 + (p.cathodeSteelKgPerM2 + p.anodeKgPerM2 + p.vesselSteelKgPerM2) * 0.5;
    const dropC = p.shellLossKWPerM2 * p.nightHours * 3600 / kJPerK;
    return { kJPerKPerM2: kJPerK, dropC, dawnC: p.maxCellC - dropC, sunFollowing: p.maxCellC - dropC >= p.freezeC };
  }

  // The lowest current density at which the cell keeps itself at temperature without a heater.
  function minCurrentDensity(params) {
    let lo = 0.005, hi = 2;
    if (heatBalance(params, lo).heaterKWh === 0) return lo;
    for (let i = 0; i < 50; i += 1) {
      const mid = (lo + hi) / 2;
      if (heatBalance(params, mid).heaterKWh > 0) lo = mid; else hi = mid;
    }
    return hi;
  }

  function design(params) {
    const p = merge(params);
    const heat = heatBalance(p);
    const v = heat.cellVoltage;
    const cellKWhPerKg = v * KAH_PER_KG / p.faradaicEfficiency;
    const kWhPerKg = cellKWhPerKg + heat.heaterKWh + p.auxKWhPerKg;
    const m2PerKgDay = 1 / heat.kgPerM2Day;
    const kWPerKgDay = cellKWhPerKg / 24;

    const electrolyteKgPerM2 = p.electrolyteGapCm / 100 * 2000 * p.electrolyteSumpFactor;
    const row = (part, material, kgPerM2, usdPerKg, note) => {
      const kg = kgPerM2 * m2PerKgDay;
      const usdMaterials = kg * usdPerKg;
      return { part, material, kg, usdMaterials, manufacturing: p.manufacturingMultiple, usd: usdMaterials * p.manufacturingMultiple * p.installFactor, note };
    };
    const rectifierUsd = kWPerKgDay * p.rectifierUsdPerKW * p.installFactor;
    const harvestUsd = p.harvestUsdPerKgDay * p.installFactor;
    const bom = [
      row('Cathodes', 'steel', p.cathodeSteelKgPerM2, price('steel'), 'carbon grows on them; pulled, pressed and returned'),
      row('Anodes', p.anodeMaterial, p.anodeKgPerM2, price(p.anodeMaterial), 'oxygen evolves here'),
      row('Molten carbonate', 'lithium-carbonate', electrolyteKgPerM2, electrolyteUsdPerKg(p), `${Math.round(p.lithiumCarbonateShare * 100)}% Li₂CO₃, ${p.electrolyteGapCm} cm gap`),
      row('Vessel shell', 'steel', p.vesselSteelKgPerM2, price('steel'), null),
      row('Lining and insulation', 'refractory', p.refractoryKgPerM2, price('refractory'), null),
      row('Busbars', 'copper', p.busbarCopperKgPerM2, price('copper'), null),
      { part: 'Rectifier', material: null, kg: null, usdMaterials: rectifierUsd * p.rectifierMaterialsFraction / p.installFactor, manufacturing: null, usd: rectifierUsd, note: `${kWPerKgDay.toFixed(2)} kW per kg/day` },
      { part: 'Carbon harvest, wash, dry; CO₂ feed', material: null, kg: null, usdMaterials: harvestUsd * PROCESS_MATERIALS_FRACTION / p.installFactor, manufacturing: null, usd: harvestUsd, note: null },
    ];
    const installedUsdPerKgDay = bom.reduce((t, x) => t + x.usd, 0);
    const materialsUsdPerKgDay = bom.reduce((t, x) => t + x.usdMaterials, 0);
    // Melt lost with the carbon, and anodes replaced: $ per kg of carbon.
    const electrolyteUsdPerKgC = p.electrolyteLossKgPerKg * electrolyteUsdPerKg(p);
    const anodeUsdPerKgC = bom[1].usd / (p.anodeLifeYears * 365);
    const recipe = RECIPE['co2-carbon'];
    const minJ = minCurrentDensity(p);
    const night = coast(p);
    return {
      id: 'carbon',
      basis: 'per kg carbon/day',
      params: p,
      cellVoltage: v,
      cellKWhPerKg,
      kWhPerKg,
      heat,
      minCurrentDensityAPerCm2: minJ,
      selfHeating: heat.heaterKWh === 0,
      kgPerM2Day: heat.kgPerM2Day,
      co2KgPerKg: M_CO2 / M_C,
      oxygenKgPerKg: M_O2 / M_C,
      thermodynamicKWhPerKg: E_REV_V * KAH_PER_KG,
      electricalEfficiency: E_REV_V * KAH_PER_KG / kWhPerKg,
      installedUsdPerKgDay,
      materialsUsdPerKgDay,
      idiotIndex: installedUsdPerKgDay / materialsUsdPerKgDay,
      electrolyteUsdPerKgC,
      anodeUsdPerKgC,
      consumablesUsdPerKgC: electrolyteUsdPerKgC + anodeUsdPerKgC,
      // A cell that is still molten at dawn can follow the sun; one that is not runs on firmed power.
      night,
      flexible: night.sunFollowing,
      bom,
      recipeUsdPerKgDay: recipe.usdPerKgDay,
      vsRecipe: { capexFactor: installedUsdPerKgDay / recipe.usdPerKgDay, energyFactor: kWhPerKg / recipe.kWhPerKg },
      kpis: [
        { label: 'Electricity', value: kWhPerKg, unit: 'kWh/kg C' },
        { label: 'Cell voltage', value: v, unit: 'V' },
        { label: 'Installed', value: installedUsdPerKgDay, unit: '$ per kg/day' },
        { label: 'Carbon per m² of cathode', value: heat.kgPerM2Day, unit: 'kg/day' },
        { label: 'Melt and anodes', value: electrolyteUsdPerKgC + anodeUsdPerKgC, unit: '$/kg C' },
      ],
    };
  }

  // Bosch equilibrium, CO₂ + 2 H₂ ⇌ C + 2 H₂O(g): ΔH ≈ −90.1 kJ/mol, ΔS ≈ −99.6 J/mol·K (so ΔG crosses
  // zero near 630 °C; colder favours conversion but also methane, which is the Sabatier reaction).
  // Returns the CO₂ conversion of a 1:2 feed at equilibrium.
  function boschEquilibrium(tC, bar) {
    const T = tC + 273.15;
    const K = Math.exp(-(-90100 + 99.6 * T) / (8.314 * T));
    const f = x => x * x * (3 - x) / ((1 - x) ** 3 * bar) - K;
    let lo = 0, hi = 1 - 1e-9;
    for (let i = 0; i < 60; i += 1) {
      const mid = (lo + hi) / 2;
      if (f(mid) > 0) hi = mid; else lo = mid;
    }
    return (lo + hi) / 2;
  }

  // The three routes on one basis. prices: { usdPerKWh, crf (capital recovery + fixed O&M per year),
  // co2UsdPerKg, oxygenUsdPerKg, waterUsdPerKg, electrolyzerUsdPerKW, ironUsdPerKg }.
  function routes(params, prices = {}) {
    const p = merge(params);
    const px = { usdPerKWh: 0.03, crf: 0.13, co2UsdPerKg: 0.05, oxygenUsdPerKg: 0, electrolyzerUsdPerKW: 56, electrolyzerFullLoadHours: 8, ironUsdPerKg: price('steel'), ...prices };
    const cell = design(p);
    const co2 = M_CO2 / M_C;
    const h2 = 2 * M_H2 / M_C;
    // Hydrogen for either hydrogen route: electricity, and a sun-following stack sized for its day.
    const h2KWh = h2 * p.h2KWhPerKg;
    const stackUsdPerKgDay = h2 * p.h2KWhPerKg / px.electrolyzerFullLoadHours * px.electrolyzerUsdPerKW;
    // Bosch loop: gas circulated per mol of carbon, the blower that moves it, the reheat the recuperator misses.
    const xEq = boschEquilibrium(p.boschC, p.boschBar);
    const xPass = xEq * p.boschApproach;
    const molGasPerMolC = 3 / xPass;
    const molPerKg = 1000 / M_C;
    const blowerKWh = molGasPerMolC * molPerKg * 8.314 * 333 * Math.log(p.boschBar / (p.boschBar - p.boschLoopDropBar)) / 0.7 / 3.6e6;
    const reheatKWh = molGasPerMolC * molPerKg * 31 * (p.boschC - 60) * (1 - p.boschRecuperation) / 3.6e6;
    const reactionKWh = 90100 * molPerKg / 3.6e6;
    const boschKWh = blowerKWh + Math.max(0, reheatKWh - reactionKWh);
    const ironKg = 1 / p.boschCarbonPerIronKg;
    const cost = r => {
      const capital = r.usdPerKgDay * px.crf / 365;
      const energy = r.kWhPerKg * px.usdPerKWh;
      const feed = co2 * px.co2UsdPerKg;
      const usdPerKg = capital + energy + feed + r.consumablesUsdPerKg - (r.oxygenKgPerKg || 0) * px.oxygenUsdPerKg;
      return { ...r, capitalUsdPerKg: capital, energyUsdPerKg: energy, feedUsdPerKg: feed, usdPerKg };
    };
    return [
      cost({
        id: 'direct', label: 'Direct: CO₂ → C + O₂ in molten carbonate', reactors: 1, hottestC: p.cellC,
        hydrogenKgPerKg: 0, oxygenKgPerKg: M_O2 / M_C, kWhPerKg: cell.kWhPerKg, floorKWhPerKg: cell.thermodynamicKWhPerKg,
        usdPerKgDay: cell.installedUsdPerKgDay, consumablesUsdPerKg: cell.consumablesUsdPerKgC, ironInCarbon: 0,
      }),
      cost({
        id: 'bosch', label: 'Bosch: CO₂ + 2 H₂ → C + 2 H₂O over iron', reactors: 2, hottestC: p.boschC,
        hydrogenKgPerKg: h2, oxygenKgPerKg: M_O2 / M_C, kWhPerKg: h2KWh + boschKWh, floorKWhPerKg: 2 * 237100 / M_C / 3600,
        usdPerKgDay: p.boschUsdPerKgDay + stackUsdPerKgDay, consumablesUsdPerKg: ironKg * px.ironUsdPerKg, ironInCarbon: ironKg / (1 + ironKg),
        equilibriumConversion: xEq, passConversion: xPass, recycleRatio: 1 / xPass - 1, blowerKWhPerKg: blowerKWh, reheatKWhPerKg: reheatKWh, reactionHeatKWhPerKg: reactionKWh,
      }),
      cost({
        id: 'methane', label: 'Methane detour: methanation, then cracking', reactors: 3, hottestC: 1100,
        hydrogenKgPerKg: h2, oxygenKgPerKg: M_O2 / M_C, kWhPerKg: h2KWh + p.pyrolysisKWhPerKg, floorKWhPerKg: 2 * 237100 / M_C / 3600,
        usdPerKgDay: p.pyrolysisUsdPerKgDay + stackUsdPerKgDay, consumablesUsdPerKg: 0, ironInCarbon: 0,
      }),
    ];
  }

  // The current density that makes the cheapest carbon at these prices, never below self-heating.
  function optimizeCurrentDensity(params, prices) {
    const p = merge(params);
    const floor = minCurrentDensity(p);
    let best = null;
    for (let j = Math.max(0.05, Math.ceil(floor * 100) / 100); j <= 0.8001; j += 0.01) {
      const r = routes({ ...p, currentDensityAPerCm2: j }, prices)[0];
      if (!best || r.usdPerKg < best.usdPerKg) best = { currentDensityAPerCm2: Math.round(j * 100) / 100, usdPerKg: r.usdPerKg, kWhPerKg: r.kWhPerKg, usdPerKgDay: r.usdPerKgDay };
    }
    return best;
  }

  function simulatorOverride(params) {
    const d = design(params);
    return { 'co2-carbon': {
      capexFactor: d.vsRecipe.capexFactor,
      refMultiple: d.params.plantKgPerDay / RECIPE['co2-carbon'].refKgPerDay,
      // Cells are numbered up, not scaled up; the harvest and feed plant around them scales.
      scaleExponent: 0.95,
      energyFactor: d.vsRecipe.energyFactor,
      materialsFactor: d.materialsUsdPerKgDay / d.recipeUsdPerKgDay,
      flexible: d.flexible,
      // Melt and anodes against the recipe's variable O&M (today's cell).
      variableOmFactor: d.consumablesUsdPerKgC / design(PRESETS.today.params).consumablesUsdPerKgC,
    } };
  }

  return {
    id: 'carbon',
    name: 'Carbon from CO₂',
    summary: 'A molten-carbonate cell that splits CO₂ into solid carbon and oxygen: no hydrogen, no water, one unit that keeps itself hot. Compared with the Bosch reactor and the methane detour.',
    units: ['co2-carbon'],
    product: 'carbon',
    RECIPE,
    DEFAULTS,
    PRESETS,
    CONTROLS,
    KAH_PER_KG,
    E_REV_V,
    E_TN_V,
    cellVoltage: (params, j) => cellVoltage(merge(params), j),
    heatBalance,
    coast,
    minCurrentDensity,
    boschEquilibrium,
    design,
    routes,
    optimizeCurrentDensity,
    simulatorOverride,
  };
});
