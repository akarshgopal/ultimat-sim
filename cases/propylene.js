const { singleUnitCase } = require('./_shared.js');

// Methanol to propylene, 3 CH3OH → C3H6 + 3 H2O, counted as all-propylene the way the mto unit is
// all-ethylene: the two are one light-olefins plant whose split (MTO ~1:1, MTP mostly propylene) is set
// by catalyst and recycle. Same 4 kWh/kg and cost per kg of olefin as the mto unit.
// Screening recipe: one unit on its own array, feeds bought. Yield losses are in the unit's reaction.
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

const NOTES = 'Purchased methanol → propylene at the Mejillones map point, 3 CH₃OH → C₃H₆ + 3 H₂O at stoichiometric yield. Counted as all-propylene the way the ethylene recipe is all-ethylene; real plants make both, with gasoline and LPG, and use 15–25% more methanol than this.';
const EVIDENCE = [
  { label: 'IEA, The Future of Petrochemicals, methodological annex — Tables A.3 and A.5: methanol-to-olefins $1,000 per t/y, fuel 11.4 GJ/t, electricity 0.2 GJ/t', url: 'https://iea.blob.core.windows.net/assets/bde8f9aa-d14e-412b-a8c2-fc90f6650eff/The_Future_of_Petrochemicals_Methodological_Annex.pdf' },
  { label: 'DMTO technology summary — about 2.97 t methanol per t of ethylene and propylene, 2.6–2.7 for DMTO-II', url: 'https://portfolio-pplus.com/Technologies/Details/275' },
  { label: 'S&P Global chemical trends H1 2026, propylene — PP raffia cfr China to propylene spread $75/t on 7 Nov 2025', url: 'https://www.spglobal.com/energy/en/news-research/special-reports/chemicals/chemical-trends-h1-2026/rationalisation/propylene' },
];

module.exports = { createPropyleneCase };
