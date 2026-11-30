// Checked numbers in pellet-plant.md (scripts/doc-facts.cjs).
const fs = require('node:fs');
const path = require('node:path');
const D = require('../../engine/designs/pellet-plant.js');
const Shaft = require('../../engine/designs/dri-shaft.js');

const ID = 'pellet-plant';
const lean = D.PRESETS.lean.params;
const today = D.PRESETS.today.params;
const DRI = ['h2-dri', 'green-h2-dri'];
// Steel rows only: the scoreboard restricted to the two DRI pathways gives the same steel row, in a fraction of the time.
const STEEL = { build: { allowPathways: DRI } };
const DESIGNS = fs.readdirSync(path.join(__dirname, '../../engine/designs')).filter(f => f.endsWith('.js'))
  .map(f => require(`../../engine/designs/${f}`)).filter(m => m.PRESETS?.lean);
const set = (preset, overrides = {}) => ({ preset, overrides });
const ALL_LEAN = Object.fromEntries(DESIGNS.map(m => [m.id, set('lean')]));
const shaftLean = { 'dri-shaft': set('lean') };

const scenarios = {
  sToday: { base: 'today', config: STEEL },
  sShaft: { base: 'today', ds: shaftLean, config: STEEL },
  sShaftPelletToday: { base: 'today', ds: { ...shaftLean, [ID]: set('today') }, config: STEEL },
  sShaftPelletLean: { base: 'today', ds: { ...shaftLean, [ID]: set('lean') }, config: STEEL },
  sFrontier: { base: 'frontier', config: STEEL },
  sFrontierRecipe: { base: 'frontier', ds: { [ID]: null }, config: STEEL },
  sFrontierPelletToday: { base: 'frontier', ds: { [ID]: set('today') }, config: STEEL },
  sFrontierRecipesOnly: { base: 'frontier', ds: Object.fromEntries(DESIGNS.map(m => [m.id, null])), config: STEEL },
  today: { base: 'today' },
  frontier: { base: 'frontier' },
};

// Concentrate price sensitivity: the feed price lives in the pathways, which a scenario cannot patch, so these
// boards run here, through the same store and engine as scripts/doc-facts.cjs, on DRI pathways with the price set.
const CONCENTRATE = [0.13, 0.12, 0.11, 0.10, 0.08, 0.06];
function steelAtConcentrate(base, usdPerKg) {
  const app = require('../../scripts/lib/node-app.cjs').loadApp();
  const Store = app.Store;
  const s = base === 'frontier' ? { ...Store.defaults(), ...Store.FRONTIER } : { ...Store.defaults(), ds: ALL_LEAN };
  const config = Store.toConfig(s);
  config.build.allowPathways = DRI;
  const pathways = app.FoundryPathways.PATHWAYS.map(p => (DRI.includes(p.id)
    ? { ...p, feeds: p.feeds.map(f => (f.id === 'iron-ore' ? { ...f, usdPerKg } : f)) } : p));
  const board = app.FoundryCompany.abundanceScoreboard({ pathways, markets: app.FoundryMarkets.MARKETS, sites: app.FoundrySites.SITES, config }, { sizeMultiple: Store.RANK_SIZE_MULTIPLE });
  return board.rows.find(r => r.product === 'steel');
}

function facts({ board, fmt }) {
  const L = D.design(lean);
  const T = D.design(today);
  const ovL = D.simulatorOverride(lean)[ID];
  const ovT = D.simulatorOverride(today)[ID];
  const R = D.RECIPE[ID];
  const at = (over, p = lean) => D.design({ ...p, ...over });
  const steel = name => board(name).row('steel');
  const ratio = name => fmt(steel(name).costRatio, 2);
  const usd = (name, id) => {
    const it = steel(name).costItems.find(x => x.id === id);
    if (!it) throw new Error(`${name}: no cost item ${id}`);
    return it.usdPerKg;
  };
  const item = (name, id) => fmt(usd(name, id), 3);
  const part = (d, prefix) => {
    const p = d.bom.find(x => x.part.startsWith(prefix));
    if (!p) throw new Error(`no part ${prefix}`);
    return p;
  };
  const sum = (d, prefixes, key) => prefixes.reduce((s, x) => s + part(d, x)[key], 0);
  const plant = L.params.plantKgFePerDay;
  const sizes = D.scaleCurve(lean, [25e3, 1e5, 3e5, 1e6, 6e6]);
  const sizesT = D.scaleCurve(today, [25e3, 1e5, 3e5, 1e6, 6e6]);
  const hematite = at({ magnetiteFraction: 0 });
  const noShaftHeat = at({ dryingFromShaftWaste: 0 });
  const cooler78 = at({ coolerRecuperation: T.params.coolerRecuperation });
  const gas = at({ heatSource: 'gas-burner' });
  const organic = at({ binder: 'organic' });
  const big = at({ plantKgFePerDay: 1e6 });
  const shaft = Shaft.design(Shaft.PRESETS.lean.params);
  const t6000 = at({ plantKgFePerDay: 6e6 }, today);
  const hardwareL = (L.equipmentUsd - L.params.instrumentsUsdPerPlant) / plant;
  const hardwareT = (T.equipmentUsd - T.params.instrumentsUsdPerPlant) / plant;
  const heatKWAvg = L.heaterKW / L.params.sunNameplateFactor;
  const pelletTph = L.pelletKgPerDay / 24 / 1000;
  const greenTph = pelletTph * (1 + L.params.moistureFrac) * (1 + L.params.recycleFrac);
  // $/t pellets: concentrate + the pellet plant's capex share, its energy at the row's effective $/kWh, and its O&M.
  const delivered = steel('sToday').costItems.find(x => x.id === 'iron-ore').usdPerKg / L.pelletKgPerKgFe;
  const eff = steel('sShaftPelletLean').effectiveEnergyUsdPerKWh;
  const perTonne = (name, d, kWhPerKgPellet, vomPerKgPellet) => 1000 * (delivered + usd(name, ID) / d.pelletKgPerKgFe
    + kWhPerKgPellet * steel(name).effectiveEnergyUsdPerKWh + vomPerKgPellet);
  const recipeT = perTonne('sShaft', L, R.kWhPerKg / L.pelletKgPerKgFe, R.variableOmUsdPerKgPellet);
  const leanT = perTonne('sShaftPelletLean', L, L.kWhPerKgPellet, L.variableOmUsdPerKgPellet);
  // Concentrate sensitivity.
  const sens = CONCENTRATE.map(c => ({ c, today: steelAtConcentrate('today', c), frontier: steelAtConcentrate('frontier', c) }));
  const [s13, s12] = sens;
  const slope = (s13.today.costRatio - s12.today.costRatio) / 0.01;
  const breakeven = 0.13 - (s13.today.costRatio - 1) / slope + 0.01; // delivered $/kg at cost = price
  const balRow = (label, t, l) => [`| ${label} | {} | {} |`, fmt(t, 3), fmt(l, 3)];
  return [
    // Why this unit
    ['iron ore is the largest cost in DRI/HBI ({} Mt/yr at ${}/kg)', fmt(steel('sToday').worldDemandT / 1e6, 0), fmt(steel('sToday').priceUsdPerKg, 2)],
    // Recipe
    ['at **$0.13 + $0.01 freight** = ${}/kg Fe |', item('sToday', 'iron-ore')],
    ['**0.14 kWh/kg pellets** ({} per kg Fe), **$43 per kg pellets/day** (×1.05 Chile: ${} per kg Fe/day at the 1 t/day reference), variable O&M ${}/kg pellets |',
      fmt(R.kWhPerKg, 3), fmt(R.usdPerKgDay, 1), fmt(R.variableOmUsdPerKgPellet, 3)],
    ['| Shaft (`hydrogen-dri`) | ${} per kg Fe/day, {} kWh/kg', fmt(Shaft.RECIPE['hydrogen-dri'].usdPerKgDay, 0), fmt(Shaft.RECIPE['hydrogen-dri'].kWhPerKg, 1)],
    ['its energy at ${}/kWh effective, its O&M) give ~${}/t pellets, and ~${}/t with the lean plant', fmt(eff, 3), fmt(recipeT, 0), fmt(leanT, 0)],
    // Requirements
    ['The shaft rejects ~{} kWh/kg Fe at a ~100 °C dew point', fmt(shaft.balance.knockoutKWhPerKg, 2)],
    // Model results
    ['## Model results ({} t pellets/day for 100 t Fe/day)', fmt(L.pelletKgPerDay / 1000, 0)],
    ['DRI shaft ({} t pellets/day, {} kt/yr)', fmt(L.pelletKgPerDay / 1000, 0), fmt(L.pelletKgPerDay * 365 / 1e6, 0)],
    ['| Installed | **${} per kg Fe/day** (${} per t pellets/yr) | **${} per kg Fe/day** (${} per t pellets/yr) |', fmt(T.installedUsdPerKgDay, 0), fmt(T.installedUsdPerTonneYear, 0), fmt(L.installedUsdPerKgDay, 1), fmt(L.installedUsdPerTonneYear, 0)],
    ['| Recipe at this size | ${} per kg Fe/day (capexFactor **{}**) | ${} (capexFactor **{}**) |', fmt(T.recipeUsdPerKgDay, 1), fmt(T.vsRecipe.capexFactor, 2), fmt(L.recipeUsdPerKgDay, 1), fmt(L.vsRecipe.capexFactor, 2)],
    ['| Raw materials | ${} per kg Fe/day | ${} per kg Fe/day |', fmt(T.materialsUsdPerKgDay, 2), fmt(L.materialsUsdPerKgDay, 2)],
    ['| Idiot index | {}× | {}× ({}× at 6,000 t Fe/day) |', fmt(T.idiotIndex, 1), fmt(L.idiotIndex, 1), fmt(sizes[4].idiotIndex, 1)],
    ['| Energy | {} kWh/kg Fe, {} kWh/t pellets (energyFactor {}) | **{} kWh/kg Fe**, {} kWh/t pellets (energyFactor **{}**) |',
      fmt(T.kWhPerKg, 3), fmt(T.kWhPerKgPellet * 1000, 0), fmt(T.vsRecipe.energyFactor, 2), fmt(L.kWhPerKg, 3), fmt(L.kWhPerKgPellet * 1000, 0), fmt(L.vsRecipe.energyFactor, 2)],
    ['| Induration heat | {} GJ/t (gas burners, η {}) | {} GJ/t (electric air heaters, η {}) |', fmt(T.balance.netMJ, 2), fmt(T.params.heatSources['gas-burner'].efficiency, 2), fmt(L.balance.netMJ, 2), fmt(L.params.heatSources['electric-store'].efficiency, 2)],
    ['| Fans / balling | {} / {} kWh/t | {} / {} kWh/t |', fmt(T.params.fansKWhPerT, 0), fmt(T.params.ballingKWhPerT, 0), fmt(L.params.fansKWhPerT, 0), fmt(L.params.ballingKWhPerT, 0)],
    ['| Grate | {} m², {} disc | {} m², {} disc |', fmt(T.grateM2, 1), T.nDiscs, fmt(L.grateM2, 1), L.nDiscs],
    ['| Variable O&M | ${}/t (bentonite + consumables; variableOmFactor {}) | ${}/t (variableOmFactor {}) |', fmt(T.variableOmUsdPerKgPellet * 1000, 1), fmt(T.vsRecipe.variableOmFactor, 1), fmt(L.variableOmUsdPerKgPellet * 1000, 1), fmt(L.vsRecipe.variableOmFactor, 2)],
    ['| Operation | Baseload, battery-firmed, turndown {}% | Baseload on a heat store (`thermal: true`), turndown {}% |', fmt.pct(T.params.minTurndown, 0), fmt.pct(L.params.minTurndown, 0)],
    ['| Override | `{ capexFactor {}, energyFactor {}, materialsFactor {}, variableOmFactor {}, thermal false, minTurndown {}, refMultiple {}, scaleExponent {} }` | `{ capexFactor {}, energyFactor {}, materialsFactor {}, variableOmFactor {}, thermal true, minTurndown {}, refMultiple {}, scaleExponent {} }` |',
      fmt(ovT.capexFactor, 2), fmt(ovT.energyFactor, 2), fmt(ovT.materialsFactor, 3), fmt(ovT.variableOmFactor, 1), fmt(ovT.minTurndown, 1), fmt(ovT.refMultiple, 0), fmt(ovT.scaleExponent, 2),
      fmt(ovL.capexFactor, 3), fmt(ovL.energyFactor, 3), fmt(ovL.materialsFactor, 3), fmt(ovL.variableOmFactor, 3), fmt(ovL.minTurndown, 1), fmt(ovL.refMultiple, 0), fmt(ovL.scaleExponent, 2)],
    ['so at 100 t Fe/day it prices the pellet plant at ${} per t pellets/yr', fmt(L.recipeUsdPerKgDay * plant / (L.pelletKgPerDay * 365 / 1000), 0)],
    ['${}/t-yr at 6,000 t Fe/day ({} Mt pellets/yr)', fmt(t6000.installedUsdPerTonneYear, 0), fmt(t6000.pelletKgPerDay * 365 / 1e9, 1)],
    ['At the scoreboard size it costs {}× the scaled recipe', fmt(T.vsRecipe.capexFactor, 1)],
    // Heat balance
    ['| Drying ({} / {} kg water) | {} | {}, of which {} bought ({}% from shaft waste heat) |', fmt(T.balance.waterKg, 3), fmt(L.balance.waterKg, 3), fmt(T.balance.dryingMJ, 3), fmt(L.balance.dryingMJ, 3), fmt(L.balance.dryingPurchasedMJ, 3), fmt.pct(L.params.dryingFromShaftWaste, 0)],
    ['| Pellet sensible heat at 1,300 °C | {} | {} |', fmt(T.balance.sensibleMJ, 3), fmt(L.balance.sensibleMJ, 3)],
    ['| … not returned by the cooler (recuperation {}% / {}%) | {} | {} |', fmt.pct(T.params.coolerRecuperation, 0), fmt.pct(L.params.coolerRecuperation, 0), fmt(T.balance.coolerLossMJ, 3), fmt(L.balance.coolerLossMJ, 3)],
    ['| Stack ({} kg at {} °C / {} kg at {} °C) | {} | {} |', fmt(T.params.stackKgPerKg, 1), fmt(T.params.stackC, 0), fmt(L.params.stackKgPerKg, 1), fmt(L.params.stackC, 0), fmt(T.balance.stackMJ, 3), fmt(L.balance.stackMJ, 3)],
    balRow('Hoods, windboxes, seals', T.balance.shellMJ, L.balance.shellMJ),
    ['| Magnetite oxidation credit ({}% magnetite, {}% useful) | {} | {} |', fmt.pct(L.params.magnetiteFraction, 0), fmt.pct(L.params.oxidationUseful, 0), fmt(-T.balance.oxidationMJ, 3), fmt(-L.balance.oxidationMJ, 3)],
    ['| **Net firing heat** | **{}** | **{}** |', fmt(T.balance.netMJ, 3), fmt(L.balance.netMJ, 3)],
    ['The full oxidation heat is {} MJ/kg Fe₂O₃', fmt(D.OXIDATION_MJ_PER_KG_FE2O3, 3)],
    // Levers
    ['**Design levers (lean baseline, {} kWh/kg Fe):**', fmt(L.kWhPerKg, 3)],
    ['instead of magnetite: {} kWh/kg Fe; firing heat almost triples ({} GJ/t)', fmt(hematite.kWhPerKg, 3), fmt(hematite.balance.netMJ, 2)],
    ['**No shaft waste heat for drying:** {}.', fmt(noShaftHeat.kWhPerKg, 3)],
    ['**Today\'s cooler recuperation ({}%):** {}.', fmt.pct(T.params.coolerRecuperation, 0), fmt(cooler78.kWhPerKg, 3)],
    ['instead of electric air heaters: {} kWh-eq.', fmt(gas.kWhPerKg, 3)],
    ['same energy, +${}/t binder cost, but {} pt more Fe in the pellet ({}% vs {}%)', fmt((organic.variableOmUsdPerKgPellet - L.variableOmUsdPerKgPellet) * 1000, 1),
      fmt((organic.balance.pelletFeWithBinder - L.balance.pelletFeWithBinder) * 100, 2), fmt.pct(organic.balance.pelletFeWithBinder, 1), fmt.pct(L.balance.pelletFeWithBinder, 1)],
    // Scale
    ['| Lean | {} (${}) | **{}** (${}) | {} (${}) | {} (${}) | {} (${}) |', ...sizes.flatMap(x => [fmt(x.usdPerKgDay, 1), fmt(x.usdPerTonneYear, 0)])],
    ['| Today-built | {} (${}) | {} (${}) | {} (${}) | {} (${}) | {} (${}) |', ...sizesT.flatMap(x => [fmt(x.usdPerKgDay, 1), fmt(x.usdPerTonneYear, 0)])],
    ['| Recipe in the engine | {} | {} | {} | {} | {} |', ...sizes.map(x => fmt(x.recipeUsdPerKgDay, 1))],
    ['the lean plant\'s hardware is ~${} per kg Fe/day, while engineering (${}M) and instruments (${}M) are {}% of the cost at 100 t/day',
      fmt(hardwareL, 0), fmt(L.params.engineeringUsdPerPlant / 1e6, 1), fmt(L.params.instrumentsUsdPerPlant / 1e6, 1),
      fmt.pct((L.params.engineeringUsdPerPlant + L.params.instrumentsUsdPerPlant) / L.installedUsd, 0)],
    // Scoreboard
    ['| Today, recipes | recipe | blocked | h2-dri | {}× | concentrate {}, shaft {}, energy {}, H₂ {}, pellet plant {} |', ratio('sToday'), item('sToday', 'iron-ore'), item('sToday', 'hydrogen-dri'), item('sToday', 'energy'), item('sToday', 'hydrogen-feed'), item('sToday', ID)],
    ['| Today, lean shaft | recipe | blocked | h2-dri | {}× | concentrate {}, H₂ {}, energy {}, other {}, shaft {}, pellet plant {} |', ratio('sShaft'), item('sShaft', 'iron-ore'), item('sShaft', 'hydrogen-feed'), item('sShaft', 'energy'), item('sShaft', 'other'), item('sShaft', 'hydrogen-dri'), item('sShaft', ID)],
    ['| Today, lean shaft | today design | blocked | h2-dri | {}× | pellet plant {} |', ratio('sShaftPelletToday'), item('sShaftPelletToday', ID)],
    ['| Today, lean shaft | **lean** | blocked | h2-dri | **{}×** | concentrate {}, H₂ {}, energy {}, other {}, shaft {}, pellet plant {} |', ratio('sShaftPelletLean'), item('sShaftPelletLean', 'iron-ore'), item('sShaftPelletLean', 'hydrogen-feed'), item('sShaftPelletLean', 'energy'), item('sShaftPelletLean', 'other'), item('sShaftPelletLean', 'hydrogen-dri'), item('sShaftPelletLean', ID)],
    ['| Frontier, recipes only | recipe | feasible | green-h2-dri | {}× | concentrate {}, other {}, energy {} |', ratio('sFrontierRecipesOnly'), item('sFrontierRecipesOnly', 'iron-ore'), item('sFrontierRecipesOnly', 'other'), item('sFrontierRecipesOnly', 'energy')],
    ['| Frontier | recipe | feasible | green-h2-dri | {}× | concentrate {}, other {}, energy {}, pellet plant {} |', ratio('sFrontierRecipe'), item('sFrontierRecipe', 'iron-ore'), item('sFrontierRecipe', 'other'), item('sFrontierRecipe', 'energy'), item('sFrontierRecipe', ID)],
    ['| Frontier | today design | feasible | green-h2-dri | {}× | pellet plant {} |', ratio('sFrontierPelletToday'), item('sFrontierPelletToday', ID)],
    ['| Frontier | **lean** | feasible | green-h2-dri | **{}×** | concentrate {}, other {}, energy {}, pellet plant {} |', ratio('sFrontier'), item('sFrontier', 'iron-ore'), item('sFrontier', 'other'), item('sFrontier', 'energy'), item('sFrontier', ID)],
    ['feasible share of world tonnage ({}% today, {}% at the frontier)', fmt.pct(board('today').totals.feasibleShare, 1), fmt.pct(board('frontier').totals.feasibleShare, 1)],
    ['**The lean pellet plant is worth ~{}× of price today** ({}× → {}×) and {}× at the frontier', fmt(steel('sShaft').costRatio - steel('sShaftPelletLean').costRatio, 3),
      ratio('sShaft'), ratio('sShaftPelletLean'), fmt(steel('sFrontierRecipe').costRatio - steel('sFrontier').costRatio, 2)],
    ['cuts capex {}× below today-built, but the recipe plant is only ~${}/kg Fe of equipment', fmt(T.installedUsdPerKgDay / L.installedUsdPerKgDay, 1), item('sToday', ID)],
    ['Concentrate is ${} of a ${}/kg cost (today, all lean)', fmt(sens[0].today.costItems.find(x => x.id === 'iron-ore').usdPerKg, 3), fmt(sens[0].today.lcopUsdPerKg, 3)],
    ['| Today | {}× blocked | {}× blocked | **{}× feasible** | {}× | {}× | {}× |', ...sens.map(x => fmt(x.today.costRatio, 2))],
    ['| Frontier | {}× | {}× | {}× | {}× | {}× abundant | {}× abundant |', ...sens.map(x => fmt(x.frontier.costRatio, 2))],
    ['DRI at today\'s PV needs concentrate at ≤ ~${}/t delivered, a ~${}/t discount', fmt(breakeven * 1000, 0), fmt((0.14 - breakeven) * 1000, 0)],
    ['DRI is blocked at today\'s PV; it pays at ≤ ~${}/t', fmt(breakeven * 1000, 0)],
    ['Concentrate ≤ ${}/t delivered |', fmt(breakeven * 1000, 0)],
    // Architecture
    ['One ~5 m disc pelletizer ({} t/h green balls incl. recycle)', fmt(greenTph, 1)],
    ['**Induration: a mini straight grate**, {} m² active', fmt(L.grateM2, 1)],
    ['{}% recuperation of pellet sensible heat', fmt.pct(L.params.coolerRecuperation, 0)],
    ['Average firing duty is ~{} kW; the elements are ~{} kW', fmt.sig(heatKWAvg, 1), fmt.sig(L.heaterKW, 2)],
    ['The store holds ~16 h × {} kW ≈ {} MWh_th', fmt.sig(heatKWAvg, 1), fmt(heatKWAvg * 16 / 1000, 0)],
    ['Fans and discs (~{} kWh/t)', fmt(L.params.fansKWhPerT + L.params.ballingKWhPerT, 0)],
    // BOM
    ['| Engineering, permits, owner (per plant) | — | — | — | — | {} |', fmt(part(L, 'Engineering').usd, 2)],
    ['| Instruments, DCS, analysers | — | — | — | — | {} |', fmt(part(L, 'Instruments').usd, 2)],
    ['| Installation (× 1.35) | — | — | — | — | {} |', fmt(part(L, 'Installation').usd, 2)],
    ['| Contingency (5%) | — | — | — | — | {} |', fmt(part(L, 'Contingency').usd, 2)],
    ['| Heater power control (DC staging) | — | — | — | — | {} |', fmt(part(L, 'Heater power control').usd, 2)],
    ...[
      ['Concentrate receiving, bins, mixer, binder dosing, pellet reclaim | steel', 'Concentrate receiving'],
      ['Structure, platforms (open, no building) | steel', 'Structure'],
      ['Balling discs and drives | steel', 'Balling discs'],
      ['Dust collection | steel', 'Dust collection'],
      ['Foundations | concrete', 'Foundations'],
      ['Grate machine frame, drives, seals | steel', 'Grate machine frame'],
      ['Pallet cars and grate bars (Cr–Ni cast alloy) | stainless (proxy)', 'Pallet cars and grate bars'],
      ['Hoods and windboxes | steel', 'Hoods and windboxes'],
      ['Pallet car bodies | steel', 'Pallet car bodies'],
      ['Hood refractory | refractory', 'Hood refractory'],
      ['Process gas ducts | steel', 'Process gas ducts'],
      ['Roller screens | steel', 'Roller screens'],
    ].map(([label, prefix]) => {
      const p = part(L, prefix);
      return [`| ${label} | {} | {} | ${p.manufacturing} | {} |`, fmt(p.kg, 3), fmt(p.usdMaterials, 3), fmt(p.usd, 2)];
    }),
    ['| Air heater elements, shell, lining, copper; fans; motors | stainless, steel, refractory, copper | — | {} | 1.5–3.5 | {} |',
      fmt(sum(L, ['Air heater elements', 'Air heater shell', 'Air heater lining', 'Heater power copper', 'Process fans', 'Motors and cabling'], 'usdMaterials'), 2),
      fmt(sum(L, ['Air heater elements', 'Air heater shell', 'Air heater lining', 'Heater power copper', 'Process fans', 'Motors and cabling'], 'usd'), 2)],
    ['| **Total installed** | | | **{}** | | **{}** |', fmt(L.materialsUsdPerKgDay, 2), fmt(L.installedUsdPerKgDay, 1)],
    ['Where today\'s ${} goes instead: installation at {}× equipment (${}), engineering at ${}M (${}), EPCM {}% + contingency {}% (${}), instruments at ${}M (${}), and field-fabricated hardware at 5–10× materials with a stockyard, a building and heavier hoods (~${})',
      fmt(T.installedUsdPerKgDay, 0), fmt(T.params.installFactor, 1), fmt(part(T, 'Installation').usd, 0), fmt(T.params.engineeringUsdPerPlant / 1e6, 0), fmt(part(T, 'Engineering').usd, 0),
      fmt.pct(T.params.epcmFrac, 0), fmt.pct(T.params.contingencyFrac, 0), fmt(part(T, 'EPCM').usd + part(T, 'Contingency').usd, 0),
      fmt(T.params.instrumentsUsdPerPlant / 1e6, 1), fmt(part(T, 'Instruments').usd, 0), fmt(hardwareT, 0)],
    ['Engineering drops from ${}M to ${}M with EPCM folded in.', fmt(T.params.engineeringUsdPerPlant / 1e6, 0), fmt(L.params.engineeringUsdPerPlant / 1e6, 1)],
    ['install factor {} → {}.', fmt(T.params.installFactor, 1), fmt(L.params.installFactor, 2)],
    // Build plan
    ['| 148 t pellets/day | 15 months | ~${}M (2× lean target)', fmt(2 * L.installedUsd / 1e6, 0)],
    ['| 6 months | ~${}M | Installed ≤ $21 per kg Fe/day.', fmt(L.installedUsd / 1e6, 1)],
    ['| 4. Product | {} m² standard grate', fmt(big.grateM2, 0)],
    ['| {} kt pellets/day |', fmt(big.pelletKgPerDay / 1e6, 1)],
    // Risks
    ['today\'s {}% costs +{} kWh/kg Fe', fmt.pct(T.params.coolerRecuperation, 0), fmt(cooler78.kWhPerKg - L.kWhPerKg, 3)],
    ['(without it, +{} kWh/kg Fe)', fmt(noShaftHeat.kWhPerKg - L.kWhPerKg, 3)],
    // Engine changes
    ['(today-built is {}× the scaled recipe at 100 t/day)', fmt(T.vsRecipe.capexFactor, 1)],
    ['the model\'s `scaleExponent` (today {}, lean {})', fmt(ovT.scaleExponent, 2), fmt(ovL.scaleExponent, 2)],
    ['Fans and drives (~{}% of the lean plant\'s kWh)', fmt.pct((L.energy.fans + L.energy.balling) / L.kWhPerKg, 0)],
  ];
}

module.exports = { scenarios, facts };
