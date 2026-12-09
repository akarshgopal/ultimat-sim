// Checked numbers in electric-lime-kiln.md (scripts/doc-facts.cjs).
const D = require('../../engine/designs/electric-lime-kiln.js');

const scenarios = {};

function facts({ fmt }) {
  const T = D.design(D.PRESETS.today.params);
  const L = D.design(D.PRESETS.lean.params);
  const gj = mj => fmt(mj, 2);
  const part = (d, start) => d.bom.find(x => x.part.startsWith(start)).usd;
  const heater = usd => D.design({ ...D.PRESETS.today.params, heaterUsdPerKW: usd });
  const heaterRow = usd => [`| $` + `${fmt.int(usd)}/kW | $` + '{} | {}× |', fmt(heater(usd).installedUsdPerKgDay, 0), fmt(heater(usd).vsFuelPlant.capexFactor, 2)];
  return [
    ['| Heat of calcination | {} | {} |', gj(T.balance.reactionMJ), gj(L.balance.reactionMJ)],
    ['| Lime heat the cooler does not return | {} ({}% returned) | {} ({}%) |', gj(T.balance.coolerLossMJ), fmt.pct(T.params.coolerRecovery, 0), gj(L.balance.coolerLossMJ), fmt.pct(L.params.coolerRecovery, 0)],
    ['| Exhaust | {} ({} kg at {} °C) | {} ({} kg at {} °C) |', gj(T.balance.exhaustMJ), fmt(T.balance.exhaustKg, 2), fmt(T.params.exhaustC, 0), gj(L.balance.exhaustMJ), fmt(L.balance.exhaustKg, 2), fmt(L.params.exhaustC, 0)],
    ['| Shell | {} | {} |', gj(T.balance.shellMJ), gj(L.balance.shellMJ)],
    ['| **Heat** | **{}** | **{}** |', gj(T.balance.heatMJ), gj(L.balance.heatMJ)],
    ['| Heater efficiency | {}% | {}% |', fmt.pct(T.balance.efficiency, 0), fmt.pct(L.balance.efficiency, 0)],
    ['| Quarry, crushing, fans, dispatch | {} kWh/kg | {} kWh/kg |', fmt(T.energy.quarryDispatch + T.energy.fans, 2), fmt(L.energy.quarryDispatch + L.energy.fans, 2)],
    ['| **Total** | **{} kWh/kg** | **{} kWh/kg** |', fmt(T.kWhPerKg, 2), fmt(L.kWhPerKg, 2)],
    ['so the lime\'s heat ({} MJ/kg) has to come back', gj(T.balance.sensibleMJ)],
    ['Preheating the stone takes {} MJ/kg. The CO₂ leaving and the lime\'s returned heat supply {} MJ of that today ({} lean)', gj(T.balance.preheatNeedMJ), gj(T.balance.preheatFromGasMJ), gj(L.balance.preheatFromGasMJ)],
    ['The fuel-fired plant is ${} per kg of lime a day at {} t/day', fmt(T.fuelPlantUsdPerKgDay, 0), fmt.int(T.params.plantKgPerDay / 1000)],
    ['The kiln section is {}% of a plant', fmt.pct(T.params.kilnSectionShare, 0)],
    ['| Quarry, crushing, screening, storage, dispatch | ${} | ${} |', fmt(part(T, 'Quarry'), 1), fmt(part(L, 'Quarry'), 1)],
    ['| Kiln, less its fuel train and gas handling | ${} | ${} |', fmt(part(T, 'Kiln'), 1), fmt(part(L, 'Kiln'), 1)],
    ['| Gas handling | ${} | ${} |', fmt(part(T, 'Gas'), 1), fmt(part(L, 'Gas'), 1)],
    ['| Electric heaters with power supply | ${} (${}/kW) | ${} (${}/kW) |', fmt(part(T, 'Electric'), 1), fmt(T.params.heaterUsdPerKW, 0), fmt(part(L, 'Electric'), 1), fmt(L.params.heaterUsdPerKW, 0)],
    ['| **Installed** | **${}** ({}× the fuel-fired plant) | **${}** ({}×) |', fmt(T.installedUsdPerKgDay, 0), fmt(T.vsFuelPlant.capexFactor, 2), fmt(L.installedUsdPerKgDay, 0), fmt(L.vsFuelPlant.capexFactor, 2)],
    ['is taken as {}% of the kiln section, and gas handling as {}%', fmt.pct(T.params.fuelSystemShareOfKiln, 0), fmt.pct(T.params.gasHandlingShareOfKiln, 0)],
    heaterRow(100), heaterRow(240), heaterRow(500), heaterRow(1000),
  ];
}

module.exports = { scenarios, facts };
