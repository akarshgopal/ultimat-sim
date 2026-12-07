// Checked numbers in solar-array.md (scripts/doc-facts.cjs).
const fs = require('node:fs');
const path = require('node:path');
const D = require('../../engine/designs/solar-array.js');
const Bom = require('../../data/bom.js');

const A = 'solar-array';
const array = (preset, overrides = {}) => ({ [A]: { preset, overrides } });
// Every other design at its lean preset (as the frontier has them), at today's prices.
const others = Object.fromEntries(fs.readdirSync(path.join(__dirname, '../../engine/designs')).filter(f => f.endsWith('.js'))
  .map(f => f.slice(0, -3)).filter(id => id !== A).map(id => [id, { preset: 'lean', overrides: {} }]));
const tents = { mount: 'east-west' };
// Tents with no air passing behind the modules; twice the soiling rate; twice the structure steel.
const PESSIMISTIC = { hot: { thermalKPerKWm2: 1000 / (D.DEFAULTS.frontConductance + D.DEFAULTS.rearRadiation) }, dust: { soilingPerDay: 0.006 }, steel: { fittingsAllowance: 1.3 } };
const trackers = { mount: 'tracker' };
// Without a mounting set, the scoreboard chooses tents or trackers per material.
const scenarios = {
  today: { base: 'today' },
  arrayToday: { base: 'today', ds: array('today') },
  arrayNow: { base: 'today', ds: array('lean-2026') },
  leanOthers: { base: 'today', ds: others },
  leanAll: { base: 'today', ds: { ...others, ...array('lean-2026') } },
  leanAllTents: { base: 'today', ds: { ...others, ...array('lean-2026', tents) } },
  leanAllTracker: { base: 'today', ds: { ...others, ...array('lean-2026', trackers) } },
  frontier: { base: 'frontier' },
  frontierAssumed: { base: 'frontier', ds: { [A]: null } },
  frontierTents: { base: 'frontier', ds: array('lean', tents) },
  // The unmeasured assumptions at pessimistic values (the mounting still chosen per material).
  pessHot: { base: 'today', ds: { ...others, ...array('lean-2026', PESSIMISTIC.hot) } },
  pessDust: { base: 'today', ds: { ...others, ...array('lean-2026', PESSIMISTIC.dust) } },
  pessSteel: { base: 'today', ds: { ...others, ...array('lean-2026', PESSIMISTIC.steel) } },
  pessAll: { base: 'today', ds: { ...others, ...array('lean-2026', { ...PESSIMISTIC.hot, ...PESSIMISTIC.dust, ...PESSIMISTIC.steel }) } },
};

function facts({ board, fmt }) {
  const T = D.design(D.PRESETS.today.params);
  const N = D.design(D.PRESETS['lean-2026'].params);
  const L = D.design(D.PRESETS.lean.params);
  const usd = v => fmt(v, 0);
  const cents = d => fmt(d.usdPerKWh * 100, 2);
  const group = g => [usd(T.groups[g]), usd(N.groups[g]), usd(L.groups[g])];
  const loss = (d, label) => fmt.pct(d.losses.items.find(i => i.label === label)?.loss || 0, 1);
  const share = name => fmt.pct(board(name).totals.feasibleShare, 0);
  const abundant = name => fmt.pct(board(name).totals.abundantShare, 0);
  const mounts = Object.fromEntries(D.compareMounts(D.PRESETS['lean-2026'].params).map(m => [m.mount, m]));
  const mountRow = k => [usd(mounts[k].installedUsdPerKWp), fmt.int(mounts[k].yieldKWhPerKWpYear), fmt(mounts[k].usdPerKWh * 100, 2), fmt(mounts[k].landHaPerKWp * 1000, 2), fmt(mounts[k].halfLoadHours, 1)];
  const china = name => board(name).rows.find(r => r.key === 'cement:china');
  const cost = (name, product) => board(name).row(product).lcopUsdPerKg;
  // Materials whose status differs from the array as designed (every other design lean, mounting per material).
  const changes = name => {
    const base = new Map(board('leanAll').rows.map(r => [r.key, r.status]));
    const moved = board(name).rows.filter(r => base.has(r.key) && base.get(r.key) !== r.status).map(r => `${r.key} ${base.get(r.key)} → ${r.status}`);
    return moved.length ? moved.join(', ') : 'none';
  };
  const chinaIn = china('leanAll').costRatio <= 1;
  const frontierPv = 1.5 * L.materialsUsdPerKWp;
  return [
    ['${}/kWp (IRENA 2025), {} ¢/kWh', usd(D.RECIPE.usdPerKWp), fmt(T.recipeUsdPerKWh * 100, 2)],
    ['raw materials of the simulator\'s own PV bill of materials, ${}/kWp', usd(Bom.materialsUsdPerUnit('pv'))],
    ['a tenth of today\'s price is ${}/kWp', fmt(D.RECIPE.usdPerKWp / 10, 0)],

    ['| Module | {} | {} | {} |', ...group('module')],
    ['| Mounting | {} | {} | {} |', ...group('mounting')],
    ['| Wiring, conversion, grid | {} | {} | {} |', ...group('wiring')],
    ['| Installation, site preparation | {} | {} | {} |', ...group('installation')],
    ['| Engineering, margin, contingency | {} | {} | {} |', ...group('soft')],
    ['| **Installed, $/kWp** | **{}** | **{}** | **{}** |', usd(T.installedUsdPerKWp), usd(N.installedUsdPerKWp), usd(L.installedUsdPerKWp)],
    ['| Raw materials, $/kWp | {} | {} | {} |', usd(T.materialsUsdPerKWp), usd(N.materialsUsdPerKWp), usd(L.materialsUsdPerKWp)],
    ['| Idiot index | {}× | {}× | {}× |', fmt(T.idiotIndex, 1), fmt(N.idiotIndex, 1), fmt(L.idiotIndex, 1)],
    ['| Yield at the reference site, kWh/kWp·yr | {} | {} | {} |', fmt.int(T.yieldKWhPerKWpYear), fmt.int(N.yieldKWhPerKWpYear), fmt.int(L.yieldKWhPerKWpYear)],
    ['| Upkeep, $/kWp·yr | {} | {} | {} |', fmt(T.omUsdPerKWpYear, 1), fmt(N.omUsdPerKWpYear, 1), fmt(L.omUsdPerKWpYear, 1)],
    ['| Land, ha/MWp | {} | {} | {} |', fmt(T.landHaPerKWp * 1000, 2), fmt(N.landHaPerKWp * 1000, 2), fmt(L.landHaPerKWp * 1000, 2)],
    ['| **Electricity at the bus, ¢/kWh** | **{}** | **{}** | **{}** |', cents(T), cents(N), cents(L)],

    ['its module comes to ${}/kWp', usd(N.moduleUsdPerKWp)],
    ['{} m² of module per kWp at {}% efficiency', fmt(L.modulesM2PerKWp, 2), fmt.pct(L.params.efficiency, 1)],
    ['silver at {} mg/W is ${} of a kWp', fmt(N.params.silverMgPerW, 0), fmt(N.params.silverMgPerW / 1000 * Bom.COMMODITIES.silver.usdPerKg, 1)],
    ['a mean run of {} m at {} V', fmt(L.feeder.runM, 0), fmt.int(L.feeder.vmp)],
    ['the optimum is {}% at peak power for the lean array and {}% for the buildable one', fmt.pct(L.feeder.optimalLoss, 1), fmt.pct(N.feeder.optimalLoss, 1)],
    ['{} kg of aluminium per kWp', fmt(L.feeder.kgPerKWp, 2)],

    ['| Soiling | {} | {} |', loss(T, 'Soiling'), loss(L, 'Soiling')],
    ['| Mismatch, LID, connectors | {} | {} |', loss(T, 'Mismatch, LID, connectors'), loss(L, 'Mismatch, LID, connectors')],
    ['| Wiring | {} | {} |', loss(T, 'Wiring'), loss(L, 'Wiring')],
    ['| Ageing, averaged over the life | {} | {} |', loss(T, 'Ageing'), loss(L, 'Ageing')],
    ['| Inverters, transformers, clipping | {} | {} |', fmt.pct(1 - ['Inverters', 'Transformers, AC collection', 'Clipping'].reduce((t, l) => t * (1 - (T.losses.items.find(i => i.label === l)?.loss || 0)), 1), 1), loss(L, 'Inverters for AC loads')],
    ['| Unavailability | {} | {} |', loss(T, 'Unavailability'), loss(L, 'Unavailability')],
    ['| **All losses** | **{}** | **{}** |', fmt.pct(T.losses.systemLoss, 1), fmt.pct(L.losses.systemLoss, 1)],
    ['geometry alone gives ×{} of the fixed mounting\'s yield', fmt(L.geometryFactor, 3)],

    ['| Fixed tables, 20° | {} | {} | {} | {} | {} |', ...mountRow('fixed')],
    ['| Single-axis trackers | {} | {} | {} | {} | {} |', ...mountRow('tracker')],
    ['| East-west tents, 10° | {} | {} | {} | {} | {} |', ...mountRow('east-west')],
    ['| Laid flat | {} | {} | {} | {} | {} |', ...mountRow('flat')],

    ['| Today\'s scenario (IRENA 2025 solar) | {}% | {}% |', share('today'), abundant('today')],
    ['| + this design\'s "today" array | {}% | {}% |', share('arrayToday'), abundant('arrayToday')],
    ['| + the buildable-now array | {}% | {}% |', share('arrayNow'), abundant('arrayNow')],
    ['| Every other design lean, IRENA 2025 solar | {}% | {}% |', share('leanOthers'), abundant('leanOthers')],
    ['| Every other design lean + the buildable-now array, tents everywhere | {}% | {}% |', share('leanAllTents'), abundant('leanAllTents')],
    ['| …trackers everywhere | {}% | {}% |', share('leanAllTracker'), abundant('leanAllTracker')],
    ['| …the mounting chosen per material | {}% | {}% |', share('leanAll'), abundant('leanAll')],
    ['| Frontier with solar assumed at a tenth of today | {}% | {}% |', share('frontierAssumed'), abundant('frontierAssumed')],
    ['| Frontier with the lean array at 1.5× its materials | {}% | {}% |', share('frontier'), abundant('frontier')],

    [`**The array that can be ordered today is worth ${board('arrayNow').totals.feasibleShare > board('leanOthers').totals.feasibleShare ? 'more than' : 'no more than'} every other lean design together.**`],
    ['Alone it takes the feasible share from {}% to {}%; every other lean design together, on today\'s market solar, reaches {}%; together they reach {}%', share('today'), share('arrayNow'), share('leanOthers'), share('leanAll')],
    ['takes hydrogen from ${} → ${}/kg', fmt(cost('leanOthers', 'hydrogen'), 2), fmt(cost('leanAll', 'hydrogen'), 2)],
    ['ammonia ${} → ${}/kg', fmt(cost('leanOthers', 'ammonia'), 2), fmt(cost('leanAll', 'ammonia'), 2)],
    ['diesel ${} → ${}/kg.', fmt(cost('leanOthers', 'diesel'), 2), fmt(cost('leanAll', 'diesel'), 2)],
    chinaIn
      ? ['That {}% includes Chinese bulk cement at parity, and should be read as {}–{}%', share('leanAll'), fmt.pct(board('leanAll').totals.feasibleShare - china('leanAll').worldDemandT / board('leanAll').totals.worldDemandT, 0), share('leanAll')]
      : ['**Chinese bulk cement is not in that {}%.**', share('leanAll')],
    ['Energy is ${}/t of it, most of that the heat store that carries the kiln through the night', fmt(china('leanAllTents').costItems.find(i => i.id === 'energy').usdPerKg * 1000, 0)],
    ['clinker costs ${}/t against China\'s ${}/t, a cost-to-price ratio of {}', fmt(china('leanAllTents').lcopUsdPerKg * 1000, 1), fmt(china('leanAllTents').priceUsdPerKg * 1000, 0), fmt(china('leanAllTents').costRatio, 3)],
    ['on trackers it is {}', fmt(china('leanAllTracker').costRatio, 3)],
    ['The tier is {}% of world tonnage', fmt.pct(china('leanAll').worldDemandT / board('leanAll').totals.worldDemandT, 0)],
    ['diesel is ${}/kg on tents and ${} on trackers', fmt(cost('leanAllTents', 'diesel'), 2), fmt(cost('leanAllTracker', 'diesel'), 2)],
    ['Tents everywhere gives {}%, trackers everywhere {}%, the better of the two per material {}%', share('leanAllTents'), share('leanAllTracker'), share('leanAll')],
    ...[['Tents with no air passing behind the modules', 'hot', 'pessHot'], ['Twice the soiling rate', 'dust', 'pessDust'],
      ['Twice the structure steel', 'steel', 'pessSteel'], ['All three', null, 'pessAll']].map(([label, k, name]) => {
      const d = D.design({ ...D.PRESETS['lean-2026'].params, ...(k ? PESSIMISTIC[k] : { ...PESSIMISTIC.hot, ...PESSIMISTIC.dust, ...PESSIMISTIC.steel }) });
      const b = board(name);
      return [`| ${label} | {} | {} | {} | {}% | ${changes(name)} |`, usd(d.installedUsdPerKWp), fmt.int(d.yieldKWhPerKWpYear), cents(d), share(name)];
    }),
    ['| As designed | {} | {} | {} | {}% | — |', usd(N.installedUsdPerKWp), fmt.int(N.yieldKWhPerKWpYear), cents(N), share('leanAll')],
    (() => {
      const kwh = over => D.design({ ...D.PRESETS['lean-2026'].params, ...over }).usdPerKWh / N.usdPerKWh - 1;
      const one = Math.max(...['hot', 'dust', 'steel'].map(k => kwh(PESSIMISTIC[k])));
      const all = kwh({ ...PESSIMISTIC.hot, ...PESSIMISTIC.dust, ...PESSIMISTIC.steel });
      const none = ['pessHot', 'pessDust', 'pessSteel', 'pessAll'].every(n => changes(n) === 'none');
      return none
        ? ['Each costs up to {}% on the price of a kWh, {}% together, and none of them changes any material\'s status: the {}% at today\'s prices holds.', fmt.pct(one, 0), fmt.pct(all, 0), share('leanAll')]
        : ['Each costs up to {}% on the price of a kWh, {}% together; the materials in the last column change status.', fmt.pct(one, 0), fmt.pct(all, 0)];
    })(),
    ['| Fixed tables (20°) | {} | {} | {} |', fmt(D.structure(D.DEFAULTS, 'fixed', 20).kgPerM2, 1), fmt(D.thermalRise(D.DEFAULTS, 'fixed').kPerKWm2, 0), fmt(D.soilingFactor(20, 'fixed'), 2)],
    ['| Trackers | {} | {} | {} |', fmt(D.MOUNTS.tracker.steelKgPerM2, 1), fmt(D.thermalRise(D.DEFAULTS, 'tracker').kPerKWm2, 0), fmt(D.soilingFactor(0, 'tracker'), 2)],
    ['| East-west tents (10°) | {} | {} | {} |', fmt(D.structure(D.DEFAULTS, 'east-west', 10).kgPerM2, 1), fmt(D.thermalRise(D.DEFAULTS, 'east-west').kPerKWm2, 0), fmt(D.soilingFactor(10, 'east-west'), 2)],
    ['| Flat on the ground | {} | {} | {} |', fmt(D.MOUNTS.flat.steelKgPerM2, 1), fmt(D.thermalRise(D.DEFAULTS, 'flat').kPerKWm2, 0), fmt(D.soilingFactor(0, 'flat'), 2)],
    ['a factored {} kPa on a 20° table and {} kPa on the tents', fmt(D.structure(D.DEFAULTS, 'fixed', 20).pressureKPa, 2), fmt(D.structure(D.DEFAULTS, 'east-west', 10).pressureKPa, 2)],
    ['rails {} and posts {} kg per m² of module', fmt(D.structure(D.DEFAULTS, 'east-west', 10).parts.rails, 2), fmt(D.structure(D.DEFAULTS, 'east-west', 10).parts.posts, 2)],
    ['this is {}% less than the table', fmt.pct(1 - D.structure(D.DEFAULTS, 'east-west', 10).kgPerM2 / D.structure(D.DEFAULTS, 'fixed', 20).kgPerM2, 0)],
    ['With no air behind them at all the tents would run at {} K per kW/m²', fmt(PESSIMISTIC.hot.thermalKPerKWm2, 0)],
    ['1.5 × ${} = ${}/kWp', fmt(L.materialsUsdPerKWp, 1), fmt(frontierPv, 0)],
    ['frontier hydrogen ${} → ${}/kg', fmt(cost('frontierAssumed', 'hydrogen'), 3), fmt(cost('frontier', 'hydrogen'), 3)],
    ['frontier diesel ${} → ${}/kg, against ${} on tents', fmt(cost('frontierAssumed', 'diesel'), 3), fmt(cost('frontier', 'diesel'), 3), fmt(cost('frontierTents', 'diesel'), 3)],
    ['bulk methane stays blocked at {}× its price ({}× on tents)', fmt(board('frontier').rows.find(r => r.key === 'methane:bulk-feedstock').costRatio, 2), fmt(board('frontierTents').rows.find(r => r.key === 'methane:bulk-feedstock').costRatio, 2)],
  ];
}

module.exports = { scenarios, facts };
