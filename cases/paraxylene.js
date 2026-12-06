const { singleUnitCase } = require('./_shared.js');

// Methanol to aromatics over a metal-modified zeolite, with the benzene and toluene methylated and the
// xylenes isomerized to paraxylene: 11 CH3OH → C8H10 + 3 CH4 + 11 H2O. 73% of the carbon reaches the
// aromatic ring; the light paraffins that take the spare hydrogen are counted as methane.
// Screening recipe: one unit on its own array, feeds bought. Yield losses are the feed margins.
function createParaxyleneCase() {
  return singleUnitCase({
    id: 'paraxylene',
    name: 'paraxylene',
    unit: 'mta-px',
    nodeId: 'mta',
    kgPerDay: 1000,
    sec: 4,
    productSubstance: 'C8H10',
    feeds: [
      { id: 'methanol-feed', port: 'methanol', substance: 'CH3OH', phase: 'liquid', molPerProductMol: 11, margin: 1.03, preset: 'methanol', about: 'Purchased methanol at the methanol screening price.' },
    ],
    product: { port: 'paraxylene', sinkId: 'paraxylene-product', saleKey: 'paraxylene' },
    byproducts: [{ port: 'lightGas', sinkId: 'light-gas', saleKey: 'methane' }, { port: 'water', sinkId: 'mta-water' }],
    notes: NOTES,
    evidence: EVIDENCE,
  });
}

const NOTES = '__NOTES_paraxylene__';
const EVIDENCE = [];

module.exports = { createParaxyleneCase };
