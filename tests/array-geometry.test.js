// The array geometry model (engine/utilization.js arrayMonths) against PVGIS itself: six sites from 13°
// to 41° latitude, both hemispheres, each on five mountings (data/pvgis-mount-check.json, fetched by
// scripts/build-pvgis-mounts.mjs). The model is given only the fixed 20° mounting's monthly yield and
// in-plane irradiation, as a site row has them.
const test = require('node:test');
const assert = require('node:assert/strict');
const U = require('../engine/utilization.js');
const CHECK = require('../data/pvgis-mount-check.json');
const { SITES } = require('../data/sites.js');

const siteOf = (id, s) => ({
  id, latitude: s.latitude, pvKWhPerKWpDay: s.mounts.fixed20.E_y / 365, pvMonthlyKWhPerKWpDay: s.mounts.fixed20.E_d,
  pvMonthlyPoaKWhPerM2Day: s.mounts.fixed20.H_d, pvTiltDeg: 20, pvAzimuthDeg: s.latitude < 0 ? 180 : 0,
});
const annual = (site, array) => U.arrayMonths(site, array).reduce((t, m) => t + m.days * m.energy, 0);
// The frozen data's own optics and thermals, so only the geometry differs.
const PVGIS = { tempCoeffPerK: -0.0035, thermalKPerKWm2: 25 };

test('the frozen mounting reproduces the frozen yield, month by month', () => {
  for (const [id, s] of Object.entries(CHECK.sites)) {
    U.arrayMonths(siteOf(id, s), { ...PVGIS, mount: 'fixed', tiltDeg: 20 }).forEach((m, i) => {
      assert.ok(Math.abs(m.energy / s.mounts.fixed20.E_d[i] - 1) < 1e-6, `${id} month ${i + 1}`);
    });
  }
});

test('flat, east-west and tracked arrays match PVGIS: within 2% a year, an ideal tracker within 3.5%', () => {
  for (const [id, s] of Object.entries(CHECK.sites)) {
    const site = siteOf(id, s);
    const cases = [
      ['flat', { mount: 'flat' }, s.mounts.flat.E_y, 0.02],
      ['east-west 10°', { mount: 'east-west', tiltDeg: 10 }, (s.mounts.east10.E_y + s.mounts.west10.E_y) / 2, 0.02],
      ['flat, rear insulated', { mount: 'flat', thermalKPerKWm2: 37 }, s.mounts.flatInsulated.E_y, 0.02],
      // PVGIS's tracker is isolated: no backtracking, no rotation limit.
      ['tracker', { mount: 'tracker', gcr: 1e-3, maxAngleDeg: 90 }, s.mounts.tracker.E_y, 0.035],
    ];
    for (const [name, array, pvgis, tol] of cases) {
      const err = annual(site, { ...PVGIS, ...array }) / pvgis - 1;
      assert.ok(Math.abs(err) < tol, `${id} ${name}: ${(err * 100).toFixed(1)}%`);
    }
  }
});

test('geometry behaves: a tracker flattens the day, backtracking and losses cost yield, hemispheres mirror', () => {
  const site = siteOf('dakhla', CHECK.sites.dakhla);
  const peak = array => Math.max(...U.arrayMonths(site, array)[5].profile);
  const energy = array => U.arrayMonths(site, array)[5].energy;
  const fixed = { mount: 'fixed', tiltDeg: 20 };
  const tracker = { mount: 'tracker', gcr: 0.33 };
  assert.ok(energy(tracker) / peak(tracker) > 1.15 * energy(fixed) / peak(fixed), 'more hours at the same peak');
  assert.ok(annual(site, { mount: 'tracker', gcr: 0.5 }) < annual(site, { mount: 'tracker', gcr: 0.25 }));
  assert.ok(Math.abs(annual(site, { ...fixed, lossFactor: 0.9 }) / annual(site, fixed) - 0.9) < 1e-9);
  assert.ok(annual(site, { mount: 'flat', thermalKPerKWm2: 40 }) < annual(site, { mount: 'flat', thermalKPerKWm2: 25 }));
  // The same site mirrored to the south (months shifted by six) yields the same.
  const south = { ...site, latitude: -site.latitude, pvAzimuthDeg: 180, pvMonthlyKWhPerKWpDay: site.pvMonthlyKWhPerKWpDay.map((_, i, a) => a[(i + 6) % 12]), pvMonthlyPoaKWhPerM2Day: site.pvMonthlyPoaKWhPerM2Day.map((_, i, a) => a[(i + 6) % 12]) };
  assert.ok(Math.abs(annual(south, tracker) / annual(site, tracker) - 1) < 0.01);
});

test('every site row carries its frozen mounting, facing the equator, and its in-plane irradiation', () => {
  for (const s of SITES) {
    assert.ok(s.pvTiltDeg >= 0 && s.pvTiltDeg <= 45, s.id);
    assert.equal(s.pvMonthlyPoaKWhPerM2Day.length, 12, s.id);
    const facesPole = s.latitude >= 0 ? Math.abs(s.pvAzimuthDeg) > 90 : Math.abs(s.pvAzimuthDeg) < 90;
    assert.ok(!facesPole, `${s.id}: frozen array faces the pole (aspect ${s.pvAzimuthDeg})`);
    // Performance ratio of the frozen yield: PVGIS c-Si with 14% system loss.
    const pr = s.pvMonthlyKWhPerKWpDay.reduce((a, b) => a + b, 0) / s.pvMonthlyPoaKWhPerM2Day.reduce((a, b) => a + b, 0);
    assert.ok(pr > 0.72 && pr < 0.84, `${s.id}: PR ${pr}`);
  }
});

test('without a designed array the utilization model is unchanged; with one, the site yield follows it', () => {
  const site = SITES.find(s => s.id === 'morocco-dakhla');
  assert.equal(U.siteYieldKWhPerKWpDay(site, {}), site.pvKWhPerKWpDay);
  const ew = U.siteYieldKWhPerKWpDay(site, { array: { mount: 'east-west', tiltDeg: 10 } });
  assert.ok(ew < site.pvKWhPerKWpDay && ew > 0.85 * site.pvKWhPerKWpDay);
});
