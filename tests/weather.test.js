// The abundance headline must survive real weather: ten years of hourly PVGIS output at the
// scoreboard's best sites, with steady units firmed to at most about one trip day a year.
const test = require('node:test');
const assert = require('node:assert/strict');

test('frontier feasibility survives ten real weather years; today relies on tolerating trips', async () => {
  const { stress, frontierConfig } = await import('../scripts/weather-stress.mjs');
  const frontier = stress(frontierConfig());
  // Firmed where the scoreboard put them, some plants fail: a clinker kiln's sintering zone and motors run on
  // a battery, and a battery sized for cloudy runs at the cheapest typical-day site costs more than the
  // Chinese cement price allows. Moved to the site where the firmed plant is cheapest, every row holds.
  assert.ok(frontier.weatherFeasibleResitedShare >= frontier.typicalFeasibleShare - 0.01,
    `frontier ${frontier.typicalFeasibleShare} on typical days, ${frontier.weatherFeasibleResitedShare} firmed and re-sited`);
  assert.ok(frontier.weatherFeasibleFirmedShare >= 0.7 && frontier.weatherFeasibleFirmedShare < frontier.weatherFeasibleResitedShare,
    `frontier ${frontier.weatherFeasibleFirmedShare} firmed in place`);
  for (const r of frontier.rows.filter(x => x.weather)) {
    // Real weather never lifts a firmed plant above its design output by more than noise.
    assert.ok(r.weather.realOutputFactor <= r.weather.designOutputFactor + 0.02, `${r.product}`);
  }
  const today = stress({});
  assert.ok(today.weatherFeasibleFirmedShare < today.weatherFeasibleShare, 'firming against cloudy runs is costly at today\'s storage prices');
});
