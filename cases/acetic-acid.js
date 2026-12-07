const { singleUnitCase } = require('./_shared.js');

// Methanol carbonylation, CH3OH + CO → CH3COOH (Rh or Ir with methyl iodide, 170–200 °C, 30–45 bar), with the CO
// made on site from CO2 and hydrogen by reverse water-gas shift: net CH3OH + CO2 + H2 → CH3COOH + H2O.
// Yields 99% on methanol and 94% on CO (KBR/Chiyoda Acetica); the CO not converted leaves as CO2 and
// hydrogen. 1.4 kWh/kg: 1.2 for carbonylation (Chiyoda Acetica power and steam; IEA 2009 best practice 1.28)
// and 0.2 for the shift's reaction heat.
// Screening recipe: one unit on its own array, feeds bought. Yield losses are in the unit's reaction.
function createAceticAcidCase() {
  return singleUnitCase({
    id: 'acetic-acid',
    name: 'acetic-acid',
    unit: 'acetic-acid',
    nodeId: 'carbonylation',
    kgPerDay: 1000,
    sec: 1.4,
    productSubstance: 'C2H4O2',
    feeds: [
      { id: 'methanol-feed', port: 'methanol', substance: 'CH3OH', phase: 'liquid', molPerProductMol: 1.0101010101, margin: 1.02, preset: 'methanol', about: 'Purchased methanol at the methanol screening price.' },
      { id: 'co2-feed', port: 'co2', substance: 'CO2', phase: 'gas', molPerProductMol: 1.06382978723, margin: 1.05, preset: 'co2', about: 'Purchased CO₂, shifted to CO on site.' },
      { id: 'hydrogen-feed', port: 'hydrogen', substance: 'H2', phase: 'gas', molPerProductMol: 1.06382978723, margin: 1.05, preset: 'hydrogen', about: 'Purchased hydrogen for the reverse water-gas shift.' },
    ],
    product: { port: 'aceticAcid', sinkId: 'acetic-acid-product', saleKey: 'acetic-acid' },
    byproducts: [{ port: 'water', sinkId: 'shift-water' }, { port: 'carbonDioxide', sinkId: 'vent-co2' }, { port: 'purgeHydrogen', sinkId: 'purge-hydrogen' }, { port: 'purge', sinkId: 'heavy-ends' }],
    notes: NOTES,
    evidence: EVIDENCE,
  });
}

const NOTES = 'Purchased methanol, CO₂ and hydrogen → acetic acid at the Mejillones map point: reverse water-gas shift, then carbonylation, net CH₃OH + CO₂ + H₂ → CH₃COOH + H₂O. Yields 99% on methanol and 94% on CO (KBR/Chiyoda Acetica). Energy 1.4 kWh/kg: 1.2 for carbonylation (Chiyoda Acetica: 129 kWh/t of power and 1.6 t/t of steam) and 0.2 for the shift heat. The shift reactor\'s cost is an estimate.';
const EVIDENCE = [
  { label: 'KBR/Chiyoda Acetica brochure — yield 99% on methanol, 94% on CO; 170–180 °C, 33–45 bar', url: 'https://www.kbr.com/en/document/3721' },
  { label: 'CHEManager, 29 Jan 2019 — Celanese: 800,000 t/y acetic acid plant, about $425M', url: 'https://chemanager-online.com/en/news/celanese-mulls-us-acetic-acid-plant' },
  { label: 'EU LVOC BREF 2017 — carbonylation at 33–36 barg, 150–200 °C', url: 'https://eippcb.jrc.ec.europa.eu/sites/default/files/2019-11/JRC109279_LVOC_Bref.pdf' },
  { label: 'SunSirs acetic acid, China spot 3,306.67 CNY/t on 6 Dec 2026', url: 'https://www.sunsirs.com/uk/prodetail-218.html' },
  { label: 'Credence Research plant report — 2025 export values: China about $300/t, US about $474/t', url: 'https://www.credenceresearch.com/plant-projects/vinyl-acetate-monomer-manufacturing-plant-project-report' },
];

module.exports = { createAceticAcidCase };
