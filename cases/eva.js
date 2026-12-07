const { singleUnitCase } = require('./_shared.js');

// High-pressure free-radical copolymerization of ethylene and vinyl acetate, then film casting with
// peroxide, silane and stabilizers. The polymer is counted as 8 C2H4 : 1 C4H6O2, 27.7% vinyl acetate by
// mass (Jiangsu Sopo's tubular PV-grade resin: 28%). Monomer 1.02 kg/kg (EU BREF Polymers 2007; Versalis
// 1.01–1.02). 1.6 kWh/kg: 1.15 for the tubular resin plant (Versalis: 0.95 MWh/t of power and 250 kg/t of
// high-pressure steam; the 1 t/t of low-pressure steam it raises earns nothing here) and 0.45 for the film
// line, electrically heated (HIUV, audited: 0.19 kWh per m² of ~0.42 kg film in 2017, when 86% of its
// output was clear EVA; First Applied, 2025: 0.21 kWh/m² across the group, an upper bound).
// Screening recipe: one unit on its own array, feeds bought. Yield losses are in the unit's reaction.
function createEvaCase() {
  return singleUnitCase({
    id: 'eva',
    name: 'eva',
    unit: 'eva-film',
    nodeId: 'eva-line',
    kgPerDay: 1000,
    sec: 1.6,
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

const NOTES = 'Purchased ethylene and vinyl acetate → EVA copolymer → solar encapsulant film at the Mejillones map point. The polymer is counted as 8 C₂H₄ : 1 C₄H₆O₂ (27.7% vinyl acetate; PV grades are about 28%). Monomer 1.02 kg/kg. Energy 1.6 kWh/kg: the resin plant from Versalis\'s licensing figures, the film line from HIUV\'s audited electricity per m². Additives (peroxide, silane, stabilizers: 1.2% of the film) at the prices HIUV paid.';
const EVIDENCE = [
  { label: 'EU BREF Polymers 2007, Table 3.10 — EVA (18% VA): monomer 1,020 kg/t, direct power 1,250 kWh/t', url: 'https://bureau-industrial-transformation.jrc.ec.europa.eu/sites/default/files/2019-11/pol_bref_0807.pdf' },
  { label: 'Versalis EVA licensing brochure (2022) — tubular: electricity 0.95 MWh/t, HP steam 250 kg/t used, LP steam 1,000 kg/t raised; raw material 1,010–1,020 kg/t', url: 'https://www.versalis.eni.com/assets/documents/versalis/it/documentazione/licensing/2022/EVA.pdf' },
  { label: 'HIUV (Shanghai HIUV New Materials) STAR-market IPO, auditor\'s reply to the exchange — film electricity 0.19–0.25 kWh/m², 2017–H1 2020; additive purchases 27.8–51.3 CNY/kg', url: 'https://pdf.dfcfw.com/pdf/H2_AN202009291418167004_1.pdf' },
  { label: 'HIUV IPO prospectus (2020) — clear EVA film 0.42–0.51 kg/m², 2017–H1 2020', url: 'https://pdf.dfcfw.com/pdf/H2_AN202011051426941191_1.pdf' },
  { label: 'Betterial Yancheng environmental report (2025) — film line formulation: 25,000 t resin, 150 t cross-linker, 60 t silane, 55 t stabilizer, 30 t UV absorber a year; electric heating', url: 'https://kfq.yancheng.gov.cn/module/download/downfile.jsp?classid=0&filename=bb8d41c3bc4c46659f590651e0700b13.pdf' },
  { label: 'Jiangsu Sopo, announcement 2023-055 — 300 kt/y tubular PV-grade EVA (28% VA) for CNY 3.902 bn', url: 'https://pdf.dfcfw.com/pdf/H2_AN202312081613639021_1.pdf' },
  { label: 'Hanwha, 7 Sep 2022 — H&G Chemical: 300,000 t/y EVA, 590 bn KRW ($422.6M)', url: 'https://hanwha.com/newsroom/news/press-releases/hanwha-solutions-expands-investment-in-korean-solar-energy-amidst-growing-global-solar-industry.do' },
  { label: 'First Applied (Hangzhou First), 2025 annual report — film lines under construction: CNY 1,070M for 500M m²/y; 2,810M m² sold for CNY 13,963M', url: 'https://pdf.dfcfw.com/pdf/H2_AN202604081821063392_1.pdf' },
];

module.exports = { createEvaCase };
