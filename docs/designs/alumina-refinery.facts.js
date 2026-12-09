// Checked numbers in alumina-refinery.md (scripts/doc-facts.cjs).
const D = require('../../engine/designs/alumina-refinery.js');

const ID = 'alumina-refinery';
const set = overrides => ({ [ID]: { preset: 'today', overrides } });
const saltUpkeep = { utilization: { steamStore: { fixedOmFrac: 0.08 } } };
const battery142 = { utilization: { battery: { usdPerKWh: 112.5 * 142 / 125 } } };
const wage90 = { upkeep: { operatorUsdPerYear: 90000 } };
const noSalt = { utilization: { steamStore: { usdPerKWh: 1e9 } } };

const scenarios = {
  today: { base: 'today' },
  frontier: { base: 'frontier' },
  frontierBoilers: { base: 'frontier', ds: { [ID]: null } },
  recovery: { base: 'today', ds: set({ steamSupply: 'recovery' }) },
  recovery130: { base: 'today', ds: set({ steamSupply: 'recovery', recoveryUsdPerTpy: 130 }) },
  digestionOnly: { base: 'today', ds: set({ steamSupply: 'recovery', steamCop: 2.26 }) },
  pot: { base: 'today', ds: set({ potHeat: true }) },
  potRecovery: { base: 'today', ds: set({ steamSupply: 'recovery', potHeat: true }) },
  batteryBoilers: { base: 'today', config: battery142 },
  batteryRecovery: { base: 'today', ds: set({ steamSupply: 'recovery' }), config: battery142 },
  wageBoilers: { base: 'today', config: wage90 },
  wageRecovery: { base: 'today', ds: set({ steamSupply: 'recovery' }), config: wage90 },
  noSaltBoilers: { base: 'today', config: noSalt },
  noSaltRecovery: { base: 'today', ds: set({ steamSupply: 'recovery' }), config: noSalt },
  upkeepBoilers: { base: 'today', config: saltUpkeep },
  upkeepRecovery: { base: 'today', ds: set({ steamSupply: 'recovery' }), config: saltUpkeep },
};

function facts({ board, fmt }) {
  const T = D.design({});
  const L = D.design(D.PRESETS.lean.params);
  const W = D.design({ steamSupply: 'recovery', steamCop: 2.26 });
  const P = D.design({ potHeat: true });
  const PR = D.design({ steamSupply: 'recovery', potHeat: true });
  const al = name => board(name).row('aluminium');
  // Status words in the doc are literal: stop if the engine disagrees with them.
  const expect = { today: 'feasible', recovery: 'feasible', recovery130: 'feasible', digestionOnly: 'feasible', pot: 'feasible', potRecovery: 'feasible',
    batteryBoilers: 'blocked', batteryRecovery: 'feasible', wageBoilers: 'blocked', wageRecovery: 'feasible',
    noSaltBoilers: 'blocked', noSaltRecovery: 'feasible', upkeepBoilers: 'blocked', upkeepRecovery: 'feasible', frontier: 'abundant', frontierBoilers: 'abundant' };
  for (const [name, status] of Object.entries(expect)) {
    if (al(name).status !== status) throw new Error(`alumina-refinery.md says ${name} is ${status}; the engine says ${al(name).status}`);
  }
  const cost = name => [fmt(al(name).lcopUsdPerKg, 2), fmt(al(name).costRatio, 2)];
  const part = (d, start) => d.bom.find(x => x.part.startsWith(start)).usd;
  const pair = (label, a, b) => [`| ${label} | ` + '{}× | {}× |', fmt(al(a).costRatio, 2), fmt(al(b).costRatio, 2)];
  return [
    ['| Digestion steam | {} | {} | {} |', fmt(T.perAlumina.steamElec, 2), fmt(L.perAlumina.steamElec, 2), fmt(W.perAlumina.steamElec, 2)],
    ['| Calcination | {} | {} | {} |', fmt(T.perAlumina.calcination, 2), fmt(L.perAlumina.calcination, 2), fmt(W.perAlumina.calcination, 2)],
    ['| Motors | {} | {} | {} |', fmt(T.perAlumina.motors, 2), fmt(L.perAlumina.motors, 2), fmt(W.perAlumina.motors, 2)],
    ['| **Per kg alumina** | **{}** | **{}** | **{}** |', fmt(T.perAlumina.total, 2), fmt(L.perAlumina.total, 2), fmt(W.perAlumina.total, 2)],
    ['| Per kg aluminium | {} | {} | {} |', fmt(T.kWhPerKg, 2), fmt(L.kWhPerKg, 2), fmt(W.kWhPerKg, 2)],
    ['| Heat a store can carry | {}% | {}% | {}% |', fmt.pct(T.storeShare, 0), fmt.pct(L.storeShare, 0), fmt.pct(W.storeShare, 0)],
    ['The recipe refinery\'s steam is {} GJ per t', fmt(T.steamGJPerT, 1)],
    ['so the plant is taken at ${} per kg of aluminium a day, on top of the refinery\'s ${} ({}×)', fmt(part(L, 'Steam recovery'), 0), fmt(part(L, 'Refinery'), 0), fmt(L.vsRecipe.capexFactor, 2)],
    ['| Electric boilers (the recipe) | ${} | {}× |', ...cost('today')],
    ['| Whole-refinery recovery, 3.4, at $180 per t/yr | ${} | {}× |', ...cost('recovery')],
    ['| The same at $130 per t/yr | ${} | {}× |', ...cost('recovery130')],
    ['| Digestion vapour only, 2.26 | ${} | {}× |', ...cost('digestionOnly')],
    ['| Boilers plus pot heat | ${} | {}× |', ...cost('pot')],
    ['| Recovery plus pot heat | ${} | {}× |', ...cost('potRecovery')],
    pair('Battery $125 → $142 per usable kWh', 'batteryBoilers', 'batteryRecovery'),
    pair('Operator wage $60,000 → $90,000', 'wageBoilers', 'wageRecovery'),
    pair('No salt store', 'noSaltBoilers', 'noSaltRecovery'),
    pair('Salt store upkeep 8% a year', 'upkeepBoilers', 'upkeepRecovery'),
    ['Against boilers the pot heat saves {} kWh per kg of aluminium', fmt(T.kWhPerKg - P.kWhPerKg, 2)],
    ['against recovered steam it saves {} kWh', fmt(L.kWhPerKg - PR.kWhPerKg, 2)],
    ['${} per kg of aluminium a day for the exchangers and ${} for the output', fmt(part(P, 'Pot shell'), 1), fmt(part(P, 'Smelter output'), 1)],
    ['At the frontier aluminium costs ${} with recovery and ${} with boilers', fmt(al('frontier').lcopUsdPerKg, 3), fmt(al('frontierBoilers').lcopUsdPerKg, 3)],
  ];
}

module.exports = { scenarios, facts };
