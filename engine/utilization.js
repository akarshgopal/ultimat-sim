// Utilization and storage design for solar-only plants.
//
// Plant models (cases/*.js) cost equipment per kg/day of *daily-average* throughput, as if every
// unit ran 24 h. On solar alone that is wrong in two ways:
//   • units that can follow the sun (electrolyzers, SWRO, DAC, pumps…) only run when the sun
//     shines, so they need nameplate capacity well above the daily average;
//   • units that must run steadily (kilns, furnaces, Haber-Bosch, synthesis loops…) need their
//     power firmed through the night by storage.
// This module designs each plant per site from 12 monthly typical solar days:
//   flexible block — choose the unit-to-PV ratio r (kW load per kWp) that minimizes PV + oversized
//                    equipment capex; clipped solar above r is curtailed;
//   baseload block — choose PV per kW of steady load (k) and storage (battery, or a thermal store
//                    for units whose energy is really heat) minimizing (PV + storage + units)/output;
//                    months the store cannot cover run at reduced output (output factor < 1);
//   buffers        — an intermediate made by a flexible unit and consumed by a baseload unit
//                    (e.g. H₂ → Haber-Bosch) is stored to cover the hours the flexible block is off.
// Two strategies are compared per plant — "sun-following" (flexible units follow the sun, baseload
// firmed, intermediates buffered) and "firmed" (everything runs 24 h on PV + storage) — and the
// cheaper per kg of output wins. Pure functions; no engine dependencies.
(function exposeUtilization(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.FoundryUtilization = api;
})(globalThis, () => {
  const STEPS = 48; // half-hour resolution
  const DT = 24 / STEPS;
  const MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  const MID_MONTH_DAY = [15, 46, 74, 105, 135, 166, 196, 227, 258, 288, 319, 349];
  const R_GRID = Array.from({ length: 40 }, (_, i) => 0.025 * (i + 1)); // kW load per kWp: 0.025..1.0
  const K_GRID = Array.from({ length: 57 }, (_, i) => 1 + 0.25 * i); // kWp per kW steady load: 1..15

  // Screening defaults; every number is overridable through company config `utilization`.
  const DEFAULTS = Object.freeze({
    enabled: true,
    // Units that can ramp with the sun. Everything else is treated as baseload.
    flexibleUnits: Object.freeze([
      'electrolyzer', 'chlor-alkali', 'swro', 'intake-pump', 'gas-blower', 'dac', 'dac-solid',
      'brine-minerals', 'bromine-recovery', 'copper-ew',
    ]),
    // Baseload units whose "electricity" is a total-energy proxy for process heat: their night
    // energy can come from a thermal store instead of a battery.
    thermalUnits: Object.freeze(['cement', 'lime-kiln', 'float-glass', 'bayer-alumina', 'urea', 'pellet-plant']),
    // How well a brick heat store serves each of those units. A store hands its heat over as hot gas, and
    // the process only takes heat from that gas above its own temperature, so the gas goes back to the store
    // still hot and the brick swings through less than the 800 K its price assumes (thermal.refSwingK).
    //   storeShare — the share of the unit's energy a store can deliver at all (the rest is electricity at
    //     the point of use: plasma in a clinker kiln's 1,450 °C zone, current through molten glass);
    //   pinchC — the temperature the stored heat must be delivered above (the process plus ~50 K);
    //   highShare — the share of the stored heat the process needs above pinchC. The gas gives up the rest
    //     below it, so the brick swings through (maxC − pinchC) ÷ highShare;
    //   supplyC — the lowest gas temperature the process accepts (default pinchC): a cooler store cannot serve.
    // Units not listed take the store's full swing (steam for urea and Bayer digestion, 950 °C gas for an
    // iron shaft returning at ~500 °C). Estimates from each process's heat balance:
    //   lime — calcination at 900 °C is 3.0 of the lean kiln's 3.4 GJ/t;
    //   cement — the calciner's resistive heat is ~55% of the kiln's electricity and is calcination at
    //     900 °C like lime; the sintering zone needs gas hotter than any brick store holds;
    //   float glass — an electric melter passes current through the melt at 1,500 °C;
    //   pellets — the grate's cooling air comes back at ~1,000 °C and the firing zone needs 1,350 °C.
    //   steamShare — the share of the unit's energy that is steam-grade heat (below steamStore.maxC), which
    //     a molten-salt store can carry as well as brick; it takes the brick's full swing.
    //   alumina — Australian Aluminium Council fact sheet 3 (2026): digestion at 150–270 °C is 63% of a
    //     refinery's energy, calcination above 1,000 °C 31%, motors 5%. Brick can carry both heats (94%),
    //     the calciner's at the pinch; all its heat is taken as needed above the pinch (an estimate, on the
    //     dear side);
    //   urea — stripping and concentration run on steam: 77% of the plant's electricity in the urea design's
    //     heat balance (engine/designs/urea.js, 'today'); CO₂ compression, pumps and finishing are the rest.
    heatGrades: Object.freeze({
      'bayer-alumina': Object.freeze({ storeShare: 0.94, steamShare: 0.63, pinchC: 1050, highShare: 1 }),
      urea: Object.freeze({ storeShare: 0.77, steamShare: 0.77 }),
      'lime-kiln': Object.freeze({ pinchC: 950, highShare: 0.9 }),
      cement: Object.freeze({ storeShare: 0.55, pinchC: 950, highShare: 0.9 }),
      'float-glass': Object.freeze({ storeShare: 0 }),
      'pellet-plant': Object.freeze({ pinchC: 1000, highShare: 1, supplyC: 1350 }),
    }),
    // Effective PV generating day as a fraction of the astronomical day length.
    solarDayFraction: 0.9,
    // Baseload units cannot stop nightly; they can only turn down. In every month, direct PV plus
    // storage must hold them at ≥ this fraction of full load around the clock. Kilns, glass
    // furnaces and synthesis loops typically turn down to ~60–70%.
    baseloadMinTurndown: 0.7,
    // Per-unit energy multipliers vs the recipes (e.g. a designed electrolyzer at 49 kWh/kg instead of
    // the recipes' 52: { electrolyzer: 49 / 52 }).
    unitEnergyScale: Object.freeze({}),
    battery: Object.freeze({
      // Ember, "How cheap is battery storage?" (11 Dec 2025): a utility battery of 4 hours or more outside
      // China and the US cost ~$125 per usable kWh all-in in October 2025, ~$75 of core equipment shipped
      // from China (enclosures, PCS, EMS) and ~$50 to install and connect it (EPC and grid connection; the
      // grid connection is negligible at an existing solar plant or behind the meter). Usable is 90% of
      // nameplate here, so $112.5 per nameplate kWh. 90% round trip AC to AC and a 20-year design life
      // (Ember). Upkeep is Ember's 2% of capex a year plus 1.2% to buy back the 2%/yr capacity fade at the
      // $75 core-equipment price, so the store holds its rating (Ember's LCOS lets it fade instead).
      // BloombergNEF's 2026 survey (1 Dec 2026) has stationary racks up 23% to $89/kWh in 2026, a rise it
      // expects to reverse in 2027.
      usdPerKWh: 112.5, roundTrip: 0.9, depthOfDischarge: 0.9, lifeYears: 20, fixedOmFrac: 0.032,
      source: 'Ember 2025, How cheap is battery storage?: ~$125/kWh usable all-in (Oct 2025, 4 h+, outside China and the US)',
    }),
    thermal: Object.freeze({
      // Brattle (2023), Thermal Batteries, for C2ES and the Renewable Thermal Collaborative: installed cost
      // "about $85 to $210 per kWh for installation by 2025", $40–110 by 2030, $20–55 by 2035 (vendors'
      // projections). Today is the middle of the 2025 range; the frontier squeezes it to the BOM's materials.
      usdPerKWh: 150, roundTrip: 0.9, depthOfDischarge: 1, lifeYears: 30, fixedOmFrac: 0.01,
      // The brick's peak temperature and the swing the price and the bill of materials assume (data/bom.js
      // thermalStore: 4.5 kg of firebrick per kWh_th). 1,500 °C is an estimate: trade reports give it for
      // metal-heated brick stores; SwRI's 2026 conductive-firebrick demonstration is rated to 1,800 °C.
      maxC: 1500, refSwingK: 800, coldC: 100,
      source: 'Brattle 2023 Thermal Batteries (C2ES/RTC): installed $85–210/kWh_th for 2025 installations (vendor projections); midpoint',
    }),
    // A two-tank molten nitrate salt store, charged by electric heaters, for steam-grade heat only
    // (heatGrades.<unit>.steamShare). Tanks and salt: NREL's System Advisor Model default is $22/kWh_t
    // (Gifford et al. 2026, NLR/TP-5700-96614); built plants $30–35.5/kWh_t (Argonne ANL/NSE-21/13,
    // 750–1,580 MWh). Taken at $35. A store's steam generator is €200–500/kW against €50–100/kW for the
    // electric boiler a battery would feed (Energiforsk 2025:1149): +€275/kW, and heaters sized to charge
    // in sun hours add about as much again at the boiler's price per kW (an estimate): ~$600 per kW of
    // steam over a 16 h store ≈ $35/kWh_t. Life: 20–30 years (Argonne). Round trip and upkeep are
    // estimates (Argonne's table gives $1.6M and $4.87M a year for 300 and 750 MWh stores, crew, pumping
    // power and reheater fuel included: 8% of this store's cost, a sensitivity in docs/assumptions.md). Hot tanks at 565 °C have had costly failures (Osorio et al. 2026, NLR): a risk, not priced.
    steamStore: Object.freeze({
      usdPerKWh: 70, maxC: 565, lifeYears: 25, fixedOmFrac: 0.02,
      source: 'NREL SAM default $22/kWh_t; Argonne ANL/NSE-21/13 $30–35.5/kWh_t built; Energiforsk 2025:1149 steam generator €200–500/kW',
    }),
    // Intermediate storage capex per kg of capacity, by dominant substance.
    bufferUsdPerKg: Object.freeze({
      H2: 600, // compressed-gas H₂ storage ~$500–1000/kg (DOE HFTO bulk storage family); screening
      CO2: 5,
      N2: 5,
      O2: 5,
      default: 0.5, // atmospheric liquid/solid tank ~$500/m³ (TeaScreening tank pack order)
    }),
  });

  const MERGED = Symbol('merged');
  const mergedCache = new WeakMap();
  function mergeCfg(cfg) {
    if (!cfg) return mergeCfg(DEFAULTS);
    if (cfg[MERGED]) return cfg;
    if (mergedCache.has(cfg)) return mergedCache.get(cfg);
    const merged = {
      [MERGED]: true,
      ...DEFAULTS,
      ...cfg,
      flexibleUnits: cfg.flexibleUnits || DEFAULTS.flexibleUnits,
      thermalUnits: cfg.thermalUnits || DEFAULTS.thermalUnits,
      baseloadMinTurndown: cfg.baseloadMinTurndown ?? DEFAULTS.baseloadMinTurndown,
      battery: { ...DEFAULTS.battery, ...(cfg.battery || {}) },
      thermal: { ...DEFAULTS.thermal, ...(cfg.thermal || {}) },
      steamStore: { ...DEFAULTS.steamStore, ...(cfg.steamStore || {}) },
      heatGrades: cfg.heatGrades || DEFAULTS.heatGrades,
      bufferUsdPerKg: { ...DEFAULTS.bufferUsdPerKg, ...(cfg.bufferUsdPerKg || {}) },
      unitEnergyScale: { ...(cfg.unitEnergyScale || {}) },
      // A designed solar array (engine/designs/solar-array.js): mounting and losses; null = the frozen one.
      array: mergeArray(cfg.array),
    };
    // operatingProfile() depends only on these; key its cache on them.
    merged.profileKey = [merged.flexibleUnits.join(','), merged.thermalUnits.join(','),
      JSON.stringify(merged.unitEnergyScale), merged.baseloadMinTurndown,
      JSON.stringify(merged.heatGrades), merged.thermal.maxC, merged.thermal.refSwingK, merged.thermal.coldC].join('|');
    mergedCache.set(cfg, merged);
    return merged;
  }

  // ------------------------------------------------------------------ pathway operating profile
  const UNIT_TECH = Object.freeze({
    electrolyzer: 'electrolyzer', 'chlor-alkali': 'electrolyzer',
    dac: 'dac', 'dac-solid': 'dac', 'gas-blower': 'dac',
    swro: 'desal', 'intake-pump': 'desal',
  });
  const profileCache = new WeakMap();

  // Per kg of primary product, from the pathway's solved flowsheet. null → no flowsheet (recipes
  // without one, test fixtures): the caller keeps the 24 h-average costing.
  // designUnits: { <unit>: { capexFactor, flexible, thermal, minTurndown, heatFactor } } — designed
  // units re-weight the flexible/baseload capex split; flexible: true/false overrides whether the unit
  // follows the sun (e.g. a wide-turndown synthesis loop designed to ramp with PV) or must be firmed;
  // thermal: true lets a firmed unit whose energy is really heat (a DRI shaft's gas preheat) be firmed
  // by a heat store; minTurndown overrides baseloadMinTurndown for that unit.
  // How a brick store fits one unit: { share, factor } — the share of the unit's energy the store can
  // deliver and the brick it takes per kWh delivered, relative to the store's priced swing (≥ 1).
  // A designed unit may set its own storeShare and steamShare (designs.units.<unit>.storeShare).
  function storeFit(unit, cfg, d = null) {
    const g = cfg.heatGrades?.[unit] || {};
    const own = Number(d?.storeShare);
    const share = own >= 0 && own <= 1 && d?.storeShare != null ? own : g.storeShare ?? 1;
    // Steam-grade heat (steam ≤ share of the unit's energy) takes the brick's full swing and can ride a
    // salt store instead; only the rest meets the pinch.
    const steam = Math.min(share, Math.max(0, Number(d?.steamShare ?? g.steamShare) || 0));
    const out = (sh, f) => (steam > 0 ? { share: sh, factor: f, steam: Math.min(steam, sh) } : { share: sh, factor: f });
    if (!(g.pinchC > 0)) return out(share, 1);
    const { maxC, refSwingK, coldC } = cfg.thermal;
    if (!(maxC > (g.supplyC ?? g.pinchC))) return out(steam, 1);
    const swing = Math.min((maxC - g.pinchC) / (g.highShare > 0 ? g.highShare : 1), maxC - coldC);
    const high = Math.max(1, refSwingK / swing);
    return out(share, share > 0 ? (steam + (share - steam) * high) / share : 1);
  }

  function operatingProfile(pathway, cfgIn, designUnits = null) {
    if (!pathway?.flowsheet?.nodes?.length) return null;
    const cfg = mergeCfg(cfgIn);
    const key = cfg.profileKey + '|' + (designUnits ? JSON.stringify(designUnits) : '');
    const cached = profileCache.get(pathway);
    if (cached && cached.key === key) return cached.profile;
    const flexible = new Set(cfg.flexibleUnits);
    const thermal = new Set(cfg.thermalUnits);
    const modeById = new Map();
    let flexKWh = 0;
    let baseKWh = 0;
    let baseThermalKWh = 0;
    let storeBrickKWh = 0; // Σ heat-store kWh × the brick each takes (storeFit().factor)
    let energyDelta = 0;
    // Σ kWh × min turndown over baseload units, per block (battery-firmed / heat-store-firmed).
    let baseTurndownKWh = 0;
    let thermalTurndownKWh = 0;
    let steamKWh = 0; // the part of baseThermalKWh that is steam-grade (a salt store can carry it)
    let anySun = false;
    const flexCapexShare = {}; // converter id → share of its cost that is oversized for sun hours
    let heatFactor = null; // a designed unit that owns the pathway's purchased heat (DAC regeneration)
    const capex = { flex: {}, base: {} };
    for (const node of pathway.flowsheet.nodes) {
      if (node.kind !== 'converter') continue;
      const d = designUnits?.[node.unit];
      const forced = d?.flexible;
      const mode = forced === true ? 'flex' : forced === false ? 'base' : flexible.has(node.unit) ? 'flex' : 'base';
      modeById.set(node.id, mode);
      const recipeKWh = Number(node.kWhPerKg) || 0;
      const energyScale = cfg.unitEnergyScale[node.unit] ?? 1;
      const kWh = recipeKWh * energyScale;
      energyDelta += recipeKWh * (energyScale - 1);
      const t = Number(d?.minTurndown);
      const turndown = t >= 0 && t <= 1 ? t : cfg.baseloadMinTurndown;
      // A steady unit may have a section that runs by day only into a silo (a lime kiln held hot overnight,
      // a cement calciner filling a hot-meal silo): designs.units.<unit>.sunShare = { energy, capex }, the
      // shares of the unit's energy and cost that follow the sun. The rest stays steady.
      const sun = mode === 'base' && d?.sunShare ? d.sunShare : null;
      const sunE = sun ? Math.max(0, Math.min(1, Number(sun.energy) || 0)) : 0;
      const sunC = sun ? Math.max(0, Math.min(1, Number(sun.capex) || 0)) : 0;
      const steadyKWh = kWh * (1 - sunE);
      if (sunE > 0) { flexKWh += kWh * sunE; anySun = true; }
      flexCapexShare[node.id] = mode === 'flex' ? 1 : sunC;
      if (mode === 'flex') flexKWh += kWh;
      else if (d?.thermal === false ? false : thermal.has(node.unit) || d?.thermal === true) {
        // The store serves what it can reach; the rest of the unit's energy is firmed like any steady load.
        const fit = storeFit(node.unit, cfg, d);
        baseThermalKWh += steadyKWh * fit.share;
        storeBrickKWh += steadyKWh * fit.share * fit.factor;
        steamKWh += steadyKWh * (fit.steam || 0);
        thermalTurndownKWh += steadyKWh * fit.share * turndown;
        baseKWh += steadyKWh * (1 - fit.share);
        baseTurndownKWh += steadyKWh * (1 - fit.share) * turndown;
      } else {
        baseKWh += steadyKWh;
        baseTurndownKWh += steadyKWh * turndown;
      }
      if (Number(d?.heatFactor) >= 0 && heatFactor == null) heatFactor = Number(d.heatFactor);
      const cls = UNIT_TECH[node.unit] || 'process';
      const capexFactor = Number(d?.capexFactor) > 0 ? d.capexFactor : 1;
      const unitUsd = (Number(node.capexUsdPerKgDay) || 0) * capexFactor;
      capex.flex[cls] = (capex.flex[cls] || 0) + unitUsd * flexCapexShare[node.id];
      capex.base[cls] = (capex.base[cls] || 0) + unitUsd * (1 - flexCapexShare[node.id]);
    }
    // Purchased heat (DAC regeneration) follows the flexible DAC units when there are any; a designed
    // DAC scales it (designs.units.<unit>.heatFactor).
    const hasFlex = anySun || [...modeById.values()].includes('flex');
    const recipeHeat = Number(pathway.heatKWhPerKg) || 0;
    const heat = recipeHeat * (heatFactor ?? 1);
    energyDelta += heat - recipeHeat;
    if (heat > 0) {
      if (hasFlex) flexKWh += heat;
      else { baseThermalKWh += heat; storeBrickKWh += heat; }
    }
    // Reconcile node energy with the recipe total (rounding in the flowsheet).
    // Brick per kWh the heat store delivers, relative to its priced swing (before the rescale below).
    const thermalStoreFactor = baseThermalKWh > 0 ? storeBrickKWh / baseThermalKWh : 1;
    const nodeTotal = flexKWh + baseKWh + baseThermalKWh;
    const recipeTotal = (Number(pathway.electricityKWhPerKg) || 0) + recipeHeat + energyDelta;
    if (nodeTotal > 0 && recipeTotal > 0) {
      const scale = recipeTotal / nodeTotal;
      flexKWh *= scale;
      baseKWh *= scale;
      baseThermalKWh *= scale;
      steamKWh *= scale;
      // The turndown weights scale with the energy they weigh, or the weighted turndown would drift
      // by 1/scale (a recipe at 0.6× its units' energy would ask its steady units for 117%).
      baseTurndownKWh *= scale;
      thermalTurndownKWh *= scale;
    }
    const flexShareByClass = {};
    for (const cls of new Set([...Object.keys(capex.flex), ...Object.keys(capex.base)])) {
      const f = capex.flex[cls] || 0;
      const b = capex.base[cls] || 0;
      flexShareByClass[cls] = f + b > 0 ? f / (f + b) : 0;
    }
    const buffers = [];
    for (const edge of pathway.flowsheet.edges || []) {
      if (edge.kind !== 'material') continue;
      if (modeById.get(edge.from) !== 'flex' || modeById.get(edge.to) !== 'base') continue;
      const substance = edge.substances?.[0]?.[0] || 'default';
      buffers.push({ from: edge.from, to: edge.to, substance, kgPerKg: Number(edge.kgPerKg) || 0 });
    }
    const profile = {
      flexKWh, baseKWh, baseThermalKWh, baseSteamKWh: steamKWh, thermalStoreFactor, flexShareByClass, buffers, energyDeltaKWhPerKg: energyDelta,
      // Converter id → 'flex' | 'base', for callers that price units one by one.
      modes: Object.freeze(Object.fromEntries(modeById)),
      // Converter id → the share of its cost oversized for sun hours (1 flex, 0 steady, between for a day section).
      flexCapexShare: Object.freeze(flexCapexShare),
      // Energy-weighted minimum turndown of the baseload block (null: the config default applies).
      baseMinTurndown: baseKWh > 0 && designUnits ? baseTurndownKWh / baseKWh : null,
      thermalMinTurndown: baseThermalKWh > 0 && designUnits ? thermalTurndownKWh / baseThermalKWh : null,
      hasFlex,
      hasBase: [...modeById.values()].includes('base'),
    };
    profileCache.set(pathway, { key, profile });
    return profile;
  }

  // ------------------------------------------------------------------ site solar
  function dayLengthHours(latitudeDeg, dayOfYear) {
    const decl = (23.44 * Math.PI / 180) * Math.sin((2 * Math.PI * (284 + dayOfYear)) / 365);
    const lat = (Math.max(-66, Math.min(66, Number(latitudeDeg) || 0)) * Math.PI) / 180;
    const x = Math.max(-1, Math.min(1, -Math.tan(lat) * Math.tan(decl)));
    return (2 * Math.acos(x) * 180) / Math.PI / 15;
  }

  // ------------------------------------------------------------------ array geometry
  // A site's solar is frozen for one mounting (PVGIS: fixed, ~20° tilt, free-standing, 14% system
  // loss). A designed array (cfg.array, from engine/designs/solar-array.js) may be mounted differently:
  // laid flat, in low east-west tents, or on single-axis trackers. Its typical days are derived from the
  // frozen ones by the standard monthly-mean-day method (Duffie & Beckman, Solar Engineering of Thermal
  // Processes, ch. 1–2):
  //   1. find the month's daily horizontal irradiation H whose transposition onto the frozen mounting
  //      gives the frozen in-plane irradiation (Erbs monthly diffuse fraction; Collares-Pereira & Rabl
  //      hourly distribution; Hay–Davies sky diffuse; ground albedo);
  //   2. transpose the same day onto the designed mounting, with the glass's incidence-angle loss
  //      (Martin & Ruiz) and the cell temperature the mounting gives (ΔT ∝ irradiance);
  //   3. scale the frozen yield by designed ÷ frozen, both with the same optics and their own thermals.
  // So the frozen PVGIS yield stays the anchor and only the ratio is modelled. Checked against PVGIS
  // itself at six sites, 13–41° latitude (data/pvgis-mount-check.json, tests/array-geometry.test.js):
  // flat, east-west and rear-insulated flat arrays within 2% a year, an ideal tracker within 3.5%.
  const GSC_KW_M2 = 1.367;
  const RAD = Math.PI / 180;
  const ARRAY_DEFAULTS = Object.freeze({
    mount: 'fixed', // 'fixed' (equator-facing rows) | 'east-west' (tents, half the modules each way) | 'flat' | 'tracker' (horizontal N–S axis)
    tiltDeg: 20,
    gcr: 0.4, // ground coverage ratio (module area ÷ land): sets a tracker's backtracking
    maxAngleDeg: 60, // tracker rotation limit
    albedo: 0.2,
    iamAr: 0.16, // Martin–Ruiz angular-loss coefficient, AR-coated glass
    diffuseIam: 0.95,
    tempCoeffPerK: -0.0035, // module power per K
    thermalKPerKWm2: 25, // cell temperature rise above air per kW/m² in the plane (free-standing racks)
    ambientC: 28, // daytime air temperature where a site row has no monthly air temperatures
    daytimeOffsetC: 4, // daytime air above the monthly 24-h mean (site.airMonthlyC, ERA5 2 m)
    lossFactor: 1, // every non-geometric loss of the designed array ÷ the frozen data's (system loss 14%)
  });
  // The frozen mounting when a site row does not say (test fixtures): PVGIS free-standing, 20°, equator-facing.
  const FROZEN_THERMAL = Object.freeze({ tempCoeffPerK: -0.0035, thermalKPerKWm2: 25 });

  function mergeArray(array) {
    if (!array) return null;
    const a = { ...ARRAY_DEFAULTS, ...array };
    a.key = [a.mount, a.tiltDeg, Number(a.azimuthDeg) || 0, a.gcr, a.maxAngleDeg, a.albedo, a.iamAr, a.diffuseIam, a.tempCoeffPerK, a.thermalKPerKWm2, a.ambientC, a.daytimeOffsetC, a.lossFactor].join(',');
    return a;
  }

  // Sun and sky for a month's mean day at |latitude| (the southern hemisphere mirrors the northern, so
  // azimuths are measured from the equator-facing direction, west positive).
  function meanDay(latitudeDeg, dayOfYear) {
    const south = latitudeDeg < 0;
    const decl = 23.45 * RAD * Math.sin((2 * Math.PI * (284 + dayOfYear)) / 365) * (south ? -1 : 1);
    const phi = Math.min(66, Math.abs(Number(latitudeDeg) || 0)) * RAD;
    const ws = Math.acos(Math.max(-1, Math.min(1, -Math.tan(phi) * Math.tan(decl))));
    const e0 = 1 + 0.033 * Math.cos((2 * Math.PI * dayOfYear) / 365);
    const h0 = (24 / Math.PI) * GSC_KW_M2 * e0 * (Math.cos(phi) * Math.cos(decl) * Math.sin(ws) + ws * Math.sin(phi) * Math.sin(decl));
    return { decl, phi, ws, e0, h0 };
  }

  // Half-hourly in-plane irradiance (kW/m²) of a mounting on a mean day with daily horizontal irradiation
  // hHoriz (kWh/m²). Returns the raw in-plane irradiance and the optically effective one (after the glass's
  // incidence-angle loss), each as its daily sum and the effective series.
  function planeOfArray(day, hHoriz, mount) {
    const { decl, phi, ws, e0, h0 } = day;
    const kt = Math.max(0.05, Math.min(0.9, hHoriz / Math.max(h0, 1e-9)));
    // Erbs et al. (1982) monthly-average diffuse fraction.
    const ktc = Math.max(0.3, Math.min(0.8, kt));
    const diffuseShare = ws <= 81.4 * RAD
      ? 1.391 - 3.56 * ktc + 4.189 * ktc ** 2 - 2.137 * ktc ** 3
      : 1.311 - 3.022 * ktc + 3.427 * ktc ** 2 - 1.821 * ktc ** 3;
    const hDiffuse = hHoriz * Math.max(0.05, Math.min(1, diffuseShare));
    // Collares-Pereira & Rabl (1979) hourly shares of the day's global and diffuse.
    const a = 0.409 + 0.5016 * Math.sin(ws - 60 * RAD);
    const b = 0.6609 - 0.4767 * Math.sin(ws - 60 * RAD);
    const denom = Math.sin(ws) - ws * Math.cos(ws);
    const iam = cos => (cos > 0 ? (1 - Math.exp(-cos / mount.iamAr)) / (1 - Math.exp(-1 / mount.iamAr)) : 0);
    const effective = new Float64Array(STEPS);
    const beams = new Float64Array(STEPS);
    const diffuses = new Float64Array(STEPS);
    const cosZs = new Float64Array(STEPS);
    for (let i = 0; i < STEPS; i += 1) {
      const w = 15 * RAD * ((i + 0.5) * DT - 12);
      if (Math.abs(w) >= ws) continue;
      const cosZ = Math.sin(phi) * Math.sin(decl) + Math.cos(phi) * Math.cos(decl) * Math.cos(w);
      if (!(cosZ > 0)) continue;
      const rd = (Math.PI / 24) * (Math.cos(w) - Math.cos(ws)) / denom;
      const global = Math.max(0, (a + b * Math.cos(w)) * rd * hHoriz);
      const diffuse = Math.min(global, Math.max(0, rd * hDiffuse));
      const beam = global - diffuse;
      cosZs[i] = cosZ;
      diffuses[i] = diffuse;
      beams[i] = beam;
    }
    let rawSum = 0;
    let effSum = 0;
    const faces = mount.mount === 'east-west' ? [-90, 90] : mount.mount === 'fixed' ? [Number(mount.azimuthDeg) || 0] : [0];
    for (let i = 0; i < STEPS; i += 1) {
      const cosZ = cosZs[i];
      if (!(cosZ > 0)) continue;
      const w = 15 * RAD * ((i + 0.5) * DT - 12);
      const diffuse = diffuses[i];
      const beam = beams[i];
      const global = beam + diffuse;
      const ai = Math.min(1, beam / (GSC_KW_M2 * e0 * cosZ)); // Hay–Davies anisotropy index
      // Sun's east-west component (west positive) in the plane normal to a north-south axis.
      const sunEW = Math.cos(decl) * Math.sin(w);
      const onSurface = (tilt, azimuth) => {
        const cb = Math.cos(tilt);
        const sb = Math.sin(tilt);
        const cosT = Math.sin(decl) * Math.sin(phi) * cb - Math.sin(decl) * Math.cos(phi) * sb * Math.cos(azimuth)
          + Math.cos(decl) * Math.cos(phi) * cb * Math.cos(w) + Math.cos(decl) * Math.sin(phi) * sb * Math.cos(azimuth) * Math.cos(w)
          + Math.cos(decl) * sb * Math.sin(azimuth) * Math.sin(w);
        const rb = Math.max(0, cosT) / Math.max(cosZ, 0.05);
        const direct = (beam + diffuse * ai) * rb; // beam + circumsolar
        const sky = diffuse * (1 - ai) * (1 + cb) / 2;
        const ground = global * mount.albedo * (1 - cb) / 2;
        return { raw: direct + sky + ground, eff: direct * iam(cosT) + (sky + ground) * mount.diffuseIam };
      };
      let raw = 0;
      let eff = 0;
      if (mount.mount === 'tracker') {
        // Ideal rotation about the horizontal north-south axis, backtracked so rows do not shade each
        // other (Anderson & Mikofski, NREL/TP-5K00-76626), within the rotation limit.
        let r = Math.atan2(sunEW, cosZ);
        const c = Math.abs(Math.cos(r)) / Math.max(mount.gcr, 1e-6);
        if (c < 1) r -= Math.sign(r) * Math.acos(c);
        const limit = mount.maxAngleDeg * RAD;
        r = Math.max(-limit, Math.min(limit, r));
        ({ raw, eff } = onSurface(Math.abs(r), Math.sign(r) * 90 * RAD));
      } else {
        const tilt = (mount.mount === 'flat' ? 0 : mount.tiltDeg) * RAD;
        for (const az of faces) {
          const s = onSurface(tilt, az * RAD);
          raw += s.raw / faces.length;
          eff += s.eff / faces.length;
        }
      }
      effective[i] = eff;
      rawSum += raw * DT;
      effSum += eff * DT;
    }
    return { effective, rawSum, effSum };
  }

  // The frozen mounting of a site row: PVGIS tilt and azimuth (0 = south, ±180 = north), turned to the
  // equator-relative azimuth the geometry uses.
  function frozenMount(site) {
    const tiltDeg = Number.isFinite(Number(site.pvTiltDeg)) && site.pvTiltDeg != null ? Number(site.pvTiltDeg) : 20;
    const az = Number(site.pvAzimuthDeg) || 0;
    // Southern hemisphere: equator-facing is north (±180), and west stays west (PVGIS 135 = north-west → +45).
    const azimuthDeg = Number(site.latitude) < 0 ? Math.sign(az || 1) * 180 - az : az;
    return mergeArray({ mount: 'fixed', tiltDeg, azimuthDeg, ...FROZEN_THERMAL });
  }

  // Daily horizontal irradiation (kWh/m²) whose transposition onto `mount` gives in-plane `target`.
  function horizontalFor(day, mount, target) {
    let lo = 0.05 * day.h0;
    let hi = 0.9 * day.h0;
    for (let it = 0; it < 24; it += 1) {
      const mid = (lo + hi) / 2;
      if (planeOfArray(day, mid, mount).rawSum < target) lo = mid; else hi = mid;
    }
    return (lo + hi) / 2;
  }

  // Thermal factor summed with the effective irradiance: Σ G·(1 + γ·(T_air + k·G − 25))·dt.
  function thermalSum(effective, m) {
    let sum = 0;
    for (let i = 0; i < STEPS; i += 1) {
      const g = effective[i];
      if (g > 0) sum += g * Math.max(0, 1 + m.tempCoeffPerK * (m.ambientC + m.thermalKPerKWm2 * g - 25)) * DT;
    }
    return sum;
  }

  // Typical days of a designed array at a site: per month, energy (kWh/kWp·day at the load bus) and the
  // half-hourly profile (kW/kWp), from the site's frozen monthly yield.
  function arrayMonths(site, arrayIn) {
    const array = mergeArray(arrayIn);
    const frozen = frozenMount(site);
    // Daytime air per month: the site's monthly mean plus an offset, else one value. Both mountings share
    // it, so it matters through their different temperature coefficients and ventilation only.
    const air = Array.isArray(site.airMonthlyC) && site.airMonthlyC.length === 12 ? site.airMonthlyC.map(t => Number(t) + array.daytimeOffsetC) : null;
    const annual = Number(site.pvKWhPerKWpDay) || 0;
    const monthly = Array.isArray(site.pvMonthlyKWhPerKWpDay) && site.pvMonthlyKWhPerKWpDay.length === 12
      ? site.pvMonthlyKWhPerKWpDay.map(Number)
      : new Array(12).fill(annual);
    const poa = Array.isArray(site.pvMonthlyPoaKWhPerM2Day) && site.pvMonthlyPoaKWhPerM2Day.length === 12
      ? site.pvMonthlyPoaKWhPerM2Day.map(Number)
      : monthly.map(e => e / 0.79); // PVGIS performance ratio of the frozen sites: 0.76–0.80
    return monthly.map((frozenEnergy, m) => {
      const day = meanDay(site.latitude, MID_MONTH_DAY[m]);
      const ambientC = air ? air[m] : array.ambientC;
      const frozenHere = { ...frozen, ambientC };
      const h = horizontalFor(day, frozen, poa[m]);
      const ref = thermalSum(planeOfArray(day, h, frozen).effective, frozenHere);
      const designed = planeOfArray(day, h, array).effective;
      const p = new Float64Array(STEPS);
      let energy = 0;
      const scale = ref > 0 ? (frozenEnergy / ref) * array.lossFactor : 0;
      for (let i = 0; i < STEPS; i += 1) {
        const g = designed[i];
        if (!(g > 0)) continue;
        p[i] = scale * g * Math.max(0, 1 + array.tempCoeffPerK * (ambientC + array.thermalKPerKWm2 * g - 25));
        energy += p[i] * DT;
      }
      return { days: MONTH_DAYS[m], energy, profile: p, horizontalKWhPerM2Day: h };
    });
  }

  // A site's annual yield (kWh/kWp·day at the load bus) under a designed array; the frozen yield without one.
  function siteYieldKWhPerKWpDay(site, cfgIn) {
    const cfg = mergeCfg(cfgIn);
    if (!cfg.array) return Number(site.pvKWhPerKWpDay) || 0;
    return siteSolar(site, cfg).annualKWhPerKWp / 365;
  }

  // Typical-day PV output (kW per kWp) per month: a half-sine over the effective day whose
  // integral equals that month's E_d; with a designed array (cfg.array), its modelled days.
  function monthlyProfiles(site, cfg) {
    if (cfg.array) return arrayMonths(site, cfg.array);
    const annual = Number(site.pvKWhPerKWpDay) || 0;
    const monthly = Array.isArray(site.pvMonthlyKWhPerKWpDay) && site.pvMonthlyKWhPerKWpDay.length === 12
      ? site.pvMonthlyKWhPerKWpDay.map(Number)
      : new Array(12).fill(annual);
    return monthly.map((energy, m) => {
      const day = dayLengthHours(site.latitude, MID_MONTH_DAY[m]) * cfg.solarDayFraction;
      const start = 12 - day / 2;
      const p = new Float64Array(STEPS);
      let sum = 0;
      for (let i = 0; i < STEPS; i += 1) {
        const t = (i + 0.5) * DT;
        const x = (t - start) / day;
        p[i] = x > 0 && x < 1 ? Math.sin(Math.PI * x) : 0;
        sum += p[i] * DT;
      }
      const scale = sum > 0 ? energy / sum : 0;
      for (let i = 0; i < STEPS; i += 1) p[i] *= scale;
      return { days: MONTH_DAYS[m], energy, profile: p };
    });
  }

  const solarCache = new Map();
  const solarBySite = new WeakMap(); // site object → { fraction, solar } fast path
  function siteSolar(site, cfg) {
    const hit = solarBySite.get(site);
    const shape = cfg.array ? cfg.array.key : cfg.solarDayFraction;
    if (hit && hit.fraction === shape) return hit.solar;
    const key = `${site.id}|${site.latitude}|${site.pvKWhPerKWpDay}|${shape}` + (cfg.array ? `|${site.pvTiltDeg}|${site.pvAzimuthDeg}|${(site.airMonthlyC || []).join()}` : '');
    if (solarCache.has(key)) {
      solarBySite.set(site, { fraction: shape, solar: solarCache.get(key) });
      return solarCache.get(key);
    }
    const months = monthlyProfiles(site, cfg);
    // Flexible curve: kWh/kWp·yr usable by a load capped at r kW per kWp.
    const flexUsed = R_GRID.map(r => months.reduce((sum, m) => {
      let used = 0;
      for (let i = 0; i < STEPS; i += 1) used += Math.min(m.profile[i], r) * DT;
      return sum + m.days * used;
    }, 0));
    const annualKWhPerKWp = months.reduce((sum, m) => sum + m.days * m.energy, 0);
    // A firmed unit cannot stop at night, so in each month it runs at one steady rate u (≤ 1, in kW
    // per kW of nameplate) around the clock: the highest u whose daily energy balance closes,
    //   Σ min(k·pv, u)·dt + η · Σ max(k·pv − u, 0)·dt ≥ 24·u,
    // with the store covering 24·u − Σ min(k·pv, u)·dt overnight. Per store round-trip efficiency η and
    // k: the monthly rates, annual output factor, worst-month rate and the store that worst night
    // needs (kWh per kW). Memoized so a plant design is O(grid), not O(grid × months).
    const storeCurves = new Map();
    const curvesFor = eta => {
      if (storeCurves.has(eta)) return storeCurves.get(eta);
      const outputFactor = new Float64Array(K_GRID.length);
      const storeNeed = new Float64Array(K_GRID.length);
      const worstMonth = new Float64Array(K_GRID.length);
      const monthRate = [];
      K_GRID.forEach((k, i) => {
        let served = 0;
        let days = 0;
        let need = 0;
        let worst = 1;
        const rates = new Float64Array(12);
        months.forEach((m, mi) => {
          const balance = u => {
            let direct = 0;
            let surplus = 0;
            for (let s = 0; s < STEPS; s += 1) {
              const pv = k * m.profile[s];
              direct += Math.min(pv, u) * DT;
              surplus += Math.max(pv - u, 0) * DT;
            }
            return { direct, ok: direct + eta * surplus >= 24 * u };
          };
          let lo = 0;
          let hi = 1;
          if (balance(1).ok) lo = 1;
          else for (let it = 0; it < 30; it += 1) { const mid = (lo + hi) / 2; if (balance(mid).ok) lo = mid; else hi = mid; }
          rates[mi] = lo;
          served += m.days * lo;
          days += m.days;
          need = Math.max(need, 24 * lo - balance(lo).direct);
          worst = Math.min(worst, lo);
        });
        outputFactor[i] = served / days;
        storeNeed[i] = need;
        worstMonth[i] = worst;
        monthRate.push(rates);
      });
      const curves = { outputFactor, storeNeed, worstMonth, monthRate };
      storeCurves.set(eta, curves);
      return curves;
    };
    const solar = { months, flexUsed, annualKWhPerKWp, curvesFor };
    solarCache.set(key, solar);
    solarBySite.set(site, { fraction: shape, solar });
    return solar;
  }

  // ------------------------------------------------------------------ block designs
  // Flexible block: annual energy E (kWh), equipment capex at 24 h nameplate K24 ($), PV $/kWp.
  // ------------------------------------------------------------------ weather replay
  // Run a designed plant (designPlant().blocks) hour by hour through a real PV series (kW per kWp,
  // local solar time). Stores and intermediate buffers carry over between hours and days, so runs of
  // cloudy days empty them. The plant runs each hour at the highest rate u ≤ 1 that its PV, stores and
  // buffers allow; stored energy is spread evenly over the hours until the sun returns (tonight's
  // length is known; tomorrow's weather is not). A firmed block that cannot hold its minimum turndown
  // trips (u = 0 that hour).
  // Returns the realized output factor (mean u for firmed plants, delivered / nameplate for purely
  // sun-following ones), tripped hours, and the share of days with any trip.
  // monthOfHour[h] (0–11) picks the design's planned steady rate for that month.
  function replayWeather(blocks, pvKWperKWp, monthOfHour) {
    const n = pvKWperKWp.length;
    const { elec, heat, flex, buffers, hasBase, sizeKgPerDay } = blocks;
    const nameplateKgPerH = sizeKgPerDay / 24;
    if (!hasBase) {
      // Sun-following only: output is what the flexible units make from the PV they can use.
      let kg = 0;
      for (let h = 0; h < n; h += 1) kg += Math.min(flex.pvKWp * pvKWperKWp[h], flex.capKW) / Math.max(flex.kWhPerKg, 1e-12);
      return { outputFactor: kg / (nameplateKgPerH * n), trippedHours: 0, tripDayShare: 0 };
    }
    // Hours until PV returns (1 while the sun is up).
    const toSun = new Uint16Array(n);
    for (let h = n - 1, k = 1; h >= 0; h -= 1) {
      k = pvKWperKWp[h] > 0.02 ? 1 : k + 1;
      toSun[h] = Math.min(k, 48);
    }
    const usable = b => b.storeKWh * (b.store?.depthOfDischarge ?? 1);
    const st = { elec: usable(elec) / 2, heat: usable(heat) / 2 };
    const buf = buffers.map(b => b.capKg / 2);
    let served = 0;
    let tripped = 0;
    const tripDays = new Set();
    for (let h = 0; h < n; h += 1) {
      const g = pvKWperKWp[h];
      const made = flex.kWhPerKg > 0 ? Math.min(flex.pvKWp * g, flex.capKW) / flex.kWhPerKg : 0; // kg product-equivalent
      // Planned steady rate this month; the design sized its store for it.
      let u = blocks.monthRate ? blocks.monthRate[monthOfHour[h]] : 1;
      for (const b of [elec, heat]) if (b.loadKW > 0 && b.monthRate) u = Math.min(u, b.monthRate[monthOfHour[h]]);
      for (const [key, b] of [['elec', elec], ['heat', heat]]) {
        if (b.loadKW > 0) u = Math.min(u, (b.pvKWp * g + st[key] / toSun[h]) / b.loadKW);
      }
      buffers.forEach((b, i) => {
        if (b.kgPerKg > 0) u = Math.min(u, (buf[i] + made * b.kgPerKg) / (nameplateKgPerH * b.kgPerKg));
      });
      const floor = Math.max(elec.loadKW > 0 ? elec.minTurndown : 0, heat.loadKW > 0 ? heat.minTurndown : 0);
      if (u < floor - 1e-9) {
        u = 0;
        tripped += 1;
        tripDays.add(Math.floor(h / 24));
      }
      u = Math.max(0, Math.min(1, u));
      served += u;
      for (const [key, b] of [['elec', elec], ['heat', heat]]) {
        if (!(b.loadKW > 0)) continue;
        const net = b.pvKWp * g - u * b.loadKW; // kWh this hour
        const eta = b.store?.roundTrip ?? 1;
        st[key] = net >= 0 ? Math.min(usable(b), st[key] + net * eta) : Math.max(0, st[key] + net);
      }
      buffers.forEach((b, i) => {
        buf[i] = Math.max(0, Math.min(b.capKg, buf[i] + (made - u * nameplateKgPerH) * b.kgPerKg));
      });
    }
    return { outputFactor: served / n, trippedHours: tripped, tripDayShare: tripDays.size / (n / 24) };
  }

  function flexDesign(solar, energyKWhYr, k24Usd, pvUsdPerKWp) {
    if (!(energyKWhYr > 0)) return { pvKWp: 0, nameplateFactor: 1, fullLoadHoursPerDay: 24, ratio: null };
    const avgKW = energyKWhYr / 8760;
    let best = null;
    R_GRID.forEach((r, i) => {
      const used = solar.flexUsed[i];
      if (!(used > 0)) return;
      const pvKWp = energyKWhYr / used;
      const nameplateFactor = (r * pvKWp) / avgKW;
      const cost = pvKWp * pvUsdPerKWp + k24Usd * nameplateFactor;
      if (!best || cost < best.cost) {
        best = { cost, ratio: r, pvKWp, nameplateFactor, fullLoadHoursPerDay: used / 365 / r };
      }
    });
    return best;
  }

  // Baseload block on one store type: steady load L (kW), units capex K24 ($).
  // minTurndown: every month must hold the load at ≥ this fraction of full rate (night included).
  function baseDesign(solar, loadKW, k24Usd, pvUsdPerKWp, store, minTurndown = DEFAULTS.baseloadMinTurndown) {
    if (!(loadKW > 0)) return { pvKWp: 0, storeKWh: 0, outputFactor: 1, pvPerKW: 0, monthRate: null };
    let best = null;
    const curves = solar.curvesFor(store.roundTrip);
    K_GRID.forEach((k, i) => {
      if (curves.worstMonth[i] < minTurndown - 1e-9) return;
      const outputFactor = curves.outputFactor[i];
      const storeKWh = (curves.storeNeed[i] / store.depthOfDischarge) * loadKW;
      const pvKWp = k * loadKW;
      const cost = (pvKWp * pvUsdPerKWp + storeKWh * store.usdPerKWh + k24Usd) / Math.max(outputFactor, 1e-6);
      if (!best || cost < best.cost) best = { cost, pvKWp, storeKWh, outputFactor, pvPerKW: k, monthRate: curves.monthRate[i] };
    });
    // No k on the grid meets the turndown floor (very poor winter sun): take the most PV.
    if (!best) {
      const i = K_GRID.length - 1;
      best = {
        pvKWp: K_GRID[i] * loadKW,
        storeKWh: (curves.storeNeed[i] / store.depthOfDischarge) * loadKW,
        outputFactor: curves.outputFactor[i],
        pvPerKW: K_GRID[i],
        monthRate: curves.monthRate[i],
        belowTurndown: true,
      };
    }
    return best;
  }

  // ------------------------------------------------------------------ plant design
  // costs: { pvUsdPerKWp, batteryUsdPerKWh, thermalUsdPerKWh, bufferUsdPerKg?, capex24ByClass: {cls: $}, fixedUsd?,
  // weights? } — all already at this year's prices and this plant's size. fixedUsd: a yearly cost that does not
  // fall when the plant makes less (its crew), as solar capex at solar's yearly charge per $; it rides on output
  // like the units do, so the design weighs it too. weights: { equipment, battery, thermal, buffer }, each kind of
  // capital's yearly charge per $ (annuity, upkeep, replacement) relative to solar's, so the design minimises the
  // yearly cost per unit of output; without them every $ weighs the same (capital per unit of output).
  // Returns the cheaper of the two strategies.
  function designPlant(profile, site, sizeKgPerDay, costs, cfgIn) {
    const cfg = mergeCfg(cfgIn);
    const solar = siteSolar(site, cfg);
    const battery = { ...cfg.battery, usdPerKWh: costs.batteryUsdPerKWh ?? cfg.battery.usdPerKWh };
    // The heat block's store: a brick store at the brick this plant's heat takes, or a battery feeding the
    // heaters. Both are designed (below) and the cheaper plant per unit of output is kept.
    // Steam-grade heat rides a molten-salt store where that is cheaper per kWh than brick. Two plants are
    // then designed: salt for the steam with brick for the hotter heat, and salt for the steam with the
    // hotter heat moved to the battery block. The store is priced, aged and kept up as its mix.
    const brickUsd = costs.thermalUsdPerKWh ?? cfg.thermal.usdPerKWh;
    const saltUsd = costs.steamUsdPerKWh ?? cfg.steamStore.usdPerKWh;
    const steamFrac = profile.baseThermalKWh > 0 ? Math.min(1, (profile.baseSteamKWh || 0) / profile.baseThermalKWh) : 0;
    const onSalt = steamFrac > 0 && saltUsd < brickUsd;
    const storeFor = (p, saltFrac) => {
      const brickPart = brickUsd * ((p.thermalStoreFactor || 1) - saltFrac);
      const saltPart = saltUsd * saltFrac;
      const mix = (a, b) => (brickPart + saltPart > 0 ? (a * brickPart + b * saltPart) / (brickPart + saltPart) : a);
      return { ...cfg.thermal, usdPerKWh: brickPart + saltPart,
        lifeYears: mix(cfg.thermal.lifeYears, cfg.steamStore.lifeYears), fixedOmFrac: mix(cfg.thermal.fixedOmFrac, cfg.steamStore.fixedOmFrac) };
    };
    const variants = [{ profile, heatOnBattery: false, saltShare: onSalt ? steamFrac : 0 }];
    if (profile.baseThermalKWh > 0) variants.push({ profile, heatOnBattery: true, saltShare: 0 });
    if (onSalt && steamFrac < 1) {
      // Only the steam stays in the heat block; the rest joins the electric block with its turndown.
      const steam = profile.baseSteamKWh;
      const moved = profile.baseThermalKWh - steam;
      const tBase = profile.baseMinTurndown ?? cfg.baseloadMinTurndown;
      const tHeat = profile.thermalMinTurndown ?? cfg.baseloadMinTurndown;
      variants.push({ heatOnBattery: false, saltShare: 1, profile: { ...profile, baseKWh: profile.baseKWh + moved, baseThermalKWh: steam, thermalStoreFactor: 1, hasBase: true,
        baseMinTurndown: (tBase * profile.baseKWh + tHeat * moved) / (profile.baseKWh + moved), thermalMinTurndown: tHeat } });
    }
    const k24 = costs.capex24ByClass;
    const fixedUsd = Math.max(0, Number(costs.fixedUsd) || 0);
    const w = { equipment: 1, battery: 1, thermal: 1, buffer: 1 };
    for (const k of Object.keys(w)) if (Number(costs.weights?.[k]) > 0) w[k] = Number(costs.weights[k]);
    // The stores as the sizing sees them: at their weighted price.
    const sizeBattery = { ...battery, usdPerKWh: battery.usdPerKWh * w.battery };

    const split = share => {
      const flex = {};
      const base = {};
      for (const [cls, usd] of Object.entries(k24)) {
        const s = share(cls);
        flex[cls] = usd * s;
        base[cls] = usd * (1 - s);
      }
      return { flex, base };
    };
    const sum = obj => Object.values(obj).reduce((a, b) => a + b, 0);

    const candidates = [];
    for (const variant of variants) {
    const { heatOnBattery } = variant;
    // eslint-disable-next-line no-shadow
    const profile = variant.profile;
    const thermal = heatOnBattery ? battery : storeFor(profile, variant.saltShare);
    const sizeThermal = { ...thermal, usdPerKWh: thermal.usdPerKWh * (heatOnBattery ? w.battery : w.thermal) };
    const tag = { heatOnBattery, thermal, thermalStoreFactor: heatOnBattery ? 1 : profile.thermalStoreFactor || 1, saltStoreShare: heatOnBattery ? 0 : variant.saltShare };
    // Strategy A: sun-following flexible units, firmed baseload, buffered intermediates.
    {
      // costs.flexShareByClass: the sun-following share of each class from units priced one by one
      // (designed units on their own floor and scale law); else the recipe-capex share.
      const { flex, base } = split(cls => (costs.flexShareByClass?.[cls] ?? profile.flexShareByClass[cls]) || 0);
      const baseUsd = sum(base);
      const baseTotalKWh = Math.max(profile.baseKWh + profile.baseThermalKWh, 1e-12);
      // The steady blocks set the plant's output, so the fixed costs ride on them, split as their units are.
      const riding = baseUsd * w.equipment + fixedUsd;
      const baseElec = baseDesign(solar, (profile.baseKWh * sizeKgPerDay) / 24, riding * (profile.baseKWh / baseTotalKWh), costs.pvUsdPerKWp, sizeBattery, profile.baseMinTurndown ?? cfg.baseloadMinTurndown);
      const baseHeat = baseDesign(solar, (profile.baseThermalKWh * sizeKgPerDay) / 24, riding * (profile.baseThermalKWh / baseTotalKWh), costs.pvUsdPerKWp, sizeThermal, profile.thermalMinTurndown ?? cfg.baseloadMinTurndown);
      let outputFactor = Math.min(baseElec.outputFactor, baseHeat.outputFactor);
      const flexD = flexDesign(solar, profile.flexKWh * sizeKgPerDay * 365 * outputFactor, sum(flex) * w.equipment, costs.pvUsdPerKWp);
      // Steady units fed by sun-following ones can only run as fast as that month's supply: a buffer
      // covers the night, not a dark season. Each month's rate is the lower of the two.
      let monthRate = null;
      if (profile.hasBase && profile.hasFlex && flexD.ratio) {
        const needKWhPerDay = profile.flexKWh * sizeKgPerDay;
        let served = 0;
        monthRate = solar.months.map((m, mi) => {
          let usable = 0;
          for (let i = 0; i < STEPS; i += 1) usable += Math.min(m.profile[i], flexD.ratio) * DT;
          const u = Math.min(baseElec.monthRate?.[mi] ?? 1, baseHeat.monthRate?.[mi] ?? 1, (flexD.pvKWp * usable) / needKWhPerDay);
          served += m.days * u;
          return u;
        });
        outputFactor = served / 365;
      }
      const offHours = Math.max(0, 24 - flexD.fullLoadHoursPerDay);
      let bufferUsd = 0;
      const buffers = [];
      if (profile.hasBase) {
        const prices = costs.bufferUsdPerKg || cfg.bufferUsdPerKg;
        for (const b of profile.buffers) {
          const kg = b.kgPerKg * sizeKgPerDay * outputFactor * (offHours / 24);
          const usd = kg * (prices[b.substance] ?? prices.default);
          bufferUsd += usd;
          buffers.push({ substance: b.substance, kg, usd });
        }
      }
      const capexByClass = {};
      for (const cls of Object.keys(k24)) capexByClass[cls] = flex[cls] * flexD.nameplateFactor + base[cls];
      candidates.push({
        ...tag,
        strategy: profile.hasFlex ? 'sun-following' : 'firmed',
        // What replayWeather() needs to run this design through real hours.
        blocks: {
          elec: { loadKW: (profile.baseKWh * sizeKgPerDay) / 24, pvKWp: baseElec.pvKWp, storeKWh: baseElec.storeKWh, monthRate: baseElec.monthRate, store: battery, minTurndown: profile.baseMinTurndown ?? cfg.baseloadMinTurndown },
          heat: { loadKW: (profile.baseThermalKWh * sizeKgPerDay) / 24, pvKWp: baseHeat.pvKWp, storeKWh: baseHeat.storeKWh, monthRate: baseHeat.monthRate, store: thermal, minTurndown: profile.thermalMinTurndown ?? cfg.baseloadMinTurndown },
          flex: { pvKWp: flexD.pvKWp, capKW: (flexD.ratio || 0) * flexD.pvKWp, kWhPerKg: profile.flexKWh },
          buffers: profile.hasBase ? profile.buffers.map((b, i) => ({ substance: b.substance, kgPerKg: b.kgPerKg, capKg: buffers[i]?.kg || 0 })) : [],
          hasBase: profile.hasBase,
          monthRate,
          sizeKgPerDay,
        },
        outputFactor,
        pvKWp: flexD.pvKWp + baseElec.pvKWp + baseHeat.pvKWp,
        batteryKWh: baseElec.storeKWh + (heatOnBattery ? baseHeat.storeKWh : 0),
        thermalKWh: heatOnBattery ? 0 : baseHeat.storeKWh,
        bufferUsd,
        buffers,
        capexByClass,
        flexNameplateFactor: flexD.nameplateFactor,
        flexFullLoadHoursPerDay: profile.hasFlex ? flexD.fullLoadHoursPerDay : null,
      });
    }
    // Strategy B: everything runs 24 h, flexible units included, on PV + storage (no buffers).
    if (profile.hasFlex) {
      const elecKWh = profile.flexKWh + profile.baseKWh;
      const elecShare = elecKWh / Math.max(elecKWh + profile.baseThermalKWh, 1e-12);
      const all = sum(k24) * w.equipment + fixedUsd;
      const baseElec = baseDesign(solar, (elecKWh * sizeKgPerDay) / 24, all * elecShare, costs.pvUsdPerKWp, sizeBattery, profile.baseMinTurndown ?? cfg.baseloadMinTurndown);
      const baseHeat = baseDesign(solar, (profile.baseThermalKWh * sizeKgPerDay) / 24, all * (1 - elecShare), costs.pvUsdPerKWp, sizeThermal, profile.thermalMinTurndown ?? cfg.baseloadMinTurndown);
      candidates.push({
        ...tag,
        strategy: 'firmed',
        blocks: {
          elec: { loadKW: (elecKWh * sizeKgPerDay) / 24, pvKWp: baseElec.pvKWp, storeKWh: baseElec.storeKWh, monthRate: baseElec.monthRate, store: battery, minTurndown: profile.baseMinTurndown ?? cfg.baseloadMinTurndown },
          heat: { loadKW: (profile.baseThermalKWh * sizeKgPerDay) / 24, pvKWp: baseHeat.pvKWp, storeKWh: baseHeat.storeKWh, monthRate: baseHeat.monthRate, store: thermal, minTurndown: profile.thermalMinTurndown ?? cfg.baseloadMinTurndown },
          flex: { pvKWp: 0, capKW: 0, kWhPerKg: 0 },
          buffers: [],
          hasBase: true,
          sizeKgPerDay,
        },
        outputFactor: Math.min(baseElec.outputFactor, baseHeat.outputFactor),
        pvKWp: baseElec.pvKWp + baseHeat.pvKWp,
        batteryKWh: baseElec.storeKWh + (heatOnBattery ? baseHeat.storeKWh : 0),
        thermalKWh: heatOnBattery ? 0 : baseHeat.storeKWh,
        bufferUsd: 0,
        buffers: [],
        capexByClass: { ...k24 },
        flexNameplateFactor: 1,
        flexFullLoadHoursPerDay: 24,
      });
    }
    }
    for (const c of candidates) {
      const thermal = c.thermal;
      delete c.thermal;
      // thermalStoreFactor: brick per kWh against the priced store. saltStoreShare: the share of the heat
      // store's kWh held in molten salt (steam-grade heat); both set per candidate above.
      c.batteryUsd = c.batteryKWh * battery.usdPerKWh;
      c.thermalUsd = c.thermalKWh * thermal.usdPerKWh;
      c.storageUsd = c.batteryUsd + c.thermalUsd + c.bufferUsd;
      c.capexUsd = sum(c.capexByClass) + c.pvKWp * costs.pvUsdPerKWp + c.storageUsd;
      c.fixedUsd = fixedUsd;
      c.capexPerOutput = (c.capexUsd + fixedUsd) / Math.max(c.outputFactor, 1e-6);
      // The objective: weighted capital (solar-$ that cost the same per year) per unit of output.
      const weighted = sum(c.capexByClass) * w.equipment + c.pvKWp * costs.pvUsdPerKWp + c.batteryUsd * w.battery
        + c.thermalUsd * w.thermal + c.bufferUsd * w.buffer + fixedUsd;
      c.costPerOutput = weighted / Math.max(c.outputFactor, 1e-6);
      c.batteryLifeYears = battery.lifeYears;
      c.thermalLifeYears = thermal.lifeYears;
      c.storageFixedOmUsdPerYear = c.batteryUsd * battery.fixedOmFrac + c.thermalUsd * thermal.fixedOmFrac;
    }
    candidates.sort((a, b) => a.costPerOutput - b.costPerOutput);
    return { ...candidates[0], alternatives: candidates.map(c => ({ strategy: c.strategy, capexPerOutput: c.capexPerOutput, costPerOutput: c.costPerOutput, outputFactor: c.outputFactor })) };
  }

  return { DEFAULTS, ARRAY_DEFAULTS, UNIT_TECH, mergeCfg, mergeArray, operatingProfile, storeFit, replayWeather, siteSolar, siteYieldKWhPerKWpDay, arrayMonths, meanDay, planeOfArray, frozenMount, dayLengthHours, flexDesign, baseDesign, designPlant };
});
