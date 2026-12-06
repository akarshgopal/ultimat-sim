const { singleUnitCase } = require('./_shared.js');

// Gas-phase polymerization, n C2H4 → (C2H4)n, exothermic (−3.4 MJ/kg) and cooled by the recycle gas.
// 1.02 kg ethylene per kg (EU BREF Polymers 2007 survey: 1.008–1.027); the 2% leaves as purge and off-spec.
// Screening recipe: one unit on its own array, feeds bought. Yield losses are in the unit's reaction.
function createPolyethyleneCase() {
  return singleUnitCase({
    id: 'polyethylene',
    name: 'polyethylene',
    unit: 'pe-polymerization',
    nodeId: 'pe-reactor',
    kgPerDay: 1000,
    sec: 0.6,
    productSubstance: 'PE',
    feeds: [
      { id: 'ethylene-feed', port: 'ethylene', substance: 'C2H4', phase: 'gas', molPerProductMol: 1.02, margin: 1.02, preset: 'ethylene', about: 'Purchased polymer-grade ethylene at the ethylene screening price.' },
    ],
    product: { port: 'polyethylene', sinkId: 'polyethylene-product', saleKey: 'polyethylene' },
    byproducts: [{ port: 'purge', sinkId: 'purge-gas' }],
    notes: NOTES,
    evidence: EVIDENCE,
  });
}

const NOTES = 'Purchased ethylene → polyethylene by gas-phase polymerization at the Mejillones map point. Ethylene 1.02 kg/kg (EU BREF Polymers 2007 survey 1.008–1.027); energy 0.6 kWh/kg as electricity (BREF direct energy 0.57–0.70). One grade, no comonomer; catalyst and additives are inside variable O&M.';
const EVIDENCE = [
  { label: 'EU BREF Polymers 2007 — Tables 3.11, 3.13, 3.14: monomer 1,008–1,027 kg/t, direct energy 570–700 kWh/t, gas-phase plant costs', url: 'https://eippcb.jrc.ec.europa.eu/sites/default/files/2019-11/pol_bref_0807.pdf' },
  { label: 'Univation UNIPOL PE process — below 25 bar, about 90 °C', url: 'https://www.oilngasprocess.com/petrochemical/polyethylene-process-by-univation-technologies-llc.html' },
  { label: 'Argus Global Polyethylene sample report, 3 Oct 2025 — LLDPE $840–870/t, HDPE film $830–890/t cfr China', url: 'https://view.argusmedia.com/rs/584-BUW-606/images/CHE-Sample-Report-Argus%20Global%20Polyethylene%20%282025-10-03%29.pdf?version=0' },
];

module.exports = { createPolyethyleneCase };
