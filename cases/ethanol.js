const { singleUnitCase } = require('./_shared.js');

// Direct hydration of ethylene over supported phosphoric acid, C2H4 + H2O → C2H5OH (−45 kJ/mol).
// Conversion is ~4–5% a pass, so the energy is the recycle compressor and the distillation to anhydrous.
// Screening recipe: one unit on its own array, feeds bought. Yield losses are the feed margins.
function createEthanolCase() {
  return singleUnitCase({
    id: 'ethanol',
    name: 'ethanol',
    unit: 'ethylene-hydration',
    nodeId: 'hydration',
    kgPerDay: 1000,
    sec: 1.5,
    productSubstance: 'C2H5OH',
    feeds: [
      { id: 'ethylene-feed', port: 'ethylene', substance: 'C2H4', phase: 'gas', molPerProductMol: 1, margin: 1.04, preset: 'ethylene', about: 'Purchased ethylene at the ethylene screening price.' },
      { id: 'water', port: 'water', substance: 'H2O', phase: 'liquid', molPerProductMol: 1, margin: 1.05, about: 'Process water at the screening water price.' },
    ],
    product: { port: 'ethanol', sinkId: 'ethanol-product', saleKey: 'ethanol' },
    byproducts: [],
    notes: NOTES,
    evidence: EVIDENCE,
  });
}

const NOTES = '__NOTES_ethanol__';
const EVIDENCE = [];

module.exports = { createEthanolCase };
