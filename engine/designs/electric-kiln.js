// Electric cement kiln (preheater + electric calciner + plasma-fired rotary kiln) — parametric design.
//
// Goal: the cheapest clinker on solar electricity. A fuel-fired kiln heats and vents ~2 kg of
// combustion gas per kg of clinker; an electric kiln vents only the 0.52 kg of CO₂ the limestone gives
// off (plus whatever carrier gas it recirculates), so its exhaust loss is small and the CO₂ leaves
// nearly pure. Three things decide cost:
//   • the heat balance — the theoretical heat of clinker formation (~1.75 GJ/t: calcination less the
//     heat the silicates release), the clinker heat the cooler does not return, the exhaust, the shell;
//   • the heaters — resistive elements for the ~900 °C calciner (most of the heat), plasma torches for
//     the ~1,450 °C sintering zone, each with its efficiency;
//   • the plant — the recipe's quarry-to-pack cement plant, less the coal mill and burner train it no
//     longer needs and less the gas handling a smaller exhaust allows, plus the heaters.
// It runs on sunlight as a baseload kiln: refractory and clinker chemistry do not tolerate daily cold
// starts. A PV-charged brick heat store (the engine's thermal block) can carry the calciner through the
// night, because calcination takes its heat at 900 °C; the plasma torches, mills and fans run on a
// battery, because no brick store returns gas hot enough for the 1,450 °C sintering zone.
//
// Basis: per kg clinker (pathway 'cement' sells clinker as a cement proxy). Screening-grade, every
// assumption in DEFAULTS. The 'today' preset is the CemZero electrified kiln (Cementa/Vattenfall 2018:
// 3.3 GJ of electricity per t clinker in a non-optimized flowsheet, against BAT 3.0–3.3 GJ of fuel;
// plasma 85–90% efficient; equipment cost about that of a conventional plant).
(function exposeElectricKilnDesign(root, factory) {
  const api = factory(typeof require === 'function' ? require('../../data/bom.js') : root.FoundryBom);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else (root.FoundryDesigns = root.FoundryDesigns || {})[api.id] = api;
})(globalThis, Bom => {
  // Recipe basis (data/pathways.js, pathway 'cement', unit 'cement'): $63 per kg clinker/day at the
  // 1,000 kg/day reference (TeaScreening 'cement' $60 × Chile 1.05), 1.05 kWh/kg (an
  // electricity-as-total-energy proxy for ~3.4 GJ/t of kiln fuel plus ~0.1 kWh/kg of electricity).
  const RECIPE = Object.freeze({
    // sourceKgPerDay: the plants the $60 was quoted for make 1.5–3 Mt/yr; the scale law starts at 2 Mt/yr
    // (TeaScreening 'cement' sourcePlantKgPerDay), so a smaller plant costs more per kg/day than the quote.
    cement: Object.freeze({ usdPerKgDay: 63, kWhPerKg: 1.05, pathwayId: 'cement', refKgPerDay: 1000, sourceKgPerDay: 2e9 / 365 }),
  });
  const ENGINE_SCALE = Object.freeze({ exponent: 0.85, floorFactor: 0.4 });
  // Bill-of-materials floor of a process plant (data/bom.js 'process'): raw materials ÷ installed cost.
  const PROCESS_MATERIALS_FRACTION = Bom.floors().process.floorFraction;

  const DEFAULTS = Object.freeze({
    plantKgPerDay: 5000000, // the plant the abundance scoreboard prices: the 2 Mt/yr source plant, capped at 5,000 t/day
    // ---- heat balance, MJ per kg clinker
    reactionMJPerKg: 1.75, // theoretical heat of clinker formation (calcination 2.1 less silicate formation)
    clinkerCpKJPerKgK: 1.05, // mean, 25 → 1,450 °C
    sinterC: 1450,
    coolerRecovery: 0.8, // share of clinker sensible heat the cooler returns to the kiln and calciner
    exhaustKgPerKg: 0.6, // gas leaving the preheater: the 0.52 kg process CO₂ plus a little carrier gas
    exhaustC: 250, // after a 5-stage preheater
    exhaustCpKJPerKgK: 1.05,
    shellLossMJPerKg: 0.3, // preheater, calciner, kiln and cooler shells
    calcinerHeatShare: 0.6, // share of the heat delivered at ~900 °C (calcination), by resistive elements
    resistiveEfficiency: 0.97,
    plasmaEfficiency: 0.9, // CemZero: typical plasma torch efficiency 85–90%
    // ---- electricity other than heat, kWh per t clinker
    millsKWhPerT: 60, // raw mill and the clinker share of cement grinding
    fansDrivesKWhPerT: 20, // kiln drive, cooler, process fans (a small exhaust needs small fans)
    // ---- plant, as shares of the recipe's installed cost at this size
    fuelSystemShare: 0.05, // coal mill, fuel storage, burner train: removed
    gasHandlingShare: 0.12, // preheater ducts, ID fans, bag filter: scale with exhaust gas
    referenceExhaustKgPerKg: 2.2, // a fuel-fired kiln's preheater exhaust
    gasHandlingFloor: 0.5, // gas handling never shrinks below this share of the fuel-fired kiln's
    // ---- heaters (bought, installed), $/kW and the materials share of that cost
    heaterOversize: 1.2, // heater nameplate ÷ mean heat duty
    resistiveUsdPerKW: 40,
    plasmaUsdPerKW: 120,
    heaterMaterialsFraction: 0.2,
    minTurndown: 0.6,
    // ---- operation: 'steady' runs the whole line around the clock; 'day-calciner' runs the preheater and
    // calciner in sun hours only, into an insulated silo of hot calcined meal that feeds the kiln all night
    operation: 'steady',
    calcinerSectionShare: 0.12, // preheater tower and calciner, share of the recipe plant (an estimate)
    nightRecoveryLossMJPerKg: 0.3, // cooler heat the calciner would have taken at night, and the silo's loss (an estimate)
  });

  const PRESETS = Object.freeze({
    today: Object.freeze({
      label: 'Today: CemZero-style electrified kiln, non-optimized heat recovery',
      params: Object.freeze({
        coolerRecovery: 0.7,
        exhaustKgPerKg: 1.0,
        exhaustC: 350,
        shellLossMJPerKg: 0.4,
        resistiveEfficiency: 0.95,
        plasmaEfficiency: 0.85,
        millsKWhPerT: 70,
        fansDrivesKWhPerT: 30,
        gasHandlingFloor: 1,
        resistiveUsdPerKW: 60,
        plasmaUsdPerKW: 150,
        minTurndown: 0.7,
      }),
    }),
    lean: Object.freeze({
      label: 'Lean solar target: electric calciner + plasma kiln, CO₂-only exhaust, high cooler recovery',
      params: Object.freeze({}),
    }),
  });

  const CONTROLS = Object.freeze([
    { key: 'plantKgPerDay', label: 'Plant size', unit: 'kg clinker/day', min: 10000, max: 10000000, step: 10000, hint: 'The scoreboard prices a 5,000 t/day line; world-scale kiln lines make 3,000–10,000 t/day' },
    { key: 'coolerRecovery', label: 'Cooler heat recovery', min: 0.5, max: 0.9, step: 0.01, hint: 'Clinker heat returned to the kiln and calciner; grate coolers ~0.65–0.75' },
    { key: 'exhaustKgPerKg', label: 'Exhaust gas', unit: 'kg/kg clinker', min: 0.52, max: 2.5, step: 0.02, hint: '0.52 kg is the process CO₂ alone; a fuel-fired kiln vents ~2.2 kg' },
    { key: 'exhaustC', label: 'Exhaust temperature', unit: '°C', min: 150, max: 400, step: 10 },
    { key: 'shellLossMJPerKg', label: 'Shell loss', unit: 'GJ/t', min: 0.15, max: 0.6, step: 0.01 },
    { key: 'calcinerHeatShare', label: 'Heat delivered by resistive elements', min: 0, max: 0.8, step: 0.05, hint: 'The ~900 °C calciner; the 1,450 °C sintering zone needs plasma' },
    { key: 'plasmaUsdPerKW', label: 'Plasma torches', unit: '$/kW', min: 50, max: 500, step: 10 },
  ]);

  function merge(params = {}) {
    return { ...DEFAULTS, ...params };
  }

  // The recipe plant at a size: the engine's law from the size the cost was quoted for.
  function recipeAtSize(kgPerDay, recipe = RECIPE.cement) {
    const f = (kgPerDay / recipe.sourceKgPerDay) ** (ENGINE_SCALE.exponent - 1);
    return recipe.usdPerKgDay * Math.max(ENGINE_SCALE.floorFactor, f);
  }
  // What the engine multiplies a designed unit's capexFactor by at that size: the recipe's cost on the
  // law from its 1 t/day reference (engine/company.js evaluatePlant). The factors below are taken against
  // this, so the designed plant costs what design() says.
  function engineBaseAtSize(kgPerDay, recipe = RECIPE.cement) {
    const f = (kgPerDay / recipe.refKgPerDay) ** (ENGINE_SCALE.exponent - 1);
    return recipe.usdPerKgDay * Math.max(ENGINE_SCALE.floorFactor, Math.min(1, f));
  }

  // Kiln heat balance per kg clinker (MJ of heat delivered to the process).
  function heatBalance(p) {
    const sensibleMJ = p.clinkerCpKJPerKgK * (p.sinterC - 25) / 1000;
    const coolerLossMJ = sensibleMJ * (1 - p.coolerRecovery);
    const exhaustMJ = p.exhaustKgPerKg * p.exhaustCpKJPerKgK * (p.exhaustC - 25) / 1000;
    const steadyHeatMJ = p.reactionMJPerKg + coolerLossMJ + exhaustMJ + p.shellLossMJPerKg;
    // By day only, the calciner makes up at 900 °C the heat lost at night; the kiln's own duty is unchanged.
    const nightLossMJ = p.operation === 'day-calciner' ? p.nightRecoveryLossMJPerKg : 0;
    const heatMJ = steadyHeatMJ + nightLossMJ;
    const calcinerMJ = steadyHeatMJ * p.calcinerHeatShare + nightLossMJ;
    const calcinerShare = calcinerMJ / heatMJ;
    const efficiency = calcinerShare * p.resistiveEfficiency + (1 - calcinerShare) * p.plasmaEfficiency;
    return { nightLossMJ, calcinerMJ, calcinerShare, reactionMJ: p.reactionMJPerKg, sensibleMJ, coolerLossMJ, exhaustMJ, shellMJ: p.shellLossMJPerKg, heatMJ, efficiency, electricHeatMJ: heatMJ / efficiency };
  }

  function design(params = {}) {
    const p = merge(params);
    const hb = heatBalance(p);
    const energy = {
      heat: hb.electricHeatMJ / 3.6,
      mills: p.millsKWhPerT / 1000,
      fansDrives: p.fansDrivesKWhPerT / 1000,
    };
    const kWhPerKg = energy.heat + energy.mills + energy.fansDrives;
    // The share of the electricity a brick heat store can stand in for: the calciner's resistive heat.
    // The sintering zone needs gas hotter than a store holds, and mills and fans need power.
    const calcinerKWh = hb.calcinerMJ / p.resistiveEfficiency / 3.6;
    const dayCalciner = p.operation === 'day-calciner';
    const storeShare = dayCalciner ? 0 : calcinerKWh / kWhPerKg;

    // ---- plant cost per kg clinker/day: the recipe plant, adjusted
    const recipeUsdPerKgDay = recipeAtSize(p.plantKgPerDay);
    const gasRatio = Math.min(1, Math.max(p.gasHandlingFloor, p.exhaustKgPerKg / p.referenceExhaustKgPerKg));
    const keptShare = 1 - p.fuelSystemShare - p.gasHandlingShare;
    const plantUsd = recipeUsdPerKgDay * keptShare;
    const gasUsd = recipeUsdPerKgDay * p.gasHandlingShare * gasRatio;
    const heaterKWPerKgDay = (energy.heat / 24) * p.heaterOversize; // kW per kg/day
    const resistiveUsd = heaterKWPerKgDay * hb.calcinerShare * p.resistiveUsdPerKW;
    const plasmaUsd = heaterKWPerKgDay * (1 - hb.calcinerShare) * p.plasmaUsdPerKW;
    const installedUsdPerKgDay = plantUsd + gasUsd + resistiveUsd + plasmaUsd;
    const materialsUsdPerKgDay = (plantUsd + gasUsd) * PROCESS_MATERIALS_FRACTION
      + (resistiveUsd + plasmaUsd) * p.heaterMaterialsFraction;
    const bom = [
      { part: 'Quarry, raw mill, preheater, rotary kiln, cooler, cement mill, dispatch (recipe plant)', material: null, kg: null, usdMaterials: plantUsd * PROCESS_MATERIALS_FRACTION, manufacturing: null, usd: plantUsd, note: `recipe at this size × ${keptShare.toFixed(2)} (no coal mill or burner train)` },
      { part: 'Gas handling: preheater ducts, fans, bag filter', material: null, kg: null, usdMaterials: gasUsd * PROCESS_MATERIALS_FRACTION, manufacturing: null, usd: gasUsd, note: `× ${gasRatio.toFixed(2)} of a fuel-fired kiln's (${p.exhaustKgPerKg} vs ${p.referenceExhaustKgPerKg} kg exhaust per kg)` },
      { part: 'Resistive calciner heaters', material: null, kg: null, usdMaterials: resistiveUsd * p.heaterMaterialsFraction, manufacturing: null, usd: resistiveUsd, note: `${(heaterKWPerKgDay * hb.calcinerShare * 1000).toFixed(1)} W per kg/day at $${p.resistiveUsdPerKW}/kW` },
      { part: 'Plasma torches, sintering zone', material: null, kg: null, usdMaterials: plasmaUsd * p.heaterMaterialsFraction, manufacturing: null, usd: plasmaUsd, note: `${(heaterKWPerKgDay * (1 - hb.calcinerShare) * 1000).toFixed(1)} W per kg/day at $${p.plasmaUsdPerKW}/kW` },
    ].sort((a, b) => b.usd - a.usd);
    const tPerYear = p.plantKgPerDay * 365 / 1000;
    // Day calciner: the preheater tower, calciner, its heaters and the gas handling follow the sun; the
    // engine multiplies that cost by its own oversize. Kiln, cooler, mills stay steady.
    const sunShare = dayCalciner
      ? { energy: calcinerKWh / kWhPerKg, capex: (recipeUsdPerKgDay * p.calcinerSectionShare + gasUsd + resistiveUsd) / installedUsdPerKgDay }
      : null;
    return {
      params: p,
      basis: 'per kg clinker/day',
      balance: hb,
      energy,
      kWhPerKg,
      storeShare,
      sunShare,
      bom,
      installedUsdPerKgDay,
      installedUsdPerTonneYear: installedUsdPerKgDay * p.plantKgPerDay / tPerYear,
      materialsUsdPerKgDay,
      idiotIndex: installedUsdPerKgDay / materialsUsdPerKgDay,
      flexible: false,
      firming: 'heat-store',
      recipeUsdPerKgDay,
      vsRecipe: {
        capexFactor: installedUsdPerKgDay / recipeUsdPerKgDay,
        energyFactor: kWhPerKg / RECIPE.cement.kWhPerKg,
      },
      kpis: [
        { label: 'Installed', value: `$${installedUsdPerKgDay.toFixed(1)} per kg clinker/day`, sub: `recipe at this size $${recipeUsdPerKgDay.toFixed(1)}` },
        { label: 'Kiln heat', value: `${hb.heatMJ.toFixed(2)} GJ/t clinker`, sub: `reaction ${hb.reactionMJ.toFixed(2)}, cooler ${hb.coolerLossMJ.toFixed(2)}, exhaust ${hb.exhaustMJ.toFixed(2)}, shell ${hb.shellMJ.toFixed(2)}` },
        { label: 'Electricity', value: `${kWhPerKg.toFixed(3)} kWh/kg`, sub: `${(hb.electricHeatMJ).toFixed(2)} GJe/t heat at ${(hb.efficiency * 100).toFixed(0)}% heater efficiency + ${((energy.mills + energy.fansDrives) * 1000).toFixed(0)} kWh/t mills and fans` },
        { label: 'Idiot index', value: `${(installedUsdPerKgDay / materialsUsdPerKgDay).toFixed(1)}×`, sub: `materials $${materialsUsdPerKgDay.toFixed(2)} per kg/day` },
        { label: 'Operation', value: 'Baseload on a heat store', sub: `turndown to ${(p.minTurndown * 100).toFixed(0)}% · CO₂ leaves nearly pure` },
      ],
    };
  }

  function scaleCurve(params = {}, sizesKgPerDay = [1e4, 1e5, 1e6, 5e6]) {
    return sizesKgPerDay.map(size => {
      const d = design({ ...params, plantKgPerDay: size });
      return { kgPerDay: size, usdPerKgDay: d.installedUsdPerKgDay, recipeUsdPerKgDay: d.recipeUsdPerKgDay, kWhPerKg: d.kWhPerKg };
    });
  }

  function simulatorOverride(params) {
    const d = design(params);
    // The plant scales with the recipe (it is the recipe plant, adjusted), so the engine's global
    // scale law applies; the factors hold at this plant size.
    return { cement: {
      capexFactor: d.installedUsdPerKgDay / engineBaseAtSize(d.params.plantKgPerDay),
      refMultiple: d.params.plantKgPerDay / RECIPE.cement.refKgPerDay,
      scaleExponent: ENGINE_SCALE.exponent,
      energyFactor: d.vsRecipe.energyFactor,
      materialsFactor: d.materialsUsdPerKgDay / engineBaseAtSize(d.params.plantKgPerDay),
      flexible: false,
      thermal: true,
      storeShare: d.storeShare,
      minTurndown: d.params.minTurndown,
      ...(d.sunShare ? { sunShare: d.sunShare } : {}),
    } };
  }

  return {
    id: 'electric-kiln',
    name: 'Electric cement kiln',
    summary: 'Preheater, resistive calciner and plasma-fired kiln on a PV-charged heat store: no combustion gas to heat and vent, so less energy per tonne and nearly pure CO₂, priced against the recipe cement plant.',
    units: ['cement'],
    product: 'cement',
    RECIPE,
    DEFAULTS,
    PRESETS,
    CONTROLS,
    recipeAtSize,
    engineBaseAtSize,
    heatBalance,
    design,
    scaleCurve,
    simulatorOverride,
  };
});
