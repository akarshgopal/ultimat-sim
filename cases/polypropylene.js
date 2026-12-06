const { singleUnitCase } = require('./_shared.js');

// Bulk-loop or gas-phase polymerization, n C3H6 → (C3H6)n, exothermic (−2.0 MJ/kg).
// Screening recipe: one unit on its own array, feeds bought. Yield losses are the feed margins.
function createPolypropyleneCase() {
  return singleUnitCase({
    id: 'polypropylene',
    name: 'polypropylene',
    unit: 'pp-polymerization',
    nodeId: 'pp-reactor',
    kgPerDay: 1000,
    sec: 0.45,
    productSubstance: 'PP',
    feeds: [
      { id: 'propylene-feed', port: 'propylene', substance: 'C3H6', phase: 'liquid', molPerProductMol: 1, margin: 1.02, preset: 'propylene', about: 'Purchased polymer-grade propylene at the propylene screening price.' },
    ],
    product: { port: 'polypropylene', sinkId: 'polypropylene-product', saleKey: 'polypropylene' },
    byproducts: [],
    notes: NOTES,
    evidence: EVIDENCE,
  });
}

const NOTES = '__NOTES_polypropylene__';
const EVIDENCE = [];

module.exports = { createPolypropyleneCase };
