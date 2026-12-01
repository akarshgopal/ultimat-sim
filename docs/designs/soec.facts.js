// Checked numbers in soec.md (scripts/doc-facts.cjs).
const D = require('../../engine/designs/soec.js');
const { PATHWAYS } = require('../../data/pathways.js');

const ID = 'soec';
const allBut = (...ids) => PATHWAYS.map(p => p.id).filter(id => !ids.includes(id));
const scenarios = {
  frontier: { base: 'frontier' },
  // The PEM route: the solid-oxide recipe left out, every other design lean.
  frontierPem: { base: 'frontier', config: { build: { allowPathways: allBut('soec-sabatier') } } },
  // The solid-oxide recipe without the design (baseload stacks, firmed), and the lean stack run baseload.
  frontierRecipe: { base: 'frontier', ds: { [ID]: null }, config: { build: { allowPathways: allBut('sabatier', 'coastal') } } },
  frontierBaseload: { base: 'frontier', ds: { [ID]: { preset: 'lean', overrides: { operation: 'baseload' } } }, config: { build: { allowPathways: allBut('sabatier', 'coastal') } } },
  today: { base: 'today' },
  todayPem: { base: 'today', config: { build: { allowPathways: allBut('soec-sabatier') } } },
};

function facts({ board, fmt }) {
  const L = D.design(D.PRESETS.lean.params);
  const T = D.design(D.PRESETS.today.params);
  const bulk = name => {
    const r = board(name).rows.find(x => x.key === 'methane:bulk');
    if (!r) throw new Error(`${name}: no bulk methane row`);
    return r;
  };
  const f = bulk('frontier');
  const pem = bulk('frontierPem');
  const recipe = bulk('frontierRecipe');
  const baseload = bulk('frontierBaseload');
  if (f.pathwayId !== 'soec-sabatier') throw new Error(`frontier methane is made by ${f.pathwayId}`);
  if (pem.pathwayId === 'soec-sabatier' || recipe.pathwayId !== 'soec-sabatier') throw new Error('scenario pathways');
  if (f.status !== 'blocked') throw new Error(`bulk gas is ${f.status} at the frontier`);
  const today = bulk('today');
  const todayPem = bulk('todayPem');
  if (today.pathwayId !== 'soec-sabatier') throw new Error(`today methane is made by ${today.pathwayId}`);
  const P = Object.fromEntries(PATHWAYS.map(p => [p.id, p]));
  const nonEnergy = f.lcopUsdPerKg - f.costBreakdownUsdPerKg.energy;
  if (!(nonEnergy < f.priceUsdPerKg)) throw new Error('the non-energy costs exceed the bulk gas price again: rewrite the short answer');
  const breakevenUsdPerKWh = (f.priceUsdPerKg - nonEnergy) / f.energyKWhPerKg;
  const item = id => {
    const i = f.costItems.find(x => x.id === id);
    if (!i) throw new Error(`no cost item ${id}`);
    return fmt(i.usdPerKg, 3);
  };
  const part = prefix => {
    const p = L.bom.find(x => x.part.startsWith(prefix));
    if (!p) throw new Error(`no part ${prefix}`);
    return p;
  };
  const top = ['Recuperators, high-temperature alloy', 'Power electronics', 'Hot-box manifolds', 'Electric heaters', 'Steam generator', 'Assembly and conditioning labour'];
  const ranked = [...L.bom].filter(x => !/^Install/.test(x.part)).sort((a, b) => b.usd - a.usd).slice(0, top.length).map(x => x.part);
  if (!top.every((t, i) => ranked[i].startsWith(t))) throw new Error(`BOM order changed: ${ranked.join(' | ')}`);
  const fast = D.design({ ...D.PRESETS.lean.params, degradationPctPerKh: 1 });
  const hotter = D.design({ ...D.PRESETS.lean.params, standbyWPerKW: 30 });
  const wet = D.design({ ...D.PRESETS.lean.params, steamUtilization: 0.75 });
  const share = r => r.worldDemandT / board('frontier').totals.worldDemandT;
  return [
    ['Bulk pipeline gas is the largest market the scoreboard cannot reach: {} Mt a year at ${}/kg, {}% of world material demand.', fmt.int(f.worldDemandT / 1e6), fmt(f.priceUsdPerKg, 3), fmt.pct(share(f), 0)],
    ['e-methane cost ${}/kg on the PEM route, energy ${} of it: {} kWh per kg at ${}/kWh.', fmt(pem.lcopUsdPerKg, 3), fmt(pem.costBreakdownUsdPerKg.energy, 3), fmt(pem.energyKWhPerKg, 1), fmt(pem.effectiveEnergyUsdPerKWh, 4)],
    ['The heat-integrated recipe needs {} kWh/kg of methane against the PEM route\'s {}, and at today\'s PV it makes methane at ${}/kg against ${}. Bulk gas sells at ${},', fmt(P['soec-sabatier'].electricityKWhPerKg, 1), fmt(P.sabatier.electricityKWhPerKg, 1), fmt(today.lcopUsdPerKg, 2), fmt(todayPem.lcopUsdPerKg, 2), fmt(today.priceUsdPerKg, 2)],
    ['**Lean design:** ${} per kW installed (the recipe pack is $2,500), {} kWh per kg H₂, following the sun on hot standby. Per kg/day of H₂ that is ×{} the recipe\'s capex.', fmt(L.installedUsdPerKW, 0), fmt(L.kWhPerKg, 1), fmt(L.vsRecipe.capexFactor, 2)],
    ['**At the frontier it is the cheapest e-methane:** ${}/kg against ${} on the PEM route ({}%). Without the design the solid-oxide recipe is ${}:', fmt(f.lcopUsdPerKg, 3), fmt(pem.lcopUsdPerKg, 3), fmt.signed((f.lcopUsdPerKg / pem.lcopUsdPerKg - 1) * 100), fmt(recipe.lcopUsdPerKg, 3)],
    ['**Bulk gas stays blocked** at {}× its price, and what keeps it out is electricity alone: the frontier plant\'s costs other than energy are ${}/kg, under the ${} price, so its {} kWh/kg would have to cost at most ${}/kg, power at {}¢/kWh against the frontier\'s {}¢ ({}× cheaper).', fmt(f.costRatio, 2), fmt(nonEnergy, 3), fmt(f.priceUsdPerKg, 3), fmt(f.energyKWhPerKg, 1), fmt(f.priceUsdPerKg - nonEnergy, 3), fmt(breakevenUsdPerKWh * 100, 2), fmt(f.effectiveEnergyUsdPerKWh * 100, 2), fmt(f.effectiveEnergyUsdPerKWh / breakevenUsdPerKWh, 1)],

    ['| Electricity | ≤ {} kWh per kg H₂ including rectification', fmt(L.kWhPerKg, 1)],
    ['| Steam | Raised by the methanator\'s heat ({} kWh per kg H₂), ≥ {}% steam utilization with hot cathode recycle | Unreacted steam is reboiled electrically: {} kWh/kg H₂ at 75% utilization |', fmt(L.steam.methanatorKWhPerKg, 2), fmt.pct(L.params.steamUtilization, 0), fmt(wet.steam.deficitKWhPerKg, 2)],
    ['stacks held at ~700 °C overnight on {} W/kW', fmt(L.params.standbyWPerKW, 0)],
    ['| Installed cost (lean) | ≤ ${} per kW of stack |', fmt(L.installedUsdPerKW, 0)],
    ['| Stack life | ≥ {} h (0.3% per 1,000 h to a 10% voltage rise) |', fmt.int(L.stackLifeHours)],

    ['Lean: ASR 0.15 Ω·cm² would allow {} A/cm² at thermoneutral; the 1.5 A/cm² cap holds it at {} V. Today: ASR 0.30, 0.8 A/cm², {} V.', fmt(L.thermoneutralCurrentDensity, 2), fmt(L.cellVoltage, 3), fmt(T.cellVoltage, 3)],
    ['so the stack\'s total is the thermoneutral {} kWh/kg.', fmt(L.kWhParts.cell + L.kWhParts.stackHeat, 1)],
    ['Evaporating 8.94 kg of water per kg H₂ from 25 °C takes {} kWh; the methanator gives {} (165 kJ', fmt(L.steam.needKWhPerKg * L.params.steamUtilization, 2), fmt(L.steam.methanatorKWhPerKg, 2)],
    ['**Hot standby.** {} W per kW of stack for 16 h a night', fmt(L.params.standbyWPerKW, 0)],

    ['| Cell | {} V at {} A/cm² | {} V at {} A/cm² |', fmt(T.cellVoltage, 3), fmt(T.currentDensityAPerCm2, 2), fmt(L.cellVoltage, 3), fmt(L.currentDensityAPerCm2, 2)],
    ['| Electricity | {} kWh | {} kWh |', fmt(T.kWhPerKg, 1), fmt(L.kWhPerKg, 1)],
    ['| Installed | ${}/kW | ${}/kW |', fmt.int(T.installedUsdPerKW), fmt.int(L.installedUsdPerKW)],
    ['| + stack replacements (PV) | ${}/kW | ${}/kW |', fmt.int(T.replacementUsdPerKW), fmt.int(L.replacementUsdPerKW)],
    ['| vs recipe ($2,500/kW, 39 kWh/kg) | capex ×{}, energy ×{} | capex ×{}, energy ×{} |', fmt(T.vsRecipe.capexFactor, 2), fmt(T.vsRecipe.energyFactor, 2), fmt(L.vsRecipe.capexFactor, 2), fmt(L.vsRecipe.energyFactor, 2)],
    ['| Raw materials | ${}/kW | ${}/kW |', fmt(T.materialsUsdPerKW, 1), fmt(L.materialsUsdPerKW, 1)],
    ['| Idiot index | {}× | {}× |', fmt(T.idiotIndex, 0), fmt(L.idiotIndex, 1)],
    ['| Stack life | {} h | {} h |', fmt.int(T.stackLifeHours), fmt.int(L.stackLifeHours)],

    ['| Cell | {} |', fmt(L.kWhParts.cell, 2)],
    ['| Stack heat below thermoneutral | {} |', fmt(L.kWhParts.stackHeat, 2)],
    ['| Rectification | {} |', fmt(L.kWhParts.rectification, 2)],
    ['| Steam the methanator does not raise | {} |', fmt(L.kWhParts.steamDeficit, 2)],
    ['| Blowers, controls | {} |', fmt(L.kWhParts.aux, 2)],
    ['| Hot standby | {} |', fmt(L.kWhParts.standby, 2)],
    ['| **Total** | **{}** |', fmt(L.kWhPerKg, 2)],

    ['| Recuperators, high-temperature alloy | {} | {} |', fmt(part('Recuperators, high').usd, 1), fmt(part('Recuperators, high').usdMaterials, 2)],
    ['| Power electronics | {} | |', fmt(part('Power electronics').usd, 1)],
    ['| Hot-box manifolds (high-temperature alloy) | {} | {} |', fmt(part('Hot-box manifolds').usd, 1), fmt(part('Hot-box manifolds').usdMaterials, 2)],
    ['| Electric heaters (trim, start-up, standby) | {} | |', fmt(part('Electric heaters').usd, 1)],
    ['| Steam generator on the methanator coolant | {} | |', fmt(part('Steam generator').usd, 1)],
    ['| Assembly and conditioning labour | {} | |', fmt(part('Assembly').usd, 1)],
    ['| Cell support, nickel (Ni–YSZ) | {} | {} |', fmt(part('Cell support, nickel').usd, 1), fmt(part('Cell support, nickel').usdMaterials, 2)],

    ['| PEM route (designs, no solid-oxide recipe) | {} | {} |', fmt(pem.lcopUsdPerKg, 3), fmt(pem.costRatio, 2)],
    ['| Solid-oxide recipe, baseload | {} | {} |', fmt(recipe.lcopUsdPerKg, 3), fmt(recipe.costRatio, 2)],
    ['| Lean solid-oxide, baseload | {} | {} |', fmt(baseload.lcopUsdPerKg, 3), fmt(baseload.costRatio, 2)],
    ['| **Lean solid-oxide, sun-following** | **{}** | **{}** |', fmt(f.lcopUsdPerKg, 3), fmt(f.costRatio, 2)],
    ['The frontier plant\'s cost items ($/kg): energy {}, Sabatier {}, solid-oxide stack {}, DAC sorbent {}, DAC {}.', item('energy'), item('sabatier'), item('soec'), item('consumables'), item('dac')],

    ['At 1% per 1,000 h the lean stacks last {} h and replacements add ${} per kW.', fmt.int(fast.stackLifeHours), fmt.int(fast.replacementUsdPerKW - L.replacementUsdPerKW)],
    ['At 30 W/kW the lean electricity rises to {} kWh per kg H₂.', fmt(hotter.kWhPerKg, 1)],
    ['At 75% the stack reboils {} kWh/kg H₂ of steam electrically.', fmt(wet.steam.deficitKWhPerKg, 2)],
  ];
}

module.exports = { scenarios, facts };
