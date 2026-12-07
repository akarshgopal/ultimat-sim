// Checked numbers in synthesis.md (scripts/doc-facts.cjs).
const D = require('../../engine/designs/synthesis.js');

const lean = D.PRESETS.lean.params;
const today = D.PRESETS.today.params;
const LEAN = { preset: 'lean', overrides: {} };
const TODAY = { preset: 'today', overrides: {} };
const LEAN_BASELOAD = { preset: 'lean', overrides: { operation: 'baseload' } };

const scenarios = {
  today: { base: 'today' },
  todayLean: { base: 'today', ds: { synthesis: LEAN } },
  frontierRecipe: { base: 'frontier', ds: { synthesis: null } },
  frontier: { base: 'frontier' },
};

// The flexible-vs-baseload table: plant economics at the best site (rankOpportunities), for each
// synthesis pathway, under each way of running the synthesis units. Built like doc-facts' scenarios.
const PATHWAYS = ['green-mto', 'mto', 'sabatier', 'methanol'];
let APP = null;
const app = () => (APP ??= require('../../scripts/lib/node-app.cjs').loadApp());
function configFor(base, synthesis, patchUnits) {
  const { Store } = app();
  const s = base === 'frontier' ? { ...Store.defaults(), ...Store.FRONTIER } : Store.defaults();
  const ds = { ...(s.ds || {}) };
  delete ds.synthesis;
  if (synthesis) ds.synthesis = synthesis;
  s.ds = ds;
  const config = Store.toConfig(s);
  config.build.allowPathways = null;
  if (patchUnits) config.designs = { ...config.designs, units: patchUnits(config.designs.units) };
  return config;
}
function rank(config, ids = PATHWAYS) {
  const a = app();
  const rows = a.FoundryCompany.rankOpportunities({ pathways: a.FoundryPathways.PATHWAYS, markets: a.FoundryMarkets.MARKETS, sites: a.FoundrySites.SITES, config }, { sizeMultiple: a.Store.RANK_SIZE_MULTIPLE, pathwayIds: ids });
  return Object.fromEntries(rows.map(r => [r.pathwayId, r]));
}
// Recipe capex, but flexible: a designed unit at capexFactor 1 with no materials floor (not squeezed).
const recipeFlexible = u => ({ ...u, methanol: { capexFactor: 1, flexible: true }, sabatier: { capexFactor: 1, flexible: true }, mto: { capexFactor: 1, flexible: true } });
const VARIANTS = {
  recipe: [null],
  todayPreset: [TODAY],
  leanBaseload: [LEAN_BASELOAD],
  lean: [LEAN],
  recipeFlexible: [null, recipeFlexible],
};

function facts({ board, fmt }) {
  const d = (P, unit, extra = {}) => D.design({ ...P, reactor: unit, ...extra });
  const LM = d(lean, 'methanol');
  const LS = d(lean, 'sabatier');
  const LT = d(lean, 'mto');
  const TM = d(today, 'methanol');
  const TS = d(today, 'sabatier');
  const TT = d(today, 'mto');
  const cols = [TM, LM, TS, LS, TT, LT];
  const part = (x, prefix) => {
    const p = x.parts.find(q => q.part.startsWith(prefix));
    if (!p) throw new Error(`no part ${prefix}`);
    return p;
  };
  const sum = (x, re, key) => x.parts.filter(q => re.test(q.part)).reduce((s, q) => s + q[key], 0);
  const usd = v => fmt(v, v < 100 ? 1 : 0);
  const matUsd = v => fmt.sig(v, v < 0.1 ? 2 : 3);
  const usdInt = v => (v < 100 ? fmt(v, 1) : fmt.int(v));
  const LO = D.simulatorOverride(lean);
  const TO = D.simulatorOverride(today);
  const LM30 = d(lean, 'methanol', { h2SupplyBar: 30 });
  const LMbase = d(lean, 'methanol', { operation: 'baseload' });
  const pSweep = D.sweep({ ...lean, reactor: 'methanol' }, 'pressureBar', [30, 50, 60, 70, 80, 100]);
  const atP = bar => pSweep.find(x => x.pressureBar === bar);
  const kWhSweep = D.sweep({ ...lean, reactor: 'methanol' }, 'pressureBar', [40, 45, 50, 55, 60, 65, 70]);
  const tSweep = D.sweep({ ...lean, reactor: 'methanol' }, 'temperatureC', [230, 270]);
  const sSweep = D.sweep({ ...lean, reactor: 'sabatier' }, 'pressureBar', [2, 5, 10, 20]);
  const ruCharge = part(LS, 'Catalyst charge').usd;
  const scaleOf = (P, unit, kg) => d(P, unit, { scaleKgPerDay: kg }).installedUsdPerKgDay;
  const accM3 = LT.standby.storedKWh * 3600 / (4.5 * 30 * 850);

  // Company simulator: plant cost per pathway, per variant, at today's PV and the frontier.
  const sim = {};
  for (const base of ['today', 'frontier']) {
    sim[base] = {};
    for (const [k, [syn, patch]] of Object.entries(VARIANTS)) sim[base][k] = rank(configFor(base, syn, patch));
  }
  const lcop = (base, k, pw) => sim[base][k][pw].lcopUsdPerKg;
  const simRow = (label, pw, base) => {
    const keys = Object.keys(VARIANTS);
    const v = keys.map(k => lcop(base, k, pw));
    const best = v.indexOf(Math.min(...v));
    const cells = keys.map((k, i) => (i === best ? '**{}**' : '{}') + (base === 'frontier' && k === 'recipeFlexible' ? ' (not squeezed)' : ''));
    return [`| ${label} | ${base === 'today' ? 'today PV' : 'frontier'} | ${cells.join(' | ')} |`, ...v.map(x => fmt(x, 3))];
  };

  // Break-even: the factor on the lean methanol and MTO capex at which the sun-following green-mto
  // plant costs what the lean baseload one does, at today's PV.
  const todayLeanConfig = configFor('today', LEAN);
  const baseloadCost = lcop('today', 'leanBaseload', 'green-mto');
  const scaled = k => u => ({ ...u, methanol: { ...u.methanol, capexFactor: u.methanol.capexFactor * k }, mto: { ...u.mto, capexFactor: u.mto.capexFactor * k } });
  const costAt = k => rank(configFor('today', LEAN, scaled(k)), ['green-mto'])['green-mto'].lcopUsdPerKg;
  let lo = 1;
  let hi = 20;
  for (let i = 0; i < 30; i++) {
    const mid = (lo + hi) / 2;
    if (costAt(mid) < baseloadCost) lo = mid; else hi = mid;
  }
  const breakEven = (lo + hi) / 2;
  const simUnits = todayLeanConfig.designs.units;
  const breakEvenMeoh = breakEven * simUnits.methanol.capexFactor * LM.recipe.atScale.usdPerKgDay;
  const breakEvenMto = breakEven * simUnits.mto.capexFactor * LT.recipe.atScale.usdPerKgDay;

  const gBase = sim.frontier.leanBaseload['green-mto'];
  const gFlex = sim.frontier.lean['green-mto'];
  const siteName = r => app().FoundrySites.SITES.find(s => s.id === r.siteId).name.split(',')[0];

  // Abundance scoreboard cells.
  const rowOf = (name, key) => {
    const r = board(name).rows.find(x => x.key === key);
    if (!r) throw new Error(`${name}: no row ${key}`);
    return r;
  };
  const cell = (name, key) => {
    const r = rowOf(name, key);
    const items = r.costItems.slice(0, 2);
    const head = `${r.status} {}× (${key === 'ethylene' ? `${r.pathwayId}, ` : ''}\${}: ${items.map(i => `${i.id} {}`).join(', ')})`;
    return [head, [fmt(r.costRatio, 2), fmt(r.lcopUsdPerKg, 3), ...items.map(i => fmt(i.usdPerKg, 2))]];
  };
  const sbRow = (label, name) => {
    const cs = ['methanol', 'methane:bulk-feedstock', 'ethylene'].map(k => cell(name, k));
    return [`| ${label} | ${cs.map(c => c[0]).join(' | ')} |`, ...cs.flatMap(c => c[1])];
  };
  const eth = name => rowOf(name, 'ethylene');
  const ch4 = name => rowOf(name, 'methane:bulk-feedstock');
  const meoh = name => rowOf(name, 'methanol');
  const lng = rowOf('frontier', 'methane:lng-asia');
  const unitItem = (name, key, id) => rowOf(name, key).costItems.find(i => i.id === id)?.usdPerKg ?? 0;
  const synUnitMax = Math.max(unitItem('frontier', 'methane:bulk-feedstock', 'sabatier'), unitItem('frontier', 'methanol', 'methanol'));
  const feasible = name => board(name).totals.feasibleShare;
  const ch4Market = app().FoundryMarkets.MARKETS.methane;

  return [
    // Why / short answer
    ['but ~{}× nameplate, so its installed', fmt(gFlex.utilization.flexNameplateFactor, 1)],
    ['At today\'s PV green-mto drops from ${} to ${}/kg; sun-following beats the lean baseload loop until methanol and MTO capex reach ~{}× the lean design.', fmt(lcop('today', 'recipe', 'green-mto'), 2), fmt(lcop('today', 'lean', 'green-mto'), 2), fmt(breakEven, 1)],
    ['On the abundance scoreboard at the frontier it drops from ${} to ${}/kg (cost ratio {} → {}).', fmt(eth('frontierRecipe').lcopUsdPerKg, 3), fmt(eth('frontier').lcopUsdPerKg, 3), fmt(eth('frontierRecipe').costRatio, 2), fmt(eth('frontier').costRatio, 2)],
    ['The reactor design moves methane ${} → ${}/kg and methanol ${} → ${}/kg.', fmt(ch4('frontierRecipe').lcopUsdPerKg, 3), fmt(ch4('frontier').lcopUsdPerKg, 3), fmt(meoh('frontierRecipe').lcopUsdPerKg, 3), fmt(meoh('frontier').lcopUsdPerKg, 3)],
    [`E-methanol is ${meoh('frontier').status}; ${ch4('frontier').status === 'blocked' ? 'e-methane is not cheap enough for bulk gas' : `e-methane is ${ch4('frontier').status} as bulk gas`}`],
    ['At today\'s PV the methane plant is firmed and the design moves it ~{}%.', fmt.pct(1 - ch4('todayLean').lcopUsdPerKg / ch4('today').lcopUsdPerKg, 0)],

    // Requirements
    ['~{} full-load h/day; hot standby ~{} h', fmt(gFlex.utilization.flexFullLoadHoursPerDay, 0), fmt(lean.offHoursPerDay ?? D.DEFAULTS.offHoursPerDay, 0)],
    ['The simulator oversizes it ~{}×', fmt(gFlex.utilization.flexNameplateFactor, 1)],
    ['≤ {}% of daily H₂ arrives below minimum load', fmt.pct(Math.max(LM.turndown.lostShare, LS.turndown.lostShare), 1)],
    ['Sabatier ≤ $100/kg/day at 5 t/day, ~${} at ≥ 50 t/day', fmt(scaleOf(lean, 'sabatier', 50000), 0)],
    ['At today\'s PV the break-even against baseload is ~{}× higher', fmt(breakEven, 1)],

    // Model
    ['(lean methanol {}, sabatier {}, MTO {}; today {}, {}, {})', fmt(LO.methanol.scaleExponent, 2), fmt(LO.sabatier.scaleExponent, 2), fmt(LO.mto.scaleExponent, 2), fmt(TO.methanol.scaleExponent, 2), fmt(TO.sabatier.scaleExponent, 2), fmt(TO.mto.scaleExponent, 2)],
    ['{} t MeOH/day (green-mto basis, {} kg methanol per kg of ethylene), {} t CH₄/day and {} t C₂H₄/day', fmt(LM.scaleKgPerDay / 1000, 0), fmt(LM.scaleKgPerDay / LT.scaleKgPerDay, 2), fmt(LS.scaleKgPerDay / 1000, 0), fmt(LT.scaleKgPerDay / 1000, 0)],
    ['the inert purge loses {}% of the carbon, and Sabatier\'s polish returns {}% of the unconverted CO₂ and H₂', fmt.pct(LM.model.b.purgeCarbonLoss, 0), fmt.pct(LS.model.b.polishRecovery, 0)],

    // Model results table
    ['| Scale | {} t/day | {} t/day | {} t/day | {} t/day | {} t C₂H₄/day | {} t/day |', ...cols.map(x => fmt(x.scaleKgPerDay / 1000, 0))],
    ['| Design | {} bar, {} mm tubes, single train, baseload | {} bar, {} mm × {} m tubes, {} modules, sun-following | {} bar, 3 adiabatic Ni beds + hot recycle ({}×) | {} bar, 2 cooled stages, 0.5% Ru, 280/240 °C, {} modules |',
      fmt(TM.model.pressureBar, 0), fmt(TM.model.b.tubeIdMm, 0), fmt(LM.model.pressureBar, 0), fmt(LM.model.b.tubeIdMm, 0), fmt(LM.model.b.tubeLengthM, 0), fmt.int(LM.turndown.modules),
      fmt(TS.model.pressureBar, 0), fmt(TS.model.recycleRatio, 1), fmt(LS.model.pressureBar, 0), fmt.int(LS.turndown.modules)],
    ['| Installed $/kg/day | **${}** | **${}** | **${}** | **${}** | **${}** | **${}** |', ...cols.map(x => usd(x.installedUsdPerKgDay))],
    ['| Recipe at this scale | ${} | ${} | ${} | ${} | ${} | ${} |', ...cols.map(x => fmt(x.recipe.atScale.usdPerKgDay, 0))],
    ['| Catalyst replacement PV | ${} | ${} | ${} | ${} | ${} | ${} |', ...cols.map(x => fmt(x.catalystReplacementPvUsdPerKgDay, 1))],
    ['| Override `capexFactor` | {} | **{}** | {} | **{}** | {} | **{}** |', ...cols.map(x => fmt(x.vsRecipe.capexFactor, 2))],
    ['| Override `materialsFactor` | {} | {} | {} | {} | {} | {} |', ...cols.map(x => fmt(x.vsRecipe.materialsFactor, 3))],
    ['| kWh/kg (recipe) | {} ({}) | {} ({}) | {} ({}) | {} ({}) | {} ({}) | {} ({}) |', ...cols.flatMap(x => [fmt(x.kWhPerKg, 2), fmt(x.recipe.kWhPerKg, 2)])],
    ['| `energyFactor` | {} | {} | {} | {} | {} | {} |', ...cols.map(x => fmt(x.vsRecipe.energyFactor, 2))],
    ['| Raw materials $/kg/day | {} | {} | {} | {} | {} | {} |', ...cols.map(x => fmt(x.materialsUsdPerKgDay, 2))],
    ['| Idiot index | {}× | {}× | {}× | {}× | {}× | {}× |', ...cols.map(x => fmt(x.idiotIndex, 1))],
    ['| Single pass / conversion | {}% (eq. {}%), recycle {}× | {}% (eq. {}%), recycle {}× | {}%, CH₄ {}% dry | {}%, CH₄ {}% dry |',
      fmt.pct(TM.model.passYield), fmt.pct(TM.model.eq.methanolYield), fmt(TM.model.recycleRatio, 1), fmt.pct(LM.model.passYield), fmt.pct(LM.model.eq.methanolYield), fmt(LM.model.recycleRatio, 1),
      fmt.pct(TS.model.conversion), fmt.pct(TS.model.ch4Purity), fmt.pct(LS.model.conversion), fmt.pct(LS.model.ch4Purity)],
    ['| Hot standby | — | {}% of daily exotherm, coasts {} K overnight (no heater) | — | {}% of exotherm, coasts {} K (no heater) | — | {}% of exotherm, {} K drop → {} m³ hot-water accumulator |',
      fmt.pct(LM.standby.shareOfExotherm), fmt(LM.standby.coastDropK, 0), fmt.pct(LS.standby.shareOfExotherm), fmt(LS.standby.coastDropK, 0), fmt.pct(LT.standby.shareOfExotherm), fmt(LT.standby.coastDropK, 0), fmt(accM3, 0)],

    // Bullets
    ['In lean methanol, tubes, shells and tubesheets are ${} of ${} per kg/day.', fmt(sum(LM, /^(Reactor tubes|Reactor shells|Tubesheets)/, 'usd'), 1), fmt(LM.installedUsdPerKgDay, 1)],
    ['The H₂ feed compressor (1 → {} bar) is ${}, install ${}, controls ${}, piping ${}.', fmt(LM.model.pressureBar, 0), fmt(part(LM, 'H₂ feed compressor').usd, 1), fmt(part(LM, 'Install').usd, 1), fmt(part(LM, 'Controls').usd, 1), fmt(part(LM, 'Loop piping').usd, 1)],
    ['Today\'s cost is mostly the {}× install factor and compressors at {}× their steel price.', fmt(today.installFactor, 1), fmt(today.manufacturing.compressor, 0)],
    ['It adds {} kWh/kg MeOH', fmt(LM.kWhParts.h2Compression, 2)],
    ['Feeding 30 bar H₂ cuts lean methanol to ${}/kg/day and {} kWh/kg', fmt(LM30.installedUsdPerKgDay, 1), fmt(LM30.kWhPerKg, 2)],
    ['Lean methanol costs ${} at 30 bar, ${} at 50, ${} at 60, ${} at 70 and ${}/kg/day at 100 bar.', ...[30, 50, 60, 70, 100].map(b => fmt(atP(b).installedUsdPerKgDay, 1))],
    ['kWh/kg bottoms out at ~{} near 50–60 bar', fmt(Math.min(...kWhSweep.map(x => x.kWhPerKg)), 2)],
    ['Per-pass yield is {}% / {}% / {}% / {}% at 30/50/60/80 bar, with recycle falling from {}× to {}×.', ...[30, 50, 60, 80].map(b => fmt.pct(atP(b).passYield)), fmt(atP(30).recycleRatio, 1), fmt(atP(80).recycleRatio, 1)],
    ['Higher temperature lowers the yield: {}% at 230 °C, {}% at 270 °C.', fmt.pct(tSweep[0].passYield), fmt.pct(tSweep[1].passYield)],
    ['Conversion stays ≥ {}% from 2 to 20 bar, while energy rises from {} kWh/kg at 2 bar to {} at 20 bar', fmt.pct(Math.min(...sSweep.map(x => x.conversion))), fmt(sSweep[0].kWhPerKg, 2), fmt(sSweep[3].kWhPerKg, 2)],
    ['At 100 t/day the Ru charge (${}) and its replacements (${} PV)', fmt(ruCharge, 1), fmt(LS.catalystReplacementPvUsdPerKgDay, 1)],
    ['Lean methanol run baseload is ${}/kg/day against ${} sun-following', fmt(LMbase.installedUsdPerKgDay, 1), fmt(LM.installedUsdPerKgDay, 1)],
    ['catalyst life × 0.75 adds ~${} of replacement PV', fmt(LM.catalystReplacementPvUsdPerKgDay - LMbase.catalystReplacementPvUsdPerKgDay, 1)],
    ['methanol {} / {} at 500 kg/day; {} / {} at 5 t/day; {} / {} at 50 t/day; {} / {} at {} t/day; {} / {} at 2,000 t/day. Sabatier {} / {} at 500 kg/day; {} / {} at 5 t/day; {} / {} at 50 t/day. MTO {} / {} at 5 t/day; {} / {} at 100 t/day.',
      ...[500, 5000, 50000].flatMap(kg => [usdInt(scaleOf(lean, 'methanol', kg)), usdInt(scaleOf(today, 'methanol', kg))]),
      usdInt(scaleOf(lean, 'methanol', LM.scaleKgPerDay)), usdInt(scaleOf(today, 'methanol', LM.scaleKgPerDay)), fmt(LM.scaleKgPerDay / 1000, 0),
      usdInt(scaleOf(lean, 'methanol', 2e6)), usdInt(scaleOf(today, 'methanol', 2e6)),
      ...[500, 5000, 50000].flatMap(kg => [usdInt(scaleOf(lean, 'sabatier', kg)), usdInt(scaleOf(today, 'sabatier', kg))]),
      ...[5000, 100000].flatMap(kg => [usdInt(scaleOf(lean, 'mto', kg)), usdInt(scaleOf(today, 'mto', kg))])],

    // Company simulator table
    simRow('green-mto (ethylene)', 'green-mto', 'today'),
    simRow('green-mto (ethylene)', 'green-mto', 'frontier'),
    simRow('mto (purchased MeOH)', 'mto', 'today'),
    simRow('mto (purchased MeOH)', 'mto', 'frontier'),
    simRow('sabatier (methane)', 'sabatier', 'today'),
    simRow('sabatier (methane)', 'sabatier', 'frontier'),
    simRow('methanol', 'methanol', 'today'),
    simRow('methanol', 'methanol', 'frontier'),
    [`- **Lean, baseload** (${siteName(gBase)}): {} MWh of battery plus a \${}M H₂ buffer ({} t H₂), \${}M of firming storage next to \${}M of PV, output factor {}.`,
      fmt(gBase.utilization.batteryKWh / 1000, 0), fmt(gBase.utilization.bufferUsd / 1e6, 2), fmt(gBase.utilization.buffers.find(b => b.substance === 'H2').kg / 1000, 1), fmt(gBase.utilization.storageUsd / 1e6, 1), fmt(gBase.capex.pv / 1e6, 1), fmt(gBase.utilization.outputFactor, 2)],
    [`- **Lean, sun-following** (${siteName(gFlex)}): no battery or buffer, {}× nameplate on {} full-load h/day, output factor {}, PV \${}M.`,
      fmt(gFlex.utilization.flexNameplateFactor, 1), fmt(gFlex.utilization.flexFullLoadHoursPerDay, 1), fmt(gFlex.utilization.outputFactor, 2), fmt(gFlex.capex.pv / 1e6, 1)],
    ['sun-following beats the lean baseload loop until methanol and MTO capex reach ~{}× the lean `capexFactor` (~${} per kg MeOH/day and ~${} per kg C₂H₄/day).', fmt(breakEven, 1), fmt(breakEvenMeoh, 0), fmt(breakEvenMto, 0)],
    ['so {}× nameplate is nearly free', fmt(gFlex.utilization.flexNameplateFactor, 1)],
    ['the synthesis unit is ≤ ${}/kg of methane or methanol', fmt(synUnitMax, 2)],

    // Abundance scoreboard
    ['| | e-methanol ({} Mt, ${}) | methane, feedstock tier ({} Gt, ${}) | ethylene ({} Mt, ${}) |', fmt(meoh('frontier').worldDemandT / 1e6, 0), fmt(meoh('frontier').priceUsdPerKg, 2), fmt(ch4('frontier').worldDemandT / 1e9, 1), fmt(ch4('frontier').priceUsdPerKg, 2), fmt(eth('frontier').worldDemandT / 1e6, 0), fmt(eth('frontier').priceUsdPerKg, 2)],
    sbRow('Today, recipe', 'today'),
    sbRow('Today, lean synthesis only', 'todayLean'),
    sbRow('Frontier, every lean design except synthesis', 'frontierRecipe'),
    sbRow('Frontier, every lean design', 'frontier'),
    (fmt.pct(feasible('frontier')) === fmt.pct(feasible('frontierRecipe'))
      ? ['The synthesis design does not change the frontier feasible share ({}%)', fmt.pct(feasible('frontier'))]
      : ['The synthesis design moves the frontier feasible share from {}% to {}%', fmt.pct(feasible('frontierRecipe')), fmt.pct(feasible('frontier'))]),
    ['ethylene\'s energy line (${} → ${}/kg)', fmt(eth('frontierRecipe').costBreakdownUsdPerKg.energy, 3), fmt(eth('frontier').costBreakdownUsdPerKg.energy, 3)],
    [`Ethylene is ${eth('frontier').status === eth('frontierRecipe').status ? `${eth('frontier').status} either way` : `${eth('frontierRecipe').status} without the design and ${eth('frontier').status} with it`}; its scoreboard cost carries \${}/kg of O₂ credit the world oxygen market cannot absorb`, fmt(eth('frontier').unsellableCoproductUsdPerKg, 3)],
    [`Methane's feedstock tier ({}% of the tonnage) stays ${ch4('frontier').status}; the Asian LNG tier (\${}/kg) is ${lng.status} at {}×`, fmt.pct(ch4Market.priceLadder.find(t => t.id === 'bulk-feedstock').share, 0), fmt(lng.priceUsdPerKg, 2), fmt(lng.costRatio, 2)],

    // Architecture
    ['(~{} t/day at the {} t/day scale, {} modules)', fmt(LM.scaleKgPerDay / LM.turndown.modules / 1000, 0), fmt(LM.scaleKgPerDay / 1000, 0), fmt.int(LM.turndown.modules)],
    ['{} tubes in all, {} mm ID × {} m, {} mm carbon-steel walls at {} bar, in {} Ø{} m shells; steam at {} °C / {} bar; tubesheets ~{} mm.',
      fmt.int(LM.model.reactor.nTubes), fmt(LM.model.b.tubeIdMm, 0), fmt(LM.model.b.tubeLengthM, 0), fmt(LM.model.reactor.wallMm, 1), fmt(LM.model.pressureBar, 0), fmt.int(LM.model.reactor.shells), fmt(LM.model.reactor.shellDiameterM, 1),
      fmt(LM.model.temperatureC - LM.model.b.coolantDeltaK, 0), fmt(LM.model.shellBar, 0), fmt(LM.model.reactor.tubesheetMm, 0)],
    ['Cu/ZnO/Al₂O₃ catalyst (~{} m³ per module)', fmt(LM.model.vCatM3 / LM.turndown.modules, 1)],
    ['VFD-driven recip compressors for H₂ ({} stages from 1 bar)', fmt.int(LM.model.compressors.find(c => c.name.startsWith('H₂')).stages)],
    ['(night loss {}% of the day\'s exotherm, {} K coast)', fmt.pct(LM.standby.shareOfExotherm), fmt(LM.standby.coastDropK, 0)],
    ['and the accumulator ({}% of the exotherm)', fmt.pct(LT.standby.shareOfExotherm)],

    // BOM
    ['| Install (×{}) | — | — | — | — | {} |', fmt(lean.installFactor ?? D.DEFAULTS.installFactor, 1), fmt(part(LM, 'Install').usd, 2)],
    ...[
      ['H₂ feed compressor (1 → 60 bar, 4 stages)', 'steel', 'H₂ feed compressor'],
      ['Loop piping, valves, structure', 'steel', 'Loop piping'],
      ['Catalyst charge (Cu/ZnO/Al₂O₃)', 'Cu, Zn, alumina', 'Catalyst charge'],
      ['CO₂ feed compressor', 'steel', 'CO₂ feed compressor'],
      ['Foundations', 'concrete', 'Foundations'],
      ['Recycle compressor', 'steel', 'Recycle compressor'],
      ['MVR vapour compressor', 'steel', 'MVR vapour compressor'],
      ['Flash drums', 'steel', 'Flash drums'],
      ['Reactor tubes', 'steel', 'Reactor tubes'],
      ['Reactor shells + heads', 'steel', 'Reactor shells'],
    ].map(([label, mat, prefix]) => {
      const p = LM.parts.find(q => q.part === prefix) || part(LM, prefix);
      return [`| ${label} | ${mat} | {} | {} | {} | {} |`, fmt.sig(p.kg, 2), matUsd(p.usdMaterials), String(p.manufacturing), fmt(p.usd, 2)];
    }),
    ['| Controls, analyzers, safety, engineering ({} trains) | — | — | — | — | {} |', fmt.int(LM.turndown.modules), fmt(part(LM, 'Controls').usd, 2)],
    ['| Variable-speed drives (${}/kW) | — | — | — | — | {} |', fmt(D.DEFAULTS.vfdUsdPerKW, 0), fmt(part(LM, 'Variable-speed').usd, 2)],
    ['| Heat exchangers ({} m² per t/day) | steel | {} | {} | {} | {} |', fmt(LM.model.hxM2 / LM.scaleKgPerDay * 1000, 0), fmt.sig(part(LM, 'Heat exchangers').kg, 2), matUsd(part(LM, 'Heat exchangers').usdMaterials), String(part(LM, 'Heat exchangers').manufacturing), fmt(part(LM, 'Heat exchangers').usd, 2)],
    ['| Motors (copper + iron, all machines) | copper, steel | {} | {} | 3 | {} |', fmt.sig(sum(LM, / motor/, 'kg'), 2), fmt.sig(sum(LM, / motor/, 'usdMaterials'), 2), fmt(sum(LM, / motor/, 'usd'), 2)],
    ['| Assembly & commissioning labour | — | — | — | — | {} |', fmt(part(LM, 'Assembly').usd, 2)],
    ['| Packing, column, tubesheets, insulation | stainless, steel, refractory | {} | {} | 2–3 | {} |', ...['kg', 'usdMaterials'].map(k => fmt.sig(sum(LM, /^(Distillation column|Structured packing|Tubesheets|Insulation)/, k), 2)), fmt(sum(LM, /^(Distillation column|Structured packing|Tubesheets|Insulation)/, 'usd'), 2)],
    ['| Turndown H₂ buffer ({} kg) | — | — | — | — | {} |', fmt(LM.turndown.h2BufferKg, 0), fmt(part(LM, 'Turndown').usd, 2)],
    ['| **Total installed** | | | **{}** | | **{}** |', fmt(LM.materialsUsdPerKgDay, 2), fmt(LM.installedUsdPerKgDay, 1)],
    ['| Catalyst replacements (PV) | | | | | +{} → {} in the override |', fmt(LM.catalystReplacementPvUsdPerKgDay, 1), fmt(LM.capexUsdPerKgDay, 1)],
    ['Where today\'s ${} goes instead: install at {}× equipment (${}), one stick-built train\'s controls and engineering (${}), compressors at {}× their steel (${}), piping at {}× equipment steel and heavy foundations (${}).',
      fmt(TM.installedUsdPerKgDay, 0), fmt(today.installFactor, 1), fmt(part(TM, 'Install').usd, 0), fmt(part(TM, 'Controls').usd, 0), fmt(today.manufacturing.compressor, 0), fmt(sum(TM, /compressor$/, 'usd'), 1), fmt(today.pipingSteelFraction, 0), fmt(sum(TM, /^(Loop piping|Foundations)/, 'usd'), 1)],
    ['which deletes most of the ${} H₂ compressor and {} kWh/kg', fmt(part(LM, 'H₂ feed compressor').usd, 1), fmt(LM.kWhPerKg - LM30.kWhPerKg, 2)],

    // Build plan, risks, engine changes
    ['(model: lean ~${} at 5 t/day, plus a first-of-kind margin)', fmt(scaleOf(lean, 'methanol', 5000), 0)],
    ['almost half of lean Sabatier\'s override (${} of ${} per kg/day)', fmt(ruCharge + LS.catalystReplacementPvUsdPerKgDay, 1), fmt(LS.capexUsdPerKgDay, 1)],
    ['lean methanol has ~{}× headroom before sun-following stops paying', fmt(breakEven, 1)],
    ['costs the methanol loop {} kWh/kg and ${}/kg/day of compression', fmt(LM.kWhParts.h2Compression, 2), fmt(part(LM, 'H₂ feed compressor').usd, 1)],
    ['The lean bottom-up {} kWh/kg', fmt(LT.kWhPerKg, 2)],
    ['the today preset carries {} kWh/kg of other utilities', fmt(today.mto.otherUtilitiesKWhPerKg, 2)],
    ['Treat `energyFactor` {} as optimistic', fmt(LT.vsRecipe.energyFactor, 2)],
    ['({} kWh/kg CH₄ at 240–280 °C)', fmt(LS.model.exothermKWhPerKg, 2)],
  ];
}

module.exports = { scenarios, facts };
