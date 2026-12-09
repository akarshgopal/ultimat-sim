// The $100k rig of docs/plan.md, designed and priced: a continuous electric lime kiln of about
// 150 kg/day and the 56 kWp array that runs it, at Corpus Christi.
//
// design() works the kiln from first principles — burn time of a lump, heat through the bed, wall
// loss through the lining, element length and loading — and runs it against the engine's own
// half-hourly solar profile for the site, month by month. parts() is the bill of materials: every
// line carries its price, where the price was read, and one of three statuses:
//   'opened'   — the seller's page or datasheet was opened and the price read off it
//   'listed'   — the price was seen in a search listing, the page itself was not opened
//   'estimate' — nobody was asked; a guess to be replaced by a quote
// Physical properties carry the same honesty in DEFAULTS: datasheet values name their datasheet.
//
// Usage: node scripts/pilot-rig.cjs            (tables)
//        node scripts/pilot-rig.cjs --md       (the tables as markdown, for docs/pilot-rig.md)
'use strict';
const A = require('../engine/designs/solar-array.js');
const U = require('../engine/utilization.js');
const { SITES } = require('../data/sites.js');

const SIGMA = 5.670374e-8;
// CaCO₃ → CaO + CO₂: 178.3 kJ/mol at 25 °C (engine/designs/electric-lime-kiln.js); CaO 56.077, CaCO₃ 100.087 g/mol.
const CALCINATION_MJ_PER_KG_CAO = 178.3 / 56.077;
const CALCINATION_J_PER_KG_STONE = 178.3e3 / 0.100087;

const DEFAULTS = Object.freeze({
  siteId: 'texas-corpus-christi',
  // ---- array. Module: SolarSpace SS8-72HD-580-N datasheet (opened).
  moduleW: 580, moduleVoc: 51.48, moduleVmp: 42.59, moduleImp: 13.62, vocTempCoeffPerK: -0.0026,
  moduleLengthM: 2.278, moduleWidthM: 1.134, moduleKg: 31.2, modulesPerPallet: 36,
  pallets: 3, modulesPerString: 8, stringsPerMppt: 2, inverters: 3,
  directModules: 8, // a string wired straight to a heater bank with no inverter: the array design's DC bus, tested small
  coldestCellC: -5, // record-cold morning for the Voc check (estimate)
  // Inverter: EG4 12000XP spec sheet (opened).
  mpptPerInverter: 2, mpptMaxUsableA: 35, mpptMaxV: 480, mpptOperatingV: [120, 385], mpptMaxW: 12000,
  inverterAcW: 12000, pvToLoadEff: 0.935, pvToBatteryEff: 0.928, batteryToLoadEff: 0.902,
  // Battery: Eco-Worthy 48 V 100 Ah rack unit (opened).
  batteryUnits: 4, batteryUnitKWh: 5.12, batteryUsableFrac: 0.9, // usable share is an estimate
  // ---- tent structure: purlin from the Steel and Pipes listing (opened): 16 ga 4 × 2.5 in, 25 ft, 25.17 kg
  purlinLengthM: 7.62, purlinKg: 25.17, purlinLinesPerSlope: 2, legSpacingM: 2.3, meanLegM: 0.45, moduleGapM: 0.02,
  tiltDeg: 10,
  // ---- stone and lime
  caoFraction: 0.95, stoneKgPerKg: 1.7455, co2KgPerKg: 0.7455, // as the full-size design
  lumpMm: [10, 20], // the slot is five top-size lumps thick, so the bed does not bridge (rule of thumb, an estimate)
  stoneSolidKgPerM3: 2700, // estimate (dense limestone)
  bedVoidage: 0.42, // estimate (crushed, screened stone)
  // ---- burn time. Front temperature in 1 atm CO₂ ~900 °C (textbook equilibrium, the figure the full-size
  // design uses; not re-opened). Lime-layer conductivity 0.3–0.85 W/mK (Sandaka & Specht, record opened).
  frontC: 900, bedC: 1050, limeLayerWPerMK: 0.6,
  lumpEmissivity: 0.8, // estimate
  // Measured: 30 mm lumps ~98% burnt after 2 h at 1000 °C in a lab furnace in air (Mirzaei et al. 2022, opened);
  // the rig's stone is smaller.
  measuredBurnH: 2, residenceH: 3,
  // ---- the slot: a bed between two heated walls
  slotThicknessM: 0.10, slotWidthM: 0.61, hotHeightM: 0.914, // each wall: three 12 × 24 in SiC shelves laid flat, stacked
  preheatHeightM: 0.6, coolHeightM: 0.6,
  bedWPerMK: 3, // estimate. Radiation between lumps: 4σT³·d·ε ≈ 6 W/mK for 15 mm lumps at 1050 °C; halved.
  shelfThicknessM: 0.019, shelfWPerMK: 15, // conductivity an estimate
  elementGapM: 0.05,
  radiationExchange: 0.7, // element row to shelf, effective emissivity (estimate)
  // ---- lining. Conductivity tables from the makers' datasheets (opened): Morgan K-23 brick (ASTM C182),
  // Morgan Cerablanket 128 kg/m³ (ASTM C201). °C → W/mK.
  brick: Object.freeze({ thicknessM: 0.114, k: [[260, 0.13], [540, 0.17], [815, 0.2], [1100, 0.24]], kgPerM3: 513 }),
  blanket: Object.freeze({ hotLayers: 8, coldLayers: 4, layerM: 0.0254, k: [[200, 0.05], [400, 0.08], [600, 0.13], [800, 0.19], [1000, 0.27]] }),
  skinWPerM2K: 10, ambientC: 25, // still-air film (estimate)
  endZoneMeanC: 500, // mean inside face of the preheat and cooling zones (estimate)
  openingsAllowance: 0.15, // feed and discharge openings, thermocouple ports, element leads: added to wall loss (estimate)
  // ---- heat balance per kg lime, as the full-size design's, with a small rig's recovery
  limeCpKJPerKgK: 0.9, exhaustCpKJPerKgK: 1.1,
  coolerRecovery: 0.5, // share of the lime's heat the cold-side CO₂ recycle returns (estimate; the rig measures it)
  exhaustC: 300, // estimate
  // ---- elements. Kanthal A-1 handbook (opened): 1.45 Ω·mm²/m at 20 °C, 1400 °C limit in air.
  wireMm: 2.05, // 12 gauge
  resistivityOhmMm2PerM: 1.45,
  hotResistanceFactor: 1.04, // estimate (the handbook's curve was not read)
  circuitV: 240, circuits: 6, circuitW: 3400,
  maxSurfaceLoadWPerCm2: 2, // estimate: Kanthal's furnace chart is an image that could not be read
  coilMeanDiaMm: 10, coilPitchMm: 4.1, grooveSpacingM: 0.025,
  // ---- auxiliaries
  auxW: 250, // controls, recycle blower, instruments (estimate)
  // ---- campaign
  campaignDays: 240, // eight months of running
  contingency: 0.15,
});

const interp = (table, x) => {
  if (x <= table[0][0]) return table[0][1];
  for (let i = 1; i < table.length; i++) {
    if (x <= table[i][0]) {
      const [x0, y0] = table[i - 1], [x1, y1] = table[i];
      return y0 + (y1 - y0) * (x - x0) / (x1 - x0);
    }
  }
  return table[table.length - 1][1];
};

// Steady loss per m² through brick + blanket + outside film, conductivities at each layer's mean temperature.
function wallFlux(p, hotC, blanketLayers) {
  const lb = p.brick.thicknessM, lf = blanketLayers * p.blanket.layerM;
  let mid = hotC * 0.7, skin = 80, q = 0;
  for (let i = 0; i < 60; i++) {
    const kb = interp(p.brick.k, (hotC + mid) / 2), kf = interp(p.blanket.k, (mid + skin) / 2);
    q = (hotC - p.ambientC) / (lb / kb + lf / kf + 1 / p.skinWPerM2K);
    mid = hotC - q * lb / kb;
    skin = p.ambientC + q / p.skinWPerM2K;
  }
  return { q, interfaceC: mid, skinC: skin, thicknessM: lb + lf };
}

function design(overrides = {}) {
  const p = { ...DEFAULTS, ...overrides };

  // ---------------------------------------------------------------- array
  const modulesBought = p.pallets * p.modulesPerPallet;
  const strings = p.inverters * p.mpptPerInverter * p.stringsPerMppt;
  const modulesOnInverters = strings * p.modulesPerString;
  const kWp = modulesOnInverters * p.moduleW / 1000;
  const stringVocCold = p.modulesPerString * p.moduleVoc * (1 + p.vocTempCoeffPerK * (p.coldestCellC - 25));
  const stringVmp = p.modulesPerString * p.moduleVmp;
  const stringVmpHot = stringVmp * (1 + p.vocTempCoeffPerK * (65 - 25)); // Vmp taken to move as Voc (estimate)
  const mpptA = p.stringsPerMppt * p.moduleImp;
  const mpptW = p.stringsPerMppt * p.modulesPerString * p.moduleW;
  const acCapKW = p.inverters * p.inverterAcW / 1000;
  const array = {
    modulesBought, strings, modulesOnInverters, kWp,
    directModules: p.directModules, directKWp: p.directModules * p.moduleW / 1000,
    spares: modulesBought - modulesOnInverters - p.directModules,
    boughtKWp: modulesBought * p.moduleW / 1000,
    stringVocCold, stringVmp, stringVmpHot, mpptA, mpptW, acCapKW,
    fits: stringVocCold <= p.mpptMaxV && stringVmp <= p.mpptOperatingV[1] && stringVmpHot >= p.mpptOperatingV[0]
      && mpptA <= p.mpptMaxUsableA && mpptW <= p.mpptMaxW && modulesBought >= modulesOnInverters + p.directModules,
  };
  // Tents: modules stand long side up the slope; two purlin lines under each slope run the length of the row.
  const tentModules = modulesOnInverters + p.directModules;
  const perSlope = tentModules / 2, rows = 2, perSlopeRow = perSlope / rows;
  const rowLengthM = perSlopeRow * (p.moduleWidthM + p.moduleGapM);
  const purlinLineM = rows * 2 * p.purlinLinesPerSlope * rowLengthM;
  const legs = rows * 2 * p.purlinLinesPerSlope * (Math.ceil(rowLengthM / p.legSpacingM) + 1);
  const purlins = Math.ceil(purlinLineM / p.purlinLengthM) + Math.ceil(legs * p.meanLegM / p.purlinLengthM);
  const moduleAreaM2 = tentModules * p.moduleLengthM * p.moduleWidthM;
  const steelKg = purlins * p.purlinKg;
  const tiltRad = p.tiltDeg * Math.PI / 180;
  const tents = {
    tentModules, rows, rowLengthM, rowWidthM: 2 * p.moduleLengthM * Math.cos(tiltRad),
    ridgeRiseM: p.moduleLengthM * Math.sin(tiltRad), purlinLineM, legs, purlins, steelKg, moduleAreaM2,
    steelKgPerM2: steelKg / moduleAreaM2,
    groundM2: rows * rowLengthM * (2 * p.moduleLengthM * Math.cos(tiltRad) + 1.0), // 1 m walkway per row
  };

  // ---------------------------------------------------------------- one lump
  // Shrinking core with heat as the only resistance (Cheng & Specht: above 950 °C and 20 mm, heat transfer
  // and conduction through the lime layer control): t = ρΔh/(T_bed − T_front) · [R/(3α) + R²/(6λ)].
  const bedK = p.bedC + 273.15;
  const alpha = 4 * SIGMA * p.lumpEmissivity * bedK ** 3; // radiation among lumps; gas convection ignored
  const burnH = mm => {
    const R = mm / 2000;
    return p.stoneSolidKgPerM3 * p.caoFraction * CALCINATION_J_PER_KG_STONE / (p.bedC - p.frontC)
      * (R / (3 * alpha) + R * R / (6 * p.limeLayerWPerMK)) / 3600;
  };
  const lump = { alphaWPerM2K: alpha, burnH: p.lumpMm.map(burnH), measuredBurnH: p.measuredBurnH, residenceH: p.residenceH };
  lump.marginOverTheory = p.residenceH / lump.burnH[1];
  lump.marginOverMeasured = p.residenceH / p.measuredBurnH;

  // ---------------------------------------------------------------- heat per kg lime
  const reaction = CALCINATION_MJ_PER_KG_CAO * p.caoFraction;
  const limeSensible = p.limeCpKJPerKgK * (p.bedC - p.ambientC) / 1000;
  const limeLost = (1 - p.coolerRecovery) * limeSensible;
  const exhaust = p.co2KgPerKg * p.exhaustCpKJPerKgK * (p.exhaustC - p.ambientC) / 1000;
  const processMJ = reaction + limeLost + exhaust;
  const heat = { reaction, limeSensible, limeLost, exhaust, processMJ, processKWhPerKg: processMJ / 3.6 };

  // ---------------------------------------------------------------- the slot
  const hotVolumeM3 = p.slotThicknessM * p.slotWidthM * p.hotHeightM;
  const stoneBulk = p.stoneSolidKgPerM3 * (1 - p.bedVoidage);
  const holdupStoneKg = hotVolumeM3 * stoneBulk;
  const maxLimeKgPerH = holdupStoneKg / p.residenceH / p.stoneKgPerKg;
  const heatedWallM2 = 2 * p.slotWidthM * p.hotHeightM;
  // Heat enters both faces and is taken up through the bed's thickness: face-to-centre rise q″·(b/2)/(2k).
  const atRate = limeKgPerH => {
    const processW = limeKgPerH * heat.processKWhPerKg * 1000;
    const flux = processW / heatedWallM2;
    const bedRise = flux * (p.slotThicknessM / 2) / (2 * p.bedWPerMK);
    const shelfRise = flux * p.shelfThicknessM / p.shelfWPerMK;
    const faceC = p.bedC + bedRise; // shelf face on the bed side, with the bed centre held at bedC
    const shelfBackK = faceC + shelfRise + 273.15;
    const elementC = (shelfBackK ** 4 + flux / (SIGMA * p.radiationExchange)) ** 0.25 - 273.15;
    return { limeKgPerH, processW, fluxWPerM2: flux, bedRise, faceC, elementC };
  };
  const slot = {
    hotVolumeM3, stoneBulk, holdupStoneKg, maxLimeKgPerH, heatedWallM2, atMax: atRate(maxLimeKgPerH),
    heightM: p.preheatHeightM + p.hotHeightM + p.coolHeightM,
    velocityMPerH: p.hotHeightM / p.residenceH,
  };

  // ---------------------------------------------------------------- lining and standing loss
  const hot = wallFlux(p, slot.atMax.elementC, p.blanket.hotLayers);
  const end = wallFlux(p, p.endZoneMeanC, p.blanket.coldLayers);
  const innerT = p.slotThicknessM + 2 * (p.shelfThicknessM + p.elementGapM), innerW = p.slotWidthM;
  const box = (t, w, h, lining) => {
    const inner = 2 * (t + w) * h, outer = 2 * (t + w + 4 * lining) * h;
    return { inner, outer, mean: Math.sqrt(inner * outer) };
  };
  const hotBox = box(innerT, innerW, p.hotHeightM, hot.thicknessM);
  const endBox = box(p.slotThicknessM + 2 * 0.0635, p.slotWidthM + 2 * 0.0635, p.preheatHeightM + p.coolHeightM, end.thicknessM);
  const wallW = (hot.q * hotBox.mean + end.q * endBox.mean) * (1 + p.openingsAllowance);
  const brickFaceM2 = 0.229 * 0.0635; // a 9 × 4.5 × 2.5 in brick laid 4.5 in thick
  const brickMidPerimeter = (t, w) => 2 * (t + w + 2 * p.brick.thicknessM);
  const hotBricks = brickMidPerimeter(innerT, innerW) * p.hotHeightM / (0.229 * 0.0762); // 3 in bricks in the hot zone
  const endBricks = brickMidPerimeter(p.slotThicknessM + 2 * 0.0635, p.slotWidthM + 2 * 0.0635) * (p.preheatHeightM + p.coolHeightM) / brickFaceM2;
  const hardBricks = 2 * (p.slotThicknessM + p.slotWidthM) * (p.preheatHeightM + p.coolHeightM) / (0.229 * 0.114)
    + 2 * p.slotThicknessM * p.hotHeightM / (0.229 * 0.114);
  const blanketM2 = hotBox.outer * p.blanket.hotLayers + endBox.outer * p.blanket.coldLayers;
  const brickKg = (hotBricks * 0.229 * 0.114 * 0.0762 + endBricks * 0.229 * 0.114 * 0.0635) * p.brick.kgPerM3;
  const warmUpKWh = (brickKg * 1.0 * (slot.atMax.elementC + hot.interfaceC) / 2 + holdupStoneKg * 1.0 * p.bedC) / 3600;
  const lining = {
    hot, end, hotBox, endBox, wallW, hotBricks, endBricks, hardBricks, blanketM2, brickKg, warmUpKWh,
    outerM: [innerT + 2 * hot.thicknessM, innerW + 2 * hot.thicknessM, slot.heightM],
  };

  // ---------------------------------------------------------------- elements
  const ohmPerM = p.resistivityOhmMm2PerM / (Math.PI / 4 * p.wireMm ** 2) * p.hotResistanceFactor;
  const cm2PerM = Math.PI * p.wireMm / 10 * 100;
  const circuitOhm = p.circuitV ** 2 / p.circuitW;
  const wirePerCircuitM = circuitOhm / ohmPerM;
  const wireM = wirePerCircuitM * p.circuits;
  const coilMPerWireM = p.coilPitchMm / (Math.PI * p.coilMeanDiaMm);
  const elements = {
    ohmPerM, circuitOhm, wirePerCircuitM, wireM, wireFt: wireM / 0.3048,
    circuitA: p.circuitW / p.circuitV, heaterKW: p.circuits * p.circuitW / 1000,
    surfaceLoadWPerCm2: p.circuitW / (wirePerCircuitM * cm2PerM),
    coilM: wireM * coilMPerWireM, grooveM: 2 * Math.floor(p.hotHeightM / p.grooveSpacingM) * p.slotWidthM,
  };
  elements.fits = elements.coilM <= elements.grooveM && elements.surfaceLoadWPerCm2 <= p.maxSurfaceLoadWPerCm2;

  // ---------------------------------------------------------------- a day in each month
  // Half-hour steps on the engine's profile for the site. Each step the array's AC first carries the
  // auxiliaries and the standing loss (and repays any heat the kiln lost while unpowered), then burns
  // stone up to the slot's rate and the heaters' rating; what is left charges the battery; the rest is
  // curtailed. At night the battery carries the standing loss until it is empty, after which the kiln
  // coasts and the loss becomes heat owed in the morning. (A cooling kiln loses less than a hot one, so
  // charging the full loss is the pessimistic side.)
  const site = SITES.find(s => s.id === p.siteId);
  const solar = U.siteSolar(site, U.mergeCfg({ array: A.pvOverride(A.PRESETS['lean-2026'].params).array }));
  const batteryKWh = p.batteryUnits * p.batteryUnitKWh * p.batteryUsableFrac;
  const wallKW = wallW / 1000, auxKW = p.auxW / 1000, dt = 0.5;
  const months = solar.months.map((m, i) => {
    const profile = Object.values(m.profile);
    let soc = batteryKWh / 2, debt = 0, out;
    for (let day = 0; day < 6; day++) {
      out = { pvKWh: 0, limeKg: 0, burnH: 0, curtailedKWh: 0, coastH: 0, batteryOutKWh: 0, peakHeaterKW: 0 };
      for (const f of profile) {
        const dc = f * kWp;
        let ac = Math.min(dc * p.pvToLoadEff, acCapKW);
        out.pvKWh += dc * dt;
        let need = auxKW + wallKW; // standing load
        const direct = Math.min(ac, need);
        ac -= direct; need -= direct;
        if (need > 0) { // night or weak sun: battery, then coast
          const fromBattery = Math.min(need, soc * p.batteryToLoadEff / dt);
          soc -= fromBattery * dt / p.batteryToLoadEff;
          out.batteryOutKWh += fromBattery * dt;
          need -= fromBattery;
          if (need > 1e-9) { debt += need * dt; out.coastH += dt; }
        }
        const heaterRoom = Math.max(0, elements.heaterKW - wallKW);
        const repay = Math.min(ac, debt / dt, heaterRoom);
        ac -= repay; debt -= repay * dt;
        const burnKW = debt > 1e-9 ? 0 : Math.min(ac, heaterRoom - repay, maxLimeKgPerH * heat.processKWhPerKg);
        ac -= burnKW;
        out.limeKg += burnKW / heat.processKWhPerKg * dt;
        if (burnKW > 0.25 * maxLimeKgPerH * heat.processKWhPerKg) out.burnH += dt;
        out.peakHeaterKW = Math.max(out.peakHeaterKW, wallKW + repay + burnKW);
        // spare AC is spare DC: charge at the PV-to-battery efficiency
        const spareDc = ac / p.pvToLoadEff;
        const charge = Math.min(spareDc * p.pvToBatteryEff, (batteryKWh - soc) / dt);
        soc += charge * dt;
        out.curtailedKWh += (spareDc - charge / p.pvToBatteryEff) * dt;
      }
    }
    return { month: i, days: m.days, kWhPerKWpDay: m.energy, ...out, kWhPerKg: out.limeKg > 0 ? (out.pvKWh - out.curtailedKWh) / out.limeKg : Infinity };
  });
  const yearDays = months.reduce((s, m) => s + m.days, 0);
  const year = {
    limeKg: months.reduce((s, m) => s + m.limeKg * m.days, 0),
    pvKWh: months.reduce((s, m) => s + m.pvKWh * m.days, 0),
    curtailedKWh: months.reduce((s, m) => s + m.curtailedKWh * m.days, 0),
  };
  year.limeKgPerDay = year.limeKg / yearDays;
  year.kWhPerKg = (year.pvKWh - year.curtailedKWh) / year.limeKg;
  year.standingShare = wallKW * 24 * yearDays / (year.pvKWh - year.curtailedKWh);
  const campaign = { days: p.campaignDays, limeT: year.limeKgPerDay * p.campaignDays / 1000 };
  campaign.stoneT = campaign.limeT * p.stoneKgPerKg;

  return { params: p, array, tents, lump, heat, slot, lining, elements, batteryKWh, months, year, campaign, atRate };
}

// ---------------------------------------------------------------- bill of materials
const SRC = Object.freeze({
  module: 'https://a1solarstore.com/solarspace-580w-solar-panel-144-cell-bifacial-ss8-72hd-580n-wholesale-36-panels-per-pallet.html',
  inverter: 'https://signaturesolar.com/eg4-12000xp-off-grid-inverter-v2-xzfe/',
  inverterSpec: 'https://eg4electronics.com/wp-content/uploads/2024/10/EG4-12000XP-Spec-Sheet.pdf',
  battery: 'https://www.eco-worthy.com/products/eco-worthy-51-2v-100ah-lifepo4-lithium-battery-5-12kwh-capacity-server-rack-battery',
  purlin: 'https://store.steelandpipes.com/products/galvanized-purlin-9',
  strut: 'https://www.elliottelectric.com/P/Item/TAB/A120010PG/',
  wire: 'https://www.sheffield-pottery.com/products/12-gauge-kanthal-a1-resistance-heating-wire',
  shelf: 'https://www.sheffield-pottery.com/products/silicon-carbide-kiln-shelf-12-x-24-x3-4-ssfrc4128122434',
  g26: 'https://www.sheffield-pottery.com/products/nc263a1-g-26-softbrick-arch-3-1-nc263',
  g23: 'https://www.sheffield-pottery.com/products/nc23-g23-softbrick-firebrick',
  hard: 'https://www.sheffield-pottery.com/products/super-duty-firebricks',
  castable: 'https://www.sheffield-pottery.com/products/loucast-3000-castable-mortar-lvclc',
  thermocouple: 'https://www.sheffield-pottery.com/products/cone-art-kilns-replacement-thermocouple-8-type-k-tucthermo8',
  co2: 'https://www.co2meter.com/products/explorir-100-pct-co2-sensor',
});

function parts(d = design()) {
  const p = d.params, up = (x, step = 1) => Math.ceil(x / step) * step;
  const row = (group, item, qty, unit, unitUsd, status, source, note) =>
    ({ group, item, qty, unit, unitUsd, usd: qty * unitUsd, status, source: source || null, note: note || '' });
  const O = 'opened', L = 'listed', E = 'estimate';
  const pvWireFt = up(d.array.strings * 2 * 25 / 0.3048 + 300, 500);
  return [
    // ---- array
    row('array', 'SolarSpace 580 W TOPCon bifacial module, pallet of 36', p.pallets, 'pallet', 5612.40, O, SRC.module, '$155.90 a module, $0.27/W'),
    row('array', 'Pallet freight to site', p.pallets, 'pallet', 500, E),
    row('array', 'Galvanized C purlin, 16 ga 4 × 2.5 in × 25 ft (tent rails and legs)', d.tents.purlins, 'piece', 73.75, O, SRC.purlin, '$2.93/kg; the seller is in Puerto Rico, a Texas yard has to be quoted'),
    row('array', 'Steel freight', 1, 'lot', 600, E),
    row('array', 'Module clamps and bolts, four per module', d.tents.tentModules * 4, 'piece', 2.5, E),
    row('array', 'Footings: concrete blocks or earth anchors', d.tents.legs, 'piece', 12, E, null, 'anchoring must be checked for a coastal wind zone'),
    row('array', 'PV wire, 10 AWG 2 kV, 500 ft spool', pvWireFt / 500, 'spool', 381, L, null, 'listings $315–381'),
    row('array', 'Connectors, string fuses, disconnects, combiner, grounding', 1, 'lot', 1500, E),
    row('array', 'Irradiance sensor, module temperature probes, logger', 1, 'lot', 1200, E, null, 'the soiling and panel-temperature gate'),
    // ---- power
    row('power', 'EG4 12000XP inverter, 12 kW, two trackers', p.inverters, 'unit', 1899.99, O, SRC.inverter, 'backordered when read; $2,589 at another seller'),
    row('power', 'Eco-Worthy 48 V 100 Ah rack battery, 5.12 kWh', p.batteryUnits, 'unit', 890, O, SRC.battery),
    row('power', 'Battery rack, busbars, cables, breaker', 1, 'lot', 700, E),
    row('power', 'Load centre, breakers, contactors, cable to the kiln', 1, 'lot', 1800, E),
    row('power', 'Equipment shed or container for inverters and batteries', 1, 'lot', 2500, E, null, 'the inverter is rated for indoor use, 0–45 °C'),
    row('power', 'DC contactor and heater bank for the no-inverter string', 1, 'lot', 600, E),
    // ---- kiln
    row('kiln', 'Kanthal A-1 wire, 12 gauge', up(d.elements.wireFt * 1.1, 10), 'ft', 4.15, O, SRC.wire, 'by-the-foot price; a spool from a wire house should be less'),
    row('kiln', 'Silicon carbide kiln shelf 12 × 24 × ¾ in (the heated walls)', 6 + 2, 'piece', 250, O, SRC.shelf, 'six in the walls, two spares'),
    row('kiln', 'G-26 insulating firebrick, 3 in (hot zone)', up(d.lining.hotBricks * 1.1, 5), 'brick', 8.38, O, SRC.g26),
    row('kiln', 'G-23 insulating firebrick, 2.5 in (preheat and cooling zones)', up(d.lining.endBricks * 1.1, 5), 'brick', 5.60, O, SRC.g23),
    row('kiln', 'Super-duty hard firebrick, 2.5 in (faces the stone rubs)', up(d.lining.hardBricks * 1.1, 5), 'brick', 5.45, O, SRC.hard),
    row('kiln', 'Ceramic fibre blanket 1 in × 24 in × 25 ft, 128 kg/m³', up(d.lining.blanketM2 * 1.1 / 4.65), 'roll', 114.60, L, null, 'five-pack listing'),
    row('kiln', 'Loucast 3000 castable, 50 lb (feed throat, discharge hearth)', 6, 'bag', 68, O, SRC.castable),
    row('kiln', 'Refractory mortar, element staples, lead-out tubes', 1, 'lot', 500, E),
    row('kiln', 'Steel casing and frame: sheet, angle, strut', 1, 'lot', 1800, E, SRC.strut, 'strut read at $82.40 per 10 ft'),
    row('kiln', 'Feed hopper with double flap, discharge gate, chutes (fabricated)', 1, 'lot', 3000, E),
    row('kiln', 'CO₂ recycle: blower, finned cooling pipe, valves, flow meter', 1, 'lot', 1500, E),
    // ---- controls and measurement
    row('controls', 'Type K thermocouple', 10, 'piece', 32.99, O, SRC.thermocouple, 'Type K is at its limit in the hot zone; two Type S there would be about $325 each'),
    row('controls', 'SCR power controller, 60 A zero-cross', 2, 'unit', 535, L, null, 'three circuits each'),
    row('controls', 'PLC with two thermocouple input modules', 1, 'lot', 540, L),
    row('controls', 'Energy meters, one per heater zone and one for auxiliaries', 4, 'unit', 120, E),
    row('controls', 'CO₂ sensor, 0–100%', 1, 'unit', 197, O, SRC.co2),
    row('controls', 'Enclosure, fusing, over-temperature cut-out, wiring', 1, 'lot', 1200, E),
    row('controls', 'Platform scale, drums, sieves', 1, 'lot', 900, E),
    row('controls', 'Lab: small muffle furnace and balance (loss on ignition), titration kit', 1, 'lot', 1800, E),
    // ---- site and running
    row('site', 'Crushed, screened high-calcium limestone, delivered', up(d.campaign.stoneT * 1.15), 't', 75, E, null, 'Texas county bids for base stone were $57–61/t delivered; chemical-grade screened stone will be more'),
    row('site', 'Land lease, fence, gravel pad, eight months', 1, 'lot', 6000, E),
    row('site', 'Permits, electrical inspection, insurance', 1, 'lot', 4000, E),
    row('site', 'Tools, safety gear, consumables', 1, 'lot', 2500, E),
    row('site', 'Outside lab analyses of lime and of the CO₂', 1, 'lot', 2500, E),
  ];
}

function totals(d = design(), list = parts(d)) {
  const sum = f => list.filter(f).reduce((s, r) => s + r.usd, 0);
  const byGroup = {}, byStatus = {};
  for (const r of list) {
    byGroup[r.group] = (byGroup[r.group] || 0) + r.usd;
    byStatus[r.status] = (byStatus[r.status] || 0) + r.usd;
  }
  const subtotal = sum(() => true);
  const contingency = subtotal * d.params.contingency;
  const arrayKWp = d.array.kWp + d.array.directKWp;
  const arrayUsd = byGroup.array;
  const moduleUsdPerKWp = 5612.40 / (d.params.modulesPerPallet * d.params.moduleW / 1000);
  return {
    byGroup, byStatus, subtotal, contingency, total: subtotal + contingency,
    arrayKWp, arrayUsd, arrayUsdPerKWp: arrayUsd / d.array.boughtKWp,
    moduleUsdPerKWp, arrayRestUsdPerKWp: (arrayUsd - d.params.pallets * 5612.40) / arrayKWp,
    powerUsdPerKWp: byGroup.power / arrayKWp,
  };
}

module.exports = { DEFAULTS, SRC, design, parts, totals, wallFlux, interp };

if (require.main === module) {
  const md = process.argv.includes('--md');
  const d = design(), list = parts(d), t = totals(d, list);
  const f = (v, n = 0) => v.toLocaleString('en-US', { minimumFractionDigits: n, maximumFractionDigits: n });
  const table = (head, rows) => {
    if (md) return [`| ${head.join(' | ')} |`, `|${head.map(() => '---').join('|')}|`, ...rows.map(r => `| ${r.join(' | ')} |`)].join('\n');
    const w = head.map((h, i) => Math.max(h.length, ...rows.map(r => String(r[i]).length)));
    return [head, ...rows].map(r => r.map((c, i) => String(c).padEnd(w[i])).join('  ')).join('\n');
  };
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const out = [];
  out.push('ARRAY', table(['', ''], [
    ['modules bought', `${d.array.modulesBought} (${f(d.array.boughtKWp, 1)} kWp)`],
    ['on inverters', `${d.array.modulesOnInverters} in ${d.array.strings} strings of ${d.params.modulesPerString} = ${f(d.array.kWp, 1)} kWp`],
    ['string Voc, coldest morning', `${f(d.array.stringVocCold)} V (limit ${d.params.mpptMaxV})`],
    ['string Vmp, 25 °C / hot', `${f(d.array.stringVmp)} / ${f(d.array.stringVmpHot)} V (tracker ${d.params.mpptOperatingV.join('–')})`],
    ['tracker current, power', `${f(d.array.mpptA, 1)} A (limit ${d.params.mpptMaxUsableA}), ${f(d.array.mpptW / 1000, 2)} kW (limit 12)`],
    ['fits', String(d.array.fits)],
    ['tent rows', `${d.tents.rows} × ${f(d.tents.rowLengthM, 1)} m long × ${f(d.tents.rowWidthM, 2)} m wide, ridge ${f(d.tents.ridgeRiseM, 2)} m above the eaves`],
    ['purlins, legs', `${d.tents.purlins} pieces, ${d.tents.legs} legs, ${f(d.tents.steelKg)} kg = ${f(d.tents.steelKgPerM2, 2)} kg per m² of module`],
    ['ground', `${f(d.tents.groundM2)} m²`],
  ]));
  out.push('\nKILN', table(['', ''], [
    ['lump burn time, theory', `${f(d.lump.burnH[0], 2)}–${f(d.lump.burnH[1], 2)} h for ${d.params.lumpMm.join('–')} mm; measured ${d.lump.measuredBurnH} h; designed ${d.lump.residenceH} h`],
    ['heat per kg lime', `${f(d.heat.processMJ, 2)} MJ = ${f(d.heat.processKWhPerKg, 3)} kWh (reaction ${f(d.heat.reaction, 2)}, lime ${f(d.heat.limeLost, 2)}, exhaust ${f(d.heat.exhaust, 2)})`],
    ['hot zone', `${f(d.slot.hotVolumeM3 * 1000, 1)} L, ${f(d.slot.holdupStoneKg)} kg stone, max ${f(d.slot.maxLimeKgPerH, 1)} kg lime/h`],
    ['at max rate', `${f(d.slot.atMax.processW / 1000, 1)} kW into the bed, ${f(d.slot.atMax.fluxWPerM2 / 1000, 1)} kW/m², wall face ${f(d.slot.atMax.faceC)} °C, elements ${f(d.slot.atMax.elementC)} °C`],
    ['lining, hot zone', `${f(d.lining.hot.q)} W/m², brick/blanket joint ${f(d.lining.hot.interfaceC)} °C, skin ${f(d.lining.hot.skinC)} °C`],
    ['standing loss', `${f(d.lining.wallW)} W = ${f(d.lining.wallW * 24 / 1000, 1)} kWh/day`],
    ['outer size', d.lining.outerM.map(x => f(x, 2)).join(' × ') + ' m'],
    ['warm-up', `${f(d.lining.warmUpKWh)} kWh`],
    ['elements', `${d.params.circuits} × ${d.params.circuitW / 1000} kW at ${d.params.circuitV} V = ${f(d.elements.heaterKW)} kW; ${f(d.elements.wirePerCircuitM, 1)} m each, ${f(d.elements.wireM)} m (${f(d.elements.wireFt)} ft); ${f(d.elements.surfaceLoadWPerCm2, 2)} W/cm²; coil ${f(d.elements.coilM, 1)} m in ${f(d.elements.grooveM, 1)} m of groove; fits ${d.elements.fits}`],
  ]));
  out.push('\nA DAY IN EACH MONTH', table(['month', 'array kWh', 'lime kg', 'burning h', 'coasting h', 'curtailed kWh', 'kWh/kg'],
    d.months.map(m => [MONTHS[m.month], f(m.pvKWh), f(m.limeKg), f(m.burnH, 1), f(m.coastH, 1), f(m.curtailedKWh), f(m.kWhPerKg, 2)])));
  out.push(`\nyear: ${f(d.year.limeKgPerDay)} kg/day, ${f(d.year.limeKg / 1000, 1)} t/yr, ${f(d.year.kWhPerKg, 2)} kWh/kg, standing loss ${f(100 * d.year.standingShare)}% of the energy used, ${f(100 * d.year.curtailedKWh / d.year.pvKWh)}% curtailed`);
  out.push(`campaign of ${d.campaign.days} days: ${f(d.campaign.limeT, 1)} t lime from ${f(d.campaign.stoneT, 1)} t stone`);
  out.push('\nPARTS', table(['group', 'item', 'qty', 'unit', '$ each', '$', 'price', 'note'],
    list.map(r => [r.group, md && r.source && r.status === 'opened' ? `[${r.item}](${r.source})` : r.item, f(r.qty), r.unit, f(r.unitUsd, 2), f(r.usd), r.status, r.note])));
  out.push('\nTOTALS', table(['', '$'], [
    ...Object.entries(t.byGroup).map(([k, v]) => [k, f(v)]),
    ['subtotal', f(t.subtotal)], [`contingency ${f(100 * d.params.contingency)}%`, f(t.contingency)], ['total', f(t.total)],
    ...Object.entries(t.byStatus).map(([k, v]) => [`of the subtotal, ${k}`, `${f(v)} (${f(100 * v / t.subtotal)}%)`]),
  ]));
  out.push(`\narray: $${f(t.arrayUsdPerKWp)} per kWp bought (modules $${f(t.moduleUsdPerKWp)}); inverters, batteries and shed add $${f(t.powerUsdPerKWp)} per kWp`);
  console.log(out.join('\n'));
}
