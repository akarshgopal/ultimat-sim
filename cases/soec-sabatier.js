// Heat-integrated e-methane: solid-oxide steam electrolysis (SOEC) + Sabatier, DAC CO₂, SWRO water.
//
// The Sabatier reaction (CO₂ + 4 H₂ → CH₄ + 2 H₂O) releases 165 kJ per mol of CH₄, 2.86 kWh per kg,
// at ~250–350 °C. A low-temperature electrolyzer can only reject that heat. A solid-oxide stack can use
// it: near its thermoneutral voltage it takes part of the splitting energy as steam, so the methanator's
// heat raises the stack's steam (evaporating ~8.9 kg of water per kg H₂, ~5.6 kWh, which is what the
// methanator gives per kg of the H₂ it consumes) and the stack's electricity falls from ~52 to ~39 kWh
// per kg H₂. Built directly at 1 t/day of methane (every unit at its duty).
const tea = require('../data/tea-screening.js');
const { projectEconomics, scaleMaterial, gasFromCo2Ppm } = require('./_shared.js');
const { SUBSTANCES } = require('../engine/model');

const M = id => SUBSTANCES[id].molarMassG;
const H2_KG_PER_KG_CH4 = 4 * M('H2') / M('CH4');
const CO2_KG_PER_KG_CH4 = M('CO2') / M('CH4');
const H2O_KG_PER_KG_H2 = M('H2O') / M('H2');

const DEFAULT_PARAMS = {
  dac: { captureFraction: 0.9, electricityKWhPerKgCO2: 0.5, heatKWhPerKgCO2: 1.5, minHeatT_C: 80 },
  swro: { recovery: 0.45, secKWhPerM3: 3.1, feedDensityKgM3: 1000, productDensityKgM3: 1000, ionRejection: 1 },
  // Electricity with external steam (Topsoe demo: core < 36 kWh/kg; + power electronics and BoP).
  // Steam heat: what the methanator gives per kg of H₂ it consumes (2.86 kWh/kg CH₄ ÷ 0.503 kg H₂).
  soec: { secKWhPerKgH2: 39, steamHeatKWhPerKgH2: 2.86 / (4 * 2.01588 / 16.04246), minSteamHeatT_C: 150 },
  sabatier: { electricityKWhPerKgCH4: 1, heatKWhPerKgCH4: 2.86, wasteHeatT_C: 250 },
};

function createSoecSabatierCase(overrides = {}) {
  const params = Object.fromEntries(Object.entries(DEFAULT_PARAMS).map(([k, v]) => [k, { ...v, ...(overrides.params?.[k] || {}) }]));
  const ch4 = overrides.methaneKgPerDay ?? 1000;
  const h2 = ch4 * H2_KG_PER_KG_CH4;
  const co2 = ch4 * CO2_KG_PER_KG_CH4;
  const waterKg = h2 * H2O_KG_PER_KG_H2;
  const roM3 = waterKg / 1000;
  const seawaterM3 = roM3 / params.swro.recovery;
  const air = gasFromCo2Ppm(428, 0.2115);
  const airMassFrac = air.mol.CO2 * M('CO2') / 1000 / Object.entries(air.mol).reduce((t, [id, mol]) => t + mol * M(id) / 1000, 0);
  const airKg = co2 / params.dac.captureFraction / airMassFrac;
  const airNm3 = airKg * (Object.values(air.mol).reduce((t, m) => t + m, 0) * 22.414 / 1000) / Object.entries(air.mol).reduce((t, [id, mol]) => t + mol * M(id) / 1000, 0);
  const steamKWh = h2 * params.soec.steamHeatKWhPerKgH2;
  const electricityKWh = airNm3 * 0.001 + seawaterM3 * 0.4 + co2 * params.dac.electricityKWhPerKgCO2
    + roM3 * params.swro.secKWhPerM3 + h2 * params.soec.secKWhPerKgH2 + ch4 * params.sabatier.electricityKWhPerKgCH4;
  const dacHeatKWh = co2 * params.dac.heatKWhPerKgCO2;
  const seawater = scaleMaterial({ kind: 'material', mol: { H2O: 967.858127 * 1000 / 18.01528, 'Na+': 550, 'Cl-': 550 }, phase: 'liquid', T_C: 25, P_bar: 1 }, seawaterM3 * 1000);

  return {
    economics: projectEconomics(),
    graph: {
      nodes: [
        { id: 'air', unit: 'material-source', params: { stream: scaleMaterial(air, airKg) }, economics: { unitCost: 0 } },
        { id: 'air-blower', unit: 'gas-blower', capacity: airNm3, params: { blowerKWhPerNm3: 0.001 }, economics: tea.bindCapexPack('gas-blower', { capacity: airNm3 }) },
        { id: 'seawater', unit: 'material-source', params: { stream: seawater }, economics: { ...tea.bindCost('seawater'), unitCost: 0.001 } },
        { id: 'seawater-pump', unit: 'intake-pump', capacity: seawaterM3, params: { pumpKWhPerM3: 0.4, densityKgM3: 1000 }, economics: tea.bindCapexPack('intake-pump', { capacity: seawaterM3 }) },
        { id: 'electricity', unit: 'electricity-source', params: { stream: { kind: 'electricity', kWh: electricityKWh } }, economics: { unitCost: 0.03, quality: 'screening', note: 'Industrial power screening $0.03/kWh; not a PPA.', evidence: tea.costs.power.evidence } },
        { id: 'heat', unit: 'heat-source', params: { stream: { kind: 'heat', kWh: dacHeatKWh, T_C: 100 } }, economics: { unitCost: 0.01 } },
        { id: 'consumables', unit: 'consumable-source', params: { stream: { kind: 'consumable', amount: co2 * 0.02, unit: 'kg/day', label: 'Sorbent makeup' } }, economics: { unitCost: 2 } },
        { id: 'dac', unit: 'dac', capacity: co2, params: params.dac, economics: tea.bindCapexPack('dac', { capacity: co2 }) },
        { id: 'swro', unit: 'swro', capacity: roM3, params: params.swro, economics: tea.bindCapexPack('swro', { capacity: roM3 }) },
        { id: 'electrical-bus', unit: 'electrical-bus' },
        { id: 'soec', unit: 'soec', capacity: h2, params: params.soec, economics: tea.bindCapexPack('soec', { capacity: h2 }) },
        { id: 'sabatier', unit: 'sabatier', capacity: ch4, params: params.sabatier, economics: tea.bindCapexPack('sabatier', { capacity: ch4 }) },
        { id: 'depleted-air', unit: 'material-sink', economics: { disposition: 'vent' } },
        { id: 'waste-heat', unit: 'heat-sink', economics: { disposition: 'vent' } },
        { id: 'brine', unit: 'material-sink', economics: { disposition: 'vent' } },
        { id: 'oxygen', unit: 'material-sink', economics: { disposition: 'vent' } },
        { id: 'water-reject', unit: 'material-sink', economics: { disposition: 'disposal', disposalCost: 0.001 } },
        { id: 'methane', unit: 'material-sink', economics: tea.bindSale('methane') },
        { id: 'sabatier-water', unit: 'material-sink', economics: tea.bindSale('water') },
      ],
      edges: [
        { from: { node: 'air', port: 'out' }, to: { node: 'air-blower', port: 'in' } },
        { from: { node: 'air-blower', port: 'out' }, to: { node: 'dac', port: 'air' } },
        { from: { node: 'heat', port: 'out' }, to: { node: 'dac', port: 'heat' } },
        { from: { node: 'consumables', port: 'out' }, to: { node: 'dac', port: 'consumables' } },
        { from: { node: 'seawater', port: 'out' }, to: { node: 'seawater-pump', port: 'in' } },
        { from: { node: 'seawater-pump', port: 'out' }, to: { node: 'swro', port: 'feed' } },
        { from: { node: 'electricity', port: 'out' }, to: { node: 'electrical-bus', port: 'in' } },
        ...['air-blower', 'seawater-pump', 'dac', 'swro', 'soec', 'sabatier'].map(node => ({ from: { node: 'electrical-bus', port: 'out' }, to: { node, port: 'electricity' } })),
        { from: { node: 'dac', port: 'capturedCo2' }, to: { node: 'sabatier', port: 'co2' } },
        { from: { node: 'dac', port: 'depletedAir' }, to: { node: 'depleted-air', port: 'in' } },
        { from: { node: 'dac', port: 'wasteHeat' }, to: { node: 'waste-heat', port: 'in' } },
        { from: { node: 'swro', port: 'product' }, to: { node: 'soec', port: 'water' } },
        { from: { node: 'swro', port: 'brine' }, to: { node: 'brine', port: 'in' } },
        { from: { node: 'soec', port: 'hydrogen' }, to: { node: 'sabatier', port: 'hydrogen' } },
        { from: { node: 'soec', port: 'oxygen' }, to: { node: 'oxygen', port: 'in' } },
        { from: { node: 'soec', port: 'waterReject' }, to: { node: 'water-reject', port: 'in' } },
        // The methanator's reaction heat raises the stack's steam (closed by the recycle solve).
        {
          from: { node: 'sabatier', port: 'wasteHeat' }, to: { node: 'soec', port: 'heat' }, recycle: true,
          label: 'Methanator heat to SOEC steam', initialStream: { kind: 'heat', kWh: steamKWh, T_C: params.sabatier.wasteHeatT_C },
        },
        { from: { node: 'sabatier', port: 'methane' }, to: { node: 'methane', port: 'in' } },
        { from: { node: 'sabatier', port: 'water' }, to: { node: 'sabatier-water', port: 'in' } },
      ],
    },
    operation: {
      setpoints: { 'air-blower': airNm3, 'seawater-pump': seawaterM3, dac: co2, swro: roM3, soec: h2, sabatier: ch4 },
      priorities: { 'electrical-bus': ['air-blower', 'seawater-pump', 'dac', 'swro', 'soec', 'sabatier'] },
    },
  };
}

module.exports = { createSoecSabatierCase };
