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
const RIG_SITES = require('../data/pilot-rig-sites.json').sites; // inland Texas candidates, PVGIS, same settings as the engine's sites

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
  moduleIsc: 14.36, mpptMaxShortA: 44,
  coldestCellC: -15, // the Voc check; the station's record low is about -11 °C (search listing, page not opened)
  // Inverter: EG4 12000XP spec sheet (opened).
  mpptPerInverter: 2, mpptMaxUsableA: 35, mpptMaxV: 480, mpptOperatingV: [120, 385], mpptMaxW: 12000,
  inverterAcW: 12000, pvToLoadEff: 0.935, pvToBatteryEff: 0.928, batteryToLoadEff: 0.902,
  // Battery: Eco-Worthy 48 V 100 Ah rack unit (opened).
  batteryUnits: 0, batteryUnitKWh: 5.12, batteryUsableFrac: 0.9, // usable share is an estimate
  // ---- tent structure: purlin from the Steel and Pipes listing (opened): 16 ga 4 × 2.5 in, 25 ft, 25.17 kg
  purlinLengthM: 7.62, purlinKg: 25.17, purlinLinesPerSlope: 2, legSpacingM: 2.3, meanLegM: 0.45, moduleGapM: 0.02,
  tiltDeg: 10,
  // Wind: 140 mph for Risk Category I at Corpus Christi (City bulletin 021 on the 2024 codes, opened).
  // The module's rear (uplift) load rating is 2,400 Pa (datasheet).
  designWindMph: 140, airKgPerM3: 1.225, moduleUpliftRatingPa: 2400,
  // ---- what changes with the site (SITE_CASES below)
  siteLabel: 'Corpus Christi', windstormArea: true, cityPermit: true, shallowRock: false,
  stoneUsdPerT: 66, stoneFrom: 'an Indiana producer\'s list price ($59.85 a short ton); no Texas price for kiln stone is published', stoneStatus: 'opened',
  haulKm: 230, haulFrom: 'the New Braunfels quarries', haulUsdPerTonMile: 0.30,
  // ---- stone and lime
  caoFraction: 0.95, stoneKgPerKg: 1.7455, co2KgPerKg: 0.7455, // as the full-size design
  // A round exit blocks below about six particle diameters (Purdue ME308 notes, opened) and a slot needs about
  // half a round exit's width (AIChE CEP 2013, opened): three. The slot is five top-size lumps thick.
  lumpMm: [8, 14],
  stoneSolidKgPerM3: 2711, // calcite, NBS NSRDS-30 (opened)
  bedVoidage: 0.42, // estimate; sphere packings in the pebble-bed literature are 0.395–0.43
  // ---- burn time. CaCO₃ reaches 1 atm of CO₂ between 1100 K (log K -0.397) and 1200 K (+0.264) in NBS
  // NSRDS-30 (opened): 886 °C by interpolation in 1/T. Lime-layer conductivity 0.3–0.85 W/mK (Sandaka &
  // Specht, record opened). bedC is the bed's centre, the coldest stone.
  frontC: 886, bedC: 950, limeLayerWPerMK: 0.6,
  lumpEmissivity: 0.8, // estimate; no measurement for lime was found. The sensitivity table moves it.
  // Measured: 30 mm lumps ~98% burnt after 2 h at 1000 °C in a lab furnace in air (Mirzaei et al. 2022, opened);
  // the rig's stone is smaller.
  measuredBurnH: 2, measuredLumpMm: 30, residenceH: 3,
  // ---- the slot: a bed between two heated walls
  slotThicknessM: 0.07, slotWidthM: 0.61, hotHeightM: 1.219, // each wall: four 12 × 24 in SiC shelves laid flat, stacked
  shelvesInWalls: 8, spareShelves: 2,
  preheatHeightM: 0.6, coolHeightM: 0.6,
  // Bed conductivity: radiation between lumps by Breitbach and Barthels' exchange factor (as given in van der
  // Meer's thesis, opened), which allows for the lump's own poor conduction. Conduction through the gas and
  // the contact points is left out, so the figure is on the low side. Set a number here to override.
  bedWPerMK: null,
  shelfThicknessM: 0.019, shelfWPerMK: 15, // conductivity an estimate
  elementGapM: 0.05,
  // Element row to shelf: Kanthal's emissivity, fully oxidized, is 0.70 (handbook, opened); the shelf's 0.9 is
  // an estimate. Two parallel grey planes: 1/(1/0.70 + 1/0.9 - 1).
  radiationExchange: 0.65,
  // ---- lining. Conductivity tables from the makers' datasheets (opened): Morgan K-23 brick (ASTM C182),
  // Morgan Cerablanket 128 kg/m³ (ASTM C201). °C → W/mK.
  brick: Object.freeze({ thicknessM: 0.114, k: [[260, 0.13], [540, 0.17], [815, 0.2], [1100, 0.24]], kgPerM3: 513 }),
  blanket: Object.freeze({ hotLayers: 8, coldLayers: 4, layerM: 0.0254, k: [[200, 0.05], [400, 0.08], [600, 0.13], [800, 0.19], [1000, 0.27]] }),
  skinWPerM2K: 10, ambientC: 25, // still-air film (estimate)
  endZoneMeanC: 500, // mean inside face of the preheat and cooling zones (estimate)
  openingsAllowance: 0.15, // feed and discharge openings, thermocouple ports, element leads: added to wall loss (estimate)
  // ---- heat balance per kg lime. The lime is cooled by air, not by CO₂: lime cooling in CO₂ takes it back up
  // (Novel lime calcination system, ACS Omega 2020, opened: 'cooled by the air to avoid carbonation'). So
  // none of the lime's heat returns. The stone is preheated by the CO₂ it gives off, which has half the
  // stone's heat capacity and so leaves cool.
  limeCpKJPerKgK: 0.9, exhaustCpKJPerKgK: 1.1,
  coolerRecovery: 0,
  limeOutC: 1050, // the lime leaves the slot at about the bed's mean temperature
  exhaustC: 150, // estimate; 100 K either way moves the heat per kg by 2%
  // ---- elements. Kanthal A-1 handbook (opened): 1.45 Ω·mm²/m at 20 °C, 1400 °C limit in air.
  wireMm: 1.83, // 13 gauge
  resistivityOhmMm2PerM: 1.45,
  hotResistanceFactor: 1.04, // handbook table, A-1 at 1,000–1,200 °C
  circuitV: 240, circuits: 9, circuitW: 2400, // three per inverter: the inverters are not paralleled
  controlsW: 30, controlsBatteryWh: 2560, controlsChargeW: 55, longestNightH: 14, // controls draw and night length are estimates
 
  // Kanthal's furnace handbook (2001, opened), Fig. 4, curve a, wire in grooves: maximum recommended surface
  // load against furnace temperature, read off the chart to about ±0.2 W/cm². It is for wire of 3 mm or more
  // on thyristor control; thinner wire 'must' carry less, by an amount the handbook does not give.
  grooveLoadWPerCm2: [[800, 4.9], [900, 4.2], [1000, 3.5], [1100, 2.9], [1200, 2.4], [1300, 2.0]],
  thinWireDerate: 0.7, // estimate
  maxGrooveFurnaceC: 1250, // same handbook: spirals in grooves
  maxWallLoadKWPerM2: 35, // same handbook, at 1,000 °C; falls with temperature
  coilMeanDiaMm: 10, coilPitchMm: 3.7, grooveSpacingM: 0.025, // coil 5–8 wire diameters across, pitch 2–3 (Kanthal furnace handbook)
 
  // ---- auxiliaries
  auxW: 250, // controls, cooling-air blower, instruments (estimate)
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

// Radiant conductivity of a packed bed, k = 4·F_E·σ·d·T³, with Breitbach and Barthels' exchange factor
//   F_E = [1 − √(1−ε)]·ε + √(1−ε)/(2/ε_r − 1) · (B+1)/B · 1/(1 + 1/((2/ε_r − 1)·Λ)),
//   B = 1.25·((1−ε)/ε)^(10/9),  Λ = k_solid/(4σT³d)
// (ε the bed's voidage, ε_r the lumps' emissivity). A lump that conducts poorly cannot pass on what it absorbs.
function bedConductivity(p, T, d) {
  const e = p.bedVoidage, er = p.lumpEmissivity, root = Math.sqrt(1 - e);
  const B = 1.25 * ((1 - e) / e) ** (10 / 9);
  const unit = 4 * SIGMA * T ** 3 * d, lambda = p.limeLayerWPerMK / unit;
  const FE = (1 - root) * e + root / (2 / er - 1) * (B + 1) / B / (1 + 1 / ((2 / er - 1) * lambda));
  return { FE, k: FE * unit };
}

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
      && mpptA <= p.mpptMaxUsableA && p.stringsPerMppt * p.moduleIsc <= p.mpptMaxShortA && mpptW <= p.mpptMaxW && modulesBought >= modulesOnInverters + p.directModules,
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
  // One ground screw under each eave leg and one under each pair of ridge legs.
  tents.screws = rows * 3 * (Math.ceil(rowLengthM / p.legSpacingM) + 1);
  // Wind at its worst: the full stagnation pressure of the design gust lifting every module at once. A real
  // tent sees a fraction of this (the code's pressure coefficients, a structural engineer's job); this is the ceiling.
  const windMs = p.designWindMph * 0.44704;
  tents.stagnationPa = 0.5 * p.airKgPerM3 * windMs ** 2;
  tents.upliftCeilingKN = tents.stagnationPa * moduleAreaM2 / 1000;
  tents.upliftPerScrewKN = tents.upliftCeilingKN / tents.screws;
  tents.deadKN = (tentModules * p.moduleKg + steelKg) * 9.81 / 1000;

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
  const limeSensible = p.limeCpKJPerKgK * (p.limeOutC - p.ambientC) / 1000;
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
  const meanLumpM = (p.lumpMm[0] + p.lumpMm[1]) / 2000;
  const atRate = limeKgPerH => {
    const processW = limeKgPerH * heat.processKWhPerKg * 1000;
    const flux = processW / heatedWallM2;
    let bedW = p.bedWPerMK, bedRise = 0;
    for (let i = 0; i < 40; i++) { // conductivity at the bed's mean temperature
      if (p.bedWPerMK == null) bedW = bedConductivity(p, p.bedC + bedRise / 2 + 273.15, meanLumpM).k;
      bedRise = flux * (p.slotThicknessM / 2) / (2 * bedW);
    }
    const shelfRise = flux * p.shelfThicknessM / p.shelfWPerMK;
    const faceC = p.bedC + bedRise; // shelf face on the bed side, with the bed centre held at bedC
    const shelfBackK = faceC + shelfRise + 273.15;
    const elementC = (shelfBackK ** 4 + flux / (SIGMA * p.radiationExchange)) ** 0.25 - 273.15;
    return { limeKgPerH, processW, fluxWPerM2: flux, bedW, bedRise, faceC, shelfBackC: shelfBackK - 273.15, elementC };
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
  elements.maxLoadWPerCm2 = interp(p.grooveLoadWPerCm2, slot.atMax.shelfBackC) * p.thinWireDerate;
  elements.wallLoadKWPerM2 = elements.heaterKW / slot.heatedWallM2;
  elements.fits = elements.coilM <= elements.grooveM && elements.surfaceLoadWPerCm2 <= elements.maxLoadWPerCm2
    && slot.atMax.shelfBackC <= p.maxGrooveFurnaceC && elements.wallLoadKWPerM2 <= p.maxWallLoadKWPerM2;

  // ---------------------------------------------------------------- a day in each month
  // Half-hour steps on the engine's profile for the site. Each step the array's AC first carries the
  // auxiliaries and the standing loss (and repays any heat the kiln lost while unpowered), then burns
  // stone up to the slot's rate and the heaters' rating; what is left charges the battery; the rest is
  // curtailed. At night the battery carries the standing loss until it is empty, after which the kiln
  // coasts and the loss becomes heat owed in the morning. (A cooling kiln loses less than a hot one, so
  // charging the full loss is the pessimistic side.)
  const site = SITES.find(s => s.id === p.siteId) || RIG_SITES[p.siteId];
  if (!site) throw new Error('no site ' + p.siteId);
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

  // The controls run from their own 24 V battery; the day's charge has to cover the night.
  const controls = { nightWh: p.controlsW * p.longestNightH, batteryWh: p.controlsBatteryWh,
    rechargeH: p.controlsW * p.longestNightH / (p.controlsChargeW * 0.9) };
  controls.fits = controls.nightWh <= 0.5 * controls.batteryWh && controls.rechargeH <= 24 - p.longestNightH;
  return { params: p, array, tents, lump, heat, slot, lining, elements, controls, batteryKWh, months, year, campaign, atRate };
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
  wire13: 'https://kruegerpottery.com/products/wire13_1',
  blanket: 'https://www.simondstore.com/product/ceramic-fiber-insulation-blanket-roll-1-x-24-x-25-2400f-8-density-fireproof-insulation-blanket-for-stove-forge-oven-foundry-furnace-chimney-fireplace-insulation-dishwasher-insulation-blanke/',
  mortar: 'https://pmcsupplies.com/products/sairset-general-purpose-fireclay-mortar-55-lb-pail',
  sheet: 'https://store.steelandpipes.com/products/galvanized-steel-sheet-gauge-16',
  angle: 'https://www.steelsupplylp.com/sku/100222',
  gate: 'https://surplusrecord.com/listing/6-dezurik-manual-knife-gate-valve-carbon-steel-unused-775929/',
  blower: 'https://penntoolco.com/80059264',
  typeS: 'https://kruegerpottery.com/products/1000120',
  typeK: 'https://kruegerpottery.com/products/1250003',
  tube: 'https://kruegerpottery.com/products/1250006',
  ssr: 'https://www.automationdirect.com/pn/GQ-75-60-D-1-3',
  heatsink: 'https://www.auberins.com/index.php?main_page=product_info&products_id=617',
  plc: 'https://www.automationdirect.com/pn/C2-01CPU',
  thm: 'https://www.automationdirect.com/pn/C0-04THM',
  limit: 'https://blackhawksupply.com/products/omega-cn706',
  kilnContactor: 'https://blackhawksupply.com/products/schneider-electric-8910dpa62v09-definite-purpose-contactor-type-dpa-60a-2-poles-220-vac-50hz-208-240-vac-60hz',
  dcUps: 'https://www.trcelectronics.com/products/mean-well-drc-180b',
  controlsBattery: 'https://www.eco-worthy.com/products/eco-worthy-24v-100ah-bluetooth-lithium-battery-with-soc-led-display-built-in-bms-with-low-temperature-protection',
  meter: 'https://ekmmetering.com/products/universal-single-phase-kwh-meter',
  enclosure: 'https://www.automationdirect.com/pn/N12242408',
  scale: 'https://ussolid.com/products/u-s-solid-bench-scale-350-lb-x-0-02-lb-stainless-steel-postal-package-shipping-scale-digital-platform-balance-with-16-x-20-platform-html',
  furnace: 'https://pmcsupplies.com/products/standard-tabletop-hi-temp-2200-f-electric-burnout-oven-kiln-for-3d-pla-resin-and-carvable-wax',
  balance: 'https://ussolid.com/products/u-s-solid-500g-x-0-01-g-precision-balance-digital-lab-scale-rectangular-ss-pan-html',
  freight: 'https://www.portlandiaelectric.supply/pages/freight-shipping',
  purlinTx: 'https://www.ironrodsteel.com/product/cee-purlin-4x2x25-galv/',
  midClamp: 'https://signaturesolar.com/top-rack-mid-clamp-px2n/',
  screw: 'https://signaturesolar.com/chiko-usa-lawn-lizard-46-in-ground-screw/',
  pvWire: 'https://signaturesolar.com/500-ft-10-awg-copper-pv-wire-black-and-red-30-amp/',
  mc4: 'https://signaturesolar.com/staubli-mc4-connectors-male-and-female-12awg-10-awg/',
  isolator: 'https://signaturesolar.com/dc-disconnect-rooftop-isolator-switch-by-imo/',
  copper: 'https://elliottelectric.com/P/Item/COP/BARE6S0L315',
  rod: 'https://www.elliottelectric.com/P/Item/GAV/6258/',
  pyranometer: 'https://www.apogeeinstruments.com/sp-110-ss-self-powered-pyranometer/',
  logger: 'https://www.dataq.com/products/di-2008/',
  rack: 'https://signaturesolar.com/pre-assembled-eg4-enclosed-battery-rack-6-slot-wheels-included-bus-bar-covers-welded-grey/',
  panel: 'https://sonicelectric.com/products/sn-series-125-amp-20-space-40-circuit-outdoor-main-lug-plug-on-neutral-load-center-with-main-breaker',
  breaker: 'https://www.myhardwaresupply.com/square-d-homeline-circuit-breaker-20a-2pole-breaker-269162.html',
  container: 'https://onsitestorage.com/product/used-20-ft-shipping-container-standard-8-ft-6-in-high-used-wind-and-water-tight-wwt-conex-storage-container-houston-tx',
  contactor: 'https://www.masterelectronics.com/en/gigavac-clean-energy/gv200cab1-57064359.html',
  stoneNB: 'https://newtools.cira.state.tx.us/upload/page/6184/Bids/Road%20and%20Bridge%202026/Road%20Materials%20Bid%20Tabulation%202026%20-%20Colorado%20Co.pdf',
  stone: 'https://irvmat.com/wp-content/uploads/2025/01/CalPro-2025-Price-List.pdf',
  haul: 'https://agendalink.fortbendcountytx.gov/docs/2024/CCTR/20240326_3881/60321%5FB24%2D041%2ETabulation%2Epdf',
  yard: 'https://www.commercialcafe.com/commercial-property/us/tx/corpus-christi/2500-agnes-st/',
  fees: 'https://www.corpuschristitx.gov/media/c5dka34k/fy-2026-development-fee-schedule.pdf',
  xrf: 'https://geochemistry.isgs.illinois.edu/?p=203',
  gc: 'https://betalab.tamu.edu/files/2026/01/BETA-Lab-Fee-Schedule-2026.pdf',
});

function parts(d = design()) {
  const p = d.params, up = (x, step = 1) => Math.ceil(x / step) * step;
  const row = (group, item, qty, unit, unitUsd, status, source, note) =>
    ({ group, item, qty, unit, unitUsd, usd: qty * unitUsd, status, source: source || null, note: note || '' });
  const O = 'opened', L = 'listed', E = 'estimate';
  const stoneT = up(d.campaign.stoneT * 1.15);
  const permitUsd = Math.round(60000 * (0.007 * 1.4 + 0.0025) * 1.045);
  const haulUsdPerT = Math.round(p.haulKm / 1.609344 * p.haulUsdPerTonMile / 0.90718);
  const pvWireSets = up((d.array.strings + 1) * 2 * 25 / 0.3048 / 1000); // 25 m mean home run, out and back
  // Clamp positions: along each slope of each row, one more than the modules, on two purlin lines.
  const clampPositions = d.tents.rows * 2 * (d.tents.tentModules / (2 * d.tents.rows) + 1) * 2;
  return [
    // ---- array
    row('array', 'SolarSpace 580 W TOPCon bifacial module, pallet of 36', p.pallets, 'pallet', 5612.40, O, SRC.module, '$155.90 a module, $0.27/W'),
    row('array', 'Pallet freight', p.pallets, 'pallet', 395, O, SRC.freight, 'one distributor\'s flat pallet rate, re-quoted after order'),
    row('array', 'Galvanized C purlin 4 × 2 in × 25 ft, Houston (tent rails and legs)', d.tents.purlins, 'piece', 59.75, O, SRC.purlinTx, 'gauge not stated on the page; $73.75 for 16 ga 4 × 2.5 in elsewhere'),
    row('array', 'Steel delivery, Houston to site', 1, 'lot', 600, E),
    row('array', 'Module mid clamp, 30–40 mm frame', clampPositions, 'piece', 1.79, O, SRC.midClamp, 'made for a rail system; fit to purlin to be checked'),
    row('array', 'Bolts and nuts for clamps and purlin joints', clampPositions + d.tents.legs * 2, 'piece', 1, E),
    row('array', 'Ground screw, 46 in, with bracket', d.tents.screws, 'piece', 70, O, SRC.screw, 'sold for a ground mount rated to 185 mph; pull-out per screw not stated'),
    row('array', 'PV wire 10 AWG copper, 500 ft red + 500 ft black', pvWireSets, 'set', 568.57, O, SRC.pvWire, 'voltage rating not stated on the page'),
    row('array', 'MC4 connector pair', 40, 'pair', 4.60, O, SRC.mc4),
    row('array', 'DC isolator, 4 pole, 2 strings, 700 V 32 A', p.inverters * p.mpptPerInverter + 1, 'unit', 89.68, O, SRC.isolator, 'one per tracker and one for the direct string; the inverter takes two strings per tracker, so no combiner'),
    row('array', 'Bare copper #6, 315 ft', 1, 'reel', 318.39, O, SRC.copper),
    row('array', 'Ground rod 5/8 in × 8 ft', 4, 'piece', 40.33, O, SRC.rod),
    row('array', 'Apogee SP-110 pyranometer', 2, 'unit', 255, O, SRC.pyranometer, 'one per slope'),
    row('array', 'DATAQ DI-2008 logger, 8 thermocouple or voltage inputs', 1, 'unit', 599, O, SRC.logger, 'module temperatures and irradiance'),
    row('array', 'Thermocouples for module backs', 6, 'piece', 15, E),
    // ---- power
    row('power', 'EG4 12000XP inverter, 12 kW, two trackers', p.inverters, 'unit', 1899.99, O, SRC.inverter, 'backordered when read; $2,589 at another seller'),
    ...(p.batteryUnits > 0 ? [
      row('power', 'Eco-Worthy 48 V 100 Ah rack battery, 5.12 kWh', p.batteryUnits, 'unit', 890, O, SRC.battery),
      row('power', 'EG4 enclosed battery rack, 6 slot, with busbars', 1, 'unit', 729.99, O, SRC.rack),
    ] : []),
    row('power', 'Siemens 125 A outdoor load centre with main breaker', 1, 'unit', 418, O, SRC.panel),
    row('power', 'Two-pole 20 A breaker', p.circuits + 2, 'piece', 21.11, O, SRC.breaker, 'Square D part priced; the panel needs Siemens ones'),
    row('power', 'Cable, conduit and lugs, inverters to panel to kiln', 1, 'lot', 800, E),
    row('power', 'Used 20 ft shipping container, Houston depot', 1, 'unit', 1174, O, SRC.container, 'houses inverters, controls and tools; the inverter is rated for indoor use'),
    row('power', 'Container delivery to site', 1, 'lot', 700, E),
    row('power', 'DC contactor for the no-inverter string (Gigavac GV200)', 1, 'unit', 165.27, O, SRC.contactor, 'out of stock when read; rating to be confirmed against 450 V'),
    row('power', 'Heater bank for the no-inverter string', 1, 'lot', 200, E, null, 'offcuts of the element wire on a brick former'),
    // ---- kiln
    row('kiln', 'Kanthal A-1 wire, 13 gauge', up(d.elements.wireFt * 1.1, 10), 'ft', 0.84, O, SRC.wire13, '12 gauge is $4.15 a foot at another seller'),
    row('kiln', 'Silicon carbide kiln shelf 12 × 24 × ¾ in (the heated walls)', p.shelvesInWalls + p.spareShelves, 'piece', 250, O, SRC.shelf, 'eight in the walls, two spares; $126.50 at another seller, thickness not stated'),
    row('kiln', 'G-26 insulating firebrick, 3 in (hot zone)', up(d.lining.hotBricks * 1.1, 5), 'brick', 8.38, O, SRC.g26),
    row('kiln', 'G-23 insulating firebrick, 2.5 in (preheat and cooling zones)', up(d.lining.endBricks * 1.1, 5), 'brick', 5.60, O, SRC.g23),
    row('kiln', 'Super-duty hard firebrick, 2.5 in (faces the stone rubs)', up(d.lining.hardBricks * 1.1, 5), 'brick', 5.45, O, SRC.hard),
    row('kiln', 'Ceramic fibre blanket 1 in × 24 in × 25 ft, 128 kg/m³, 2400 °F', up(d.lining.blanketM2 * 1.1 / 4.65), 'roll', 139.95, O, SRC.blanket),
    row('kiln', 'Loucast 3000 castable, 50 lb (feed throat, discharge hearth)', 6, 'bag', 68, O, SRC.castable),
    row('kiln', 'Sairset refractory mortar, 55 lb pail', 2, 'pail', 118.95, O, SRC.mortar),
    row('kiln', 'Element staples and ceramic lead-out tubes', 1, 'lot', 300, E),
    row('kiln', 'Galvanized sheet, 16 gauge, 4 × 8 ft (casing)', 6, 'sheet', 129.60, O, SRC.sheet, 'a Puerto Rico seller; no mainland page opened'),
    row('kiln', 'Steel angle 2 × 2 × ⅛ in, 20 ft, Houston (frame)', 12, 'piece', 47.72, O, SRC.angle),
    row('kiln', 'Knife gate, 6 in, manual (discharge)', 1, 'unit', 800, O, SRC.gate, 'one unused valve at a surplus dealer; no new bulk-solids gate has a published price'),
    row('kiln', 'Feed hopper with double flap, chutes (fabricated)', 1, 'lot', 1500, E),
    row('kiln', 'Regenerative blower, 27 CFM (cooling air)', 1, 'unit', 1197.65, O, SRC.blower, 'for ambient air; the hot offtake needs a fan of its own'),
    row('kiln', 'Offtake fan, ducts, dampers', 1, 'lot', 500, E),
    // ---- controls and measurement
    row('controls', 'Type S thermocouple with protection tube (elements, wall face)', 2, 'piece', 300, O, SRC.typeS),
    row('controls', 'Type K thermocouple, 8 gauge, 12 in', 8, 'piece', 22, O, SRC.typeK),
    row('controls', 'Mullite protection tube, 12 in', 8, 'piece', 22, O, SRC.tube),
    row('controls', 'Solid-state relay, 75 A, 600 V', p.inverters, 'unit', 52, O, SRC.ssr, 'one per inverter and its three circuits, switched in short bursts by the PLC; an SCR controller is $621'),
    row('controls', 'Heat sink for the relay', p.inverters, 'unit', 60.99, O, SRC.heatsink),
    row('controls', 'CLICK PLUS PLC: CPU and relay output module', 1, 'set', 113 + 65, O, SRC.plc, 'runs on 24 V DC'),
    row('controls', 'DIN-rail 24 V supply with battery charger and changeover, 90–264 V in', 1, 'unit', 119.28, O, SRC.dcUps, '4.5 A to the controls, 2 A to the battery'),
    row('controls', 'LiFePO₄ battery, 24 V 100 Ah (controls through the night)', 1, 'unit', 399, O, SRC.controlsBattery, 'the supply is sold for lead-acid; 27.6 V is 3.45 V a cell on this one'),
    row('controls', 'Thermocouple input module, 4 channel', 3, 'unit', 217, O, SRC.thm),
    row('controls', 'Over-temperature limit controller', 1, 'unit', 240.99, O, SRC.limit),
    row('controls', 'Contactor, 2 pole 60 A (safety cut-out, one per inverter)', p.inverters, 'unit', 166.99, O, SRC.kilnContactor),
    row('controls', 'kWh meter, 100 A pass-through', p.inverters + 1, 'unit', 112, O, SRC.meter, 'one per inverter and one for the auxiliaries'),
    row('controls', 'Steel enclosure 24 × 24 × 8 in', 1, 'unit', 516, O, SRC.enclosure),
    row('controls', 'Terminal blocks, fuses, wire, glands', 1, 'lot', 400, E),
    row('controls', 'CO₂ sensor, 0–100%', 1, 'unit', 197, O, SRC.co2),
    row('controls', 'Bench scale, 350 lb', 1, 'unit', 199, O, SRC.scale),
    row('controls', 'Benchtop kiln to 1,200 °C (loss on ignition)', 1, 'unit', 599.95, O, SRC.furnace, 'a jewellery burnout kiln, not a laboratory furnace'),
    row('controls', 'Balance, 500 g × 0.01 g', 1, 'unit', 79.59, O, SRC.balance),
    row('controls', 'Crucibles, sieves, drums, titration glassware', 1, 'lot', 600, E),
    // ---- site and running
    row('site', 'High-calcium limestone, 8–14 mm, at the quarry', stoneT, 't', p.stoneUsdPerT, p.stoneStatus, p.stoneStatus === O ? (p.stoneSource || SRC.stone) : null, p.stoneFrom),
    row('site', `Haulage, ${p.haulKm} km from ${p.haulFrom}`, stoneT, 't', haulUsdPerT, O, SRC.haul, 'a Texas county bid: $0.25–0.60 per ton-mile; $0.30 used'),
    row('site', 'Yard lease, a quarter acre for ten months', 10, 'month', 500, p.windstormArea ? O : E, p.windstormArea ? SRC.yard : null, p.windstormArea ? 'a 1.7 acre Corpus Christi yard is listed at $2,000 a month' : 'the Corpus Christi figure, carried over'),
    row('site', 'Fence, gravel, signage', 1, 'lot', 2500, E),
    p.cityPermit
      ? row('site', 'City permits: building 0.70% of value, plan review 40% of that, electrical 0.25%, 4.5% surcharge', 1, 'lot', permitUsd, O, SRC.fees, 'on $60,000 of installed value')
      : row('site', 'Permits (county fire code or city, not looked up for this place)', 1, 'lot', permitUsd, E, null, 'the Corpus Christi figure, carried over'),
    row('site', 'Structural engineer: wind check and stamped drawings', 1, 'lot', 3000, E, null, p.windstormArea ? 'required by the windstorm rules on this coast' : 'not required by the state windstorm rules here; kept because the anchoring still needs checking'),
    ...(p.shallowRock ? [row('site', 'Rock drill hire and pre-drilling for the ground screws', 1, 'lot', 1500, E, null, 'limestone 10–50 cm down in the Hill Country soil series; screw makers call for pre-drilling')] : []),
    row('site', 'Liability insurance, ten months', 1, 'lot', 2000, E),
    row('site', 'Tools, safety gear, consumables', 1, 'lot', 2500, E),
    row('site', 'XRF analysis with loss on ignition, commercial rate', 12, 'sample', 130, O, SRC.xrf),
    row('site', 'CO₂ by gas chromatography', 10, 'sample', 40, O, SRC.gc, 'concentration, not a certified purity assay'),
  ];
}

// The rig at other places. Inland, the design gust is 100 mph (ASCE 7-22 Risk Category I, ASCE's own map
// server, queried at each point) against 140 at Corpus Christi. Purlin bending goes as wind pressure times
// span squared, so the legs can stand 140/100 times further apart for the same stress in the same purlin.
const INLAND = { designWindMph: 100, legSpacingM: 2.3 * 140 / 100, windstormArea: false, cityPermit: false };
const NB_STONE = { stoneUsdPerT: 28, stoneStatus: 'opened', stoneSource: SRC.stoneNB,
  stoneFrom: '3/8 in cover rock picked up at a New Braunfels plant, $25 (a 2026 county bid; per short ton assumed, rock not named)' };
const SITE_CASES = {
  'corpus-christi': {},
  'new-braunfels': { ...INLAND, ...NB_STONE, siteId: 'texas-new-braunfels', siteLabel: 'New Braunfels', shallowRock: true, haulKm: 15, haulFrom: 'a quarry in the same town (distance an estimate)' },
  'cleburne': { ...INLAND, siteId: 'texas-cleburne', siteLabel: 'Cleburne', haulKm: 20, haulFrom: 'the quarry 12 miles out',
    stoneUsdPerT: 28, stoneStatus: 'estimate', stoneFrom: 'no price published at Cleburne; the New Braunfels figure' },
  'odessa': { ...INLAND, ...NB_STONE, siteId: 'texas-odessa', siteLabel: 'Odessa', haulKm: 590, haulFrom: 'New Braunfels (straight line 471 km, times 1.25)' },
};
function compare() {
  return Object.entries(SITE_CASES).map(([key, o]) => {
    const d = design(o), list = parts(d), t = totals(d, list);
    const sum = re => list.filter(r => re.test(r.item)).reduce((s, r) => s + r.usd, 0);
    return { key, label: d.params.siteLabel, windMph: d.params.designWindMph, kgPerDay: d.year.limeKgPerDay, kWhPerKg: d.year.kWhPerKg,
      screws: d.tents.screws, screwKNEach: d.tents.upliftPerScrewKN, arrayUsdPerKWp: t.arrayUsdPerKWp,
      stoneAndHaulUsd: sum(/^High-calcium|^Haulage/), subtotal: t.subtotal, total: t.total,
      usdPerKgDay: t.total / d.year.limeKgPerDay, fits: d.elements.fits && d.array.fits };
  });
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

// What the numbers that are still estimates move: each one pushed to either end of a plausible range.
const RANGES = Object.freeze([
  ['lump emissivity', 'lumpEmissivity', 0.6, 0.9],
  ['lime shell conductivity, W/mK', 'limeLayerWPerMK', 0.3, 0.85],
  ['bed voidage', 'bedVoidage', 0.38, 0.46],
  ['shelf conductivity, W/mK', 'shelfWPerMK', 5, 40],
  ['element-to-shelf exchange', 'radiationExchange', 0.5, 0.8],
  ['outside film, W/m²K', 'skinWPerM2K', 6, 15],
  ['end zones mean inside, °C', 'endZoneMeanC', 400, 650],
  ['openings allowance', 'openingsAllowance', 0.05, 0.3],
  ['exhaust, °C', 'exhaustC', 100, 300],
  ['lime leaving the slot, °C', 'limeOutC', 950, 1120],
  ['auxiliaries, W', 'auxW', 150, 500],
]);
function sensitivities() {
  const pick = d => ({ kgPerDay: d.year.limeKgPerDay, kWhPerKg: d.year.kWhPerKg, elementC: d.slot.atMax.elementC, fits: d.elements.fits });
  return RANGES.map(([label, key, lo, hi]) => ({ label, key, base: DEFAULTS[key], lo, hi, atLo: pick(design({ [key]: lo })), atHi: pick(design({ [key]: hi })) }));
}

module.exports = { SITE_CASES, compare, DEFAULTS, SRC, RANGES, design, parts, totals, sensitivities, wallFlux, interp, bedConductivity };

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
    ['tracker short-circuit current', `${f(d.params.stringsPerMppt * d.params.moduleIsc, 1)} A (limit ${d.params.mpptMaxShortA})`],
    ['tracker current, power', `${f(d.array.mpptA, 1)} A (limit ${d.params.mpptMaxUsableA}), ${f(d.array.mpptW / 1000, 2)} kW (limit 12)`],
    ['fits', String(d.array.fits)],
    ['tent rows', `${d.tents.rows} × ${f(d.tents.rowLengthM, 1)} m long × ${f(d.tents.rowWidthM, 2)} m wide, ridge ${f(d.tents.ridgeRiseM, 2)} m above the eaves`],
    ['purlins, legs', `${d.tents.purlins} pieces, ${d.tents.legs} legs, ${f(d.tents.steelKg)} kg = ${f(d.tents.steelKgPerM2, 2)} kg per m² of module`],
    ['ground', `${f(d.tents.groundM2)} m²`],
    ['wind', `${d.params.designWindMph} mph gust: ${f(d.tents.stagnationPa)} Pa at full stagnation (module rated ${f(d.params.moduleUpliftRatingPa)} Pa uplift); ceiling ${f(d.tents.upliftCeilingKN)} kN on the array, ${f(d.tents.upliftPerScrewKN, 1)} kN on each of ${d.tents.screws} ground screws; dead weight ${f(d.tents.deadKN)} kN`],
  ]));
  out.push('\nKILN', table(['', ''], [
    ['lump burn time, theory', `${f(d.lump.burnH[0], 2)}–${f(d.lump.burnH[1], 2)} h for ${d.params.lumpMm.join('–')} mm with the bed's centre at ${d.params.bedC} °C against a front at ${d.params.frontC} °C; measured ${d.lump.measuredBurnH} h for ${d.params.measuredLumpMm} mm; designed ${d.lump.residenceH} h`],
    ['bed conductivity', `${f(d.slot.atMax.bedW, 2)} W/mK by radiation between lumps`],
    ['heat per kg lime', `${f(d.heat.processMJ, 2)} MJ = ${f(d.heat.processKWhPerKg, 3)} kWh (reaction ${f(d.heat.reaction, 2)}, lime ${f(d.heat.limeLost, 2)}, exhaust ${f(d.heat.exhaust, 2)})`],
    ['hot zone', `${f(d.slot.hotVolumeM3 * 1000, 1)} L, ${f(d.slot.holdupStoneKg)} kg stone, max ${f(d.slot.maxLimeKgPerH, 1)} kg lime/h`],
    ['at max rate', `${f(d.slot.atMax.processW / 1000, 1)} kW into the bed, ${f(d.slot.atMax.fluxWPerM2 / 1000, 1)} kW/m², bed centre ${d.params.bedC} °C, wall face ${f(d.slot.atMax.faceC)} °C, elements ${f(d.slot.atMax.elementC)} °C`],
    ['lining, hot zone', `${f(d.lining.hot.q)} W/m², brick/blanket joint ${f(d.lining.hot.interfaceC)} °C, skin ${f(d.lining.hot.skinC)} °C`],
    ['standing loss', `${f(d.lining.wallW)} W = ${f(d.lining.wallW * 24 / 1000, 1)} kWh/day`],
    ['outer size', d.lining.outerM.map(x => f(x, 2)).join(' × ') + ' m'],
    ['warm-up', `${f(d.lining.warmUpKWh)} kWh`],
    ['controls supply', `${d.params.controlsW} W through a ${d.params.longestNightH} h night = ${f(d.controls.nightWh)} Wh from a ${f(d.controls.batteryWh)} Wh battery; recharged in ${f(d.controls.rechargeH, 1)} h; fits ${d.controls.fits}`],
    ['elements', `${d.params.circuits} × ${d.params.circuitW / 1000} kW at ${d.params.circuitV} V = ${f(d.elements.heaterKW)} kW; ${f(d.elements.wirePerCircuitM, 1)} m each, ${f(d.elements.wireM)} m (${f(d.elements.wireFt)} ft); ${f(d.elements.surfaceLoadWPerCm2, 2)} W/cm² against ${f(d.elements.maxLoadWPerCm2, 2)} allowed; coil ${f(d.elements.coilM, 1)} m in ${f(d.elements.grooveM, 1)} m of groove; fits ${d.elements.fits}`],
  ]));
  out.push('\nA DAY IN EACH MONTH', table(['month', 'array kWh', 'lime kg', 'burning h', 'coasting h', 'curtailed kWh', 'kWh/kg'],
    d.months.map(m => [MONTHS[m.month], f(m.pvKWh), f(m.limeKg), f(m.burnH, 1), f(m.coastH, 1), f(m.curtailedKWh), f(m.kWhPerKg, 2)])));
  out.push(`\nyear: ${f(d.year.limeKgPerDay)} kg/day, ${f(d.year.limeKg / 1000, 1)} t/yr, ${f(d.year.kWhPerKg, 2)} kWh/kg, standing loss ${f(100 * d.year.standingShare)}% of the energy used, ${f(100 * d.year.curtailedKWh / d.year.pvKWh)}% curtailed`);
  out.push(`campaign of ${d.campaign.days} days: ${f(d.campaign.limeT, 1)} t lime from ${f(d.campaign.stoneT, 1)} t stone`);
  out.push('\nWHAT THE REMAINING ESTIMATES MOVE', table(['estimate', 'used', 'range', 'kg/day', 'kWh/kg', 'elements °C', 'still fits'],
    sensitivities().map(r => [r.label, r.base, `${r.lo}–${r.hi}`, `${f(r.atLo.kgPerDay)}–${f(r.atHi.kgPerDay)}`,
      `${f(r.atLo.kWhPerKg, 2)}–${f(r.atHi.kWhPerKg, 2)}`, `${f(r.atLo.elementC)}–${f(r.atHi.elementC)}`, r.atLo.fits && r.atHi.fits ? 'yes' : 'no'])));
  out.push('\nTHE RIG AT OTHER SITES', table(['site', 'design gust mph', 'kg/day', 'kWh/kg', 'ground screws', 'array $/kWp', 'stone and haul $', 'parts $', 'with contingency $', '$ per kg/day'],
    compare().map(r => [r.label, f(r.windMph), f(r.kgPerDay), f(r.kWhPerKg, 2), f(r.screws), f(r.arrayUsdPerKWp), f(r.stoneAndHaulUsd), f(r.subtotal), f(r.total), f(r.usdPerKgDay)])));
  out.push('\nPARTS', table(['group', 'item', 'qty', 'unit', '$ each', '$', 'price', 'note'],
    list.map(r => [r.group, md && r.source && r.status === 'opened' ? `[${r.item}](${r.source})` : r.item, f(r.qty), r.unit, f(r.unitUsd, 2), f(r.usd), r.status, r.note])));
  out.push('\nTOTALS', table(['', '$'], [
    ...Object.entries(t.byGroup).map(([k, v]) => [k, f(v)]),
    ['subtotal', f(t.subtotal)], [`contingency ${f(100 * d.params.contingency)}%`, f(t.contingency)], ['total', f(t.total)],
    ...Object.entries(t.byStatus).map(([k, v]) => [`of the subtotal, ${k}`, `${f(v)} (${f(100 * v / t.subtotal)}%)`]),
  ]));
  out.push(`\narray: $${f(t.arrayUsdPerKWp)} per kWp bought (modules $${f(t.moduleUsdPerKWp)}); inverters and shed add $${f(t.powerUsdPerKWp)} per kWp`);
  console.log(out.join('\n'));
}
