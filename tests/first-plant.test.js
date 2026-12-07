// docs/first-plant.md: solar clinker on the array that can be ordered now pays at today's prices.
const test = require('node:test');
const assert = require('node:assert/strict');

test('a clinker line on the 2026 array is below the $80/t tier at most coastal sites', async () => {
  const { sitesTable } = await import('../scripts/first-plant.mjs');
  const rows = sitesTable();
  assert.ok(rows.filter(r => r.lcop < 0.08).length >= 30, 'coastal sites below $80/t');
  const mundra = rows.find(r => r.id.includes('mundra'));
  assert.ok(mundra.lcop < 0.075 && mundra.lcop > 0.062, `Mundra ${mundra.lcop}`);
  const payback = mundra.capex / ((0.08 - mundra.cashPerKg) * mundra.ev.annualKg);
  assert.ok(payback > 6.5 && payback < 9.5, `payback ${payback}`);
  // The heat store carries most of the capex at the 2025 price the engine uses ($150/kWh_th).
  const assab = rows[0].ev;
  assert.ok(assab.capex.byTech.storage > 0.5 * assab.capex.total, 'heat store share of capex');
});
