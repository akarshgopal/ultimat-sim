const { singleUnitCase } = require('./_shared.js');

// Ethylene oxide over silver with pure oxygen, then hydration: C2H4 + ½ O2 → C2H4O; C2H4O + H2O → MEG.
// Selectivity to oxide 90% on ethylene; the rest burns to CO2 and water in the reactor, so per mol of glycol:
// 1.1111 C2H4 + 0.8333 O2 + 0.7778 H2O → MEG + 0.2222 CO2. Di- and triethylene glycol are not modelled.
// Screening recipe: one unit on its own array, feeds bought. Yield losses are the feed margins.
function createMegCase() {
  return singleUnitCase({
    id: 'meg',
    name: 'meg',
    unit: 'meg-plant',
    nodeId: 'eo-meg',
    kgPerDay: 1000,
    sec: 1,
    productSubstance: 'C2H6O2',
    feeds: [
      { id: 'ethylene-feed', port: 'ethylene', substance: 'C2H4', phase: 'gas', molPerProductMol: 1.111111, margin: 1.02, preset: 'ethylene', about: 'Purchased ethylene at the ethylene screening price.' },
      { id: 'oxygen-feed', port: 'oxygen', substance: 'O2', phase: 'gas', molPerProductMol: 0.833333, margin: 1.02, preset: 'oxygen', about: 'Purchased oxygen at the oxygen screening price.' },
      { id: 'water', port: 'water', substance: 'H2O', phase: 'liquid', molPerProductMol: 0.777778, margin: 1.05, about: 'Process water at the screening water price.' },
    ],
    product: { port: 'meg', sinkId: 'meg-product', saleKey: 'meg' },
    byproducts: [{ port: 'carbonDioxide', sinkId: 'process-co2', saleKey: 'co2' }],
    notes: NOTES,
    evidence: EVIDENCE,
  });
}

const NOTES = '__NOTES_meg__';
const EVIDENCE = [];

module.exports = { createMegCase };
