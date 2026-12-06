const test = require('node:test');
const assert = require('node:assert/strict');
const { rank, lcop } = require('./helpers.js');
const Company = require('../engine/company.js');

test('aluminium makes its Bayer caustic in a chlor-alkali unit on the same site when that is cheaper', () => {
  assert.equal(Company.DEFAULTS.integration.feedProducts['caustic-makeup'], 'caustic');
  const always = { integration: { mode: 'always' } };
  const made = rank(always).find(r => r.pathwayId === 'aluminium');
  const bought = rank({ integration: { mode: 'always', feedProducts: { 'caustic-makeup': null } } }).find(r => r.pathwayId === 'aluminium');
  assert.ok(made.integration.some(i => i.feedId === 'caustic-makeup' && i.supplierId === 'chlor-alkali'));
  assert.ok(!bought.integration.some(i => i.feedId === 'caustic-makeup'));
  // The captive cell room sells its chlorine and hydrogen beside the aluminium.
  assert.ok(made.sales.some(s => s.product === 'chlorine'));
  // 'cheaper' mode never does worse than buying.
  assert.ok(lcop(rank({}), 'aluminium') <= lcop(rank({ integration: { feedProducts: { 'caustic-makeup': null } } }), 'aluminium') + 1e-9);
});
