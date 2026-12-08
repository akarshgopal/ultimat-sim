// docs/first-plant.md: solar clinker on the array that can be ordered now pays at today's prices.
const test = require('node:test');
const assert = require('node:assert/strict');

test('a clinker line on the 2026 array pays at $160/t and not at $80/t', async () => {
  const { sitesTable } = await import('../scripts/first-plant.mjs');
  const rows = sitesTable();
  // The plant is priced from the 2 Mt/yr plants its cost was published for: no site is clearly below $80/t.
  assert.equal(rows.filter(r => r.lcop < 0.0795).length, 0, 'sites below $80/t');
  assert.ok(rows.filter(r => r.lcop < 0.1).length >= 30, 'coastal sites below $100/t');
  const mundra = rows.find(r => r.id.includes('mundra'));
  assert.ok(mundra.lcop > 0.08 && mundra.lcop < 0.092, `Mundra ${mundra.lcop}`);
  const payback = (r, price) => r.capex / ((price - r.cashPerKg) * r.ev.annualKg);
  assert.ok(payback(mundra, 0.08) > 9.5, `Mundra payback ${payback(mundra, 0.08)}`);
  const texas = rows.find(r => r.id === 'texas-corpus-christi');
  assert.ok(payback(texas, 0.16) > 4 && payback(texas, 0.16) < 5.5, `Texas payback ${payback(texas, 0.16)}`);
  // The heat store is the largest single piece of capex at the 2025 price the engine uses ($150/kWh_th).
  const assab = rows[0].ev;
  const share = assab.capex.byTech.storage / assab.capex.total;
  assert.ok(share > 0.4 && share < 0.5, `heat store share of capex ${share}`);
  assert.ok(assab.capex.byTech.storage > assab.capex.byTech.process && assab.capex.byTech.storage > assab.capex.pv);
});
