const { singleUnitCase } = require('./_shared.js');

// Gas-phase polymerization, n C2H4 → (C2H4)n, exothermic (−3.4 MJ/kg) and cooled by the recycle gas.
// Screening recipe: one unit on its own array, feeds bought. Yield losses are the feed margins.
function createPolyethyleneCase() {
  return singleUnitCase({
    id: 'polyethylene',
    name: 'polyethylene',
    unit: 'pe-polymerization',
    nodeId: 'pe-reactor',
    kgPerDay: 1000,
    sec: 0.45,
    productSubstance: 'PE',
    feeds: [
      { id: 'ethylene-feed', port: 'ethylene', substance: 'C2H4', phase: 'gas', molPerProductMol: 1, margin: 1.02, preset: 'ethylene', about: 'Purchased polymer-grade ethylene at the ethylene screening price.' },
    ],
    product: { port: 'polyethylene', sinkId: 'polyethylene-product', saleKey: 'polyethylene' },
    byproducts: [],
    notes: NOTES,
    evidence: EVIDENCE,
  });
}

const NOTES = '__NOTES_polyethylene__';
const EVIDENCE = [];

module.exports = { createPolyethyleneCase };
