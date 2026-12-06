const { singleUnitCase } = require('./_shared.js');

// Direct hydration of ethylene over supported phosphoric acid, C2H4 + H2O → C2H5OH (−45 kJ/mol).
// Conversion is ~4–5% a pass, so the energy is the recycle compressor and the distillation to anhydrous.
// 4% of the ethylene is lost to purge and by-products (an estimate).
// Screening recipe: one unit on its own array, feeds bought. Yield losses are in the unit's reaction.
function createEthanolCase() {
  return singleUnitCase({
    id: 'ethanol',
    name: 'ethanol',
    unit: 'ethylene-hydration',
    nodeId: 'hydration',
    kgPerDay: 1000,
    sec: 2,
    productSubstance: 'C2H5OH',
    feeds: [
      { id: 'ethylene-feed', port: 'ethylene', substance: 'C2H4', phase: 'gas', molPerProductMol: 1.04, margin: 1.04, preset: 'ethylene', about: 'Purchased ethylene at the ethylene screening price.' },
      { id: 'water', port: 'water', substance: 'H2O', phase: 'liquid', molPerProductMol: 1, margin: 1.05, about: 'Process water at the screening water price.' },
    ],
    product: { port: 'ethanol', sinkId: 'ethanol-product', saleKey: 'ethanol' },
    byproducts: [{ port: 'purge', sinkId: 'purge-gas' }],
    notes: NOTES,
    evidence: EVIDENCE,
  });
}

const NOTES = 'Purchased ethylene and water → ethanol by direct hydration at the Mejillones map point, C₂H₄ + H₂O → C₂H₅OH. Ethylene 0.63 kg/kg (stoichiometric 0.609 and a 4% loss, an estimate). Energy and plant cost are estimates: no public figure was found for either.';
const EVIDENCE = [
  { label: 'ecoinvent 3.11, ethylene hydration — 300 °C, 70 bar, 4% ethylene conversion per pass', url: 'https://ecoquery.ecoinvent.org/3.11/cutoff/dataset/9035/documentation' },
  { label: 'farmdoc daily, University of Illinois, 4 Mar 2026 — ethanol plant prices and margins', url: 'https://farmdocdaily.illinois.edu/wp-content/uploads/2026/03/fdd030426.pdf' },
];

module.exports = { createEthanolCase };
