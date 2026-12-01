#!/usr/bin/env node
// PVGIS data the solar-array design needs beside each site's frozen PVcalc file (data/pvgis-*.json):
//   • the frozen fixed mounting must face the equator. A file whose array faces the pole (aspect 0 in
//     the southern hemisphere, 180 in the northern) is fetched again with the aspect corrected;
//   • the same site on an ideal horizontal north-south single-axis tracker (PVcalc inclined_axis,
//     axis slope 0), stored in the file as outputs.monthly.inclined_axis / outputs.totals.inclined_axis.
//     A reference for the geometry model's tracker (engine/utilization.js), site by site;
//   • data/pvgis-mount-check.json: six sites on five mountings, the check of the geometry model
//     (tests/array-geometry.test.js).
//
//   node scripts/build-pvgis-mounts.mjs           # fetch what is missing or wrong, write
//   node scripts/build-pvgis-mounts.mjs --check   # exit 1 if a file faces the pole or lacks its tracker
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(ROOT, 'data');
const API = 'https://re.jrc.ec.europa.eu/api/v5_3/PVcalc';
const TODAY = new Date().toISOString().slice(0, 10);
const files = fs.readdirSync(DATA).filter(f => /^pvgis-.*\.json$/.test(f) && f !== 'pvgis-mount-check.json').sort();

// PVGIS aspect: 0 = south, 90 = west, ±180 = north.
const facesPole = (lat, aspect) => (lat >= 0 ? Math.abs(aspect) > 90 : Math.abs(aspect) < 90);

async function get(params, tries = 4) {
  const url = `${API}?${new URLSearchParams(params)}`;
  for (let i = 0; ; i += 1) {
    try {
      const res = await fetch(url);
      if (res.ok) return { url, json: await res.json() };
      if (i >= tries - 1) throw new Error(`${res.status} ${url}`);
    } catch (e) {
      if (i >= tries - 1) throw e;
    }
    await new Promise(r => setTimeout(r, 2000 * (i + 1)));
  }
}

const check = process.argv.includes('--check');
const problems = [];
for (const file of files) {
  const p = path.join(DATA, file);
  const d = JSON.parse(fs.readFileSync(p, 'utf8'));
  const { latitude, longitude } = d.inputs.location;
  const fixed = d.inputs.mounting_system.fixed;
  const wrong = facesPole(latitude, fixed.azimuth.value);
  const hasTracker = d.outputs.monthly.inclined_axis?.length === 12;
  if (check) {
    if (wrong) problems.push(`${file}: the frozen array faces the pole (aspect ${fixed.azimuth.value} at latitude ${latitude})`);
    if (!hasTracker) problems.push(`${file}: no tracker yield`);
    continue;
  }
  if (!wrong && hasTracker) continue;
  const aspect = wrong ? (latitude >= 0 ? 0 : 180) : fixed.azimuth.value;
  const { url, json } = await get({
    lat: latitude, lon: longitude, peakpower: 1, loss: d.inputs.pv_module.system_loss, angle: fixed.slope.value, aspect,
    raddatabase: d.inputs.meteo_data.radiation_db, inclined_axis: 1, inclinedaxisangle: 0, outputformat: 'json',
  });
  if (wrong) {
    const before = d.outputs.totals.fixed.E_y;
    d.inputs = { ...json.inputs, mounting_system: { fixed: json.inputs.mounting_system.fixed } };
    d.outputs.monthly.fixed = json.outputs.monthly.fixed;
    d.outputs.totals.fixed = json.outputs.totals.fixed;
    d.meta.retrieved = TODAY;
    if (d.meta.query) d.meta.query.aspect = aspect;
    d.meta.url = url.replace(/&inclined_axis=1&inclinedaxisangle=0/, '');
    d.meta.notes = `${d.meta.notes || ''} Refetched ${TODAY} facing the equator (aspect ${aspect}): the earlier file had the array facing the pole (E_y ${before} → ${json.outputs.totals.fixed.E_y} kWh/kWp).`.trim();
    console.log(`${file}: faced the pole; E_y ${before} → ${json.outputs.totals.fixed.E_y}`);
  }
  d.outputs.monthly.inclined_axis = json.outputs.monthly.inclined_axis;
  d.outputs.totals.inclined_axis = json.outputs.totals.inclined_axis;
  d.meta.tracker = { retrieved: TODAY, note: 'PVcalc inclined_axis=1, inclinedaxisangle=0: ideal horizontal north-south single-axis tracker, no backtracking, same radiation database and system loss as the fixed mounting.' };
  fs.writeFileSync(p, JSON.stringify(d));
  await new Promise(r => setTimeout(r, 400));
}
if (check) {
  if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
  console.log(`${files.length} frozen PVGIS files face the equator and carry their tracker yield`);
  process.exit(0);
}

// The geometry check set: six sites, PVGIS-ERA5, 14% loss, free-standing unless noted.
const CHECK = path.join(DATA, 'pvgis-mount-check.json');
if (!fs.existsSync(CHECK) || process.argv.includes('--refresh-check')) {
  const SITES = { dakhla: [23.714, -15.937], mejillones: [-23.1, -70.45], almeria: [36.834, -2.4], assab: [13.01, 42.74], saltlake: [41.15, -112.5], kwinana: [-32.232, 115.77] };
  const out = { source: `PVGIS v5.3 PVcalc (PVGIS-ERA5 2005–2023, c-Si, 14% system loss), retrieved ${TODAY}`, sites: {} };
  for (const [id, [lat, lon]] of Object.entries(SITES)) {
    const base = { lat, lon, peakpower: 1, loss: 14, raddatabase: 'PVGIS-ERA5', outputformat: 'json' };
    const eq = lat >= 0 ? 0 : 180;
    const runs = {
      fixed20: { angle: 20, aspect: eq, inclined_axis: 1, inclinedaxisangle: 0 },
      flat: { angle: 0, aspect: 0 },
      east10: { angle: 10, aspect: -90 },
      west10: { angle: 10, aspect: 90 },
      flatInsulated: { angle: 0, aspect: 0, mountingplace: 'building' },
    };
    const mounts = {};
    for (const [name, q] of Object.entries(runs)) {
      const { json } = await get({ ...base, ...q });
      const pick = k => ({ E_d: json.outputs.monthly[k].map(r => r.E_d), H_d: json.outputs.monthly[k].map(r => r['H(i)_d']), E_y: json.outputs.totals[k].E_y });
      mounts[name] = pick('fixed');
      if (name === 'fixed20') mounts.tracker = pick('inclined_axis');
      await new Promise(r => setTimeout(r, 400));
    }
    out.sites[id] = { latitude: lat, longitude: lon, mounts };
    console.log(`check set: ${id}`);
  }
  fs.writeFileSync(CHECK, JSON.stringify(out) + '\n');
}
console.log('done');
