// Checked numbers in urea.md (scripts/doc-facts.cjs).
const fs = require('node:fs');
const path = require('node:path');
const U = require('../../engine/designs/urea.js');

const P = U.PRESETS;
const lean = P.lean.params;
const today = P.today.params;
const urea = preset => ({ urea: { preset, overrides: {} } });
const DESIGN_IDS = fs.readdirSync(path.join(__dirname, '../../engine/designs')).filter(f => f.endsWith('.js'))
  .map(f => require(`../../engine/designs/${f}`)).filter(api => api.PRESETS?.lean).map(api => api.id);

const scenarios = {
  today: { base: 'today' },
  todayToday: { base: 'today', ds: urea('today') },
  todayLean: { base: 'today', ds: urea('lean') },
  todayHeatStore: { base: 'today', ds: urea('heatStore') },
  todaySun: { base: 'today', ds: urea('sunFollowing') },
  frontierNoUrea: { base: 'frontier', ds: { urea: null } },
  frontierToday: { base: 'frontier', ds: urea('today') },
  frontier: { base: 'frontier' },
  frontierHeatStore: { base: 'frontier', ds: urea('heatStore') },
  frontierSun: { base: 'frontier', ds: urea('sunFollowing') },
  frontierDuplex: { base: 'frontier', ds: urea('duplex') },
  frontierRecipes: { base: 'frontier', ds: Object.fromEntries(DESIGN_IDS.map(id => [id, null])) },
};

function facts({ board, fmt }) {
  const L = U.design(lean);
  const T = U.design(today);
  const d = extra => U.design({ ...lean, ...extra });
  const HS = U.design(P.heatStore.params);
  const DX = U.design(P.duplex.params);
  const SF = U.design(P.sunFollowing.params);
  const LO = U.simulatorOverride(lean).urea;
  const TO = U.simulatorOverride(today).urea;
  const ov = p => U.simulatorOverride(p).urea;
  const R = U.RECIPE.urea;
  const S = L.plantKgPerDay;
  const part = (x, prefix) => {
    const ps = x.parts.filter(q => q.part.startsWith(prefix));
    if (ps.length !== 1) throw new Error(`${prefix}: ${ps.length} parts`);
    return ps[0];
  };
  const sumParts = (x, re, key = 'usd') => x.parts.filter(q => re.test(q.part)).reduce((s, q) => s + (q[key] || 0), 0);
  const pct = v => fmt.pct(v, 1);
  const kgF = v => fmt(v, v < 1 ? 3 : 2);
  const matF = v => fmt(v, 3);
  const ii = v => fmt(v, 0);

  // Scoreboard.
  const row = name => board(name).row('urea');
  const item = (r, id) => r.costItems.find(i => i.id === id)?.usdPerKg ?? 0;
  const c3 = name => fmt(row(name).lcopUsdPerKg, 3);
  const pathways = require('../../data/pathways.js').PATHWAYS;
  const feed = id => pathways.find(p => p.id === 'urea').feeds.find(f => f.id === id);
  const nh3 = feed('ammonia-feed');
  const co2 = feed('co2-feed');
  const nh3Usd = nh3.kgPerKg * (nh3.usdPerKg + nh3.freightUsdPerKg);
  const co2Usd = co2.kgPerKg * (co2.usdPerKg + co2.freightUsdPerKg);
  const items = (r, n) => r.costItems.slice(0, n);
  const cellItems = (r, n) => [items(r, n).map(i => `${i.id} {}`).join(', '), items(r, n).map(i => fmt(i.usdPerKg, 3))];
  const sbCell = (name, n, bold) => {
    const r = row(name);
    const [txt, vals] = cellItems(r, n);
    const head = `${r.status} {}× (\`${r.pathwayId}\`, \${})`;
    return [n ? `${bold ? `**${head}**` : head}; ${txt}` : (bold ? `**${head}**` : head), [fmt(r.costRatio, 2), fmt(r.lcopUsdPerKg, 3), ...(n ? vals : [])]];
  };
  const sbRow = (label, names) => {
    const cs = names.map(([name, n, bold]) => sbCell(name, n, bold));
    return [`| ${label} | ${cs.map(c => c[0]).join(' | ')} |`, ...cs.flatMap(c => c[1])];
  };
  const capexVsEnergy = item(row('todayLean'), 'urea') / (L.kWhPerKg * row('todayLean').effectiveEnergyUsdPerKWh);
  const feasible = name => board(name).totals.feasibleShare;
  const best = (k, ks) => ks.every(o => row(k).lcopUsdPerKg <= row(o).lcopUsdPerKg);
  const sfRow = (label, t, f) => {
    const bt = best(t, ['todayLean', 'todayHeatStore', 'todaySun']);
    const bf = best(f, ['frontier', 'frontierHeatStore', 'frontierSun']);
    return [`| ${label} | ${bt ? '**{}**' : '{}'} | ${bf ? '**{}**' : '{}'} |`, c3(t), c3(f)];
  };

  // Sweeps (levelized $/kg as the module's sweep computes it).
  const sw = (key, values) => U.sweep(lean, key, values);
  const temps = sw('reactorC', [175, 180, 185, 190, 195]);
  const press = sw('pressureBar', [125, 160, 180]);
  const nc = sw('nhRatio', [2.8, 3.5, 4.0]);
  const res = sw('residenceMin', [20, 30, 60]);
  const one = (key, v) => sw(key, [v])[0];
  const nh3s = one('stripping', 'nh3');
  const total = one('stripping', 'none');
  const vert = one('condenser', 'vertical');
  const lined25 = one('vesselConstruction', 'lined-25-22-2');
  const duplexV = one('vesselConstruction', 'duplex');
  const tubes25 = one('tubeAlloy', 'ss25-22-2');
  const tubes316 = one('tubeAlloy', 'ss316L-ug');
  const gran = one('finishing', 'granulation');
  const prill = one('finishing', 'prilling');
  const sol = one('finishing', 'solution');
  const base = one('reactorC', 185);
  if (!tubes316.warnings) throw new Error('316L-UG tubes are no longer flagged');
  const knob = (label, x, note, { bold = false, conv = true, bub = true, kwh = true, usdKg = true } = {}) => {
    const b = s => (bold ? `**${s}**` : s);
    return [`| ${label} | ${conv ? b('{}%') : ''} | ${bub ? '{}' : ''} | ${kwh ? b('{}') : ''} | {} | ${usdKg ? b('{}') : ''} | ${note} |`.replace(/\|  \|/g, '| |'),
      ...(conv ? [pct(x.conversion)] : []), ...(bub ? [fmt(x.bubblePressureBar, 0)] : []), ...(kwh ? [fmt(x.kWhPerKg, 3)] : []), fmt(x.installedUsdPerKgDay, 1), ...(usdKg ? [fmt(x.usdPerKg, 4)] : [])];
  };

  // Scale.
  const scale = sz => [U.design({ ...today, plantKgPerDay: sz }), U.design({ ...lean, plantKgPerDay: sz })];
  const scaleRow = (label, sz, boldIt) => {
    const [t, l] = scale(sz);
    const b = s => (boldIt ? `**${s}**` : s);
    return [`| ${label} | ${b('{}')} | {} | ${b('{}')} | {} | {} | ${b('{}')} |`, fmt.int(t.installedUsdPerKgDay), ii(t.idiotIndex), fmt(l.installedUsdPerKgDay, 0), fmt(l.installedUsdPerTonneYear, 0), ii(l.idiotIndex), fmt.int(l.recipeUsdPerKgDay)];
  };
  const [Tw, Lw] = scale(3.5e6);
  const [, L10] = scale(1e4);

  // BOM.
  const bomRow = (label, mat, prefix, note) => {
    const q = part(L, prefix);
    const bought = q.material == null;
    return [`| ${label} | ${mat} | ${bought ? '–' : '{}'} | ${bought ? '0' : '{}'} | ${bought ? '–' : '{}'} | {} |${note ? ` ${note} ` : ' '}|`,
      ...(bought ? [] : [kgF(q.kg), matF(q.usdMaterials), String(q.manufacturing)]), fmt(q.usd, 2)];
  };
  const listedBom = [
    ['Engineering, permits', 'bought-in', 'Engineering', 'repeat standard design, no licence fee'],
    ['Instruments, DCS/SIS, analysers', 'bought-in', 'Instruments', 'HP level, NH₃ detection, carbamate-proof transmitters'],
    [`Installation (× ${lean.installFactor ?? U.DEFAULTS.installFactor})`, 'bought-in', 'Installation', 'module erection, tie-ins, insulation, commissioning'],
    ['HP valves (urea-grade alloy)', 'bought-in', 'HP valves', 'control, let-down, isolation, relief'],
    ['HP piping + fittings', '316L-UG', 'HP piping', '35% of HP equipment mass'],
    ['Drop formers', 'bought-in', 'Drop formers', 'one per belt'],
    ['Pastillation fans, screens, analysers', 'bought-in', 'Steel-belt pastillation (drop former on a water-cooled stainless belt): bought-in', ''],
    ['Pool reactor liner', '316L-UG', 'Pool reactor shell (condenser + reactor) liner', '8 mm'],
    ['Foundations', 'concrete', 'Foundations', ''],
    ['Reclaim + loading conveyors', 'steel', 'Reclaim', '3× production rate'],
    ['Offsites (flare, fire water, instrument air)', 'steel', 'Offsites', ''],
    ['Bulk store floor + walls', 'concrete', 'Bulk store floor', ''],
    ['Interconnecting + utility piping', 'steel', 'Interconnecting', ''],
  ];
  const special = ['Assembly', 'Pool reactor shell (condenser + reactor)', 'HP carbamate condenser tubes', 'Steam recompressor', 'HP stripper tubes', 'Passivation-air', 'Desorbers', 'CO₂ compressor'];
  const smaller = L.parts.filter(q => !listedBom.some(([, , pre]) => q.part.startsWith(pre)) && !special.some(pre => q.part === pre || (pre !== 'Pool reactor shell (condenser + reactor)' && q.part.startsWith(pre))));
  const shell = L.parts.find(q => q.part === 'Pool reactor shell (condenser + reactor)');
  const num = (s, re) => parseFloat(s.match(re)[1].replace(/,/g, ''));
  const condTubes = L.parts.find(q => q.part === 'HP carbamate condenser tubes');
  const stripTubes = L.parts.find(q => q.part === 'HP stripper tubes');
  const mvr = L.parts.find(q => q.part.startsWith('Steam recompressor'));
  const co2c = L.parts.find(q => q.part.startsWith('CO₂ compressor'));
  const desorb = L.parts.find(q => q.part.startsWith('Desorbers'));
  const boughtShare = sumParts(L, /./, 'usd') && L.parts.filter(q => q.material == null).reduce((s, q) => s + q.usd, 0) / L.installedUsdPerKgDay;

  // Today's $522.
  const tInstall = part(T, 'Installation').usd;
  const tEng = part(T, 'Engineering').usd;
  const tLab = part(T, 'Assembly').usd;
  const tInst = part(T, 'Instruments').usd;
  const tVal = part(T, 'HP valves').usd;
  const tFive = tInstall + tEng + tLab + tInst + tVal;

  const heatK = L.kJPerMol;
  const toKWh = kj => kj / 60.06 * 1000 / 3600; // kJ/mol urea → kWh/kg (60.06 g/mol)
  const recomp = L.energy.mvr;

  return [
    // Intro, why
    ['1,140 × 100^−0.15 = **${} per kg/day**', fmt(L.recipeUsdPerKgDay, 0)],
    ['Urea is the largest nitrogen product ({} Mt/yr at ${}/kg).', fmt(row('today').worldDemandT / 1e6, 0), fmt(row('today').priceUsdPerKg, 2)],
    ['At today\'s PV it costs ${}/kg on the recipe, and after bought ammonia (${}/kg) the `urea` unit\'s equipment is the largest item (${}/kg).', fmt(row('today').lcopUsdPerKg, 2), fmt(item(row('today'), 'ammonia-feed'), 2), fmt(item(row('today'), 'urea'), 2)],
    ['The recipe\'s ${} per kg/day (≈ ${} per t/yr at 1 t/day)', fmt.int(R.usdPerKgDay), fmt.int(Math.round(R.usdPerKgDay * 1000 / 365 / 100) * 100)],
    ['and its {} kWh/kg is an "electricity as total energy" stand-in', fmt(R.kWhPerKg, 1)],

    // Requirements
    ['The recipe\'s {} kWh/kg costs ~${}/kg at today\'s PV', fmt(R.kWhPerKg, 1), fmt(R.kWhPerKg * row('today').effectiveEnergyUsdPerKWh, 2)],
    ['Urea capex is ~{}× its energy cost', fmt(capexVsEnergy, 1)],
    ['| Water | Process condensate ({} kg/kg urea)', fmt(U.STOICH.waterKgPerKg, 2)],

    // Today vs lean table
    ['| Synthesis | {} bar, {} °C, N/C {}, H/C {}, {} min | {} bar, {} °C, N/C {}, H/C {}, {} min |', ...[T, L].flatMap(x => [fmt(x.synthesis.pressureBar, 0), fmt(x.synthesis.reactorC, 0), fmt(x.synthesis.nhRatio, 1), fmt(x.synthesis.hcRatio, 1), fmt(x.params.residenceMin, 0)])],
    ['| CO₂ conversion per pass (equilibrium) | {}% ({}%) | {}% ({}%) |', ...[T, L].flatMap(x => [pct(x.synthesis.conversion), pct(x.synthesis.equilibriumConversion)])],
    ['| Installed | **${}** (${} per t/yr) | **${}** (${} per t/yr) |', ...[T, L].flatMap(x => [fmt(x.installedUsdPerKgDay, 0), fmt.int(x.installedUsdPerTonneYear)])],
    ['| vs recipe at 100 t/day (${}) | {}× | **{}×** |', fmt(L.recipeUsdPerKgDay, 0), fmt(T.vsRecipe.capexFactor, 2), fmt(L.vsRecipe.capexFactor, 3)],
    ['| Raw materials | ${} | ${} |', fmt(T.materialsUsdPerKgDay, 2), fmt(L.materialsUsdPerKgDay, 2)],
    ['| Idiot index | {}× | {}× |', ii(T.idiotIndex), ii(L.idiotIndex)],
    ['| Energy, kWh/kg | {} (heat {}) | **{}** (heat {}, recompressor {}, CO₂ compression {}) |', fmt(T.kWhPerKg, 3), fmt(T.energy.heat, 3), fmt(L.kWhPerKg, 3), fmt(L.energy.heat, 3), fmt(L.energy.mvr, 3), fmt(L.energy.co2Compression, 3)],
    ['| Energy vs recipe ({}) | {}× | {}× |', fmt(R.kWhPerKg, 1), fmt(T.vsRecipe.energyFactor, 2), fmt(L.vsRecipe.energyFactor, 2)],
    ['| Variable O&M, $/kg | {} | {} |', fmt(T.variableOmUsdPerKg, 3), fmt(L.variableOmUsdPerKg, 4)],
    ['| Operation | Baseload on a heat store, turndown {}% | Baseload, firmed as electricity, turndown {}% |', fmt.pct(T.minTurndown, 0), fmt.pct(L.minTurndown, 0)],
    ['| `simulatorOverride().urea` | `{ capexFactor {}, energyFactor {}, materialsFactor {}, variableOmFactor {}, flexible false, thermal true, minTurndown {}, refMultiple 100, scaleExponent {} }` | `{ capexFactor {}, energyFactor {}, materialsFactor {}, variableOmFactor {}, flexible false, thermal false, minTurndown {}, refMultiple 100, scaleExponent {} }` |',
      ...[TO, LO].flatMap(o => [fmt(o.capexFactor, 3), fmt(o.energyFactor, 3), fmt(o.materialsFactor, 4), fmt(o.variableOmFactor, 3), fmt(o.minTurndown, 1), fmt(o.scaleExponent, 2)])],
    ['| `heatStore`: electric steam off a PV-charged heat store, no recompressor | ${} | {} | {}× | capex {}, energy {}, thermal **true** |', fmt(HS.installedUsdPerKgDay, 0), fmt(HS.kWhPerKg, 3), ii(HS.idiotIndex), fmt(ov(P.heatStore.params).capexFactor, 3), fmt(ov(P.heatStore.params).energyFactor, 3)],
    ['| `duplex`: solid super-duplex HP vessels, no liner, 0.1% passivation O₂ | ${} | {} | {}× | capex {}, energy {}, VOM {} |', fmt(DX.installedUsdPerKgDay, 0), fmt(DX.kWhPerKg, 3), ii(DX.idiotIndex), fmt(ov(P.duplex.params).capexFactor, 3), fmt(ov(P.duplex.params).energyFactor, 3), fmt(ov(P.duplex.params).variableOmFactor, 3)],
    ['| `sunFollowing`: HP loop blocked in hot every night | ${} | {} | {}× | capex {}, energy {}, **flexible true**, turndown {} |', fmt(SF.installedUsdPerKgDay, 0), fmt(SF.kWhPerKg, 3), ii(SF.idiotIndex), fmt(ov(P.sunFollowing.params).capexFactor, 3), fmt(ov(P.sunFollowing.params).energyFactor, 3), fmt(ov(P.sunFollowing.params).minTurndown, 1)],
    ['**Where today\'s ${} goes.** Installation (×{}) ${}, engineering + licence ${}, erection labour ${}, instruments ${} and HP valves ${}: ${}, or {}%. Granulation is ${} and the whole HP section ${}.',
      fmt(T.installedUsdPerKgDay, 0), fmt(today.installFactor, 1), fmt(tInstall, 0), fmt(tEng, 0), fmt(tLab, 0), fmt(tInst, 0), fmt(tVal, 0), fmt(tFive, 0), fmt.pct(tFive / T.installedUsdPerKgDay, 0), fmt(T.groups.finishing, 0), fmt(T.groups.hp, 0)],
    ['~${}M of site engineering instead of ${}M', fmt((lean.engineeringUsdAt100tpd ?? U.DEFAULTS.engineeringUsdAt100tpd) / 1e6, 0), fmt(today.engineeringUsdAt100tpd / 1e6, 0)],
    ['install factor {} instead of {}, {} erection hours instead of {}', fmt(U.DEFAULTS.installFactor, 2), fmt(today.installFactor, 1), fmt.int(U.DEFAULTS.assemblyHoursAt100tpd), fmt.int(today.assemblyHoursAt100tpd)],
    ['The alloy choice moves the lean unit by only ~${} per kg/day.', fmt(Math.max(DX.installedUsdPerKgDay, lined25.installedUsdPerKgDay) - L.installedUsdPerKgDay, 0)],

    // Heat balance
    ['(about −76 kJ/mol, {} kWh/kg)', fmt(76 / 60.06 * 1000 / 3600, 2)],
    ['because ~{}% of the CO₂ leaves the reactor as unconverted carbamate', fmt.pct(1 - L.synthesis.conversion, 0)],
    ['| HP stripper (decompose 80% of the carbamate, strip 85% of the free NH₃) | {} |', fmt(L.heat.hp, 3)],
    ['| LP steam raised by the HP carbamate condenser (4.5 bar, 147 °C) | {} |', fmt(L.heat.recovered, 3)],
    ['| LP needs: LP decomposer + evaporation to 99.5% + condensate hydrolyser | {} |', fmt(toKWh(heatK.lpNeed), 3)],
    ['| Surplus LP steam | {} → recompressed to the stripper at COP {}: **{} kWh_e** |', fmt(L.heat.surplus, 3), fmt(U.balance(lean).cop, 1), fmt(recomp, 3)],
    ['| Stripper heat still bought (resistive, 95%) | {} |', fmt(L.energy.heat, 3)],
    ['Without recompression the surplus is rejected to air and the unit takes {} kWh/kg, {} of it heat. With it, {} kWh/kg', fmt(HS.kWhPerKg, 2), fmt(HS.energy.heat, 2), fmt(L.kWhPerKg, 2)],
    [`Recompression still ${row('todayLean').lcopUsdPerKg < row('todayHeatStore').lcopUsdPerKg && row('frontier').lcopUsdPerKg < row('frontierHeatStore').lcopUsdPerKg ? 'wins' : 'LOSES'} at today's PV (\${} vs \${}/kg urea) and at the frontier (\${} vs \${}).`, c3('todayLean'), c3('todayHeatStore'), c3('frontier'), c3('frontierHeatStore')],

    // Knobs
    knob('175 °C', temps[0], 'lower K'),
    knob('180 °C', temps[1], ''),
    knob('**185 °C**', temps[2], 'optimum at 140 bar', { bold: true }),
    knob('190 °C', temps[3], 'above the bubble pressure: CO₂ leaves the liquid'),
    knob('195 °C', temps[4], 'also above the 316L-UG limit'),
    knob('125 bar', press[0], 'below the bubble pressure'),
    ['| 160 / 180 bar | {}% | {} | {} / {} | {} / {} | {} / {} | thicker walls, more CO₂ compression, no gain |', pct(press[1].conversion), fmt(press[1].bubblePressureBar, 0), fmt(press[1].kWhPerKg, 3), fmt(press[2].kWhPerKg, 3), fmt(press[1].installedUsdPerKgDay, 1), fmt(press[2].installedUsdPerKgDay, 1), fmt(press[1].usdPerKg, 4), fmt(press[2].usdPerKg, 4)],
    knob('N/C 2.8', nc[0], 'flat (crystallization risk below ~2.9)'),
    ['| N/C 3.5 / 4.0 at 140 bar | {}% / {}% | {} / {} | {} / {} | {} / {} | {} / {} | needs 155–170 bar (NH₃-stripping territory) |', pct(nc[1].conversion), pct(nc[2].conversion), fmt(nc[1].bubblePressureBar, 0), fmt(nc[2].bubblePressureBar, 0), fmt(nc[1].kWhPerKg, 3), fmt(nc[2].kWhPerKg, 3), fmt(nc[1].installedUsdPerKgDay, 1), fmt(nc[2].installedUsdPerKgDay, 1), fmt(nc[1].usdPerKg, 3), fmt(nc[2].usdPerKg, 3)],
    ['| 20 / 30 / 60 min | {} / {} / {}% | | {} / {} / {} | {} / {} / {} | {} / {} / {} | flat above ~45 min |', ...res.map(x => pct(x.conversion)), ...res.map(x => fmt(x.kWhPerKg, 3)), ...res.map(x => fmt(x.installedUsdPerKgDay, 1)), ...res.map(x => fmt(x.usdPerKg, 3))],
    ['| NH₃ stripping (+ MP section) | {}% | | {} | {} | {} |', pct(nh3s.conversion), fmt(nh3s.kWhPerKg, 3), fmt(nh3s.installedUsdPerKgDay, 1), fmt(nh3s.usdPerKg, 4)],
    ['| Total recycle (no stripper) | {}% | | {} | {} | {} | cheapest hardware, {}× the energy |', pct(total.conversion), fmt(total.kWhPerKg, 3), fmt(total.installedUsdPerKgDay, 1), fmt(total.usdPerKg, 4), fmt(total.kWhPerKg / base.kWhPerKg, 1)],
    ['| Vertical condenser + reactor | | | {} | {} | {} |', fmt(vert.kWhPerKg, 3), fmt(vert.installedUsdPerKgDay, 1), fmt(vert.usdPerKg, 4)],
    ['| Lined-25-22-2 / solid duplex vessels | | | | {} / {} | {} / {} |', fmt(lined25.installedUsdPerKgDay, 1), fmt(duplexV.installedUsdPerKgDay, 1), fmt(lined25.usdPerKg, 4), fmt(duplexV.usdPerKg, 4)],
    ['| 25-22-2 / 316L-UG tubes | | | | {} / {} |', fmt(tubes25.installedUsdPerKgDay, 1), fmt(tubes316.installedUsdPerKgDay, 1)],
    ['| Granulation / prilling | | | {} / {} | {} / {} | {} / {} | pastillation is ${} / ${} cheaper |', fmt(gran.kWhPerKg, 3), fmt(prill.kWhPerKg, 3), fmt(gran.installedUsdPerKgDay, 1), fmt(prill.installedUsdPerKgDay, 1), fmt(gran.usdPerKg, 4), fmt(prill.usdPerKg, 4), fmt(gran.installedUsdPerKgDay - L.installedUsdPerKgDay, 0), fmt(prill.installedUsdPerKgDay - L.installedUsdPerKgDay, 0)],
    ['| No finishing (solution) | | | {} | {} | {} |', fmt(sol.kWhPerKg, 3), fmt(sol.installedUsdPerKgDay, 1), fmt(sol.usdPerKg, 4)],
    ['levelized $/kg = unit capex at {}% CRF / 365 + kWh × ${})', fmt(9.37, 1), fmt(0.045, 3)],
    ['the loop must stay above the bubble pressure of the synthesis liquid ({} bar at 185 °C and N/C 3)', fmt(L.synthesis.bubblePressureBar, 0)],

    // Materials
    ['| **CS + 8 mm 316L-UG liner** (lean) | {} mm CS + 8 mm liner | {} | {}% |', fmt(L.synthesis.vesselWallMm, 0), fmt(L.installedUsdPerKgDay, 1), fmt.pct(U.DEFAULTS.constructions['lined-316L'].passivationO2MolPerMolCO2, 1)],
    ['| CS + 25-22-2 liner | {} mm + 8 mm | {} | {}% |', fmt(d({ vesselConstruction: 'lined-25-22-2' }).synthesis.vesselWallMm, 0), fmt(lined25.installedUsdPerKgDay, 1), fmt.pct(U.DEFAULTS.constructions['lined-25-22-2'].passivationO2MolPerMolCO2, 1)],
    ['| Solid super duplex | {} mm | {} | {}% | {} MPa allowable', fmt(DX.synthesis.vesselWallMm, 0), fmt(DX.installedUsdPerKgDay, 1), fmt.pct(U.DEFAULTS.constructions.duplex.passivationO2MolPerMolCO2, 1), fmt(U.DEFAULTS.alloys.duplex.allowableMPa, 0)],
    ['the whole HP section (vessels, exchangers, piping, pumps, CO₂ compressor) is ${} of the lean ${}', fmt(L.groups.hp, 1), fmt(L.installedUsdPerKgDay, 0)],
    ['Carbon steel at ${}/kg carries the pressure', fmt(require('../../data/bom.js').COMMODITIES.steel.usdPerKg, 2)],
    [`Solid duplex vessels cost \${} more per kg/day but cut passivation air (and the NH₃ vented with it) ~{}×; at the frontier the two ${Math.abs(row('frontierDuplex').lcopUsdPerKg - row('frontier').lcopUsdPerKg) < 0.0005 ? 'tie' : 'DIFFER'} (\${}/kg urea).`, fmt(DX.installedUsdPerKgDay - L.installedUsdPerKgDay, 0), fmt(U.DEFAULTS.constructions['lined-316L'].passivationO2MolPerMolCO2 / U.DEFAULTS.constructions.duplex.passivationO2MolPerMolCO2, 0), c3('frontierDuplex')],
    ['`data/bom.js` stainless (${}/kg) × premium: 316L-UG ×{}, 25-22-2 ×{}, super duplex ×{}', fmt(require('../../data/bom.js').COMMODITIES['stainless-steel'].usdPerKg, 1), fmt(U.DEFAULTS.alloys['ss316L-ug'].premium, 1), fmt(U.DEFAULTS.alloys['ss25-22-2'].premium, 1), fmt(U.DEFAULTS.alloys.duplex.premium, 1)],

    // Scale
    scaleRow('10', 1e4),
    scaleRow('30', 3e4),
    ['| **100 (scoreboard)** | **{}** | {} | **{}** | {} | {} | **{}** |', fmt.int(T.installedUsdPerKgDay), ii(T.idiotIndex), fmt(L.installedUsdPerKgDay, 0), fmt(L.installedUsdPerTonneYear, 0), ii(L.idiotIndex), fmt.int(L.recipeUsdPerKgDay)],
    scaleRow('300', 3e5),
    scaleRow('1,000', 1e6),
    scaleRow('3,500 (world scale)', 3.5e6),
    ['Today\'s preset at world scale (${}/kg·day, ${} per t/yr)', fmt(Tw.installedUsdPerKgDay, 0), fmt(Tw.installedUsdPerTonneYear, 0)],
    ['make lean 10 t/day units {}× the cost of 100 t/day per kg/day', fmt(L10.installedUsdPerKgDay / L.installedUsdPerKgDay, 1)],

    // Sun-following
    ['the urea unit\'s capex is ~{}× its energy cost.', fmt(capexVsEnergy, 1)],
    sfRow(`Lean, baseload (firmed as electricity; turndown ${fmt.pct(L.minTurndown, 0)}%)`, 'todayLean', 'frontier'),
    sfRow('Lean, heat-store firmed (`heatStore`)', 'todayHeatStore', 'frontierHeatStore'),
    sfRow('Lean, sun-following (`sunFollowing`)', 'todaySun', 'frontierSun'),
    (() => {
      // Sun-following against the battery-firmed lean unit: the sign of the gap picks the sentence.
      const gap = row('frontierSun').lcopUsdPerKg / row('frontier').lcopUsdPerKg - 1;
      const why = gap < 0
        ? ' and has changed sign: the squeeze makes oversizing cheap, so a sun-following unit comes out a hair ahead of the battery it would otherwise need.'
        : ': the squeeze makes oversizing cheap, but the battery still comes out a hair ahead of oversizing the unit.';
      return [`At the frontier the margin is small ({}%)${why}`, fmt.pct(Math.abs(gap), 0)];
    })(),
    ['(the engine\'s ${}/kg tank capacity is negligible)', fmt(0.5, 1)],
    ['Two parallel trains would let a plant turn down to {}% at night', fmt.pct(L.minTurndown / 2, 0)],

    // Abundance scoreboard
    ['Urea row: status, cost ÷ ${}, best pathway and top items.', fmt(row('today').priceUsdPerKg, 2)],
    sbRow('Today, no other designs', [['today', 3], ['todayToday', 0], ['todayLean', 3, true]]),
    sbRow('Frontier, every other design lean', [['frontierNoUrea', 2], ['frontierToday', 0], ['frontier', 4, true]]),
    [`With recipes only, the frontier urea row is ${row('frontierRecipes').status} at {}× (\${}).`, fmt(row('frontierRecipes').costRatio, 2), c3('frontierRecipes')],
    (fmt.pct(feasible('today')) === fmt.pct(feasible('todayLean')) && fmt.pct(feasible('frontier')) === fmt.pct(feasible('frontierNoUrea'))
      ? ['The feasible share of world tonnage does not change with this design ({}% today, {}% at the frontier); it moves urea from {}× to {}× of price at the frontier, mostly through energy ({}×) and variable O&M ({}×)',
        fmt.pct(feasible('today')), fmt.pct(feasible('frontier')), fmt(row('frontierNoUrea').costRatio, 2), fmt(row('frontier').costRatio, 2), fmt(LO.energyFactor, 2), fmt(LO.variableOmFactor, 2)]
      : ['The design moves the feasible share of world tonnage from {}% to {}% today and from {}% to {}% at the frontier; it moves urea from {}× to {}× of price at the frontier, mostly through energy ({}×) and variable O&M ({}×)',
        fmt.pct(feasible('today')), fmt.pct(feasible('todayLean')), fmt.pct(feasible('frontierNoUrea')), fmt.pct(feasible('frontier')), fmt(row('frontierNoUrea').costRatio, 2), fmt(row('frontier').costRatio, 2), fmt(LO.energyFactor, 2), fmt(LO.variableOmFactor, 2)]),
    ['**Next blocker:** at today\'s PV, the bought ammonia, {} kg × (${} + ${} freight) = ${}/kg urea, {}% of the lean cost.', fmt(nh3.kgPerKg, 3), fmt(nh3.usdPerKg, 2), fmt(nh3.freightUsdPerKg, 2), fmt(nh3Usd, 3), fmt.pct(nh3Usd / row('todayLean').lcopUsdPerKg, 0)],
    (() => {
      // The two largest frontier items, named for a reader.
      const NAME = { other: 'other O&M', energy: 'electricity', 'ammonia-feed': 'the in-house ammonia chain', 'co2-feed': 'CO₂ made in-house', urea: 'the urea unit' };
      const [a, b] = row('frontier').costItems;
      const name = i => NAME[i.id] || i.id;
      return [`At the frontier the largest items are ${name(a)} (\${}) and ${name(b)} (\${}).`, fmt(a.usdPerKg, 3), fmt(b.usdPerKg, 3)];
    })(),
    // Items are gross: what the site's byproducts (the electrolyzers' oxygen) sell for comes back off.
    ['The items are gross: the byproducts the site sells take ${}/kg back off.', fmt(row('frontier').costItems.reduce((t, i) => t + i.usdPerKg, 0) - row('frontier').lcopUsdPerKg, 3)],
    [`CO₂ comes from the \`${row('frontier').costItems.find(i => i.id === 'co2-feed').supplierId}\` recipe at \${}/kg urea instead of {} kg × (\${} + \${} freight) = \${} bought.`, fmt(item(row('frontier'), 'co2-feed'), 3), fmt(co2.kgPerKg, 3), fmt(co2.usdPerKg, 2), fmt(co2.freightUsdPerKg, 2), fmt(co2Usd, 3)],

    // Architecture
    ['A resistive steam generator (PV-direct or heat-store discharge) supplies the remaining {} kWh/kg.', fmt(L.energy.heat, 1)],
    ['- **Water.** Process condensate ({} kg/kg)', fmt(U.STOICH.waterKgPerKg, 1)],

    // BOM
    ...listedBom.map(([label, mat, prefix, note]) => bomRow(label, mat, prefix, note)),
    [`| Assembly + erection labour | bought-in | – | 0 | – | {} | {} h |`, fmt(part(L, 'Assembly').usd, 2), fmt.int(num(part(L, 'Assembly').note, /([\d,]+) h/))],
    [`| Pool reactor shell | steel | {} | {} | {} | {} | {} m³ liquid, Ø{} m × {} m, {} mm CS at {} bar |`, kgF(shell.kg), matF(shell.usdMaterials), String(shell.manufacturing), fmt(shell.usd, 2), fmt(num(shell.note, /([\d.]+) m³/), 1), fmt(num(shell.note, /Ø(\d+) mm/) / 1000, 1), fmt(num(shell.note, /× ([\d.]+) m/), 1), fmt(L.synthesis.vesselWallMm, 0), fmt(L.synthesis.pressureBar, 0)],
    [`| HP carbamate condenser tubes | super duplex | {} | {} | {} | {} | {} m², {} MW → 4.5 bar steam |`, kgF(condTubes.kg), matF(condTubes.usdMaterials), String(condTubes.manufacturing), fmt(condTubes.usd, 2), fmt(num(condTubes.note, /^([\d,]+) m²/), 0), fmt(num(condTubes.note, /([\d,]+) kW/) / 1000, 1)],
    [`| Steam recompressor | stainless | {} | {} | {} | {} | {} kW, COP {} |`, kgF(mvr.kg), matF(mvr.usdMaterials), String(mvr.manufacturing), fmt(mvr.usd, 2), fmt(num(mvr.note, /^([\d,]+) kW/), 0), fmt(U.balance(lean).cop, 1)],
    [`| HP stripper tubes | super duplex | {} | {} | {} | {} | {} m², {} tubes, {} MW at 205 °C |`, kgF(stripTubes.kg), matF(stripTubes.usdMaterials), String(stripTubes.manufacturing), fmt(stripTubes.usd, 2), fmt(num(stripTubes.note, /^([\d,]+) m²/), 0), fmt(num(stripTubes.note, /, ([\d,]+) tubes/), 0), fmt(num(stripTubes.note, /([\d,]+) kW/) / 1000, 1)],
    [`| Passivation-air dosing | bought-in | – | 0 | – | {} | {}% O₂ in the CO₂ |`, fmt(part(L, 'Passivation-air').usd, 2), fmt.pct(U.DEFAULTS.constructions['lined-316L'].passivationO2MolPerMolCO2, 1)],
    [`| Desorbers + hydrolyser | 316L-UG | {} | {} | {} | {} | {} t/h condensate |`, kgF(desorb.kg), matF(desorb.usdMaterials), String(desorb.manufacturing), fmt(desorb.usd, 2), fmt(num(desorb.note, /^([\d.]+) t\/h/), 1)],
    [`| CO₂ compressor | steel | {} | {} | {} | {} | {} kW, {} → {} bar |`, kgF(co2c.kg), matF(co2c.usdMaterials), String(co2c.manufacturing), fmt(co2c.usd, 2), fmt(num(co2c.note, /^([\d,]+) kW/), 0), fmt(num(co2c.note, /kW, ([\d.]+)→/), 2), fmt(L.synthesis.pressureBar, 0)],
    [`| … {} smaller lines | | | | | {} |`, String(smaller.length), fmt(smaller.reduce((s, q) => s + q.usd, 0), 1)],
    ['| **Total** | | | **{}** | | **{}** | idiot index {}× |', fmt(L.materialsUsdPerKgDay, 2), fmt(L.installedUsdPerKgDay, 1), ii(L.idiotIndex)],
    ['{}% of the lean installed cost is still bought-in items or installation', fmt.pct(boughtShare, 0)],

    // Risks, engine changes
    ['If it fails, `heatStore` costs ${}/kg urea more at today\'s PV.', fmt(row('todayHeatStore').lcopUsdPerKg - row('todayLean').lcopUsdPerKg, 3)],
    ['Fall-backs: prilling (+${} per kg/day) or a small fluid-bed granulator (+${}).', fmt(prill.installedUsdPerKgDay - L.installedUsdPerKgDay, 0), fmt(gran.installedUsdPerKgDay - L.installedUsdPerKgDay, 0)],
    ['${} engineering, ${} instruments and ${} HP valves per kg/day are targets', fmt(part(L, 'Engineering').usd, 0), fmt(part(L, 'Instruments').usd, 0), fmt(part(L, 'HP valves').usd, 0)],
    ['A small plant pays a licence of ~${} per t/day (the today preset); the today preset\'s ${} engineering + licence and ${} instruments', fmt.int(today.licenceUsdPerTpd), fmt(tEng, 0), fmt(tInst, 0)],
    ['Solid duplex removes that risk for +${} per kg/day', fmt(DX.installedUsdPerKgDay - L.installedUsdPerKgDay, 0)],
    ['The `solution` option (no evaporation or finishing, {} kWh/kg, ${} per kg/day)', fmt(sol.kWhPerKg, 2), fmt(sol.installedUsdPerKgDay, 0)],
    ['this unit is ~{}% heat (stripper top-up) and ~{}% electricity', fmt.pct(L.heatShare, 0), fmt.pct(1 - L.heatShare, 0)],
    ['Without recompression the unit rejects ~{} kWh/kg of 147 °C LP steam', fmt(L.heat.surplus, 1)],
    ['Process condensate ({} kg/kg urea) could replace SWRO product', fmt(U.STOICH.waterKgPerKg, 2)],
    ['(${} per kg/day at 3,500 t/day vs ${} at 100)', fmt(Lw.installedUsdPerKgDay, 0), fmt(L.installedUsdPerKgDay, 0)],
    ['fitted from 10 to 1,000 t/day (lean {}, today {})', fmt(LO.scaleExponent, 2), fmt(TO.scaleExponent, 2)],
  ];
}

module.exports = { scenarios, facts };
