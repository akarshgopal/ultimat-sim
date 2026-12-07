// Solar-matched alkaline electrolyzer — first-principles parametric design.
//
// Goal: the cheapest kg of H₂ from a stack that runs only while the sun shines (~6–8 full-load
// hours a day), fed by PV. Two things decide that:
//   • $ per kW of stack + balance of plant — built up from geometry and a bill of materials at
//     commodity prices, times per-part manufacturing factors and assembly labour (so the idiot
//     index is explicit and attackable part by part);
//   • kWh per kg — not one number at one operating point. The stack is wired to PV strings and
//     starts and stops every day, so the model runs it through a year of typical days (`solarYear`):
//       – cell voltage from the reversible voltage, Butler–Volmer activation at each electrode and
//         the ohmic resistance of separator, electrolyte and contacts, all functions of temperature;
//       – the operating point where the PV string's current–voltage curve meets the stack's (direct
//         coupling), or the array's maximum power less converter loss (DC-DC, rectifier);
//       – the stack's heat balance: it starts each morning near ambient, warms on its own losses,
//         and at atmospheric pressure the water vapour leaving with the gases caps its temperature;
//       – current lost to shunt paths, and the low-load cut-off where hydrogen crossing to the
//         oxygen side would pass the safety limit;
//       – voltage rise from operating hours and start-stop cycles, averaged over the life.
// Higher current density shrinks the stack per kW (cheaper) but raises cell voltage (more PV per
// kg). With cheap PV and low utilization the optimum moves to high current density;
// optimizeCurrentDensity() finds it per site with the solar-utilization model the company simulator
// uses.
//
// Screening estimate; every assumption is in DEFAULTS. Commodity prices come from data/bom.js.
(function exposeElectrolyzerDesign(root, factory) {
  const api = factory(
    typeof require === 'function' ? require('../../data/bom.js') : root.FoundryBom,
    typeof require === 'function' ? require('../utilization.js') : root.FoundryUtilization,
  );
  if (typeof module === 'object' && module.exports) module.exports = api;
  else (root.FoundryDesigns = root.FoundryDesigns || {})[api.id] = api;
})(globalThis, (Bom, Utilization) => {
  const F = 96485.33212; // C/mol
  const R_GAS = 8.314462; // J/mol·K
  const V_THERMONEUTRAL = 1.481; // V, HHV basis
  const M_H2 = 2.01588; // g/mol
  const HHV_KWH_PER_KG = 39.41;
  // Recipe basis per kg H₂/day and kWh per kg H₂: the TEA electrolyzer pack ($1,500/kW installed,
  // PEM-family) and the plant models' 52 kWh/kg.
  const RECIPE = Object.freeze({
    electrolyzer: Object.freeze({ usdPerKgDay: 3250, kWhPerKg: 52, pathwayId: 'green-hydrogen' }),
  });

  const DEFAULTS = Object.freeze({
    currentDensityAPerCm2: 0.6,
    // ---- cell voltage, 30 wt% KOH:  V = E_rev(T, P) + η_activation + j·(R_separator + R_gap + R_contact)
    // Activation is the lumped Tafel line of published zero-gap cells with a 0.5 mm Zirfon separator at
    // 80 °C and 1 bar (de Groot & Vreman, Electrochim. Acta 2021, Table 3: E = E_e + b·log₁₀(j/j₀) + R·j),
    // written η = (b/ln 10)·asinh(j / 2j₀) so it stays finite at low current; j₀ follows an Arrhenius law
    // and b the absolute temperature (their 30 → 80 °C pair: j₀ ×44, R 0.55 → 0.25 Ω·cm²; the 60 kJ/mol used here gives ×29).
    operatingTempC: 80, // lye temperature the cooler holds at full load
    electrodes: 'activated',
    electrodeTypes: Object.freeze({
      // Bare nickel (Kraglund, plain Ni): 155 mV/decade, ~2.05 V at 0.4 A/cm².
      plain: Object.freeze({ label: 'Bare nickel mesh', tafelVPerDecade: 0.155, j0: 0.49e-5, coatingUsdPerM2: 0 }),
      // Raney-type coated cathode (Kraglund, coated): 82 mV/decade, ~1.68 V at 0.4 A/cm².
      activated: Object.freeze({ label: 'Activated: Raney-type Ni coating', tafelVPerDecade: 0.082, j0: 2.2e-5, coatingUsdPerM2: 10 }),
    }),
    activationEaJPerMol: 60e3,
    // Real zero-gap cells show 0.23–0.76 Ω·cm² at 80 °C against 0.10–0.15 for the separator alone: bubbles
    // and an imperfect zero gap (de Groot & Vreman). The gap term is that excess, at 80 °C.
    gapOhmCm2: 0.17,
    contactOhmCm2: 0.03, // plates, mesh contacts (temperature-independent)
    // ---- current that makes no product
    // Parasitic current through the lye manifolds of a bipolar stack, as a leak current density. An
    // industrial 16 bar stack loses 11% of its power this way (Sakas et al. 2022); long, narrow lye
    // channels in a purpose-built atmospheric stack are taken to hold it to 1.3% of the current at full load.
    shuntACm2: 0.008,
    // Hydrogen reaching the oxygen side, mostly dissolved gas carried over by the mixed lye, as an
    // equivalent current density at 1 bar: H₂ in O₂ reaches 2% at 0.05 A/cm² (Haug et al. 2017, via Brauns
    // & Turek 2020). It grows about in proportion to pressure (2% at 0.5 A/cm² at 10 bar). Separate lye
    // cycles for the two sides cut it more than tenfold. The stack must stop below the current where
    // H₂ in O₂ would pass the limit: 2% is half the lower explosive limit.
    crossoverACm2: 0.0005,
    crossoverPerBar: 1,
    lyeCycles: 'separated', // 'mixed' | 'separated'
    separatedLyeFactor: 0.06,
    separatedLyeUsdPerKW: 2, // second pump, tank and level control
    h2InO2Limit: 0.02,
    // ---- heat, per kW of nameplate stack power
    heatCapacityKJPerKPerKW: 22, // plates, frames and the lye in cells, separators and piping
    heatLossWPerKPerKW: 1.2, // insulated stack and vessels to ambient
    ambientDayC: 30,
    ambientNightC: 18,
    // ---- wear: cell voltage rises with operating hours and with each start-stop cycle
    // Hours: a stack is spent at ~10% voltage rise after 60,000–80,000 h (IRENA 2020; EPRI): ~2 µV/h.
    wearMicroVPerHour: 2,
    // The stack is refurbished (new electrodes, separators and gaskets in the old plates) whenever wear
    // reaches this share of a new cell's voltage; the plant life is split into equal stack lives.
    refurbishAtWearFraction: 0.10,
    discountRate: 0.08, // for the present value of the refurbishments
    // Cycles: when a stack stops, its electrodes discharge through the lye manifolds and the cathode
    // oxidizes. Nickel electrodes degrade significantly after 5,000–10,000 start-stop cycles (Brauns &
    // Turek 2020), and a solar stack sees 9,000 in 25 years: unprotected, ~0.3 V over that many cycles.
    // Holding a small polarization current through the night (or sacrificial anodes on the plates, Kim
    // et al. 2022) keeps the cathode reduced.
    shutdownProtection: 'hold',
    shutdownProtections: Object.freeze({
      none: Object.freeze({ label: 'None: electrodes discharge every night', microVPerCycle: 40, holdACm2: 0 }),
      hold: Object.freeze({ label: 'Polarization current held through the night', microVPerCycle: 5, holdACm2: 0.001 }),
    }),
    holdVolts: 1.3, // cell voltage under the protective current
    holdBatteryUsdPerKWh: 150, // the small battery that feeds it
    // ---- auxiliaries, kWh per kg H₂ (cooler fans, gas drying, feedwater, controls; lye circulation is
    // under 0.1% of the energy), and the hydrogen burnt with the oxygen traces in the deoxidizer.
    auxKWhPerKg: 1.0,
    purificationLoss: 0.005,
    // ---- the PV string a direct-coupled stack hangs on (a 600 W TOPCon module: datasheet values)
    pvModule: Object.freeze({ voc: 53.3, isc: 14.19, vmp: 44.45, imp: 13.5, vocPerK: -0.0025, iscPerK: 0.00045, cellsInSeries: 72 }),
    cellsPerModule: null, // stack cells in series per PV module in the string; null = the best match
    // One match for the stack's whole life, or re-matched as wear raises its voltage. With refurbishment
    // holding wear under 10%, re-matching gains under 1% and is left out.
    retapOverLife: false,
    separator: 'pps',
    separators: Object.freeze({
      // ohmCm2At30C: area resistance in 30% KOH at 30 °C; crossoverFactor: gas passed against Zirfon.
      // Zirfon PERL UTP 500 (Agfa datasheet 2020): 0.28 Ω·cm² at 30 °C, 0.10 at 80–90 °C. Price: one weak
      // quote of ~$200/m²; diaphragms are ~40% of an alkaline stack's manufacturing cost (IEA 2026).
      zirfon: Object.freeze({ label: 'Zirfon-type (PPS mesh + ZrO₂)', usdPerM2: 200, ohmCm2At30C: 0.28, crossoverFactor: 1 }),
      // PPS cloth, as Chinese stacks use: 0.46 Ω·cm² at 30 °C for a 1 mm filled grade (Henkensmeier et al.
      // 2024); larger pores pass more gas. No public price: $8/m² is this model's assumption.
      pps: Object.freeze({ label: 'PPS cloth (cheap, more resistive, leakier)', usdPerM2: 8, ohmCm2At30C: 0.46, crossoverFactor: 3 }),
    }),
    cellAreaM2: 2.5, // active area per cell
    cellsPerStack: 250,
    frameFactor: 1.35, // plate/gasket area ÷ active area
    plateThicknessMm: 1.0, // Ni-plated carbon-steel bipolar plates
    // Per plate face. Daily shutdowns dissolve 8–82 µm of nickel anode per decade unless the electrodes are
    // kept polarized (Technical University of Denmark, Chem. Eng. J. 2025); 50 µm with protection.
    nickelPlatingUm: 50,
    electrodeNiKgPerM2: 0.35, // Ni mesh/foam per electrode (two per cell)
    gasketPolymerKgPerM2: 0.4,
    endPlateThicknessMm: 50,
    pressure: 'atmospheric', // 'atmospheric' | 'pressurized' (30 bar)
    // Balance of plant per kW: lye circulation, gas–lye separators, scrubbers, piping, skid.
    bop: Object.freeze({
      atmospheric: Object.freeze({ steelKgPerKW: 4, stainlessKgPerKW: 0.8, copperKgPerKW: 0.05, polymerKgPerKW: 0.3 }),
      pressurized: Object.freeze({ steelKgPerKW: 9, stainlessKgPerKW: 1.5, copperKgPerKW: 0.05, polymerKgPerKW: 0.3 }),
    }),
    coupling: 'direct-dc', // 'direct-dc' | 'dc-dc' | 'rectifier'
    couplings: Object.freeze({
      'direct-dc': Object.freeze({ label: 'PV strings wired straight to stacks', usdPerKW: 0, loss: 0, copperKgPerKW: 0.3 }), // its mismatch loss is computed by the year model
      'dc-dc': Object.freeze({ label: 'MPPT DC-DC converter', usdPerKW: 40, loss: 0.02, copperKgPerKW: 0.4 }),
      rectifier: Object.freeze({ label: 'Grid-style AC rectifier (transformer + thyristors)', usdPerKW: 120, loss: 0.04, copperKgPerKW: 1.0 }),
    }),
    concreteKgPerKW: 15, // light skid foundations (atmospheric, no building)
    // Manufacturing factors: finished part cost ÷ its raw-material cost.
    manufacturing: Object.freeze({
      plates: 2.0, // stamping + Ni plating at volume
      electrodes: 2.5, // expanded mesh / foam + activation
      gaskets: 3.0,
      endHardware: 2.0,
      bop: 3.0, // vessels, pumps, valves, piping fabrication
      civil: 1.5,
    }),
    labourUsdPerHour: 40,
    assemblyHoursPerStack: 30,
    assemblyHoursPerCell: 0.2,
    // Bought-in auxiliaries the stack cannot run without, $/kW: feedwater purification, gas drying and
    // deoxidation, gas analysers and controls, stack-group contactors, insulation; and the first KOH fill.
    auxiliariesUsdPerKW: 6,
    kohFillUsdPerKW: 1,
    installFactor: 1.15, // site install, commissioning, controls on top of equipment
    fixedOmFracPerYear: 0.02,
    lifeYears: 25,
  });

  // Named starting points. 'today' is calibrated to Chinese pressurized alkaline systems
  // (~$300–500/kW installed with rectifier); 'lean' is the solar-matched design target (DEFAULTS).
  const PRESETS = Object.freeze({
    today: Object.freeze({
      label: 'Today: pressurized alkaline (China-made)',
      params: Object.freeze({
        currentDensityAPerCm2: 0.3,
        pressure: 'pressurized',
        coupling: 'rectifier',
        operatingTempC: 85,
        auxiliariesUsdPerKW: 0, // inside its balance of plant
        kohFillUsdPerKW: 0,
        separator: 'pps',
        lyeCycles: 'separated',
        separatedLyeUsdPerKW: 0,
        shuntACm2: 0.02,
        nickelPlatingUm: 15,
        shutdownProtection: 'none',
        crossoverACm2: 0.00017, // calibrated: a 30 bar stack's minimum load is ~30% (World Bank; EPRI)
        cellAreaM2: 2.0,
        cellsPerStack: 300,
        plateThicknessMm: 2.0,
        electrodeNiKgPerM2: 0.8,
        bop: { pressurized: { steelKgPerKW: 15, stainlessKgPerKW: 3, copperKgPerKW: 0.3, polymerKgPerKW: 0.5 } },
        concreteKgPerKW: 40,
        // Chinese 5 MW systems were bid at $156–219/kW with balance of plant in 2023–26 (China Hydrogen
        // Bulletin; Hydrogen Insight); installed, with a rectifier, this lands near $380/kW.
        manufacturing: { plates: 5, electrodes: 6, gaskets: 6, endHardware: 4, bop: 4, civil: 2.5 },
        assemblyHoursPerStack: 600,
        assemblyHoursPerCell: 2,
        installFactor: 1.3,
      }),
    }),
    lean: Object.freeze({
      label: 'Lean solar-matched target: atmospheric, direct-DC, PPS cloth with separate lye cycles, activated electrodes, protected at night',
      params: Object.freeze({}),
    }),
  });

  const MERGED = new WeakSet();
  function merge(params = {}) {
    if (MERGED.has(params)) return params;
    const p = { ...DEFAULTS, ...params };
    p.manufacturing = { ...DEFAULTS.manufacturing, ...(params.manufacturing || {}) };
    for (const table of ['separators', 'electrodeTypes', 'couplings', 'shutdownProtections']) {
      p[table] = { ...DEFAULTS[table] };
      for (const [k, v] of Object.entries(params[table] || {})) p[table][k] = { ...(DEFAULTS[table][k] || {}), ...v };
    }
    p.pvModule = { ...DEFAULTS.pvModule, ...(params.pvModule || {}) };
    MERGED.add(p);
    p.bop = {
      atmospheric: { ...DEFAULTS.bop.atmospheric, ...(params.bop?.atmospheric || {}) },
      pressurized: { ...DEFAULTS.bop.pressurized, ...(params.bop?.pressurized || {}) },
    };
    return p;
  }

  function commodity(name) {
    return Bom.COMMODITIES[name].usdPerKg;
  }

  // 30 wt% KOH: ionic conductivity, S/cm (Gilliam et al. 2007: 0.63 at 25 °C, 1.38 at 80 °C).
  const lyeConductivity = tC => 0.63 + 0.75 * (tC - 25) / 55 - 0.00002 * (tC - 25) * (tC - 80);
  const PRESSURE_BAR = Object.freeze({ atmospheric: 1, pressurized: 30 });
  // Water vapour pressure over 30% KOH, bar (Antoine for water × the lye's activity, ~0.62).
  const lyeVapourBar = tC => 0.62 * Math.exp(11.676 - 3816.44 / (tC + 273.15 - 46.13));

  // Cell voltage (V) at current density j (A/cm²), lye temperature tC and accumulated wear (V).
  function cellVoltage(j, p, tC = p.operatingTempC, wearV = 0) {
    const sep = p.separators[p.separator] || p.separators.zirfon;
    const el = p.electrodeTypes[p.electrodes] || p.electrodeTypes.activated;
    const T = tC + 273.15;
    const bar = PRESSURE_BAR[p.pressure] || 1;
    // Reversible voltage: falls 0.85 mV/K; rises with gas pressure (1.5 mol of gas per mol of H₂).
    const eRev = 1.229 - 0.00085 * (tC - 25) + (R_GAS * T / (2 * F)) * 1.5 * Math.log(bar);
    const j0 = el.j0 * Math.exp(-(p.activationEaJPerMol / R_GAS) * (1 / T - 1 / 353.15));
    const activation = (el.tafelVPerDecade * (T / 353.15) / Math.LN10) * Math.asinh(Math.max(j, 0) / (2 * j0));
    const k = lyeConductivity(tC);
    const ohm = sep.ohmCm2At30C * lyeConductivity(30) / k + p.gapOhmCm2 * lyeConductivity(80) / k + p.contactOhmCm2;
    return eRev + activation + j * ohm + wearV;
  }

  // Share of the current that makes hydrogen: the rest runs through the lye manifolds.
  function faradaicEfficiency(j, p) {
    return j > 0 ? Math.max(0, 1 - p.shuntACm2 / j) : 0;
  }
  // Lowest current density the stack may run at: below it H₂ in O₂ passes the limit (2 mol of H₂ per mol of O₂).
  function minCurrentDensity(p) {
    const sep = p.separators[p.separator] || p.separators.zirfon;
    const bar = PRESSURE_BAR[p.pressure] || 1;
    const cross = p.crossoverACm2 * sep.crossoverFactor * (1 + p.crossoverPerBar * (bar - 1)) * (p.lyeCycles === 'separated' ? p.separatedLyeFactor : 1);
    return 2 * cross / p.h2InO2Limit;
  }

  // One PV module of the string: current (A) at voltage v, irradiance g (kW/m²) and cell temperature,
  // from its datasheet points (an explicit single-exponential model).
  function moduleCurve(mod) {
    const c2 = (mod.vmp / mod.voc - 1) / Math.log(1 - mod.imp / mod.isc);
    const c1 = (1 - mod.imp / mod.isc) * Math.exp(-mod.vmp / (c2 * mod.voc));
    const nVt = mod.cellsInSeries * 1.1 * 0.02569;
    const current = (v, g, tc) => {
      const voc = mod.voc * (1 + mod.vocPerK * (tc - 25)) + nVt * Math.log(g);
      return Math.max(0, mod.isc * g * (1 + mod.iscPerK * (tc - 25)) * (1 - c1 * (Math.exp(v / (c2 * voc)) - 1)));
    };
    const mpp = (g, tc) => {
      let best = 0;
      for (let v = 0.5 * mod.voc; v < 1.15 * mod.voc; v += mod.voc / 400) best = Math.max(best, v * current(v, g, tc));
      return best;
    };
    return { current, mpp };
  }

  // The site the design's year is run on unless one is given: 24° latitude, the simulator's reference
  // 2,000 kWh/kWp·yr.
  const REFERENCE_SITE = Object.freeze({ id: 'reference-24N', latitude: 24, pvKWhPerKWpDay: 2000 / 365 });
  const PVGIS_LOSS = 0.14; // the site yields are after this; the module sees the irradiance before it

  // A year of typical days for one PV module and the stack cells hung on it, at a given wear.
  // Returns per kg H₂: the array's available (maximum-power) energy, the energy the stack took, and what
  // was lost to coupling and to hours below minimum load; plus hours, cycles and mean temperature.
  function runYear(p, months, cellsPerModule, wearV) {
    const mod = p.pvModule;
    const curve = moduleCurve(mod);
    const coupling = p.couplings[p.coupling] || p.couplings['direct-dc'];
    const direct = p.coupling === 'direct-dc';
    const bar = PRESSURE_BAR[p.pressure] || 1;
    const jMin = minCurrentDensity(p);
    const peak = months.reduce((m, x) => Math.max(m, ...x.profile), 0);
    // Electrode area per module so that the year's best half hour runs at the nameplate current density.
    // The stack is built once: its area and nameplate are a new stack's, whatever the wear.
    const vNom = cellVoltage(p.currentDensityAPerCm2, p, p.operatingTempC, 0);
    const areaCm2 = direct
      ? mod.imp * peak / p.currentDensityAPerCm2
      : (mod.vmp * mod.imp * peak * (1 - coupling.loss)) / (cellsPerModule * vNom * p.currentDensityAPerCm2);
    const nomKW = cellsPerModule * areaCm2 * p.currentDensityAPerCm2 * vNom / 1000;
    const heatCap = p.heatCapacityKJPerKPerKW * nomKW;
    const out = { kg: 0, mppKWh: 0, stackKWh: 0, offKWh: 0, hours: 0, tempHours: 0, jMax: 0, peakKW: nomKW };
    for (const m of months) {
      let T = p.ambientNightC + 5;
      // The day is repeated until its starting temperature has settled; the last pass is counted.
      for (let pass = 0; pass < 3; pass += 1) {
        for (let i = 0; i < m.profile.length; i += 1) {
          const dtH = 24 / m.profile.length;
          const pk = m.profile[i]; // kW per kWp at the plant's bus
          const g = pk / (1 - PVGIS_LOSS);
          const ta = pk > 0 ? p.ambientDayC : p.ambientNightC;
          let I = 0;
          let V = 0;
          const busW = pk * mod.vmp * mod.imp; // the array's maximum power at the bus, per module
          if (pk > 0.005) {
            if (direct) {
              const tc = ta + 25 * g;
              // What the losses ahead of the bus take is taken off the module's current.
              const derate = busW / Math.max(curve.mpp(g, tc), 1e-9);
              let lo = 0;
              let hi = mod.isc * g * 1.05 * derate;
              for (let it = 0; it < 30; it += 1) {
                const mid = (lo + hi) / 2;
                if (derate * curve.current(cellsPerModule * cellVoltage(mid / areaCm2, p, T, wearV), g, tc) > mid) lo = mid; else hi = mid;
              }
              I = lo;
            } else {
              // A converter holds the array at maximum power: solve V(I)·I = power delivered.
              const target = busW * (1 - coupling.loss);
              let lo = 0;
              let hi = target / (cellsPerModule * 1.2);
              for (let it = 0; it < 30; it += 1) {
                const mid = (lo + hi) / 2;
                if (cellsPerModule * cellVoltage(mid / areaCm2, p, T, wearV) * mid < target) lo = mid; else hi = mid;
              }
              I = lo;
            }
            V = cellsPerModule * cellVoltage(I / areaCm2, p, T, wearV);
          }
          const j = I / areaCm2;
          const run = j >= jMin && j > 0;
          if (pass === 2) {
            out.mppKWh += m.days * busW * dtH / 1000;
            if (run) {
              out.kg += m.days * faradaicEfficiency(j, p) * I * dtH * 3600 / (2 * F) * (M_H2 / 1000) * cellsPerModule;
              out.stackKWh += m.days * V * I * dtH / 1000;
              out.hours += m.days * dtH;
              out.tempHours += m.days * dtH * T;
              out.jMax = Math.max(out.jMax, j);
            } else if (pk > 0.005) out.offKWh += m.days * busW * dtH / 1000;
          }
          // Heat balance over the step, kJ: ohmic and activation heat above the thermoneutral voltage, loss to
          // ambient, and the latent heat of the water vapour leaving with the gases.
          const seconds = dtH * 3600;
          const heat = run ? (V / cellsPerModule - V_THERMONEUTRAL) * I * cellsPerModule * seconds / 1000 : 0;
          const loss = p.heatLossWPerKPerKW * nomKW * (T - ta) * seconds / 1000;
          const pv = lyeVapourBar(T);
          const gasMol = run ? 1.5 * I * cellsPerModule * seconds / (2 * F) : 0;
          const evaporation = gasMol * (pv / Math.max(bar - pv, 0.05)) * 41;
          T = Math.min(p.operatingTempC, T + (heat - loss - evaporation) / heatCap);
        }
      }
    }
    out.cyclesPerYear = 365;
    return out;
  }

  // The stack's year on sunlight, averaged over its life. Wear raises the voltage from new to end of
  // life; a direct-coupled stack keeps the cells-per-module match that makes the most hydrogen overall.
  const yearCache = new Map();
  function solarYear(params = {}, site = REFERENCE_SITE, array = null) {
    const p = merge(params);
    const key = JSON.stringify([p.currentDensityAPerCm2, p.operatingTempC, p.electrodes, p.electrodeTypes, p.separator, p.separators, p.pressure, p.coupling, p.couplings,
      p.activationEaJPerMol, p.gapOhmCm2, p.contactOhmCm2, p.shuntACm2, p.crossoverACm2, p.crossoverPerBar, p.lyeCycles, p.separatedLyeFactor, p.h2InO2Limit, p.shutdownProtection, p.shutdownProtections,
      p.heatCapacityKJPerKPerKW, p.heatLossWPerKPerKW, p.ambientDayC, p.ambientNightC, p.wearMicroVPerHour, p.pvModule, p.cellsPerModule, p.retapOverLife, p.lifeYears, p.refurbishAtWearFraction,
      site.id, site.latitude, site.pvKWhPerKWpDay, array]);
    if (yearCache.has(key)) return yearCache.get(key);
    const months = Utilization.siteSolar(site, Utilization.mergeCfg(array ? { array } : null)).months;
    const sitePeak = months.reduce((m, x) => Math.max(m, ...x.profile), 0);
    const direct = p.coupling === 'direct-dc';
    const perCycle = (p.shutdownProtections[p.shutdownProtection] || p.shutdownProtections.none).microVPerCycle;
    // The best cells-per-module match at a given wear: whole cells per pair of modules (half-cell steps),
    // climbing from the match at that voltage. A converter needs no match.
    const stageAt = (wearV, fixedCells) => {
      if (!direct) return { cells: p.pvModule.vmp / cellVoltage(p.currentDensityAPerCm2, p), run: runYear(p, months, p.pvModule.vmp / cellVoltage(p.currentDensityAPerCm2, p), wearV) };
      if (fixedCells) return { cells: fixedCells, run: runYear(p, months, fixedCells, wearV) };
      const tried = new Map();
      const at = c => { if (!tried.has(c)) tried.set(c, runYear(p, months, c, wearV)); return tried.get(c); };
      let cells = Math.max(2, Math.round(2 * p.pvModule.vmp / cellVoltage(p.currentDensityAPerCm2, p, p.operatingTempC - 10, wearV)) / 2);
      for (let guard = 0; guard < 40; guard += 1) {
        const here = at(cells).kg;
        if (at(cells + 0.5).kg > here && at(cells + 0.5).kg >= at(cells - 0.5).kg) cells += 0.5;
        else if (cells > 2 && at(cells - 0.5).kg > here) cells -= 0.5;
        else break;
      }
      return { cells, run: at(cells) };
    };
    // New, mid-life and end of life (Simpson's rule), wear from the new stack's hours. The strings are
    // re-tapped as the stack ages (p.retapOverLife): a worn stack needs fewer cells per module.
    const fresh = stageAt(0, p.cellsPerModule);
    const lifeWear = (p.wearMicroVPerHour * fresh.run.hours + perCycle * fresh.run.cyclesPerYear) * p.lifeYears / 1e6;
    // Refurbished whenever wear reaches the limit: the plant life is that many equal stack lives.
    const wearLimit = p.refurbishAtWearFraction * cellVoltage(p.currentDensityAPerCm2, p);
    const stackLives = wearLimit > 0 ? Math.max(1, Math.ceil(lifeWear / wearLimit - 1e-9)) : 1;
    const endWear = lifeWear / stackLives;
    const keep = p.cellsPerModule || null; // a given match is kept for life; otherwise each stage is re-tapped
    let mid;
    let end;
    if (direct && !p.cellsPerModule && !p.retapOverLife) {
      // One match for the whole life: the one that makes the most hydrogen overall.
      let bestCells = null;
      let bestKg = -1;
      for (let c = fresh.cells - 4; c <= fresh.cells + 0.5; c += 0.5) {
        if (c < 2) continue;
        const kg = (runYear(p, months, c, 0).kg + 4 * runYear(p, months, c, endWear / 2).kg + runYear(p, months, c, endWear).kg) / 6;
        if (kg > bestKg) { bestKg = kg; bestCells = c; }
      }
      fresh.cells = bestCells;
      fresh.run = runYear(p, months, bestCells, 0);
      mid = stageAt(endWear / 2, bestCells);
      end = stageAt(endWear, bestCells);
    } else {
      mid = stageAt(endWear / 2, keep);
      end = stageAt(endWear, keep);
    }
    const mix = k => (fresh.run[k] + 4 * mid.run[k] + end.run[k]) / 6;
    const best = { cells: fresh.cells, endCells: end.cells, fresh: fresh.run, end: end.run, endWear, kg: mix('kg'), mppKWh: mix('mppKWh'), stackKWh: mix('stackKWh'), offKWh: mix('offKWh'), hours: mix('hours'), tempHours: mix('tempHours'), jMax: fresh.run.jMax };
    const result = {
      cellsPerModule: best.cells,
      endOfLifeCellsPerModule: best.endCells,
      kgPerKWpYear: best.kg / (p.pvModule.vmp * p.pvModule.imp / 1000),
      busKWhPerKWpYear: best.mppKWh / (p.pvModule.vmp * p.pvModule.imp / 1000),
      // Per kg H₂ over the life: the array's available energy, and what the stack drew of it.
      busKWhPerKg: best.mppKWh / best.kg,
      stackKWhPerKg: best.stackKWh / best.kg,
      capture: best.stackKWh / best.mppKWh, // of the array's maximum-power energy
      belowMinLoad: best.offKWh / best.mppKWh,
      newStackKWhPerKg: best.fresh.stackKWh / best.fresh.kg,
      endOfLifeStackKWhPerKg: best.end.stackKWh / best.end.kg,
      endOfLifeWearV: best.endWear,
      hoursPerYear: best.hours,
      meanTempC: best.tempHours / best.hours,
      peakCurrentDensity: best.jMax,
      peakKWPerKWp: best.fresh.peakKW / (p.pvModule.vmp * p.pvModule.imp / 1000),
      // Stack nameplate per kW of the array's best half hour at the bus: what the plant has to buy.
      stackKWPerBusKW: best.fresh.peakKW / (sitePeak * p.pvModule.vmp * p.pvModule.imp / 1000),
      stackLives,
      stackLifeYears: p.lifeYears / stackLives,
      minCurrentDensity: minCurrentDensity(p),
    };
    if (yearCache.size > 400) yearCache.delete(yearCache.keys().next().value);
    Object.freeze(result);
    yearCache.set(key, result);
    return result;
  }

  // Full design at the given parameters. Per-kW figures are per kW of DC stack input at nameplate.
  function design(params = {}, site = REFERENCE_SITE, array = null) {
    const p = merge(params);
    const j = p.currentDensityAPerCm2;
    const sep = p.separators[p.separator] || p.separators.zirfon;
    const coupling = p.couplings[p.coupling] || p.couplings['direct-dc'];
    const el = p.electrodeTypes[p.electrodes] || p.electrodeTypes.activated;
    const V = cellVoltage(j, p);
    const eta = faradaicEfficiency(j, p);
    // Energy per kg at the nameplate point (new stack, full load, operating temperature): what sizes the stack.
    const stackKWhPerKg = (V * 2 * F) / (M_H2 / 1000) / eta / 3.6e6;
    // Energy per kg the plant's PV has to supply: the array's available energy per kg over a year of
    // typical days and the stack's life (coupling, part load, warm-up, low-load cut-off, wear), plus auxiliaries.
    const year = solarYear(p, site, array);
    // Night-time protection: a small current at ~1.3 V per cell for the hours the stack is off, from a battery
    // charged by day. Per kW of nameplate: its power, the battery that carries a 16 h night, its energy per kg.
    const protection = p.shutdownProtections[p.shutdownProtection] || p.shutdownProtections.none;
    const holdKWPerKW = (protection.holdACm2 * p.holdVolts) / (j * V);
    const kgPerYearPerKW = year.hoursPerYear > 0 ? (year.kgPerKWpYear / year.peakKWPerKWp) : 0;
    const holdKWhPerKg = kgPerYearPerKW > 0 ? holdKWPerKW * (8760 - year.hoursPerYear) / 0.9 / kgPerYearPerKW : 0;
    const holdUsdPerKW = holdKWPerKW * 16 * p.holdBatteryUsdPerKWh;
    const kWhPerKg = (year.busKWhPerKg + p.auxKWhPerKg + holdKWhPerKg) / (1 - p.purificationLoss);
    const activeM2PerKW = 0.1 / (V * j); // 1 kW = V·j·1e4 W/m² × area
    const plateM2PerKW = activeM2PerKW * p.frameFactor;
    // Stack nameplate per kg/day of 24 h output, the basis the plant models size on: they oversize it by
    // peak over average bus power, so it is the bus energy that reaches the stack, at the stack's share
    // of the array's peak. (24 / stackKWhPerKg would be a new stack held at full load.)
    const stackKWPerKgDay = (year.busKWhPerKg / (1 - p.purificationLoss) / 24) * year.stackKWPerBusKW;
    const kgH2PerDayPerKW = 1 / stackKWPerKgDay;
    const stackKW = p.cellsPerStack * p.cellAreaM2 * V * j * 10; // kW per stack
    const steelDensity = 7850;
    const niDensity = 8900;

    // Bill of materials per kW; bought-in lines are appended below so the rows sum to installed $/kW.
    const bom = [];
    const add = (part, material, kg, manufacturing, note) => {
      const usdMaterials = kg * commodity(material);
      bom.push({ part, material, kg, usdMaterials, manufacturing, usd: usdMaterials * manufacturing, note });
    };
    const bought = (part, usd, note) => bom.push({ part, material: null, kg: null, usdMaterials: null, manufacturing: null, usd, note });
    add('Bipolar plates', 'steel', plateM2PerKW * (p.plateThicknessMm / 1000) * steelDensity, p.manufacturing.plates, `${p.plateThicknessMm} mm carbon steel, ${p.frameFactor}× active area`);
    add('Plate Ni plating', 'nickel', plateM2PerKW * 2 * (p.nickelPlatingUm / 1e6) * niDensity, p.manufacturing.plates, `${p.nickelPlatingUm} µm both faces`);
    add('Electrodes (Ni mesh)', 'nickel', activeM2PerKW * 2 * p.electrodeNiKgPerM2, p.manufacturing.electrodes, `${p.electrodeNiKgPerM2} kg/m² × anode + cathode`);
    const coatingUsdPerKW = activeM2PerKW * 2 * el.coatingUsdPerM2;
    add('Gaskets / frames', 'polymer', plateM2PerKW * p.gasketPolymerKgPerM2, p.manufacturing.gaskets, 'EPDM/PP frames');
    const endPlateKg = 2 * p.cellAreaM2 * p.frameFactor * (p.endPlateThicknessMm / 1000) * steelDensity * 1.15; // +15% tie rods
    add('End plates + tie rods', 'steel', endPlateKg / stackKW, p.manufacturing.endHardware, `${p.endPlateThicknessMm} mm plates, ${Math.round(stackKW)} kW stack`);
    const bop = p.bop[p.pressure] || p.bop.atmospheric;
    add('BoP vessels, piping, skid', 'steel', bop.steelKgPerKW, p.manufacturing.bop, `${p.pressure} lye loop, gas–lye separators`);
    add('BoP stainless (lye/gas)', 'stainless-steel', bop.stainlessKgPerKW, p.manufacturing.bop, 'wetted KOH/H₂ service');
    add('BoP pumps, instruments (Cu)', 'copper', bop.copperKgPerKW, p.manufacturing.bop, 'motors, sensors');
    add('BoP polymer', 'polymer', bop.polymerKgPerKW, p.manufacturing.bop, 'tank liners, hoses');
    add('DC bus / coupling copper', 'copper', coupling.copperKgPerKW, 1.5, coupling.label);
    add('Foundations', 'concrete', p.concreteKgPerKW, p.manufacturing.civil, 'skid pads');

    const separatorUsdPerKW = plateM2PerKW * sep.usdPerM2;
    const electronicsUsdPerKW = coupling.usdPerKW;
    const cellsPerKW = 1 / (p.cellAreaM2 * V * j * 10);
    const labourUsdPerKW = p.labourUsdPerHour * (p.assemblyHoursPerStack / stackKW + p.assemblyHoursPerCell * cellsPerKW);
    const materialsUsdPerKW = bom.reduce((s, x) => s + x.usdMaterials, 0);
    const lyeUsdPerKW = p.lyeCycles === 'separated' ? p.separatedLyeUsdPerKW : 0;
    const extrasUsdPerKW = coatingUsdPerKW + p.auxiliariesUsdPerKW + p.kohFillUsdPerKW + holdUsdPerKW + lyeUsdPerKW;
    const manufacturedUsdPerKW = bom.reduce((s, x) => s + x.usd, 0) + separatorUsdPerKW + electronicsUsdPerKW + labourUsdPerKW + extrasUsdPerKW;
    // Refurbishments: electrodes, activation, separators, gaskets, the night-time battery and the labour to
    // restack, at present value.
    const partUsd = name => bom.find(r => r.part === name).usd;
    const refurbishUsdPerKW = (partUsd('Electrodes (Ni mesh)') + partUsd('Gaskets / frames') + coatingUsdPerKW + separatorUsdPerKW + labourUsdPerKW + holdUsdPerKW) * p.installFactor;
    let refurbishPvUsdPerKW = 0;
    for (let k = 1; k < year.stackLives; k += 1) refurbishPvUsdPerKW += refurbishUsdPerKW / (1 + p.discountRate) ** (k * year.stackLifeYears);
    const installedUsdPerKW = manufacturedUsdPerKW * p.installFactor + refurbishPvUsdPerKW;
    // Idiot-index floor: raw materials + the separator's own materials (~2 kg/m² polymer).
    const separatorMaterialsUsdPerKW = plateM2PerKW * 2 * commodity('polymer');
    const floorUsdPerKW = materialsUsdPerKW + separatorMaterialsUsdPerKW;
    const kWPerKgDay = 1 / kgH2PerDayPerKW;
    bom.push({ part: 'Separator (purchased)', material: 'polymer', kg: plateM2PerKW * 2, usdMaterials: separatorMaterialsUsdPerKW,
      manufacturing: separatorUsdPerKW / separatorMaterialsUsdPerKW, usd: separatorUsdPerKW, note: sep.label });
    bought('Electrode activation', coatingUsdPerKW, el.label);
    bought('Water treatment, gas drying, analysers, contactors', p.auxiliariesUsdPerKW, 'bought-in auxiliaries');
    bought('KOH fill', p.kohFillUsdPerKW, '30 wt% lye inventory');
    bought('Shutdown protection', holdUsdPerKW, protection.label);
    bought('Separate lye cycles', lyeUsdPerKW, 'second pump, tank and level control');
    bought('Power electronics', electronicsUsdPerKW, coupling.label);
    bought('Assembly labour', labourUsdPerKW, `${Math.round(stackKW)} kW stacks`);
    bought('Install (× factor)', manufacturedUsdPerKW * (p.installFactor - 1), `× ${p.installFactor}`);
    bought('Stack refurbishments (present value)', refurbishPvUsdPerKW, year.stackLives > 1 ? `${year.stackLives - 1} in ${p.lifeYears} years, every ${year.stackLifeYears.toFixed(1)} years` : 'none: one stack lasts the plant');
    return {
      params: p,
      basis: 'per kW',
      bom,
      flexible: true,
      materialsUsdPerKgDay: floorUsdPerKW * kWPerKgDay,
      kpis: [
        { label: 'Installed per kW', value: `$${installedUsdPerKW.toFixed(0)}/kW`, sub: `materials $${floorUsdPerKW.toFixed(1)}/kW` },
        { label: 'Energy on sunlight', value: `${kWhPerKg.toFixed(1)} kWh/kg`, sub: `over a year of days and ${p.lifeYears} years of wear · ${Math.round((HHV_KWH_PER_KG / kWhPerKg) * 100)}% HHV · new stack at full load ${stackKWhPerKg.toFixed(1)}` },
        { label: 'Cell voltage', value: `${V.toFixed(3)} V`, sub: `new, ${j} A/cm², ${p.operatingTempC} °C · end of life +${(year.endOfLifeWearV * 1000).toFixed(0)} mV · mean lye ${year.meanTempC.toFixed(0)} °C` },
        { label: p.coupling === 'direct-dc' ? 'Direct coupling' : 'Coupling', value: `${(year.capture * 100).toFixed(1)}% captured`, sub: p.coupling === 'direct-dc' ? `of the array's available energy at ${year.cellsPerModule} cells per PV module` : coupling.label },
        { label: 'Minimum load', value: `${(year.minCurrentDensity / j * 100).toFixed(0)}%`, sub: `H₂ in O₂ reaches ${(p.h2InO2Limit * 100).toFixed(0)}% at ${year.minCurrentDensity.toFixed(3)} A/cm² · ${(year.belowMinLoad * 100).toFixed(1)}% of the year's energy falls below it` },
        { label: 'Stack', value: `${Math.round(stackKW)} kW`, sub: `${p.cellsPerStack} cells × ${p.cellAreaM2} m² · ${Math.round(year.hoursPerYear).toLocaleString('en-US')} h/yr` },
      ],
      year,
      cellVoltage: V,
      efficiencyHHV: HHV_KWH_PER_KG / kWhPerKg,
      stackKWhPerKg,
      kWhPerKg,
      activeM2PerKW,
      stackKW,
      cellsPerKW,
      kgH2PerDayPerKW,
      stackKWPerKgDay,
      refurbishUsdPerKW,
      materialsUsdPerKW: floorUsdPerKW,
      installedUsdPerKW,
      firstCostUsdPerKW: manufacturedUsdPerKW * p.installFactor, // without the refurbishments
      idiotIndex: installedUsdPerKW / floorUsdPerKW,
      // Per kg H₂/day of 24 h nameplate, the basis the plant models use.
      installedUsdPerKgDay: installedUsdPerKW * kWPerKgDay,
      vsRecipe: {
        capexFactor: (installedUsdPerKW * kWPerKgDay) / RECIPE.electrolyzer.usdPerKgDay,
        energyFactor: kWhPerKg / RECIPE.electrolyzer.kWhPerKg,
      },
    };
  }

  // Levelized cost of H₂ ($/kg) on solar alone at a site, from the stack's year there: capital recovered
  // over the plant life. PV defaults to today's (IRENA 2025, $667/kWp; engine/company.js DEFAULTS.pv).
  function lcoh(params, site, { pvUsdPerKWp = 667, discountRate = 0.08, pvOmFrac = 20 / 667, waterUsdPerKg = 0.03, landUsdPerKWp = 0, array = null, stackOmFrac = null } = {}) {
    const d = design(params, site, array);
    const y = d.year;
    const kgPerYear = 1e6; // scale-free: compute per million kg/yr then divide
    // The array and the stack come from the year at this site: PV for every kWh the plant draws, and the
    // stack its strings can drive at the year's best half hour (a direct-coupled stack cannot clip).
    const pvKWp = y.busKWhPerKWpYear > 0 ? (d.kWhPerKg * kgPerYear) / y.busKWhPerKWpYear : Infinity;
    const stackKW = y.kgPerKWpYear > 0 ? (kgPerYear * y.peakKWPerKWp) / (y.kgPerKWpYear * (1 - d.params.purificationLoss)) : Infinity;
    const stackCapex = stackKW * d.installedUsdPerKW;
    const pvCapex = pvKWp * (pvUsdPerKWp + landUsdPerKWp);
    const af = discountRate > 0 ? (1 - (1 + discountRate) ** -d.params.lifeYears) / discountRate : d.params.lifeYears;
    const stackOm = stackCapex * (stackOmFrac ?? d.params.fixedOmFracPerYear);
    const annual = (stackCapex + pvCapex) / af + stackOm + pvKWp * pvUsdPerKWp * pvOmFrac + kgPerYear * waterUsdPerKg;
    const avgKW = (d.kWhPerKg * kgPerYear) / 8760;
    return {
      design: d,
      usdPerKg: annual / kgPerYear,
      parts: {
        stack: (stackCapex / af + stackOm) / kgPerYear,
        pv: (pvCapex / af + pvKWp * pvUsdPerKWp * pvOmFrac) / kgPerYear,
        water: waterUsdPerKg,
      },
      fullLoadHoursPerDay: stackKW > 0 ? (y.busKWhPerKg * kgPerYear * y.capture) / stackKW / 365 : 0,
      nameplateFactor: stackKW / avgKW,
      stackLifeYears: y.stackLifeYears,
      pvKWpPerKgDay: pvKWp / (kgPerYear / 365),
    };
  }

  // Scan current density for the lowest LCOH at a site and PV price.
  function optimizeCurrentDensity(params, site, opts = {}) {
    let best = null;
    const curve = [];
    for (let step = 0.1; step <= 3.0001; step += 0.05) {
      const j = Number(step.toFixed(2));
      const r = lcoh({ ...params, currentDensityAPerCm2: j }, site, opts);
      curve.push({ j, usdPerKg: r.usdPerKg, kWhPerKg: r.design.kWhPerKg, usdPerKW: r.design.installedUsdPerKW });
      // A stack that never reaches its minimum load makes nothing: no finite cost.
      if (Number.isFinite(r.usdPerKg) && (!best || r.usdPerKg < best.usdPerKg)) best = { j, ...r };
    }
    return { best, curve };
  }

  // The stack and BoP are priced per kW with no plant-size term (stacks are numbered up), so the
  // design's $ per kg/day is the same at every size: scaleExponent 1. The factors are taken against
  // the unscaled recipe, i.e. at the recipe's reference output (refMultiple 1).
  // H₂ delivery pressure of each stack type (bar abs): the lye loop runs at ~atmospheric pressure, or
  // pressurized at ~30 bar.
  const OUTLET_BAR = Object.freeze({ atmospheric: 1.05, pressurized: 30 });
  function simulatorOverride(params) {
    const d = design(params);
    const pressure = { ...DEFAULTS, ...(params || {}) }.pressure;
    return { electrolyzer: {
      capexFactor: d.vsRecipe.capexFactor, energyFactor: d.vsRecipe.energyFactor,
      materialsFactor: d.materialsUsdPerKgDay / RECIPE.electrolyzer.usdPerKgDay, flexible: true,
      refMultiple: 1, scaleExponent: 1,
      // Where its H₂ leaves: the simulator prices compressing it up to what each consumer assumes.
      outletP_bar: OUTLET_BAR[pressure] ?? OUTLET_BAR.atmospheric,
    } };
  }

  const CONTROLS = Object.freeze([
    { key: 'currentDensityAPerCm2', label: 'Current density', unit: 'A/cm²', min: 0.1, max: 3, step: 0.05, hint: 'higher = smaller stack, higher voltage' },
    { key: 'plateThicknessMm', label: 'Bipolar plate thickness', unit: 'mm', min: 0.2, max: 3, step: 0.1 },
    { key: 'electrodeNiKgPerM2', label: 'Ni per electrode', unit: 'kg/m²', min: 0.05, max: 1.5, step: 0.05 },
    { key: 'cellAreaM2', label: 'Cell active area', unit: 'm²', min: 0.1, max: 4, step: 0.1 },
    { key: 'installFactor', label: 'Install factor', unit: '×', min: 1, max: 2, step: 0.05, hint: 'site works, controls, commissioning' },
    { key: 'electrodes', label: 'Electrodes', options: Object.entries(DEFAULTS.electrodeTypes).map(([k, v]) => [k, v.label]) },
    { key: 'lyeCycles', label: 'Lye cycles', options: [['separated', 'Separate for each side (little gas crossover)'], ['mixed', 'Mixed (one loop; high minimum load)']] },
    { key: 'shutdownProtection', label: 'Night-time protection', options: Object.entries(DEFAULTS.shutdownProtections).map(([k, v]) => [k, v.label]) },
    { key: 'operatingTempC', label: 'Lye temperature at full load', unit: '°C', min: 50, max: 95, step: 1 },
    { key: 'separator', label: 'Separator', options: Object.entries(DEFAULTS.separators).map(([k, v]) => [k, `${v.label} — $${v.usdPerM2}/m²`]) },
    { key: 'coupling', label: 'Power coupling', options: Object.entries(DEFAULTS.couplings).map(([k, v]) => [k, `${v.label} — $${v.usdPerKW}/kW` + (k === 'direct-dc' ? ', mismatch computed' : `, ${Math.round(v.loss * 100)}% loss`)]) },
    { key: 'pressure', label: 'Pressure', options: [['atmospheric', 'Atmospheric (lean BoP; compress later if needed)'], ['pressurized', '~30 bar (heavier BoP)']] },
  ]);

  return {
    id: 'electrolyzer',
    name: 'Solar-matched electrolyzer',
    summary: 'Alkaline stack and balance of plant built for 0 → 100% → 0 every sunny day, wired straight to PV.',
    units: ['electrolyzer'],
    product: 'hydrogen',
    RECIPE,
    DEFAULTS,
    PRESETS,
    CONTROLS,
    cellVoltage,
    faradaicEfficiency,
    minCurrentDensity,
    lyeConductivity,
    moduleCurve,
    solarYear,
    REFERENCE_SITE,
    design,
    lcoh,
    optimizeCurrentDensity,
    simulatorOverride,
  };
});
