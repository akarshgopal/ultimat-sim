// Alumina refinery (Bayer) — where its energy goes and what recovering its own waste heat is worth.
//
// The recipe refinery (cases/aluminium.js) takes 3.5 kWh per kg of alumina, all of it electricity: steam
// from electric boilers, an electric calciner, motors. This design splits that energy by use and offers
// two ways to cut the steam:
//   • steam recovery — the refinery throws its digestion heat away again as low-pressure vapour (blow-off,
//     calciner stack, evaporator condensers). Compressors lift that vapour back to digestion pressure for
//     a fraction of the electricity a boiler takes;
//   • pot heat — oil-cooled exchangers on the smelter's pot shells, piped to the refinery next door.
//
// Sources (all opened; none is a built full-scale plant):
//   split of refinery energy — Australian Aluminium Council, Technology fact sheet 3 (alumina): digestion
//     63% at 150–270 °C, calcination 31% above 1,000 °C, motors 5%;
//   steam recovery — Barnes, Neil, Bosamia (Hatch), ICSOBA 2024, "Decarbonisation of the Bayer Process":
//     a retrofit of digestion blow-off, calciner stack gas and evaporation cooling supplies 110% of a
//     low-temperature gibbsite refinery's steam at a coefficient of performance of 3.4 for US$130–180 per
//     t/yr of refinery capacity; blow-off recovery (0.5 GJ/t) is "~10%" of that refinery's steam, so its
//     steam demand is about 5 GJ/t. Digestion-only recompression is lower: 2.06–2.42 (Furlong, Hogan,
//     Hilla, Worley, ICSOBA 2024);
//   pot heat — AlJasmi & Alzarooni (EGA), ICSOBA 2017: sidewall heat pipes on one 455 kA pot collected
//     100–120 kW into oil below 320 °C; the pot ran at 94.0% current efficiency and 13.0 kWh/kg against
//     95.0% and 12.8 without.
// Estimates: the recovery plant's cost scales with the steam it delivers; the pot exchangers' cost (the
// smelter design's shell exchangers, doubled for the oil loop to the refinery).
//
// Basis: per kg aluminium (1.889 kg alumina). Screening-grade, every assumption in DEFAULTS.
(function exposeAluminaRefineryDesign(root, factory) {
  const api = factory(typeof require === 'function' ? require('../../data/bom.js') : root.FoundryBom);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else (root.FoundryDesigns = root.FoundryDesigns || {})[api.id] = api;
})(globalThis, Bom => {
  // Recipe basis (data/pathways.js, pathway 'aluminium', unit 'bayer-alumina'), per kg aluminium.
  const RECIPE = Object.freeze({
    'bayer-alumina': Object.freeze({ usdPerKgDay: 992, kWhPerKg: 6.61, pathwayId: 'aluminium', alsoPathways: Object.freeze(['silicon']), refKgPerDay: 10000 }),
  });
  const ENGINE_SCALE = Object.freeze({ exponent: 0.85, floorFactor: 0.4 });
  const PROCESS_MATERIALS_FRACTION = Bom.floors().process.floorFraction;
  const GJ_PER_T_PER_KWH_PER_KG = 3.6;

  const DEFAULTS = Object.freeze({
    aluminaKgPerKgAl: 1.889,
    // ---- where the recipe's energy goes (shares of 3.5 kWh per kg alumina)
    digestionSteamShare: 0.63,
    calcinationShare: 0.31,
    motorsShare: 0.06, // published 5%; the 1% the published split leaves unassigned is put here
    // ---- steam: 'boiler' (electric, 1 kWh of steam per kWh) or 'recovery' (waste vapour recompressed)
    steamSupply: 'boiler',
    steamCop: 3.4, // steam delivered per kWh of compressor electricity
    recoveryUsdPerTpy: 180, // per t/yr of alumina, the upper end of the published US$130–180
    recoveryReferenceSteamGJPerT: 5, // the steam demand of the refinery that cost was drawn for
    // ---- pot heat from the smelter's shells
    potHeat: false,
    potHeatKWhPerKgAl: 0.77, // 110 kW from a pot making 143.5 kg/h (455 kA × 0.3356 kg/kAh × 94%)
    potPenaltyKWhPerKgAl: 0.2, // the cooled pot's extra electricity (13.0 against 12.8 kWh/kg)
    potOutputLossFrac: 0.0105, // metal lost with the current efficiency (94.0 against 95.0%)
    smelterUsdPerKgDay: 1890, // the recipe smelter, whose lost output is charged here
    potExchangerUsdPerPot: 30000, // estimate: the smelter design's $15,000 shell exchangers, doubled for the oil loop
    potKgAlPerDay: 3444, // one 455 kA pot at 94%
  });

  const PRESETS = Object.freeze({
    today: Object.freeze({
      label: 'Today: electric boilers raise all digestion steam',
      params: Object.freeze({}),
    }),
    lean: Object.freeze({
      label: 'Steam recovery: waste vapour recompressed to digestion pressure',
      params: Object.freeze({ steamSupply: 'recovery' }),
    }),
  });

  const CONTROLS = Object.freeze([
    { key: 'steamCop', label: 'Steam per kWh of compressor power', min: 1.5, max: 6.5, step: 0.1, hint: 'Published: 3.4 for a whole-refinery retrofit; 2.1–2.4 recompressing digestion vapour only; 6.3 for blow-off alone' },
    { key: 'recoveryUsdPerTpy', label: 'Recovery plant', unit: '$ per t/yr', min: 50, max: 500, step: 10, hint: 'Published: $130–180 per t/yr for a refinery using 5 GJ of steam per t' },
    { key: 'digestionSteamShare', label: 'Digestion steam share of energy', min: 0.4, max: 0.75, step: 0.01 },
    { key: 'potHeatKWhPerKgAl', label: 'Pot heat collected', unit: 'kWh/kg Al', min: 0.3, max: 2, step: 0.01, hint: 'Measured on one pot: 100–120 kW, 0.70–0.84 kWh/kg' },
    { key: 'potPenaltyKWhPerKgAl', label: 'Pot electricity penalty', unit: 'kWh/kg Al', min: 0, max: 0.5, step: 0.01 },
  ]);

  function merge(params = {}) {
    return { ...DEFAULTS, ...params };
  }

  function design(params = {}) {
    const p = merge(params);
    const R = RECIPE['bayer-alumina'];
    const recipeKWhPerKgAlumina = R.kWhPerKg / p.aluminaKgPerKgAl;
    const recovery = p.steamSupply === 'recovery';
    // kWh per kg alumina
    const steamNeed = recipeKWhPerKgAlumina * p.digestionSteamShare;
    const potSteam = p.potHeat ? Math.min(steamNeed, p.potHeatKWhPerKgAl / p.aluminaKgPerKgAl) : 0;
    const steamMade = steamNeed - potSteam;
    const steamElec = recovery ? steamMade / p.steamCop : steamMade;
    const calcination = recipeKWhPerKgAlumina * p.calcinationShare;
    const motors = recipeKWhPerKgAlumina * p.motorsShare;
    const potPenalty = p.potHeat ? p.potPenaltyKWhPerKgAl / p.aluminaKgPerKgAl : 0;
    const perAlumina = { steamNeed, potSteam, steamMade, steamElec, calcination, motors, potPenalty, total: steamElec + calcination + motors + potPenalty };
    const kWhPerKg = perAlumina.total * p.aluminaKgPerKgAl;

    // ---- cost per kg aluminium/day
    const refineryUsd = R.usdPerKgDay;
    const steamGJPerT = steamNeed * GJ_PER_T_PER_KWH_PER_KG;
    // $ per t/yr of alumina → per kg alumina/day (× 365/1000) → per kg aluminium/day, at this refinery's steam.
    const recoveryUsd = recovery
      ? p.recoveryUsdPerTpy * (steamMade / steamNeed) * (steamGJPerT / p.recoveryReferenceSteamGJPerT) * 365 / 1000 * p.aluminaKgPerKgAl
      : 0;
    const potExchangerUsd = p.potHeat ? p.potExchangerUsdPerPot / p.potKgAlPerDay : 0;
    const potOutputUsd = p.potHeat ? p.smelterUsdPerKgDay * p.potOutputLossFrac : 0;
    const installedUsdPerKgDay = refineryUsd + recoveryUsd + potExchangerUsd + potOutputUsd;
    const materialsUsdPerKgDay = installedUsdPerKgDay * PROCESS_MATERIALS_FRACTION;
    const row = (part, usd, note) => ({ part, material: null, kg: null, usdMaterials: usd * PROCESS_MATERIALS_FRACTION, manufacturing: null, usd, note });
    const bom = [
      row('Refinery: digestion, clarification, precipitation, calcination, boilers', refineryUsd, 'the recipe refinery'),
      ...(recovery ? [row('Steam recovery: spray towers, flash vessels, vapour compressors', recoveryUsd, `$${p.recoveryUsdPerTpy} per t/yr × ${(steamGJPerT / p.recoveryReferenceSteamGJPerT).toFixed(2)} for ${steamGJPerT.toFixed(1)} GJ of steam per t`)] : []),
      ...(p.potHeat ? [
        row('Pot shell exchangers and oil loop to the refinery', potExchangerUsd, `$${p.potExchangerUsdPerPot} per pot (estimate)`),
        row('Smelter output lost to lower current efficiency', potOutputUsd, `${(p.potOutputLossFrac * 100).toFixed(2)}% of the smelter`),
      ] : []),
    ].sort((a, b) => b.usd - a.usd);

    // Heat a store can carry: the calciner, and boiler steam. Recompressed steam is shaft power.
    const boilerSteam = recovery ? 0 : steamElec;
    const storeShare = (calcination + boilerSteam) / perAlumina.total;
    const steamShare = boilerSteam / perAlumina.total;
    return {
      params: p,
      basis: 'per kg aluminium/day',
      perAlumina,
      steamGJPerT,
      kWhPerKg,
      storeShare,
      steamShare,
      bom,
      installedUsdPerKgDay,
      materialsUsdPerKgDay,
      idiotIndex: installedUsdPerKgDay / materialsUsdPerKgDay,
      flexible: false,
      vsRecipe: {
        capexFactor: installedUsdPerKgDay / R.usdPerKgDay,
        energyFactor: kWhPerKg / R.kWhPerKg,
      },
      kpis: [
        { label: 'Electricity', value: `${perAlumina.total.toFixed(2)} kWh/kg alumina`, sub: `${kWhPerKg.toFixed(2)} kWh/kg aluminium · recipe ${recipeKWhPerKgAlumina.toFixed(2)}` },
        { label: 'Steam', value: `${steamGJPerT.toFixed(1)} GJ/t alumina`, sub: recovery ? `recompressed at ${p.steamCop.toFixed(1)} kWh of steam per kWh` : 'from electric boilers' },
        { label: 'Installed', value: `$${installedUsdPerKgDay.toFixed(0)} per kg Al/day`, sub: `recipe $${R.usdPerKgDay} (×${(installedUsdPerKgDay / R.usdPerKgDay).toFixed(2)})` },
        { label: 'Heat a store can carry', value: `${(storeShare * 100).toFixed(0)}% of the energy`, sub: `${(steamShare * 100).toFixed(0)}% as steam` },
        { label: 'Pot heat', value: p.potHeat ? `${potSteam.toFixed(2)} kWh/kg alumina` : 'not used', sub: p.potHeat ? `${(potSteam / steamNeed * 100).toFixed(0)}% of digestion steam` : 'pot shells cooled by air' },
      ],
    };
  }

  function simulatorOverride(params) {
    const d = design(params);
    return { 'bayer-alumina': {
      capexFactor: d.vsRecipe.capexFactor,
      refMultiple: 100,
      scaleExponent: ENGINE_SCALE.exponent,
      energyFactor: d.vsRecipe.energyFactor,
      materialsFactor: d.vsRecipe.capexFactor * PROCESS_MATERIALS_FRACTION,
      flexible: false,
      thermal: true,
      storeShare: d.storeShare,
      steamShare: d.steamShare,
    } };
  }

  return {
    id: 'alumina-refinery',
    name: 'Alumina refinery',
    summary: 'A Bayer refinery split by where its energy goes, with its waste vapour recompressed into digestion steam and, optionally, heat piped from the smelter\'s pot shells.',
    units: ['bayer-alumina'],
    product: 'aluminium',
    RECIPE,
    DEFAULTS,
    PRESETS,
    CONTROLS,
    design,
    simulatorOverride,
  };
});
