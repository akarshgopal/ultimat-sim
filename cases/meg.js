const { singleUnitCase } = require('./_shared.js');

// Ethylene oxide over silver with pure oxygen, then hydration: C2H4 + ½ O2 → C2H4O; C2H4O + H2O → MEG.
// 0.60 kg ethylene per kg (HJ/T 190-2006 top grade); the rest of the ethylene is counted as burned, so per mol
// of glycol: 1.3275 C2H4 + 1.4825 O2 + 0.3450 H2O → MEG + 0.6550 CO2. Heavier glycols are not modelled.
// Screening recipe: one unit on its own array, feeds bought. Yield losses are in the unit's reaction.
function createMegCase() {
  return singleUnitCase({
    id: 'meg',
    name: 'meg',
    unit: 'meg-plant',
    nodeId: 'eo-meg',
    kgPerDay: 1000,
    sec: 2.48,
    productSubstance: 'C2H6O2',
    feeds: [
      { id: 'ethylene-feed', port: 'ethylene', substance: 'C2H4', phase: 'gas', molPerProductMol: 0.6 * 62.06784 / 28.0532, margin: 1.02, preset: 'ethylene', about: 'Purchased ethylene at the ethylene screening price.' },
      { id: 'oxygen-feed', port: 'oxygen', substance: 'O2', phase: 'gas', molPerProductMol: 0.5 + 3 * (0.6 * 62.06784 / 28.0532 - 1), margin: 1.02, preset: 'oxygen', about: 'Purchased oxygen at the oxygen screening price.' },
      { id: 'water', port: 'water', substance: 'H2O', phase: 'liquid', molPerProductMol: 1 - 2 * (0.6 * 62.06784 / 28.0532 - 1), margin: 1.05, about: 'Process water at the screening water price.' },
    ],
    product: { port: 'meg', sinkId: 'meg-product', saleKey: 'meg' },
    byproducts: [{ port: 'carbonDioxide', sinkId: 'process-co2', saleKey: 'co2' }],
    notes: NOTES,
    evidence: EVIDENCE,
  });
}

const NOTES = 'Purchased ethylene, oxygen and water → ethylene glycol at the Mejillones map point through ethylene oxide. Ethylene 0.60 kg/kg and energy 2.48 kWh/kg, the top grade of China\'s cleaner-production standard for EO/EG plants (HJ/T 190-2006). The ethylene not in the glycol is counted as burned to CO₂, which is sold (or goes back to a methanol loop on the same site); oxygen 0.76 kg/kg. Heavier glycols are not modelled.';
const EVIDENCE = [
  { label: 'EU BREF Large Volume Organic Chemicals 2017 — EO selectivity 75–90% at 8–10% ethylene conversion; 200–300 °C, 15–25 bar', url: 'https://eippcb.jrc.ec.europa.eu/sites/default/files/2019-11/JRC109279_LVOC_Bref.pdf' },
  { label: 'Shell OMEGA process — 1.95 t MEG per t ethylene against 1.53–1.70 conventional', url: 'https://www.shell.com/business-customers/catalysts-technologies/licensed-technologies/petrochemicals/ethylene-oxide-production/omega-process.html' },
  { label: 'Chemistry World — MEGlobal to build a 750 kt/y glycol plant for over $1 billion', url: 'https://chemistryworld.com/news/meglobal-to-build-1bn-us-petrochemical-plant-/9598.article' },
  { label: 'ChemOrbis, 31 Dec 2025 — Asian PET chain: MEG $450/t, PTA $625/t, paraxylene $860/t cfr China', url: 'https://www.chemorbis.com/en/premium-plastics-news/Asian-PET-bottle-markets-wrap-up-2025-firm-on-cost-support-demand-recovery-still-absent/2025/12/31/956552' },
];

module.exports = { createMegCase };
