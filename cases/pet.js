const { singleUnitCase } = require('./_shared.js');

// Direct esterification and melt polycondensation, then solid-stating:
// C8H6O4 + C2H6O2 → (C10H8O4) + 2 H2O.
// Screening recipe: one unit on its own array, feeds bought. Yield losses are the feed margins.
function createPetCase() {
  return singleUnitCase({
    id: 'pet',
    name: 'pet',
    unit: 'pet-polycondensation',
    nodeId: 'polycondensation',
    kgPerDay: 1000,
    sec: 0.9,
    productSubstance: 'PET',
    feeds: [
      { id: 'pta-feed', port: 'pta', substance: 'C8H6O4', phase: 'solid', molPerProductMol: 1, margin: 1.01, preset: 'pta', about: 'Purchased purified terephthalic acid at the PTA screening price.' },
      { id: 'meg-feed', port: 'meg', substance: 'C2H6O2', phase: 'liquid', molPerProductMol: 1, margin: 1.01, preset: 'meg', about: 'Purchased ethylene glycol at the MEG screening price.' },
    ],
    product: { port: 'pet', sinkId: 'pet-product', saleKey: 'pet' },
    byproducts: [{ port: 'water', sinkId: 'esterification-water' }],
    notes: NOTES,
    evidence: EVIDENCE,
  });
}

const NOTES = '__NOTES_pet__';
const EVIDENCE = [];

module.exports = { createPetCase };
