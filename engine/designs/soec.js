// Solid-oxide steam electrolyzer on methanator steam, built from first principles.
//
// Unit `soec` in the `soec-sabatier` recipe: a solid-oxide stack at ~800 °C whose steam is raised by the
// Sabatier reactor's reaction heat (cases/soec-sabatier.js). Near the thermoneutral voltage (1.285 V for
// steam) the cell takes part of the splitting energy as that steam, so it needs ~35 kWh of electricity
// per kg H₂ where an alkaline or PEM stack needs ~50.
//
// What decides its cost:
//   • kWh per kg: the cell runs at the thermoneutral voltage, or below it with the gap made up by electric
//     heat at stack temperature; plus rectification, blowers and heaters, the steam the methanator cannot
//     raise (steam utilization below 100%), and hot standby when it follows the sun.
//   • $ per kW: cells, interconnects, seals and the hot box from a bill of materials at commodity prices
//     times manufacturing factors, plus recuperators, heaters, power electronics and install. Area per kW
//     follows the current density, which the cell's area-specific resistance (ASR) limits.
//   • Stack life: degradation sets how often the stacks are replaced; replacements are capitalized.
//   • Operating mode: today's stacks run baseload (thermal cycling cracks cells), so the simulator firms
//     them with batteries; the lean design holds the stacks hot overnight on a small heater (hot standby)
//     and follows the sun with the Sabatier reactor.
//
// Screening estimate; every assumption is in DEFAULTS. Commodity prices come from data/bom.js; the cell
// ceramics are in DEFAULTS.extraCommodities.
(function exposeSoecDesign(root, factory) {
  const api = factory(typeof require === 'function' ? require('../../data/bom.js') : root.FoundryBom);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else (root.FoundryDesigns = root.FoundryDesigns || {})[api.id] = api;
})(globalThis, Bom => {
  const F = 96485.33212; // C/mol
  const M_H2 = 2.01588; // g/mol
  const KWH_PER_KG_PER_V = (2 * F) / M_H2 / 3600; // 26.59 kWh per kg H₂ per volt of cell voltage
  const V_TN = 1.285; // thermoneutral voltage, steam electrolysis at ~800 °C (ΔH ≈ 248 kJ/mol)
  // Methanation heat per kg H₂ it consumes: 165 kJ/mol CH₄ over 4 mol H₂ → 5.69 kWh/kg H₂ (the recipe's steam).
  const METHANATOR_STEAM_KWH_PER_KG_H2 = 2.86 / (4 * M_H2 / 16.04246);
  const EVAPORATION_KWH_PER_KG_H2 = (18.01528 / M_H2) * (2257 + 4.18 * 75) / 3600; // 25 → 100 °C, then boil

  // Recipe basis: the TEA soec pack ($2,500/kW installed, 39 kWh/kg AC with external steam).
  const RECIPE = Object.freeze({ soec: Object.freeze({ usdPerKgDay: 4060, kWhPerKg: 39, pathwayId: 'soec-sabatier' }) });

  const DEFAULTS = Object.freeze({
    operation: 'sun-following', // 'sun-following' (hot standby overnight) | 'baseload'
    stackC: 800,
    ocvV: 0.95, // Nernst at ~800 °C, ~50% steam / 50% H₂ mean along the cell
    asrOhmCm2: 0.15, // area-specific resistance: state-of-the-art Ni-YSZ / YSZ / LSC-GDC cells at 800 °C
    maxCurrentDensity: 1.5, // A/cm²: delamination and Ni migration limit, not the voltage
    faradaicEfficiency: 0.99,
    steamUtilization: 0.9, // overall, with hot cathode-gas recycle (per pass ~0.6)
    coupling: 'dc-dc', // 'dc-dc' | 'rectifier'
    couplings: Object.freeze({
      'dc-dc': Object.freeze({ label: 'MPPT DC-DC converter from PV', usdPerKW: 40, loss: 0.02 }),
      rectifier: Object.freeze({ label: 'Grid-style AC rectifier (transformer + thyristors)', usdPerKW: 120, loss: 0.04 }),
    }),
    auxKWhPerKgH2: 0.8, // sweep and recycle blowers, controls
    degradationPctPerKh: 0.3, // voltage rise at constant current
    endOfLifeRisePct: 10, // replace the stack after this voltage rise (~20,000 h at 0.5%/kh, Topsoe-class warranty order)
    standbyWPerKW: 15, // heat to hold a stack at ~700 °C overnight, per kW of stack (hot box losses)
    offHoursPerDay: 16,
    nameplateFactor: 3.4, // the simulator's sun-following oversizing (engine solar design), for standby per kg
    minTurndown: 0.3,
    turndownModules: 4,
    // Cell and stack build per m² of active cell.
    cell: Object.freeze({
      supportUm: 300, supportPorosity: 0.35, supportNiFrac: 0.45, // Ni-YSZ fuel-electrode support
      electrolyteUm: 8,
      airElectrodeUm: 30, // LSC / LSCF with a GDC barrier
      interconnectMm: 0.3, // coated ferritic stainless (Crofer-type), one per cell
      sealKgPerM2: 0.1, // glass-ceramic
      frameFactor: 1.4, // interconnect area ÷ active area
    }),
    hotBox: Object.freeze({ alloyKgPerKW: 0.6, insulationKgPerKW: 1.2, steelKgPerKW: 1.5 }), // manifolds, can, frame
    recuperators: Object.freeze({ alloyKgPerKW: 0.8, stainlessKgPerKW: 0.6 }), // steam / H₂ and air / O₂ high-temperature exchangers
    heaterUsdPerKW: 30, // electric trim and start-up heaters, per kW of stack
    steamGeneratorUsdPerKW: 15, // kettle boiler on the methanator's coolant, per kW of stack
    concreteKgPerKW: 10,
    extraCommodities: Object.freeze({
      zirconia: 4, // ZrO₂ / YSZ powder, commodity grade (zircon-derived ~$3–5/kg)
      perovskite: 12, // La–Sr–Co oxide raw materials (La₂O₃ ~$1, SrCO₃ ~$1, Co ~$33/kg)
      'glass-ceramic': 3,
      'ferritic-stainless': 3, // Crofer-type 22% Cr ferritic sheet
      'nickel-alloy': 18, // alloy 800H / 625 for > 650 °C exchangers
    }),
    manufacturing: Object.freeze({
      cells: 8, // tape casting, screen printing, co-sintering at volume
      interconnects: 3, // stamping + spinel coating
      seals: 4,
      hotBox: 3,
      recuperators: 3,
      civil: 1.5,
    }),
    labourUsdPerHour: 40,
    assemblyHoursPerKW: 0.3, // stacking, conditioning, hot-box integration
    installFactor: 1.2,
    lifeYears: 25,
    discountRate: 0.08,
    fullLoadHoursPerYear: 2600, // sun-following; baseload is 8000
  });

  const PRESETS = Object.freeze({
    today: Object.freeze({
      label: 'Today: baseload SOEC (Topsoe / Sunfire class), rectifier-fed',
      params: Object.freeze({
        operation: 'baseload',
        asrOhmCm2: 0.3,
        maxCurrentDensity: 0.8,
        steamUtilization: 0.75,
        coupling: 'rectifier',
        auxKWhPerKgH2: 1.5,
        degradationPctPerKh: 0.5,
        cell: { supportUm: 400, interconnectMm: 0.5 },
        hotBox: { alloyKgPerKW: 1.5, insulationKgPerKW: 3, steelKgPerKW: 4 },
        recuperators: { alloyKgPerKW: 2, stainlessKgPerKW: 1.5 },
        heaterUsdPerKW: 60,
        steamGeneratorUsdPerKW: 40,
        concreteKgPerKW: 25,
        manufacturing: { cells: 60, interconnects: 12, seals: 15, hotBox: 8, recuperators: 6, civil: 2.5 },
        assemblyHoursPerKW: 4,
        installFactor: 1.6,
        fullLoadHoursPerYear: 8000,
      }),
    }),
    lean: Object.freeze({
      label: 'Lean: sun-following on hot standby, thin cells at 1.5 A/cm², DC-DC from PV',
      params: Object.freeze({}),
    }),
  });

  function merge(params = {}) {
    const p = { ...DEFAULTS, ...params };
    for (const key of ['couplings', 'cell', 'hotBox', 'recuperators', 'extraCommodities', 'manufacturing']) p[key] = { ...DEFAULTS[key], ...(params[key] || {}) };
    return p;
  }
  function price(material, p) {
    if (Bom.COMMODITIES[material]) return Bom.COMMODITIES[material].usdPerKg;
    if (p.extraCommodities[material] != null) return p.extraCommodities[material];
    throw new Error(`unknown material: ${material}`);
  }
  // Share of daily output lost below the modules' minimum load on a clear-day sine profile.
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

  // The operating point: as close to thermoneutral as the current-density limit allows.
  function operatingPoint(p) {
    const jTn = (V_TN - p.ocvV) / p.asrOhmCm2;
    const j = Math.min(jTn, p.maxCurrentDensity);
    return { j, V: p.ocvV + p.asrOhmCm2 * j, jThermoneutral: jTn };
  }

  function design(params = {}) {
    const p = merge(params);
    const flexible = p.operation !== 'baseload';
    const { j, V, jThermoneutral } = operatingPoint(p);
    const coupling = p.couplings[p.coupling] || p.couplings['dc-dc'];
    // Electricity per kg H₂. Below thermoneutral the reaction draws heat at stack temperature, made up
    // electrically; above it the surplus heats the incoming steam.
    const cellKWh = KWH_PER_KG_PER_V * V / p.faradaicEfficiency;
    const tnKWh = KWH_PER_KG_PER_V * V_TN / p.faradaicEfficiency;
    const stackHeatKWh = Math.max(0, tnKWh - cellKWh);
    const dcKWh = cellKWh + stackHeatKWh;
    const rectificationKWh = dcKWh * coupling.loss / (1 - coupling.loss);
    // Steam raising: the methanator gives the evaporation of the water reacted; what passes unreacted is
    // condensed and reboiled, and that part (and anything beyond the methanator's heat) is electric.
    const steamNeedKWh = EVAPORATION_KWH_PER_KG_H2 / p.steamUtilization;
    const steamDeficitKWh = Math.max(0, steamNeedKWh - METHANATOR_STEAM_KWH_PER_KG_H2);
    const kgPerDayPerKW = 24 / (dcKWh + rectificationKWh); // per kW of stack + electronics at nameplate
    const standbyKWh = flexible ? (p.standbyWPerKW / 1000) * p.offHoursPerDay * p.nameplateFactor / kgPerDayPerKW : 0;
    const kWhParts = { cell: cellKWh, stackHeat: stackHeatKWh, rectification: rectificationKWh, steamDeficit: steamDeficitKWh, aux: p.auxKWhPerKgH2, standby: standbyKWh };
    const kWhPerKg = Object.values(kWhParts).reduce((s, x) => s + x, 0);

    // Hardware per kW of stack.
    const activeM2PerKW = 0.1 / (V * j); // 1 kW = V · j · 1e4 W/m² × area
    const c = p.cell;
    const bom = [];
    const add = (part, material, kg, manufacturing, note) => {
      const usdMaterials = kg * price(material, p);
      bom.push({ part, material, kg, usdMaterials, manufacturing, usd: usdMaterials * manufacturing, note });
    };
    const bought = (part, usd, note) => bom.push({ part, material: null, kg: null, usdMaterials: 0, manufacturing: null, usd, note });
    const supportKgPerM2 = (c.supportUm / 1e6) * (1 - c.supportPorosity) * 6900; // Ni–YSZ cermet ~6,900 kg/m³
    add('Cell support, nickel (Ni–YSZ)', 'nickel', activeM2PerKW * supportKgPerM2 * c.supportNiFrac, p.manufacturing.cells, `${c.supportUm} µm support, ${Math.round(c.supportPorosity * 100)}% porous`);
    add('Cell support and electrolyte, YSZ', 'zirconia', activeM2PerKW * (supportKgPerM2 * (1 - c.supportNiFrac) + (c.electrolyteUm / 1e6) * 6000), p.manufacturing.cells, `${c.electrolyteUm} µm electrolyte`);
    add('Air electrode (LSC / LSCF, GDC barrier)', 'perovskite', activeM2PerKW * (c.airElectrodeUm / 1e6) * 6300 * 0.7, p.manufacturing.cells, `${c.airElectrodeUm} µm`);
    add('Interconnects (coated ferritic stainless)', 'ferritic-stainless', activeM2PerKW * c.frameFactor * (c.interconnectMm / 1000) * 7700, p.manufacturing.interconnects, `${c.interconnectMm} mm, ${c.frameFactor}× active area`);
    add('Seals (glass-ceramic)', 'glass-ceramic', activeM2PerKW * c.frameFactor * c.sealKgPerM2, p.manufacturing.seals, '');
    add('Hot-box manifolds (high-temperature alloy)', 'nickel-alloy', p.hotBox.alloyKgPerKW, p.manufacturing.hotBox, 'gas manifolds and can at ~800 °C');
    add('Hot-box insulation', 'refractory', p.hotBox.insulationKgPerKW, p.manufacturing.hotBox, 'microporous / ceramic fibre');
    add('Hot-box frame and enclosure', 'steel', p.hotBox.steelKgPerKW, p.manufacturing.hotBox, '');
    add('Recuperators, high-temperature alloy', 'nickel-alloy', p.recuperators.alloyKgPerKW, p.manufacturing.recuperators, 'steam / H₂ and air / O₂ above 650 °C');
    add('Recuperators, stainless', 'stainless-steel', p.recuperators.stainlessKgPerKW, p.manufacturing.recuperators, 'below 650 °C');
    add('Foundations', 'concrete', p.concreteKgPerKW, p.manufacturing.civil, '');
    bought('Power electronics', coupling.usdPerKW, coupling.label);
    bought('Electric heaters (trim, start-up, standby)', p.heaterUsdPerKW, '');
    bought('Steam generator on the methanator coolant', p.steamGeneratorUsdPerKW, `${EVAPORATION_KWH_PER_KG_H2.toFixed(2)} kWh/kg H₂ evaporation`);
    bought('Assembly and conditioning labour', p.labourUsdPerHour * p.assemblyHoursPerKW, `${p.assemblyHoursPerKW} h/kW`);
    const manufacturedUsdPerKW = bom.reduce((s, x) => s + x.usd, 0);
    const installedUsdPerKW = manufacturedUsdPerKW * p.installFactor;
    bom.push({ part: `Install (× ${p.installFactor})`, material: null, kg: null, usdMaterials: 0, manufacturing: null, usd: installedUsdPerKW - manufacturedUsdPerKW, note: 'site works, piping, controls, commissioning' });
    const materialsUsdPerKW = bom.reduce((s, x) => s + x.usdMaterials, 0);

    // Stack replacements: the cell-and-interconnect share, each time the voltage has risen to end of life.
    const stackLifeHours = p.endOfLifeRisePct / p.degradationPctPerKh * 1000;
    const stackLifeYears = stackLifeHours / p.fullLoadHoursPerYear;
    const stackShare = bom.filter(x => /^Cell|^Air electrode|^Interconnects|^Seals/.test(x.part)).reduce((s, x) => s + x.usd, 0) * p.installFactor;
    let replacementPv = 0;
    for (let t = stackLifeYears; t < p.lifeYears - 1e-9; t += stackLifeYears) replacementPv += (1 + p.discountRate) ** -t;
    const replacementUsdPerKW = stackShare * replacementPv;

    const kWPerKgDay = 1 / kgPerDayPerKW;
    const installedUsdPerKgDay = installedUsdPerKW * kWPerKgDay;
    const capexUsdPerKgDay = (installedUsdPerKW + replacementUsdPerKW) * kWPerKgDay;
    const materialsUsdPerKgDay = materialsUsdPerKW * kWPerKgDay;
    const lostShare = flexible ? turndownLoss(p.minTurndown, p.turndownModules) : 0;
    const fmt = (v, d = 0) => v.toLocaleString('en-US', { maximumFractionDigits: d, minimumFractionDigits: d });
    return {
      params: p,
      unit: 'soec',
      product: 'hydrogen',
      basis: 'per kW',
      flexible,
      currentDensityAPerCm2: j,
      cellVoltage: V,
      thermoneutralCurrentDensity: jThermoneutral,
      kWhParts,
      kWhPerKg,
      steam: { needKWhPerKg: steamNeedKWh, methanatorKWhPerKg: METHANATOR_STEAM_KWH_PER_KG_H2, deficitKWhPerKg: steamDeficitKWh },
      activeM2PerKW,
      bom,
      installedUsdPerKW,
      materialsUsdPerKW,
      idiotIndex: installedUsdPerKW / materialsUsdPerKW,
      stackLifeHours,
      stackLifeYears,
      replacementUsdPerKW,
      installedUsdPerKgDay,
      capexUsdPerKgDay,
      materialsUsdPerKgDay,
      turndown: { minTurndown: p.minTurndown, modules: p.turndownModules, lostShare },
      recipe: RECIPE.soec,
      vsRecipe: {
        capexFactor: capexUsdPerKgDay / RECIPE.soec.usdPerKgDay,
        energyFactor: kWhPerKg / RECIPE.soec.kWhPerKg,
        materialsFactor: materialsUsdPerKgDay / RECIPE.soec.usdPerKgDay,
      },
      kpis: [
        { label: 'Installed per kW', value: `$${fmt(installedUsdPerKW)}/kW`, sub: `+ $${fmt(replacementUsdPerKW)}/kW stack replacements (PV); materials $${fmt(materialsUsdPerKW, 1)}/kW` },
        { label: 'Cell', value: `${V.toFixed(3)} V at ${j.toFixed(2)} A/cm²`, sub: `thermoneutral ${V_TN} V would need ${jThermoneutral.toFixed(2)} A/cm² at ASR ${p.asrOhmCm2} Ω·cm²` },
        { label: 'Energy', value: `${kWhPerKg.toFixed(1)} kWh/kg H₂`, sub: `cell ${cellKWh.toFixed(1)} + stack heat ${stackHeatKWh.toFixed(1)} + steam ${steamDeficitKWh.toFixed(2)} + standby ${standbyKWh.toFixed(2)}; recipe ${RECIPE.soec.kWhPerKg}` },
        { label: 'Stack life', value: `${fmt(stackLifeHours)} h`, sub: `${stackLifeYears.toFixed(1)} years at ${fmt(p.fullLoadHoursPerYear)} h/yr` },
      ],
    };
  }

  // Stacks are numbered up per kW, so $ per kg/day does not depend on plant size (scaleExponent 1).
  function simulatorOverride(params = {}) {
    const d = design(params);
    return { soec: {
      capexFactor: d.vsRecipe.capexFactor, energyFactor: d.vsRecipe.energyFactor, materialsFactor: d.vsRecipe.materialsFactor,
      flexible: d.flexible, refMultiple: 1, scaleExponent: 1,
      // The recipe pack's variable O&M is its stack replacements, which the design capitalizes.
      variableOmFactor: 0,
    } };
  }

  function sweep(params, key, values) {
    return values.map(v => {
      const d = design({ ...params, [key]: v });
      return { [key]: v, installedUsdPerKW: d.installedUsdPerKW, kWhPerKg: d.kWhPerKg, capexUsdPerKgDay: d.capexUsdPerKgDay, currentDensityAPerCm2: d.currentDensityAPerCm2 };
    });
  }

  const CONTROLS = Object.freeze([
    { key: 'operation', label: 'Operation', options: [['sun-following', 'Sun-following (hot standby overnight)'], ['baseload', 'Baseload (firmed by batteries)']] },
    { key: 'asrOhmCm2', label: 'Cell ASR', unit: 'Ω·cm²', min: 0.08, max: 0.6, step: 0.01, hint: 'lower = more current at the thermoneutral voltage' },
    { key: 'maxCurrentDensity', label: 'Current-density limit', unit: 'A/cm²', min: 0.3, max: 3, step: 0.05 },
    { key: 'steamUtilization', label: 'Steam utilization', unit: '', min: 0.5, max: 0.98, step: 0.01, hint: 'with hot cathode recycle' },
    { key: 'degradationPctPerKh', label: 'Degradation', unit: '%/1,000 h', min: 0.1, max: 2, step: 0.05 },
    { key: 'standbyWPerKW', label: 'Hot standby heat', unit: 'W/kW', min: 0, max: 60, step: 1 },
    { key: 'installFactor', label: 'Install factor', unit: '×', min: 1, max: 2, step: 0.05 },
  ]);

  return {
    id: 'soec',
    name: 'Solid-oxide electrolyzer on methanator steam',
    summary: 'Solid-oxide steam electrolysis near the thermoneutral voltage, its steam raised by the Sabatier reactor\'s heat, held hot overnight so it follows the sun; priced from its cell, hot box and recuperators.',
    units: ['soec'],
    product: 'methane',
    RECIPE,
    DEFAULTS,
    PRESETS,
    CONTROLS,
    V_TN,
    operatingPoint,
    design,
    simulatorOverride,
    sweep,
  };
});
