const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine/designs/electrolyzer.js');
const { close, within, rank, lcop, companyData } = require('./helpers.js');

const site = companyData().sites.find(s => s.id === 'chile-mejillones');
const P = E.design().params;

test('cell voltage: reversible + activation + ohmic, each moving the right way', () => {
  // Activated electrodes at 80 °C land where efficient commercial alkaline cells do: ~1.8 V at 0.4 A/cm².
  // The fit behind the activated electrodes (Kraglund's coated cathode with 0.5 mm Zirfon) reads 1.68 V at
  // 0.4 A/cm², 80 °C; bare nickel 2.05 V.
  const Z = { ...P, separator: 'zirfon' };
  within(E.cellVoltage(0.4, Z), 1.68, 0.015, 'activated, 0.4 A/cm², 80 °C');
  within(E.cellVoltage(0.4, { ...Z, electrodes: 'plain' }), 2.05, 0.02, 'bare nickel');
  // Zirfon's datasheet resistance: 0.28 Ω·cm² at 30 °C.
  within((E.cellVoltage(1, Z, 30) - E.cellVoltage(1, { ...Z, separators: { ...P.separators, zirfon: { ...P.separators.zirfon, ohmCm2At30C: 0 } } }, 30)), 0.28, 0.02, 'separator at 30 °C');
  assert.ok(E.cellVoltage(0.05, P) > 1.4 && E.cellVoltage(0.05, P) < 1.6, 'near the thermoneutral voltage at low current');
  // More current, colder lye, bare nickel, a thicker separator, pressure and wear all cost voltage.
  assert.ok(E.cellVoltage(1.0, P) > E.cellVoltage(0.4, P) + 0.15);
  // Published 30 → 80 °C pair (Ju, 30 bar): about 0.22 V colder at 0.4 A/cm².
  within(E.cellVoltage(0.4, Z, 30) - E.cellVoltage(0.4, Z, 80), 0.22, 0.15, 'cold penalty');
  assert.ok(E.cellVoltage(0.4, P) > E.cellVoltage(0.4, Z), 'a cheaper separator costs voltage');
  // 30 bar: (RT/2F)·1.5·ln(30) = 78 mV at 80 °C.
  close(E.cellVoltage(0.4, { ...P, pressure: 'pressurized' }) - E.cellVoltage(0.4, P), (8.314462 * 353.15 / (2 * 96485.33212)) * 1.5 * Math.log(30), 1e-9);
  close(E.cellVoltage(0.4, P, 80, 0.1) - E.cellVoltage(0.4, P), 0.1, 1e-12);
  // The lye's conductivity doubles from 30 to 80 °C, and the separator's resistance follows it.
  within(E.lyeConductivity(80) / E.lyeConductivity(30), 2, 0.05, 'conductivity ratio');
});

test('current that makes no product: shunt loss grows at low load; crossover sets a minimum load', () => {
  assert.ok(E.faradaicEfficiency(0.6, P) > 0.98 && E.faradaicEfficiency(0.05, P) < 0.92);
  // H₂ in O₂ reaches the 2% limit where 2 × crossover = 2% of the current.
  // Mixed lye, Zirfon, 1 bar: 2% at 0.05 A/cm² (Haug 2017); it grows in proportion to pressure.
  const M = { ...P, separator: 'zirfon', lyeCycles: 'mixed' };
  close(E.minCurrentDensity(M), 0.05, 1e-9);
  close(E.minCurrentDensity({ ...M, pressure: 'pressurized' }) / E.minCurrentDensity(M), 30, 1e-9);
  assert.ok(E.minCurrentDensity({ ...M, separator: 'pps' }) > E.minCurrentDensity(M));
  assert.ok(E.minCurrentDensity({ ...M, lyeCycles: 'separated' }) < 0.1 * E.minCurrentDensity(M), 'separate lye cycles');
});

test('the PV module curve reproduces its datasheet points', () => {
  const m = P.pvModule;
  const c = E.moduleCurve(m);
  within(c.current(m.vmp, 1, 25), m.imp, 1e-6, 'Imp at Vmp');
  within(c.current(0, 1, 25), m.isc, 1e-3, 'Isc');
  assert.ok(c.current(m.voc, 1, 25) < 1e-6 * m.isc + 1e-9);
  within(c.mpp(1, 25), m.vmp * m.imp, 0.002, 'maximum power');
  assert.ok(c.mpp(1, 60) < c.mpp(1, 25) && c.mpp(0.5, 25) < 0.52 * c.mpp(1, 25));
});

test('a year on sunlight: direct coupling, warm-up, minimum load and wear', () => {
  const y = E.solarYear({});
  // Matched strings capture nearly all the array offers; a cell too many or too few per module costs a little, two a lot.
  assert.ok(y.capture > 0.97 && y.capture <= 1, `capture ${y.capture}`);
  const at = cells => E.solarYear({ cellsPerModule: cells }).kgPerKWpYear;
  // Too many cells is far worse than too few: the string cannot reach the stack's voltage.
  assert.ok(at(y.cellsPerModule + 2) < 0.94 * at(y.cellsPerModule) && at(y.cellsPerModule - 2) > 0.95 * at(y.cellsPerModule));
  // A worn stack needs fewer cells per module; re-matching never makes less hydrogen than one match for life.
  const retap = E.solarYear({ retapOverLife: true, refurbishAtWearFraction: 0 });
  assert.ok(retap.endOfLifeCellsPerModule < retap.cellsPerModule);
  assert.ok(E.solarYear({ refurbishAtWearFraction: 0 }).kgPerKWpYear <= retap.kgPerKWpYear);
  assert.equal(y.endOfLifeCellsPerModule, y.cellsPerModule);
  // The stack never reaches its setpoint on average: cold mornings and evaporative cooling.
  assert.ok(y.meanTempC > 50 && y.meanTempC < P.operatingTempC);
  assert.ok(E.solarYear({ heatLossWPerKPerKW: 7 }).meanTempC < y.meanTempC - 10, 'an uninsulated stack runs cold');
  // Wear: end of life needs more energy than new; no wear needs less than the life average.
  assert.ok(y.endOfLifeStackKWhPerKg > y.newStackKWhPerKg);
  // 25 years of ~3,900 h at 2 µV/h and 365 protected starts a year at 5 µV: about 0.24 V, past the 10%
  // (0.18 V) at which a stack is refurbished. So two stack lives, each ending at half of it.
  const lifeWear = (P.wearMicroVPerHour * y.hoursPerYear + P.shutdownProtections.hold.microVPerCycle * 365) * P.lifeYears / 1e6;
  assert.equal(y.stackLives, 2);
  close(y.stackLifeYears, P.lifeYears / 2, 1e-12);
  within(y.endOfLifeWearV, lifeWear / 2, 0.05, 'wear when refurbished');
  assert.ok(y.endOfLifeWearV <= P.refurbishAtWearFraction * E.cellVoltage(P.currentDensityAPerCm2, P) + 1e-9);
  const never = E.solarYear({ refurbishAtWearFraction: 0 });
  assert.ok(never.stackLives === 1 && never.endOfLifeWearV > 0.2 && never.busKWhPerKg > y.busKWhPerKg);
  assert.ok(E.solarYear({ wearMicroVPerHour: 0 }).busKWhPerKg < y.busKWhPerKg);
  // Unprotected, every night's discharge adds wear (~0.3 V more in 25 years): the stack is refurbished more often.
  const bare = E.solarYear({ shutdownProtection: 'none' });
  assert.ok(bare.stackLives > y.stackLives);
  assert.ok(E.solarYear({ shutdownProtection: 'none', refurbishAtWearFraction: 0 }).endOfLifeWearV > never.endOfLifeWearV + 0.25);
  // More crossover raises the minimum load and strands low-sun energy.
  const leaky = E.solarYear({ lyeCycles: 'mixed' });
  assert.ok(leaky.belowMinLoad > y.belowMinLoad + 0.02 && leaky.kgPerKWpYear < y.kgPerKWpYear);
  // A converter gives up its own loss but needs no matching.
  const dcdc = E.solarYear({ coupling: 'dc-dc' });
  within(dcdc.capture, 1 - P.couplings['dc-dc'].loss, 0.01, 'DC-DC capture');
  // The stack to buy per kW of the array's peak: a converter's is its output; a matched string's a little less.
  close(dcdc.stackKWPerBusKW, 1 - P.couplings['dc-dc'].loss, 1e-9);
  assert.ok(y.stackKWPerBusKW > 0.85 && y.stackKWPerBusKW < 1);
  // The stack is built once: behind a converter a worn stack takes the same power at a lower current.
  assert.ok(dcdc.peakCurrentDensity <= P.currentDensityAPerCm2 + 1e-6);
  // The cached year cannot be changed by a caller.
  assert.ok(Object.isFrozen(y));
  // Energy: everything the stack drew made hydrogen at the day's voltages; bus energy ≥ stack energy.
  assert.ok(y.busKWhPerKg >= y.stackKWhPerKg && y.stackKWhPerKg > 39.41);
});

test('design: energy from the year, capex from geometry', () => {
  const d = E.design({ currentDensityAPerCm2: 0.5 });
  close(d.stackKWhPerKg, d.cellVoltage * 2 * 96485.33212 / 2.01588e-3 / E.faradaicEfficiency(0.5, d.params) / 3.6e6, 1e-9);
  assert.ok(d.kWhPerKg > d.year.busKWhPerKg + d.params.auxKWhPerKg, 'bus energy + auxiliaries + night-time protection, over the hydrogen left after purification');
  assert.ok(d.kWhPerKg < (d.year.busKWhPerKg + d.params.auxKWhPerKg + 0.5) / (1 - d.params.purificationLoss));
  close(d.activeM2PerKW, 0.1 / (d.cellVoltage * 0.5), 1e-12);
  assert.ok(E.design({ currentDensityAPerCm2: 1 }).activeM2PerKW < d.activeM2PerKW, 'higher j → less area per kW');
  // Per kg/day the plant models size on: bus energy to the stack, at the stack's share of the array's peak.
  close(d.installedUsdPerKgDay, d.installedUsdPerKW * (d.year.busKWhPerKg / (1 - d.params.purificationLoss) / 24) * d.year.stackKWPerBusKW, 1e-9);
  // Refurbishments are in the installed cost at present value.
  const pv = Array.from({ length: d.year.stackLives - 1 }, (_, k) => d.refurbishUsdPerKW / 1.08 ** ((k + 1) * d.year.stackLifeYears)).reduce((a, b) => a + b, 0);
  close(d.installedUsdPerKW, d.firstCostUsdPerKW + pv, 1e-9);
  // A partial option table changes only what it names.
  const dear = E.design({ currentDensityAPerCm2: 0.5, separators: { pps: { usdPerM2: 20 } }, pvModule: { vmp: 44 } });
  assert.ok(dear.installedUsdPerKW > d.installedUsdPerKW && Number.isFinite(dear.kWhPerKg));
  assert.ok(Number.isFinite(E.solarYear({ electrodeTypes: { activated: { coatingUsdPerM2: 20 } } }).kgPerKWpYear));
  close(d.bom.reduce((t, r) => t + r.usd, 0), d.installedUsdPerKW, 1e-9);
});

test('presets: today is calibrated to ~$300–500/kW alkaline; the lean target is far cheaper but never below its materials', () => {
  const today = E.design(E.PRESETS.today.params);
  const lean = E.design(E.PRESETS.lean.params);
  assert.ok(today.firstCostUsdPerKW > 300 && today.firstCostUsdPerKW < 500 && today.installedUsdPerKW < 600, `today $${today.installedUsdPerKW}/kW`);
  assert.ok(lean.installedUsdPerKW < today.installedUsdPerKW / 3);
  for (const d of [today, lean]) assert.ok(d.idiotIndex > 1);
  assert.ok(today.idiotIndex > lean.idiotIndex);
  // On sunlight the atmospheric, direct-coupled stack needs less energy per kg than a pressurized one behind a rectifier.
  assert.ok(lean.kWhPerKg < today.kWhPerKg && lean.kWhPerKg > 48 && lean.kWhPerKg < 56, `lean ${lean.kWhPerKg} kWh/kg`);
  assert.ok(today.year.minCurrentDensity / 0.3 > 0.2, 'a pressurized stack has a high minimum load');
});

test('the optimal current density rises as PV gets cheaper, and cheaper PV lowers $/kg', () => {
  const at = pv => E.optimizeCurrentDensity({}, site, { pvUsdPerKWp: pv }).best;
  const dear = at(758);
  const cheap = at(76);
  assert.ok(cheap.j > dear.j, `${cheap.j} vs ${dear.j}`);
  assert.ok(cheap.usdPerKg < dear.usdPerKg);
  // A pressurized stack rated below its minimum load makes nothing; the scan passes over it.
  const today = E.optimizeCurrentDensity(E.PRESETS.today.params, site, { pvUsdPerKWp: 76 }).best;
  assert.ok(today.j > 0.3 && Number.isFinite(today.usdPerKg), `today best ${today.j}`);
  const rectifier = E.lcoh({ coupling: 'rectifier' }, site, { pvUsdPerKWp: 76 }).usdPerKg;
  const direct = E.lcoh({}, site, { pvUsdPerKWp: 76 }).usdPerKg;
  assert.ok(rectifier > direct, 'a rectifier costs more than direct DC coupling');
  // The cost is built from the stack's year at the site: PV for every kWh, a stack for the best half hour.
  const l = E.lcoh({}, site, { pvUsdPerKWp: 175 });
  close(l.parts.pv + l.parts.stack + l.parts.water, l.usdPerKg, 1e-12);
  const y = E.solarYear({}, site);
  close(l.pvKWpPerKgDay, 365 * l.design.kWhPerKg / y.busKWhPerKWpYear, 1e-9);
  assert.ok(l.nameplateFactor > 2.5 && l.nameplateFactor < 4.5, `stack ${l.nameplateFactor}x its average power`);
  // Cheaper money, a better array geometry and a sunnier site each lower it.
  assert.ok(E.lcoh({}, site, { pvUsdPerKWp: 175, discountRate: 0 }).usdPerKg < E.lcoh({}, site, { pvUsdPerKWp: 175, discountRate: 0.04 }).usdPerKg);
  assert.ok(E.lcoh({}, site, { pvUsdPerKWp: 175, discountRate: 0.04 }).usdPerKg < l.usdPerKg);
  assert.ok(E.solarYear({}, site, { mount: 'tracker', gcr: 0.33, lossFactor: 1 }).busKWhPerKWpYear > 1.15 * y.busKWhPerKWpYear);
});

test('a design overrides electrolyzer capex and kWh/kg in the company simulator', () => {
  const units = E.simulatorOverride(E.PRESETS.lean.params);
  const o = units.electrolyzer;
  close(o.capexFactor, E.design(E.PRESETS.lean.params).installedUsdPerKgDay / E.RECIPE.electrolyzer.usdPerKgDay, 1e-12);
  const h2 = config => rank(config).find(r => r.pathwayId === 'green-hydrogen');
  const recipe = h2({});
  const designed = h2({ designs: { units } });
  assert.ok(designed.lcopUsdPerKg < recipe.lcopUsdPerKg);
  // Energy per kg follows the design's kWh/kg (the electrolyzer dominates this recipe's energy).
  const ratio = designed.energyKWhPerKg / recipe.energyKWhPerKg;
  assert.ok(Math.abs(ratio - o.energyFactor) < 0.02, `energy ratio ${ratio} vs ${o.energyFactor}`);
  // The design is per unit: chlor-alkali cells share the cost class but are not re-priced.
  close(lcop(rank({ designs: { units } }), 'abundance-salt'), lcop(rank({}), 'abundance-salt'), 1e-9);
});
