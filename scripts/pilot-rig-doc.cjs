// Rebuilds docs/pilot-rig.md from docs/pilot-rig.template.md and the design in scripts/pilot-rig.cjs.
// Usage: node scripts/pilot-rig.cjs --md > rig.md && node scripts/pilot-rig-doc.cjs rig.md
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const R = require('./pilot-rig.cjs');

function render(tablesMd) {
  const d = R.design(), list = R.parts(d), t = R.totals(d, list);
  const cmp = Object.fromEntries(R.compare().map(r => [r.key, r]));
  const screwUsd = list.filter(r => r.item.startsWith('Ground screw')).reduce((s, r) => s + r.usd, 0);
  const f = (v, n = 0) => v.toLocaleString('en-US', { minimumFractionDigits: n, maximumFractionDigits: n });
  const section = name => {
    const m = tablesMd.match(new RegExp('(?:^|\\n)' + name + '\\n([\\s\\S]*?)(?=\\n\\n|$)'));
    if (!m) throw new Error('no section ' + name);
    return m[1].trim();
  };
  const year = tablesMd.split('\n').filter(l => l.startsWith('year:') || l.startsWith('campaign of')).join('\n\n');
  const fill = {
    KILN: section('KILN'), ARRAY: section('ARRAY'), MONTHS: section('A DAY IN EACH MONTH'), PARTS: section('PARTS'),
    TOTALS: section('TOTALS'), YEAR: year.replace('year:', 'Over the year:').replace('campaign of', 'A campaign of'),
    KGDAY: f(d.year.limeKgPerDay), JUN: f(d.months[5].limeKg), DEC: f(d.months[11].limeKg), KWHKG: f(d.year.kWhPerKg, 2),
    SUBTOTAL: f(t.subtotal), TOTAL: f(t.total), WALLW: f(d.lining.wallW), STANDING: f(100 * d.year.standingShare),
    ARRAYKWP: f(t.arrayUsdPerKWp), CAMPAIGN: f(d.campaign.limeT),
    SENS: section('WHAT THE REMAINING ESTIMATES MOVE'),
    OPENEDPCT: f(100 * (t.byStatus.opened || 0) / t.subtotal), ESTPCT: f(100 * (t.byStatus.estimate || 0) / t.subtotal),
    PROCESS: f(d.heat.processKWhPerKg, 2), BEDK: f(d.slot.atMax.bedW, 1),
    SCREWKWP: f(screwUsd / d.array.boughtKWp), OTHERKWP: f(t.arrayUsdPerKWp - t.moduleUsdPerKWp - screwUsd / d.array.boughtKWp),
    SITES: section('THE RIG AT OTHER SITES'),
    INLANDKWP: f(cmp.cleburne.arrayUsdPerKWp), INLANDSAVE: f(cmp['corpus-christi'].total - cmp.cleburne.total),
    INLANDTOTAL: f(cmp.cleburne.total), ODESSAKG: f(cmp.odessa.kgPerDay),
    KGDAY4: f(R.design({ batteryUnits: 4 }).year.limeKgPerDay), BATT4: f(R.totals(R.design({ batteryUnits: 4 })).total - t.total), KGDAY8: f(R.design({ batteryUnits: 8 }).year.limeKgPerDay),
    RISE: f(d.slot.atMax.bedRise), LOAD: f(d.elements.surfaceLoadWPerCm2, 2), LOADMAX: f(d.elements.maxLoadWPerCm2, 2),
    LOADONOFF: f(0.8 * d.elements.maxLoadWPerCm2, 2), WIREM: f(d.elements.wirePerCircuitM),
    NIGHTWH: f(d.controls.nightWh), CONTROLSW: f(d.params.controlsW),
  };
  const template = fs.readFileSync(path.join(__dirname, '..', 'docs', 'pilot-rig.template.md'), 'utf8');
  return template.replace(/\{\{(\w+)\}\}/g, (_, k) => {
    if (!(k in fill)) throw new Error('no value for ' + k);
    return fill[k];
  }).replace('; `node scripts/pilot-rig.cjs --md > rig.md && node scripts/pilot-rig-doc.cjs rig.md` rebuilds this page from [its template](pilot-rig.template.md)', '');
}

module.exports = { render };

if (require.main === module) {
  const out = render(fs.readFileSync(process.argv[2], 'utf8'));
  fs.writeFileSync(path.join(__dirname, '..', 'docs', 'pilot-rig.md'), out);
  console.log('wrote docs/pilot-rig.md');
}
