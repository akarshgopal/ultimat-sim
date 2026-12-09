// Rebuilds docs/pilot-rig.md from docs/pilot-rig.template.md and the design in scripts/pilot-rig.cjs.
// Usage: node scripts/pilot-rig.cjs --md > rig.md && node scripts/pilot-rig-doc.cjs rig.md
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const R = require('./pilot-rig.cjs');

function render(tablesMd) {
  const d = R.design(), t = R.totals(d);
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
    ARRAYKWP: f(t.arrayUsdPerKWp), RESTKWP: f(t.arrayUsdPerKWp - t.moduleUsdPerKWp), CAMPAIGN: f(d.campaign.limeT),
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
