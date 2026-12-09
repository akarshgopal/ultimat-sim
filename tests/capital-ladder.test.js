// docs/plan.md, "Why lime": the first-product screen at $10M.
const test = require('node:test');
const assert = require('node:assert/strict');

test('at $10M lime has the only sourced plant cost and the largest array share of the faster paybacks', async () => {
  const { firstProduct } = await import('../scripts/capital-ladder.mjs');
  const rows = firstProduct(1e7);
  const lime = rows.find(r => r.id === 'lime');
  assert.ok(lime, 'lime pays at $10M');
  const faster = rows.filter(r => r.payback < lime.payback);
  assert.ok(faster.length >= 3, 'recipes with a shorter payback than lime');
  assert.equal(lime.sourcedShare, 1);
  for (const r of faster) {
    assert.equal(r.sourcedShare, 0, `${r.id} plant cost names no plant`);
    assert.ok(r.arrayShare < lime.arrayShare, `${r.id} spends less of its budget on array`);
  }
  // Every stress lengthens every payback, and the array price is what lime is most exposed to.
  for (const r of rows) for (const k of ['paybackPlantDear', 'paybackPricesLow', 'paybackMarketArray']) assert.ok(r[k] > r.payback, `${r.id} ${k}`);
  assert.ok(lime.paybackMarketArray > lime.paybackPlantDear && lime.paybackMarketArray > lime.paybackPricesLow);
  // Titanium tetrachloride still beats lime's base payback at twice its plant cost.
  assert.ok(rows.find(r => r.id === 'ticl4').paybackPlantDear < lime.payback);
  // A salt works, priced from the one being built, is not among the faster paybacks at this size.
  assert.ok(!faster.some(r => r.id === 'sea-salt'));
});
