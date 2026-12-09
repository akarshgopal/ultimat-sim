// Electric lime kiln — parametric design.
//
// Goal: what a lime plant costs and uses when its kiln is heated by electricity instead of a flame.
// Every lime plant whose cost has been published burns fuel, so the electric plant is built up from
// the fuel-fired one:
//   • the heat balance — the heat of calcination, the lime heat the cooler does not return, the exhaust,
//     the shell. A flame vents ~2.5 kg of flue gas per kg of lime; an electric kiln vents the 0.75 kg of
//     CO₂ the stone gives off, so its exhaust loss is small, but it also loses the flame kiln's free
//     cooling-air-to-combustion-air heat recovery and needs a gas loop to bring the lime's heat back;
//   • the plant — the fuel-fired plant less its burner and fuel train and less the gas handling a smaller
//     exhaust allows, plus electric heaters with their power supply.
// The kiln section is 46% of a whole plant: kilns added to working plants cost $56–63 per kg/day against
// $128 for a whole plant (TeaScreening 'lime-kiln'). The split inside the kiln section is an estimate.
//
// Night heat: a kiln needs heat above ~950 °C. A brick heat store returns its gas at that temperature, so
// only the store's swing above it is usable; a battery feeding the same heaters has no such limit and
// costs the same per kWh today (engine/utilization.js: battery $112.5, heat store $150 per kWh). The
// engine firms the kiln on its heat-store block; today's result does not depend on which of the two it is.
//
// Basis: per kg quicklime (95% CaO). Screening-grade, every assumption in DEFAULTS.
(function exposeElectricLimeKilnDesign(root, factory) {
  const api = factory(typeof require === 'function' ? require('../../data/bom.js') : root.FoundryBom);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else (root.FoundryDesigns = root.FoundryDesigns || {})[api.id] = api;
})(globalThis, Bom => {
  // The published fuel-fired plant (TeaScreening 'lime-kiln' evidence): Calcem, Peru, US$70M for
  // 200,000 t/yr → $128 per kg/day at 548 t/day, × the recipe's regional factor 1.05.
  const FUEL_PLANT = Object.freeze({ usdPerKgDay: 128 * 1.05, sourceKgPerDay: 548000, kWhPerKg: 1.15 });
  // Recipe basis (data/pathways.js, pathway 'lime', unit 'lime-kiln'): this design's 'today' plant.
  const RECIPE = Object.freeze({
    'lime-kiln': Object.freeze({ usdPerKgDay: 141, kWhPerKg: 1.19, pathwayId: 'lime', refKgPerDay: 1000, sourceKgPerDay: 548000 }),
  });
  const ENGINE_SCALE = Object.freeze({ exponent: 0.85, floorFactor: 0.4 });
  const PROCESS_MATERIALS_FRACTION = Bom.floors().process.floorFraction;
  // CaCO₃ → CaO + CO₂: 178.3 kJ/mol at 25 °C; CaO 56.077 g/mol.
  const CALCINATION_MJ_PER_KG_CAO = 178.3 / 56.077;

  const DEFAULTS = Object.freeze({
    plantKgPerDay: 548000, // the plant the abundance scoreboard prices: the size the cost was published for
    // ---- product and stone
    caoFraction: 0.95, // quicklime purity; the rest is the stone's inerts
    stoneKgPerKg: 1.7455, // 0.95 × 100.087/56.077 + 0.05
    co2KgPerKg: 0.7455,
    // ---- heat balance, MJ per kg lime
    calcineC: 950, // lime leaves the burning zone a little above the ~900 °C CO₂ equilibrium at 1 atm
    limeCpKJPerKgK: 0.9,
    stoneCpKJPerKgK: 1.05,
    coolerRecovery: 0.8, // share of the lime's heat a recirculating gas loop returns to the stone
    carrierKgPerKg: 0, // gas vented with the process CO₂ (air leaks, purge)
    exhaustC: 150,
    exhaustCpKJPerKgK: 1.1,
    shellLossMJPerKg: 0.15,
    heaterEfficiency: 0.97, // resistive elements and their power supply
    // ---- electricity other than heat, kWh per t lime
    quarryDispatchKWhPerT: 45, // quarry, crushing, screening, conveying, dispatch
    fansKWhPerT: 10, // the cooler's gas loop and the exhaust fan
    // ---- plant, as shares of the fuel-fired plant's installed cost at this size
    kilnSectionShare: 0.46, // kilns added to working plants $56–63 against a whole plant's $128 per kg/day
    fuelSystemShareOfKiln: 0.1, // gas train or coal mill, lances, combustion and cooling air blowers: removed
    gasHandlingShareOfKiln: 0.15, // exhaust fan, bag filter, stack, ducts: scale with exhaust gas
    referenceExhaustKgPerKg: 2.5, // a fuel-fired shaft kiln's flue gas
    gasHandlingFloor: 0.5, // gas handling never shrinks below this share of the fuel-fired kiln's
    // ---- heaters (bought, installed, with transformer and power control), $/kW of heat
    heaterOversize: 1.2, // heater nameplate ÷ mean heat duty
    heaterUsdPerKW: 100,
    heaterMaterialsFraction: 0.2,
    minTurndown: 0.5,
    // ---- operation: 'steady' burns around the clock on stored energy; 'day' burns in sun hours only in
    // a kiln dayOversize times larger and holds it hot overnight (the stone pile and the lime silo buffer)
    operation: 'steady',
    dayOversize: 3, // kiln throughput while burning ÷ the daily mean (an estimate; the engine sizes its own)
    shellAreaExponent: 2 / 3, // shell area, so shell loss, against kiln volume
  });

  const PRESETS = Object.freeze({
    today: Object.freeze({
      label: 'Today: fuel-fired plant with electric heat, first-of-a-kind heat recovery',
      params: Object.freeze({
        coolerRecovery: 0.6,
        exhaustC: 300,
        shellLossMJPerKg: 0.3,
        heaterEfficiency: 0.95,
        quarryDispatchKWhPerT: 50,
        gasHandlingFloor: 1,
        heaterUsdPerKW: 240, // an electric air heater in a bottom-up Australian study (Processes 10(6):1070): US$240/kW_th
        minTurndown: 0.7,
      }),
    }),
    lean: Object.freeze({
      label: 'Lean solar target: CO₂-only exhaust, lime heat returned, heaters at furnace-element cost',
      params: Object.freeze({}),
    }),
  });

  const CONTROLS = Object.freeze([
    { key: 'plantKgPerDay', label: 'Plant size', unit: 'kg lime/day', min: 10000, max: 5000000, step: 1000, hint: 'The scoreboard prices a 548 t/day plant; the average US plant makes 590 t/day' },
    { key: 'coolerRecovery', label: 'Lime heat returned', min: 0.3, max: 0.95, step: 0.01, hint: 'A flame kiln gets this free: its cooling air becomes combustion air' },
    { key: 'exhaustC', label: 'Exhaust temperature', unit: '°C', min: 100, max: 500, step: 10 },
    { key: 'shellLossMJPerKg', label: 'Shell loss', unit: 'GJ/t', min: 0.05, max: 0.6, step: 0.01 },
    { key: 'heaterUsdPerKW', label: 'Heaters and power supply', unit: '$/kW', min: 40, max: 600, step: 10, hint: 'Published: $240/kW for an electric air heater; generic industrial heaters $500–1,000/kW' },
    { key: 'kilnSectionShare', label: 'Kiln section share of the plant', min: 0.3, max: 0.6, step: 0.01 },
  ]);

  function merge(params = {}) {
    return { ...DEFAULTS, ...params };
  }

  // The fuel-fired plant at a size: the engine's law from the size the cost was published for.
  function fuelPlantAtSize(kgPerDay) {
    const f = (kgPerDay / FUEL_PLANT.sourceKgPerDay) ** (ENGINE_SCALE.exponent - 1);
    return FUEL_PLANT.usdPerKgDay * Math.max(ENGINE_SCALE.floorFactor, f);
  }
  function recipeAtSize(kgPerDay, recipe = RECIPE['lime-kiln']) {
    const f = (kgPerDay / recipe.sourceKgPerDay) ** (ENGINE_SCALE.exponent - 1);
    return recipe.usdPerKgDay * Math.max(ENGINE_SCALE.floorFactor, f);
  }
  // What the engine multiplies a designed unit's capexFactor by at that size (engine/company.js
  // evaluatePlant): the recipe's cost on the law from its 1 t/day reference.
  function engineBaseAtSize(kgPerDay, recipe = RECIPE['lime-kiln']) {
    const f = (kgPerDay / recipe.refKgPerDay) ** (ENGINE_SCALE.exponent - 1);
    return recipe.usdPerKgDay * Math.max(ENGINE_SCALE.floorFactor, Math.min(1, f));
  }

  // Kiln heat balance per kg lime (MJ of heat delivered to the process), on a 25 °C basis.
  function heatBalance(p) {
    const reactionMJ = p.caoFraction * CALCINATION_MJ_PER_KG_CAO;
    const sensibleMJ = p.limeCpKJPerKgK * (p.calcineC - 25) / 1000;
    const coolerLossMJ = sensibleMJ * (1 - p.coolerRecovery);
    const exhaustKg = p.co2KgPerKg + p.carrierKgPerKg;
    const exhaustMJ = exhaustKg * p.exhaustCpKJPerKgK * (p.exhaustC - 25) / 1000;
    // A day kiln is dayOversize times the volume: its shell loses heat around the clock from a larger area.
    // The part lost while it is not burning (holdMJ) is made up by heaters at night.
    const day = p.operation === 'day';
    const n = day ? Math.max(1, p.dayOversize) : 1;
    const shellMJ = p.shellLossMJPerKg * n ** p.shellAreaExponent;
    const holdMJ = day ? shellMJ * (1 - 1 / n) : 0;
    const heatMJ = reactionMJ + coolerLossMJ + exhaustMJ + shellMJ;
    // The stone's preheat to the burning zone, and what the two returning streams can give it: the
    // rest of the preheat comes from the heaters and is inside heatMJ.
    const preheatNeedMJ = p.stoneKgPerKg * p.stoneCpKJPerKgK * (p.calcineC - 50 - 25) / 1000;
    const preheatFromGasMJ = exhaustKg * p.exhaustCpKJPerKgK * (p.calcineC - p.exhaustC) / 1000 + sensibleMJ * p.coolerRecovery;
    return { reactionMJ, sensibleMJ, coolerLossMJ, exhaustKg, exhaustMJ, shellMJ, holdMJ, heatMJ, preheatNeedMJ, preheatFromGasMJ, efficiency: p.heaterEfficiency, electricHeatMJ: heatMJ / p.heaterEfficiency };
  }

  function design(params = {}) {
    const p = merge(params);
    const hb = heatBalance(p);
    const energy = {
      heat: hb.electricHeatMJ / 3.6,
      quarryDispatch: p.quarryDispatchKWhPerT / 1000,
      fans: p.fansKWhPerT / 1000,
    };
    const kWhPerKg = energy.heat + energy.quarryDispatch + energy.fans;

    // ---- plant cost per kg lime/day: the fuel-fired plant, adjusted
    const fuelPlantUsdPerKgDay = fuelPlantAtSize(p.plantKgPerDay);
    const kilnUsd = fuelPlantUsdPerKgDay * p.kilnSectionShare;
    const restUsd = fuelPlantUsdPerKgDay - kilnUsd;
    const gasRatio = Math.min(1, Math.max(p.gasHandlingFloor, hb.exhaustKg / p.referenceExhaustKgPerKg));
    const kilnProperUsd = kilnUsd * (1 - p.fuelSystemShareOfKiln - p.gasHandlingShareOfKiln);
    const gasUsd = kilnUsd * p.gasHandlingShareOfKiln * gasRatio;
    const fuelSystemUsd = kilnUsd * p.fuelSystemShareOfKiln;
    const heaterKWPerKgDay = (hb.heatMJ / 3.6 / 24) * p.heaterOversize; // kW of heat per kg/day
    const heaterUsd = heaterKWPerKgDay * p.heaterUsdPerKW;
    const installedUsdPerKgDay = restUsd + kilnProperUsd + gasUsd + heaterUsd;
    const materialsUsdPerKgDay = (restUsd + kilnProperUsd + gasUsd) * PROCESS_MATERIALS_FRACTION + heaterUsd * p.heaterMaterialsFraction;
    const row = (part, usd, fraction, note) => ({ part, material: null, kg: null, usdMaterials: usd * fraction, manufacturing: null, usd, note });
    const bom = [
      row('Quarry, crushing, screening, storage, dispatch', restUsd, PROCESS_MATERIALS_FRACTION, `fuel-fired plant at this size × ${(1 - p.kilnSectionShare).toFixed(2)}`),
      row('Kiln: shell, refractory, charging and discharge, cooler', kilnProperUsd, PROCESS_MATERIALS_FRACTION, `kiln section less its fuel train ($${fuelSystemUsd.toFixed(1)} removed) and gas handling`),
      row('Gas handling: exhaust fan, bag filter, stack', gasUsd, PROCESS_MATERIALS_FRACTION, `× ${gasRatio.toFixed(2)} of a fuel-fired kiln's (${hb.exhaustKg.toFixed(2)} vs ${p.referenceExhaustKgPerKg} kg exhaust per kg)`),
      row('Electric heaters with transformer and power control', heaterUsd, p.heaterMaterialsFraction, `${(heaterKWPerKgDay * 1000).toFixed(1)} W per kg/day at $${p.heaterUsdPerKW}/kW`),
    ].sort((a, b) => b.usd - a.usd);
    const recipeUsdPerKgDay = recipeAtSize(p.plantKgPerDay);
    // Day operation: the kiln, its gas handling, heaters and fans follow the sun; the night hold and the
    // quarry stay steady. The engine multiplies the sun-following cost by its own oversize.
    const steadyKWh = hb.holdMJ / p.heaterEfficiency / 3.6 + energy.quarryDispatch;
    const sunShare = p.operation === 'day'
      ? { energy: 1 - steadyKWh / kWhPerKg, capex: (kilnProperUsd + gasUsd + heaterUsd) / installedUsdPerKgDay }
      : null;
    return {
      params: p,
      basis: 'per kg lime/day',
      balance: hb,
      energy,
      kWhPerKg,
      sunShare,
      bom,
      installedUsdPerKgDay,
      materialsUsdPerKgDay,
      idiotIndex: installedUsdPerKgDay / materialsUsdPerKgDay,
      flexible: false,
      firming: 'heat-store',
      fuelPlantUsdPerKgDay,
      recipeUsdPerKgDay,
      vsFuelPlant: {
        capexFactor: installedUsdPerKgDay / fuelPlantUsdPerKgDay,
        energyFactor: kWhPerKg / FUEL_PLANT.kWhPerKg,
      },
      vsRecipe: {
        capexFactor: installedUsdPerKgDay / recipeUsdPerKgDay,
        energyFactor: kWhPerKg / RECIPE['lime-kiln'].kWhPerKg,
      },
      kpis: [
        { label: 'Installed', value: `$${installedUsdPerKgDay.toFixed(0)} per kg lime/day`, sub: `fuel-fired plant at this size $${fuelPlantUsdPerKgDay.toFixed(0)} (×${(installedUsdPerKgDay / fuelPlantUsdPerKgDay).toFixed(2)})` },
        { label: 'Kiln heat', value: `${hb.heatMJ.toFixed(2)} GJ/t lime`, sub: `reaction ${hb.reactionMJ.toFixed(2)}, cooler ${hb.coolerLossMJ.toFixed(2)}, exhaust ${hb.exhaustMJ.toFixed(2)}, shell ${hb.shellMJ.toFixed(2)}` },
        { label: 'Electricity', value: `${kWhPerKg.toFixed(2)} kWh/kg`, sub: `${hb.electricHeatMJ.toFixed(2)} GJe/t heat at ${(hb.efficiency * 100).toFixed(0)}% + ${((energy.quarryDispatch + energy.fans) * 1000).toFixed(0)} kWh/t quarry, fans, dispatch` },
        { label: 'Idiot index', value: `${(installedUsdPerKgDay / materialsUsdPerKgDay).toFixed(1)}×`, sub: `materials $${materialsUsdPerKgDay.toFixed(2)} per kg/day` },
        { label: 'Operation', value: p.operation === 'day' ? 'Burns by day, held hot overnight' : 'Baseload, firmed', sub: `turndown to ${(p.minTurndown * 100).toFixed(0)}% · CO₂ leaves nearly pure` },
      ],
    };
  }

  function scaleCurve(params = {}, sizesKgPerDay = [1e4, 1e5, 548000, 3e6]) {
    return sizesKgPerDay.map(size => {
      const d = design({ ...params, plantKgPerDay: size });
      return { kgPerDay: size, usdPerKgDay: d.installedUsdPerKgDay, recipeUsdPerKgDay: d.recipeUsdPerKgDay, kWhPerKg: d.kWhPerKg };
    });
  }

  function simulatorOverride(params) {
    const d = design(params);
    return { 'lime-kiln': {
      capexFactor: d.installedUsdPerKgDay / engineBaseAtSize(d.params.plantKgPerDay),
      refMultiple: d.params.plantKgPerDay / RECIPE['lime-kiln'].refKgPerDay,
      scaleExponent: ENGINE_SCALE.exponent,
      energyFactor: d.vsRecipe.energyFactor,
      materialsFactor: d.materialsUsdPerKgDay / engineBaseAtSize(d.params.plantKgPerDay),
      flexible: false,
      thermal: true,
      minTurndown: d.params.minTurndown,
      ...(d.sunShare ? { sunShare: d.sunShare } : {}),
    } };
  }

  return {
    id: 'electric-lime-kiln',
    name: 'Electric lime kiln',
    summary: 'A lime plant with its flame replaced by electric heat: the published fuel-fired plant less its fuel train, plus heaters and a gas loop that returns the lime\'s heat. The CO₂ leaves nearly pure.',
    units: ['lime-kiln'],
    product: 'lime',
    FUEL_PLANT,
    RECIPE,
    DEFAULTS,
    PRESETS,
    CONTROLS,
    CALCINATION_MJ_PER_KG_CAO,
    fuelPlantAtSize,
    recipeAtSize,
    engineBaseAtSize,
    heatBalance,
    design,
    scaleCurve,
    simulatorOverride,
  };
});
