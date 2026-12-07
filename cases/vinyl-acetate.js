const { singleUnitCase } = require('./_shared.js');

// Gas-phase acetoxylation over Pd–Au, C2H4 + CH3COOH + ½ O2 → C4H6O2 + H2O (160 °C, 8 bar), 8–10% of the
// ethylene converted a pass. 0.36 kg ethylene and 0.71 kg acetic acid per kg (a plant-report figure: 90.5% and
// 98% yield); the rest is counted as burned to CO2 and water. 1.6 kWh/kg is the IEA's 2009 best practice
// (3.0 GJ/t of power and 2.8 of steam).
// Screening recipe: one unit on its own array, feeds bought. Yield losses are in the unit's reaction.
function createVinylAcetateCase() {
  return singleUnitCase({
    id: 'vinyl-acetate',
    name: 'vinyl-acetate',
    unit: 'vam',
    nodeId: 'vam-reactor',
    kgPerDay: 1000,
    sec: 1.6,
    productSubstance: 'C4H6O2',
    feeds: [
      { id: 'ethylene-feed', port: 'ethylene', substance: 'C2H4', phase: 'gas', molPerProductMol: 1.10497237569, margin: 1.03, preset: 'ethylene', about: 'Purchased ethylene at the ethylene screening price.' },
      { id: 'acetic-acid-feed', port: 'aceticAcid', substance: 'C2H4O2', phase: 'liquid', molPerProductMol: 1.01792114695, margin: 1.02, preset: 'acetic-acid', about: 'Purchased acetic acid at the acetic acid screening price.' },
      { id: 'oxygen-feed', port: 'oxygen', substance: 'O2', phase: 'gas', molPerProductMol: 0.850759420979, margin: 1.05, preset: 'oxygen', about: 'Purchased oxygen at the oxygen screening price.' },
    ],
    product: { port: 'vinylAcetate', sinkId: 'vinyl-acetate-product', saleKey: 'vinyl-acetate' },
    byproducts: [{ port: 'water', sinkId: 'reaction-water' }, { port: 'carbonDioxide', sinkId: 'vent-co2' }],
    notes: NOTES,
    evidence: EVIDENCE,
  });
}

const NOTES = 'Purchased ethylene, acetic acid and oxygen → vinyl acetate at the Mejillones map point: C₂H₄ + CH₃COOH + ½ O₂ → C₄H₆O₂ + H₂O. Ethylene 0.36 and acetic acid 0.71 kg/kg (a plant-report figure); losses counted as burned to CO₂. Energy 1.6 kWh/kg, the IEA\'s 2009 best practice (3.0 GJ/t of power and 2.8 GJ/t of steam).';
const EVIDENCE = [
  { label: 'Credence Research plant report — 0.36 t ethylene, 0.71 t acetic acid, 0.25 t O₂ per t VAM; 300 kt/y plant $280–500M', url: 'https://www.credenceresearch.com/plant-projects/vinyl-acetate-monomer-manufacturing-plant-project-report' },
  { label: 'Chemical Engineering technology profile — vinyl acetate from ethylene, acetic acid and oxygen; 8–10% ethylene conversion a pass', url: 'https://chemengonline.com/technology-profile-production-of-vinyl-acetate' },
  { label: 'ICIS, 27 Feb 2019 — INEOS chooses Hull for £150M VAM plant (headline)', url: 'https://www.icis.com/resources/news/2019/02/27/10324742/ineos-chooses-hull-for-150m-vam-plant-as-part-of-1bn-overall-uk-investment/' },
  { label: 'EU LVOC BREF 2017 — 160 °C, 8 barg, Pd/Au on silica', url: 'https://eippcb.jrc.ec.europa.eu/sites/default/files/2019-11/JRC109279_LVOC_Bref.pdf' },
  { label: 'Credence Research plant report — merchant VAM about $730/t Asia, $930/t US Gulf Coast (2025 basis)', url: 'https://www.credenceresearch.com/plant-projects/vinyl-acetate-monomer-manufacturing-plant-project-report' },
];

module.exports = { createVinylAcetateCase };
