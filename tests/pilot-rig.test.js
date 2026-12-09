// docs/pilot-rig.md: the $100k rig's design and parts list (scripts/pilot-rig.cjs).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const R = require('../scripts/pilot-rig.cjs');
const { render } = require('../scripts/pilot-rig-doc.cjs');
const { execFileSync } = require('node:child_process');

const d = R.design();
const list = R.parts(d);
const t = R.totals(d, list);

test('the strings fit the inverter and the modules bought cover the array', () => {
  assert.ok(d.array.fits);
  assert.ok(d.array.stringVocCold < d.params.mpptMaxV);
  assert.ok(d.array.mpptA <= d.params.mpptMaxUsableA);
  assert.equal(d.array.modulesOnInverters + d.array.directModules + d.array.spares, d.array.modulesBought);
  assert.ok(d.array.spares >= 0);
  // The array's DC peak is within what the inverters can pass on.
  assert.ok(d.array.kWp * 0.65 * d.params.pvToLoadEff <= d.array.acCapKW);
});

test('the kiln holds stone long enough and its elements stay under their limit', () => {
  assert.ok(d.lump.residenceH >= 1.5 * d.lump.measuredBurnH);
  assert.ok(d.lump.burnH[1] < d.lump.measuredBurnH, 'theory is the optimistic bound');
  assert.ok(d.slot.atMax.elementC < 1300);
  assert.ok(d.elements.fits);
  assert.ok(d.elements.heaterKW >= d.slot.atMax.processW / 1000 + d.lining.wallW / 1000);
  // The blanket's hot face is inside its 1,260 °C rating and the casing is touchable with gloves.
  assert.ok(d.lining.hot.interfaceC < 1260);
  assert.ok(d.lining.hot.skinC < 90);
});

test('wall loss follows the lining: conduction closes and more blanket loses less', () => {
  const p = d.params, w = R.wallFlux(p, 1200, 8);
  const kb = R.interp(p.brick.k, (1200 + w.interfaceC) / 2);
  assert.ok(Math.abs(w.q - (1200 - w.interfaceC) * kb / p.brick.thicknessM) < 1e-6 * w.q);
  assert.ok(Math.abs(w.q - (w.skinC - p.ambientC) * p.skinWPerM2K) < 1e-6 * w.q);
  assert.ok(R.wallFlux(p, 1200, 10).q < w.q);
});

test('energy closes over a day in every month', () => {
  for (const m of d.months) {
    assert.ok(m.limeKg > 0);
    const used = m.pvKWh - m.curtailedKWh;
    const process = m.limeKg * d.heat.processKWhPerKg;
    const standing = (d.lining.wallW + d.params.auxW) / 1000 * 24;
    // What the array delivered covers the process and the standing load; the rest is conversion loss.
    assert.ok(used >= process + standing, `month ${m.month}`);
    assert.ok(used <= (process + standing) / 0.8, `month ${m.month}`);
  }
  assert.ok(d.months[5].limeKg > d.months[11].limeKg);
});

test('a battery adds little: the kiln coasts and repays the heat', () => {
  const none = R.design({ batteryUnits: 0 }).year.limeKgPerDay;
  const double = R.design({ batteryUnits: 8 }).year.limeKgPerDay;
  assert.ok(none > 0.85 * d.year.limeKgPerDay);
  assert.ok(double < 1.1 * d.year.limeKgPerDay);
});

test('the parts list adds up and says where each price came from', () => {
  for (const r of list) {
    assert.ok(r.qty > 0 && r.unitUsd > 0, r.item);
    assert.ok(['opened', 'listed', 'estimate'].includes(r.status), r.item);
    if (r.status === 'opened') assert.match(r.source || '', /^https:\/\//, r.item);
  }
  const sum = list.reduce((s, r) => s + r.usd, 0);
  assert.ok(Math.abs(sum - t.subtotal) < 1e-6);
  assert.ok(t.total <= 100000, 'parts and contingency fit the stage');
  assert.ok(t.arrayUsdPerKWp > 350, 'the array gate is not met at retail prices');
});

test('docs/pilot-rig.md is the template filled from the design', () => {
  const tables = execFileSync(process.execPath, [path.join(__dirname, '..', 'scripts', 'pilot-rig.cjs'), '--md'], { encoding: 'utf8' });
  assert.equal(fs.readFileSync(path.join(__dirname, '..', 'docs', 'pilot-rig.md'), 'utf8'), render(tables));
});
