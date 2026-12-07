const { singleUnitCase } = require('./_shared.js');

// Liquid-phase oxidation of paraxylene in acetic acid (Co/Mn/Br), then hydrogenation and
// recrystallization: C8H10 + 3 O2 → C8H6O4 + 2 H2O, strongly exothermic (−1,300 kJ/mol).
// 3% more paraxylene burns to CO2 and water: 0.66 kg paraxylene per kg (exchange rule of thumb 0.655).
// 0.65 kWh/kg is China's 2023 benchmark for PTA plants (80 kg coal equivalent per t).
// Screening recipe: one unit on its own array, feeds bought. Yield losses are in the unit's reaction.
function createPtaCase() {
  return singleUnitCase({
    id: 'pta',
    name: 'pta',
    unit: 'pta-oxidation',
    nodeId: 'px-oxidation',
    kgPerDay: 1000,
    sec: 0.65,
    productSubstance: 'C8H6O4',
    feeds: [
      { id: 'paraxylene-feed', port: 'paraxylene', substance: 'C8H10', phase: 'liquid', molPerProductMol: 1.03, margin: 1.03, preset: 'paraxylene', about: 'Purchased paraxylene at the paraxylene screening price.' },
      { id: 'oxygen-feed', port: 'oxygen', substance: 'O2', phase: 'gas', molPerProductMol: 3.315, margin: 1.05, preset: 'oxygen', about: 'Purchased oxygen at the oxygen screening price, in place of compressed air.' },
    ],
    product: { port: 'pta', sinkId: 'pta-product', saleKey: 'pta' },
    byproducts: [{ port: 'water', sinkId: 'oxidation-water' }, { port: 'carbonDioxide', sinkId: 'process-co2', saleKey: 'co2' }],
    notes: NOTES,
    evidence: EVIDENCE,
  });
}

const NOTES = 'Purchased paraxylene and oxygen → purified terephthalic acid at the Mejillones map point: C₈H₁₀ + 3 O₂ → C₈H₆O₄ + 2 H₂O. Paraxylene 0.66, oxygen 0.64 kg/kg (stoichiometric 0.639 and 0.578, with 3% of the paraxylene burned; the CO₂ is sold). Fed with pure oxygen in place of air. Plant cost is an estimate.';
const EVIDENCE = [
  { label: 'CNPC PTA technology brochure — 1.4 Mt/y plant exports 35 kWh per t PTA', url: 'https://www.cnpc.com.cn/cnpc/lhpt/201407/8980b96f5b5d457197640bdb306aaa7c/files/db9f9b652f334a16bef087e0a2fa963f.pdf' },
  { label: 'Zhengzhou Commodity Exchange PTA handbook — process and consumption factors', url: 'https://english.czce.com.cn/en/rootfiles/2023/03/30/1681344050124601-1681344050137474.pdf' },
  { label: 'ChemOrbis, 31 Dec 2025 — Asian PET chain: PTA $625/t cfr China', url: 'https://www.chemorbis.com/en/premium-plastics-news/Asian-PET-bottle-markets-wrap-up-2025-firm-on-cost-support-demand-recovery-still-absent/2025/12/31/956552' },
];

module.exports = { createPtaCase };
