(function exposeUnits(root, factory) {
  const api = factory(typeof require === 'function' ? require('./model') : root.FlowsheetModel);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.FlowsheetUnits = api;
})(globalThis, model => {
const {
  cloneStream,
  nonnegative,
  scaleStream,
  streamMassKg,
  SUBSTANCES,
  validateStream,
} = model;

function reached(activity, requested) {
  return requested - activity <= Math.max(1, requested) * 1e-12;
}

// Names of the limits that bind (equal the smallest, within tolerance); none when the request is met.
function limitingNames(activity, requested, limits) {
  if (reached(activity, requested)) return [];
  const limitingValue = Math.min(...Object.values(limits));
  return Object.entries(limits)
    .filter(([, value]) => Math.abs(value - limitingValue) <= Math.max(1, limitingValue) * 1e-12)
    .map(([name]) => name);
}

function requirePure(port, stream, substance) {
  if (!Object.hasOwn(stream.mol, substance)) throw new Error(`${port} must contain ${substance}`);
  if (Object.entries(stream.mol).some(([other, mol]) => other !== substance && mol > 1e-12)) {
    throw new Error(`${port} must be pure ${substance}`);
  }
}

function swro({ inlets, requestedActivity, capacity, params = {} }) {
  const feed = validateStream(inlets.feed, 'material');
  const electricity = validateStream(inlets.electricity, 'electricity');
  const requested = nonnegative(requestedActivity, 'requestedActivity');
  const installed = nonnegative(capacity, 'capacity');
  // Plant SEC 3.5 kWh/m³ and recovery 0.45 sit in Elimelech & Phillip 2011 (plant ~3–4 kWh/m³; most SWRO at 45–55%).
  // Voutchkov 2018 best-in-class RO-train 2.5–2.8 kWh/m³; 3.5 keeps plant-level band (DOI 10.1016/j.desal.2017.10.033).
  const recovery = Number(params.recovery ?? 0.45);
  const sec = nonnegative(Number(params.secKWhPerM3 ?? 3.5), 'secKWhPerM3');
  const density = nonnegative(Number(params.feedDensityKgM3 ?? 1025), 'feedDensityKgM3');
  const productDensity = nonnegative(Number(params.productDensityKgM3 ?? 1000), 'productDensityKgM3');
  const rejection = Number(params.ionRejection ?? 0.99);

  if (recovery <= 0 || recovery >= 1) throw new Error('recovery must be between 0 and 1');
  if (rejection < 0 || rejection > 1) throw new Error('ionRejection must be between 0 and 1');
  if (density === 0) throw new Error('feedDensityKgM3 must be greater than zero');
  if (productDensity === 0) throw new Error('productDensityKgM3 must be greater than zero');
  if (feed.phase !== 'liquid') throw new Error('SWRO feed must be liquid');
  if (!Object.hasOwn(feed.mol, 'H2O')) throw new Error('SWRO feed must contain H2O');

  const availableFeedM3 = streamMassKg(feed) / density;
  const planned = Math.min(requested, installed);
  const limits = {
    capacity: installed,
    feed: availableFeedM3 * recovery,
    electricity: sec === 0 ? Infinity : electricity.kWh / sec,
  };
  const activity = Math.min(planned, limits.feed, limits.electricity);
  const feedFraction = activity === 0 ? 0 : (activity / recovery) / availableFeedM3;
  const consumedFeed = scaleStream(feed, feedFraction);
  const productMol = Object.fromEntries(
    Object.entries(consumedFeed.mol)
      .filter(([substance]) => substance !== 'H2O')
      .map(([substance, amount]) => [substance, amount * recovery * (1 - rejection)])
  );
  const productSoluteKg = Object.entries(productMol).reduce(
    (sum, [substance, amount]) => sum + amount * SUBSTANCES[substance].molarMassG / 1000,
    0
  );
  const productWaterKg = activity * productDensity - productSoluteKg;
  if (productWaterKg < 0) throw new Error('SWRO product density is too low for the modeled solutes');
  productMol.H2O = productWaterKg * 1000 / SUBSTANCES.H2O.molarMassG;
  if (productMol.H2O > consumedFeed.mol.H2O) {
    throw new Error('SWRO feed does not contain enough water for the requested recovery');
  }
  const brineMol = Object.fromEntries(
    Object.entries(consumedFeed.mol).map(([substance, amount]) => [
      substance,
      amount - productMol[substance],
    ])
  );
  const limitedBy = limitingNames(activity, requested, limits);

  return {
    activity,
    requestedInputs: {
      feed: scaleStream(feed, availableFeedM3 === 0 ? 0 : (planned / recovery) / availableFeedM3),
      electricity: { kind: 'electricity', kWh: planned * sec },
    },
    consumed: {
      feed: consumedFeed,
      electricity: { kind: 'electricity', kWh: activity * sec },
    },
    outlets: {
      product: { ...cloneStream(consumedFeed), mol: productMol },
      brine: { ...cloneStream(consumedFeed), mol: brineMol },
    },
    limitedBy,
  };
}

function thermalDesalination({ inlets, requestedActivity, capacity, params = {} }) {
  const feed = validateStream(inlets.feed, 'material');
  const electricity = validateStream(inlets.electricity, 'electricity');
  const heat = validateStream(inlets.heat, 'heat');
  const requested = nonnegative(requestedActivity, 'requestedActivity');
  const installed = nonnegative(capacity, 'capacity');
  // MED-like defaults. Ghaffour et al. 2013 typical MED ~1.5–2.5 kWh/m³ e and ~40–108 kWh_th/m³; MSF catalog overrides.
  const recovery = Number(params.recovery ?? 0.35);
  const electricitySEC = nonnegative(Number(params.electricityKWhPerM3 ?? 2), 'electricityKWhPerM3');
  const heatSEC = nonnegative(Number(params.heatKWhPerM3 ?? 60), 'heatKWhPerM3');
  const density = nonnegative(Number(params.feedDensityKgM3 ?? 1025), 'feedDensityKgM3');
  const minHeatT_C = Number(params.minHeatT_C ?? 70);
  if (recovery <= 0 || recovery >= 1) throw new Error('recovery must be between 0 and 1');
  if (!Number.isFinite(minHeatT_C)) throw new Error('minHeatT_C must be finite');

  const limits = {
    capacity: installed,
    feed: streamMassKg(feed) / density * recovery,
    electricity: electricitySEC === 0 ? Infinity : electricity.kWh / electricitySEC,
    heat: heatSEC === 0 ? Infinity : heat.kWh / heatSEC,
    heatTemperature: heatSEC === 0 || heat.T_C >= minHeatT_C ? Infinity : 0,
  };
  const planned = Math.min(requested, installed);
  const activity = Math.min(requested, ...Object.values(limits));
  const separationParams = {
    recovery,
    secKWhPerM3: electricitySEC,
    feedDensityKgM3: density,
    productDensityKgM3: params.productDensityKgM3 ?? 1000,
    ionRejection: params.ionRejection ?? 0.995,
  };
  const actual = swro({ inlets: { feed, electricity }, requestedActivity: activity, capacity: installed, params: separationParams });
  const requestedFlow = swro({ inlets: { feed, electricity }, requestedActivity: requested, capacity: installed, params: separationParams });
  const limitedBy = limitingNames(activity, requested, limits);

  return {
    ...actual,
    activity,
    requestedInputs: {
      feed: requestedFlow.requestedInputs.feed,
      electricity: { kind: 'electricity', kWh: planned * electricitySEC },
      heat: { kind: 'heat', kWh: planned * heatSEC, T_C: heat.T_C },
    },
    consumed: {
      ...actual.consumed,
      electricity: { kind: 'electricity', kWh: activity * electricitySEC },
      heat: { kind: 'heat', kWh: activity * heatSEC, T_C: heat.T_C },
    },
    outlets: {
      ...actual.outlets,
      wasteHeat: { kind: 'heat', kWh: activity * heatSEC, T_C: Number(params.wasteHeatT_C ?? 40) },
    },
    limitedBy,
  };
}

function electrolyzer({ inlets, requestedActivity, capacity, params = {} }) {
  const water = validateStream(inlets.water, 'material');
  const electricity = validateStream(inlets.electricity, 'electricity');
  const requested = nonnegative(requestedActivity, 'requestedActivity');
  const installed = nonnegative(capacity, 'capacity');
  // Alkaline system SEC; Buttler & Spliethoff 2018 commercial band (~4.5–5.0 kWh/Nm³ ≈ 52 kWh/kg H2).
  const sec = nonnegative(Number(params.secKWhPerKgH2 ?? 52), 'secKWhPerKgH2');
  const waterKgPerKgH2 = SUBSTANCES.H2O.molarMassG / SUBSTANCES.H2.molarMassG;

  if (water.phase !== 'liquid') throw new Error('Electrolyzer water must be liquid');
  if (!Object.hasOwn(water.mol, 'H2O')) throw new Error('Electrolyzer water stream must contain H2O');

  const availableWaterKg = water.mol.H2O * SUBSTANCES.H2O.molarMassG / 1000;
  const planned = Math.min(requested, installed);
  const limits = {
    capacity: installed,
    water: availableWaterKg / waterKgPerKgH2,
    electricity: sec === 0 ? Infinity : electricity.kWh / sec,
  };
  const activity = Math.min(planned, limits.water, limits.electricity);
  const h2Mol = activity * 1000 / SUBSTANCES.H2.molarMassG;
  const waterMol = h2Mol;
  const oxygenMol = h2Mol / 2;
  const rejectMol = {
    ...water.mol,
    H2O: water.mol.H2O - waterMol,
  };
  const limitedBy = limitingNames(activity, requested, limits);

  return {
    activity,
    requestedInputs: {
      water: { ...cloneStream(water), mol: { H2O: planned * waterKgPerKgH2 * 1000 / SUBSTANCES.H2O.molarMassG } },
      electricity: { kind: 'electricity', kWh: planned * sec },
    },
    consumed: {
      water: cloneStream(water),
      electricity: { kind: 'electricity', kWh: activity * sec },
    },
    outlets: {
      hydrogen: { kind: 'material', mol: { H2: h2Mol }, phase: 'gas', T_C: water.T_C, P_bar: water.P_bar },
      oxygen: { kind: 'material', mol: { O2: oxygenMol }, phase: 'gas', T_C: water.T_C, P_bar: water.P_bar },
      waterReject: { ...cloneStream(water), mol: rejectMol },
    },
    limitedBy,
  };
}

function dac({ inlets, requestedActivity, capacity, params = {} }) {
  const air = validateStream(inlets.air, 'material');
  const electricity = validateStream(inlets.electricity, 'electricity');
  const heat = validateStream(inlets.heat, 'heat');
  const consumables = validateStream(inlets.consumables, 'consumable');
  const requested = nonnegative(requestedActivity, 'requestedActivity');
  const installed = nonnegative(capacity, 'capacity');
  // Solid-sorbent screening 0.9; liquid 0.75 is Keith 2018 Table 1 74.5% rounded; electroswing 0.5 screening.
  const captureFraction = Number(params.captureFraction ?? 0.9);
  // Solid-sorbent screening (IEA DAC 2022 family; NASEM 2019 heat-dominated):
  // 0.5 kWh/kg e = 1.8 GJ/t; 1.5 kWh/kg th = 5.4 GJ/t.
  const electricityKWhPerKgCO2 = nonnegative(
    Number(params.electricityKWhPerKgCO2 ?? 0.5),
    'electricityKWhPerKgCO2'
  );
  const heatKWhPerKgCO2 = nonnegative(Number(params.heatKWhPerKgCO2 ?? 1.5), 'heatKWhPerKgCO2');
  const minHeatT_C = Number(params.minHeatT_C ?? 80);
  // Screening makeup: 0.02 solid / 0.01 liquid / 0.005 electroswing kg/kg CO2 — not IEA/Keith/Voskian table values.
  const consumablesPerKgCO2 = nonnegative(Number(params.consumablesPerKgCO2 ?? 0.02), 'consumablesPerKgCO2');

  if (air.phase !== 'gas') throw new Error('DAC air feed must be gas');
  if (!Object.hasOwn(air.mol, 'CO2')) throw new Error('DAC air feed must contain CO2');
  if (!Number.isFinite(captureFraction) || captureFraction < 0 || captureFraction > 1) {
    throw new Error('captureFraction must be between 0 and 1');
  }
  if (!Number.isFinite(minHeatT_C)) throw new Error('minHeatT_C must be finite');

  const co2Kg = air.mol.CO2 * SUBSTANCES.CO2.molarMassG / 1000;
  const planned = Math.min(requested, installed);
  const limits = {
    capacity: installed,
    feed: co2Kg * captureFraction,
    electricity: electricityKWhPerKgCO2 === 0
      ? Infinity
      : electricity.kWh / electricityKWhPerKgCO2,
    heat: heatKWhPerKgCO2 === 0 ? Infinity : heat.kWh / heatKWhPerKgCO2,
    consumables: consumablesPerKgCO2 === 0 ? Infinity : consumables.amount / consumablesPerKgCO2,
    heatTemperature: heatKWhPerKgCO2 === 0 || heat.T_C >= minHeatT_C ? Infinity : 0,
  };
  const activity = Math.min(planned, ...Object.values(limits));
  const airFraction = captureFraction > 0 && co2Kg > 0
    ? activity / (co2Kg * captureFraction)
    : 0;
  const acceptedAir = scaleStream(air, airFraction);
  const capturedMol = activity * 1000 / SUBSTANCES.CO2.molarMassG;
  const depletedMol = {
    ...acceptedAir.mol,
    CO2: Math.max(0, acceptedAir.mol.CO2 - capturedMol),
  };
  const limitedBy = limitingNames(activity, requested, limits);

  return {
    activity,
    requestedInputs: {
      air: scaleStream(air, captureFraction > 0 && co2Kg > 0
        ? planned / (co2Kg * captureFraction)
        : 0),
      electricity: { kind: 'electricity', kWh: planned * electricityKWhPerKgCO2 },
      heat: { kind: 'heat', kWh: planned * heatKWhPerKgCO2, T_C: heat.T_C },
      consumables: { ...consumables, amount: planned * consumablesPerKgCO2 },
    },
    consumed: {
      air: acceptedAir,
      electricity: { kind: 'electricity', kWh: activity * electricityKWhPerKgCO2 },
      heat: { kind: 'heat', kWh: activity * heatKWhPerKgCO2, T_C: heat.T_C },
      consumables: { ...consumables, amount: activity * consumablesPerKgCO2 },
    },
    outlets: {
      capturedCo2: {
        kind: 'material',
        mol: { CO2: capturedMol },
        phase: 'gas',
        T_C: air.T_C,
        P_bar: air.P_bar,
      },
      depletedAir: { ...cloneStream(acceptedAir), mol: depletedMol },
      wasteHeat: {
        kind: 'heat',
        kWh: activity * heatKWhPerKgCO2,
        T_C: Number(params.wasteHeatT_C ?? 40),
      },
    },
    limitedBy,
  };
}

const DAC_TECHNOLOGIES = {
  'dac-solid': { label: 'Solid-sorbent DAC', chemicalId: 'amine-sorbent', heat: true },
  'dac-liquid': { label: 'Liquid-solvent DAC', chemicalId: 'potassium-hydroxide', heat: true },
  'dac-electroswing': { label: 'Electro-swing DAC', chemicalId: 'quinone-electrode', heat: false },
};

function technologyDac(args, technology) {
  const spec = DAC_TECHNOLOGIES[technology];
  if (args.inlets.consumables?.chemicalId !== spec.chemicalId || args.inlets.consumables?.unit !== 'kg/day') {
    throw new Error(`${spec.label} requires ${spec.chemicalId} makeup in kg/day`);
  }
  const result = dac(spec.heat ? args : {
    ...args,
    params: { ...args.params, heatKWhPerKgCO2: 0 },
    inlets: { ...args.inlets, heat: { kind: 'heat', kWh: 0, T_C: 25 } },
  });
  // Screening boundary: replacement mass exits as spent media; degradation chemistry is not resolved.
  result.outlets.spentMedia = { ...result.consumed.consumables, label: `Spent ${spec.chemicalId}` };
  if (!spec.heat) {
    delete result.requestedInputs.heat;
    delete result.consumed.heat;
    delete result.outlets.wasteHeat;
  }
  return result;
}

function sabatier({ inlets, requestedActivity, capacity, params = {} }) {
  const co2 = validateStream(inlets.co2, 'material');
  const hydrogen = validateStream(inlets.hydrogen, 'material');
  const electricity = validateStream(inlets.electricity, 'electricity');
  const requested = nonnegative(requestedActivity, 'requestedActivity');
  const installed = nonnegative(capacity, 'capacity');
  // Screening ancillary SEC (not electrolysis). Catalog default 1 kWh/kg CH4 sits in a 0.4–1.5 kWh/kg band; Zapf via Baier et al. 2018 quotes 0.4 kWh/m³ SNG heat-up.
  const electricityKWhPerKgCH4 = nonnegative(Number(
    params.electricityKWhPerKgCH4 ?? params.secKWhPerKgCH4 ?? 0
  ), 'electricityKWhPerKgCH4');
  // Standard enthalpy of methanation: CO2 + 4 H2 → CH4 + 2 H2O ≈ 165 kJ/mol CH4
  // → 165/3.6/16.04 ≈ 2.86 kWh/kg CH4. wasteHeatT_C 250 °C is a screening reject T.
  const heatKWhPerKgCH4 = nonnegative(Number(params.heatKWhPerKgCH4 ?? 2.86), 'heatKWhPerKgCH4');
  const wasteHeatT_C = Number(params.wasteHeatT_C ?? 250);

  if (co2.phase !== 'gas' || hydrogen.phase !== 'gas') {
    throw new Error('Sabatier feeds must be gas');
  }
  if (!Object.hasOwn(co2.mol, 'CO2')) throw new Error('Sabatier CO2 feed must contain CO2');
  if (!Object.hasOwn(hydrogen.mol, 'H2')) throw new Error('Sabatier hydrogen feed must contain H2');
  if (Object.entries(co2.mol).some(([substance, amount]) => substance !== 'CO2' && amount > 0)) {
    throw new Error('Sabatier CO2 feed must be pure CO2 in the once-through model');
  }
  if (Object.entries(hydrogen.mol).some(([substance, amount]) => substance !== 'H2' && amount > 0)) {
    throw new Error('Sabatier hydrogen feed must be pure H2 in the once-through model');
  }
  const co2Potential = co2.mol.CO2 * SUBSTANCES.CH4.molarMassG / 1000;
  const hydrogenPotential = hydrogen.mol.H2 / 4 * SUBSTANCES.CH4.molarMassG / 1000;
  const planned = Math.min(requested, installed);
  const limits = {
    capacity: installed,
    co2: co2Potential,
    hydrogen: hydrogenPotential,
    electricity: electricityKWhPerKgCH4 === 0
      ? Infinity
      : electricity.kWh / electricityKWhPerKgCH4,
  };
  const activity = Math.min(planned, ...Object.values(limits));
  const reactionMol = activity * 1000 / SUBSTANCES.CH4.molarMassG;
  const consumedCo2 = { ...cloneStream(co2), mol: { CO2: reactionMol } };
  const consumedHydrogen = { ...cloneStream(hydrogen), mol: { H2: reactionMol * 4 } };
  const outputT_C = co2.T_C;
  const outputP_bar = co2.P_bar;
  const limitedBy = reached(activity, requested)
    ? []
    : installed <= Math.min(limits.co2, limits.hydrogen, limits.electricity)
      ? ['capacity']
      : limitingNames(activity, requested, limits).filter(name => name !== 'capacity');

  return {
    activity,
    requestedInputs: {
      co2: scaleStream(co2, planned / (co2Potential || Infinity)),
      hydrogen: scaleStream(hydrogen, planned / (hydrogenPotential || Infinity)),
      electricity: { kind: 'electricity', kWh: planned * electricityKWhPerKgCH4 },
    },
    consumed: {
      co2: consumedCo2,
      hydrogen: consumedHydrogen,
      electricity: { kind: 'electricity', kWh: activity * electricityKWhPerKgCH4 },
    },
    outlets: {
      methane: {
        kind: 'material',
        mol: { CH4: reactionMol },
        phase: 'gas',
        T_C: outputT_C,
        P_bar: outputP_bar,
      },
      water: {
        kind: 'material',
        mol: { H2O: reactionMol * 2 },
        phase: 'liquid',
        T_C: outputT_C,
        P_bar: outputP_bar,
      },
      wasteHeat: {
        kind: 'heat',
        kWh: activity * heatKWhPerKgCH4,
        T_C: wasteHeatT_C,
      },
    },
    limitedBy,
  };
}

function reaction(specification) {
  return ({ inlets, requestedActivity, capacity, params = {} }) => {
    const requested = nonnegative(requestedActivity, 'requestedActivity');
    const installed = nonnegative(capacity, 'capacity');
    const electricitySEC = nonnegative(Number(params.electricityKWhPerKg ?? specification.electricityKWhPerKg), 'electricityKWhPerKg');
    const electricity = validateStream(inlets.electricity, 'electricity');
    const feeds = Object.fromEntries(Object.entries(specification.inputs).map(([port, input]) => {
      const stream = validateStream(inlets[port], 'material');
      requirePure(port, stream, input.substance);
      return [port, stream];
    }));
    const productMolPerKg = 1000 / SUBSTANCES[specification.product].molarMassG;
    const limits = { capacity: installed };
    for (const [port, input] of Object.entries(specification.inputs)) {
      limits[port] = feeds[port].mol[input.substance] / input.molPerProductMol / productMolPerKg;
    }
    limits.electricity = electricitySEC === 0 ? Infinity : electricity.kWh / electricitySEC;
    const planned = Math.min(requested, installed);
    const activity = Math.min(planned, ...Object.values(limits));
    const productMol = activity * productMolPerKg;
    const requestedMol = planned * productMolPerKg;
    const stream = (substance, mol, phase = 'solid') => ({
      kind: 'material', mol: { [substance]: mol }, phase,
      T_C: Object.values(feeds)[0].T_C, P_bar: Object.values(feeds)[0].P_bar,
    });
    const materialInputs = Object.fromEntries(Object.entries(specification.inputs).map(([port, input]) => [
      port, stream(input.substance, requestedMol * input.molPerProductMol, feeds[port].phase),
    ]));
    const consumed = Object.fromEntries(Object.entries(specification.inputs).map(([port, input]) => [
      port, stream(input.substance, productMol * input.molPerProductMol, feeds[port].phase),
    ]));
    const wasteHeatKWhPerKg = nonnegative(Number(
      params.wasteHeatKWhPerKg ?? params.heatKWhPerKg ?? specification.heatKWhPerKg ?? 0
    ), 'wasteHeatKWhPerKg');
    const wasteHeatT_C = Number(params.wasteHeatT_C ?? specification.wasteHeatT_C ?? 250);
    const outlets = Object.fromEntries(Object.entries(specification.outputs).map(([port, output]) => [
      port, stream(output.substance, productMol * output.molPerProductMol, output.phase),
    ]));
    if (wasteHeatKWhPerKg > 0 || specification.heatKWhPerKg != null) {
      outlets.wasteHeat = { kind: 'heat', kWh: activity * wasteHeatKWhPerKg, T_C: wasteHeatT_C };
    }
    return {
      activity,
      requestedInputs: { ...materialInputs, electricity: { kind: 'electricity', kWh: planned * electricitySEC } },
      consumed: { ...consumed, electricity: { kind: 'electricity', kWh: activity * electricitySEC } },
      outlets,
      limitedBy: limitingNames(activity, requested, limits),
    };
  };
}

function airSeparation({ inlets, requestedActivity, capacity, params = {} }) {
  const air = validateStream(inlets.air, 'material');
  const electricity = validateStream(inlets.electricity, 'electricity');
  const requested = nonnegative(requestedActivity, 'requestedActivity');
  const installed = nonnegative(capacity, 'capacity');
  const nitrogenRecovery = Number(params.nitrogenRecovery ?? 0.98);
  const oxygenRecovery = Number(params.oxygenRecovery ?? 0.95);
  const sec = nonnegative(Number(params.electricityKWhPerKgN2 ?? 0.25), 'electricityKWhPerKgN2');
  if (air.phase !== 'gas' || !Object.hasOwn(air.mol, 'N2')) throw new Error('ASU air feed must contain gaseous N2');
  if (![nitrogenRecovery, oxygenRecovery].every(value => Number.isFinite(value) && value >= 0 && value <= 1)) throw new Error('ASU recoveries must be between 0 and 1');
  const availableN2Kg = air.mol.N2 * SUBSTANCES.N2.molarMassG / 1000;
  const planned = Math.min(requested, installed);
  const limits = { capacity: installed, air: availableN2Kg * nitrogenRecovery, electricity: sec === 0 ? Infinity : electricity.kWh / sec };
  const activity = Math.min(planned, ...Object.values(limits));
  const accepted = scaleStream(air, availableN2Kg && nitrogenRecovery ? activity / (availableN2Kg * nitrogenRecovery) : 0);
  const nitrogenMol = activity * 1000 / SUBSTANCES.N2.molarMassG;
  const oxygenMol = (accepted.mol.O2 || 0) * oxygenRecovery;
  const offgasMol = { ...accepted.mol, N2: (accepted.mol.N2 || 0) - nitrogenMol, O2: (accepted.mol.O2 || 0) - oxygenMol };
  return {
    activity,
    requestedInputs: {
      air: scaleStream(air, availableN2Kg && nitrogenRecovery ? planned / (availableN2Kg * nitrogenRecovery) : 0),
      electricity: { kind: 'electricity', kWh: planned * sec },
    },
    consumed: { air: accepted, electricity: { kind: 'electricity', kWh: activity * sec } },
    outlets: {
      nitrogen: { kind: 'material', mol: { N2: nitrogenMol }, phase: 'gas', T_C: air.T_C, P_bar: air.P_bar },
      oxygen: { kind: 'material', mol: { O2: oxygenMol }, phase: 'gas', T_C: air.T_C, P_bar: air.P_bar },
      offgas: { ...cloneStream(accepted), mol: offgasMol },
    },
    limitedBy: limitingNames(activity, requested, limits),
  };
}

function brineMinerals({ inlets, requestedActivity, capacity, params = {} }) {
  const feed = validateStream(inlets.brine, 'material');
  const electricity = validateStream(inlets.electricity, 'electricity');
  const requested = nonnegative(requestedActivity, 'requestedActivity');
  const installed = nonnegative(capacity, 'capacity');
  const sec = nonnegative(Number(params.electricityKWhPerKgBrine ?? 0.05), 'electricityKWhPerKgBrine');
  const feedKg = streamMassKg(feed);
  const planned = Math.min(requested, installed);
  const limits = { capacity: installed, brine: feedKg, electricity: sec === 0 ? Infinity : electricity.kWh / sec };
  const activity = Math.min(planned, ...Object.values(limits));
  const processed = scaleStream(feed, feedKg ? activity / feedKg : 0);
  const residual = { ...processed.mol };
  const recover = (product, cation, cationCount, anion, anionCount, recovery) => {
    const fraction = Number(recovery);
    if (!Number.isFinite(fraction) || fraction < 0 || fraction > 1) throw new Error(`${product} recovery must be between 0 and 1`);
    const mol = Math.min((residual[cation] || 0) / cationCount, (residual[anion] || 0) / anionCount) * fraction;
    residual[cation] = (residual[cation] || 0) - mol * cationCount;
    residual[anion] = (residual[anion] || 0) - mol * anionCount;
    return { kind: 'material', mol: { [product]: mol }, phase: 'solid', T_C: feed.T_C, P_bar: feed.P_bar };
  };
  const lithium = recover('LiCl', 'Li+', 1, 'Cl-', 1, params.lithiumRecovery ?? 0.9);
  const bromide = recover('NaBr', 'Na+', 1, 'Br-', 1, params.bromideRecovery ?? 0.9);
  const magnesium = recover('MgCl2', 'Mg+2', 1, 'Cl-', 2, params.magnesiumRecovery ?? 0.5);
  const potash = recover('KCl', 'K+', 1, 'Cl-', 1, params.potashRecovery ?? 0.7);
  const gypsum = recover('CaSO4', 'Ca+2', 1, 'SO4-2', 1, params.gypsumRecovery ?? 0.7);
  const salt = recover('NaCl', 'Na+', 1, 'Cl-', 1, params.saltRecovery ?? 0.5);
  return {
    activity,
    requestedInputs: { brine: scaleStream(feed, feedKg ? planned / feedKg : 0), electricity: { kind: 'electricity', kWh: planned * sec } },
    consumed: { brine: processed, electricity: { kind: 'electricity', kWh: activity * sec } },
    outlets: { lithium, bromide, magnesium, potash, gypsum, salt, raffinate: { ...cloneStream(processed), mol: residual } },
    limitedBy: limitingNames(activity, requested, limits),
  };
}

const ammonia = reaction({
  product: 'NH3', electricityKWhPerKg: 0.6,
  inputs: { nitrogen: { substance: 'N2', molPerProductMol: 0.5 }, hydrogen: { substance: 'H2', molPerProductMol: 1.5 } },
  outputs: { ammonia: { substance: 'NH3', molPerProductMol: 1, phase: 'liquid' } },
});
// Screening overall 2 NH3 + CO2 → Urea + H2O. Not ammonium-carbamate recycle, not granulation, not bankable.
// Default 0.8 kWh/kg is an electricity-as-total-energy proxy for a steam-heavy plant (real urea is heat-dominated).
// Not a Stamicarbon SEC.
const urea = reaction({
  product: 'Urea', electricityKWhPerKg: 0.8,
  inputs: {
    ammonia: { substance: 'NH3', molPerProductMol: 2 },
    carbonDioxide: { substance: 'CO2', molPerProductMol: 1 },
  },
  outputs: {
    urea: { substance: 'Urea', molPerProductMol: 1, phase: 'solid' },
    water: { substance: 'H2O', molPerProductMol: 1, phase: 'liquid' },
  },
});
// Methanol to light olefins over SAPO-34, counted as all-ethylene (real plants make ethylene and
// propylene at 0.8–1.2 by mass; the mtp unit counts the same plant as all-propylene). 2.96 kg methanol
// per kg of olefin, measured on the Shenhua Baotou DMTO unit (Tian et al., ACS Catal. 2015; UOP MTO 3.0,
// S-MTO 2.98; DMTO-III 2.66 in a 2020 test). 77% of the carbon reaches the olefin; the rest (butenes,
// C5+, fuel gas and coke: 0.29 kg/kg in the UOP/Hydro design slate) is counted as butene and burned
// for no credit. 2.64 kWh/kg is the IEA's average MTO energy, fuel 11.4, steam −2.1 and power 0.2 GJ/t
// (Future of Petrochemicals annex, Table A.5; best practice 5.0 GJ/t), counted as electricity.
const MTO_METHANOL_MOL = 2.96 * 28.0532 / 32.04186;
const mto = reaction({
  product: 'C2H4', electricityKWhPerKg: 2.64,
  inputs: { methanol: { substance: 'CH3OH', molPerProductMol: MTO_METHANOL_MOL } },
  outputs: {
    ethylene: { substance: 'C2H4', molPerProductMol: 1, phase: 'gas' },
    byproducts: { substance: 'C4H8', molPerProductMol: (MTO_METHANOL_MOL - 2) / 4, phase: 'gas' },
    water: { substance: 'H2O', molPerProductMol: MTO_METHANOL_MOL, phase: 'liquid' },
  },
});
// Screening overall 12 CO2 + 37 H2 → C12H26 + 24 H2O. Classic FT paraffin n=12
// (dodecane diesel/syncrude proxy) with RWGS folded: 12×(CO2 + H2 → CO + H2O)
// then 12 CO + 25 H2 → C12H26 + 12 H2O. Not a standalone RWGS unit, not a full
// FT slate (lights/waxes/hydrocracker omitted). Default 0.22 kWh/kg is the
// electricity of the FT island from IEA Future of Hydrogen 0.018 GJe/GJliquid
// × 43.0 MJ/kg diesel LHV (≈0.215; screening 0.22). Real FT is heat/H2 dominated;
// H2 is a purchased feed. Not a Sasol/Shell SEC and not a green e-diesel stack.
const ftLiquids = reaction({
  product: 'C12H26', electricityKWhPerKg: 0.22,
  inputs: {
    hydrogen: { substance: 'H2', molPerProductMol: 37 },
    co2: { substance: 'CO2', molPerProductMol: 12 },
  },
  outputs: {
    diesel: { substance: 'C12H26', molPerProductMol: 1, phase: 'liquid' },
    water: { substance: 'H2O', molPerProductMol: 24, phase: 'liquid' },
  },
});
// CO2 + 3 H2 → CH3OH + H2O. 0.5 kWh/kg is screening synthesis/compression, not electrolysis.
// Reject heat 0.43 kWh/kg is gas-phase enthalpy (~49 kJ/mol / 3.6 / 32.04); 250 °C is a screening reject T.
const methanol = reaction({
  product: 'CH3OH', electricityKWhPerKg: 0.5,
  heatKWhPerKg: 0.43,
  wasteHeatT_C: 250,
  inputs: { co2: { substance: 'CO2', molPerProductMol: 1 }, hydrogen: { substance: 'H2', molPerProductMol: 3 } },
  outputs: {
    methanol: { substance: 'CH3OH', molPerProductMol: 1, phase: 'liquid' },
    water: { substance: 'H2O', molPerProductMol: 1, phase: 'liquid' },
  },
});
const chlorAlkali = reaction({
  product: 'NaOH', electricityKWhPerKg: 2.5,
  inputs: { salt: { substance: 'NaCl', molPerProductMol: 1 }, water: { substance: 'H2O', molPerProductMol: 1 } },
  outputs: {
    caustic: { substance: 'NaOH', molPerProductMol: 1, phase: 'liquid' },
    chlorine: { substance: 'Cl2', molPerProductMol: 0.5, phase: 'gas' },
    hydrogen: { substance: 'H2', molPerProductMol: 0.5, phase: 'gas' },
  },
});
const bromineRecovery = reaction({
  product: 'Br2', electricityKWhPerKg: 0.2,
  inputs: { bromide: { substance: 'NaBr', molPerProductMol: 2 }, chlorine: { substance: 'Cl2', molPerProductMol: 1 } },
  outputs: { bromine: { substance: 'Br2', molPerProductMol: 1, phase: 'liquid' }, salt: { substance: 'NaCl', molPerProductMol: 2, phase: 'solid' } },
});
const aluminiumSmelter = reaction({
  product: 'Al', electricityKWhPerKg: 14,
  inputs: { alumina: { substance: 'Al2O3', molPerProductMol: 0.5 }, carbon: { substance: 'C', molPerProductMol: 0.75 } },
  outputs: { aluminium: { substance: 'Al', molPerProductMol: 1, phase: 'solid' }, carbonDioxide: { substance: 'CO2', molPerProductMol: 0.75, phase: 'gas' } },
});
// SiO2 + 2 C → Si + 2 CO. 12 kWh/kg is screening SAF electrical SEC (11–13 kWh/kg band mid).
// Carbon chemical energy is the C feed — do not set heatKWhPerKg (that would emit wasteHeat).
const mgSi = reaction({
  product: 'Si', electricityKWhPerKg: 12,
  inputs: { quartz: { substance: 'SiO2', molPerProductMol: 1 }, carbon: { substance: 'C', molPerProductMol: 2 } },
  outputs: {
    silicon: { substance: 'Si', molPerProductMol: 1, phase: 'solid' },
    carbonMonoxide: { substance: 'CO', molPerProductMol: 2, phase: 'gas' },
  },
});
// Siemens / TCS-route screening: MG-Si upgrade to solar-grade poly-Si.
// SEC 65 kWh/kg = mid of Fraunhofer ISE SoG 2023 band 60–71 kWh/kg (CPIA / Bernreuter family).
// Feed 1.05 mol Si / mol product ≈ 5% MG-Si loss / recycle bleed. Not a TCS/CVD plant model.
// Do not set heatKWhPerKg (would emit wasteHeat).
const polysilicon = reaction({
  product: 'Si',
  electricityKWhPerKg: 65,
  inputs: { silicon: { substance: 'Si', molPerProductMol: 1.05 } },
  outputs: { polysilicon: { substance: 'Si', molPerProductMol: 1, phase: 'solid' }, bleed: { substance: 'Si', molPerProductMol: 0.05, phase: 'solid' } },
});

// Feeds sized by kg feed per kg product. Each port must be a pure stream of its substance;
// spec.kgPerKg can be overridden through params[spec.param]. Activity = kg product / day.
function massIntensityFeeds(feedSpecs, inlets, params, { requested, installed, sec, electricity }) {
  const feeds = {};
  const intensities = {};
  for (const [port, spec] of Object.entries(feedSpecs)) {
    const stream = validateStream(inlets[port], 'material');
    requirePure(port, stream, spec.substance);
    const kgPerKg = nonnegative(Number(params[spec.param] ?? spec.kgPerKg), spec.param);
    feeds[port] = stream;
    intensities[port] = { substance: spec.substance, kgPerKg };
  }
  const planned = Math.min(requested, installed);
  const limits = { capacity: installed };
  for (const [port, spec] of Object.entries(intensities)) {
    limits[port] = spec.kgPerKg === 0 ? Infinity : streamMassKg(feeds[port]) / spec.kgPerKg;
  }
  limits.electricity = sec === 0 ? Infinity : electricity.kWh / sec;
  const activity = Math.min(planned, ...Object.values(limits));
  const streamKg = (port, kg) => {
    const template = feeds[port];
    const substance = intensities[port].substance;
    return {
      kind: 'material',
      mol: { [substance]: kg * 1000 / SUBSTANCES[substance].molarMassG },
      phase: template.phase,
      T_C: template.T_C,
      P_bar: template.P_bar,
    };
  };
  const feedsAt = rate => Object.fromEntries(Object.entries(intensities).map(([port, spec]) => [
    port, streamKg(port, rate * spec.kgPerKg),
  ]));
  return {
    activity,
    intensities,
    firstFeed: Object.values(feeds)[0],
    requestedInputs: { ...feedsAt(planned), electricity: { kind: 'electricity', kWh: planned * sec } },
    consumed: { ...feedsAt(activity), electricity: { kind: 'electricity', kWh: activity * sec } },
    limitedBy: limitingNames(activity, requested, limits),
  };
}

// Feed mass above 1 kg per kg product leaves as CO2 (carbonate calcination).
function carbonateRemainderKgPerKg(intensities) {
  const feedKgPerKg = Object.values(intensities).reduce((sum, spec) => sum + spec.kgPerKg, 0);
  return Math.max(0, feedKgPerKg - 1);
}

// PV module assembly screening. Fraunhofer ISE Photovoltaics Report 2021 mass shares
// on 11.6 kg/m², expressed as kg feed / kg finished module:
//   poly-Si 0.0273, Ag 0.0003, float glass 0.6745, EVA 0.0669, Al frame 0.1273.
// Sum of these five = 0.8963. Remaining ~10.4% (backsheet, J-box, cables, silicones,
// cell Al/PbO paste extras) is omitted; there are no filler substances.
// Activity = kg module / day. SEC 0.05 kWh/kg is assembly/laminator screening order,
// not a cell fab, not TOPCon, not backsheet chemistry. No heatKWhPerKg / no wasteHeat.
// Extra feed substances with mol > 1e-12 throw.
const PV_MODULE_FEEDS = Object.freeze({
  polysilicon: { substance: 'Si', kgPerKg: 0.0273, param: 'polysiliconKgPerKg' },
  silver: { substance: 'Ag', kgPerKg: 0.0003, param: 'silverKgPerKg' },
  glass: { substance: 'FloatGlass', kgPerKg: 0.6745, param: 'glassKgPerKg' },
  eva: { substance: 'EVA', kgPerKg: 0.0669, param: 'evaKgPerKg' },
  aluminium: { substance: 'Al', kgPerKg: 0.1273, param: 'aluminiumKgPerKg' },
});

function pvModuleAssembly({ inlets, requestedActivity, capacity, params = {} }) {
  const requested = nonnegative(requestedActivity, 'requestedActivity');
  const installed = nonnegative(capacity, 'capacity');
  const sec = nonnegative(Number(params.electricityKWhPerKg ?? 0.05), 'electricityKWhPerKg');
  const electricity = validateStream(inlets.electricity, 'electricity');
  const { activity, firstFeed, requestedInputs, consumed, limitedBy } = massIntensityFeeds(
    PV_MODULE_FEEDS, inlets, params, { requested, installed, sec, electricity }
  );
  return {
    activity,
    requestedInputs,
    consumed,
    outlets: {
      module: {
        kind: 'material',
        mol: { PVmodule: activity * 1000 / SUBSTANCES.PVmodule.molarMassG },
        phase: 'solid',
        T_C: firstFeed.T_C,
        P_bar: firstFeed.P_bar,
      },
    },
    limitedBy,
  };
}

// Bayer alumina screening. Not a digester/precipitator/calciner train and not
// red-mud chemistry. Intensities per kg smelter-grade Al2O3:
//   Bauxite 2.0 kg (1 mol ≡ 1 kg ore proxy; grade handled by intensity)
//   NaOH makeup 0.08 kg (not a full liquor-recycle model)
//   electricity 3.5 kWh (IAI metallurgical-alumina energy ~10–12 GJ/t ≈ 2.8–3.3
//     kWh/kg as a total-energy-as-electricity proxy; not a metered Bayer plant)
// Red mud 1.0 kg leftover Bauxite so 2.0 ore → 1.0 alumina + 1.0 mud.
// 0.08 kg NaOH is makeup consumed into liquor loss — not added to mud mass.
// Activity = kg Al2O3 / day. No wasteHeat. Extra feed mol > 1e-12 throws.
const BAYER_FEEDS = Object.freeze({
  bauxite: { substance: 'Bauxite', kgPerKg: 2.0, param: 'bauxiteKgPerKg' },
  caustic: { substance: 'NaOH', kgPerKg: 0.08, param: 'causticKgPerKg' },
});
const BAYER_RED_MUD_KG_PER_KG = 1.0;

function bayerAlumina({ inlets, requestedActivity, capacity, params = {} }) {
  const requested = nonnegative(requestedActivity, 'requestedActivity');
  const installed = nonnegative(capacity, 'capacity');
  const sec = nonnegative(Number(params.electricityKWhPerKg ?? 3.5), 'electricityKWhPerKg');
  const redMudKgPerKg = nonnegative(Number(params.redMudKgPerKg ?? BAYER_RED_MUD_KG_PER_KG), 'redMudKgPerKg');
  const electricity = validateStream(inlets.electricity, 'electricity');
  const { activity, firstFeed, requestedInputs, consumed, limitedBy } = massIntensityFeeds(
    BAYER_FEEDS, inlets, params, { requested, installed, sec, electricity }
  );
  return {
    activity,
    requestedInputs,
    consumed,
    outlets: {
      alumina: {
        kind: 'material',
        mol: { Al2O3: activity * 1000 / SUBSTANCES.Al2O3.molarMassG },
        phase: 'solid',
        T_C: firstFeed.T_C,
        P_bar: firstFeed.P_bar,
      },
      redMud: {
        kind: 'material',
        mol: { Bauxite: activity * redMudKgPerKg * 1000 / SUBSTANCES.Bauxite.molarMassG },
        phase: 'solid',
        T_C: firstFeed.T_C,
        P_bar: firstFeed.P_bar,
      },
    },
    limitedBy,
  };
}

// Float / solar glass screening. Not a tin-bath / lehr / coating line.
// Glass for Europe 2011 LCA Table 1 gate-to-gate kg feed / kg float glass
// (25 European sites, ~50% market): sand 0.65, soda ash 0.20, limestone 0.04,
// dolomite 0.17. Dolomite is folded into the limestone port as carbonate stone
// (0.21 kg/kg). External cullet 0.04, feldspar, sulfate, slag omitted.
// Activity = kg glass / day. SEC 2.5 kWh/kg is GfE NG 6.1 + HFO 2.1 + grid
// 0.80 = 9.0 MJ/kg as a total-energy-as-electricity proxy — real float is
// heat-dominated. No wasteHeat. Extra feed mol > 1e-12 throws.
// CO2 is the screening mass remainder of the three major feeds
// (0.65+0.20+0.21−1.0 = 0.06 kg/kg). GfE 0.70 kg CO2/kg includes fuel carbon
// which is not emitted here because energy is the electricity proxy.
const FLOAT_GLASS_FEEDS = Object.freeze({
  sand: { substance: 'SiO2', kgPerKg: 0.65, param: 'sandKgPerKg' },
  sodaAsh: { substance: 'Na2CO3', kgPerKg: 0.20, param: 'sodaAshKgPerKg' },
  limestone: { substance: 'CaCO3', kgPerKg: 0.21, param: 'limestoneKgPerKg' },
});

function floatGlass({ inlets, requestedActivity, capacity, params = {} }) {
  const requested = nonnegative(requestedActivity, 'requestedActivity');
  const installed = nonnegative(capacity, 'capacity');
  const sec = nonnegative(Number(params.electricityKWhPerKg ?? 2.5), 'electricityKWhPerKg');
  const electricity = validateStream(inlets.electricity, 'electricity');
  const { activity, intensities, firstFeed, requestedInputs, consumed, limitedBy } = massIntensityFeeds(
    FLOAT_GLASS_FEEDS, inlets, params, { requested, installed, sec, electricity }
  );
  const co2KgPerKg = carbonateRemainderKgPerKg(intensities);
  return {
    activity,
    requestedInputs,
    consumed,
    outlets: {
      glass: {
        kind: 'material',
        mol: { FloatGlass: activity * 1000 / SUBSTANCES.FloatGlass.molarMassG },
        phase: 'solid',
        T_C: firstFeed.T_C,
        P_bar: firstFeed.P_bar,
      },
      carbonDioxide: {
        kind: 'material',
        mol: { CO2: activity * co2KgPerKg * 1000 / SUBSTANCES.CO2.molarMassG },
        phase: 'gas',
        T_C: firstFeed.T_C,
        P_bar: firstFeed.P_bar,
      },
    },
    limitedBy,
  };
}

// Grey dry-process cement / clinker screening. Not a wet kiln, not blended CEM II/III,
// not CCUS. Activity = kg Portland-cement proxy / day.
// IPCC 2006 Vol. 3 Ch. 2 default 0.52 t process CO2 / t clinker (65% CaO + 2% CKD).
// Limestone 1.183 kg/kg is that CO2 × CaCO3/CO2 (100.0868/44.0095). Clay/silica
// 0.337 kg/kg is the non-carbonate remainder so 1 kg product closes
// (1.183+0.337−0.520=1.000). BREF ~1.57 t raw/t clinker is wet-raw including
// moisture/dust — screening is dry close. Clay port is SiO2 as shale/clay/silica
// kiln feed, not kaolinite dehydroxylation. Gypsum ~4–5% (EN 197-1 CEM I) is omitted;
// the product is clinker sold at USGS portland mill value, labeled as such.
// SEC 1.05 kWh/kg is IEA ~3.4 GJ/t clinker thermal (0.944 kWh/kg) + GCCA/IEA
// ~100 kWh/t cement electricity as electricity-as-total-energy — real kiln is
// heat-dominated. No wasteHeat. Extra feed mol > 1e-12 throws.
const CEMENT_FEEDS = Object.freeze({
  limestone: { substance: 'CaCO3', kgPerKg: 1.183, param: 'limestoneKgPerKg' },
  clay: { substance: 'SiO2', kgPerKg: 0.337, param: 'clayKgPerKg' },
});

function cementKiln({ inlets, requestedActivity, capacity, params = {} }) {
  const requested = nonnegative(requestedActivity, 'requestedActivity');
  const installed = nonnegative(capacity, 'capacity');
  const sec = nonnegative(Number(params.electricityKWhPerKg ?? 1.05), 'electricityKWhPerKg');
  const electricity = validateStream(inlets.electricity, 'electricity');
  const { activity, intensities, firstFeed, requestedInputs, consumed, limitedBy } = massIntensityFeeds(
    CEMENT_FEEDS, inlets, params, { requested, installed, sec, electricity }
  );
  const co2KgPerKg = carbonateRemainderKgPerKg(intensities);
  return {
    activity,
    requestedInputs,
    consumed,
    outlets: {
      cement: {
        kind: 'material',
        mol: { PortlandCement: activity * 1000 / SUBSTANCES.PortlandCement.molarMassG },
        phase: 'solid',
        T_C: firstFeed.T_C,
        P_bar: firstFeed.P_bar,
      },
      carbonDioxide: {
        kind: 'material',
        mol: { CO2: activity * co2KgPerKg * 1000 / SUBSTANCES.CO2.molarMassG },
        phase: 'gas',
        T_C: firstFeed.T_C,
        P_bar: firstFeed.P_bar,
      },
    },
    limitedBy,
  };
}

// Quicklime from high-calcium limestone: CaCO3 → CaO + CO2 at ~900 °C. Activity = kg quicklime / day.
// The product is 95% CaO and 5% the stone's own insolubles, so 1 kg takes 0.95 × 100.0868/56.0774 + 0.05 =
// 1.7455 kg of stone (fed as CaCO3) and gives 0.95 × 44.0095/56.0774 = 0.7455 kg of CO2 (1.7455 − 0.7455 = 1).
// Electrically heated, the kiln burns nothing, so that CO2 leaves undiluted.
// SEC 1.15 kWh/kg is energy-as-electricity: 3.9 GJ/t (1.083 kWh/kg), the middle of the 3.6–4.2 GJ/t that
// parallel-flow regenerative shaft kilns use (EU lime benchmark study, table 3; the reaction itself is
// 3.18 MJ/kg CaO), plus 0.07 kWh/kg estimated for the quarry, crushing, screening, fans and dispatch.
// Not hydrated lime, not dolime, not a rotary kiln. Extra feed mol > 1e-12 throws.
const LIME_FEEDS = Object.freeze({
  limestone: { substance: 'CaCO3', kgPerKg: 1.7455, param: 'limestoneKgPerKg' },
});

function limeKiln({ inlets, requestedActivity, capacity, params = {} }) {
  const requested = nonnegative(requestedActivity, 'requestedActivity');
  const installed = nonnegative(capacity, 'capacity');
  const sec = nonnegative(Number(params.electricityKWhPerKg ?? 1.15), 'electricityKWhPerKg');
  const electricity = validateStream(inlets.electricity, 'electricity');
  const { activity, intensities, firstFeed, requestedInputs, consumed, limitedBy } = massIntensityFeeds(
    LIME_FEEDS, inlets, params, { requested, installed, sec, electricity }
  );
  const co2KgPerKg = carbonateRemainderKgPerKg(intensities);
  return {
    activity,
    requestedInputs,
    consumed,
    outlets: {
      lime: {
        kind: 'material',
        mol: { Quicklime: activity * 1000 / SUBSTANCES.Quicklime.molarMassG },
        phase: 'solid',
        T_C: firstFeed.T_C,
        P_bar: firstFeed.P_bar,
      },
      carbonDioxide: {
        kind: 'material',
        mol: { CO2: activity * co2KgPerKg * 1000 / SUBSTANCES.CO2.molarMassG },
        phase: 'gas',
        T_C: firstFeed.T_C,
        P_bar: firstFeed.P_bar,
      },
    },
    limitedBy,
  };
}

// Heap-leach SX-EW screening island: purchased Cu-in-PLS → LME-grade cathode.
// Not a mine, not a heap pad, not a smelter, not electrorefining of anodes.
// Faraday: Cu²⁺ + 2e⁻ → Cu; anode H₂O → ½O₂ + 2H⁺. Acid regenerates to raffinate
// (returned / not a sale). O₂ vents unlabeled. Screening mass is 1.00 kg
// contained Cu in PLS per kg cathode (closed electrolyte; raffinate Cu is inventory,
// not a second product). SEC 2.2 kWh/kg is industrial EW+SX island electricity
// (Jenkins ~1.9–2.0 kWh/kg; industrial 1.8–2.5; Marimaca SX/TF/EW 2.28; Minerals
// 2025 ~2.2 MWh/t) — electricity-dominated, not a heat-as-electricity proxy.
// Extra feed mol > 1e-12 throws. Pure Cu required.
const COPPER_EW_FEEDS = Object.freeze({
  pls: { substance: 'Cu', kgPerKg: 1.0, param: 'plsKgPerKg' },
});

function copperEw({ inlets, requestedActivity, capacity, params = {} }) {
  const requested = nonnegative(requestedActivity, 'requestedActivity');
  const installed = nonnegative(capacity, 'capacity');
  const sec = nonnegative(Number(params.electricityKWhPerKg ?? 2.2), 'electricityKWhPerKg');
  const electricity = validateStream(inlets.electricity, 'electricity');
  const { activity, firstFeed, requestedInputs, consumed, limitedBy } = massIntensityFeeds(
    COPPER_EW_FEEDS, inlets, params, { requested, installed, sec, electricity }
  );
  return {
    activity,
    requestedInputs,
    consumed,
    outlets: {
      cathode: {
        kind: 'material',
        mol: { Cu: activity * 1000 / SUBSTANCES.Cu.molarMassG },
        phase: 'solid',
        T_C: firstFeed.T_C,
        P_bar: firstFeed.P_bar,
      },
    },
    limitedBy,
  };
}

const hydrogenDri = reaction({
  product: 'Fe', electricityKWhPerKg: 0.7,
  inputs: { ironOre: { substance: 'Fe2O3', molPerProductMol: 0.5 }, hydrogen: { substance: 'H2', molPerProductMol: 1.5 } },
  outputs: { steel: { substance: 'Fe', molPerProductMol: 1, phase: 'solid' }, water: { substance: 'H2O', molPerProductMol: 1.5, phase: 'liquid' } },
});
// Iron-ore pellet plant (balling + induration) screening. Activity = kg fired pellets / day.
// Feed: purchased pellet-feed concentrate, Fe₂O₃ plus gangue (SiO₂ proxy for SiO₂ + Al₂O₃ + CaO
// + MgO). Magnetite concentrate is mass-proxied as Fe₂O₃: the induration oxidizes it with air
// (exothermic, which is why magnetite needs ~half the fuel of hematite) and that air O₂ is not
// ledgered. Fired pellets are the concentrate mass (screening: bentonite binder ~0.6% and
// moisture are not ledgered; undersize green balls and fired fines are recycled in-plant).
// Outlets: `pellets` carries the Fe₂O₃ the shaft reduces; `gangue` carries the rest of the pellet
// mass. Physically gangue stays inside the pellet and reports to EAF slag; it is split out here only
// because hydrogen-dri takes pure Fe₂O₃. electricityKWhPerKg (default 0.14 kWh/kg fired pellet) is
// induration heat as a total-energy proxy (~0.4 GJ/t magnetite straight grate ≈ 0.11 kWh/kg) plus
// ~30 kWh/t for balling, fans and conveying. Screening, not a Metso/Primetals heat balance.
function pelletPlant({ inlets, requestedActivity, capacity, params = {} }) {
  const requested = nonnegative(requestedActivity, 'requestedActivity');
  const installed = nonnegative(capacity, 'capacity');
  const sec = nonnegative(Number(params.electricityKWhPerKg ?? 0.14), 'electricityKWhPerKg');
  const electricity = validateStream(inlets.electricity, 'electricity');
  const feed = validateStream(inlets.concentrate, 'material');
  if (!(feed.mol.Fe2O3 > 0)) throw new Error('concentrate must contain Fe2O3');
  const feedKg = streamMassKg(feed);
  const planned = Math.min(requested, installed);
  const limits = { capacity: installed, concentrate: feedKg, electricity: sec === 0 ? Infinity : electricity.kWh / sec };
  const activity = Math.min(planned, ...Object.values(limits));
  const atActivity = kg => scaleStream(feed, feedKg > 0 ? kg / feedKg : 0);
  const consumed = atActivity(activity);
  const { Fe2O3, ...rest } = consumed.mol;
  const gangueMol = Object.keys(rest).length ? rest : { SiO2: 0 };
  return {
    activity,
    requestedInputs: { concentrate: atActivity(planned), electricity: { kind: 'electricity', kWh: planned * sec } },
    consumed: { concentrate: consumed, electricity: { kind: 'electricity', kWh: activity * sec } },
    outlets: {
      pellets: { kind: 'material', mol: { Fe2O3 }, phase: 'solid', T_C: feed.T_C, P_bar: feed.P_bar },
      gangue: { kind: 'material', mol: gangueMol, phase: 'solid', T_C: feed.T_C, P_bar: feed.P_bar },
    },
    limitedBy: limitingNames(activity, requested, limits),
  };
}
const titaniumKroll = reaction({
  product: 'Ti', electricityKWhPerKg: 8,
  inputs: { titaniumTetrachloride: { substance: 'TiCl4', molPerProductMol: 1 }, magnesium: { substance: 'Mg', molPerProductMol: 2 } },
  outputs: { titanium: { substance: 'Ti', molPerProductMol: 1, phase: 'solid' }, magnesiumChloride: { substance: 'MgCl2', molPerProductMol: 2, phase: 'solid' } },
});
// Caustic carbonation: 2 NaOH + CO2 → Na2CO3 + H2O. The reaction is exothermic (ΔH ≈ −170 kJ/mol
// with aqueous NaOH); 0.4 kWh/kg is a screening electricity-as-total-energy figure for evaporating
// the liquor water (~0.9 kg per kg product from 50% caustic, mostly by vapour recompression),
// crystallizing the monohydrate and drying to dense ash. Not a Solvay (ammonia-soda) or trona plant.
const sodaAshCarbonation = reaction({
  product: 'Na2CO3', electricityKWhPerKg: 0.4,
  inputs: { caustic: { substance: 'NaOH', molPerProductMol: 2 }, carbonDioxide: { substance: 'CO2', molPerProductMol: 1 } },
  outputs: {
    sodaAsh: { substance: 'Na2CO3', molPerProductMol: 1, phase: 'solid' },
    water: { substance: 'H2O', molPerProductMol: 1, phase: 'liquid' },
  },
});
// CO2 → C + O2 by electrolysis in molten carbonate at ~750 °C: CO2 dissolves as carbonate, carbon
// plates on a steel cathode, oxygen leaves at the anode. One unit, no hydrogen and no water. Four
// electrons per carbon: 8.93 kAh/kg, 9.1 kWh/kg at the reversible 1.02 V. 18.5 kWh/kg C = today's
// cell (1.86 V at 0.2 A/cm², 95% faradaic efficiency) 17.5 + blower, harvest, wash and dry 1.0;
// engine/designs/carbon.js holds the voltage, heat balance and bill of materials, and its lean preset.
// Carbon is counted as pure C; no carbon-black or graphite grade is modelled.
const co2ToCarbon = reaction({
  product: 'C', electricityKWhPerKg: 18.5,
  inputs: { co2: { substance: 'CO2', molPerProductMol: 1 } },
  outputs: {
    carbon: { substance: 'C', molPerProductMol: 1, phase: 'solid' },
    oxygen: { substance: 'O2', molPerProductMol: 1, phase: 'gas' },
  },
});
// Gas-phase polymerization, n C2H4 → (C2H4)n, exothermic (−3.4 MJ/kg) and cooled by the recycle gas.
// 1.02 kg ethylene per kg (EU BREF Polymers 2007 survey: 1.008–1.027); the 2% leaves as purge and off-spec.
const pePolymerization = reaction({
  product: 'PE', electricityKWhPerKg: 0.6,
  inputs: { ethylene: { substance: 'C2H4', molPerProductMol: 1.02 } },
  outputs: {
    polyethylene: { substance: 'PE', molPerProductMol: 1, phase: 'solid' },
    purge: { substance: 'C2H4', molPerProductMol: 0.02, phase: 'gas' },
  },
});
// Methanol to propylene, counted as all-propylene the way the mto unit is all-ethylene: the two are one
// light-olefins plant whose split is set by catalyst and recycle. Same 2.96 kg methanol per kg of olefin,
// by-products and 2.64 kWh/kg as the mto unit. A dedicated Lurgi MTP plant uses 3.5 kg methanol per kg of
// propylene and sells 0.39 kg of gasoline and 0.09 of LPG beside it (Koempel & Liebner 2007).
const MTP_METHANOL_MOL = 2.96 * 42.0797 / 32.04186;
const methanolToPropylene = reaction({
  product: 'C3H6', electricityKWhPerKg: 2.64,
  inputs: { methanol: { substance: 'CH3OH', molPerProductMol: MTP_METHANOL_MOL } },
  outputs: {
    propylene: { substance: 'C3H6', molPerProductMol: 1, phase: 'gas' },
    byproducts: { substance: 'C4H8', molPerProductMol: (MTP_METHANOL_MOL - 3) / 4, phase: 'gas' },
    water: { substance: 'H2O', molPerProductMol: MTP_METHANOL_MOL, phase: 'liquid' },
  },
});
// Bulk-loop or gas-phase polymerization, n C3H6 → (C3H6)n, exothermic (−2.0 MJ/kg).
// 1.01 kg propylene per kg (Spheripol licensor: 1.001); the 1% leaves as purge.
const ppPolymerization = reaction({
  product: 'PP', electricityKWhPerKg: 0.55,
  inputs: { propylene: { substance: 'C3H6', molPerProductMol: 1.01 } },
  outputs: {
    polypropylene: { substance: 'PP', molPerProductMol: 1, phase: 'solid' },
    purge: { substance: 'C3H6', molPerProductMol: 0.01, phase: 'gas' },
  },
});
// Balanced vinyl chloride process and suspension polymerization as one unit:
// C2H4 + Cl2 → EDC; C2H4 + 2 HCl + ½ O2 → EDC + H2O; EDC → VCM + HCl (cracked at ~500 °C); VCM → PVC.
// Net C2H4 + ½ Cl2 + ¼ O2 → C2H3Cl + ½ H2O: the chlorine ends in the polymer, 57% of its mass.
// Losses to the licensor feed figures (Vinnolit, per kg VCM: ethylene 0.459, chlorine 0.575): 0.0068 mol of
// chlorinated by-products (as C2H4Cl2) and 0.0157 mol of ethylene burned, per mol of polymer.
const vcmPvc = reaction({
  product: 'PVC', electricityKWhPerKg: 2.4,
  inputs: { ethylene: { substance: 'C2H4', molPerProductMol: 1.0225 }, chlorine: { substance: 'Cl2', molPerProductMol: 0.5068 }, oxygen: { substance: 'O2', molPerProductMol: 0.2971 } },
  outputs: {
    pvc: { substance: 'PVC', molPerProductMol: 1, phase: 'solid' },
    water: { substance: 'H2O', molPerProductMol: 0.5314, phase: 'liquid' },
    carbonDioxide: { substance: 'CO2', molPerProductMol: 0.0314, phase: 'gas' },
    chlorinatedWaste: { substance: 'C2H4Cl2', molPerProductMol: 0.0068, phase: 'liquid' },
  },
});
// Direct hydration of ethylene over supported phosphoric acid, C2H4 + H2O → C2H5OH (−45 kJ/mol).
// Conversion is ~4% a pass, so the energy is the recycle compressor and the distillation to anhydrous.
// 1.59 kg ethanol per kg ethylene (ecoinvent report 22, from Meyers and Wells): 3.3% of the ethylene is lost
// to purge and by-products (diethyl ether, butene, acetaldehyde). 0.83 kWh/kg is ecoinvent's inventory,
// 2.92 MJ of steam and 0.017 kWh of power per kg (Naran Lala 2004; Meyers 1986: 2.5 MJ and 0.096 kWh).
const ethyleneHydration = reaction({
  product: 'C2H5OH', electricityKWhPerKg: 0.83,
  inputs: { ethylene: { substance: 'C2H4', molPerProductMol: 1.0328 }, water: { substance: 'H2O', molPerProductMol: 1 } },
  outputs: {
    ethanol: { substance: 'C2H5OH', molPerProductMol: 1, phase: 'liquid' },
    purge: { substance: 'C2H4', molPerProductMol: 0.0328, phase: 'gas' },
  },
});
// Ethylene oxide over silver with pure oxygen, then hydration: C2H4 + ½ O2 → C2H4O; C2H4O + H2O → MEG.
// 0.60 kg ethylene per kg of glycol, the top grade of China's cleaner-production standard for EO/EG plants
// (HJ/T 190-2006: ≤600, 640 and 680 kg/t; Shell gives 0.59–0.65 for conventional plants, 0.51 for OMEGA).
// The ethylene not in the glycol is counted as burned to CO2 and water (in real plants part of it is di- and
// triethylene glycol), which takes 0.76 kg oxygen per kg against the standard's 0.68–0.78. Per mol of glycol:
// 1.3275 C2H4 + 1.4825 O2 + 0.3450 H2O → MEG + 0.6550 CO2. 2.48 kWh/kg is the same standard's top-grade
// energy, 213 kg oil equivalent per t (China's 2023 benchmark: 375 kg coal equivalent, 3.05 kWh/kg).
const MEG_ETHYLENE_MOL = 0.6 * 62.06784 / 28.0532;
const megPlant = reaction({
  product: 'C2H6O2', electricityKWhPerKg: 2.48,
  inputs: {
    ethylene: { substance: 'C2H4', molPerProductMol: MEG_ETHYLENE_MOL },
    oxygen: { substance: 'O2', molPerProductMol: 0.5 + 3 * (MEG_ETHYLENE_MOL - 1) },
    water: { substance: 'H2O', molPerProductMol: 1 - 2 * (MEG_ETHYLENE_MOL - 1) },
  },
  outputs: {
    meg: { substance: 'C2H6O2', molPerProductMol: 1, phase: 'liquid' },
    carbonDioxide: { substance: 'CO2', molPerProductMol: 2 * (MEG_ETHYLENE_MOL - 1), phase: 'gas' },
  },
});
// Methanol to aromatics over a metal-modified zeolite, with the benzene and toluene methylated and the
// xylenes isomerized to paraxylene: 14 CH3OH → C8H10 + 2 C3H8 + 14 H2O + H2. 57% of the carbon reaches
// paraxylene (4.2 kg methanol per kg); the rest leaves as light paraffins, counted as propane and burned
// on site for no credit, with a little hydrogen. The yield is an estimate: no public mass balance per kg of
// paraxylene was found (Tsinghua's FMTA: 3.07 t methanol per t of mixed aromatics, light ends recycled).
// 4 kWh/kg: the IEA's methanol-to-aromatics energy (as MTO, 2.64 kWh/kg of aromatics) plus a xylene loop
// (UOP Parex–Isomar: about $30 of utilities per t of paraxylene in 2009), counted as electricity.
const methanolToParaxylene = reaction({
  product: 'C8H10', electricityKWhPerKg: 4,
  inputs: { methanol: { substance: 'CH3OH', molPerProductMol: 14 } },
  outputs: {
    paraxylene: { substance: 'C8H10', molPerProductMol: 1, phase: 'liquid' },
    lightGas: { substance: 'C3H8', molPerProductMol: 2, phase: 'gas' },
    hydrogen: { substance: 'H2', molPerProductMol: 1, phase: 'gas' },
    water: { substance: 'H2O', molPerProductMol: 14, phase: 'liquid' },
  },
});
// Liquid-phase oxidation of paraxylene in acetic acid (Co/Mn/Br), then hydrogenation and
// recrystallization: C8H10 + 3 O2 → C8H6O4 + 2 H2O, strongly exothermic (−1,300 kJ/mol).
// 3% more paraxylene burns to CO2 and water: 0.66 kg paraxylene per kg (Zhengzhou Commodity Exchange rule
// of thumb 0.655). 0.65 kWh/kg is China's 2023 benchmark for PTA, 80 kg coal equivalent per t (IEA 2009
// best practice 0.81). The acetic acid solvent lost (a few % of the PTA) is left out.
const ptaOxidation = reaction({
  product: 'C8H6O4', electricityKWhPerKg: 0.65,
  inputs: { paraxylene: { substance: 'C8H10', molPerProductMol: 1.03 }, oxygen: { substance: 'O2', molPerProductMol: 3.315 } },
  outputs: {
    pta: { substance: 'C8H6O4', molPerProductMol: 1, phase: 'solid' },
    water: { substance: 'H2O', molPerProductMol: 2.15, phase: 'liquid' },
    carbonDioxide: { substance: 'CO2', molPerProductMol: 0.24, phase: 'gas' },
  },
});
// Direct esterification and melt polycondensation, then solid-stating:
// C8H6O4 + C2H6O2 → (C10H8O4) + 2 H2O. 3.7% more glycol leaves with the vacuum system (0.335 kg per kg).
const petPolycondensation = reaction({
  product: 'PET', electricityKWhPerKg: 1.1,
  inputs: { pta: { substance: 'C8H6O4', molPerProductMol: 1 }, meg: { substance: 'C2H6O2', molPerProductMol: 1.037 } },
  outputs: {
    pet: { substance: 'PET', molPerProductMol: 1, phase: 'solid' },
    water: { substance: 'H2O', molPerProductMol: 2, phase: 'liquid' },
    glycolLoss: { substance: 'C2H6O2', molPerProductMol: 0.037, phase: 'liquid' },
  },
});
// Methanol carbonylation, CH3OH + CO → CH3COOH (Rh or Ir with methyl iodide, 170–200 °C, 30–45 bar), with the CO
// made on site from CO2 and hydrogen by reverse water-gas shift: net CH3OH + CO2 + H2 → CH3COOH + H2O.
// Yields 99% on methanol and 94% on CO (KBR/Chiyoda Acetica); the CO not converted leaves as CO2 and
// hydrogen. 1.4 kWh/kg: 1.2 for carbonylation (Chiyoda Acetica, 129 kWh/t of power with the CO compressor
// and 1.6 t/t of 7 bar steam; IEA 2009 best practice 1.28) and 0.2 for the shift's reaction heat.
const aceticAcid = reaction({
  product: 'C2H4O2', electricityKWhPerKg: 1.4,
  inputs: { methanol: { substance: 'CH3OH', molPerProductMol: 1.0101010101 }, co2: { substance: 'CO2', molPerProductMol: 1.06382978723 }, hydrogen: { substance: 'H2', molPerProductMol: 1.06382978723 } },
  outputs: {
    aceticAcid: { substance: 'C2H4O2', molPerProductMol: 1, phase: 'liquid' },
    water: { substance: 'H2O', molPerProductMol: 1, phase: 'liquid' },
    carbonDioxide: { substance: 'CO2', molPerProductMol: 0.063829787234, phase: 'gas' },
    purgeHydrogen: { substance: 'H2', molPerProductMol: 0.063829787234, phase: 'gas' },
    purge: { substance: 'CH3OH', molPerProductMol: 0.010101010101, phase: 'liquid' },
  },
});
// Gas-phase acetoxylation over Pd–Au, C2H4 + CH3COOH + ½ O2 → C4H6O2 + H2O (160 °C, 8 bar), 8–10% of the
// ethylene converted a pass. 0.36 kg ethylene and 0.71 kg acetic acid per kg (a plant-report figure: 90.5% and
// 98% yield); the rest is counted as burned to CO2 and water. 1.6 kWh/kg is the IEA's 2009 best practice,
// 3.0 GJ/t of power and 2.8 of steam (the Western European average then was 2.3 kWh/kg).
const vinylAcetate = reaction({
  product: 'C4H6O2', electricityKWhPerKg: 1.6,
  inputs: { ethylene: { substance: 'C2H4', molPerProductMol: 1.10497237569 }, aceticAcid: { substance: 'C2H4O2', molPerProductMol: 1.01792114695 }, oxygen: { substance: 'O2', molPerProductMol: 0.850759420979 } },
  outputs: {
    vinylAcetate: { substance: 'C4H6O2', molPerProductMol: 1, phase: 'liquid' },
    water: { substance: 'H2O', molPerProductMol: 1.24578704529, phase: 'liquid' },
    carbonDioxide: { substance: 'CO2', molPerProductMol: 0.245787045288, phase: 'gas' },
  },
});
// High-pressure free-radical copolymerization of ethylene and vinyl acetate, then film casting with
// peroxide, silane and stabilizers. The polymer is counted as 8 C2H4 : 1 C4H6O2, 27.7% vinyl acetate by
// mass (Jiangsu Sopo's tubular PV-grade resin: 28%). Monomer 1.02 kg/kg (EU BREF Polymers 2007; Versalis
// 1.01–1.02). 1.6 kWh/kg: 1.15 for the tubular resin plant (Versalis: 0.95 MWh/t of power and 250 kg/t of
// high-pressure steam; the 1 t/t of low-pressure steam it raises earns nothing here) and 0.45 for the film
// line, electrically heated (HIUV, audited: 0.19 kWh per m² of ~0.42 kg film in 2017, when 86% of its
// output was clear EVA; First Applied, 2025: 0.21 kWh/m² across the group, an upper bound).
const evaFilm = reaction({
  product: 'EVA', electricityKWhPerKg: 1.6,
  inputs: { ethylene: { substance: 'C2H4', molPerProductMol: 8.16 }, vinylAcetate: { substance: 'C4H6O2', molPerProductMol: 1.02 } },
  outputs: {
    eva: { substance: 'EVA', molPerProductMol: 1, phase: 'solid' },
    purge: { substance: 'C2H4', molPerProductMol: 0.16, phase: 'gas' },
    purgeVinylAcetate: { substance: 'C4H6O2', molPerProductMol: 0.02, phase: 'liquid' },
  },
});
// MgCl2 → Mg + Cl2, molten-salt electrolysis at ~700 °C. 18 kWh/kg Mg = cell 13 (Norsk Hydro cell
// 12–13 kWh/kg; I.G. Farben 15–18, Alcan multipolar 10.5–11.5: Mater. Trans. 66(7) 2025 review)
// + 5 screening for drying the bought magnesium chloride to anhydrous cell feed and melting it
// (6 mol H2O per mol of hexahydrate ≈ 4.4 kg water per kg Mg, the last two waters under HCl).
// Feed mass is counted as MgCl2. Not a Pidgeon (silicothermic) plant.
const magnesiumElectrolysis = reaction({
  product: 'Mg', electricityKWhPerKg: 18,
  inputs: { magnesiumChloride: { substance: 'MgCl2', molPerProductMol: 1 } },
  outputs: {
    magnesium: { substance: 'Mg', molPerProductMol: 1, phase: 'solid' },
    chlorine: { substance: 'Cl2', molPerProductMol: 1, phase: 'gas' },
  },
});
// TiO2 + 2 Cl2 + C → TiCl4 + CO2: fluidized-bed carbochlorination of rutile at ~1000 °C (the
// chloride process). The reaction is exothermic and runs without external heat; 0.5 kWh/kg TiCl4 is
// screening electricity for gas handling, condensation and the distillation that removes vanadium
// and other chlorides. Real chlorinator off-gas is a CO/CO2 mix (more coke per kg); all-CO2 is the
// stoichiometric floor. Rutile is counted as TiO2; iron and other chloride wastes are not modelled.
const ticl4Chlorination = reaction({
  product: 'TiCl4', electricityKWhPerKg: 0.5,
  inputs: {
    rutile: { substance: 'TiO2', molPerProductMol: 1 },
    chlorine: { substance: 'Cl2', molPerProductMol: 2 },
    carbon: { substance: 'C', molPerProductMol: 1 },
  },
  outputs: {
    titaniumTetrachloride: { substance: 'TiCl4', molPerProductMol: 1, phase: 'liquid' },
    carbonDioxide: { substance: 'CO2', molPerProductMol: 1, phase: 'gas' },
  },
});
// Glucose oxidase: C6H12O6 + O2 + H2O → C6H12O7 + H2O2.
// 0.05 kWh/kg is screening evaporation-order electricity inside the Vogelbusch MVR
// bioprocess table (glucose pre-concentration 19, citric pre-concentration 24, citric
// final concentrator 35, citric crystallizer 72 kWh/t → about 0.019–0.072 kWh/kg).
// Default 0.05 sits in that band. It is NOT a Solugen meter and does NOT include an
// unpublished enzyme-reactor load.
// https://www.vogelbusch-biocommodities.com/en/technology/electrification/mvr-evaporation/
// Glucaric acid is a further metal-catalyst oxidation; no public mol split is available.
// Do not add a glucaric mode, yield, or substance. Do not set heatKWhPerKg (no wasteHeat port).
const bioforge = reaction({
  product: 'C6H12O7', electricityKWhPerKg: 0.05,
  inputs: {
    dextrose: { substance: 'C6H12O6', molPerProductMol: 1 },
    oxygen: { substance: 'O2', molPerProductMol: 1 },
    water: { substance: 'H2O', molPerProductMol: 1 },
  },
  outputs: {
    gluconic: { substance: 'C6H12O7', molPerProductMol: 1, phase: 'liquid' },
    hydrogenPeroxide: { substance: 'H2O2', molPerProductMol: 1, phase: 'liquid' },
  },
});

// Ionic-clay leach + precip + calcine screening. Feed is mixed clay, not a pure substance.
// Deng & Kendall 2019 Table 2 southern-China in-situ: 7 kg (NH4)2SO4 / kg recovered REO (4–10 mid)
// and 8.8 kWh/kg (4.3 injection + 4.5 calcination). No SX. No wasteHeat port.
const IAC_LISTED_OXIDES = Object.freeze([
  'Nd2O3', 'Pr6O11', 'La2O3', 'CeO2', 'Sm2O3', 'Eu2O3', 'Gd2O3', 'Tb4O7',
  'Dy2O3', 'Ho2O3', 'Er2O3', 'Tm2O3', 'Yb2O3', 'Lu2O3', 'Y2O3',
]);
const IAC_NDPR_OXIDES = Object.freeze(['Nd2O3', 'Pr6O11']);
const IAC_DYTB_OXIDES = Object.freeze(['Dy2O3', 'Tb4O7']);
const IAC_KAOLINITE = 'Al2Si2O5OH4';
const IAC_AMS = 'NH42SO4';

function iacLeach({ inlets, requestedActivity, capacity, params = {} }) {
  const clay = validateStream(inlets.clay, 'material');
  const lixiviant = validateStream(inlets.lixiviant, 'material');
  const electricity = validateStream(inlets.electricity, 'electricity');
  const requested = nonnegative(requestedActivity, 'requestedActivity');
  const installed = nonnegative(capacity, 'capacity');
  const grade = nonnegative(Number(params.gradeKgReoPerKgClay ?? 0.001), 'gradeKgReoPerKgClay');
  const recovery = Number(params.recovery ?? 0.85);
  const ams = nonnegative(Number(params.ammoniumSulfateKgPerKgReo ?? 7), 'ammoniumSulfateKgPerKgReo');
  const sec = nonnegative(Number(params.electricityKWhPerKgReo ?? 8.8), 'electricityKWhPerKgReo');
  if (!Number.isFinite(recovery) || recovery < 0 || recovery > 1) {
    throw new Error('recovery must be between 0 and 1');
  }
  if (!Object.hasOwn(clay.mol, IAC_KAOLINITE)) {
    throw new Error('iac-leach clay must contain kaolinite');
  }
  for (const oxide of IAC_LISTED_OXIDES) {
    if (!Object.hasOwn(clay.mol, oxide)) {
      throw new Error(`iac-leach clay must contain ${oxide}`);
    }
  }
  if (!Object.hasOwn(lixiviant.mol, IAC_AMS)) {
    throw new Error('iac-leach lixiviant must contain NH42SO4');
  }
  if (Object.entries(lixiviant.mol).some(([substance, mol]) => substance !== IAC_AMS && mol > 1e-12)) {
    throw new Error('iac-leach lixiviant must be pure NH42SO4');
  }

  const oxideMassKg = oxide => (clay.mol[oxide] || 0) * SUBSTANCES[oxide].molarMassG / 1000;
  const assayRecovered = IAC_LISTED_OXIDES.reduce((sum, oxide) => sum + oxideMassKg(oxide) * recovery, 0);
  const gradeRecovered = streamMassKg(clay) * grade * recovery;
  const clayLimit = Math.min(assayRecovered, gradeRecovered);
  const lixMass = streamMassKg(lixiviant);
  const planned = Math.min(requested, installed);
  const limits = {
    capacity: installed,
    clay: clayLimit,
    lixiviant: ams === 0 ? Infinity : lixMass / ams,
    electricity: sec === 0 ? Infinity : electricity.kWh / sec,
  };
  const activity = Math.min(planned, ...Object.values(limits));
  const clayFraction = assayRecovered > 0 ? activity / assayRecovered : 0;
  const consumedClay = scaleStream(clay, clayFraction);
  const requestedClay = scaleStream(clay, assayRecovered > 0 ? planned / assayRecovered : 0);
  const lixFraction = lixMass > 0 && ams > 0 ? (activity * ams) / lixMass : 0;
  const requestedLixFraction = lixMass > 0 && ams > 0 ? (planned * ams) / lixMass : 0;
  const consumedLix = scaleStream(lixiviant, lixFraction);

  const ndprMol = {};
  const otherMol = {};
  const residueMol = { ...consumedClay.mol };
  for (const oxide of IAC_LISTED_OXIDES) {
    const available = consumedClay.mol[oxide] || 0;
    const recovered = available * recovery;
    residueMol[oxide] = available - recovered;
    if (IAC_NDPR_OXIDES.includes(oxide)) ndprMol[oxide] = recovered;
    else otherMol[oxide] = recovered;
  }
  const liquorMol = { [IAC_AMS]: consumedLix.mol[IAC_AMS] || 0 };

  return {
    activity,
    requestedInputs: {
      clay: requestedClay,
      lixiviant: scaleStream(lixiviant, requestedLixFraction),
      electricity: { kind: 'electricity', kWh: planned * sec },
    },
    consumed: {
      clay: consumedClay,
      lixiviant: consumedLix,
      electricity: { kind: 'electricity', kWh: activity * sec },
    },
    outlets: {
      ndpr: { kind: 'material', mol: ndprMol, phase: 'solid', T_C: clay.T_C, P_bar: clay.P_bar },
      otherReo: { kind: 'material', mol: otherMol, phase: 'solid', T_C: clay.T_C, P_bar: clay.P_bar },
      residue: { ...cloneStream(consumedClay), mol: residueMol },
      liquor: {
        kind: 'material',
        mol: liquorMol,
        phase: 'liquid',
        T_C: lixiviant.T_C,
        P_bar: lixiviant.P_bar,
      },
    },
    limitedBy: limitingNames(activity, requested, limits),
  };
}

// REE separation screening: listed-oxide-equivalent concentrate in; NdPr / DyTb / light REO
// and raffinate out. Purity is not simulated. No wasteHeat port.
function reeSeparation(unitId, defaultRecovery, defaultSec) {
  return ({ inlets, requestedActivity, capacity, params = {} }) => {
    const concentrate = validateStream(inlets.concentrate, 'material');
    const electricity = validateStream(inlets.electricity, 'electricity');
    const requested = nonnegative(requestedActivity, 'requestedActivity');
    const installed = nonnegative(capacity, 'capacity');
    const recovery = Number(params.recovery ?? defaultRecovery);
    const sec = nonnegative(Number(params.electricityKWhPerKgReo ?? defaultSec), 'electricityKWhPerKgReo');
    if (!Number.isFinite(recovery) || recovery < 0 || recovery > 1) {
      throw new Error('recovery must be between 0 and 1');
    }
    for (const oxide of IAC_LISTED_OXIDES) {
      if (!Object.hasOwn(concentrate.mol, oxide)) {
        throw new Error(`${unitId} concentrate must contain ${oxide}`);
      }
    }
    if (Object.entries(concentrate.mol).some(([substance, mol]) => (
      !IAC_LISTED_OXIDES.includes(substance) && mol > 1e-12
    ))) {
      throw new Error(`${unitId} concentrate must be listed-oxide equivalent (no extra substances)`);
    }

    const oxideMassKg = oxide => (concentrate.mol[oxide] || 0) * SUBSTANCES[oxide].molarMassG / 1000;
    const listedMass = IAC_LISTED_OXIDES.reduce((sum, oxide) => sum + oxideMassKg(oxide), 0);
    const concentrateLimit = listedMass * recovery;
    const planned = Math.min(requested, installed);
    const limits = {
      capacity: installed,
      concentrate: concentrateLimit,
      electricity: sec === 0 ? Infinity : electricity.kWh / sec,
    };
    const activity = Math.min(planned, ...Object.values(limits));
    const feedFraction = concentrateLimit > 0 ? activity / concentrateLimit : 0;
    const requestedFraction = concentrateLimit > 0 ? planned / concentrateLimit : 0;
    const consumedFeed = scaleStream(concentrate, feedFraction);

    const ndprMol = {};
    const dytbMol = {};
    const lightMol = {};
    const raffinateMol = {};
    for (const oxide of IAC_LISTED_OXIDES) {
      const available = consumedFeed.mol[oxide] || 0;
      const recovered = available * recovery;
      raffinateMol[oxide] = available - recovered;
      if (IAC_NDPR_OXIDES.includes(oxide)) ndprMol[oxide] = recovered;
      else if (IAC_DYTB_OXIDES.includes(oxide)) dytbMol[oxide] = recovered;
      else lightMol[oxide] = recovered;
    }

    return {
      activity,
      requestedInputs: {
        concentrate: scaleStream(concentrate, requestedFraction),
        electricity: { kind: 'electricity', kWh: planned * sec },
      },
      consumed: {
        concentrate: consumedFeed,
        electricity: { kind: 'electricity', kWh: activity * sec },
      },
      outlets: {
        ndpr: { kind: 'material', mol: ndprMol, phase: 'solid', T_C: concentrate.T_C, P_bar: concentrate.P_bar },
        dytb: { kind: 'material', mol: dytbMol, phase: 'solid', T_C: concentrate.T_C, P_bar: concentrate.P_bar },
        lightReo: { kind: 'material', mol: lightMol, phase: 'solid', T_C: concentrate.T_C, P_bar: concentrate.P_bar },
        raffinate: { kind: 'material', mol: raffinateMol, phase: 'solid', T_C: concentrate.T_C, P_bar: concentrate.P_bar },
      },
      limitedBy: limitingNames(activity, requested, limits),
    };
  };
}

// ARC-1-style chromatography, not a solvent-extraction train. The 90.25% precip/calcine
// company figure is not multiplied in (lower `recovery` to apply it).
const reeChromatography = reeSeparation('ree-chromatography', 0.914, 5);

// Peer solvent extraction; not a Lynas/MP Materials quote. No extractant, solvent, water or
// acid ports: solvent makeup is second-order next to DyTb payability.
// Recovery 0.95 is a commercial SX screening mid (~90–98%), not Maglut’s 0.914.
// SEC 5.3 kWh/kg is the Talens Peiró & Villalba JOM 2013 SX electricity mid
// (15.6–22.7 GJ/t REM = 4.33–6.31 kWh/kg → 5.32, rounded 5.3). Native SX number.
const reeSx = reeSeparation('ree-sx', 0.95, 5.3);

function energyStorage(kind) {
  return ({ inlets, requestedActivity, capacity, params = {} }) => {
    const input = validateStream(inlets.in, kind);
    const requested = nonnegative(requestedActivity, 'requestedActivity');
    const installed = nonnegative(capacity, 'capacity');
    const efficiency = Number(params.efficiency ?? 0.95);
    if (!Number.isFinite(efficiency) || efficiency <= 0 || efficiency > 1) {
      throw new Error('efficiency must be greater than 0 and at most 1');
    }
    const planned = Math.min(requested, installed);
    const activity = Math.min(planned, input.kWh * efficiency);
    const inputKWh = activity / efficiency;
    const limitedBy = reached(activity, requested) ? [] : [
      ...(installed <= input.kWh * efficiency ? ['capacity'] : []),
      ...(input.kWh * efficiency <= installed ? [kind] : []),
    ];
    const stream = kWh => kind === 'heat'
      ? { kind, kWh, T_C: Math.max(20, input.T_C - Number(params.temperatureLossC ?? 0)) }
      : { kind, kWh };
    return {
      activity,
      requestedInputs: { in: kind === 'heat' ? { kind, kWh: planned / efficiency, T_C: input.T_C } : stream(planned / efficiency) },
      consumed: { in: { ...cloneStream(input), kWh: inputKWh } },
      outlets: { out: stream(activity) },
      limitedBy,
    };
  };
}

// Liquid pump SEC. Precedence: pumpKWhPerKg (kg basis); else headM via
// kWh/m³ = ρ·g·H / (η·3.6e6) unless pumpSecOverride is true; else pumpKWhPerM3 (default 0.4).
// Screening lift only, not a vendor curve. SWRO plant SEC still includes a literature intake
// share unless the user lowers it.
function resolveLiquidPumpSec(params = {}, densityKgM3 = 1025) {
  const density = nonnegative(Number(densityKgM3 ?? params.densityKgM3 ?? 1025), 'densityKgM3');
  if (density === 0) throw new Error('densityKgM3 must be greater than zero');
  const secKgRaw = params.pumpKWhPerKg;
  if (secKgRaw != null && secKgRaw !== '') {
    return {
      sec: nonnegative(Number(secKgRaw), 'pumpKWhPerKg'),
      basis: 'kg',
      source: 'kg',
      densityKgM3: density,
    };
  }
  const headRaw = params.headM;
  const headSet = headRaw != null && headRaw !== '';
  if (headSet && params.pumpSecOverride !== true) {
    const head = Number(headRaw);
    if (!Number.isFinite(head) || head < 0) throw new Error('headM must be a non-negative number');
    const etaRaw = params.pumpEta;
    const eta = etaRaw == null || etaRaw === '' ? 0.7 : Number(etaRaw);
    if (!Number.isFinite(eta) || eta <= 0 || eta > 1) {
      throw new Error('pumpEta must be greater than 0 and at most 1');
    }
    const sec = (density * 9.81 * head) / (eta * 3.6e6);
    return { sec, basis: 'm3', source: 'head', densityKgM3: density, headM: head, pumpEta: eta };
  }
  return {
    sec: nonnegative(Number(params.pumpKWhPerM3 ?? 0.4), 'pumpKWhPerM3'),
    basis: 'm3',
    source: params.pumpSecOverride === true ? 'override' : 'kWh/m3',
    densityKgM3: density,
  };
}

// Part-load SEC multiplier 1 + k(1−q)², q = min(1, Q/Qrated); ×1 when partLoadK is unset.
// k > 3 is clamped to 3 so energy stays monotone in flow; negative k throws.
// Screening, not a vendor curve.
function pumpPartLoad(params = {}, flow, rated) {
  const raw = params.partLoadK;
  if (raw == null || raw === '') return { multiplier: 1 };
  const kRaw = Number(raw);
  if (!Number.isFinite(kRaw) || kRaw < 0) throw new Error('partLoadK must be a non-negative number');
  const clamped = kRaw > 3;
  const k = clamped ? 3 : kRaw;
  const flag = clamped ? { clamped: true } : {};
  const qRated = Number(rated);
  const qFlow = Number(flow);
  if (!(qRated > 0) || !Number.isFinite(qFlow) || qFlow < 0) return { multiplier: 1, k, q: 1, ...flag };
  const q = Math.min(1, qFlow / qRated);
  return { multiplier: 1 + k * (1 - q) ** 2, k, q, ...flag };
}

// Largest flow in [0, cap] with flow × shaped SEC ≤ kWh (bisection; energy is monotone for k ≤ 3).
function flowWithinShapedSec(sec, params, cap, rated, kWh) {
  const energy = (flow) => flow * sec * pumpPartLoad(params, flow, rated).multiplier;
  if (!(sec > 0) || !Number.isFinite(kWh)) return cap;
  if (energy(cap) <= kWh) return cap;
  let lo = 0;
  let hi = cap;
  for (let i = 0; i < 50; i += 1) {
    const mid = (lo + hi) / 2;
    if (energy(mid) <= kWh) lo = mid;
    else hi = mid;
  }
  return lo;
}

// Delivered flow for the intake pump and gas blower. With partLoadK set, electricity is
// evaluated on the part-load shape at the delivered flow.
function shapedDelivery(sec, params, planned, feedAmount, installed, electricityKWh) {
  const demandPart = pumpPartLoad(params, planned, installed);
  const demandSec = sec * demandPart.multiplier;
  const capFlow = Math.min(planned, feedAmount);
  const kSet = demandPart.k != null;
  let activity;
  let part;
  let secEff;
  let electricityBinds = false;
  if (!kSet) {
    secEff = sec;
    const elecLimit = sec === 0 ? Infinity : electricityKWh / sec;
    activity = Math.min(capFlow, elecLimit);
    part = demandPart;
  } else {
    const shaped = (flow) => flow * sec * pumpPartLoad(params, flow, installed).multiplier;
    const powerOk = !(sec > 0) || !Number.isFinite(electricityKWh) || shaped(capFlow) <= electricityKWh;
    if (powerOk) activity = capFlow;
    else {
      activity = flowWithinShapedSec(sec, params, capFlow, installed, electricityKWh);
      electricityBinds = true;
    }
    part = pumpPartLoad(params, activity, installed);
    secEff = sec * part.multiplier;
  }
  const elecLimit = secEff === 0 ? Infinity : electricityKWh / secEff;
  return {
    activity,
    part,
    secEff,
    demandSec,
    electricityLimit: electricityBinds ? activity : elecLimit,
  };
}

function intakePump({ inlets, requestedActivity, capacity, params = {} }) {
  const feed = validateStream(inlets.in, 'material');
  const electricity = validateStream(inlets.electricity, 'electricity');
  if (feed.phase !== 'liquid') throw new Error('Intake pump is for liquid feeds (use a blower for gas)');
  const installed = nonnegative(capacity ?? 0, 'capacity');
  const requested = requestedActivity == null || requestedActivity === ''
    ? installed
    : nonnegative(Number(requestedActivity), 'requestedActivity');
  const resolved = resolveLiquidPumpSec(params, params.densityKgM3 ?? 1025);
  const density = resolved.densityKgM3;
  const useKg = resolved.basis === 'kg';
  const sec = resolved.sec;
  const feedKg = streamMassKg(feed);
  const feedM3 = feedKg / density;
  const feedAmount = useKg ? feedKg : feedM3;
  const planned = Math.min(requested, installed);
  const delivery = shapedDelivery(sec, params, planned, feedAmount, installed, electricity.kWh);
  const { activity, part, secEff, demandSec } = delivery;
  const limits = {
    capacity: installed,
    in: feedAmount,
    electricity: delivery.electricityLimit,
  };
  const fraction = feedAmount === 0 ? 0 : activity / feedAmount;
  const consumedFeed = scaleStream(feed, fraction);
  const limitedBy = limitingNames(activity, requested, limits);
  return {
    activity,
    requestedInputs: {
      in: scaleStream(feed, feedAmount === 0 ? 0 : planned / feedAmount),
      electricity: { kind: 'electricity', kWh: planned * demandSec },
    },
    consumed: {
      in: consumedFeed,
      electricity: { kind: 'electricity', kWh: activity * secEff },
    },
    outlets: { out: cloneStream(consumedFeed) },
    limitedBy,
    pumpBasis: useKg ? 'kg' : 'm3',
    pumpKWhPerUnit: secEff,
    densityKgM3: density,
    pumpSecSource: resolved.source,
    ...(resolved.headM != null ? { pumpHeadM: resolved.headM, pumpEta: resolved.pumpEta } : {}),
    ...(part.k != null ? {
      pumpPartLoadK: part.k,
      pumpPartLoadQ: part.q,
      pumpPartLoadMultiplier: part.multiplier,
      ...(part.clamped ? { pumpPartLoadClamped: true } : {}),
    } : {}),
  };
}

// Blower SEC. Precedence: blowerKWhPerKg (kg basis); else deltaP_kPa via
// kWh/Nm³ = ΔP_kPa / (η·3600) (1 kPa·m³ = 1 kJ) unless blowerSecOverride is true;
// else blowerKWhPerNm3 (default 0.001). Screening, not a fan curve.
function resolveGasBlowerSec(params = {}) {
  const secKgRaw = params.blowerKWhPerKg;
  if (secKgRaw != null && secKgRaw !== '') {
    return {
      sec: nonnegative(Number(secKgRaw), 'blowerKWhPerKg'),
      basis: 'kg',
      source: 'kg',
    };
  }
  const dpRaw = params.deltaP_kPa;
  const dpSet = dpRaw != null && dpRaw !== '';
  if (dpSet && params.blowerSecOverride !== true) {
    const dp = Number(dpRaw);
    if (!Number.isFinite(dp) || dp < 0) throw new Error('deltaP_kPa must be a non-negative number');
    const etaRaw = params.blowerEta;
    const eta = etaRaw == null || etaRaw === '' ? 0.7 : Number(etaRaw);
    if (!Number.isFinite(eta) || eta <= 0 || eta > 1) {
      throw new Error('blowerEta must be greater than 0 and at most 1');
    }
    const sec = dp / (eta * 3600);
    return { sec, basis: 'nm3', source: 'deltaP', deltaP_kPa: dp, blowerEta: eta };
  }
  return {
    sec: nonnegative(Number(params.blowerKWhPerNm3 ?? 0.001), 'blowerKWhPerNm3'),
    basis: 'nm3',
    source: params.blowerSecOverride === true ? 'override' : 'kWh/Nm3',
  };
}

// Gas transfer / intake blower (air, flue); the gas-phase counterpart of intakePump.
// Screening fan SEC covers duct movement only; DAC/ASU plant electricity is separate.
function gasBlower({ inlets, requestedActivity, capacity, params = {} }) {
  const feed = validateStream(inlets.in, 'material');
  const electricity = validateStream(inlets.electricity, 'electricity');
  if (feed.phase !== 'gas') throw new Error('Gas blower is for gas feeds (use an intake pump for liquid)');
  const installed = nonnegative(capacity ?? 0, 'capacity');
  const requested = requestedActivity == null || requestedActivity === ''
    ? installed
    : nonnegative(Number(requestedActivity), 'requestedActivity');
  const nm3PerKmol = nonnegative(Number(params.nm3PerKmol ?? 22.414), 'nm3PerKmol');
  if (nm3PerKmol === 0) throw new Error('nm3PerKmol must be greater than zero');
  const resolved = resolveGasBlowerSec(params);
  const useKg = resolved.basis === 'kg';
  const sec = resolved.sec;
  const feedKg = streamMassKg(feed);
  const totalMol = Object.values(feed.mol).reduce((sum, amount) => sum + amount, 0);
  const feedNm3 = totalMol * nm3PerKmol / 1000;
  const feedAmount = useKg ? feedKg : feedNm3;
  const planned = Math.min(requested, installed);
  const delivery = shapedDelivery(sec, params, planned, feedAmount, installed, electricity.kWh);
  const { activity, part, secEff, demandSec } = delivery;
  const limits = {
    capacity: installed,
    in: feedAmount,
    electricity: delivery.electricityLimit,
  };
  const fraction = feedAmount === 0 ? 0 : activity / feedAmount;
  const consumedFeed = scaleStream(feed, fraction);
  const limitedBy = limitingNames(activity, requested, limits);
  return {
    activity,
    requestedInputs: {
      in: scaleStream(feed, feedAmount === 0 ? 0 : planned / feedAmount),
      electricity: { kind: 'electricity', kWh: planned * demandSec },
    },
    consumed: {
      in: consumedFeed,
      electricity: { kind: 'electricity', kWh: activity * secEff },
    },
    outlets: { out: cloneStream(consumedFeed) },
    limitedBy,
    blowerBasis: useKg ? 'kg' : 'nm3',
    blowerKWhPerUnit: secEff,
    blowerSecSource: resolved.source,
    nm3PerKmol,
    ...(resolved.deltaP_kPa != null ? { blowerDeltaP_kPa: resolved.deltaP_kPa, blowerEta: resolved.blowerEta } : {}),
    ...(part.k != null ? {
      blowerPartLoadK: part.k,
      blowerPartLoadQ: part.q,
      blowerPartLoadMultiplier: part.multiplier,
      ...(part.clamped ? { blowerPartLoadClamped: true } : {}),
    } : {}),
  };
}

// ---------------------------------------------------------------------------------------------
// Outlet conditions: the temperature (°C), pressure (bar) and, where the real product differs from
// what a unit model passes through, the phase of each material outlet as it leaves the unit's
// battery limit (after the unit's own product cooler, separator or condenser). The unit models
// above conserve mass and energy with plant-level specific energies that already include their
// internal heating, cooling and compression, so these conditions describe the streams (for line
// sizing, compressors, pumps and exchangers between units) and change no energy or cost.
// Values: standard process-design practice for each technology (screening); a node can override
// any port with params.outletConditions = { <port>: { T_C, P_bar, phase } }.
// `feed` keeps the temperature of the unit's first material inlet (pumps, membranes, blowers).
const FEED = 'feed';
const OUTLET_CONDITIONS = Object.freeze({
  'intake-pump': { out: { T_C: FEED, P_bar: 3 } }, // centrifugal intake/transfer pump, 2–5 bar discharge
  'gas-blower': { out: { T_C: FEED, P_bar: 1.05 } }, // fan/blower: ~5 kPa
  swro: { product: { T_C: FEED, P_bar: 1.5 }, brine: { T_C: FEED, P_bar: 1 } }, // permeate ~1–2 bar; brine let down through the ERD
  med: { product: { T_C: 40, P_bar: 1 }, brine: { T_C: 40, P_bar: 1 } }, // last-effect distillate and blowdown ~35–45 °C
  msf: { product: { T_C: 40, P_bar: 1 }, brine: { T_C: 40, P_bar: 1 } },
  // PEM / pressurized alkaline systems deliver dried H₂ at ~30 bar; O₂ at the low-pressure side.
  electrolyzer: { hydrogen: { T_C: 40, P_bar: 30 }, oxygen: { T_C: 40, P_bar: 1.2 }, waterReject: { T_C: 60, P_bar: 1 } },
  // Sorbent DAC: CO₂ desorbed under vacuum/steam, condensed and delivered ~1 bar; air leaves at ambient.
  dac: { capturedCo2: { T_C: 40, P_bar: 1 }, depletedAir: { T_C: FEED, P_bar: 1 } },
  'dac-solid': { capturedCo2: { T_C: 40, P_bar: 1 }, depletedAir: { T_C: FEED, P_bar: 1 } },
  'dac-liquid': { capturedCo2: { T_C: 40, P_bar: 1 }, depletedAir: { T_C: FEED, P_bar: 1 } }, // calciner off-gas, cooled
  'dac-electroswing': { capturedCo2: { T_C: FEED, P_bar: 1 }, depletedAir: { T_C: FEED, P_bar: 1 } },
  // Methanation at ~10 bar; product gas and water knocked out after the condenser.
  sabatier: { methane: { T_C: 40, P_bar: 10 }, water: { T_C: 40, P_bar: 10 } },
  // Crude methanol flashed and distilled at ~atmospheric pressure; distillate and bottoms cooled.
  methanol: { methanol: { T_C: 40, P_bar: 1, phase: 'liquid' }, water: { T_C: 40, P_bar: 1, phase: 'liquid' } },
  // Cryogenic ASU: products warmed in the main heat exchanger to near ambient; pressurized GAN for synthesis.
  asu: { nitrogen: { T_C: 20, P_bar: 5 }, oxygen: { T_C: 20, P_bar: 1.2 }, offgas: { T_C: 20, P_bar: 1 } },
  // Haber-Bosch product condensed and let down to refrigerated atmospheric storage.
  ammonia: { ammonia: { T_C: -33, P_bar: 1, phase: 'liquid' } },
  urea: { urea: { T_C: 60, P_bar: 1 }, water: { T_C: 40, P_bar: 1, phase: 'liquid' } }, // prills off the tower; process condensate
  mto: { ethylene: { T_C: 20, P_bar: 20 }, byproducts: { T_C: 40, P_bar: 5 }, water: { T_C: 40, P_bar: 1, phase: 'liquid' } }, // ethylene from the product compressor; C4+ and fuel gas, burned for no credit
  'ft-liquids': { diesel: { T_C: 40, P_bar: 1, phase: 'liquid' }, water: { T_C: 40, P_bar: 1, phase: 'liquid' } },
  'brine-minerals': Object.fromEntries(['lithium', 'bromide', 'magnesium', 'potash', 'gypsum', 'salt', 'raffinate'].map(k => [k, { T_C: 30, P_bar: 1 }])),
  'chlor-alkali': { caustic: { T_C: 40, P_bar: 1 }, chlorine: { T_C: 40, P_bar: 1 }, hydrogen: { T_C: 40, P_bar: 1 } }, // cells at 85–90 °C; products cooled
  'bromine-recovery': { bromine: { T_C: 25, P_bar: 1, phase: 'liquid' }, salt: { T_C: 30, P_bar: 1 } },
  'bayer-alumina': { alumina: { T_C: 80, P_bar: 1 }, redMud: { T_C: 60, P_bar: 1 } }, // calcined alumina after the cooler; washed mud
  // Metal is tapped molten (~960 °C / ~1500 °C) and cast in the unit's casthouse: it leaves as ingot or lump.
  'aluminium-smelter': { aluminium: { T_C: 40, P_bar: 1, phase: 'solid' }, carbonDioxide: { T_C: 100, P_bar: 1 } }, // potline gas after the fume treatment plant
  'mg-si': { silicon: { T_C: 40, P_bar: 1, phase: 'solid' }, carbonMonoxide: { T_C: 200, P_bar: 1 } }, // furnace gas after the baghouse
  polysilicon: { polysilicon: { T_C: 25, P_bar: 1 }, bleed: { T_C: 40, P_bar: 6 } }, // rods cooled in the bell jar; chlorosilane vent recovery
  'pv-module': { module: { T_C: 25, P_bar: 1 } },
  'float-glass': { glass: { T_C: 50, P_bar: 1 }, carbonDioxide: { T_C: 250, P_bar: 1 } }, // ribbon off the annealing lehr; batch CO₂ in the flue
  cement: { cement: { T_C: 100, P_bar: 1 }, carbonDioxide: { T_C: 350, P_bar: 1 } }, // clinker off the cooler; preheater exhaust
  'lime-kiln': { lime: { T_C: 100, P_bar: 1 }, carbonDioxide: { T_C: 300, P_bar: 1 } }, // lime off the cooling zone; kiln off-gas after the preheating zone
  'copper-ew': { cathode: { T_C: 25, P_bar: 1 } },
  'hydrogen-dri': { steel: { T_C: 50, P_bar: 1 }, water: { T_C: 40, P_bar: 1, phase: 'liquid' } }, // cold-discharged DRI; top-gas condensate
  'pellet-plant': { pellets: { T_C: 100, P_bar: 1 }, gangue: { T_C: 40, P_bar: 1 } }, // pellets off the cooler
  'titanium-kroll': { titanium: { T_C: 25, P_bar: 1 }, magnesiumChloride: { T_C: 750, P_bar: 1, phase: 'liquid' } }, // sponge cooled under argon; MgCl₂ tapped molten
  'soda-ash-carbonation': { sodaAsh: { T_C: 60, P_bar: 1 }, water: { T_C: 40, P_bar: 1, phase: 'liquid' } }, // dense ash off the dryer; evaporator condensate
  'pe-polymerization': { polyethylene: { T_C: 40, P_bar: 1 }, purge: { T_C: 40, P_bar: 1 } }, // pellets off the extruder and cooler
  'mtp': { propylene: { T_C: 30, P_bar: 16, phase: 'liquid' }, byproducts: { T_C: 40, P_bar: 5 }, water: { T_C: 40, P_bar: 1, phase: 'liquid' } }, // propylene off the splitter as pressurized liquid; C4+ and fuel gas, burned for no credit; process water
  'pp-polymerization': { polypropylene: { T_C: 40, P_bar: 1 }, purge: { T_C: 40, P_bar: 1 } }, // pellets off the extruder and cooler
  'vcm-pvc': { pvc: { T_C: 40, P_bar: 1 }, water: { T_C: 40, P_bar: 1, phase: 'liquid' }, carbonDioxide: { T_C: 40, P_bar: 1 }, chlorinatedWaste: { T_C: 40, P_bar: 1, phase: 'liquid' } }, // dried resin; oxychlorination water; incinerator CO₂; chlorinated by-products
  'ethylene-hydration': { ethanol: { T_C: 30, P_bar: 1, phase: 'liquid' }, purge: { T_C: 40, P_bar: 1 } }, // anhydrous ethanol off the dehydration step
  'meg-plant': { meg: { T_C: 40, P_bar: 1, phase: 'liquid' }, carbonDioxide: { T_C: 40, P_bar: 1 } }, // fibre-grade glycol; CO₂ off the carbonate wash
  'mta-px': { paraxylene: { T_C: 30, P_bar: 1, phase: 'liquid' }, lightGas: { T_C: 40, P_bar: 5 }, hydrogen: { T_C: 40, P_bar: 5 }, water: { T_C: 40, P_bar: 1, phase: 'liquid' } }, // paraxylene off the crystallizer; LPG; hydrogen-rich gas; process water
  'pta-oxidation': { pta: { T_C: 60, P_bar: 1 }, water: { T_C: 40, P_bar: 1, phase: 'liquid' }, carbonDioxide: { T_C: 40, P_bar: 1 } }, // dried purified acid; reaction water
  'pet-polycondensation': { pet: { T_C: 60, P_bar: 1 }, water: { T_C: 40, P_bar: 1, phase: 'liquid' }, glycolLoss: { T_C: 40, P_bar: 1, phase: 'liquid' } }, // chips off the solid-state reactor; esterification water
  'acetic-acid': { aceticAcid: { T_C: 40, P_bar: 1, phase: 'liquid' }, water: { T_C: 40, P_bar: 1, phase: 'liquid' }, carbonDioxide: { T_C: 40, P_bar: 1 }, purgeHydrogen: { T_C: 40, P_bar: 1 }, purge: { T_C: 40, P_bar: 1, phase: 'liquid' } }, // glacial acid off the drying and heavy-ends columns
  'vam': { vinylAcetate: { T_C: 40, P_bar: 1, phase: 'liquid' }, water: { T_C: 40, P_bar: 1, phase: 'liquid' }, carbonDioxide: { T_C: 40, P_bar: 1 } }, // inhibited monomer off the finishing column; CO₂ from the carbonate wash
  'eva-film': { eva: { T_C: 30, P_bar: 1 }, purge: { T_C: 40, P_bar: 1 }, purgeVinylAcetate: { T_C: 40, P_bar: 1, phase: 'liquid' } }, // rolled film off the casting line
  'co2-carbon': { carbon: { T_C: 60, P_bar: 1 }, oxygen: { T_C: 60, P_bar: 1 } }, // carbon pressed, washed and dried; anode oxygen cooled against the CO₂ feed
  'magnesium-smelter': { magnesium: { T_C: 40, P_bar: 1, phase: 'solid' }, chlorine: { T_C: 40, P_bar: 1 } }, // metal cast to ingot; cell chlorine cooled and dried
  'ticl4-chlorination': { titaniumTetrachloride: { T_C: 30, P_bar: 1, phase: 'liquid' }, carbonDioxide: { T_C: 40, P_bar: 1 } }, // distilled TiCl₄; scrubbed off-gas
  'iac-leach': Object.fromEntries(['ndpr', 'otherReo', 'residue', 'liquor'].map(k => [k, { T_C: 35, P_bar: 1 }])),
  'ree-chromatography': Object.fromEntries(['ndpr', 'dytb', 'lightReo', 'raffinate'].map(k => [k, { T_C: 35, P_bar: 1 }])),
  'ree-sx': Object.fromEntries(['ndpr', 'dytb', 'lightReo', 'raffinate'].map(k => [k, { T_C: 35, P_bar: 1 }])),
  bioforge: { gluconic: { T_C: 30, P_bar: 1, phase: 'liquid' }, hydrogenPeroxide: { T_C: 30, P_bar: 1, phase: 'liquid' } }, // fermentation broth products
});

// Apply a unit's outlet conditions to an evaluate() result (mass and energy untouched). What a
// unit draws from an inlet port is part of that inlet stream, so its consumed and requested streams
// keep that inlet's temperature, pressure and phase (some models rebuild them from the first feed).
function withOutletConditions(unitId, evaluate) {
  const table = OUTLET_CONDITIONS[unitId] || {};
  return args => {
    const result = evaluate(args);
    for (const key of ['consumed', 'requestedInputs']) {
      const drawn = result?.[key];
      if (!drawn) continue;
      for (const [port, stream] of Object.entries(drawn)) {
        const inlet = args.inlets?.[port];
        if (stream?.kind !== 'material' || inlet?.kind !== 'material') continue;
        if (stream.T_C !== inlet.T_C || stream.P_bar !== inlet.P_bar || stream.phase !== inlet.phase) {
          drawn[port] = { ...stream, T_C: inlet.T_C, P_bar: inlet.P_bar, phase: inlet.phase };
        }
      }
    }
    const outlets = result?.outlets;
    if (!outlets) return result;
    const feedT = Object.values(args.inlets || {}).find(s => s?.kind === 'material')?.T_C;
    const overrides = args.params?.outletConditions || {};
    for (const [port, stream] of Object.entries(outlets)) {
      if (stream?.kind !== 'material') continue;
      const c = { ...(table[port] || {}), ...(overrides[port] || {}) };
      if (!Object.keys(c).length) continue;
      const T = c.T_C === FEED ? feedT : c.T_C;
      outlets[port] = {
        ...stream,
        ...(Number.isFinite(T) ? { T_C: T } : {}),
        ...(Number.isFinite(c.P_bar) ? { P_bar: c.P_bar } : {}),
        ...(c.phase ? { phase: c.phase } : {}),
      };
    }
    return result;
  };
}

const UNIT_DEFS = {
  'material-source': {
    kind: 'source',
    ports: { out: { direction: 'out', kind: 'material', required: true } },
  },
  'electricity-source': {
    kind: 'source',
    ports: { out: { direction: 'out', kind: 'electricity', required: true } },
  },
  'solar-pv': {
    kind: 'source',
    ports: { out: { direction: 'out', kind: 'electricity', required: true } },
  },
  'heat-source': {
    kind: 'source',
    ports: { out: { direction: 'out', kind: 'heat', required: true } },
  },
  'consumable-source': {
    kind: 'source',
    ports: { out: { direction: 'out', kind: 'consumable', required: true } },
  },
  'electrical-bus': {
    kind: 'junction',
    ports: {
      in: { direction: 'in', kind: 'electricity', required: true },
      out: { direction: 'out', kind: 'electricity', required: true },
    },
  },
  'material-splitter': {
    kind: 'splitter',
    ports: {
      in: { direction: 'in', kind: 'material', required: true },
      out: { direction: 'out', kind: 'material', required: true },
    },
  },
  'material-mixer': {
    kind: 'mixer',
    ports: {
      in: { direction: 'in', kind: 'material', required: true },
      out: { direction: 'out', kind: 'material', required: true },
    },
  },
  'material-buffer': {
    kind: 'buffer',
    ports: {
      in: { direction: 'in', kind: 'material', required: true },
      out: { direction: 'out', kind: 'material', required: true },
    },
  },
  'intake-pump': {
    kind: 'converter',
    ports: {
      in: { direction: 'in', kind: 'material', required: true },
      electricity: { direction: 'in', kind: 'electricity', required: true },
      out: { direction: 'out', kind: 'material', required: true },
    },
    evaluate: intakePump,
  },
  'gas-blower': {
    kind: 'converter',
    ports: {
      in: { direction: 'in', kind: 'material', required: true },
      electricity: { direction: 'in', kind: 'electricity', required: true },
      out: { direction: 'out', kind: 'material', required: true },
    },
    evaluate: gasBlower,
  },
  'material-sink': {
    kind: 'sink',
    ports: { in: { direction: 'in', kind: 'material', required: true } },
  },
  'heat-sink': {
    kind: 'sink',
    ports: { in: { direction: 'in', kind: 'heat', required: true } },
  },
  'electricity-sink': {
    kind: 'sink',
    ports: { in: { direction: 'in', kind: 'electricity', required: true } },
  },
  battery: {
    kind: 'converter',
    ports: {
      in: { direction: 'in', kind: 'electricity', required: true },
      out: { direction: 'out', kind: 'electricity', required: true },
    },
    evaluate: energyStorage('electricity'),
  },
  swro: {
    kind: 'converter',
    ports: {
      feed: { direction: 'in', kind: 'material', required: true },
      electricity: { direction: 'in', kind: 'electricity', required: true },
      product: { direction: 'out', kind: 'material', required: true },
      brine: { direction: 'out', kind: 'material', required: true },
    },
    evaluate: swro,
  },
  med: {
    kind: 'converter',
    ports: {
      feed: { direction: 'in', kind: 'material', required: true },
      electricity: { direction: 'in', kind: 'electricity', required: true },
      heat: { direction: 'in', kind: 'heat', required: true },
      product: { direction: 'out', kind: 'material', required: true },
      brine: { direction: 'out', kind: 'material', required: true },
      wasteHeat: { direction: 'out', kind: 'heat', required: true },
    },
    evaluate: thermalDesalination,
  },
  msf: {
    kind: 'converter',
    ports: {
      feed: { direction: 'in', kind: 'material', required: true },
      electricity: { direction: 'in', kind: 'electricity', required: true },
      heat: { direction: 'in', kind: 'heat', required: true },
      product: { direction: 'out', kind: 'material', required: true },
      brine: { direction: 'out', kind: 'material', required: true },
      wasteHeat: { direction: 'out', kind: 'heat', required: true },
    },
    evaluate: thermalDesalination,
  },
  electrolyzer: {
    kind: 'converter',
    ports: {
      water: { direction: 'in', kind: 'material', required: true },
      electricity: { direction: 'in', kind: 'electricity', required: true },
      hydrogen: { direction: 'out', kind: 'material', required: true },
      oxygen: { direction: 'out', kind: 'material', required: true },
      waterReject: { direction: 'out', kind: 'material', required: true },
    },
    evaluate: electrolyzer,
  },
  dac: {
    kind: 'converter',
    ports: {
      air: { direction: 'in', kind: 'material', required: true },
      electricity: { direction: 'in', kind: 'electricity', required: true },
      heat: { direction: 'in', kind: 'heat', required: true },
      consumables: { direction: 'in', kind: 'consumable', required: true },
      capturedCo2: { direction: 'out', kind: 'material', required: true },
      depletedAir: { direction: 'out', kind: 'material', required: true },
      wasteHeat: { direction: 'out', kind: 'heat', required: true },
    },
    evaluate: dac,
  },
  ...Object.fromEntries(Object.entries(DAC_TECHNOLOGIES).map(([id, spec]) => [id, {
    kind: 'converter',
    ports: {
      air: { direction: 'in', kind: 'material', required: true },
      electricity: { direction: 'in', kind: 'electricity', required: true },
      ...(spec.heat ? { heat: { direction: 'in', kind: 'heat', required: true } } : {}),
      consumables: { direction: 'in', kind: 'consumable', required: true },
      capturedCo2: { direction: 'out', kind: 'material', required: true },
      depletedAir: { direction: 'out', kind: 'material', required: true },
      ...(spec.heat ? { wasteHeat: { direction: 'out', kind: 'heat', required: true } } : {}),
      spentMedia: { direction: 'out', kind: 'consumable', required: true },
    },
    evaluate: args => technologyDac(args, id),
  }])),
  'consumable-sink': {
    kind: 'sink', ports: { in: { direction: 'in', kind: 'consumable', required: true } },
  },
  sabatier: {
    kind: 'converter',
    ports: {
      co2: { direction: 'in', kind: 'material', required: true },
      hydrogen: { direction: 'in', kind: 'material', required: true },
      electricity: { direction: 'in', kind: 'electricity', required: true },
      methane: { direction: 'out', kind: 'material', required: true },
      water: { direction: 'out', kind: 'material', required: true },
      wasteHeat: { direction: 'out', kind: 'heat', required: true },
    },
    evaluate: sabatier,
  },
  methanol: {
    kind: 'converter',
    ports: {
      co2: { direction: 'in', kind: 'material', required: true },
      hydrogen: { direction: 'in', kind: 'material', required: true },
      electricity: { direction: 'in', kind: 'electricity', required: true },
      methanol: { direction: 'out', kind: 'material', required: true },
      water: { direction: 'out', kind: 'material', required: true },
      wasteHeat: { direction: 'out', kind: 'heat', required: true },
    },
    evaluate: methanol,
  },
  asu: {
    kind: 'converter',
    ports: {
      air: { direction: 'in', kind: 'material', required: true }, electricity: { direction: 'in', kind: 'electricity', required: true },
      nitrogen: { direction: 'out', kind: 'material', required: true }, oxygen: { direction: 'out', kind: 'material', required: true }, offgas: { direction: 'out', kind: 'material', required: true },
    },
    evaluate: airSeparation,
  },
  ammonia: {
    kind: 'converter',
    ports: {
      nitrogen: { direction: 'in', kind: 'material', required: true }, hydrogen: { direction: 'in', kind: 'material', required: true }, electricity: { direction: 'in', kind: 'electricity', required: true },
      ammonia: { direction: 'out', kind: 'material', required: true },
    },
    evaluate: ammonia,
  },
  urea: {
    kind: 'converter',
    ports: {
      ammonia: { direction: 'in', kind: 'material', required: true },
      carbonDioxide: { direction: 'in', kind: 'material', required: true },
      electricity: { direction: 'in', kind: 'electricity', required: true },
      urea: { direction: 'out', kind: 'material', required: true },
      water: { direction: 'out', kind: 'material', required: true },
    },
    evaluate: urea,
  },
  mto: {
    kind: 'converter',
    ports: {
      methanol: { direction: 'in', kind: 'material', required: true },
      electricity: { direction: 'in', kind: 'electricity', required: true },
      ethylene: { direction: 'out', kind: 'material', required: true },
      byproducts: { direction: 'out', kind: 'material', required: true },
      water: { direction: 'out', kind: 'material', required: true },
    },
    evaluate: mto,
  },
  'ft-liquids': {
    kind: 'converter',
    ports: {
      hydrogen: { direction: 'in', kind: 'material', required: true },
      co2: { direction: 'in', kind: 'material', required: true },
      electricity: { direction: 'in', kind: 'electricity', required: true },
      diesel: { direction: 'out', kind: 'material', required: true },
      water: { direction: 'out', kind: 'material', required: true },
    },
    evaluate: ftLiquids,
  },
  'brine-minerals': {
    kind: 'converter',
    ports: {
      brine: { direction: 'in', kind: 'material', required: true }, electricity: { direction: 'in', kind: 'electricity', required: true },
      lithium: { direction: 'out', kind: 'material', required: true }, bromide: { direction: 'out', kind: 'material', required: true }, magnesium: { direction: 'out', kind: 'material', required: true },
      potash: { direction: 'out', kind: 'material', required: true }, gypsum: { direction: 'out', kind: 'material', required: true }, salt: { direction: 'out', kind: 'material', required: true }, raffinate: { direction: 'out', kind: 'material', required: true },
    },
    evaluate: brineMinerals,
  },
  'chlor-alkali': {
    kind: 'converter',
    ports: {
      salt: { direction: 'in', kind: 'material', required: true }, water: { direction: 'in', kind: 'material', required: true }, electricity: { direction: 'in', kind: 'electricity', required: true },
      caustic: { direction: 'out', kind: 'material', required: true }, chlorine: { direction: 'out', kind: 'material', required: true }, hydrogen: { direction: 'out', kind: 'material', required: true },
    },
    evaluate: chlorAlkali,
  },
  'bromine-recovery': {
    kind: 'converter',
    ports: {
      bromide: { direction: 'in', kind: 'material', required: true }, chlorine: { direction: 'in', kind: 'material', required: true }, electricity: { direction: 'in', kind: 'electricity', required: true },
      bromine: { direction: 'out', kind: 'material', required: true }, salt: { direction: 'out', kind: 'material', required: true },
    },
    evaluate: bromineRecovery,
  },
  'bayer-alumina': {
    kind: 'converter',
    ports: {
      bauxite: { direction: 'in', kind: 'material', required: true },
      caustic: { direction: 'in', kind: 'material', required: true },
      electricity: { direction: 'in', kind: 'electricity', required: true },
      alumina: { direction: 'out', kind: 'material', required: true },
      redMud: { direction: 'out', kind: 'material', required: true },
    },
    evaluate: bayerAlumina,
  },
  'aluminium-smelter': {
    kind: 'converter',
    ports: {
      alumina: { direction: 'in', kind: 'material', required: true }, carbon: { direction: 'in', kind: 'material', required: true }, electricity: { direction: 'in', kind: 'electricity', required: true },
      aluminium: { direction: 'out', kind: 'material', required: true }, carbonDioxide: { direction: 'out', kind: 'material', required: true },
    },
    evaluate: aluminiumSmelter,
  },
  'mg-si': {
    kind: 'converter',
    ports: {
      quartz: { direction: 'in', kind: 'material', required: true }, carbon: { direction: 'in', kind: 'material', required: true }, electricity: { direction: 'in', kind: 'electricity', required: true },
      silicon: { direction: 'out', kind: 'material', required: true }, carbonMonoxide: { direction: 'out', kind: 'material', required: true },
    },
    evaluate: mgSi,
  },
  polysilicon: {
    kind: 'converter',
    ports: {
      silicon: { direction: 'in', kind: 'material', required: true }, electricity: { direction: 'in', kind: 'electricity', required: true },
      polysilicon: { direction: 'out', kind: 'material', required: true },
      bleed: { direction: 'out', kind: 'material', required: false },
    },
    evaluate: polysilicon,
  },
  'pv-module': {
    kind: 'converter',
    ports: {
      polysilicon: { direction: 'in', kind: 'material', required: true },
      silver: { direction: 'in', kind: 'material', required: true },
      glass: { direction: 'in', kind: 'material', required: true },
      eva: { direction: 'in', kind: 'material', required: true },
      aluminium: { direction: 'in', kind: 'material', required: true },
      electricity: { direction: 'in', kind: 'electricity', required: true },
      module: { direction: 'out', kind: 'material', required: true },
    },
    evaluate: pvModuleAssembly,
  },
  'float-glass': {
    kind: 'converter',
    ports: {
      sand: { direction: 'in', kind: 'material', required: true },
      sodaAsh: { direction: 'in', kind: 'material', required: true },
      limestone: { direction: 'in', kind: 'material', required: true },
      electricity: { direction: 'in', kind: 'electricity', required: true },
      glass: { direction: 'out', kind: 'material', required: true },
      carbonDioxide: { direction: 'out', kind: 'material', required: true },
    },
    evaluate: floatGlass,
  },
  cement: {
    kind: 'converter',
    ports: {
      limestone: { direction: 'in', kind: 'material', required: true },
      clay: { direction: 'in', kind: 'material', required: true },
      electricity: { direction: 'in', kind: 'electricity', required: true },
      cement: { direction: 'out', kind: 'material', required: true },
      carbonDioxide: { direction: 'out', kind: 'material', required: true },
    },
    evaluate: cementKiln,
  },
  'lime-kiln': {
    kind: 'converter',
    ports: {
      limestone: { direction: 'in', kind: 'material', required: true },
      electricity: { direction: 'in', kind: 'electricity', required: true },
      lime: { direction: 'out', kind: 'material', required: true },
      carbonDioxide: { direction: 'out', kind: 'material', required: true },
    },
    evaluate: limeKiln,
  },
  'copper-ew': {
    kind: 'converter',
    ports: {
      pls: { direction: 'in', kind: 'material', required: true },
      electricity: { direction: 'in', kind: 'electricity', required: true },
      cathode: { direction: 'out', kind: 'material', required: true },
    },
    evaluate: copperEw,
  },
  'hydrogen-dri': {
    kind: 'converter',
    ports: {
      ironOre: { direction: 'in', kind: 'material', required: true }, hydrogen: { direction: 'in', kind: 'material', required: true }, electricity: { direction: 'in', kind: 'electricity', required: true },
      steel: { direction: 'out', kind: 'material', required: true }, water: { direction: 'out', kind: 'material', required: true },
    },
    evaluate: hydrogenDri,
  },
  'pellet-plant': {
    kind: 'converter',
    ports: {
      concentrate: { direction: 'in', kind: 'material', required: true }, electricity: { direction: 'in', kind: 'electricity', required: true },
      pellets: { direction: 'out', kind: 'material', required: true }, gangue: { direction: 'out', kind: 'material', required: true },
    },
    evaluate: pelletPlant,
  },
  'pe-polymerization': {
    kind: 'converter',
    ports: {
      ethylene: { direction: 'in', kind: 'material', required: true }, electricity: { direction: 'in', kind: 'electricity', required: true },
      polyethylene: { direction: 'out', kind: 'material', required: true }, purge: { direction: 'out', kind: 'material', required: true },
    },
    evaluate: pePolymerization,
  },
  'mtp': {
    kind: 'converter',
    ports: {
      methanol: { direction: 'in', kind: 'material', required: true }, electricity: { direction: 'in', kind: 'electricity', required: true },
      propylene: { direction: 'out', kind: 'material', required: true }, byproducts: { direction: 'out', kind: 'material', required: true },
      water: { direction: 'out', kind: 'material', required: true },
    },
    evaluate: methanolToPropylene,
  },
  'pp-polymerization': {
    kind: 'converter',
    ports: {
      propylene: { direction: 'in', kind: 'material', required: true }, electricity: { direction: 'in', kind: 'electricity', required: true },
      polypropylene: { direction: 'out', kind: 'material', required: true }, purge: { direction: 'out', kind: 'material', required: true },
    },
    evaluate: ppPolymerization,
  },
  'vcm-pvc': {
    kind: 'converter',
    ports: {
      ethylene: { direction: 'in', kind: 'material', required: true }, chlorine: { direction: 'in', kind: 'material', required: true }, oxygen: { direction: 'in', kind: 'material', required: true }, electricity: { direction: 'in', kind: 'electricity', required: true },
      pvc: { direction: 'out', kind: 'material', required: true }, water: { direction: 'out', kind: 'material', required: true }, carbonDioxide: { direction: 'out', kind: 'material', required: true }, chlorinatedWaste: { direction: 'out', kind: 'material', required: true },
    },
    evaluate: vcmPvc,
  },
  'ethylene-hydration': {
    kind: 'converter',
    ports: {
      ethylene: { direction: 'in', kind: 'material', required: true }, water: { direction: 'in', kind: 'material', required: true }, electricity: { direction: 'in', kind: 'electricity', required: true },
      ethanol: { direction: 'out', kind: 'material', required: true }, purge: { direction: 'out', kind: 'material', required: true },
    },
    evaluate: ethyleneHydration,
  },
  'meg-plant': {
    kind: 'converter',
    ports: {
      ethylene: { direction: 'in', kind: 'material', required: true }, oxygen: { direction: 'in', kind: 'material', required: true }, water: { direction: 'in', kind: 'material', required: true }, electricity: { direction: 'in', kind: 'electricity', required: true },
      meg: { direction: 'out', kind: 'material', required: true }, carbonDioxide: { direction: 'out', kind: 'material', required: true },
    },
    evaluate: megPlant,
  },
  'mta-px': {
    kind: 'converter',
    ports: {
      methanol: { direction: 'in', kind: 'material', required: true }, electricity: { direction: 'in', kind: 'electricity', required: true },
      paraxylene: { direction: 'out', kind: 'material', required: true }, lightGas: { direction: 'out', kind: 'material', required: true }, hydrogen: { direction: 'out', kind: 'material', required: true }, water: { direction: 'out', kind: 'material', required: true },
    },
    evaluate: methanolToParaxylene,
  },
  'pta-oxidation': {
    kind: 'converter',
    ports: {
      paraxylene: { direction: 'in', kind: 'material', required: true }, oxygen: { direction: 'in', kind: 'material', required: true }, electricity: { direction: 'in', kind: 'electricity', required: true },
      pta: { direction: 'out', kind: 'material', required: true }, water: { direction: 'out', kind: 'material', required: true }, carbonDioxide: { direction: 'out', kind: 'material', required: true },
    },
    evaluate: ptaOxidation,
  },
  'pet-polycondensation': {
    kind: 'converter',
    ports: {
      pta: { direction: 'in', kind: 'material', required: true }, meg: { direction: 'in', kind: 'material', required: true }, electricity: { direction: 'in', kind: 'electricity', required: true },
      pet: { direction: 'out', kind: 'material', required: true }, water: { direction: 'out', kind: 'material', required: true }, glycolLoss: { direction: 'out', kind: 'material', required: true },
    },
    evaluate: petPolycondensation,
  },
  'acetic-acid': {
    kind: 'converter',
    ports: {
      methanol: { direction: 'in', kind: 'material', required: true }, co2: { direction: 'in', kind: 'material', required: true }, hydrogen: { direction: 'in', kind: 'material', required: true }, electricity: { direction: 'in', kind: 'electricity', required: true },
      aceticAcid: { direction: 'out', kind: 'material', required: true }, water: { direction: 'out', kind: 'material', required: true }, carbonDioxide: { direction: 'out', kind: 'material', required: true }, purgeHydrogen: { direction: 'out', kind: 'material', required: true }, purge: { direction: 'out', kind: 'material', required: true },
    },
    evaluate: aceticAcid,
  },
  'vam': {
    kind: 'converter',
    ports: {
      ethylene: { direction: 'in', kind: 'material', required: true }, aceticAcid: { direction: 'in', kind: 'material', required: true }, oxygen: { direction: 'in', kind: 'material', required: true }, electricity: { direction: 'in', kind: 'electricity', required: true },
      vinylAcetate: { direction: 'out', kind: 'material', required: true }, water: { direction: 'out', kind: 'material', required: true }, carbonDioxide: { direction: 'out', kind: 'material', required: true },
    },
    evaluate: vinylAcetate,
  },
  'eva-film': {
    kind: 'converter',
    ports: {
      ethylene: { direction: 'in', kind: 'material', required: true }, vinylAcetate: { direction: 'in', kind: 'material', required: true }, electricity: { direction: 'in', kind: 'electricity', required: true },
      eva: { direction: 'out', kind: 'material', required: true }, purge: { direction: 'out', kind: 'material', required: true }, purgeVinylAcetate: { direction: 'out', kind: 'material', required: true },
    },
    evaluate: evaFilm,
  },
  'soda-ash-carbonation': {
    kind: 'converter',
    ports: {
      caustic: { direction: 'in', kind: 'material', required: true }, carbonDioxide: { direction: 'in', kind: 'material', required: true }, electricity: { direction: 'in', kind: 'electricity', required: true },
      sodaAsh: { direction: 'out', kind: 'material', required: true }, water: { direction: 'out', kind: 'material', required: true },
    },
    evaluate: sodaAshCarbonation,
  },
  'co2-carbon': {
    kind: 'converter',
    ports: {
      co2: { direction: 'in', kind: 'material', required: true }, electricity: { direction: 'in', kind: 'electricity', required: true },
      carbon: { direction: 'out', kind: 'material', required: true }, oxygen: { direction: 'out', kind: 'material', required: true },
    },
    evaluate: co2ToCarbon,
  },
  'magnesium-smelter': {
    kind: 'converter',
    ports: {
      magnesiumChloride: { direction: 'in', kind: 'material', required: true }, electricity: { direction: 'in', kind: 'electricity', required: true },
      magnesium: { direction: 'out', kind: 'material', required: true }, chlorine: { direction: 'out', kind: 'material', required: true },
    },
    evaluate: magnesiumElectrolysis,
  },
  'ticl4-chlorination': {
    kind: 'converter',
    ports: {
      rutile: { direction: 'in', kind: 'material', required: true }, chlorine: { direction: 'in', kind: 'material', required: true }, carbon: { direction: 'in', kind: 'material', required: true }, electricity: { direction: 'in', kind: 'electricity', required: true },
      titaniumTetrachloride: { direction: 'out', kind: 'material', required: true }, carbonDioxide: { direction: 'out', kind: 'material', required: true },
    },
    evaluate: ticl4Chlorination,
  },
  'titanium-kroll': {
    kind: 'converter',
    ports: {
      titaniumTetrachloride: { direction: 'in', kind: 'material', required: true }, magnesium: { direction: 'in', kind: 'material', required: true }, electricity: { direction: 'in', kind: 'electricity', required: true },
      titanium: { direction: 'out', kind: 'material', required: true }, magnesiumChloride: { direction: 'out', kind: 'material', required: true },
    },
    evaluate: titaniumKroll,
  },
  'iac-leach': {
    kind: 'converter',
    ports: {
      clay: { direction: 'in', kind: 'material', required: true },
      lixiviant: { direction: 'in', kind: 'material', required: true },
      electricity: { direction: 'in', kind: 'electricity', required: true },
      ndpr: { direction: 'out', kind: 'material', required: true },
      otherReo: { direction: 'out', kind: 'material', required: true },
      residue: { direction: 'out', kind: 'material', required: true },
      liquor: { direction: 'out', kind: 'material', required: true },
    },
    evaluate: iacLeach,
  },
  'ree-chromatography': {
    kind: 'converter',
    ports: {
      concentrate: { direction: 'in', kind: 'material', required: true },
      electricity: { direction: 'in', kind: 'electricity', required: true },
      ndpr: { direction: 'out', kind: 'material', required: true },
      dytb: { direction: 'out', kind: 'material', required: true },
      lightReo: { direction: 'out', kind: 'material', required: true },
      raffinate: { direction: 'out', kind: 'material', required: true },
    },
    evaluate: reeChromatography,
  },
  'ree-sx': {
    kind: 'converter',
    ports: {
      concentrate: { direction: 'in', kind: 'material', required: true },
      electricity: { direction: 'in', kind: 'electricity', required: true },
      ndpr: { direction: 'out', kind: 'material', required: true },
      dytb: { direction: 'out', kind: 'material', required: true },
      lightReo: { direction: 'out', kind: 'material', required: true },
      raffinate: { direction: 'out', kind: 'material', required: true },
    },
    evaluate: reeSx,
  },
  bioforge: {
    kind: 'converter',
    ports: {
      dextrose: { direction: 'in', kind: 'material', required: true },
      oxygen: { direction: 'in', kind: 'material', required: true },
      water: { direction: 'in', kind: 'material', required: true },
      electricity: { direction: 'in', kind: 'electricity', required: true },
      gluconic: { direction: 'out', kind: 'material', required: true },
      hydrogenPeroxide: { direction: 'out', kind: 'material', required: true },
    },
    evaluate: bioforge,
  },
};

const UNITS = Object.freeze(Object.fromEntries(Object.entries(UNIT_DEFS).map(([id, def]) => [id,
  def.kind === 'converter' && def.evaluate ? { ...def, evaluate: withOutletConditions(id, def.evaluate) } : def])));

return {
  UNITS,
  OUTLET_CONDITIONS,
  resolveLiquidPumpSec,
  resolveGasBlowerSec,
  pumpPartLoad,
  flowWithinShapedSec,
};
});
