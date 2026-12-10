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

test('the bed conducts by radiation between lumps, less when the lumps conduct poorly', () => {
  const p = d.params, T = 1223.15, dia = 0.011;
  const k = R.bedConductivity(p, T, dia).k;
  assert.ok(k > 0.8 && k < 1.6, String(k));
  // Bigger lumps radiate further but less than in proportion, because the lumps themselves hold heat back.
  const k2 = R.bedConductivity(p, T, 2 * dia).k;
  assert.ok(k2 > k && k2 < 2 * k);
  assert.ok(R.bedConductivity({ ...p, limeLayerWPerMK: 0.3 }, T, dia).k < k);
  assert.ok(R.bedConductivity(p, T + 100, dia).k > k);
  assert.ok(Math.abs(d.slot.atMax.bedRise - d.slot.atMax.fluxWPerM2 * (p.slotThicknessM / 2) / (2 * d.slot.atMax.bedW)) < 1e-9);
});

test('the element wire is loaded under the handbook chart, with on-off switching allowed for', () => {
  assert.ok(d.elements.surfaceLoadWPerCm2 <= 0.8 * d.elements.maxLoadWPerCm2);
  assert.ok(d.slot.atMax.shelfBackC <= d.params.maxGrooveFurnaceC);
  const ratio = d.params.coilMeanDiaMm / d.params.wireMm, pitch = d.params.coilPitchMm / d.params.wireMm;
  assert.ok(ratio >= 5 && ratio <= 8 && pitch >= 2 && pitch <= 3);
});

test('wind: the anchoring is sized against the city design gust', () => {
  const p = d.params, v = p.designWindMph * 0.44704;
  assert.ok(Math.abs(d.tents.stagnationPa - 0.5 * p.airKgPerM3 * v * v) < 1e-6);
  assert.ok(d.tents.stagnationPa <= p.moduleUpliftRatingPa);
  assert.ok(d.tents.upliftCeilingKN > d.tents.deadKN, 'dead weight alone does not hold the array');
  assert.ok(Math.abs(d.tents.upliftPerScrewKN * d.tents.screws - d.tents.upliftCeilingKN) < 1e-9);
});

test('no remaining estimate, moved across its range, breaks the design', () => {
  const rows = R.sensitivities();
  assert.ok(rows.length >= 10);
  for (const r of rows) {
    assert.ok(r.atLo.fits && r.atHi.fits, r.name);
    for (const e of [r.atLo, r.atHi]) {
      assert.ok(e.elementC < 1250, r.name);
      assert.ok(Math.abs(e.kgPerDay / d.year.limeKgPerDay - 1) < 0.1, r.name);
    }
  }
});

test('no battery on the heaters: one would add little, and the controls have their own supply', () => {
  assert.equal(d.params.batteryUnits, 0);
  assert.equal(d.batteryKWh, 0);
  assert.ok(!list.some(r => r.group === 'power' && /battery/i.test(r.item)));
  const four = R.design({ batteryUnits: 4 }), eight = R.design({ batteryUnits: 8 });
  assert.ok(four.year.limeKgPerDay > d.year.limeKgPerDay && four.year.limeKgPerDay < 1.15 * d.year.limeKgPerDay);
  assert.ok(eight.year.limeKgPerDay < 1.2 * d.year.limeKgPerDay);
  assert.ok(R.totals(four).total > 100000);
  // Each inverter feeds its own share of the circuits, within its rating.
  assert.equal(d.params.circuits % d.params.inverters, 0);
  assert.ok(d.params.circuits / d.params.inverters * d.params.circuitW <= d.params.inverterAcW);
  assert.ok(d.controls.fits);
  assert.ok(list.some(r => r.group === 'controls' && /24 V supply/.test(r.item)));
  assert.ok(list.some(r => r.group === 'controls' && /battery, 24 V/.test(r.item)));
});

test('inland sites: half the wind pressure, fewer screws, stone next door', () => {
  const rows = Object.fromEntries(R.compare().map(r => [r.key, r]));
  const coast = rows['corpus-christi'];
  assert.ok(Math.abs(coast.total - t.total) < 1e-6 && Math.abs(coast.kgPerDay - d.year.limeKgPerDay) < 1e-9);
  for (const k of ['new-braunfels', 'cleburne', 'odessa']) {
    const r = rows[k], di = R.design(R.SITE_CASES[k]);
    assert.ok(r.fits, k);
    assert.equal(r.windMph, 100);
    assert.ok(Math.abs(di.tents.stagnationPa / d.tents.stagnationPa - (100 / 140) ** 2) < 1e-9);
    assert.ok(r.screws < coast.screws && r.screwKNEach < coast.screwKNEach, k);
    assert.ok(r.arrayUsdPerKWp < coast.arrayUsdPerKWp && r.arrayUsdPerKWp > 350, k);
    assert.ok(di.array.stringVocCold < di.params.mpptMaxV, k);
  }
  assert.ok(rows.cleburne.total < coast.total && rows['new-braunfels'].total < coast.total);
  assert.ok(rows.cleburne.stoneAndHaulUsd < 0.5 * coast.stoneAndHaulUsd);
  assert.ok(rows.odessa.kgPerDay > 1.05 * coast.kgPerDay && rows.odessa.usdPerKgDay < coast.usdPerKgDay);
  // The frozen PVGIS figures reproduce the engine's own site when fetched the same way.
  const X = require('../data/pilot-rig-sites.json');
  for (const s of Object.values(X.sites)) {
    assert.equal(s.pvMonthlyPoaKWhPerM2Day.length, 12);
    assert.equal(s.airMonthlyC.length, 12);
    assert.ok(Math.abs(s.pvMonthlyKWhPerKWpDay.reduce((a, b) => a + b, 0) / 12 / s.pvKWhPerKWpDay - 1) < 0.02, s.id);
  }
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
  assert.ok(t.byStatus.opened >= 0.8 * t.subtotal, 'four fifths of the money is prices read from a page');
  assert.ok(!t.byStatus.listed, 'no price rests on a search listing');
  assert.ok(t.arrayUsdPerKWp > 350, 'the array gate is not met at retail prices');
});

test('docs/pilot-rig.md is the template filled from the design', () => {
  const tables = execFileSync(process.execPath, [path.join(__dirname, '..', 'scripts', 'pilot-rig.cjs'), '--md'], { encoding: 'utf8' });
  assert.equal(fs.readFileSync(path.join(__dirname, '..', 'docs', 'pilot-rig.md'), 'utf8'), render(tables));
});
