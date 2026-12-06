const { singleUnitCase } = require('./_shared.js');

// Balanced vinyl chloride process and suspension polymerization as one unit:
// C2H4 + Cl2 → EDC; C2H4 + 2 HCl + ½ O2 → EDC + H2O; EDC → VCM + HCl (cracked at ~500 °C); VCM → PVC.
// Net C2H4 + ½ Cl2 + ¼ O2 → C2H3Cl + ½ H2O: all the chlorine ends in the polymer, 57% of its mass.
// Screening recipe: one unit on its own array, feeds bought. Yield losses are the feed margins.
function createPvcCase() {
  return singleUnitCase({
    id: 'pvc',
    name: 'pvc',
    unit: 'vcm-pvc',
    nodeId: 'vcm-pvc',
    kgPerDay: 1000,
    sec: 2,
    productSubstance: 'PVC',
    feeds: [
      { id: 'ethylene-feed', port: 'ethylene', substance: 'C2H4', phase: 'gas', molPerProductMol: 1, margin: 1.03, preset: 'ethylene', about: 'Purchased ethylene at the ethylene screening price.' },
      { id: 'chlorine-feed', port: 'chlorine', substance: 'Cl2', phase: 'gas', molPerProductMol: 0.5, margin: 1.03, preset: 'chlorine', about: 'Purchased chlorine at the chlorine screening price, from a chlor-alkali cell room nearby.' },
      { id: 'oxygen-feed', port: 'oxygen', substance: 'O2', phase: 'gas', molPerProductMol: 0.25, margin: 1.05, preset: 'oxygen', about: 'Purchased oxygen at the oxygen screening price for oxychlorination.' },
    ],
    product: { port: 'pvc', sinkId: 'pvc-product', saleKey: 'pvc' },
    byproducts: [{ port: 'water', sinkId: 'oxychlorination-water' }],
    notes: NOTES,
    evidence: EVIDENCE,
  });
}

const NOTES = '__NOTES_pvc__';
const EVIDENCE = [];

module.exports = { createPvcCase };
