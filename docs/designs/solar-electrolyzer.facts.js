// Checked numbers in solar-electrolyzer.md (scripts/doc-facts.cjs).
const D = require('../../engine/designs/electrolyzer.js');
const Bom = require('../../data/bom.js');
const Arr = require('../../engine/designs/solar-array.js');
const SITES = require('../../data/sites.js').SITES;
const O2 = require('../../data/markets.js').MARKETS.oxygen;

const E = 'electrolyzer';
const SITE = require('../../data/sites.js').SITES.find(s => s.id === 'chile-mejillones');
const scenarios = {
  today: { base: 'today' },
  todayLean: { base: 'today', ds: { [E]: { preset: 'lean', overrides: {} } } },
  frontierRecipe: { base: 'frontier', ds: { [E]: null } },
  frontierToday: { base: 'frontier', ds: { [E]: { preset: 'today', overrides: {} } } },
  frontier: { base: 'frontier' },
};
const PRODUCTS = ['hydrogen', 'ammonia', 'ethylene', 'diesel'];

function facts({ board, fmt }) {
  const T = D.design(D.PRESETS.today.params);
  const L = D.design(D.PRESETS.lean.params);
  const lc = (d, pv) => D.lcoh(d.params, SITE, { pvUsdPerKWp: pv });
  const best = (d, pv) => D.optimizeCurrentDensity(d.params, SITE, { pvUsdPerKWp: pv }).best.j;
  const [T758, T250, T76] = [758, 250, 76].map(pv => lc(T, pv));
  const [L758, L250, L76] = [758, 250, 76].map(pv => lc(L, pv));
  const oT = D.simulatorOverride(D.PRESETS.today.params).electrolyzer;
  const oL = D.simulatorOverride(D.PRESETS.lean.params).electrolyzer;
  const row = (name, product) => board(name).row(product);
  const item = (r, id) => {
    const c = r.costItems.find(x => x.id === id);
    if (!c) throw new Error(`${r.key}: no cost item ${id}`);
    return c.usdPerKg;
  };
  const part = (d, name) => {
    const p = d.bom.find(x => x.part === name);
    if (!p) throw new Error(`no part ${name}`);
    return p;
  };
  const mfg = x => (Number.isInteger(x) ? fmt(x, 0) : fmt(x, 1));
  const bomRow = (label, name, material) => {
    const p = part(L, name);
    return [`| ${label} | ${material} | {} | {} | {} | {} |`, fmt.sig(p.kg, 2), fmt(p.usdMaterials, 2), mfg(p.manufacturing), fmt(p.usd, 2)];
  };
  const bought = (label, name) => [`| ${label} | — | — | — | — | {} |`, fmt(part(L, name).usd, 2)];

  // Scoreboard cells.
  const h = PRODUCTS.map(p => row('today', p));
  const head = p => {
    const r = row('today', p);
    return r.worldDemandT >= 1e9 ? [`{} Gt, $`, fmt(r.worldDemandT / 1e9, 2)] : [`{} Mt, $`, fmt(r.worldDemandT / 1e6, 0)];
  };
  const cell = (name, p, { cost = true, digits = 2, items = 0, bold = false, sep = ': ' } = {}) => {
    const r = row(name, p);
    const ratio = bold ? '**{}×**' : '{}×';
    if (!cost) return [`${r.status} ${ratio}`, [fmt(r.costRatio, 2)]];
    const top = r.costItems.slice(0, items);
    const tail = items ? sep + top.map(c => `${c.id} {}`).join(', ') : '';
    return [`${r.status} ${ratio} ($` + `{}${tail})`, [fmt(r.costRatio, 2), fmt(r.lcopUsdPerKg, digits), ...top.map(c => fmt(c.usdPerKg, digits === 2 ? 2 : 3))]];
  };
  const tableRow = (label, cells) => [`| ${label} | ${cells.map(c => c[0]).join(' | ')} |`, ...cells.flatMap(c => c[1])];
  const frontierCut = PRODUCTS.map(p => 1 - row('frontier', p).lcopUsdPerKg / row('frontierRecipe', p).lcopUsdPerKg);
  const elyItem = r => {
    const c = r.costItems.find(x => x.id === 'electrolyzer');
    return c ? c.usdPerKg : 0;
  };

  // ---- the road to $0.10/kg: cumulative steps, each a questioned constraint
  const road = (() => {
    const cost = (arrayParams, stackParams, site, fin, scan) => {
      const a = Arr.design(arrayParams);
      const usdPerKWp = fin.arrayAtMaterials ? a.materialsUsdPerKWp * fin.arrayAtMaterials : a.installedUsdPerKWp;
      const opts = { pvUsdPerKWp: usdPerKWp, discountRate: fin.rate, pvOmFrac: (fin.arrayAtMaterials ? 0.5 : 1) * a.omUsdPerKWpYear / usdPerKWp, waterUsdPerKg: fin.water, array: Arr.pvOverride(arrayParams).array, stackOmFrac: fin.stackOm };
      const sp = { ...stackParams, lifeYears: fin.life, discountRate: fin.rate };
      let l = D.lcoh(sp, site, opts);
      for (const j of scan ? [0.8, 1.0] : []) {
        const t = D.lcoh({ ...sp, currentDensityAPerCm2: j }, site, opts);
        if (t.usdPerKg < l.usdPerKg) l = t;
      }
      return { l, a, usdPerKWp, fin };
    };
    const built = { ...Arr.PRESETS['lean-2026'].params };
    const lean = { ...Arr.PRESETS.lean.params };
    const fin0 = { rate: 0.08, life: 25, water: 0.03, stackOm: 0.02 };
    const steps = [];
    const add = (label, r) => { steps.push({ label, ...r }); return r; };
    add('Buildable array, lean stack, Mejillones, capital at 8% over 25 years', cost(built, {}, SITE, fin0));
    add('Lean array', cost(lean, {}, SITE, fin0));
    let site = SITE;
    let bestSite = null;
    for (const s of SITES) {
      const r = cost(lean, {}, s, fin0);
      if (Number.isFinite(r.l.usdPerKg) && (!bestSite || r.l.usdPerKg < bestSite.l.usdPerKg)) { bestSite = r; site = s; }
    }
    add('The best site', bestSite);
    const fin1 = { ...fin0, rate: 0.04 };
    add('Capital at 4%', cost(lean, {}, site, fin1));
    const fin2 = { ...fin1, life: 40 };
    const lean40 = { ...lean, lifeYears: 40, degradationPerYear: 0.003 };
    add('A 40-year plant, modules losing 0.3% a year', cost(lean40, {}, site, fin2));
    const fin3 = { ...fin2, water: 0.005, stackOm: 0.005 };
    add('Water at desalination cost; stack upkeep 0.5% a year', cost(lean40, {}, site, fin3));
    const del = { ...lean40, backGlassMm: 0, softShare: 0.03, acLoadShare: 0, insuranceFrac: 0, protectionUsdPerKWp: 2 };
    add('Array: no back glass, no insurance, no AC loads, 3% soft costs', cost(del, {}, site, fin3));
    const stackDel = { auxKWhPerKg: 0.3, auxiliariesUsdPerKW: 3, installFactor: 1.05 };
    add('Stack: auxiliaries 0.3 kWh/kg and $3/kW, install factor 1.05', cost(del, stackDel, site, fin3));
    const opt = { ...del, efficiency: 0.30, polysiliconGPerW: 1.0, silverMgPerW: 0, frontGlassMm: 1.6, moduleConversionUsdPerKWp: 15 };
    add('30% tandem modules, 1 g/W silicon, no silver, 1.6 mm glass', cost(opt, stackDel, site, fin3, true));
    const stackLim = { ...stackDel, manufacturing: { plates: 1.5, electrodes: 1.5, gaskets: 1.5, endHardware: 1.5, bop: 1.5, civil: 1.5 }, gapOhmCm2: 0.02, shuntACm2: 0.004 };
    add('Stack at 1.5× its materials, bubble-free zero-gap cells', cost(opt, stackLim, site, fin3, true));
    add('Array at 1.5× its materials', cost(opt, stackLim, site, { ...fin3, arrayAtMaterials: 1.5 }, true));
    add('Array at its materials', cost(opt, stackLim, site, { ...fin3, arrayAtMaterials: 1 }, true));
    const last = add('Capital at 2%', cost(opt, stackLim, site, { ...fin3, rate: 0.02, arrayAtMaterials: 1 }, true));
    // Physics floor on that array: every kWh into hydrogen's heating value, a free stack.
    const y = last.l.design.year.busKWhPerKWpYear;
    const crf = (r, n) => r / (1 - (1 + r) ** -n);
    const floor = (39.41 / y) * last.usdPerKWp * (crf(0.02, 40) + 0.5 * last.a.omUsdPerKWpYear / last.usdPerKWp) + 0.005;
    // What the whole plant may cost per m² of module for $0.10/kg.
    const budget = (r, n, eff, kWhPerKg) => (0.10 * y * eff / kWhPerKg) / crf(r, n);
    // Oxygen sold beside the hydrogen: 8 kg per kg, at the market's price and at the low end of its band.
    const o2KgPerKg = 15.999 / 2.01588;
    const firstUnder = usdPerKgO2 => steps.find(s => s.l.usdPerKg - o2KgPerKg * usdPerKgO2 <= 0.10);
    return { steps, site, floor, y, budget, last, o2KgPerKg, firstUnder };
  })();
  const roadRow = s => [`| ${s.label} | {} | {} | {} | {} + {} | **{}** |`, fmt(s.usdPerKWp, 0), fmt(s.l.design.installedUsdPerKW, 0), fmt(s.l.design.kWhPerKg, 1), fmt(s.l.parts.pv, 2), fmt(s.l.parts.stack, 2), fmt(s.l.usdPerKg, 2)];
  const roadFacts = () => [
    ...road.steps.map(roadRow),
    [`The best site is ${road.site.name} ({} kWh per kWp a year at the bus)`, fmt.int(Math.round(road.y / 10) * 10)],
    ['the same array would make hydrogen at ${}/kg', fmt(road.floor, 3)],
    ['Oxygen comes off at {} kg per kg of hydrogen. At the ${}/kg the simulator pays for it that is ${} per kg of hydrogen; at ${}, the low end of its price band, ${}.',
      fmt(road.o2KgPerKg, 1), fmt(O2.priceUsdPerKg, 2), fmt(road.o2KgPerKg * O2.priceUsdPerKg, 2), fmt(O2.priceBandUsdPerKg[0], 2), fmt(road.o2KgPerKg * O2.priceBandUsdPerKg[0], 2)],
    [`hydrogen nets $0.10/kg from the row "${road.firstUnder(O2.priceUsdPerKg).label}" (\${} − \${}), and with oxygen at the low price from the row "${road.firstUnder(O2.priceBandUsdPerKg[0]).label}"`,
      fmt(road.firstUnder(O2.priceUsdPerKg).l.usdPerKg, 2), fmt(road.o2KgPerKg * O2.priceUsdPerKg, 2)],
    ['The world uses about {} Mt of oxygen a year, the oxygen of {} Mt of hydrogen', fmt(O2.worldDemandTPerYear / 1e6, 0), fmt(O2.worldDemandTPerYear / 1e6 / road.o2KgPerKg, 0)],
    ['about ${} per m² of module at 8% over 25 years, and ${} at 2% over 40', fmt(road.budget(0.08, 25, 0.245, 51.5), 0), fmt(road.budget(0.02, 40, 0.30, 50), 0)],
    ['the lean array costs ${} per m² and its raw materials ${}', fmt(Arr.design(Arr.PRESETS.lean.params).installedUsdPerKWp * 0.245, 0), fmt(Arr.design(Arr.PRESETS.lean.params).materialsUsdPerKWp * 0.245, 0)],
  ];

  // ---- a year on sunlight, and what matters
  const pct = (v, d = 1) => fmt.pct(v, d);
  const yT = T.year;
  const yL = L.year;
  const kg = params => D.solarYear(params).kgPerKWpYear;
  const matched = kg({ cellsPerModule: yL.cellsPerModule });
  const off = d => pct(1 - kg({ cellsPerModule: yL.cellsPerModule + d }) / matched);
  const h2 = params => D.lcoh(params, SITE, { pvUsdPerKWp: 175 }).usdPerKg;
  const base = h2({});
  const sens = (label, params) => {
    const d = D.design(params);
    const v = h2(params);
    return [`| ${label} | {} | {} | {} | {}% |`, fmt(d.installedUsdPerKW, 0), fmt(d.kWhPerKg, 1), fmt(v, 2), fmt.signed((v / base - 1) * 100, 1)];
  };
  const Z = { separator: 'zirfon', lyeCycles: 'mixed' };
  const dear = { manufacturing: { plates: 4, electrodes: 5, gaskets: 6, endHardware: 4, bop: 6, civil: 3 } };
  const heavy = { bop: { atmospheric: { steelKgPerKW: 12, stainlessKgPerKW: 2.4, copperKgPerKW: 0.15, polymerKgPerKW: 0.9 } } };
  const pessimistic = { electrodes: 'plain', shutdownProtection: 'none', heatLossWPerKPerKW: 7, shuntACm2: 0.024, crossoverACm2: 0.002, gapOhmCm2: 0.34, installFactor: 1.5, ...dear, ...heavy };
  const todayDirect = { ...D.PRESETS.today.params, coupling: 'direct-dc', shutdownProtection: 'hold' };
  const yearFacts = () => [
    ['| Share of the array\'s available energy the stack takes | {}% | {}% |', pct(yT.capture), pct(yL.capture)],
    ['| Stack cells in series per 600 W PV module | — | {} |', fmt(yL.cellsPerModule, 1)],
    ['| Stack nameplate per kW of the array\'s peak | {} kW | {} kW |', fmt(yT.stackKWPerBusKW, 2), fmt(yL.stackKWPerBusKW, 2)],
    ['| Mean lye temperature while running | {} °C | {} °C |', fmt(yT.meanTempC, 0), fmt(yL.meanTempC, 0)],
    ['| Minimum load | {}% of nameplate | {}% |', pct(yT.minCurrentDensity / T.params.currentDensityAPerCm2, 0), pct(yL.minCurrentDensity / L.params.currentDensityAPerCm2, 0)],
    ['| Energy below minimum load | {}% of the year | {}% |', pct(yT.belowMinLoad), pct(yL.belowMinLoad)],
    ['| Hours a year | {} | {} |', fmt.int(Math.round(yT.hoursPerYear / 100) * 100), fmt.int(Math.round(yL.hoursPerYear / 100) * 100)],
    ['| Refurbished (at 10% voltage rise) | every {} years | every {} years |', fmt(yT.stackLifeYears, 1), fmt(yL.stackLifeYears, 1)],
    ['| Voltage rise when refurbished | {} mV | {} mV |', fmt(yT.endOfLifeWearV * 1000, 0), fmt(yL.endOfLifeWearV * 1000, 0)],
    ['| Stack energy, new → worn | {} → {} kWh/kg | {} → {} kWh/kg |', fmt(yT.newStackKWhPerKg, 1), fmt(yT.endOfLifeStackKWhPerKg, 1), fmt(yL.newStackKWhPerKg, 1), fmt(yL.endOfLifeStackKWhPerKg, 1)],
    ['**Direct coupling loses about {}%, not 5%, when the string matches the stack**', pct(1 - yL.capture, 0)],
    ['a cell too few per module costs {}%; a cell too many costs {}%, and two cost {}%', off(-1), off(1), off(2)],
    ['a new stack averages {} kWh/kg over the year against {} at its nameplate point', fmt(yL.newStackKWhPerKg, 1), fmt(L.stackKWhPerKg, 1)],
    ['At 30 bar gas crossover sets its minimum load at {}%, it loses {}% of the year below that, and unprotected nightly discharge wears out its electrodes every {} years: {} kWh/kg against {}.',
      pct(yT.minCurrentDensity / T.params.currentDensityAPerCm2, 0), pct(yT.belowMinLoad), fmt(yT.stackLifeYears, 1), fmt(T.kWhPerKg, 1), fmt(L.kWhPerKg, 1)],
    ['| Lean design | {} | {} | {} | — |', fmt(L.installedUsdPerKW, 0), fmt(L.kWhPerKg, 1), fmt(base, 2)],
    sens('Bare nickel electrodes (no activation)', { electrodes: 'plain' }),
    sens('Zirfon separator at $200/m², mixed lye', Z),
    sens('PPS cloth with mixed lye (one loop)', { lyeCycles: 'mixed' }),
    sens('No night-time protection', { shutdownProtection: 'none' }),
    sens('Strings re-matched as the stack wears', { retapOverLife: true }),
    sens('Never refurbished (one stack for 25 years)', { refurbishAtWearFraction: 0 }),
    sens('Hour wear ×3 (6 µV/h)', { wearMicroVPerHour: 6 }),
    sens('DC-DC converter instead of direct coupling', { coupling: 'dc-dc' }),
    sens('Rectifier instead of direct coupling', { coupling: 'rectifier' }),
    sens('Uninsulated stack', { heatLossWPerKPerKW: 7 }),
    sens('Shunt currents ×3', { shuntACm2: 0.024 }),
    sens('Gas crossover ×4', { crossoverACm2: 0.002 }),
    sens('Cell resistance: gap term ×2', { gapOhmCm2: 0.34 }),
    sens('Manufacturing factors ×2', dear),
    sens('Balance-of-plant steel ×3', heavy),
    sens('Install factor 1.5', { installFactor: 1.5 }),
    sens('Current density 0.3 A/cm²', { currentDensityAPerCm2: 0.3 }),
    sens('Current density 1.0 A/cm²', { currentDensityAPerCm2: 1 }),
    sens('All of the pessimistic ones together', pessimistic),
    sens('Today\'s stack, direct-coupled and protected', todayDirect),
    ['Bare nickel costs {} V', fmt(D.cellVoltage(0.6, { ...L.params, electrodes: 'plain' }) - D.cellVoltage(0.6, L.params), 1)],
    ['If cheap cloth needs a mixed loop, its minimum load is {}%', pct(D.minCurrentDensity({ ...L.params, lyeCycles: 'mixed' }) / L.params.currentDensityAPerCm2, 0)],
  ];

  return [
    ['At today\'s PV, green H₂ costs ${}/kg against ${}, and the recipe electrolyzer (${}/kW) is ${}/kg of it. That price is ~{}× the class\'s raw materials',
      fmt(h[0].lcopUsdPerKg, 2), fmt(h[0].priceUsdPerKg, 2), fmt.int(D.RECIPE.electrolyzer.usdPerKgDay / (D.RECIPE.electrolyzer.kWhPerKg / 24)), fmt(item(h[0], 'electrolyzer'), 2), fmt(1 / Bom.floors().electrolyzer.floorFraction, 0)],
    ['| Energy | ≤ 54 kWh/kg averaged over real days and the stack\'s life | Every kWh/kg is ~{}% more PV |', fmt.pct(1 / L.kWhPerKg, 0)],
    ['sized to its own duty; the simulator prices it from the {} bar outlet |', fmt(oL.outletP_bar, 2)],

    ['## Model results (Mejillones, Chile: {} kWh/kWp·day)', fmt(SITE.pvKWhPerKWpDay, 2)],
    ['| Installed, with refurbishments | **${}/kW** (${} per kg/day) | **${}/kW** (${} per kg/day) |', fmt(T.installedUsdPerKW, 0), fmt(T.installedUsdPerKgDay, 0), fmt(L.installedUsdPerKW, 0), fmt(L.installedUsdPerKgDay, 0)],
    ['| First cost / each refurbishment | ${} / ${} per kW | ${} / ${} per kW |', fmt(T.firstCostUsdPerKW, 0), fmt(T.refurbishUsdPerKW, 0), fmt(L.firstCostUsdPerKW, 0), fmt(L.refurbishUsdPerKW, 0)],
    ['| Raw materials | ${}/kW | ${}/kW |', fmt(T.materialsUsdPerKW, 0), fmt(L.materialsUsdPerKW, 1)],
    ['| Idiot index | {}× | {}× |', fmt(T.idiotIndex, 1), fmt(L.idiotIndex, 1)],
    ['| Energy | {} kWh/kg ({} A/cm², {} V) | {} kWh/kg ({} A/cm², {} V) |', fmt(T.kWhPerKg, 1), fmt(T.params.currentDensityAPerCm2, 1), fmt(T.cellVoltage, 2), fmt(L.kWhPerKg, 1), fmt(L.params.currentDensityAPerCm2, 1), fmt(L.cellVoltage, 2)],
    ['| H₂ on sunlight, PV $758/kWp (today) | ${}/kg (stack ${}, PV ${}) | ${}/kg (stack ${}, PV ${}) |', fmt(T758.usdPerKg, 2), fmt(T758.parts.stack, 2), fmt(T758.parts.pv, 2), fmt(L758.usdPerKg, 2), fmt(L758.parts.stack, 2), fmt(L758.parts.pv, 2)],
    ['| H₂, PV $250/kWp (3×) | ${}/kg | ${}/kg |', fmt(T250.usdPerKg, 2), fmt(L250.usdPerKg, 2)],
    ['| H₂, PV $76/kWp (10×) | ${}/kg (stack ${}) | **${}/kg** |', fmt(T76.usdPerKg, 2), fmt(T76.parts.stack, 2), fmt(L76.usdPerKg, 2)],
    ['| Best current density at 10× PV | {} A/cm² | {} A/cm² |', fmt(best(T, 76), 2), fmt(best(L, 76), 2)],
    ['| Best current density at today\'s PV | {} A/cm² | {} A/cm² |', fmt(best(T, 758), 2), fmt(best(L, 758), 2)],
    ['| Full-load h/day, stack oversizing (PV $758 → $76) | {} → {} h, {}× → {}× | {} → {} h, {}× → {}× |',
      fmt(T758.fullLoadHoursPerDay, 1), fmt(T76.fullLoadHoursPerDay, 1), fmt(T758.nameplateFactor, 2), fmt(T76.nameplateFactor, 2),
      fmt(L758.fullLoadHoursPerDay, 1), fmt(L76.fullLoadHoursPerDay, 1), fmt(L758.nameplateFactor, 2), fmt(L76.nameplateFactor, 2)],
    ['| PV per kg H₂/day (PV $758 → $76) | {} → {} kWp | {} → {} kWp |', fmt(T758.pvKWpPerKgDay, 1), fmt(T76.pvKWpPerKgDay, 1), fmt(L758.pvKWpPerKgDay, 1), fmt(L76.pvKWpPerKgDay, 1)],
    ['| `simulatorOverride` capex / energy / materials factor | {} / {} / {} | **{} / {} / {}** |', fmt.sig(oT.capexFactor, 3), fmt.sig(oT.energyFactor, 3), fmt.sig(oT.materialsFactor, 3), fmt.sig(oL.capexFactor, 3), fmt.sig(oL.energyFactor, 4), fmt.sig(oL.materialsFactor, 2)],
    ['| `refMultiple` / `scaleExponent` | {} / {} (priced per kW: no plant-size term) | {} / {} |', fmt(oT.refMultiple, 0), fmt(oT.scaleExponent, 0), fmt(oL.refMultiple, 0), fmt(oL.scaleExponent, 0)],
    ['| `outletP_bar` (H₂ delivery pressure) | {} bar | {} bar |', fmt(oT.outletP_bar, 0), fmt(oL.outletP_bar, 2)],
    ['- **With a lean stack, PV is ~{}% of $/kg at today\'s PV.**', fmt.pct(L758.parts.pv / L758.usdPerKg, 0)],
    ['- **With cheap PV, today\'s stacks become the cost** (${} of ${}). The lean design takes $/kg from ${} to ${} at 10× cheaper PV.', fmt(T76.parts.stack, 2), fmt(T76.usdPerKg, 2), fmt(T76.usdPerKg, 2), fmt(L76.usdPerKg, 2)],
    ['Run low ({} A/cm²) when PV is dear', fmt(best(L, 758), 2)],

    ...yearFacts(),
    ...roadFacts(),
    [`| Scenario | Hydrogen (${head('hydrogen')[0]}{}) | Ammonia (${head('ammonia')[0]}{}) | Ethylene (${head('ethylene')[0]}{}) | Diesel (${head('diesel')[0]}{}) |`,
      ...PRODUCTS.flatMap(p => [head(p)[1], fmt(row('today', p).priceUsdPerKg, 2)])],
    tableRow('Today, recipe', [cell('today', 'hydrogen', { items: 2 }), cell('today', 'ammonia'), cell('today', 'ethylene'), cell('today', 'diesel')]),
    tableRow('Today, lean electrolyzer only', [cell('todayLean', 'hydrogen', { items: 2 }), cell('todayLean', 'ammonia'), cell('todayLean', 'ethylene', { cost: false }), cell('todayLean', 'diesel', { cost: false })]),
    tableRow('Frontier, every lean design except this', [
      [`${row('frontierRecipe', 'hydrogen').status} {}× ($` + '{}; electrolyzer {})', [fmt(row('frontierRecipe', 'hydrogen').costRatio, 2), fmt(row('frontierRecipe', 'hydrogen').lcopUsdPerKg, 3), fmt(elyItem(row('frontierRecipe', 'hydrogen')), 3)]],
      cell('frontierRecipe', 'ammonia', { digits: 3 }), cell('frontierRecipe', 'ethylene', { digits: 3 }), cell('frontierRecipe', 'diesel', { digits: 3 })]),
    tableRow('Frontier, today\'s electrolyzer design', PRODUCTS.map(p => cell('frontierToday', p, { digits: 3 }))),
    tableRow('Frontier, every lean design', PRODUCTS.map(p => cell('frontier', p, { digits: 3, bold: true }))),
    ['the lean design still takes {}–{}% off their cost', fmt.pct(Math.min(...frontierCut), 0), fmt.pct(Math.max(...frontierCut), 0)],

    ['bipolar filter-press, ~{} cells × {} m² active (~{} MW at {} A/cm²)', fmt(L.params.cellsPerStack, 0), fmt(L.params.cellAreaM2, 1), fmt(L.stackKW / 1000, 1), fmt(L.params.currentDensityAPerCm2, 1)],
    ['Separator: PPS cloth at an assumed ${}/m² (no public price); Zirfon-type at ~${}/m²', fmt(L.params.separators.pps.usdPerM2, 0), fmt(L.params.separators.zirfon.usdPerM2, 0)],
    ['{} mm stamped carbon steel, {} µm Ni plating both faces', fmt(L.params.plateThicknessMm, 1), fmt(L.params.nickelPlatingUm, 0)],
    ['which is one reason the lye runs at {} °C on average', fmt(L.year.meanTempC, 0)],
    ['{} cells in series per 600 W module, so a {}-cell stack hangs on strings of {} modules', fmt(L.year.cellsPerModule, 1), fmt(L.params.cellsPerStack, 0), fmt(Math.ceil(L.params.cellsPerStack / L.year.cellsPerModule), 0)],
    ['**Shunt currents** are taken at {}% of nameplate current', fmt.pct(L.params.shuntACm2 / L.params.currentDensityAPerCm2, 1)],
    ['keep the trip point at {}% of nameplate', fmt.pct(L.year.minCurrentDensity / L.params.currentDensityAPerCm2, 0)],
    ['burns about {}% of the hydrogen', fmt.pct(L.params.purificationLoss, 1)],

    bought('Separator (purchased)', 'Separator (purchased)'),
    bomRow('BoP vessels, piping, skid', 'BoP vessels, piping, skid', 'steel'),
    bought('Install (×1.15)', 'Install (× factor)'),
    bomRow('BoP stainless (lye/gas)', 'BoP stainless (lye/gas)', 'stainless steel'),
    bomRow('DC bus / coupling copper', 'DC bus / coupling copper', 'copper'),
    bomRow('Electrodes (Ni mesh)', 'Electrodes (Ni mesh)', 'nickel'),
    bomRow('Foundations', 'Foundations', 'concrete'),
    bomRow('Bipolar plates', 'Bipolar plates', 'steel'),
    bomRow('Plate Ni plating', 'Plate Ni plating', 'nickel'),
    bomRow('BoP pumps, instruments (Cu)', 'BoP pumps, instruments (Cu)', 'copper'),
    bomRow('BoP polymer', 'BoP polymer', 'polymer'),
    bomRow('End plates + tie rods', 'End plates + tie rods', 'steel'),
    bought('Assembly labour', 'Assembly labour'),
    bought('Water treatment, gas drying, analysers, contactors', 'Water treatment, gas drying, analysers, contactors'),
    bought('Shutdown protection', 'Shutdown protection'),
    bought('Stack refurbishments (present value)', 'Stack refurbishments (present value)'),
    bought('Separate lye cycles', 'Separate lye cycles'),
    bought('Electrode activation', 'Electrode activation'),
    bought('KOH fill', 'KOH fill'),
    bomRow('Gaskets / frames', 'Gaskets / frames', 'polymer'),
    ['| **Total installed** | | | **{} (materials incl. separator)** | | **{}** |', fmt(L.materialsUsdPerKW, 1), fmt(L.installedUsdPerKW, 1)],
    ['Where today\'s ${}/kW goes instead: rectifier (${}), pressurized BoP fabricated at {}× materials (${}), thick electrodes at {}× (${}), {} mm plates at {}× (${}), assembly ~{} h/stack (${}), install {}×, and {} refurbishments (${} at present value).',
      fmt(T.installedUsdPerKW, 0), fmt(part(T, 'Power electronics').usd, 0), mfg(T.params.manufacturing.bop),
      fmt(['BoP vessels, piping, skid', 'BoP stainless (lye/gas)', 'BoP pumps, instruments (Cu)', 'BoP polymer'].reduce((s, n) => s + part(T, n).usd, 0), 0),
      mfg(T.params.manufacturing.electrodes), fmt(part(T, 'Electrodes (Ni mesh)').usd, 0),
      fmt(T.params.plateThicknessMm, 0), mfg(T.params.manufacturing.plates), fmt(part(T, 'Bipolar plates').usd, 0),
      fmt(T.params.assemblyHoursPerStack, 0), fmt(part(T, 'Assembly labour').usd, 0), fmt(T.params.installFactor, 1), fmt(T.year.stackLives - 1, 0), fmt(part(T, 'Stack refurbishments (present value)').usd, 0)],
  ];
}

module.exports = { scenarios, facts };
