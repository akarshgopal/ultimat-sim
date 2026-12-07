// Checked numbers in dac.md (scripts/doc-facts.cjs).
const D = require('../../engine/designs/dac.js');

const DAC = 'dac';
const SITE = require('../../data/sites.js').SITES.find(s => s.id === 'namibia-walvis-bay');
const lean = D.PRESETS.lean.params;
const today = D.PRESETS.today.params;
const scenarios = {
  today: { base: 'today' },
  todayLean: { base: 'today', ds: { [DAC]: { preset: 'lean', overrides: {} } } },
  // 10× cheaper PV (the frontier's kWh price and floor), no idiot-index target.
  cheapPvLean: { base: 'today', scenario: { kwh: 0.0046, kwhFloor: 0.0015 }, ds: { [DAC]: { preset: 'lean', overrides: {} } } },
  frontierRecipe: { base: 'frontier', ds: { [DAC]: null } },
  frontierToday: { base: 'frontier', ds: { [DAC]: { preset: 'today', overrides: {} } } },
  frontier: { base: 'frontier' },
};

function facts({ board, fmt }) {
  const T = D.design(today);
  const L = D.design(lean);
  const R = D.RECIPE;
  const lc = (p, pv) => D.lcoc(p, SITE, { pvUsdPerKWp: pv });
  const [T758, T76, L758, L76] = [[today, 758], [today, 76], [lean, 758], [lean, 76]].map(([p, pv]) => lc(p, pv));
  const oT = D.simulatorOverride(today);
  const oL = D.simulatorOverride(lean);
  const perTYr = v => v * 1000 / 365;

  // Scoreboard rows.
  const find = (name, pred, what) => {
    const r = board(name).rows.find(pred);
    if (!r) throw new Error(`${name}: no row ${what}`);
    return r;
  };
  const methanol = name => board(name).row('methanol');
  const bulk = name => find(name, r => r.key === 'methane:bulk-feedstock', 'methane:bulk-feedstock');
  const lng = name => find(name, r => r.key === 'methane:lng-asia', 'methane:lng-asia');
  const europe = name => find(name, r => r.key === 'methane:lng-europe', 'methane:lng-europe');
  const co2 = name => board(name).row('co2');
  const item = (r, id) => {
    const c = r.costItems.find(x => x.id === id);
    return c ? c.usdPerKg : 0;
  };
  const co2Line = (name, product) => item(board(name).row(product), 'co2-feed');
  // A cell: [phrase part, values]. items: how many top cost lines; digits for the cost.
  const ratio = v => fmt(v, v >= 10 ? 1 : 2);
  const st = (r, bold) => (bold ? `**${r.status} {}×**` : `${r.status} {}×`);
  const cost = (r, { items = 0, digits = 2, bold = false, only = null } = {}) => {
    const top = only ? only.map(id => ({ id, usdPerKg: item(r, id) })) : r.costItems.slice(0, items);
    const list = top.map(c => `${c.id} {}`).join(', ');
    if (only) return [` (${list})`, top.map(c => fmt(c.usdPerKg, 2))];
    return [` ($` + `{}${top.length ? `: ${list}` : ''})`, [fmt(r.lcopUsdPerKg, digits), ...top.map(c => fmt(c.usdPerKg, 2))]];
  };
  const cell = (r, opts = {}) => {
    const [tail, vals] = cost(r, opts);
    return [st(r, opts.bold) + tail, [ratio(r.costRatio), ...vals]];
  };
  const gasCell = (name, opts = {}) => {
    const b = bulk(name);
    const a = lng(name);
    const [tail, vals] = cost(a, opts);
    return [`${st(b)} / ${st(a, opts.bold)}${tail}`, [ratio(b.costRatio), ratio(a.costRatio), ...vals]];
  };
  const tableRow = (label, cells) => [`| ${label} | ${cells.map(c => c[0]).join(' | ')} |`, ...cells.flatMap(c => c[1])];

  // Design choices (lean otherwise).
  const choice = (label, over) => {
    const p = { ...lean, ...over };
    const d = D.design(p);
    return [`| ${label} | {} | {} | {} | {} → {} |`, fmt.sig(d.installedUsdPerKgDay, 3), fmt(d.kWhPerKg, 2), fmt(d.idiotIndex, 1), fmt.sig(lc(p, 758).usdPerKg, 2), fmt.sig(lc(p, 76).usdPerKg, 2)];
  };
  const sweepRow = (label, key, values) => {
    const ds = values.map(v => ({ p: { ...lean, [key]: v }, d: D.design({ ...lean, [key]: v }) }));
    return [`| ${label} | ${ds.map(() => '{}').join(' / ')} | ${ds.map(() => '{}').join(' / ')} | | ${ds.map(() => '{}→{}').join(' / ')} |`,
      ...ds.map(x => fmt.sig(x.d.installedUsdPerKgDay, 3)), ...ds.map(x => fmt(x.d.kWhPerKg, 2)),
      ...ds.flatMap(x => [fmt.sig(lc(x.p, 758).usdPerKg, 2), fmt.sig(lc(x.p, 76).usdPerKg, 2)])];
  };
  const silica = D.design({ ...lean, sorbent: 'amine-silica' });
  const resistive = D.design({ ...lean, heatSupply: 'resistive' });
  const steamStrip = D.design({ ...lean, vacuumKPa: 101 });
  const noSteamRecovery = D.design({ ...lean, steamHeatRecoveryFrac: 0 });

  // Bill of materials (lean).
  const part = (d, name) => {
    const p = d.bom.find(x => x.part.startsWith(name));
    if (!p) throw new Error(`no part ${name}`);
    return p;
  };
  const sum = (d, names) => names.map(n => part(d, n)).reduce((t, p) => ({ kg: t.kg + (p.kg || 0), usdMaterials: t.usdMaterials + p.usdMaterials, usd: t.usd + p.usd }), { kg: 0, usdMaterials: 0, usd: 0 });
  const money = v => (v >= 0.1 ? fmt(v, 2) : fmt.sig(v, 2));
  const mfg = x => (Number.isInteger(x) ? fmt(x, 0) : fmt(x, 1));
  const bomRow = (label, material, names, factor) => {
    const p = sum(L, names);
    return [`| ${label} | ${material} | {} | {} | {} | {} |`, p.kg >= 1 ? fmt(p.kg, 2) : fmt.sig(p.kg, 2), money(p.usdMaterials), mfg(factor), money(p.usd)];
  };
  const bought = (label, name) => [`| ${label} | — | — | — | — | {} |`, money(part(L, name).usd)];
  const m = L.params.manufacturing;
  const sorbent = part(L, 'Sorbent fill');
  const minWorkKWh = 8.314462618 * 298.15 * Math.log(1 / 420e-6) / 0.04401 / 3.6e6;
  const fanFrontier = name => item(methanol(name), 'dac-solid') + item(methanol(name), 'gas-blower');

  return [
    // Why this unit.
    ['e-methanol costs ${}/kg against ${} ({}×), and e-methane ${}/kg, {}× European gas (${}) and {}× bulk pipeline gas (${}).',
      fmt(methanol('frontierRecipe').lcopUsdPerKg, 2), fmt(methanol('frontierRecipe').priceUsdPerKg, 2), fmt(methanol('frontierRecipe').costRatio, 2),
      fmt(bulk('frontierRecipe').lcopUsdPerKg, 2), fmt(europe('frontierRecipe').costRatio, 2), fmt(europe('frontierRecipe').priceUsdPerKg, 2), fmt(bulk('frontierRecipe').costRatio, 2), fmt(bulk('frontierRecipe').priceUsdPerKg, 2)],
    ['The DAC lines are the blower (${}/kg methanol, ${}/kg methane), sorbent makeup (${}, ${}) and the DAC unit (${}, ${})',
      fmt(item(methanol('frontierRecipe'), 'gas-blower'), 2), fmt(item(bulk('frontierRecipe'), 'gas-blower'), 2),
      fmt(item(methanol('frontierRecipe'), 'consumables'), 2), fmt(item(bulk('frontierRecipe'), 'consumables'), 2),
      fmt(item(methanol('frontierRecipe'), 'dac-solid'), 2), fmt(item(bulk('frontierRecipe'), 'dac'), 2)],
    ['The recipes also charge {} kWh per kg CO₂: {} kWh_e for the unit, {} kWh_th of regeneration heat and {} kWh_e for a generic',
      fmt(R.dac.kWhPerKg + R.dac.heatKWhPerKg + R['gas-blower'].kWhPerKg, 2), fmt(R.dac.kWhPerKg, 2), fmt(R.dac.heatKWhPerKg, 2), fmt(R['gas-blower'].kWhPerKg, 2)],
    ['Purchased CO₂ (${}/kg) also feeds', fmt(co2('today').priceUsdPerKg, 2)],

    // Recipe basis.
    ['| DAC unit capex | ${} per kg CO₂/day |', fmt(R.dac.usdPerKgDay, 0)],
    ['| Unit electricity | {} kWh/kg |', fmt(R.dac.kWhPerKg, 2)],
    ['| Regeneration heat | {} kWh_th/kg, priced as {} PV kWh |', fmt(R.dac.heatKWhPerKg, 2), fmt(R.dac.heatKWhPerKg, 2)],
    ['| Air blower | ${} per kg CO₂/day, {} kWh/kg | packs[\'gas-blower\'] $1.5/(Nm³/day) and 0.001 kWh/Nm³ × {} Nm³ air/kg CO₂ |', fmt.int(R['gas-blower'].usdPerKgDay), fmt(R['gas-blower'].kWhPerKg, 2), fmt.int(R['gas-blower'].kWhPerKg / 0.001)],
    ['| Sorbent makeup | {} kg/kg at ${}/kg = ${}/kg |', fmt(R.dac.consumablesKgPerKg, 2), fmt(R.dac.consumablesUsdPerKg, 0), fmt(R.dac.consumablesKgPerKg * R.dac.consumablesUsdPerKg, 2)],

    // Requirements.
    ['A {}-min cycle leaves no bed half-loaded overnight', fmt(L.cycle.cycleMin, 0)],
    ['| Energy | ≤ 1.0 PV kWh/kg CO₂: fan ≤ 0.1, vacuum + aux ≤ 0.07, heat ≤ 1.9 kWh_th from a heat pump at COP ≥ 2 | Recipe is {} |', fmt(R.dac.kWhPerKg + R.dac.heatKWhPerKg + R['gas-blower'].kWhPerKg, 2)],
    ['| Sorbent | ≥ {} cycles (≈ {} yr at {} cycles/day), ≤ ${}/kg |', fmt.int(L.sorbent.lifeCycles), fmt(L.sorbentLifeYears, 1), fmt(L.cycle.cyclesPerDay, 0), fmt(L.sorbent.usdPerKg, 0)],

    // Model results.
    ['| Installed | **${} per kg CO₂/day** (${} per t/yr) | **${} per kg CO₂/day** (${} per t/yr) |', fmt(T.installedUsdPerKgDay, 0), fmt.int(perTYr(T.installedUsdPerKgDay)), fmt(L.installedUsdPerKgDay, 1), fmt(perTYr(L.installedUsdPerKgDay), 0)],
    ['| of which fans | ${} | ${} |', fmt(T.fanUsdPerKgDay, 1), fmt(L.fanUsdPerKgDay, 2)],
    ['| Raw materials (incl. sorbent floor) | ${} | ${} |', fmt(T.materialsUsdPerKgDay, 1), fmt(L.materialsUsdPerKgDay, 1)],
    ['| Idiot index | {}× | {}× |', fmt(T.idiotIndex, 1), fmt(L.idiotIndex, 1)],
    ['| Energy, PV kWh/kg CO₂ | {} | **{}** |', fmt(T.kWhPerKg, 2), fmt(L.kWhPerKg, 2)],
    ['| fan / vacuum + aux / regeneration | {} / {} / {} | {} / {} / {} |', ...[T, L].flatMap(d => [fmt(d.energy.fanKWhPerKg, 2), fmt(d.energy.electricKWhPerKg, 2), fmt(d.energy.regenKWhPerKg, 2)])],
    ['| Regeneration heat, kWh_th/kg | {} (COP {}) | {} (heat pump COP {}) |', fmt(T.energy.heatThKWhPerKg, 2), fmt(T.energy.cop, 0), fmt(L.energy.heatThKWhPerKg, 2), fmt(L.energy.cop, 1)],
    ['| reaction / sensible sorbent / hardware / water / purge steam | {} / {} / {} / {} / {} | {} / {} / {} / {} / {} |',
      ...[T, L].flatMap(d => ['reactionKWh', 'sensibleSorbentKWh', 'sensibleHardwareKWh', 'waterKWh', 'steamKWh'].map(k => fmt(d.energy.heat[k], 2)))],
    ['| Air: face velocity, capture, bed depth, ΔP | {} m/s, {}%, {} cm, {} Pa | {} m/s, {}%, {} cm, {} Pa |',
      ...[T, L].flatMap(d => [fmt(d.params.faceVelocityMPerS, 1), fmt.pct(d.params.captureFraction, 0), fmt(d.air.depth * 100, 0), fmt(d.air.dp, 0)])],
    ['| Air per kg CO₂ | {} m³ | {} m³ |', fmt.int(Math.round(T.air.airM3PerKg / 10) * 10), fmt.int(Math.round(L.air.airM3PerKg / 10) * 10)],
    ['| Cycle: adsorb / desorb / cool | {} / {} / {} min ({} cycles/sun-day) | {} / {} / {} min ({} cycles/sun-day) |',
      ...[T, L].flatMap(d => [fmt(d.cycle.adsorbMin, 0), fmt(d.cycle.desorbMin, 0), fmt(d.cycle.coolMin, 0), fmt(d.cycle.cyclesPerDay, 0)])],
    ['| Contactor face per kg CO₂/day | {} cm² | {} cm² |', fmt(T.faceM2PerKgDay * 1e4, 0), fmt(L.faceM2PerKgDay * 1e4, 0)],
    ['| Sorbent inventory per kg CO₂/day | {} kg at ${}/kg | {} kg at ${}/kg |', fmt(T.sorbentKgPerKgDay, 1), fmt(T.sorbent.usdPerKg, 0), fmt(L.sorbentKgPerKgDay, 2), fmt(L.sorbent.usdPerKg, 0)],
    ['| Sorbent replacement | ${}/kg CO₂ ({} cycles) | ${}/kg CO₂ ({} cycles) |', fmt(T.sorbentUsdPerKgCO2, 2), fmt.int(T.sorbent.lifeCycles), fmt.sig(L.sorbentUsdPerKgCO2, 2), fmt.int(L.sorbent.lifeCycles)],
    ['| Chamber steel per t/yr | {} kg (doors {} kg/m² face) | {} kg (doors {} kg/m² face) |', fmt(perTYr(T.chamber.steelKgPerKgDay), 0), fmt(T.chamber.doorsKgPerM2Face, 0), fmt(perTYr(L.chamber.steelKgPerKgDay), 0), fmt(L.chamber.doorsKgPerM2Face, 0)],
    ['| CO₂ on sunlight, PV $758/kWp | ${}/kg (unit ${}, PV ${}, sorbent ${}) | ${}/kg (unit ${}, PV ${}, sorbent ${}) |',
      fmt(T758.usdPerKg, 2), fmt(T758.parts.unit, 2), fmt(T758.parts.pv, 2), fmt(T758.parts.sorbent, 2),
      fmt(L758.usdPerKg, 3), fmt(L758.parts.unit, 3), fmt(L758.parts.pv, 3), fmt(L758.parts.sorbent, 3)],
    ['| CO₂ on sunlight, PV $76/kWp | ${}/kg | **${}/kg** (unit ${}, PV ${}, sorbent ${}) |', fmt(T76.usdPerKg, 2), fmt(L76.usdPerKg, 3), fmt(L76.parts.unit, 3), fmt(L76.parts.pv, 3), fmt(L76.parts.sorbent, 3)],
    ['| Oversizing for sun hours (PV $758 → $76) | {}× → {}× | {}× → {}× |', fmt(T758.nameplateFactor, 1), fmt(T76.nameplateFactor, 1), fmt(L758.nameplateFactor, 1), fmt(L76.nameplateFactor, 1)],
    ['The lean sensible-heat terms are before {}% bed-to-bed recovery. Today\'s preset lands at ${} against the pack\'s ${}. Its sorbent makeup is {}× the recipe\'s ${}/kg',
      fmt.pct(L.params.heatRecoveryFrac, 0), fmt(T.installedUsdPerKgDay, 0), fmt(R.dac.usdPerKgDay, 0), fmt(oT.dac.consumablesFactor, 1), fmt(R.dac.consumablesKgPerKg * R.dac.consumablesUsdPerKg, 2)],

    // Simulator override.
    ['| `dac`, `dac-solid` | {} / {} / {} | **{} / {} / {}** | heatFactor {}, consumablesFactor {}, variableOmFactor {} (today: {}, {}, {}) |',
      fmt.sig(oT.dac.capexFactor, 3), fmt.sig(oT.dac.energyFactor, 3), fmt.sig(oT.dac.materialsFactor, 3),
      fmt.sig(oL.dac.capexFactor, 3), fmt.sig(oL.dac.energyFactor, 3), fmt.sig(oL.dac.materialsFactor, 2),
      fmt.sig(oL.dac.heatFactor, 3), fmt.sig(oL.dac.consumablesFactor, 3), fmt(oL.dac.variableOmFactor, 0),
      fmt.sig(oT.dac.heatFactor, 3), fmt.sig(oT.dac.consumablesFactor, 3), fmt(oT.dac.variableOmFactor, 0)],
    ['| `gas-blower` | {} / {} / {} | **{} / {} / {}** | — |',
      fmt.sig(oT['gas-blower'].capexFactor, 3), fmt.sig(oT['gas-blower'].energyFactor, 3), fmt.sig(oT['gas-blower'].materialsFactor, 3),
      fmt.sig(oL['gas-blower'].capexFactor, 3), fmt.sig(oL['gas-blower'].energyFactor, 3), fmt.sig(oL['gas-blower'].materialsFactor, 3)],
    ['priced flat, lean DAC on 10× cheaper PV alone delivers CO₂ at ${}/kg against ${} bought, and the idiot-index target takes it to ${}.',
      fmt(co2('cheapPvLean').lcopUsdPerKg, 3), fmt(co2('today').priceUsdPerKg, 2), fmt(co2('frontier').lcopUsdPerKg, 3)],

    // Design choices.
    choice('**Amine-on-fibre laminate** (lean)', {}),
    choice('Amine on silica (today\'s sorbent)', { sorbent: 'amine-silica' }),
    choice('Diamine-appended MOF', { sorbent: 'amine-mof' }),
    choice('Resistive heat (instead of heat pump)', { heatSupply: 'resistive' }),
    choice('Desorb at 10 kPa (deep vacuum, little steam)', { vacuumKPa: 10 }),
    choice('101 kPa steam stripping (no vacuum)', { vacuumKPa: 101 }),
    sweepRow('Face velocity 1.0 / 1.5 / 2.5 / 4.0 m/s', 'faceVelocityMPerS', [1.0, 1.5, 2.5, 4.0]),
    sweepRow('Capture 50 / 70 / 85 / 95%', 'captureFraction', [0.5, 0.7, 0.85, 0.95]),
    ['Amine on silica costs {}× more installed', fmt(silica.installedUsdPerKgDay / L.installedUsdPerKgDay, 1)],
    ['at ${}/kg sorbent. A thin fibre laminate holding {} mmol/g gives {} short cycles per sun-day.', fmt(silica.sorbent.usdPerKg, 0), fmt(L.sorbent.eqCapacityMolPerKg, 0), fmt(L.cycle.cyclesPerDay, 0)],
    ['(resistive saves ${}/(kg/day) and costs {} kWh/kg more)', fmt(L.installedUsdPerKgDay - resistive.installedUsdPerKgDay, 0), fmt(resistive.kWhPerKg - L.kWhPerKg, 2)],
    ['Flat doors at Δp {} kPa weigh {} kg/m² of face; at {} kPa, {}.', fmt(T.chamber.dpKPa, 0), fmt(T.chamber.doorsKgPerM2Face, 0), fmt(L.chamber.dpKPa, 0), fmt(L.chamber.doorsKgPerM2Face, 0)],
    ['The lean design takes {} kPa until steam-purge sorbent life is measured.', fmt(L.params.vacuumKPa, 0)],
    ['ΔP stays at {} Pa because the channels are laminar (Re ≈ {}). Fan energy is {} kWh/kg against the recipe blower\'s {}.', fmt(L.air.dp, 0), fmt(Math.round(L.air.re / 100) * 100, 0), fmt(L.energy.fanKWhPerKg, 2), fmt(R['gas-blower'].kWhPerKg, 2)],

    // Physics floor.
    ['Minimum separation work at 420 ppm is ~{} kWh/kg (RT·ln(1/x) ≈ {} kJ/mol); the lean {} PV kWh/kg is ~{}× that. Of the {} kWh_th, {} is amine reaction enthalpy',
      fmt(minWorkKWh, 2), fmt(minWorkKWh * 3600 * 0.04401, 0), fmt(L.kWhPerKg, 2), fmt(L.kWhPerKg / minWorkKWh, 1), fmt(L.energy.heatThKWhPerKg, 2), fmt(L.energy.heat.reactionKWh, 2)],
    ['Sorbent sensible heat ({} kWh/kg at {} mmol/g × {}% utilization)', fmt(L.energy.heat.sensibleSorbentKWh, 2), fmt(L.sorbent.eqCapacityMolPerKg, 0), fmt.pct(L.params.adsorbUtilization, 0)],

    // Abundance scoreboard.
    ['| | e-methanol ({} Mt, ${}) | e-methane: feedstock gas ({} Mt, ${}) / Asian LNG ({} Mt, ${}) | CO₂ ({} Mt, ${}) |',
      fmt(methanol('today').worldDemandT / 1e6, 0), fmt(methanol('today').priceUsdPerKg, 2), fmt.int(bulk('today').worldDemandT / 1e6), fmt(bulk('today').priceUsdPerKg, 2),
      fmt(lng('today').worldDemandT / 1e6, 0), fmt(lng('today').priceUsdPerKg, 2), fmt(co2('today').worldDemandT / 1e6, 0), fmt(co2('today').priceUsdPerKg, 2)],
    tableRow('Today, recipe', [cell(methanol('today'), { items: 3 }), gasCell('today', { items: 3 }), cell(co2('today'), { items: 3 })]),
    tableRow('Today, lean DAC only', [cell(methanol('todayLean'), { items: 3 }), gasCell('todayLean', { items: 3 }), cell(co2('todayLean'), { digits: 3 })]),
    tableRow('Frontier, every lean design except DAC', [cell(methanol('frontierRecipe'), { items: 4 }), gasCell('frontierRecipe', { items: 4 }), cell(co2('frontierRecipe'))]),
    tableRow('Frontier, today\'s DAC', [cell(methanol('frontierToday'), { only: ['consumables'] }), gasCell('frontierToday', { only: ['consumables'] }), cell(co2('frontierToday'), { digits: 3 })]),
    tableRow('Frontier, every lean design', [cell(methanol('frontier'), { items: 4, digits: 3, bold: true }), gasCell('frontier', { items: 4, digits: 3, bold: true }), cell(co2('frontier'), { digits: 3, bold: true })]),
    ['Frontier feasible share: {}% without the lean DAC, {}% with it (today {}%). Bulk pipeline gas stays blocked either way: e-methane costs {}× its price even with every lean design.',
      fmt.pct(board('frontierRecipe').totals.feasibleShare), fmt.pct(board('frontier').totals.feasibleShare), fmt.pct(board('today').totals.feasibleShare), fmt(bulk('frontier').costRatio, 2)],
    ['the CO₂ line of urea (${} → ${}/kg), MTO ethylene (${} → ${}) and FT diesel (${} → ${}).',
      ...['urea', 'ethylene', 'diesel'].flatMap(p => [fmt(co2Line('frontierRecipe', p), 3), fmt(co2Line('frontier', p), 3)])],
    ['With it, the DAC unit and fans cost ${}/kg of methanol and ${}/kg of methane', fmt(fanFrontier('frontier'), 3), fmt(item(bulk('frontier'), 'dac') + item(bulk('frontier'), 'gas-blower'), 3)],
    ['**Today\'s DAC design does not help at the frontier** ({}× and {}× LNG): its sorbent makeup alone is ${}/kg methanol and ${}/kg methane.',
      fmt(methanol('frontierToday').costRatio, 2), fmt(lng('frontierToday').costRatio, 2), fmt(item(methanol('frontierToday'), 'consumables'), 2), fmt(item(bulk('frontierToday'), 'consumables'), 2)],

    // Architecture.
    ['Air enters through a rain hood and coarse filter at {} m/s and loses {} Pa', fmt(L.params.faceVelocityMPerS, 1), fmt(L.air.dp, 0)],
    ['and {} Pa hood/filter/plenum', fmt(L.params.fixedPressureDropPa, 0)],
    ['in series with a sorbent-side uptake coefficient of {} m/s', fmt(L.sorbent.uptakeCoeffMPerS, 2)],
    ['heating {} kg/m² of doors every cycle', fmt(L.chamber.doorsKgPerM2Face, 0)],
    ['strips CO₂ at p_CO₂ {} kPa ({} mol steam/mol CO₂', fmt(L.params.desorbCO2KPa, 0), fmt(L.energy.steamMolPerMol, 0)],
    ['COP ≈ {} at ½ Carnot', fmt(L.energy.cop, 1)],
    ['**Sun-following**: {} cycles per sun-day.', fmt(L.cycle.cyclesPerDay, 0)],

    // Bill of materials.
    bomRow('Vacuum doors (both faces)', 'steel', ['Vacuum doors'], m.doors),
    bought(`Install (×${L.params.installFactor})`, 'Install'),
    bomRow('Heat pump: copper', 'copper', ['Heat supply: copper'], m.heatSupply),
    [`| Sorbent fill (purchased, {} kg at $` + '{}) | amine + polymer | {} | {} (floor ${}/kg) | {} | {} |',
      fmt(L.sorbentKgPerKgDay, 2), fmt(L.sorbent.usdPerKg, 0), fmt(L.sorbentKgPerKgDay, 2), money(sorbent.usdMaterials), fmt(sorbent.usdMaterials / L.sorbentKgPerKgDay, 2), fmt(sorbent.manufacturing, 1), money(sorbent.usd)],
    bought('Controls, VFDs, analyzers', 'Controls'),
    [`| Assembly labour ({} h per {} m² module) | — | — | — | — | {} |`, fmt(L.params.assemblyHoursPerModule, 0), fmt(L.params.moduleFaceM2, 0), money(part(L, 'Assembly labour').usd)],
    bomRow('Heat pump: steel', 'steel', ['Heat supply: steel'], m.heatSupply),
    bomRow('Chamber side walls', 'steel', ['Chamber side walls'], m.chamber),
    bomRow('Heat pump: aluminium', 'aluminium', ['Heat supply: aluminium'], m.heatSupply),
    bomRow('Electrical: cabling, switchgear', 'copper', ['Electrical'], m.electrical),
    bomRow('In-bed heat exchanger', 'aluminium', ['In-bed heat exchanger'], m.hx),
    bomRow('Structure / racking', 'steel', ['Structure'], m.structure),
    bomRow('Fans + housings', 'steel', ['Fans + housings'], m.fans),
    bomRow('Foundations', 'concrete', ['Foundations'], m.civil),
    bomRow('Internal insulation liner', 'polymer', ['Internal insulation liner'], m.chamber),
    bomRow('Process piping', 'stainless steel', ['Process piping'], m.piping),
    bomRow('Fan motors', 'copper + steel', ['Fan motors: steel', 'Fan motors: copper'], m.fans),
    bomRow('Vacuum pumps + condenser', 'steel + copper', ['Vacuum pumps + condenser', 'Vacuum pumps: motor copper'], m.vacuum),
    ['| **Total installed** | | | **{}** | | **{}** |', fmt(L.materialsUsdPerKgDay, 1), fmt(L.installedUsdPerKgDay, 1)],
    ['Where today\'s ${} goes instead: install at {}× (${}), {} kg of sorbent at ${}/kg (${}), first-of-kind assembly at {} h per {} m² module (${}), deep-vacuum doors and walls at {}–{}× fabrication (${}), controls at ${}/kW (${}).',
      fmt(T.installedUsdPerKgDay, 0), fmt(T.params.installFactor, 1), fmt(part(T, 'Install').usd, 0), fmt(T.sorbentKgPerKgDay, 1), fmt(T.sorbent.usdPerKg, 0), fmt(part(T, 'Sorbent fill').usd, 0),
      fmt(T.params.assemblyHoursPerModule, 0), fmt(T.params.moduleFaceM2, 0), fmt(part(T, 'Assembly labour').usd, 0),
      fmt(T.params.manufacturing.chamber, 0), fmt(T.params.manufacturing.doors, 0), fmt(part(T, 'Vacuum doors').usd + part(T, 'Chamber side walls').usd, 0),
      fmt(T.params.electronicsUsdPerKW, 0), fmt(part(T, 'Controls').usd, 0)],
    ['(inventory {}× smaller, price {}× lower)', fmt(T.sorbentKgPerKgDay / L.sorbentKgPerKgDay, 0), fmt(T.sorbent.usdPerKg / L.sorbent.usdPerKg, 0)],
    ['heat ≤ 2.0 kWh_th/kg at the heat-pump outlet; {}-min cycle;', fmt(L.cycle.cycleMin, 0)],

    // Risks.
    ['at 5,000 cycles and $50/kg, makeup alone is ${}/kg CO₂', fmt(T.sorbentUsdPerKgCO2, 2)],
    ['Co-adsorbed water costs {} kWh_th/kg at {} mol/mol (lean) and {} at {} mol/mol (today).', fmt(L.energy.heat.waterKWh, 2), fmt(L.sorbent.waterMolPerMolCO2, 0), fmt(T.energy.heat.waterKWh, 2), fmt(T.sorbent.waterMolPerMolCO2, 1)],
    ['at {} cycles/day (~{} cycles/yr)', fmt(L.cycle.cyclesPerDay, 0), fmt.int(Math.round(L.cycle.cyclesPerDay * 365 / 100) * 100)],
    ['Steam stripping at ~1 atm removes the problem and is the fallback, at +{} kWh/kg.', fmt(steamStrip.kWhPerKg - L.kWhPerKg, 1)],
    ['COP ½ Carnot ({}) is assumed.', fmt(L.energy.cop, 1)],
    ['**Purge-steam recovery ({}%)** is assumed. Without it the lean design needs ~{} kWh_th/kg more.', fmt.pct(L.params.steamHeatRecoveryFrac, 0), fmt(noSteamRecovery.energy.heatThKWhPerKg - L.energy.heatThKWhPerKg, 1)],
  ];
}

module.exports = { scenarios, facts };
