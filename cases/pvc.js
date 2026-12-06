const { singleUnitCase } = require('./_shared.js');

// Balanced vinyl chloride process and suspension polymerization as one unit:
// C2H4 + Cl2 → EDC; C2H4 + 2 HCl + ½ O2 → EDC + H2O; EDC → VCM + HCl (cracked at ~500 °C); VCM → PVC.
// Net C2H4 + ½ Cl2 + ¼ O2 → C2H3Cl + ½ H2O: the chlorine ends in the polymer, 57% of its mass.
// Losses to the licensor feed figures (Vinnolit, per kg VCM: ethylene 0.459, chlorine 0.575): 0.0068 mol of
// chlorinated by-products (as C2H4Cl2) and 0.0157 mol of ethylene burned, per mol of polymer.
// Screening recipe: one unit on its own array, feeds bought. Yield losses are in the unit's reaction.
function createPvcCase() {
  return singleUnitCase({
    id: 'pvc',
    name: 'pvc',
    unit: 'vcm-pvc',
    nodeId: 'vcm-pvc',
    kgPerDay: 1000,
    sec: 2.4,
    productSubstance: 'PVC',
    feeds: [
      { id: 'ethylene-feed', port: 'ethylene', substance: 'C2H4', phase: 'gas', molPerProductMol: 1.0225, margin: 1.03, preset: 'ethylene', about: 'Purchased ethylene at the ethylene screening price.' },
      { id: 'chlorine-feed', port: 'chlorine', substance: 'Cl2', phase: 'gas', molPerProductMol: 0.5068, margin: 1.03, preset: 'chlorine', about: 'Purchased chlorine at the chlorine screening price, from a chlor-alkali cell room nearby.' },
      { id: 'oxygen-feed', port: 'oxygen', substance: 'O2', phase: 'gas', molPerProductMol: 0.2971, margin: 1.05, preset: 'oxygen', about: 'Purchased oxygen at the oxygen screening price for oxychlorination.' },
    ],
    product: { port: 'pvc', sinkId: 'pvc-product', saleKey: 'pvc' },
    byproducts: [{ port: 'water', sinkId: 'oxychlorination-water' }, { port: 'carbonDioxide', sinkId: 'vent-co2' }, { port: 'chlorinatedWaste', sinkId: 'chlorinated-waste' }],
    notes: NOTES,
    evidence: EVIDENCE,
  });
}

const NOTES = 'Purchased ethylene, chlorine and oxygen → PVC at the Mejillones map point by the balanced vinyl chloride process and suspension polymerization as one unit: C₂H₄ + ½ Cl₂ + ¼ O₂ → C₂H₃Cl + ½ H₂O. Ethylene 0.459, chlorine 0.575, oxygen 0.152 kg/kg (Vinnolit licensor, per kg VCM: 0.459, 0.575, 0.139), the losses leaving as chlorinated by-products and incinerator CO₂. Energy 2.4 kWh/kg as electricity, with an electric EDC cracker that is not yet in service anywhere.';
const EVIDENCE = [
  { label: 'Westlake Vinnolit EDC/VCM process — per t VCM: ethylene 459 kg, chlorine 575 kg, oxygen 139 kg, fuel gas 2.7 GJ', url: 'https://westlakevinnolit.com/en/licensing/edc-vcm-process/' },
  { label: 'EU BREF Large Volume Organic Chemicals 2017 — Table 11.13 VCM energy; oxychlorination 220–300 °C, 0.4–0.6 MPa', url: 'https://eippcb.jrc.ec.europa.eu/sites/default/files/2019-11/JRC109279_LVOC_Bref.pdf' },
  { label: 'EU BREF Polymers 2007 — Tables 5.9, 5.10: suspension PVC thermal 2–3 GJ/t, power 0.7–1.1 GJ/t', url: 'https://eippcb.jrc.ec.europa.eu/sites/default/files/2019-11/pol_bref_0807.pdf' },
  { label: 'Hydrocarbon Processing, Nov 2025 — Ta\'ziz $1.99B EPC contract for a 1.9 Mt/y PVC complex', url: 'https://hydrocarbonprocessing.com/news/2025/11/ta-ziz-awards-199-b-epc-contract-to-build-one-of-the-world-s-largest-pvc-complexes/' },
  { label: 'S&P Global, 27 Feb 2026 — India PVC duty probe; suspension PVC cfr India price', url: 'https://www.spglobal.com/energy/en/news-research/latest-news/chemicals/022726-india-initiates-countervailing-duty-probe-into-china-origin-pvc-suspension-resin-imports' },
];

module.exports = { createPvcCase };
