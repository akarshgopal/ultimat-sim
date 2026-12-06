const { singleUnitCase } = require('./_shared.js');

// Bulk-loop or gas-phase polymerization, n C3H6 → (C3H6)n, exothermic (−2.0 MJ/kg).
// 1.01 kg propylene per kg (Spheripol licensor: 1.001); the 1% leaves as purge.
// Screening recipe: one unit on its own array, feeds bought. Yield losses are in the unit's reaction.
function createPolypropyleneCase() {
  return singleUnitCase({
    id: 'polypropylene',
    name: 'polypropylene',
    unit: 'pp-polymerization',
    nodeId: 'pp-reactor',
    kgPerDay: 1000,
    sec: 0.55,
    productSubstance: 'PP',
    feeds: [
      { id: 'propylene-feed', port: 'propylene', substance: 'C3H6', phase: 'liquid', molPerProductMol: 1.01, margin: 1.01, preset: 'propylene', about: 'Purchased polymer-grade propylene at the propylene screening price.' },
    ],
    product: { port: 'polypropylene', sinkId: 'polypropylene-product', saleKey: 'polypropylene' },
    byproducts: [{ port: 'purge', sinkId: 'purge-gas' }],
    notes: NOTES,
    evidence: EVIDENCE,
  });
}

const NOTES = 'Purchased propylene → polypropylene homopolymer at the Mejillones map point. Propylene 1.01 kg/kg (Spheripol licensor 1.001); energy 0.55 kWh/kg as electricity (licensor polymerization 0.30 all-electric, plus extrusion).';
const EVIDENCE = [
  { label: 'LyondellBasell Spheripol process — propylene and comonomer 1.001 t/t, electricity 80 kWh/t, steam 280 kg/t', url: 'https://www.oilngasprocess.com/petrochemical/polypropylene-process-by-lyondellbasell.html' },
  { label: 'ICIS, June 2017 — Braskem approves $675M, 450 kt/y polypropylene line at La Porte', url: 'https://www.icis.com/resources/news/2017/06/27/10119198/braskem-greenlights-675m-us-pp-project/' },
  { label: 'EU BREF Polymers 2007 — loop reactors at about 70 °C and 4 MPa in liquid propylene', url: 'https://eippcb.jrc.ec.europa.eu/sites/default/files/2019-11/pol_bref_0807.pdf' },
  { label: 'S&P Global chemical trends H1 2026, propylene — PP raffia cfr China price family and spread to propylene', url: 'https://www.spglobal.com/energy/en/news-research/special-reports/chemicals/chemical-trends-h1-2026/rationalisation/propylene' },
];

module.exports = { createPolypropyleneCase };
