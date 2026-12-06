const { singleUnitCase } = require('./_shared.js');

// Liquid-phase oxidation of paraxylene in acetic acid (Co/Mn/Br), then hydrogenation and
// recrystallization: C8H10 + 3 O2 → C8H6O4 + 2 H2O, strongly exothermic (−1,300 kJ/mol).
// Screening recipe: one unit on its own array, feeds bought. Yield losses are the feed margins.
function createPtaCase() {
  return singleUnitCase({
    id: 'pta',
    name: 'pta',
    unit: 'pta-oxidation',
    nodeId: 'px-oxidation',
    kgPerDay: 1000,
    sec: 0.5,
    productSubstance: 'C8H6O4',
    feeds: [
      { id: 'paraxylene-feed', port: 'paraxylene', substance: 'C8H10', phase: 'liquid', molPerProductMol: 1, margin: 1.03, preset: 'paraxylene', about: 'Purchased paraxylene at the paraxylene screening price.' },
      { id: 'oxygen-feed', port: 'oxygen', substance: 'O2', phase: 'gas', molPerProductMol: 3, margin: 1.05, preset: 'oxygen', about: 'Purchased oxygen at the oxygen screening price, in place of compressed air.' },
    ],
    product: { port: 'pta', sinkId: 'pta-product', saleKey: 'pta' },
    byproducts: [{ port: 'water', sinkId: 'oxidation-water' }],
    notes: NOTES,
    evidence: EVIDENCE,
  });
}

const NOTES = '__NOTES_pta__';
const EVIDENCE = [];

module.exports = { createPtaCase };
