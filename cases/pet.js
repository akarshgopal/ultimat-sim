const { singleUnitCase } = require('./_shared.js');

// Direct esterification and melt polycondensation, then solid-stating:
// C8H6O4 + C2H6O2 → (C10H8O4) + 2 H2O. 3.7% more glycol leaves with the vacuum system (0.335 kg per kg).
// Screening recipe: one unit on its own array, feeds bought. Yield losses are in the unit's reaction.
function createPetCase() {
  return singleUnitCase({
    id: 'pet',
    name: 'pet',
    unit: 'pet-polycondensation',
    nodeId: 'polycondensation',
    kgPerDay: 1000,
    sec: 1.1,
    productSubstance: 'PET',
    feeds: [
      { id: 'pta-feed', port: 'pta', substance: 'C8H6O4', phase: 'solid', molPerProductMol: 1, margin: 1, preset: 'pta', about: 'Purchased purified terephthalic acid at the PTA screening price.' },
      { id: 'meg-feed', port: 'meg', substance: 'C2H6O2', phase: 'liquid', molPerProductMol: 1.037, margin: 1.03, preset: 'meg', about: 'Purchased ethylene glycol at the MEG screening price.' },
    ],
    product: { port: 'pet', sinkId: 'pet-product', saleKey: 'pet' },
    byproducts: [{ port: 'water', sinkId: 'esterification-water' }, { port: 'glycolLoss', sinkId: 'glycol-loss' }],
    notes: NOTES,
    evidence: EVIDENCE,
  });
}

const NOTES = 'Purchased terephthalic acid and ethylene glycol → PET at the Mejillones map point: C₈H₆O₄ + C₂H₆O₂ → C₁₀H₈O₄ + 2 H₂O. PTA 0.865, MEG 0.335 kg/kg (exchange handbook 0.855 and 0.335). One grade, no comonomer. Plant cost is an estimate.';
const EVIDENCE = [
  { label: 'EU BREF Polymers 2007 — Tables 10.4, 10.5: PTA 0.825–0.87, glycol 0.32–0.355 t/t; energy 2,087–4,500 MJ/t melt phase, 903–949 MJ/t solid state', url: 'https://eippcb.jrc.ec.europa.eu/sites/default/files/2019-11/pol_bref_0807.pdf' },
  { label: 'Zhengzhou Commodity Exchange PTA handbook — 0.855 t PTA and 0.335 t MEG per t PET', url: 'https://english.czce.com.cn/en/rootfiles/2023/03/30/1681344050124601-1681344050137474.pdf' },
  { label: 'IEEFA, Aug 2024 — Corpus Christi Polymers: $1.1B planned, $1.86B spent, $3.3B estimate', url: 'https://ieefa.org/sites/default/files/2024-08/Corpus%20Christi%20Polymers%20IEEFA%200824.pdf' },
  { label: 'ChemOrbis, 31 Dec 2025 — Asian PET bottle markets wrap up 2025', url: 'https://www.chemorbis.com/en/premium-plastics-news/Asian-PET-bottle-markets-wrap-up-2025-firm-on-cost-support-demand-recovery-still-absent/2025/12/31/956552' },
];

module.exports = { createPetCase };
