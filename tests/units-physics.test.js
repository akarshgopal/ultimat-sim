// Table-driven physics check for the catalog converter units: each reaction
// closes its element (and mass) balance, draws its declared SEC, and rejects
// feeds carrying substances the reaction does not use.
const assert = require('node:assert/strict');
const test = require('node:test');

const { SUBSTANCES, elementAmounts, streamMassKg } = require('../engine/model');
const { UNITS } = require('../engine/units');
const clay = require('../data/ionic-clay-longnan.js');

function material(substance, mol, phase = 'solid') {
  return { kind: 'material', mol: { [substance]: mol }, phase, T_C: 25, P_bar: 1 };
}

function clayInlet(kg) {
  const reoKg = kg * clay.gradeKgReoPerKgClay;
  const mol = {};
  for (const oxide of clay.listedOxides) {
    mol[oxide] = reoKg * clay.renormalizedFractions[oxide] * 1000 / SUBSTANCES[oxide].molarMassG;
  }
  mol.Al2Si2O5OH4 = (kg - reoKg) * 1000 / SUBSTANCES.Al2Si2O5OH4.molarMassG;
  return { kind: 'material', mol, phase: 'solid', T_C: 25, P_bar: 1 };
}

function concentrate(kg) {
  return { kind: 'material', mol: clay.concentrateMolForKg(kg), phase: 'solid', T_C: 25, P_bar: 1 };
}

const POWER = { kind: 'electricity', kWh: 1e6 };

// unit, product outlet port, kWh per kg of activity, generous inlets, and the
// inlet port to contaminate for the extra-substance rejection check.
// Units whose feeds or products are lumped pseudo-substances (bauxite, BOM
// glass/EVA, clinker) cannot close elements; for those `recipe` pins the
// kg per kg of product on every listed port instead.
// `reject: false` marks units that pass foreign substances (gangue) through to a residue outlet.
const CASES = [
  { unit: 'mg-si', product: 'silicon', sec: 12, inlets: { quartz: material('SiO2', 1e4), carbon: material('C', 2e4) } },
  { unit: 'polysilicon', product: 'polysilicon', sec: 65, inlets: { silicon: material('Si', 1e4) } },
  {
    unit: 'bayer-alumina', product: 'alumina', sec: 3.5, reject: 'bauxite',
    recipe: { bauxite: 2, caustic: 0.08, alumina: 1, redMud: 1 },
    inlets: { bauxite: material('Bauxite', 1e4), caustic: material('NaOH', 1e4, 'liquid') },
  },
  { unit: 'aluminium-smelter', product: 'aluminium', sec: 14, inlets: { alumina: material('Al2O3', 1e4), carbon: material('C', 1e4) } },
  {
    unit: 'pv-module', product: 'module', sec: 0.05, reject: 'silver',
    recipe: { polysilicon: 0.0273, silver: 0.0003, glass: 0.6745, eva: 0.0669, aluminium: 0.1273, module: 1 },
    inlets: {
      polysilicon: material('Si', 1e4), silver: material('Ag', 1e4), glass: material('FloatGlass', 1e4),
      eva: material('EVA', 1e4), aluminium: material('Al', 1e4),
    },
  },
  { unit: 'hydrogen-dri', product: 'steel', sec: 0.7, inlets: { ironOre: material('Fe2O3', 2e3), hydrogen: material('H2', 5e3, 'gas') } },
  {
    unit: 'pellet-plant', product: 'pellets', sec: 0.14, reject: false,
    inlets: { concentrate: { kind: 'material', mol: { Fe2O3: 2e3, SiO2: 1e3 }, phase: 'solid', T_C: 25, P_bar: 1 } },
  },
  { unit: 'titanium-kroll', product: 'titanium', sec: 8, inlets: { titaniumTetrachloride: material('TiCl4', 2e3, 'liquid'), magnesium: material('Mg', 5e3) } },
  { unit: 'soda-ash-carbonation', product: 'sodaAsh', sec: 0.4, inlets: { caustic: material('NaOH', 1e3, 'liquid'), carbonDioxide: material('CO2', 1e3, 'gas') } },
  { unit: 'co2-carbon', product: 'carbon', sec: 18.5, inlets: { co2: material('CO2', 2e3, 'gas') } },
  { unit: 'pe-polymerization', product: 'polyethylene', sec: 0.6, inlets: { ethylene: material('C2H4', 5e4, 'gas') } },
  { unit: 'mtp', product: 'propylene', sec: 2.64, inlets: { methanol: material('CH3OH', 5e4, 'liquid') } },
  { unit: 'pp-polymerization', product: 'polypropylene', sec: 0.55, inlets: { propylene: material('C3H6', 5e4, 'liquid') } },
  { unit: 'vcm-pvc', product: 'pvc', sec: 2.4, inlets: { ethylene: material('C2H4', 5e4, 'gas'), chlorine: material('Cl2', 5e4, 'gas'), oxygen: material('O2', 5e4, 'gas') } },
  { unit: 'ethylene-hydration', product: 'ethanol', sec: 0.83, inlets: { ethylene: material('C2H4', 5e4, 'gas'), water: material('H2O', 5e4, 'liquid') } },
  { unit: 'meg-plant', product: 'meg', sec: 2.48, inlets: { ethylene: material('C2H4', 5e4, 'gas'), oxygen: material('O2', 5e4, 'gas'), water: material('H2O', 5e4, 'liquid') } },
  { unit: 'mta-px', product: 'paraxylene', sec: 4, inlets: { methanol: material('CH3OH', 5e4, 'liquid') } },
  { unit: 'pta-oxidation', product: 'pta', sec: 0.65, inlets: { paraxylene: material('C8H10', 5e4, 'liquid'), oxygen: material('O2', 5e4, 'gas') } },
  { unit: 'pet-polycondensation', product: 'pet', sec: 1.1, inlets: { pta: material('C8H6O4', 5e4), meg: material('C2H6O2', 5e4, 'liquid') } },
  { unit: 'acetic-acid', product: 'aceticAcid', sec: 1.4, inlets: { methanol: material('CH3OH', 5e4, 'liquid'), co2: material('CO2', 5e4, 'gas'), hydrogen: material('H2', 5e4, 'gas') } },
  { unit: 'vam', product: 'vinylAcetate', sec: 1.6, inlets: { ethylene: material('C2H4', 5e4, 'gas'), aceticAcid: material('C2H4O2', 5e4, 'liquid'), oxygen: material('O2', 5e4, 'gas') } },
  { unit: 'eva-film', product: 'eva', sec: 1.6, inlets: { ethylene: material('C2H4', 5e4, 'gas'), vinylAcetate: material('C4H6O2', 5e4, 'liquid') } },
  { unit: 'magnesium-smelter', product: 'magnesium', sec: 18, inlets: { magnesiumChloride: material('MgCl2', 1e3) } },
  { unit: 'ticl4-chlorination', product: 'titaniumTetrachloride', sec: 0.5, inlets: { rutile: material('TiO2', 1e3), chlorine: material('Cl2', 1e3, 'gas'), carbon: material('C', 1e3) } },
  {
    unit: 'float-glass', product: 'glass', sec: 2.5,
    recipe: { sand: 0.65, sodaAsh: 0.2, limestone: 0.21, glass: 1, carbonDioxide: 0.06 },
    inlets: { sand: material('SiO2', 2e4), sodaAsh: material('Na2CO3', 5e3), limestone: material('CaCO3', 5e3) },
  },
  {
    unit: 'cement', product: 'cement', sec: 1.05,
    recipe: { limestone: 1.183, clay: 0.337, cement: 1, carbonDioxide: 0.52 },
    inlets: { limestone: material('CaCO3', 2e4), clay: material('SiO2', 1e4) },
  },
  { unit: 'copper-ew', product: 'cathode', sec: 2.2, reject: 'pls', inlets: { pls: material('Cu', 2e4, 'liquid') } },
  {
    unit: 'iac-leach', product: 'ndpr', sec: 8.8, reject: false,
    inlets: { clay: clayInlet(10 / (clay.gradeKgReoPerKgClay * clay.recovery) * 2), lixiviant: material('NH42SO4', 1e3) },
  },
  { unit: 'ree-chromatography', product: 'ndpr', sec: 5, reject: 'concentrate', inlets: { concentrate: concentrate(20) } },
  { unit: 'ree-sx', product: 'ndpr', sec: 5.3, reject: 'concentrate', inlets: { concentrate: concentrate(20) } },
  { unit: 'ammonia', product: 'ammonia', sec: 0.6, inlets: { nitrogen: material('N2', 1e4, 'gas'), hydrogen: material('H2', 1e4, 'gas') } },
  { unit: 'urea', product: 'urea', sec: 0.8, inlets: { ammonia: material('NH3', 3e3, 'liquid'), carbonDioxide: material('CO2', 2e3, 'gas') } },
  { unit: 'mto', product: 'ethylene', sec: 2.64, inlets: { methanol: material('CH3OH', 3e3, 'liquid') } },
  { unit: 'ft-liquids', product: 'diesel', sec: 0.22, inlets: { hydrogen: material('H2', 5e4, 'gas'), co2: material('CO2', 2e4, 'gas') } },
  {
    unit: 'bioforge', product: 'gluconic', sec: 0.05,
    inlets: { dextrose: material('C6H12O6', 1e3), oxygen: material('O2', 1e3, 'gas'), water: material('H2O', 1e3, 'liquid') },
  },
];

const ACTIVITY = 10;

function evaluate(spec, inlets) {
  return UNITS[spec.unit].evaluate({
    inlets: { ...inlets, electricity: POWER },
    requestedActivity: ACTIVITY,
    capacity: ACTIVITY * 10,
  });
}

function sumMaterial(streams) {
  const elements = {};
  let kg = 0;
  for (const stream of Object.values(streams || {})) {
    if (stream?.kind !== 'material') continue;
    kg += streamMassKg(stream);
    for (const [el, n] of Object.entries(elementAmounts(stream))) elements[el] = (elements[el] || 0) + n;
  }
  return { elements, kg };
}

for (const spec of CASES) {
  test(`${spec.unit}: balance closes, declared SEC, rejects foreign feed`, () => {
    const result = evaluate(spec, spec.inlets);
    assert.ok(Math.abs(result.activity - ACTIVITY) < 1e-9, `activity ${result.activity}`);
    assert.ok(result.outlets[spec.product]?.kind === 'material', `product port ${spec.product}`);
    assert.ok(Math.abs(result.consumed.electricity.kWh - spec.sec * ACTIVITY) < 1e-9,
      `kWh ${result.consumed.electricity.kWh} vs ${spec.sec} kWh/kg`);

    if (spec.recipe) {
      for (const [port, kgPerKg] of Object.entries(spec.recipe)) {
        const stream = result.consumed[port] || result.outlets[port];
        assert.ok(Math.abs(streamMassKg(stream) - kgPerKg * ACTIVITY) < 1e-6, `${spec.unit} ${port} ${streamMassKg(stream)}`);
      }
    } else {
      const inSum = sumMaterial(result.consumed);
      const outSum = sumMaterial(result.outlets);
      assert.ok(inSum.kg > 0);
      assert.ok(Math.abs(inSum.kg - outSum.kg) / inSum.kg < 1e-4, `mass in ${inSum.kg} out ${outSum.kg}`);
      const elements = new Set([...Object.keys(inSum.elements), ...Object.keys(outSum.elements)]);
      for (const el of elements) {
        const incoming = inSum.elements[el] || 0;
        const outgoing = outSum.elements[el] || 0;
        assert.ok(Math.abs(incoming - outgoing) / Math.max(incoming, 1e-12) < 1e-6, `${spec.unit} ${el} in ${incoming} out ${outgoing}`);
      }
    }

    if (spec.reject === false) return;
    const port = spec.reject || Object.keys(spec.inlets)[0];
    const dirty = { ...spec.inlets[port], mol: { ...spec.inlets[port].mol, NaCl: 1 } };
    assert.throws(() => evaluate(spec, { ...spec.inlets, [port]: dirty }), /must be pure|extra substances/);
  });
}

test('a short co-feed limits activity and is named in limitedBy', () => {
  const result = UNITS.bioforge.evaluate({
    inlets: {
      dextrose: material('C6H12O6', 10),
      oxygen: material('O2', 10, 'gas'),
      water: material('H2O', 1, 'liquid'),
      electricity: POWER,
    },
    requestedActivity: 1,
    capacity: 10,
  });
  assert.ok(Math.abs(result.activity - SUBSTANCES.C6H12O7.molarMassG / 1000) < 1e-9);
  assert.ok(result.limitedBy.includes('water'));
});

// Stoichiometry of the co-location recipes, in kg per kg of product (activity is kg product).
const STOICHIOMETRY = [
  // 2 NaOH + CO2 → Na2CO3 + H2O
  { unit: 'soda-ash-carbonation', consumed: { caustic: 2 * 39.997 / 105.9883, carbonDioxide: 44.0095 / 105.9883 }, outlets: { sodaAsh: 1, water: 18.01528 / 105.9883 } },
  // CO2 → C + O2 (molten-carbonate electrolysis)
  { unit: 'co2-carbon', consumed: { co2: 44.0095 / 12.011 }, outlets: { carbon: 1, oxygen: 31.9988 / 12.011 } },
  // The polymer chain (engine/units.js): kg per kg of product from the molar masses.
  { unit: 'pe-polymerization', consumed: { ethylene: 1.02 * 28.0532 / 28.0532 }, outlets: { polyethylene: 1 * 28.0532 / 28.0532, purge: 0.02 * 28.0532 / 28.0532 } },
  // Methanol to olefins at the DMTO yield, 2.96 kg methanol per kg of olefin; the rest of the carbon leaves as butene.
  { unit: 'mtp', consumed: { methanol: 2.96 }, outlets: { propylene: 1, byproducts: (2.96 * 42.0797 / 32.04186 - 3) / 4 * 56.1063 / 42.0797, water: 2.96 * 18.01528 / 32.04186 } },
  { unit: 'mto', consumed: { methanol: 2.96 }, outlets: { ethylene: 1, byproducts: (2.96 * 28.0532 / 32.04186 - 2) / 4 * 56.1063 / 28.0532, water: 2.96 * 18.01528 / 32.04186 } },
  { unit: 'pp-polymerization', consumed: { propylene: 1.01 * 42.0797 / 42.0797 }, outlets: { polypropylene: 1 * 42.0797 / 42.0797, purge: 0.01 * 42.0797 / 42.0797 } },
  { unit: 'vcm-pvc', consumed: { ethylene: 1.0225 * 28.0532 / 62.4952, chlorine: 0.5068 * 70.9 / 62.4952, oxygen: 0.2971 * 31.9988 / 62.4952 }, outlets: { pvc: 1 * 62.4952 / 62.4952, water: 0.5314 * 18.01528 / 62.4952, carbonDioxide: 0.0314 * 44.0095 / 62.4952, chlorinatedWaste: 0.0068 * 98.9532 / 62.4952 } },
  { unit: 'ethylene-hydration', consumed: { ethylene: 1.0328 * 28.0532 / 46.06844, water: 1 * 18.01528 / 46.06844 }, outlets: { ethanol: 1 * 46.06844 / 46.06844, purge: 0.0328 * 28.0532 / 46.06844 } },
  // 0.60 kg ethylene per kg of glycol; the rest of the ethylene burned to CO2 and water.
  { unit: 'meg-plant', consumed: { ethylene: 0.6, oxygen: (0.5 + 3 * (0.6 * 62.06784 / 28.0532 - 1)) * 31.9988 / 62.06784, water: (1 - 2 * (0.6 * 62.06784 / 28.0532 - 1)) * 18.01528 / 62.06784 }, outlets: { meg: 1, carbonDioxide: 2 * (0.6 * 62.06784 / 28.0532 - 1) * 44.0095 / 62.06784 } },
  { unit: 'mta-px', consumed: { methanol: 14 * 32.04186 / 106.165 }, outlets: { paraxylene: 1 * 106.165 / 106.165, lightGas: 2 * 44.09558 / 106.165, hydrogen: 1 * 2.01588 / 106.165, water: 14 * 18.01528 / 106.165 } },
  { unit: 'pta-oxidation', consumed: { paraxylene: 1.03 * 106.165 / 166.1308, oxygen: 3.315 * 31.9988 / 166.1308 }, outlets: { pta: 1 * 166.1308 / 166.1308, water: 2.15 * 18.01528 / 166.1308, carbonDioxide: 0.24 * 44.0095 / 166.1308 } },
  { unit: 'pet-polycondensation', consumed: { pta: 1 * 166.1308 / 192.1681, meg: 1.037 * 62.06784 / 192.1681 }, outlets: { pet: 1 * 192.1681 / 192.1681, water: 2 * 18.01528 / 192.1681, glycolLoss: 0.037 * 62.06784 / 192.1681 } },
  // The polymer chain (engine/units.js): kg per kg of product from the molar masses.
  { unit: 'acetic-acid', consumed: { methanol: 1.0101010101 * 32.04186 / 60.05196, co2: 1.06382978723 * 44.0095 / 60.05196, hydrogen: 1.06382978723 * 2.01588 / 60.05196 }, outlets: { aceticAcid: 1 * 60.05196 / 60.05196, water: 1 * 18.01528 / 60.05196, carbonDioxide: 0.063829787234 * 44.0095 / 60.05196, purgeHydrogen: 0.063829787234 * 2.01588 / 60.05196, purge: 0.010101010101 * 32.04186 / 60.05196 } },
  { unit: 'vam', consumed: { ethylene: 1.10497237569 * 28.0532 / 86.08924, aceticAcid: 1.01792114695 * 60.05196 / 86.08924, oxygen: 0.850759420979 * 31.9988 / 86.08924 }, outlets: { vinylAcetate: 1 * 86.08924 / 86.08924, water: 1.24578704529 * 18.01528 / 86.08924, carbonDioxide: 0.245787045288 * 44.0095 / 86.08924 } },
  { unit: 'eva-film', consumed: { ethylene: 8.16 * 28.0532 / 310.5145, vinylAcetate: 1.02 * 86.08924 / 310.5145 }, outlets: { eva: 1 * 310.5145 / 310.5145, purge: 0.16 * 28.0532 / 310.5145, purgeVinylAcetate: 0.02 * 86.08924 / 310.5145 } },
  // MgCl2 → Mg + Cl2
  { unit: 'magnesium-smelter', consumed: { magnesiumChloride: 95.205 / 24.305 }, outlets: { magnesium: 1, chlorine: 70.9 / 24.305 } },
  // TiO2 + 2 Cl2 + C → TiCl4 + CO2
  { unit: 'ticl4-chlorination', consumed: { rutile: 79.866 / 189.679, chlorine: 2 * 70.9 / 189.679, carbon: 12.011 / 189.679 }, outlets: { titaniumTetrachloride: 1, carbonDioxide: 44.0095 / 189.679 } },
];

for (const row of STOICHIOMETRY) {
  test(`${row.unit}: stoichiometric kg per kg of product`, () => {
    const spec = CASES.find(item => item.unit === row.unit);
    const result = evaluate(spec, spec.inlets);
    for (const side of ['consumed', 'outlets']) {
      for (const [port, kgPerKg] of Object.entries(row[side])) {
        const kg = streamMassKg(result[side][port]);
        assert.ok(Math.abs(kg - kgPerKg * ACTIVITY) < 1e-9 * ACTIVITY, `${row.unit} ${side}.${port} ${kg} vs ${kgPerKg * ACTIVITY}`);
      }
    }
    // A short feed limits the product in proportion.
    const [port] = Object.keys(row.consumed);
    const short = { ...spec.inlets, [port]: { ...spec.inlets[port], mol: Object.fromEntries(Object.entries(spec.inlets[port].mol).map(([k]) => [k, streamMassKg(result.consumed[port]) / 2 * 1000 / SUBSTANCES[k].molarMassG])) } };
    const limited = evaluate(spec, short);
    assert.ok(Math.abs(limited.activity - ACTIVITY / 2) < 1e-9, `limited activity ${limited.activity}`);
    assert.deepEqual(limited.limitedBy, [port]);
  });
}
