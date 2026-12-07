// Checked numbers in dri-shaft.md (scripts/doc-facts.cjs).
const fs = require('node:fs');
const path = require('node:path');
const D = require('../../engine/designs/dri-shaft.js');
const THERMAL_USD = require('../../engine/utilization.js').DEFAULTS.thermal.usdPerKWh;
const BATTERY = require('../../engine/utilization.js').DEFAULTS.battery;

const ID = 'dri-shaft';
const lean = D.PRESETS.lean.params;
const today = D.PRESETS.today.params;
// Steel rows only: the scoreboard restricted to the two DRI pathways gives the same steel row, in a fraction of the time.
const STEEL = { build: { allowPathways: ['h2-dri', 'green-h2-dri'] } };
const DESIGN_IDS = fs.readdirSync(path.join(__dirname, '../../engine/designs')).filter(f => f.endsWith('.js'))
  .map(f => require(`../../engine/designs/${f}`)).filter(m => m.PRESETS?.lean).map(m => m.id);
const shaft = entry => ({ [ID]: entry });
const set = (preset, overrides = {}) => ({ preset, overrides });

const scenarios = {
  today: { base: 'today' },
  frontier: { base: 'frontier' },
  sToday: { base: 'today', config: STEEL },
  sTodayDesign: { base: 'today', ds: shaft(set('today')), config: STEEL },
  sTodayBattery: { base: 'today', ds: shaft(set('lean', { firming: 'battery' })), config: STEEL },
  sTodaySun: { base: 'today', ds: shaft(set('sunFollowing')), config: STEEL },
  sTodayLean: { base: 'today', ds: shaft(set('lean')), config: STEEL },
  sFrontier: { base: 'frontier', config: STEEL },
  sFrontierRecipe: { base: 'frontier', ds: shaft(null), config: STEEL },
  sFrontierDesign: { base: 'frontier', ds: shaft(set('today')), config: STEEL },
  sFrontierBattery: { base: 'frontier', ds: shaft(set('lean', { firming: 'battery' })), config: STEEL },
  sFrontierSun: { base: 'frontier', ds: shaft(set('sunFollowing')), config: STEEL },
  sFrontierRecipesOnly: { base: 'frontier', ds: Object.fromEntries(DESIGN_IDS.map(id => [id, null])), config: STEEL },
};

function facts({ board, fmt }) {
  const L = D.design(lean);
  const T = D.design(today);
  const SF = D.design(D.PRESETS.sunFollowing.params);
  const ovL = D.simulatorOverride(lean)['hydrogen-dri'];
  const ovT = D.simulatorOverride(today)['hydrogen-dri'];
  const at = (over, p = lean) => D.design({ ...p, ...over });
  const steel = name => board(name).row('steel');
  const ratio = name => fmt(steel(name).costRatio, 2);
  // The heat store against the other two ways to run the shaft: cheapest, or how far behind the cheapest.
  const modeVerdict = (store, others) => {
    const best = Math.min(...others.map(n => steel(n).lcopUsdPerKg));
    const gap = steel(store).lcopUsdPerKg / best - 1;
    if (gap <= 0) return 'the cheapest';
    return gap < 0.01 ? 'within 1% of the cheapest' : `${fmt.pct(gap, 0)}% behind the cheapest`;
  };
  const item = (name, id) => {
    const it = steel(name).costItems.find(x => x.id === id);
    if (!it) throw new Error(`${name}: no cost item ${id}`);
    return fmt(it.usdPerKg, 3);
  };
  const part = (d, prefix) => {
    const p = d.bom.find(x => x.part.startsWith(prefix));
    if (!p) throw new Error(`no part ${prefix}`);
    return p;
  };
  const sum = (d, prefixes, key) => prefixes.reduce((s, x) => s + part(d, x)[key], 0);
  const plant = lean.plantKgFePerDay ?? D.DEFAULTS.plantKgFePerDay;
  const tons = v => fmt.int(Number(v.toPrecision(3)));
  const inlet = [800, 850, 900, 950, 1000].map(t => at({ gasInletC: t }));
  const recup = [0, 0.5, 0.7, 0.85].map(e => at({ recuperatorEffectiveness: e }));
  const press = [1.3, 2.5, 5].map(b => at({ shaftPressureBarAbs: b }));
  const sizes = [25e3, 1e5, 3e5, 1e6, 5e6];
  const scaleL = sizes.map(s => at({ plantKgFePerDay: s }));
  const scaleT = sizes.map(s => at({ plantKgFePerDay: s }, today));
  const mods = [50e3, 250e3, 1e6].map(m => [at({ plantKgFePerDay: 1e6, shaftMaxKgFePerDay: m }), at({ plantKgFePerDay: 1e6, shaftMaxKgFePerDay: m }, today)]);
  const h2c = at({ preheat: 'h2-combustion' });
  const fe65 = at({ pelletFeFraction: 0.65 });
  const at10 = at({ plantKgFePerDay: 1e4 });
  const heatShare = L.energy.heater / L.kWhPerKg;
  const storeKWh = L.balance.heatDutyKWhPerKg * plant / 24 * 16;
  const hardwareT = (T.equipmentUsd - part(T, 'Instruments').usd * plant) / plant;
  const leanCostToday = steel('sTodayLean').lcopUsdPerKg;
  const ore = steel('sTodayLean').costItems.find(x => x.id === 'iron-ore').usdPerKg;
  const scaled5000 = L.installedUsdPerKgDay * (50) ** (ovL.scaleExponent - 1);
  const pct = v => fmt.pct(v, 1);
  return [
    // Why this unit
    ['market at ${}/kg. At today\'s PV it is blocked at {}× price; after the DR-grade concentrate (${}/kg Fe) the `hydrogen-dri` unit\'s equipment is the largest item (${}/kg), ahead of energy (${}, mostly',
      fmt(steel('sToday').priceUsdPerKg, 2), ratio('sToday'), item('sToday', 'iron-ore'), item('sToday', 'hydrogen-dri'), item('sToday', 'energy')],
    ['and ${} per kg/day after the engine\'s scale factor at 100 t/day', fmt(L.recipeUsdPerKgDay, 0)],
    // Requirements
    ['ΔH = {} kWh/kg is the floor', fmt(D.THERMO_MIN_KWH_PER_KG, 3)],
    ['| Condensate (~{} kg/kg Fe) goes back', fmt(L.balance.waterKgPerKg, 2)],
    // Model results
    ['| Installed | **${} per kg/day** (${} per t/yr) | **${} per kg/day** (${} per t/yr) |', fmt(T.installedUsdPerKgDay, 0), fmt.int(T.installedUsdPerTonneYear), fmt(L.installedUsdPerKgDay, 0), fmt.int(L.installedUsdPerTonneYear)],
    ['| Recipe at this size | ${} per kg/day (capexFactor **{}**) | ${} (capexFactor **{}**) |', fmt(T.recipeUsdPerKgDay, 0), fmt(T.vsRecipe.capexFactor, 2), fmt(L.recipeUsdPerKgDay, 0), fmt(L.vsRecipe.capexFactor, 3)],
    ['| Raw materials | ${} per kg/day | ${} per kg/day |', fmt(T.materialsUsdPerKgDay, 1), fmt(L.materialsUsdPerKgDay, 1)],
    ['| Idiot index | {}× | {}× ({}× at 5,000 t/day) |', fmt(T.idiotIndex, 0), fmt(L.idiotIndex, 0), fmt(scaleL[4].idiotIndex, 0)],
    ['| Energy | {} kWh/kg (energyFactor {}) | **{} kWh/kg** (energyFactor **{}**) |', fmt(T.kWhPerKg, 3), fmt(T.vsRecipe.energyFactor, 2), fmt(L.kWhPerKg, 3), fmt(L.vsRecipe.energyFactor, 2)],
    ['| Heater / compressors | {} / {} kWh/kg | {} / {} kWh/kg |', fmt(T.energy.heater, 3), fmt(T.energy.compressor, 3), fmt(L.energy.heater, 3), fmt(L.energy.compressor, 3)],
    ['| Shaft | {} m bore × {} m, {} t Fe/h/m², {} h residence | {} m bore × {} m, {} t Fe/h/m², {} h residence |',
      fmt(T.shaft.boreDiameterM, 2), fmt(T.shaft.heightM, 0), fmt(T.params.productivityTPerHPerM2, 0), fmt(T.params.residenceHours, 0),
      fmt(L.shaft.boreDiameterM, 2), fmt(L.shaft.heightM, 0), fmt(L.params.productivityTPerHPerM2, 0), fmt(L.params.residenceHours, 1)],
    ['| H₂ loop | λ {} ({}% H₂ used per pass), no recuperator, top gas {} °C | λ {} ({}% per pass), recuperator ε {} ({} m²), top gas {} °C → recycle preheated to {} °C |',
      fmt(T.balance.lambda, 2), fmt.pct(T.balance.h2Utilization, 0), fmt(T.balance.topGasC, 0), fmt(L.balance.lambda, 2), fmt.pct(L.balance.h2Utilization, 0),
      fmt(L.params.recuperatorEffectiveness, 1), fmt(L.balance.recuperatorM2, 0), fmt(L.balance.topGasC, 0), fmt(L.balance.recuperatorOutC, 0)],
    ['| Gas preheat | {} MW AC heater + SCR, {} °C | DC-direct elements, {} °C; {} MW of elements', fmt(T.heaterKW / 1000, 1), fmt(T.params.gasInletC, 0), fmt(L.params.gasInletC, 0), fmt(L.heaterKW * L.params.sunNameplateFactor / 1000, 0)],
    ['Sun-following variant: ${} per kg/day, {} kWh/kg', fmt(SF.installedUsdPerKgDay, 0), fmt(SF.kWhPerKg, 3)],
    ['| Override `materialsFactor` | {} | {} |', fmt(ovT.materialsFactor, 4), fmt(ovL.materialsFactor, 4)],
    // Heat and mass balance
    ['Pellets are {} kg at {}% Fe. H₂ consumption is {} kg ({}% metallization) with {} kg circulated; gas flow {} Nm³/t. The gas heater supplies {} kWh, which goes to the reaction ({}), hot HBI at discharge ({}), shell loss ({})',
      fmt(L.balance.pelletKgPerKg, 2), fmt.pct(L.params.pelletFeFraction, 1), fmt(L.balance.h2ConsumedKgPerKg, 3), fmt.pct(L.params.metallization, 0), fmt(L.balance.h2CirculatedKgPerKg, 3), tons(L.balance.gasNm3PerT),
      fmt(L.balance.heatDutyKWhPerKg, 2), fmt(L.balance.reactionKWhPerKg, 3), fmt(L.balance.dischargeHeatKWhPerKg, 3), fmt(L.balance.shellLossKWhPerKg, 3)],
    ['The thermodynamic floor is ΔH°₂₉₈ = {} kWh/kg Fe', fmt(D.THERMO_MIN_KWH_PER_KG, 3)],
    ['The H₂ balance needs λ ≥ {} for the Fe/FeO equilibrium', fmt(L.balance.lambdaEquilibrium, 2)],
    ['and λ ≥ {} to carry the reaction and discharge heat', fmt(L.balance.lambdaHeat, 2)],
    // Levers
    ['**Design levers (lean baseline, {} kWh/kg):**', fmt(L.kWhPerKg, 3)],
    ['{} kWh/kg at 800 °C (heat-limited, λ {}), {} at 850, {} at 900, {} at 950, {} at 1,000.', fmt(inlet[0].kWhPerKg, 3), fmt(inlet[0].balance.lambda, 2), ...inlet.slice(1).map(d => fmt(d.kWhPerKg, 3))],
    ['ε 0 → {}, 0.5 → {}, 0.7 → {}, 0.85 → {} kWh/kg. The exchanger costs ~${} per kg/day', ...recup.map(d => fmt(d.kWhPerKg, 3)), fmt(part(L, 'Recuperator').usd, 1)],
    ['saves ~${} per kg/day of heater but burns {} kg H₂/kg Fe (+{}% H₂ use): {} kWh-equivalent/kg against {} for electric heating',
      fmt(L.installedUsdPerKgDay - h2c.installedUsdPerKgDay, 1), fmt(h2c.balance.h2BurnedKgPerKg, 3), fmt.pct(h2c.balance.h2BurnedKgPerKg / L.balance.h2ConsumedKgPerKg, 0), fmt(h2c.kWhPerKg, 2), fmt(L.kWhPerKg, 2)],
    ['at 1.3 bar abs the superficial gas velocity is {} m/s and the total {} kWh/kg; at 2.5 bar, {} m/s and {}; at 5 bar, {} m/s and {}.',
      fmt(press[0].shaft.gasUMPerS, 1), fmt(press[0].kWhPerKg, 3), fmt(press[1].shaft.gasUMPerS, 1), fmt(press[1].kWhPerKg, 3), fmt(press[2].shaft.gasUMPerS, 1), fmt(press[2].kWhPerKg, 3)],
    ['gas then lifts ≤ {}% of the burden weight', fmt.pct(L.shaft.liftRatio, 0)],
    // Scale
    ['| Lean, $ per kg/day (shafts) | {} ({}) | **{}** ({}) | {} ({}) | {} ({}) | {} ({}) |',
      fmt(scaleL[0].installedUsdPerKgDay, 0), scaleL[0].nShafts, fmt(scaleL[1].installedUsdPerKgDay, 0), scaleL[1].nShafts,
      fmt(scaleL[2].installedUsdPerKgDay, 1), scaleL[2].nShafts, fmt(scaleL[3].installedUsdPerKgDay, 1), scaleL[3].nShafts, fmt(scaleL[4].installedUsdPerKgDay, 1), scaleL[4].nShafts],
    ['| Today-style, $ per kg/day | {} | **{}** | {} | {} | {} (${}/t-yr',
      fmt.int(scaleT[0].installedUsdPerKgDay), fmt(scaleT[1].installedUsdPerKgDay, 0), fmt(scaleT[2].installedUsdPerKgDay, 0), fmt(scaleT[3].installedUsdPerKgDay, 0), fmt(scaleT[4].installedUsdPerKgDay, 0), fmt(scaleT[4].installedUsdPerTonneYear, 0)],
    ['| Recipe in the engine at that size | {} | {} | {} | {} | {} |', ...scaleL.map(d => fmt(d.recipeUsdPerKgDay, 0))],
    ['At 1,000 t/day, lean plants cost ${} per kg/day with {} × 50 t/day shafts, ${} with {} × 250 t/day and ${} with one {} m shaft; built today-style, ${}, ${} and ${}.',
      fmt(mods[0][0].installedUsdPerKgDay, 1), mods[0][0].nShafts, fmt(mods[1][0].installedUsdPerKgDay, 1), mods[1][0].nShafts, fmt(mods[2][0].installedUsdPerKgDay, 1), fmt(mods[2][0].shaft.boreDiameterM, 2),
      fmt(mods[0][1].installedUsdPerKgDay, 0), fmt(mods[1][1].installedUsdPerKgDay, 0), fmt(mods[2][1].installedUsdPerKgDay, 0)],
    ['(≤ {} m bore, truckable shell)', fmt(mods[1][0].shaft.boreDiameterM, 1)],
    ['the last {}% of scale economy', fmt.pct(1 - mods[2][0].installedUsdPerKgDay / mods[1][0].installedUsdPerKgDay, 0)],
    ['keeps the recipe at ${} per kg/day at any size, while a today-style build-up reaches large-plant cost at ~${}.', fmt(scaleL[4].recipeUsdPerKgDay, 0), fmt(scaleT[4].installedUsdPerKgDay, 0)],
    // Sun-following vs baseload
    ['~{} t refractory-and-burden thermal mass', fmt.sig((L.shaft.liningKg + L.shaft.burdenKg + L.shaft.shellKg) / 1000, 1)],
    ['hot standby adds {} kWh/kg', fmt(SF.energy.standby, 2)],
    ['{}% of the shaft\'s energy is gas preheat', fmt.pct(heatShare, 0)],
    ['the night\'s heat comes from a battery at ${} per usable kWh', fmt(BATTERY.usdPerKWh / BATTERY.depthOfDischarge, 0)],
    [`On cost the three are close. Per kg Fe: today $` + '{} battery-firmed, ${} sun-following and ${} on the heat store; at the frontier ${}, ${} and ${}. ' +
      `The heat store is ${modeVerdict('sTodayLean', ['sTodayBattery', 'sTodaySun'])} today and ${modeVerdict('sFrontier', ['sFrontierBattery', 'sFrontierSun'])} at the frontier`,
      ...['sTodayBattery', 'sTodaySun', 'sTodayLean', 'sFrontierBattery', 'sFrontierSun', 'sFrontier'].map(n => fmt(steel(n).lcopUsdPerKg, 3))],
    // Scoreboard
    ['| Today | recipe | blocked | h2-dri | {}× | concentrate {}, unit {}, energy {}, H₂ {} |', ratio('sToday'), item('sToday', 'iron-ore'), item('sToday', 'hydrogen-dri'), item('sToday', 'energy'), item('sToday', 'hydrogen-feed')],
    ['| Today | today design | blocked | h2-dri | {}× | concentrate {}, unit {}, energy {}, H₂ {} |', ratio('sTodayDesign'), item('sTodayDesign', 'iron-ore'), item('sTodayDesign', 'hydrogen-dri'), item('sTodayDesign', 'energy'), item('sTodayDesign', 'hydrogen-feed')],
    ['| Today | lean, battery-firmed | blocked | h2-dri | {}× | concentrate {}, H₂ {}, energy {}, unit {} |', ratio('sTodayBattery'), item('sTodayBattery', 'iron-ore'), item('sTodayBattery', 'hydrogen-feed'), item('sTodayBattery', 'energy'), item('sTodayBattery', 'hydrogen-dri')],
    ['| Today | lean, sun-following | blocked | h2-dri | {}× | concentrate {}, H₂ {}, energy {}, unit {} |', ratio('sTodaySun'), item('sTodaySun', 'iron-ore'), item('sTodaySun', 'hydrogen-feed'), item('sTodaySun', 'energy'), item('sTodaySun', 'hydrogen-dri')],
    ['| Today | **lean, heat store** | blocked | h2-dri | **{}×** | concentrate {}, H₂ {}, energy {}, other {}, unit {} |', ratio('sTodayLean'), item('sTodayLean', 'iron-ore'), item('sTodayLean', 'hydrogen-feed'), item('sTodayLean', 'energy'), item('sTodayLean', 'other'), item('sTodayLean', 'hydrogen-dri')],
    ['| Frontier | recipe | feasible | green-h2-dri | {}× | concentrate {}, other {}, energy {}, unit {} |', ratio('sFrontierRecipe'), item('sFrontierRecipe', 'iron-ore'), item('sFrontierRecipe', 'other'), item('sFrontierRecipe', 'energy'), item('sFrontierRecipe', 'hydrogen-dri')],
    ['| Frontier | today design | feasible | green-h2-dri | {}× |', ratio('sFrontierDesign')],
    ['| Frontier | lean, battery-firmed | feasible | green-h2-dri | {}× |', ratio('sFrontierBattery')],
    ['| Frontier | lean, sun-following | feasible | green-h2-dri | {}× |', ratio('sFrontierSun')],
    ['| Frontier | **lean, heat store** | feasible | green-h2-dri | **{}×** | concentrate {}, other {}, energy {}, unit {} |', ratio('sFrontier'), item('sFrontier', 'iron-ore'), item('sFrontier', 'other'), item('sFrontier', 'energy'), item('sFrontier', 'hydrogen-dri')],
    ['With recipes only, the frontier steel row is feasible at {}×.', ratio('sFrontierRecipesOnly')],
    ['feasible share of world tonnage ({}% today, {}% at the frontier)', pct(board('today').totals.feasibleShare), pct(board('frontier').totals.feasibleShare)],
    // What blocks steel
    ['the unit falls from the second-largest item (${}/kg) to ~${}/kg, about {}% of price', item('sToday', 'hydrogen-dri'), item('sTodayLean', 'hydrogen-dri'),
      fmt.pct(steel('sTodayLean').costItems.find(x => x.id === 'hydrogen-dri').usdPerKg / steel('sTodayLean').priceUsdPerKg, 0)],
    ['= **${}/kg Fe**, {}% of the lean cost today and {}% at the frontier', item('sTodayLean', 'iron-ore'), fmt.pct(ore / leanCostToday, 0), fmt.pct(ore / steel('sFrontier').lcopUsdPerKg, 0)],
    ['at 65% Fe kWh/kg rises from {} to {}', fmt(L.kWhPerKg, 3), fmt(fe65.kWhPerKg, 3)],
    ['**H₂** is next today: ${}/kg as purchased', item('sTodayLean', 'hydrogen-feed')],
    ['is small once it is stored as heat (~${}/kg)', fmt(steel('sTodayLean').costItems.find(x => x.id === 'energy').usdPerKg, 2)],
    // Architecture
    ['Lean standard module: {} m bore at 100 t/day, up to ~{} m at 250 t/day. About {} m tall: a {} m reduction zone ({} h at {} m/h burden descent)',
      fmt(L.shaft.boreDiameterM, 2), fmt(mods[1][0].shaft.boreDiameterM, 1), fmt(L.shaft.heightM, 0), fmt(L.shaft.reductionZoneM, 0), fmt(L.params.residenceHours, 1), fmt(L.shaft.descentMPerH, 1)],
    ['{} mm SA-516 shell', fmt(L.shaft.shellMm, 0)],
    ['{} bar abs at the top; Ergun bed pressure drop ~{} bar.', fmt(L.params.shaftPressureBarAbs, 1), fmt(L.shaft.bedDropBar, 1)],
    ['**Bustle → shaft → top gas** ({} °C', fmt(L.balance.topGasC, 0)],
    ['preheats the recycle gas to ~{} °C.', fmt(L.balance.recuperatorOutC, 0)],
    ['The store holds ~16 h of {} kWh/kg heater duty: ~{} MWh_th per 100 t/day, ~{} t of firebrick at a 600 K swing. The engine prices it at ${}/kWh_th today (~${} per kg/day)',
      fmt(L.balance.heatDutyKWhPerKg, 2), fmt(storeKWh / 1000, 0), fmt(storeKWh * 3600 / 600 / 1000, 0), fmt(THERMAL_USD, 0), fmt(storeKWh * THERMAL_USD / plant, 0)],
    ['Compressors, fans and the press (~{} kWh/kg)', fmt(L.kWhPerKg - L.energy.heater, 1)],
    // BOM
    ['| Engineering, permits, owner (per plant) | — | — | — | — | {} |', fmt(part(L, 'Engineering').usd, 2)],
    ['| Instruments, gas analysers, DCS/SIS, H₂ safety | — | — | — | — | {} |', fmt(part(L, 'Instruments').usd, 2)],
    ['| Installation (× 1.35) | — | — | — | — | {} |', fmt(part(L, 'Installation').usd, 2)],
    ...[
      ['Auxiliaries: N₂, flare, dust collection, HBI cooling, control room | steel', 'Auxiliaries: N₂'],
      ['Pellet handling | steel', 'Pellet handling'],
      ['Shaft refractory lining | refractory', 'Shaft refractory lining'],
      ['Hot briquetting press frame | steel', 'Hot briquetting press frame'],
      ['Auxiliaries, alloy service | stainless', 'Auxiliaries, alloy service'],
      ['Charging, seal legs, burden feeders | steel', 'Charging, seal legs'],
      ['Heater power copper | copper', 'Heater power copper'],
      ['Tower structure, platforms | steel', 'Tower structure'],
      ['Pellet yard pads | concrete', 'Pellet yard pads'],
      ['Press rolls/pockets | stainless (proxy for hot-work alloy)', 'Press rolls'],
      ['Foundations | concrete', 'Foundations'],
      ['Shaft shell | steel', 'Shaft shell'],
      ['Recycle + make-up compressors | steel', 'Recycle + make-up compressors'],
      ['Gas ducts and bustle main | steel', 'Gas ducts and bustle main'],
      ['Compressor motors | copper', 'Compressor motors'],
      ['Gas heater elements (sized for heat-store charging) | stainless (proxy for FeCrAl)', 'Gas heater elements'],
      ['Recuperator | stainless', 'Recuperator'],
    ].map(([label, prefix]) => {
      const p = part(L, prefix);
      return [`| ${label} | {} | {} | ${p.manufacturing} | {} |`, fmt(p.kg, 3), fmt(p.usdMaterials, 3), fmt(p.usd, 2)];
    }),
    ['| Heater power control (DC staging) | — | — | — | — | {} |', fmt(part(L, 'Heater power control').usd, 2)],
    ['| Heater shell, lining; duct lining; condenser; fins; cabling | steel, refractory, aluminium, copper | — | {} | 1.5–3 | {} |',
      fmt(sum(L, ['Gas heater shell', 'Gas heater lining', 'Duct lining', 'Knock-out condenser', 'Condenser fins', 'Motor power'], 'usdMaterials'), 2),
      fmt(sum(L, ['Gas heater shell', 'Gas heater lining', 'Duct lining', 'Knock-out condenser', 'Condenser fins', 'Motor power'], 'usd'), 2)],
    ['| **Total installed** | | | **{}** | | **{}** |', fmt(L.materialsUsdPerKgDay, 2), fmt(L.installedUsdPerKgDay, 1)],
    ['Where today\'s ${} goes instead: installation at {}× equipment (${}), engineering at ${}M per plant (${}), instruments and safety at ${}M (${}), hardware fabricated at 4–14× materials (~${})',
      fmt(T.installedUsdPerKgDay, 0), fmt(T.params.installFactor, 1), fmt(part(T, 'Installation').usd, 0), fmt(T.params.engineeringUsdPerPlant / 1e6, 0), fmt(part(T, 'Engineering').usd, 0),
      fmt(part(T, 'Instruments').usd * plant / 1e6, 0), fmt(part(T, 'Instruments').usd, 0), fmt(hardwareT, 0)],
    ['**At 100 t/day the hardware is under {}% of the cost.**', fmt(Math.ceil(hardwareT / T.installedUsdPerKgDay * 10) * 10, 0)],
    ['Engineering drops from ${}M to ${}M per plant, instruments and safety from ${}M to ${}M', fmt(T.params.engineeringUsdPerPlant / 1e6, 0), fmt(L.params.engineeringUsdPerPlant / 1e6, 1),
      fmt(part(T, 'Instruments').usd * plant / 1e6, 0), fmt(part(L, 'Instruments').usd * plant / 1e6, 1)],
    ['install factor {} → {}.', fmt(T.params.installFactor, 1), fmt(L.params.installFactor, 2)],
    ['**Recuperator and DC heaters:** −{} kWh/kg.', fmt(T.kWhPerKg - L.kWhPerKg, 2)],
    ['its {}× idiot index is mostly fixed costs that shrink with plant size ({}× at 5,000 t/day)', fmt(L.idiotIndex, 0), fmt(scaleL[4].idiotIndex, 0)],
    // Build plan
    ['H₂ (~{} t/day) from tube trailers', fmt(L.balance.h2ConsumedKgPerKg * 3, 2)],
    ['on PV + the lean electrolyzer (≈ {} t H₂/day)', fmt(L.balance.h2ConsumedKgPerKg * plant / 1000, 1)],
    ['~${}M (2× the lean target for a first unit)', fmt(2 * L.installedUsd / 1e6, 0)],
    ['| 9 months | ~${}M | Installed ≤ $40 per kg/day.', fmt(L.installedUsd / 1e6, 0)],
    // Risks
    ['The bore-to-pellet ratio ({} m / 12 mm ≈ {})', fmt(L.shaft.boreDiameterM, 2), fmt.sig(L.shaft.boreDiameterM / L.params.pelletDiameterM, 1)],
    // Engine changes
    ['`scaleExponent` (today {}, lean {}, fitted from 10 to 1,000 t/day)', fmt(ovT.scaleExponent, 2), fmt(ovL.scaleExponent, 2)],
    ['(lean: ${} → ${} → ${} → ${} per kg/day at 10 / 100 / 1,000 / 5,000 t/day', fmt(at10.installedUsdPerKgDay, 0), fmt(L.installedUsdPerKgDay, 0), fmt(scaleL[3].installedUsdPerKgDay, 0), fmt(scaleL[4].installedUsdPerKgDay, 0)],
    ['would price a 5,000 t/day plant at ~${})', fmt(scaled5000, 0)],
    ['The unit is ~{}% heat and ~{}% electricity', fmt.pct(heatShare, 0), fmt.pct(1 - heatShare, 0)],
  ];
}

module.exports = { scenarios, facts };
