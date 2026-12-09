const test = require('node:test');
const assert = require('node:assert/strict');
const U = require('../engine/utilization.js');
const { close, rank, companyData } = require('./helpers.js');

const { pathways: PATHWAYS, sites: SITES } = companyData();
const cfg = U.mergeCfg();
const site = id => SITES.find(s => s.id === id);
const pathway = id => PATHWAYS.find(p => p.id === id);

test('day length: 12 h at the equator, long summer days at high latitude', () => {
  close(U.dayLengthHours(0, 172), 12, 1e-6);
  assert.ok(U.dayLengthHours(50, 172) > 15.5 && U.dayLengthHours(50, 172) < 16.8);
  assert.ok(U.dayLengthHours(50, 355) < 8.5);
  assert.ok(U.dayLengthHours(-50, 355) > 15.5, 'southern summer in December');
});

test('typical days reproduce the site\'s monthly and annual PVGIS energy', () => {
  const mej = site('chile-mejillones');
  const solar = U.siteSolar(mej, cfg);
  solar.months.forEach((m, i) => {
    const energy = m.profile.reduce((a, b) => a + b, 0) * (24 / m.profile.length);
    close(energy, mej.pvMonthlyKWhPerKWpDay[i], 1e-9);
  });
  close(solar.annualKWhPerKWp / 365, mej.pvKWhPerKWpDay, 0.01);
});

test('flexible block: nameplate factor = 24 h / full-load hours, and cheaper equipment means more oversizing', () => {
  const solar = U.siteSolar(site('chile-mejillones'), cfg);
  const energy = 1e9; // kWh/yr
  const pricey = U.flexDesign(solar, energy, 5e9, 1000);
  const cheap = U.flexDesign(solar, energy, 5e7, 1000);
  for (const d of [pricey, cheap]) close(d.nameplateFactor, 24 / d.fullLoadHoursPerDay, 1e-9);
  assert.ok(pricey.nameplateFactor > 1.5, 'solar-only equipment is oversized vs a 24 h basis');
  assert.ok(cheap.nameplateFactor > pricey.nameplateFactor);
  assert.ok(cheap.pvKWp < pricey.pvKWp, 'cheap equipment clips less solar, so needs less PV');
});

test('baseload block: stored through the night, never below the turndown floor', () => {
  const solar = U.siteSolar(site('chile-mejillones'), cfg);
  const store = usd => ({ ...cfg.battery, usdPerKWh: usd });
  const designs = [0.001, 100, 300, 5000].map(usd => U.baseDesign(solar, 1000, 1e6, 1000, store(usd)));
  for (const d of designs) {
    assert.ok(d.storeKWh > 10 * 1000, 'about a night of storage per kW of steady load');
    assert.ok(d.outputFactor >= cfg.baseloadMinTurndown && d.outputFactor <= 1);
  }
  // Dearer storage never buys more storage per unit of output (it buys PV instead).
  for (let i = 1; i < designs.length; i += 1) {
    assert.ok(designs[i].storeKWh / designs[i].outputFactor <= designs[i - 1].storeKWh / designs[i - 1].outputFactor + 1e-6);
  }
  // Dear equipment pushes towards full output.
  const firm = U.baseDesign(solar, 1000, 1e9, 1000, store(300));
  assert.ok(firm.outputFactor > 0.97);
  // A steady unit runs around the clock at one rate per month, never below the floor; the store
  // covers that rate through the worst month's night.
  for (const d of [...designs, firm]) {
    assert.equal(d.monthRate.length, 12);
    for (const u of d.monthRate) assert.ok(u >= cfg.baseloadMinTurndown - 1e-9 && u <= 1 + 1e-12);
  }
  assert.equal(U.baseDesign(solar, 0, 0, 1000, store(300)).outputFactor, 1);
});

test('a recipe whose energy total differs from its units\' keeps their turndown', () => {
  // The profile reconciles the units' energy to the recipe total; the energy-weighted turndown must not
  // move with it (it once did, by 1/scale: at 0.6× energy the steady units were asked for 117%).
  const p = pathway('meg');
  const unit = p.flowsheet.nodes.find(n => n.kind === 'converter').unit;
  const designUnits = { [unit]: { minTurndown: 0.7 } };
  const lean = { ...p, electricityKWhPerKg: p.electricityKWhPerKg * 0.6 };
  const a = U.operatingProfile(p, cfg, designUnits);
  const b = U.operatingProfile(lean, cfg, designUnits);
  close(b.baseKWh, 0.6 * a.baseKWh, 1e-9);
  close(a.baseMinTurndown, 0.7, 1e-9);
  close(b.baseMinTurndown, 0.7, 1e-9);
});

test('plant designs: cheap stacks follow the sun, dear ones run on batteries; kilns are firmed on heat storage where the brick reaches', () => {
  const mej = site('chile-mejillones');
  // stackScale: the electrolyzer's price as a share of the recipe's ($1,500/kW).
  const design = (id, costs = {}, stackScale = 1) => {
    const p = pathway(id);
    const k24 = {};
    for (const [cls, v] of Object.entries(p.capexByTechUsdPerKgDay)) if (cls !== 'storage') k24[cls] = v * 1e5 * (cls === 'electrolyzer' ? stackScale : 1);
    return U.designPlant(U.operatingProfile(p, cfg), mej, 1e5, { pvUsdPerKWp: 1000, capex24ByClass: k24, ...costs }, cfg);
  };
  // Stacks at ~$900/kW: oversizing them to follow the sun beats storing a night's power in batteries.
  const h2 = design('green-hydrogen', {}, 0.6);
  assert.equal(h2.strategy, 'sun-following');
  assert.equal(h2.outputFactor, 1);
  assert.ok(h2.flexFullLoadHoursPerDay > 5 && h2.flexFullLoadHoursPerDay < 12);
  assert.equal(h2.batteryKWh, 0);
  // At $1,500/kW, batteries at 2025 prices ($125 per usable kWh) firm them more cheaply; at $350/kWh they did not.
  assert.equal(design('green-hydrogen').strategy, 'firmed');
  assert.equal(design('green-hydrogen', { batteryUsdPerKWh: 350 }).strategy, 'sun-following');
  // Haber-Bosch runs steady, so it needs batteries in any case: at 2025 prices the whole plant is firmed;
  // with $350 batteries the stacks followed the sun into an H₂ buffer.
  assert.equal(design('green-ammonia').strategy, 'firmed');
  const nh3 = design('green-ammonia', { batteryUsdPerKWh: 350 });
  assert.equal(nh3.strategy, 'sun-following');
  assert.ok(nh3.buffers.some(b => b.substance === 'H2' && b.kg > 0), 'H₂ buffered into Haber-Bosch');
  // A clinker kiln: a brick store can carry the calciner (calcination takes its heat at 900 °C), the
  // plasma-fired sintering zone and the motors need a battery. At 2025 prices the brick a 900 °C process
  // takes costs more than a battery, so the whole kiln runs on batteries; a cheap store takes the calciner.
  const cement = design('cement');
  assert.equal(cement.strategy, 'firmed');
  assert.equal(cement.heatOnBattery, true);
  assert.equal(cement.thermalKWh, 0);
  assert.ok(cement.batteryKWh > 0);
  const cheapStore = design('cement', { thermalUsdPerKWh: 10 });
  assert.equal(cheapStore.heatOnBattery, false);
  assert.ok(cheapStore.thermalKWh > 0 && cheapStore.batteryKWh > 0, 'calciner on the store, the rest on a battery');
  close(cheapStore.thermalStoreFactor, 800 / (550 / 0.9), 1e-9);
  close(cheapStore.thermalUsd, cheapStore.thermalKWh * 10 * cheapStore.thermalStoreFactor, 1e-9);
  // Urea's heat is steam: the store's full swing, no extra brick.
  assert.equal(U.operatingProfile(pathway('urea'), cfg).thermalStoreFactor, 1);
});

test('heat grade: a brick store serves a process only above its temperature', () => {
  // Lime: calcination at 900 °C. A 1,500 °C store swings (1,500 − 950) / 0.9 = 611 K, not the 800 K priced.
  const lime = U.storeFit('lime-kiln', cfg);
  assert.equal(lime.share, 1);
  close(lime.factor, 800 / (550 / 0.9), 1e-9);
  // Clinker: the calciner only. Float glass: none (current through the melt). Steam users: all of it, no penalty.
  assert.equal(U.storeFit('cement', cfg).share, 0.55);
  assert.equal(U.storeFit('cement', cfg, { storeShare: 0.5 }).share, 0.5);
  assert.deepEqual(U.storeFit('float-glass', cfg), { share: 0, factor: 1 });
  assert.deepEqual(U.storeFit('urea', cfg), { share: 0.77, factor: 1, steam: 0.77 });
  // Pellets need 1,350 °C gas and return cooling air at 1,000 °C: 500 K of swing, and no service from a
  // store that peaks below 1,350 °C.
  close(U.storeFit('pellet-plant', cfg).factor, 1.6, 1e-9);
  assert.equal(U.storeFit('pellet-plant', U.mergeCfg({ thermal: { maxC: 1300 } })).share, 0);
  // A hotter store closes the gap; a cooler one widens it.
  assert.equal(U.storeFit('lime-kiln', U.mergeCfg({ thermal: { maxC: 1800 } })).factor, 1);
  assert.ok(U.storeFit('lime-kiln', U.mergeCfg({ thermal: { maxC: 1100 } })).factor > 4);
  // The profile splits the unit's energy between the two blocks and keeps the total.
  const p = pathway('cement');
  const prof = U.operatingProfile(p, cfg);
  close(prof.baseThermalKWh / (prof.baseThermalKWh + prof.baseKWh), 0.55, 1e-9);
  close(prof.baseThermalKWh + prof.baseKWh + prof.flexKWh, p.electricityKWhPerKg + (p.heatKWhPerKg || 0), 1e-9);
  const glass = U.operatingProfile(pathway('float-glass'), cfg);
  assert.equal(glass.baseThermalKWh, 0);
});

test('steam store: molten salt carries steam-grade heat only, and the hotter heat rides brick or a battery', () => {
  // Alumina refining: 63% digestion steam, 31% calcination above 1,000 °C, the rest motors.
  const fit = U.storeFit('bayer-alumina', cfg);
  assert.equal(fit.share, 0.94);
  assert.equal(fit.steam, 0.63);
  close(fit.factor, (0.63 + 0.31 * (800 / 450)) / 0.94, 1e-9);
  // A store too cool for the calciner still carries the steam.
  assert.deepEqual(U.storeFit('bayer-alumina', U.mergeCfg({ thermal: { maxC: 1000 } })), { share: 0.63, factor: 1, steam: 0.63 });
  assert.deepEqual(U.storeFit('urea', cfg), { share: 0.77, factor: 1, steam: 0.77 });
  assert.equal(U.storeFit('lime-kiln', cfg).steam, undefined);
  const p = pathway('aluminium');
  const prof = U.operatingProfile(p, cfg);
  assert.ok(prof.baseSteamKWh > 0 && prof.baseSteamKWh < prof.baseThermalKWh);
  close(prof.baseSteamKWh / prof.baseThermalKWh, 0.63 / 0.94, 1e-9);
  // Today the salt store takes the steam and the battery the calciner; without salt the battery takes both.
  const site = SITES.find(x => x.id === 'bolivia-uyuni');
  const k24 = { process: 1e9 };
  const at = salt => U.designPlant(prof, site, 1e6, { pvUsdPerKWp: 667, capex24ByClass: k24, steamUsdPerKWh: salt }, cfg);
  const none = at(1e9);
  const salt = at(70);
  assert.equal(none.heatOnBattery, true);
  assert.equal(none.saltStoreShare, 0);
  assert.equal(salt.heatOnBattery, false);
  assert.equal(salt.saltStoreShare, 1);
  assert.equal(salt.thermalStoreFactor, 1);
  assert.ok(salt.thermalKWh > 0 && salt.batteryKWh < none.batteryKWh);
  assert.ok(salt.costPerOutput < none.costPerOutput);
  close(salt.thermalUsd, salt.thermalKWh * 70, 1e-6);
  assert.equal(salt.thermalLifeYears, cfg.steamStore.lifeYears);
});

test('sunShare: a steady unit can run one section by day only', () => {
  const p = pathway('cement');
  const steady = U.operatingProfile(p, cfg);
  assert.equal(steady.hasFlex, false);
  assert.equal(steady.flexCapexShare.cement, 0);
  const prof = U.operatingProfile(p, cfg, { cement: { thermal: true, storeShare: 0, sunShare: { energy: 0.4, capex: 0.25 } } });
  const total = p.electricityKWhPerKg + (p.heatKWhPerKg || 0);
  assert.equal(prof.hasFlex, true);
  close(prof.flexKWh, 0.4 * p.electricityKWhPerKg, 1e-9);
  close(prof.flexKWh + prof.baseKWh + prof.baseThermalKWh, total, 1e-9);
  assert.equal(prof.flexCapexShare.cement, 0.25);
  assert.equal(prof.modes.cement, 'base');
  // Shares outside 0–1 are clamped.
  const wild = U.operatingProfile(p, cfg, { cement: { sunShare: { energy: 2, capex: -1 } } });
  close(wild.flexKWh, p.electricityKWhPerKg, 1e-9);
  assert.equal(wild.flexCapexShare.cement, 0);
});

const bestYear0 = (id, config = {}) => rank(config).find(r => r.pathwayId === id);

test('validation: solar-only green H₂ and NH₃ costs land in published bands at 2027 costs', () => {
  // IEA Global Hydrogen Review 2024: renewable (solar PV) electrolytic H₂ roughly $4–9/kg today.
  const h2 = bestYear0('green-hydrogen');
  assert.ok(h2.lcopUsdPerKg > 4 && h2.lcopUsdPerKg < 9, `green H₂ $${h2.lcopUsdPerKg.toFixed(2)}/kg`);
  // IRENA Innovation Outlook: Renewable Ammonia (2022): ~$720–1,400/t, widened 25% each way here
  // (a screening cost on solar alone, at the company's $667/kWp PV).
  const nh3 = bestYear0('green-ammonia');
  assert.ok(nh3.lcopUsdPerKg > 0.54 && nh3.lcopUsdPerKg < 1.75, `green NH₃ $${nh3.lcopUsdPerKg.toFixed(2)}/kg`);
});

test('utilization raises solar-only costs versus the old 24 h costing, and is reported per plant', () => {
  for (const id of ['green-hydrogen', 'green-ammonia', 'cement', 'silicon']) {
    const on = bestYear0(id);
    const off = bestYear0(id, { utilization: { enabled: false } });
    assert.ok(on.grossCostUsdPerKg > off.grossCostUsdPerKg, id);
    assert.ok(on.utilization && on.utilization.outputFactor <= 1 && on.utilization.outputFactor > 0.5, id);
    assert.ok(on.annualKg <= on.sizeKgPerDay * 365 + 1e-6, id);
    assert.equal(off.utilization, null);
  }
});

test('recipes without a flowsheet keep the 24 h costing', () => {
  const legacy = { ...pathway('cement'), id: 'legacy', flowsheet: undefined };
  assert.equal(U.operatingProfile(legacy, cfg), null);
});

test('weather replay: a design replayed through its own typical days reaches its output without trips', () => {
  const mej = site('chile-mejillones');
  const solar = U.siteSolar(mej, cfg);
  // One year of hourly kW/kWp built from the design's 12 typical half-hourly days.
  const g = [];
  const month = [];
  solar.months.forEach((m, mi) => {
    for (let d = 0; d < m.days; d += 1) {
      for (let h = 0; h < 24; h += 1) {
        g.push((m.profile[2 * h] + m.profile[2 * h + 1]) / 2);
        month.push(mi);
      }
    }
  });
  for (const id of ['cement', 'green-ammonia', 'green-hydrogen']) {
    const p = pathway(id);
    const prof = U.operatingProfile(p, cfg);
    const d = U.designPlant(prof, mej, 1e5, { pvUsdPerKWp: 667, capex24ByClass: { process: 1e8, electrolyzer: 5e7, desal: 1e6 } }, cfg);
    const r = U.replayWeather(d.blocks, Float64Array.from(g), Uint8Array.from(month));
    assert.ok(Math.abs(r.outputFactor - d.outputFactor) < 0.03, `${id}: replay ${r.outputFactor} vs design ${d.outputFactor}`);
    assert.ok(r.tripDayShare < 0.02, `${id}: trips on ${r.tripDayShare} of typical days`);
  }
});
