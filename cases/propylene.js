const { singleUnitCase } = require('./_shared.js');

// Methanol to propylene, 3 CH3OH → C3H6 + 3 H2O, counted as all-propylene the way the mto unit is
// all-ethylene: the two are one light-olefins plant whose split (MTO ~1:1, MTP mostly propylene) is set
// by catalyst and recycle. Same 4 kWh/kg and cost per kg of olefin as the mto unit.
// Screening recipe: one unit on its own array, feeds bought. Yield losses are the feed margins.
function createPropyleneCase() {
  return singleUnitCase({
    id: 'propylene',
    name: 'propylene',
    unit: 'mtp',
    nodeId: 'mtp',
    kgPerDay: 1000,
    sec: 4,
    productSubstance: 'C3H6',
    feeds: [
      { id: 'methanol-feed', port: 'methanol', substance: 'CH3OH', phase: 'liquid', molPerProductMol: 3, margin: 1.05, preset: 'methanol', about: 'Purchased methanol at the methanol screening price.' },
    ],
    product: { port: 'propylene', sinkId: 'propylene-product', saleKey: 'propylene' },
    byproducts: [{ port: 'water', sinkId: 'mtp-water' }],
    notes: NOTES,
    evidence: EVIDENCE,
  });
}

const NOTES = '__NOTES_propylene__';
const EVIDENCE = [];

module.exports = { createPropyleneCase };
