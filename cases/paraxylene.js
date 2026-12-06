const { singleUnitCase } = require('./_shared.js');

// Methanol to aromatics over a metal-modified zeolite, with the benzene and toluene methylated and the
// xylenes isomerized to paraxylene: 14 CH3OH → C8H10 + 2 C3H8 + 14 H2O + H2. 57% of the carbon reaches
// paraxylene (4.2 kg methanol per kg); the rest leaves as light paraffins, counted as propane and burned
// on site for no credit, with a little hydrogen. The yield is an estimate: no public mass balance was found.
// Screening recipe: one unit on its own array, feeds bought. Yield losses are in the unit's reaction.
function createParaxyleneCase() {
  return singleUnitCase({
    id: 'paraxylene',
    name: 'paraxylene',
    unit: 'mta-px',
    nodeId: 'mta',
    kgPerDay: 1000,
    sec: 4,
    productSubstance: 'C8H10',
    feeds: [
      { id: 'methanol-feed', port: 'methanol', substance: 'CH3OH', phase: 'liquid', molPerProductMol: 14, margin: 1.03, preset: 'methanol', about: 'Purchased methanol at the methanol screening price.' },
    ],
    product: { port: 'paraxylene', sinkId: 'paraxylene-product', saleKey: 'paraxylene' },
    byproducts: [{ port: 'lightGas', sinkId: 'fuel-gas' }, { port: 'hydrogen', sinkId: 'aromatization-hydrogen', saleKey: 'hydrogen' }, { port: 'water', sinkId: 'mta-water' }],
    notes: NOTES,
    evidence: EVIDENCE,
  });
}

const NOTES = 'Purchased methanol → paraxylene at the Mejillones map point by methanol-to-aromatics with the toluene methylated and the xylenes isomerized: 14 CH₃OH → C₈H₁₀ + 2 C₃H₈ + 14 H₂O + H₂. Methanol 4.2 kg/kg. The light paraffins (0.83 kg/kg, counted as propane) are burned on site and earn nothing; the hydrogen (0.019 kg/kg) is sold. The yield is an estimate and no plant runs this route end to end.';
const EVIDENCE = [
  { label: 'IEA, The Future of Petrochemicals, methodological annex — Tables A.3 and A.5: methanol-to-aromatics $1,000 per t/y of BTX, energy as methanol-to-olefins', url: 'https://iea.blob.core.windows.net/assets/bde8f9aa-d14e-412b-a8c2-fc90f6650eff/The_Future_of_Petrochemicals_Methodological_Annex.pdf' },
  { label: 'ChemOrbis, 31 Dec 2025 — Asian PET chain: paraxylene $860/t cfr China', url: 'https://www.chemorbis.com/en/premium-plastics-news/Asian-PET-bottle-markets-wrap-up-2025-firm-on-cost-support-demand-recovery-still-absent/2025/12/31/956552' },
];

module.exports = { createParaxyleneCase };
