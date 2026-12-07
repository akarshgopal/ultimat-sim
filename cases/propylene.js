const { singleUnitCase } = require('./_shared.js');

// Methanol to propylene, counted as all-propylene the way the mto unit is all-ethylene: the two are one
// light-olefins plant whose split is set by catalyst and recycle. Same 2.96 kg methanol per kg of olefin
// (DMTO), by-products, 2.64 kWh/kg and cost per kg of olefin as the mto unit.
// Screening recipe: one unit on its own array, feeds bought. Yield losses are in the unit's reaction.
function createPropyleneCase() {
  return singleUnitCase({
    id: 'propylene',
    name: 'propylene',
    unit: 'mtp',
    nodeId: 'mtp',
    kgPerDay: 1000,
    sec: 2.64,
    productSubstance: 'C3H6',
    feeds: [
      { id: 'methanol-feed', port: 'methanol', substance: 'CH3OH', phase: 'liquid', molPerProductMol: 2.96 * 42.0797 / 32.04186, margin: 1.05, preset: 'methanol', about: 'Purchased methanol at the methanol screening price, 2.96 kg per kg of olefin.' },
    ],
    product: { port: 'propylene', sinkId: 'propylene-product', saleKey: 'propylene' },
    byproducts: [{ port: 'byproducts', sinkId: 'mtp-byproducts' }, { port: 'water', sinkId: 'mtp-water' }],
    notes: NOTES,
    evidence: EVIDENCE,
  });
}

const NOTES = 'Purchased methanol → propylene at the Mejillones map point, 2.96 kg methanol per kg of olefin (the Shenhua Baotou DMTO unit). Counted as all-propylene the way the ethylene recipe is all-ethylene; real plants make both. The C4+, fuel gas and coke (0.30 kg/kg, as butene) are burned for no credit. A dedicated Lurgi MTP plant uses 3.5 kg methanol per kg of propylene and sells gasoline and LPG beside it.';
const EVIDENCE = [
  { label: 'IEA, The Future of Petrochemicals, methodological annex — Tables A.3 and A.5: methanol-to-olefins $1,000 per t/y, fuel 11.4 GJ/t, electricity 0.2 GJ/t', url: 'https://iea.blob.core.windows.net/assets/bde8f9aa-d14e-412b-a8c2-fc90f6650eff/The_Future_of_Petrochemicals_Methodological_Annex.pdf' },
  { label: 'DMTO technology summary — about 2.97 t methanol per t of ethylene and propylene, 2.6–2.7 for DMTO-II', url: 'https://portfolio-pplus.com/Technologies/Details/275' },
  { label: 'Tian, Wei, Ye, Liu, ACS Catal. 2015 — Shenhua Baotou DMTO: 2.96 t methanol per t of ethylene and propylene in a 72 h test', url: 'https://pubs.acs.org/doi/10.1021/acscatal.5b00007' },
  { label: 'S&P Global chemical trends H1 2026, propylene — PP raffia cfr China to propylene spread $75/t on 7 Nov 2025', url: 'https://www.spglobal.com/energy/en/news-research/special-reports/chemicals/chemical-trends-h1-2026/rationalisation/propylene' },
];

module.exports = { createPropyleneCase };
