const { singleUnitCase } = require('./_shared.js');

// High-pressure free-radical copolymerization of ethylene and vinyl acetate, then film casting with
// peroxide, silane and stabilizers. The polymer is counted as 8 C2H4 : 1 C4H6O2 (27.7% vinyl acetate by
// mass; solar grades are 28–33%). Monomer 1.02 kg/kg and 1.25 kWh/kg for the resin (EU BREF Polymers 2007,
// 18% VA grade), plus 1.9 kWh/kg for the film line (a trade report: 0.8 kWh per m² of 420 g film).
// Screening recipe: one unit on its own array, feeds bought. Yield losses are in the unit's reaction.
function createEvaCase() {
  return singleUnitCase({
    id: 'eva',
    name: 'eva',
    unit: 'eva-film',
    nodeId: 'eva-line',
    kgPerDay: 1000,
    sec: 3.15,
    productSubstance: 'EVA',
    feeds: [
      { id: 'ethylene-feed', port: 'ethylene', substance: 'C2H4', phase: 'gas', molPerProductMol: 8.16, margin: 1.03, preset: 'ethylene', about: 'Purchased ethylene at the ethylene screening price.' },
      { id: 'vinyl-acetate-feed', port: 'vinylAcetate', substance: 'C4H6O2', phase: 'liquid', molPerProductMol: 1.02, margin: 1.03, preset: 'vinyl-acetate', about: 'Purchased vinyl acetate at the vinyl acetate screening price.' },
    ],
    product: { port: 'eva', sinkId: 'eva-product', saleKey: 'eva' },
    byproducts: [{ port: 'purge', sinkId: 'purge-gas' }, { port: 'purgeVinylAcetate', sinkId: 'waste-monomer' }],
    notes: NOTES,
    evidence: EVIDENCE,
  });
}

const NOTES = 'Purchased ethylene and vinyl acetate → EVA copolymer → solar encapsulant film at the Mejillones map point. The polymer is counted as 8 C₂H₄ : 1 C₄H₆O₂ (27.7% vinyl acetate). Monomer 1.02 kg/kg and resin power from the EU BREF (an 18% grade); the film line\'s energy and additives come from one unattributed trade report.';
const EVIDENCE = [
  { label: 'EU BREF Polymers 2007, Table 3.10 — EVA (18% VA): monomer 1,020 kg/t, direct power 1,250 kWh/t', url: 'https://bureau-industrial-transformation.jrc.ec.europa.eu/sites/default/files/2019-11/pol_bref_0807.pdf' },
  { label: 'Hanwha, 7 Sep 2022 — H&G Chemical: 300,000 t/y EVA, 590 bn KRW ($422.6M)', url: 'https://hanwha.com/newsroom/news/press-releases/hanwha-solutions-expands-investment-in-korean-solar-energy-amidst-growing-global-solar-industry.do' },
  { label: 'PV Tech, 14 Jan 2022 — Changzhou Better Film: RMB 800M for 20 GW of EVA film', url: 'https://www.pv-tech.org/changzhou-better-film-to-invest-u' },
  { label: 'China PV encapsulation film report — 0.8 kWh and 1.5 CNY of additives per m² of film (unattributed; indicative)', url: 'https://faxiangongchang.com/en/reports/china-pv-encapsulation-film-2026' },
  { label: 'China PV encapsulation film report — transparent EVA film 8.8 CNY/m² at end-2025, 420 g resin per m² (unattributed trade report; indicative)', url: 'https://faxiangongchang.com/en/reports/china-pv-encapsulation-film-2026' },
  { label: 'Taikuo, EVA market prices 2026 — solar-grade resin 11,000–11,100 CNY/t on 3 Nov 2026', url: 'https://taikuoplastic.com/news/eva-market-prices-2026/' },
];

module.exports = { createEvaCase };
