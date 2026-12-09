// What the still-estimated numbers move: the sensitivity tables in docs/assumptions.md.
//
// Part 1 moves an engine-wide setting and re-runs the abundance scoreboard (year 0, today and the
// frontier), reporting the feasible share of world tonnage and the rows whose status changes.
// Part 2 moves one recipe-level estimate (a plant cost, a yield, an O&M line) on a copy of the
// pathways and re-evaluates the affected products at their scoreboard site and size.
//
// Usage: node scripts/assumptions.cjs [--part=1|2]
'use strict';
const { loadApp } = require('./lib/node-app.cjs');

const app = loadApp();
const C = app.FoundryCompany;
const S = app.Store;
const PATHWAYS = app.FoundryPathways.PATHWAYS;
const MARKETS = app.FoundryMarkets.MARKETS;
const SITES = app.FoundrySites.SITES;
const UNIT_TECH = app.FoundryUtilization.UNIT_TECH;
const REFINERY = app.FoundryDesigns['alumina-refinery'];
const part = (process.argv.find(a => a.startsWith('--part=')) || '').slice(7);

const baseConfig = which => {
  const c = structuredClone(S.toConfig({ ...S.defaults(), ...(which === 'frontier' ? S.FRONTIER : {}) }));
  c.build.allowPathways = null;
  return c;
};
const board = (config, pathways = PATHWAYS) =>
  C.abundanceScoreboard({ pathways, markets: MARKETS, sites: SITES, config }, { sizeMultiple: S.RANK_SIZE_MULTIPLE });
const pct = v => `${(100 * v).toFixed(1)}%`;
const shares = t => `${pct(t.feasibleShare)} (${pct(t.abundantShare)})`;

// ---------------------------------------------------------------- part 1: engine-wide settings
// Each patch edits a fresh copy of the scenario's engine config.
// A setting can patch the engine config (patch) or a copy of the pathways (pathways).
const scaleClass = (cls, f) => P => {
  for (const p of P) {
    if (p.capexByTechUsdPerKgDay?.[cls] > 0) p.capexByTechUsdPerKgDay[cls] *= f;
    for (const n of p.flowsheet?.nodes || []) if (n.kind === 'converter' && n.unit === cls && Number(n.capexUsdPerKgDay) > 0) n.capexUsdPerKgDay *= f;
  }
};
// Process plant costs with no stated source-plant size are anchored at each recipe's reference size
// (1 t/day for most). This anchors them instead at `multiple` × that size; designed units price
// themselves, so it moves recipe mode (today) only.
const anchorUnsized = multiple => P => {
  for (const p of P) {
    for (const n of p.flowsheet?.nodes || []) {
      if (n.kind !== 'converter' || !(Number(n.capexUsdPerKgDay) > 0) || Number(n.capexRefKgPerDay) > 0) continue;
      if ((UNIT_TECH[n.unit] || 'process') !== 'process') continue;
      n.capexRefKgPerDay = p.refOutputKgPerDay * multiple;
    }
  }
};
const pvOf = c => C.mergeConfig(c).pv;
const SETTINGS = [
  { label: 'Discount rate 8% → 6%', patch: c => { c.finance.discountRate = 0.06; } },
  { label: 'Discount rate 8% → 10%', patch: c => { c.finance.discountRate = 0.10; } },
  // The frontier builds its own designed array, priced from its parts and the same at every site, so
  // the market-price rows move today only. A scenario leaves PV upkeep to the engine default, so the
  // upkeep rows scale the effective value (pvOf), not the scenario's (unset) one.
  { label: 'Solar at the world average ($667/kWp) at every site, not at each market\'s own 2025 price', only: 'today', patch: c => { c.pv.regionalPrices = false; } },
  { label: 'Solar back at IRENA 2023\'s $758/kWp world average at every site (the default before this pass)', only: 'today',
    patch: c => { const pv = pvOf(c); c.pv.capexUsdPerKWp = pv.capexUsdPerKWp * 758 / 667; c.pv.fixedOmFracPerYear = pv.fixedOmFracPerYear * 667 / 758; c.pv.regionalPrices = false; } },
  { label: 'Solar upkeep at the bottom-up $20/kWp·yr at every site, not IRENA\'s $21.26 (OECD) and $11.23 (elsewhere)', only: 'today',
    patch: c => { c.pv.regional = { ...pvOf(c).regional, upkeepUsdPerKWpYear: { oecd: 20, other: 20 } }; } },
  { label: 'Battery $125 → $142 per usable kWh (2026 rack rise passed through)', patch: c => { c.utilization = { ...c.utilization, battery: { ...c.utilization.battery, usdPerKWh: c.utilization.battery.usdPerKWh * 142 / 125 } }; } },
  { label: 'Battery back at $350/kWh (the default before this pass)', patch: c => { c.utilization = { ...c.utilization, battery: { ...c.utilization.battery, usdPerKWh: 350 } }; } },
  { label: 'Heat store $150 → $85/kWh_th (bottom of the 2025 range)', patch: c => { c.utilization = { ...c.utilization, thermal: { ...c.utilization.thermal, usdPerKWh: 85 } }; } },
  { label: 'Heat store $150 → $210/kWh_th (top of the 2025 range)', patch: c => { c.utilization = { ...c.utilization, thermal: { ...c.utilization.thermal, usdPerKWh: 210 } }; } },
  // The molten-salt store for steam-grade heat (engine/utilization.js steamStore).
  { label: 'Salt store $70 → $35/kWh_th (tanks and salt alone, as built)', patch: c => { c.utilization = { ...c.utilization, steamStore: { usdPerKWh: 35 } }; } },
  { label: 'Salt store $70 → $100/kWh_th', patch: c => { c.utilization = { ...c.utilization, steamStore: { usdPerKWh: 100 } }; } },
  { label: 'No salt store: steam rides a battery or brick', patch: c => { c.utilization = { ...c.utilization, steamStore: { usdPerKWh: 1e9 } }; } },
  { label: 'Salt store upkeep 2% → 8% of its cost a year (a whole trough plant\'s storage upkeep, crew and pumping included)', patch: c => { c.utilization = { ...c.utilization, steamStore: { fixedOmFrac: 0.08 } }; } },
  // The alumina refinery's steam (engine/designs/alumina-refinery.js).
  { label: 'Alumina refinery recompresses its waste vapour into digestion steam (3.4 kWh of steam per kWh; not built at scale)', only: 'today', patch: c => { c.designs = { ...c.designs, units: { ...c.designs?.units, ...REFINERY.simulatorOverride({ steamSupply: 'recovery' }) } }; } },
  { label: 'The same, recompressing digestion vapour only (2.26 kWh of steam per kWh)', only: 'today', patch: c => { c.designs = { ...c.designs, units: { ...c.designs?.units, ...REFINERY.simulatorOverride({ steamSupply: 'recovery', steamCop: 2.26 }) } }; } },
  { label: 'Smelter pot shells heat the refinery (0.77 kWh per kg aluminium, measured on one pot), boilers for the rest', only: 'today', patch: c => { c.designs = { ...c.designs, units: { ...c.designs?.units, ...REFINERY.simulatorOverride({ potHeat: true }) } }; } },
  { label: 'Alumina refinery keeps electric boilers (no steam recovery)', only: 'frontier', patch: c => { c.designs = { ...c.designs, units: { ...c.designs?.units, ...REFINERY.simulatorOverride({}) } }; } },
  // How well a brick store reaches kiln temperatures (engine/utilization.js heatGrades, thermal.maxC).
  { label: 'Heat store peaks at 1,500 → 1,800 °C (conductive firebrick, demonstrated 2026)', patch: c => { c.utilization = { ...c.utilization, thermal: { ...c.utilization.thermal, maxC: 1800 } }; } },
  { label: 'Heat store peaks at 1,500 → 1,100 °C', patch: c => { c.utilization = { ...c.utilization, thermal: { ...c.utilization.thermal, maxC: 1100 } }; } },
  { label: 'A heat store carries every kiln whole, at its full swing (the rule before this pass)', patch: c => { c.utilization = { ...c.utilization, heatGrades: { 'lime-kiln': { pinchC: 0 }, cement: { storeShare: 1, pinchC: 0 }, 'float-glass': { storeShare: 1 }, 'pellet-plant': { pinchC: 0, supplyC: 0 } } }; for (const d of Object.values(c.designs?.units || {})) if (d && 'storeShare' in d) delete d.storeShare; } },
  { label: 'No heat store for any kiln: batteries carry cement, lime, glass and pellets', patch: c => { c.utilization = { ...c.utilization, heatGrades: { 'lime-kiln': { storeShare: 0 }, cement: { storeShare: 0 }, 'float-glass': { storeShare: 0 }, 'pellet-plant': { storeShare: 0 } } }; for (const d of Object.values(c.designs?.units || {})) if (d && 'storeShare' in d) d.storeShare = 0; } },
  { label: 'Electrolyzer $1,500 → $800/kW (Chinese alkaline, 2025)', pathways: scaleClass('electrolyzer', 800 / 1500) },
  { label: 'Electrolyzer $1,500 → $2,200/kW (outside China, 2025)', pathways: scaleClass('electrolyzer', 2200 / 1500) },
  { label: 'Steady units turn down to 70% → 90% (where a design sets its own, it stands)', patch: c => { c.utilization = { ...c.utilization, baseloadMinTurndown: 0.9 }; } },
  { label: 'Operator wage $60,000 → $30,000 a year', patch: c => { c.upkeep = { ...c.upkeep, operatorUsdPerYear: 30000 }; } },
  { label: 'Operator wage $60,000 → $90,000 a year', patch: c => { c.upkeep = { ...c.upkeep, operatorUsdPerYear: 90000 }; } },
  { label: 'Plant cost ∝ size^0.85 → size^0.7 (typical of process plants)', patch: c => { c.scale = { ...c.scale, exponent: 0.7 }; } },
  { label: 'Plant costs back at 1 t/day (no source-plant anchors; before this pass)', pathways: P => { for (const p of P) for (const n of p.flowsheet?.nodes || []) delete n.capexRefKgPerDay; } },
  { label: 'Process plant costs with no stated plant size taken as the cost at the scoreboard size, not at the recipe size (×2 at the scoreboard size)', pathways: anchorUnsized(S.RANK_SIZE_MULTIPLE) },
];

function settingsTable() {
  const bases = ['today', 'frontier'];
  const ref = Object.fromEntries(bases.map(b => [b, board(baseConfig(b))]));
  const lines = ['| Setting | Feasible (abundant) today | Frontier | Rows that change status (today; frontier) |', '|---|---|---|---|'];
  lines.push(`| *As set* | ${shares(ref.today.totals)} | ${shares(ref.frontier.totals)} | |`);
  for (const s of SETTINGS) {
    const cells = [];
    const flips = [];
    for (const b of bases) {
      if (s.only && s.only !== b) { cells.push('—'); flips.push('—'); continue; }
      const c = baseConfig(b);
      if (s.patch) s.patch(c);
      let P = PATHWAYS;
      if (s.pathways) { P = structuredClone(PATHWAYS); s.pathways(P); }
      const r = board(c, P);
      cells.push(shares(r.totals));
      const was = new Map(ref[b].rows.map(row => [row.key, row.status]));
      const changed = r.rows.filter(row => was.get(row.key) !== row.status).map(row => `${row.key} ${was.get(row.key)} → ${row.status}`);
      flips.push(changed.length ? changed.join(', ') : 'none');
    }
    lines.push(`| ${s.label} | ${cells[0]} | ${cells[1]} | ${flips.join('; ')} |`);
  }
  return lines.join('\n');
}

// ---------------------------------------------------------------- part 2: recipe-level estimates
const find = (P, id) => { const p = P.find(x => x.id === id); if (!p) throw new Error(`no pathway ${id}`); return p; };
const capex = (id, f) => P => {
  const p = find(P, id);
  for (const k of Object.keys(p.capexByTechUsdPerKgDay || {})) if (k === 'process') p.capexByTechUsdPerKgDay[k] *= f;
  for (const n of p.flowsheet?.nodes || []) if (n.kind === 'converter' && Number(n.capexUsdPerKgDay) > 0 && n.unit !== 'electricity-source') n.capexUsdPerKgDay *= f;
};
const energy = (id, f) => P => { const p = find(P, id); p.electricityKWhPerKg *= f; p.heatKWhPerKg = (p.heatKWhPerKg || 0) * f; };
const feed = (id, feedId, f) => P => { const fd = find(P, id).feeds.find(x => x.id === feedId); if (!fd) throw new Error(`no feed ${feedId} on ${id}`); fd.kgPerKg *= f; };
const vom = (id, usd) => P => { find(P, id).variableOmUsdPerKg = usd; };
const all = (...fs) => P => fs.forEach(f => f(P));
const ESTIMATES = [
  { label: 'Process plant costs with no stated plant size, taken as the cost of a plant at the recipe size (1 t/day for most; 10 t/day aluminium); moved to the scoreboard size and 10× it',
    products: ['ammonia', 'urea', 'methanol', 'ethylene', 'steel', 'aluminium'],
    variants: [['scoreboard size', anchorUnsized(S.RANK_SIZE_MULTIPLE)], ['10× it', anchorUnsized(10 * S.RANK_SIZE_MULTIPLE)]] },
  { label: 'Ethanol (ethylene hydration) plant $365/(kg/day): no quote found', products: ['ethanol'],
    variants: [['×0.5', capex('ethanol', 0.5)], ['×1.5', capex('ethanol', 1.5)]] },
  { label: 'Paraxylene yield 4.2 kg methanol/kg: pilot data only', products: ['paraxylene', 'pet'],
    variants: [['3.5', feed('paraxylene', 'methanol-feed', 3.5 / 4.2)], ['5.6', feed('paraxylene', 'methanol-feed', 5.6 / 4.2)]] },
  { label: 'Paraxylene plant $500/(kg/day): IEA MTA cost plus an estimate', products: ['paraxylene'],
    variants: [['×0.7', capex('paraxylene', 0.7)], ['×1.5', capex('paraxylene', 1.5)]] },
  { label: 'Reverse water-gas shift for acetic acid\'s CO, a third of its plant cost', products: ['acetic-acid'],
    variants: [['none', capex('acetic-acid', 0.75)], ['double', capex('acetic-acid', 1.25)]] },
  { label: 'Vinyl acetate feed ratios from a market report', products: ['vinyl-acetate'],
    variants: [['stoichiometric', all(feed('vinyl-acetate', 'ethylene-feed', 0.326 / 0.36), feed('vinyl-acetate', 'acetic-acid-feed', 0.698 / 0.71))],
      ['+10%', all(feed('vinyl-acetate', 'ethylene-feed', 1.1), feed('vinyl-acetate', 'acetic-acid-feed', 1.1))]] },
  { label: 'PTA\'s acetic acid loss inside its $0.03/kg O&M (0.06 t/t priced explicitly)', products: ['pta'],
    variants: [['$0.057/kg', vom('pta', 0.057)]] },
  { label: 'MTO by-products (0.30 kg C₄+ per kg) burned for no credit', products: ['ethylene', 'polyethylene'],
    variants: [['credit $0.20/kg', all(vom('mto', 0.03 - 0.30 * 0.2), vom('green-mto', 0.1059603 - 0.30 * 0.2))]] },
  { label: 'Process steam counted 1:1 as electricity (heat pumps at 0.6×)', products: ['meg', 'acetic-acid', 'ethanol'],
    variants: [['×0.6', all(energy('meg', 0.6), energy('acetic-acid', 0.6), energy('ethanol', 0.6))]] },
  { label: 'China location factor 0.8 on Chinese plant quotes (0.6)', products: ['pta', 'eva'],
    variants: [['0.6', all(capex('pta', 0.8 / 0.6), capex('eva', ((1410 + 1837 / 0.6) / 2 + 647 / 0.6) / ((1410 + 1837 / 0.8) / 2 + 647 / 0.8)))]] },
];

function estimatesTable() {
  const bases = ['today', 'frontier'];
  const cfg = Object.fromEntries(bases.map(b => [b, baseConfig(b)]));
  const ref = Object.fromEntries(bases.map(b => [b, board(cfg[b])]));
  // The config the scoreboard priced the row with: the scenario's, or the solar array the row chose
  // (pv.variants; the scoreboard ranks each recipe on each array on offer and keeps the cheapest).
  const rowConfig = (b, row) => {
    const c = cfg[b];
    const v = (c.pv?.variants || []).find(x => JSON.stringify(x.choice) === JSON.stringify(row.arrayChoice));
    return v ? { ...c, pv: { ...v.pv, variants: null }, idiotIndex: { ...(c.idiotIndex || {}), ...(v.idiotIndex || {}) } } : c;
  };
  const evalRow = (P, b, row) => {
    const size = row.sizeKgPerDay || find(PATHWAYS, row.pathwayId).refOutputKgPerDay * S.RANK_SIZE_MULTIPLE;
    const ev = C.evaluateAtYear({ pathways: P, markets: MARKETS, sites: SITES, config: rowConfig(b, row) }, row.pathwayId, row.siteId, size, 0);
    // Less the coproduct credit the row's world market cannot absorb, as the scoreboard counts it.
    return ev ? ev.lcopUsdPerKg + (row.unsellableCoproductUsdPerKg || 0) : NaN;
  };
  const lines = ['| Estimate | Product | Today $/kg (× price) | Moved | Frontier $/kg (× price) | Moved |', '|---|---|---|---|---|---|'];
  for (const e of ESTIMATES) {
    e.products.forEach((key, i) => {
      const cells = [];
      for (const b of bases) {
        const row = ref[b].rows.find(r => r.key === key);
        if (!row) { cells.push('—', '—'); continue; }
        const p0 = evalRow(PATHWAYS, b, row);
        // The price the scoreboard compares with: the market price as delivered from the row's site.
        const price = row.costRatio ? row.lcopUsdPerKg / row.costRatio : row.priceUsdPerKg;
        const moved = e.variants.map(([name, patch]) => {
          const P = structuredClone(PATHWAYS);
          patch(P);
          const v = evalRow(P, b, row);
          return `${name}: ${v.toFixed(3)} (${(v / price).toFixed(2)}×)`;
        });
        cells.push(`${p0.toFixed(3)} (${(p0 / price).toFixed(2)}×)`, moved.join('; '));
      }
      // The estimate is named on its first product's row only.
      lines.push(`| ${i ? '' : e.label} | ${key} | ${cells.join(' | ')} |`);
    });
  }
  return lines.join('\n');
}

const t0 = Date.now();
if (part !== '2') console.log(`${settingsTable()}\n`);
if (part !== '1') console.log(`${estimatesTable()}\n`);
console.error(`${((Date.now() - t0) / 1000).toFixed(0)} s`);
