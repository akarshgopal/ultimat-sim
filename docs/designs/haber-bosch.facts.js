// Checked numbers in haber-bosch.md (scripts/doc-facts.cjs).
const fs = require('node:fs');
const path = require('node:path');
const D = require('../../engine/designs/haber-bosch.js');

const HB = 'haber-bosch';
const lean = D.PRESETS.lean.params;
const today = D.PRESETS.today.params;
const LEAN = { preset: 'lean', overrides: {} };
const ELEC = { electrolyzer: LEAN };
const hb = (preset, flexible) => ({ [HB]: { preset, overrides: flexible == null ? {} : { flexible } } });
// Every registered design with a lean preset (what Store.FRONTIER turns on), dropped: the frontier on recipes.
const DESIGN_IDS = fs.readdirSync(path.join(__dirname, '../../engine/designs')).filter(f => f.endsWith('.js'))
  .map(f => require(`../../engine/designs/${f}`)).filter(api => api.PRESETS?.lean).map(api => api.id);

const scenarios = {
  today: { base: 'today' },
  todayLoop: { base: 'today', ds: hb('lean') },
  todayElec: { base: 'today', ds: ELEC },
  todayElecLoop: { base: 'today', ds: { ...ELEC, ...hb('lean') } },
  todayElecTodayBase: { base: 'today', ds: { ...ELEC, ...hb('today') } },
  todayElecTodayFlex: { base: 'today', ds: { ...ELEC, ...hb('today', true) } },
  todayElecLeanBase: { base: 'today', ds: { ...ELEC, ...hb('lean', false) } },
  frontierRecipes: { base: 'frontier', ds: Object.fromEntries(DESIGN_IDS.map(id => [id, null])) },
  frontierNoLoop: { base: 'frontier', ds: { [HB]: null } },
  frontier: { base: 'frontier' },
  frontierTodayBase: { base: 'frontier', ds: hb('today') },
  frontierTodayFlex: { base: 'frontier', ds: hb('today', true) },
  frontierLeanBase: { base: 'frontier', ds: hb('lean', false) },
};

// Plant detail (storage, oversizing) the scoreboard rows do not carry: rankOpportunities for the
// green-ammonia plant, configured like doc-facts' scenarios.
let APP = null;
const app = () => (APP ??= require('../../scripts/lib/node-app.cjs').loadApp());
function plant(spec) {
  const a = app();
  const s = spec.base === 'frontier' ? { ...a.Store.defaults(), ...a.Store.FRONTIER } : a.Store.defaults();
  const ds = { ...(s.ds || {}) };
  for (const [id, e] of Object.entries(spec.ds || {})) { if (e === null) delete ds[id]; else ds[id] = e; }
  s.ds = ds;
  const config = a.Store.toConfig(s);
  config.build.allowPathways = null;
  return a.FoundryCompany.rankOpportunities({ pathways: a.FoundryPathways.PATHWAYS, markets: a.FoundryMarkets.MARKETS, sites: a.FoundrySites.SITES, config }, { sizeMultiple: a.Store.RANK_SIZE_MULTIPLE, pathwayIds: ['green-ammonia'] })[0];
}

function facts({ board, fmt }) {
  const L = D.design(lean);
  const T = D.design(today);
  const at = (P, extra) => D.design({ ...P, ...extra });
  const L100 = at(lean, { plantKgPerDay: 1e5 });
  const T100 = at(today, { plantKgPerDay: 1e5 });
  const LnoFlex = at(lean, { flexible: false });
  const LO1 = D.simulatorOverride(lean, { sizeKgPerDay: 1000 });
  const TO1 = D.simulatorOverride(today, { sizeKgPerDay: 1000 });
  const LO = D.simulatorOverride(lean);
  const TO = D.simulatorOverride(today);
  const R = D.RECIPE;
  const bom = (d, re, unit) => d.bom.filter(b => re.test(b.part) && (!unit || b.unit === unit));
  const bomSum = (d, re, key = 'usd', unit) => bom(d, re, unit).reduce((s, b) => s + b[key], 0);
  const one = (d, re, unit) => {
    const b = bom(d, re, unit);
    if (b.length !== 1) throw new Error(`${re}: ${b.length} BOM lines`);
    return b[0];
  };
  const sig = (v, n) => fmt.sig(v, n);
  const kgFmt = v => (v >= 5 ? fmt(v, 1) : v >= 1 ? fmt(v, 2) : fmt(v, 3));
  const fac = v => sig(v, v < 0.01 ? 2 : 3);
  const usd = v => (v < 100 ? fmt(v, 1) : fmt.int(v));
  const ii = v => (v < 10 ? fmt(v, 1) : fmt(v, 0));
  const rec = v => (v < 10 ? fmt(v, 1) : fmt(v, 0));
  const kWhH2PerKgNH3 = L.params.electrolyzerKWhPerKgH2 * 1.5 * 2.01588 / 17.031;

  // Scoreboard rows.
  const nh3 = name => {
    const r = board(name).row('ammonia');
    if (r.pathwayId !== 'green-ammonia') throw new Error(`${name}: ammonia via ${r.pathwayId}`);
    return r;
  };
  const urea = name => board(name).row('urea');
  const item = (r, id) => r.costItems.find(i => i.id === id)?.usdPerKg ?? 0;
  const cost = name => fmt(nh3(name).lcopUsdPerKg, nh3(name).lcopUsdPerKg < 0.5 ? 3 : 2);
  const sbRow = (label, name) => {
    const a = nh3(name);
    const u = urea(name);
    const ai = a.costItems.slice(0, 3);
    const ui = u.costItems.slice(0, 2);
    const p2 = v => fmt(v, v < 0.5 ? 3 : 2);
    return [`| ${label} | ${a.status} \${} (${ai.map(i => `${i.id} {}`).join(', ')}) | ${u.status} \${} (\`${u.pathwayId}\`: ${ui.map(i => `${i.id} {}`).join(', ')}) | {}% |`,
      p2(a.lcopUsdPerKg), ...ai.map(i => fmt(i.usdPerKg, i.usdPerKg < 0.01 ? 3 : 2)), p2(u.lcopUsdPerKg), ...ui.map(i => fmt(i.usdPerKg, 2)), fmt.pct(board(name).totals.feasibleShare)];
  };
  const why = nh3('todayElec');
  if (why.costItems[0].id !== 'energy' || why.costItems[1].id !== 'ammonia') throw new Error('ammonia is no longer the largest item after energy');

  const pTodayBase = plant(scenarios.todayElecTodayBase);
  const pLeanBase = plant(scenarios.todayElecLeanBase);
  const pTodayFlex = plant(scenarios.todayElecTodayFlex);
  const mustBe = (v, ok, msg) => { if (!ok) throw new Error(msg); return v; };
  const pLeanToday = plant(scenarios.todayElecLoop);
  const pLeanFrontier = plant(scenarios.frontier);
  const np = [pLeanToday, pLeanFrontier].map(p => p.utilization.flexNameplateFactor);
  const h2Buffer = p => p.utilization.buffers.find(b => b.substance === 'H2').kg / 1000;

  const pressures = [40, 50, 70, 100, 150, 200, 250];
  const pRow = cat => pressures.map(P => at(lean, { plantKgPerDay: 1e5, loopPressureBar: P, catalyst: cat }));
  const fe = pRow('fe');
  const ru = pRow('ru');
  const sorbent = [30, 50, 70, 100, 150].map(P => at(lean, { plantKgPerDay: 1e5, loopPressureBar: P, separation: 'sorbent' }));
  const cellOf = d => [fmt(d.installedUsdPerKgDay, 1), fmt(d.kWhPerKg, 2), rec(d.loop.recycleMolPerMolNH3)];
  const flat = fe.filter(d => d.loop.pressureBar >= 150);
  const spread = key => Math.max(...flat.map(d => d[key])) / Math.min(...flat.map(d => d[key])) - 1;
  const ruWins = pressures.filter((P, i) => ru[i].installedUsdPerKgDay < fe[i].installedUsdPerKgDay);
  if (ruWins.join() !== '40') throw new Error(`Ru is cheaper at ${ruWins.join(', ')} bar`);
  const ru150 = at(lean, { plantKgPerDay: 1e5, catalyst: 'ru' });
  const ruCat = ru150.params.catalysts.ru;
  const ruKgPerTpd = ru150.loop.catalystM3PerTpd * ruCat.bulkKgPerM3 * ruCat.metalWtFrac;
  const ruUsd = ruKgPerTpd * ru150.params.extraMaterials.ruthenium.usdPerKg / 1000;
  const top4 = L100.bom.filter(b => !/^Install/.test(b.part)).slice(0, 4).map(b => b.part).join(' | ');
  if (top4 !== 'Instruments, PLC/SIS, gas detection | Piping, fittings (stainless) | Makeup compressor | Assembly labour') throw new Error(`largest lean lines at 100 t/day: ${top4}`);
  const makeupKW = d => parseFloat(one(d, /^Makeup compressor/).note);
  const heaterKWPerTpd = parseFloat(one(L, /hold-hot heater/).note);
  const flexAdd = L.installedUsdPerKgDay - LnoFlex.installedUsdPerKgDay;
  const fabricated = /^(Converter|Cold separator|Feed–effluent|Cold gas–gas|Air coolers|Chiller)/;
  const boughtLean = L.bom.filter(b => b.material === null && !/^Install/.test(b.part)).reduce((s, b) => s + b.usd, 0);
  const equipLean = L.byUnit.ammonia.manufacturedUsdPerKgDay + L.byUnit.asu.manufacturedUsdPerKgDay;
  const fixedAt = S => (L.params.instrumentsUsdAt1tpd + L.params.engineeringUsdAt1tpd) * (S / 1000) ** L.params.boughtInSizeExponent / S;
  const scaleRow = (label, S) => {
    const t = at(today, { plantKgPerDay: S });
    const l = at(lean, { plantKgPerDay: S });
    return [`| ${label} | {} | {} | {} | {} | {} |`, fmt.int(t.installedUsdPerKgDay), ii(t.idiotIndex), usd(l.installedUsdPerKgDay), ii(l.idiotIndex), fmt.int((R.ammonia.usdPerKgDay + R.asu.usdPerKgDay) * D.recipeScale(S))];
  };
  const L10 = at(lean, { plantKgPerDay: 1e4 });
  const L1000 = at(lean, { plantKgPerDay: 1e6 });

  // Lean BOM rows: label, unit, material text, part pattern (and unit filter).
  const bomRow = (label, unitText, matText, re, unit, { kg = true, mfg = true } = {}) => {
    const b = one(L, re, unit);
    return [`| ${label} | ${unitText} | ${matText} | ${kg ? '{}' : '—'} | ${kg ? '{}' : '—'} | ${mfg ? '{}' : '—'} | {} |`,
      ...(kg ? [kgFmt(b.kg), fmt(b.usdMaterials, 2)] : []), ...(mfg ? [String(b.manufacturing)] : []), fmt(b.usd, 2)];
  };
  const listed = [/^Instruments/, /^Engineering/, /^HP valves/, /^Assembly labour/, /^PSA valves/, /^Makeup compressor/, /^Piping/, /^Skid/, /^Air coolers/, /^PSA air compressor/, /^Chiller package/, /^Foundations/, /^Makeup-gas ramp buffer/, /^Catalyst charge/, /^Drives/, /^Adsorber/, /^Carbon molecular sieve/, /^Motors/, /^Converter shell/, /^Feed–effluent/, /^Converter internals/];
  const rest = L.bom.filter(b => !/^Install/.test(b.part) && !listed.some(re => re.test(b.part))).reduce((s, b) => s + b.usd, 0);
  const sumRow = (label, unitText, matText, re, mfgText) => {
    const bs = bom(L, re);
    return [`| ${label} | ${unitText} | ${matText} | {} | {} | ${mfgText} | {} |`, kgFmt(bs.reduce((s, b) => s + b.kg, 0)), fmt(bs.reduce((s, b) => s + b.usdMaterials, 0), 2), fmt(bs.reduce((s, b) => s + b.usd, 0), 2)];
  };

  return [
    // Why
    ['The recipe basis is ${} (loop) + ${} (ASU) per kg NH₃/day and {} + {} kWh/kg', fmt.int(R.ammonia.usdPerKgDay), fmt.int(R.asu.usdPerKgDay), fmt(R.ammonia.kWhPerKg, 1), fmt(R.asu.kWhPerKg, 3)],
    ['so a world-scale plant still pays ${}/kg/day for the loop', fmt.int(R.ammonia.usdPerKgDay * D.recipeScale(3e6))],
    ['At today\'s PV with the lean electrolyzer, green ammonia ({} Mt/yr) costs ${}/kg against ${}, and the `ammonia` unit is its largest item after energy (${}/kg).', fmt(why.worldDemandT / 1e6, 0), fmt(why.lcopUsdPerKg, 2), fmt(why.priceUsdPerKg, 2), fmt(item(why, 'ammonia'), 2)],

    // Requirements
    ['~{}× oversizing costs less than a battery plus an H₂ buffer', fmt(Math.max(...np), 1)],
    ['Sets the makeup-gas buffer at {} min instead of hours of H₂ storage', fmt(L.loop.bufferMinutes, 1)],
    ['~{}% of the electrolyzer\'s {} kWh/kg NH₃', fmt.pct(1 / kWhH2PerKgNH3, 0), fmt(kWhH2PerKgNH3, 1)],
    ['Each 1% of H₂ lost costs ~{} kWh/kg NH₃ of electrolysis', fmt(kWhH2PerKgNH3 / 100, 2)],

    // Today vs lean
    ['| Loop | {} bar, Fe, separator {} °C, recip compressors, H₂ fed at {} bar | {} bar, Fe, separator {} °C, factory skid, H₂ fed at {} bar (atmospheric electrolyzer) |', fmt(T.loop.pressureBar, 0), fmt(T.loop.separatorC, 0), fmt(T.params.feedH2Bar, 0), fmt(L.loop.pressureBar, 0), fmt(L.loop.separatorC, 0), fmt(L.params.feedH2Bar, 2)],
    ['| Installed (loop + N₂) | **${}** (${} + ${}) | **${}** (${} + ${}) |', ...[T, L].flatMap(d => [d.installedUsdPerKgDay, d.byUnit.ammonia.installedUsdPerKgDay, d.byUnit.asu.installedUsdPerKgDay].map(fmt.int))],
    ['| vs recipe (${} + ${}) | {}× / {}× | {}× / {}× |', fmt.int(R.ammonia.usdPerKgDay), fmt.int(R.asu.usdPerKgDay), ...[T, L].flatMap(d => [sig(d.vsRecipe.ammonia.capexFactor, 2), sig(d.vsRecipe.asu.capexFactor, 2)])],
    ['| Raw materials | ${} | ${} |', fmt(T.materialsUsdPerKgDay, 1), fmt(L.materialsUsdPerKgDay, 1)],
    ['| Idiot index | {}× | {}× ({}× at 100 t/day) |', ii(T.idiotIndex), ii(L.idiotIndex), ii(L100.idiotIndex)],
    ['| Energy, kWh/kg NH₃ | {} (loop {}, PSA {}) | {} (loop {}, PSA {}) |', ...[T, L].flatMap(d => [d.kWhPerKg, d.byUnit.ammonia.kWhPerKg, d.byUnit.asu.kWhPerKg].map(v => fmt(v, 2)))],
    ['| Energy vs recipe ({} / {}) | {}× / {}× | {}× / {}× |', fmt(R.ammonia.kWhPerKg, 1), fmt(R.asu.kWhPerKg, 3), ...[T, L].flatMap(d => [fmt(d.vsRecipe.ammonia.energyFactor, 2), fmt(d.vsRecipe.asu.energyFactor, 2)])],
    ['| NH₃ in → out of converter | {}% → {}% (equilibrium {}%) | {}% → {}% (equilibrium {}%) |', ...[T, L].flatMap(d => [fmt.pct(d.loop.yIn, 2), fmt.pct(d.loop.yOut), fmt.pct(d.loop.yEquilibrium)])],
    ['| Recycle, mol per mol NH₃ | {} | {} |', fmt(T.loop.recycleMolPerMolNH3, 1), fmt(L.loop.recycleMolPerMolNH3, 1)],
    ['| Refrigeration COP | {} | {} |', fmt(T.loop.refrigerationCop, 2), fmt(L.loop.refrigerationCop, 2)],
    ['| Converter wall | {} mm (Ø {} m) | {} mm |', fmt(T.loop.converterWallMm, 1), fmt(parseFloat(one(T, /^Converter shell/).note.split('Ø')[1]) / 1000, 2), fmt(L.loop.converterWallMm, 1)],
    ['| H₂ lost (purge + deoxo) | {} g/kg NH₃ | {} g/kg |', fmt(T.loop.h2LossKgPerKgNH3 * 1000, 1), fmt(L.loop.h2LossKgPerKgNH3 * 1000, 1)],
    ['| Operation | baseload (turndown {}%, {}%/min) | **sun-following** (turndown {}%, {}%/min, {} min buffer) |', fmt.pct(T.params.minTurndown, 0), fmt.pct(T.params.rampPerMin, 0), fmt.pct(L.params.minTurndown, 0), fmt.pct(L.params.rampPerMin, 0), fmt(L.loop.bufferMinutes, 1)],
    ['`simulatorOverride(params, { sizeKgPerDay: 1000 })` | `ammonia` {} / {} / {}; `asu` {} / {} / {} | `ammonia` {} / {} / {}; `asu` {} / {} / {} |', ...[TO1, LO1].flatMap(o => ['ammonia', 'asu'].flatMap(u => [fac(o[u].capexFactor), fac(o[u].energyFactor), fac(o[u].materialsFactor)]))],
    ['`refMultiple` 100, `scaleExponent`) | `ammonia` {} / {} / {}, e {}; `asu` {} / {} / {}, e {} | `ammonia` {} / {} / {}, e {}; `asu` {} / {} / {}, e {} |', ...[TO, LO].flatMap(o => ['ammonia', 'asu'].flatMap(u => [fac(o[u].capexFactor), fac(o[u].energyFactor), fac(o[u].materialsFactor), fmt(o[u].scaleExponent, 2)]))],
    ['the H₂ the loop loses ({} g/kg NH₃ lean, {} g/kg today) is not in the override\'s energy factor', fmt(L100.loop.h2LossKgPerKgNH3 * 1000, 1), fmt(T100.loop.h2LossKgPerKgNH3 * 1000, 1)],
    ['because it compresses H₂ from {} bar ({} kWh/kg) where today\'s pressurized stacks deliver it at {} bar ({} kWh/kg)', fmt(L.params.feedH2Bar, 2), fmt(L.energyKWhPerKg.makeupCompression, 2), fmt(T.params.feedH2Bar, 0), fmt(T.energyKWhPerKg.makeupCompression, 2)],
    ['at frontier PV it is worth ${}/kg', fmt((L.energyKWhPerKg.makeupCompression - T.energyKWhPerKg.makeupCompression) * nh3('frontier').effectiveEnergyUsdPerKWh, 3)],

    ['Where today\'s ${} goes: instruments and safety systems ${}, engineering ${}, assembly labour ${}, HP valves ${}, makeup and PSA air compressors ${}, piping ${}, PSA controls ${}. All fabricated process equipment (converter, separator, exchangers, air coolers, chiller) is ~${}.',
      fmt.int(T.installedUsdPerKgDay), fmt(one(T, /^Instruments/).usd, 0), fmt(one(T, /^Engineering/).usd, 0), fmt(bomSum(T, /^Assembly labour/), 0), fmt(one(T, /^HP valves/).usd, 0), fmt(bomSum(T, /^(Makeup compressor|PSA air compressor)/), 0), fmt(one(T, /^Piping/).usd, 0), fmt(one(T, /^PSA valves/).usd, 0), fmt(bomSum(T, fabricated), 0)],
    ['factory skid assembly (≈ {} h, not {})', fmt(parseFloat(one(L, /^Assembly labour/, 'ammonia').note), 0), fmt.int(T.params.assemblyHoursAt1tpd)],
    ['mass-produced compressors ({}×, not {}× steel)', fmt(L.params.manufacturing.compressors, 0), fmt(T.params.manufacturing.compressors, 0)],

    // Scale
    scaleRow('1,000 (reference)', 1e3),
    scaleRow('10,000', 1e4),
    scaleRow('100,000 (scoreboard size)', 1e5),
    scaleRow('1,000,000', 1e6),
    scaleRow('3,000,000 (world scale)', 3e6),
    ['against the recipe scaled there: lean `ammonia` {}, `asu` {}', fmt(LO.ammonia.capexFactor, 3), fmt(LO.asu.capexFactor, 3)],
    ['Its `scaleExponent` (lean {} / {}, fitted from 10 to 1,000 t/day)', fmt(LO.ammonia.scaleExponent, 2), fmt(LO.asu.scaleExponent, 2)],
    ['at 100 t/day the today loop models at {}× the scaled recipe', fmt(TO.ammonia.capexFactor, 2)],
    ['At 100 t/day the largest lean lines are instruments (${}), piping (${}), the makeup compressor (${}) and labour (${}).', ...[/^Instruments/, /^Piping/, /^Makeup compressor/].map(re => fmt(one(L100, re).usd, 1)), fmt(one(L100, /^Assembly labour/, 'ammonia').usd, 1)],

    // Pressure / catalyst
    ['| Fe | {} · {} · {} | {} · {} · {} | {} · {} · {} | {} · {} · {} | **{} · {} · {}** | {} · {} · {} | {} · {} · {} |', ...fe.flatMap(cellOf)],
    ['| Ru | {} · {} · {} | {} · {} · {} | {} · {} · {} | {} · {} · {} | {} · {} · {} | {} · {} · {} | {} · {} · {} |', ...ru.flatMap(cellOf)],
    ['| Sorbent separation (Fe): $/kg/day · kWh/kg | {} (30 bar) · {} | {} · {} | {} · {} | {} · {} | {} · {} |', ...sorbent.flatMap(d => [fmt(d.installedUsdPerKgDay, 1), fmt(d.kWhPerKg, 2)])],
    ['Above ~130 bar the optimum is flat: from 150 to 250 bar installed cost varies by {}% and energy by {}%.', fmt.pct(spread('installedUsdPerKgDay'), 0), fmt.pct(spread('kWhPerKg'), 0)],
    ['at 150 bar its metal (${}/kg/day, {} kg Ru per t/day) cancels the savings', fmt(ruUsd, 2), fmt(ruKgPerTpd, 2)],

    // Sun-following vs baseload
    ['| Design | Mode | Today\'s PV (${}/kWp world average, each site at its own 2025 market price) | Frontier |', fmt.int(app().FoundryCompany.DEFAULTS.pv.regional.worldUsdPerKWp)],
    ['| Recipe | baseload | ${} | ${} |', cost('todayElec'), cost('frontierNoLoop')],
    ...[['Today preset', 'baseload', 'todayElecTodayBase', 'frontierTodayBase', 'todayElecTodayFlex'], ['Today preset', 'sun-following', 'todayElecTodayFlex', 'frontierTodayFlex', 'todayElecTodayBase'], ['Lean preset', 'baseload', 'todayElecLeanBase', 'frontierLeanBase', 'todayElecLoop'], ['Lean preset', 'sun-following', 'todayElecLoop', 'frontier', 'todayElecLeanBase']].map(([label, mode, t, f, other]) => {
      // Today's PV: bold the better mode of each preset; frontier: bold the best of all.
      const tb = nh3(t).lcopUsdPerKg <= nh3(other).lcopUsdPerKg;
      const fb = ['frontier', 'frontierTodayBase', 'frontierTodayFlex', 'frontierLeanBase'].every(o => nh3(f).lcopUsdPerKg <= nh3(o).lcopUsdPerKg);
      const b = (on, x) => (on ? `**${x}**` : x);
      return [`| ${label} | ${b(tb, mode)} | ${b(tb, '${}')} | ${b(fb, '${}')} |`, cost(t), cost(f)];
    }),
    ['At ${}/kg/day (100 t/day), oversizing it', fmt(T100.installedUsdPerKgDay, 0)],
    ['oversizing it ~{}× costs far more than the {} MWh battery and {} t H₂ buffer (${}M of storage) that firm a 100 t/day plant', fmt(mustBe(pTodayFlex.utilization.flexNameplateFactor, nh3('todayElecTodayFlex').lcopUsdPerKg > nh3('todayElecTodayBase').lcopUsdPerKg, 'today preset no longer needs baseload'), 1), fmt(pTodayBase.utilization.batteryKWh / 1000, 0), fmt(h2Buffer(pTodayBase), 1), fmt(pTodayBase.utilization.storageUsd / 1e6, 0)],
    ['Sun-following removes the battery ({} MWh) and H₂ buffer ({} t); the engine oversizes the loop and PSA ~{}–{}× on ~{} full-load h/day', fmt(pLeanBase.utilization.batteryKWh / 1000, 0), fmt(h2Buffer(pLeanBase), 1), fmt(Math.min(...np), 1), fmt(Math.max(...np), 1), fmt(pLeanToday.utilization.flexFullLoadHoursPerDay, 0)],
    ['a {} kW/t·day hold-hot heater, VFDs and the {}-minute makeup-gas buffer add ${}/kg/day ({}%); hot standby costs {} kWh/kg', fmt(heaterKWPerTpd, 0), fmt(L.loop.bufferMinutes, 1), fmt(flexAdd, 1), fmt.pct(flexAdd / L.installedUsdPerKgDay), fmt(L.loop.standbyKWhPerKg, 3)],

    // Abundance scoreboard
    sbRow('Today, recipe', 'today'),
    sbRow('Today, lean loop only', 'todayLoop'),
    sbRow('Today, lean electrolyzer', 'todayElec'),
    sbRow('Today, lean electrolyzer + loop', 'todayElecLoop'),
    sbRow('Frontier, recipes', 'frontierRecipes'),
    sbRow('Frontier, every lean design except this', 'frontierNoLoop'),
    sbRow('Frontier, every lean design', 'frontier'),
    ['| Scenario | Ammonia ({} Mt, ${}) | Urea ({} Mt, ${}) | Feasible share |', fmt(nh3('frontier').worldDemandT / 1e6, 0), fmt(nh3('frontier').priceUsdPerKg, 2), fmt(urea('frontier').worldDemandT / 1e6, 0), fmt(urea('frontier').priceUsdPerKg, 2)],
    [`**At today's PV no loop makes green ammonia ${nh3('todayElecLoop').status === 'blocked' ? 'feasible' : 'BLOCKED?'}**: with the lean electrolyzer and loop it costs \${}/kg against \${}, and electricity alone is \${}/kg.`, fmt(nh3('todayElecLoop').lcopUsdPerKg, 2), fmt(nh3('todayElecLoop').priceUsdPerKg, 2), fmt(nh3('todayElecLoop').costBreakdownUsdPerKg.energy, 2)],
    ['The lean loop removes the equipment blocker (${} → ${})', fmt(item(nh3('todayElec'), 'ammonia'), 2), fmt(item(nh3('todayElecLoop'), 'ammonia'), 2)],
    [`**At the frontier ammonia is ${nh3('frontierRecipes').status} even on the recipe**`],
    (() => {
      // Whether the urea row makes its ammonia in-house (a co-located green-ammonia chain) or buys it.
      const own = name => urea(name).costItems.some(i => i.id === 'ammonia-feed' && i.supplierId);
      const place = name => app().FoundrySites.SITES.find(s => s.id === urea(name).siteId).name.split(',')[0];
      const today = own('todayElecLoop') && !own('todayElec')
        ? [`At today's PV urea is made from bought ammonia (\`${urea('todayElec').pathwayId}\` pathway, \${}/kg at ${place('todayElec')}); with the lean loop it makes its own at ${place('todayElecLoop')}, for \${}/kg`, fmt(urea('todayElec').lcopUsdPerKg, 3), fmt(urea('todayElecLoop').lcopUsdPerKg, 3)]
        : [`At today's PV urea is made from ${own('todayElecLoop') ? 'its own' : 'bought'} ammonia (\`${urea('todayElecLoop').pathwayId}\` pathway)${urea('todayElecLoop').lcopUsdPerKg === urea('todayElec').lcopUsdPerKg ? ', so the loop does not move it' : ''}`];
      return [`${today[0]}; at the frontier \`${urea('frontier').pathwayId}\` makes its own ammonia, and the lean loop takes it from \${} to \${}/kg`, ...today.slice(1), fmt(urea('frontierNoLoop').lcopUsdPerKg, 3), fmt(urea('frontier').lcopUsdPerKg, 3)];
    })(),
    [`so even today's preset ${nh3('frontierTodayFlex').lcopUsdPerKg < nh3('frontierTodayBase').lcopUsdPerKg ? 'gains' : 'LOSES'} from sun-following`],
    ['The lean loop takes it from ${} to ${}/kg', fmt(nh3('frontierNoLoop').lcopUsdPerKg, 3), fmt(nh3('frontier').lcopUsdPerKg, 3)],

    // Architecture
    ['~{} kW at 1 t/day, ~{} MW at 100 t/day', fmt(makeupKW(L), 0), fmt(makeupKW(L100) / 1000, 1)],
    ['It is the largest energy user ({} kWh/kg) and the largest machine.', fmt(L.energyKWhPerKg.makeupCompression, 2)],
    ['GHSV {} h⁻¹ at {} bar: {} m³ catalyst per t/day', fmt.int(L.params.catalysts.fe.ghsvAt150Bar), fmt(L.loop.pressureBar, 0), fmt(L.loop.catalystM3PerTpd, 3)],
    ['shell, {} mm at Ø {} m for 1 t/day', fmt(L.loop.converterWallMm, 1), fmt(parseFloat(one(L, /^Converter shell/).note.split('Ø')[1]) / 1000, 2)],
    ['Feed–effluent exchanger ({} kW, {} m² per t/day', fmt(parseFloat(one(L, /^Feed–effluent/).note), 0), fmt(parseFloat(one(L, /^Feed–effluent/).note.split(', ')[1]), 1)],
    ['at a 40 °C desert site (no cooling water), {} kW per t/day', fmt(parseFloat(one(L, /^Air coolers \(steel\)/).note), 0)],
    ['An NH₃ vapour-compression chiller (COP {}) takes the gas to {} °C, leaving {}% NH₃ in the recycle.', fmt(L.loop.refrigerationCop, 2), fmt(L.loop.separatorC, 0), fmt.pct(L.loop.yIn, 2)],
    ['Recycle compressor ({} bar loop ΔP, {} kW per t/day)', fmt(L.params.loopDeltaPBar, 0), fmt(parseFloat(one(L, /^Recycle compressor/).note), 1)],
    ['are held at {}% of the loop; a small membrane on the purge returns {}% of its H₂', fmt.pct(L.params.loopInertFrac, 0), fmt.pct(L.params.purgeH2Recovery, 0)],
    ['{} kWh/kg NH₃; starts in minutes', fmt(L.byUnit.asu.kWhPerKg, 2)],
    ['a makeup-gas buffer ({} min of nameplate makeup gas', fmt(L.loop.bufferMinutes, 1)],
    ['keeps the beds above light-off (~350 °C for Fe) overnight ({} kWh/kg)', fmt(L.loop.standbyKWhPerKg, 3)],
    ['Per-plant instruments and engineering fall from ${} to ~${} per kg/day from 1 to 100 t/day.', fmt(fixedAt(1e3), 0), fmt(fixedAt(1e5), 0)],

    // BOM
    bomRow('Instruments, PLC/SIS, gas detection (bought)', 'ammonia', '—', /^Instruments/, null, { kg: false, mfg: false }),
    bomRow('Engineering, HAZOP, permits (standard design)', 'ammonia', '—', /^Engineering/, null, { kg: false, mfg: false }),
    bomRow('HP valves (bought)', 'ammonia', '—', /^HP valves/, null, { kg: false, mfg: false }),
    [`| Assembly labour (${fmt(parseFloat(one(L, /^Assembly labour/, 'ammonia').note), 0)} h) | ammonia | — | — | — | — | {} |`, fmt(one(L, /^Assembly labour/, 'ammonia').usd, 2)],
    bomRow('PSA valves, O₂ analyser, deoxo, controls', 'asu', '—', /^PSA valves/, null, { kg: false, mfg: false }),
    [`| Makeup compressor (${fmt(makeupKW(L), 0)} kW) | ammonia | steel | {} | {} | {} | {} |`, ...bomRow('', '', '', /^Makeup compressor/).slice(1)],
    bomRow('Piping, fittings', 'ammonia', 'stainless', /^Piping/),
    bomRow('Skid / structure', 'ammonia', 'steel', /^Skid/, 'ammonia'),
    bomRow('Assembly labour', 'asu', '—', /^Assembly labour/, 'asu', { kg: false, mfg: false }),
    [`| Air coolers (${fmt(parseFloat(one(L, /^Air coolers \(steel\)/).note), 0)} kW) | ammonia | steel + Al | {} | {} | {} | {} |`, kgFmt(bomSum(L, /^Air coolers/, 'kg')), fmt(bomSum(L, /^Air coolers/, 'usdMaterials'), 2), String(L.params.manufacturing.airCoolers), fmt(bomSum(L, /^Air coolers/), 2)],
    [`| PSA air compressor (${fmt(parseFloat(one(L, /^PSA air compressor/).note), 1)} kW) | asu | steel | {} | {} | {} | {} |`, ...bomRow('', '', '', /^PSA air compressor/).slice(1)],
    [`| Chiller package (${fmt(parseFloat(one(L, /^Chiller package \(steel\)/).note), 0)} kW cooling) | ammonia | steel + Cu | {} | {} | {} | {} |`, kgFmt(bomSum(L, /^Chiller/, 'kg')), fmt(bomSum(L, /^Chiller/, 'usdMaterials'), 2), String(L.params.manufacturing.chiller), fmt(bomSum(L, /^Chiller/), 2)],
    sumRow('Foundations', 'both', 'concrete', /^Foundations/, String(L.params.manufacturing.civil)),
    [`| Makeup-gas ramp buffer (${one(L, /^Makeup-gas/).note.split(', ')[1]}) | ammonia | steel | {} | {} | {} | {} |`, ...bomRow('', '', '', /^Makeup-gas/).slice(1)],
    [`| Fe catalyst charge (${fmt(parseFloat(one(L, /^Catalyst charge/).note), 0)} kg) | ammonia | — | — | {} | — | {} |`, fmt(one(L, /^Catalyst charge/).usdMaterials, 2), fmt(one(L, /^Catalyst charge/).usd, 2)],
    bomRow('Drives (VFD)', 'ammonia', '—', /^Drives/, null, { kg: false, mfg: false }),
    bomRow('Adsorber vessels + receivers', 'asu', 'steel', /^Adsorber/),
    [`| Carbon molecular sieve (${fmt(parseFloat(one(L, /^Carbon molecular sieve/).note), 0)} kg) | asu | activated carbon | {} | {} | {} | {} |`, ...bomRow('', '', '', /^Carbon molecular sieve/).slice(1)],
    bomRow('Motors', 'ammonia', 'copper', /^Motors/),
    bomRow('Converter shell (Cr-Mo)', 'ammonia', 'steel', /^Converter shell/),
    bomRow('Skid / structure', 'asu', 'steel', /^Skid/, 'asu'),
    bomRow('Feed–effluent exchanger', 'ammonia', 'stainless', /^Feed–effluent/),
    bomRow('Converter internals', 'ammonia', 'stainless', /^Converter internals/),
    ['| Recycle compressor, PSA motor/dryer, heater, separator, cold exchanger | — | — | — | — | — | {} |', fmt(rest, 2)],
    ['| **Equipment** | | | | **{}** | | **{}** |', fmt(L.materialsUsdPerKgDay, 1), fmt(equipLean, 1)],
    ['| **Installed (× {})** | | | | | | **{}** |', fmt(L.params.installFactor, 2), fmt(L.installedUsdPerKgDay, 1)],
    ['At 1 t/day, {}% of the lean cost is bought-in instruments, valves, engineering and labour', fmt.pct(boughtLean / equipLean, 0)],
    ['hence the idiot index of {}× here and {}× at 100 t/day', ii(L.idiotIndex), ii(L100.idiotIndex)],

    // Risks, engine changes
    ['${} instruments and ${} engineering per kg/day at 1 t/day are targets', fmt(L.params.instrumentsUsdAt1tpd / 1000, 0), fmt(L.params.engineeringUsdAt1tpd / 1000, 0)],
    ['The today preset (${} and ${}) is what one-off projects pay', fmt(T.params.instrumentsUsdAt1tpd / 1000, 0), fmt(T.params.engineeringUsdAt1tpd / 1000, 0)],
    ['mass-produced industrial compressors ({}× steel) against {}× for small API-618', fmt(L.params.manufacturing.compressors, 0), fmt(T.params.manufacturing.compressors, 0)],
    ['its own floor ({} lean, {} today)', fmt(L.params.minTurndown, 1), fmt(T.params.minTurndown, 1)],
    ['this design falls ~{}× per decade from 1 to 10 t/day and only ~{}× per decade past 100 t/day', fmt(L.installedUsdPerKgDay / L10.installedUsdPerKgDay, 1), fmt(L100.installedUsdPerKgDay / L1000.installedUsdPerKgDay, 1)],
    ['multiplies equipment capex by the nameplate factor (~{}×); with economies of scale the flexible penalty is overstated by roughly {}^0.15 ≈ {}% for the loop', fmt(Math.max(...np), 1), fmt(Math.max(...np), 1), fmt.pct(Math.max(...np) ** 0.15 - 1, 0)],
  ];
}

module.exports = { scenarios, facts };
