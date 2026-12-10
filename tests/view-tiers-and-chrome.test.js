const assert = require('node:assert/strict');
const test = require('node:test');
const { VIEW_TEST, withApp, simulationIdle } = require('./helpers.js');

test('Abundance keeps a material’s price tiers together, highest-paying first, under one name', VIEW_TEST, () => withApp(async ({ page, base, errors }) => {
  await page.goto(base + '#/abundance');
  await page.waitForSelector('#view .data-table tbody tr');
  const rows = () => page.$$eval('#view .data-table tbody tr', trs => trs.map(tr => ({
    cls: tr.className, first: tr.cells[0].innerText.split('\n')[0], tier: tr.querySelector('.tier-label')?.textContent || null,
    price: parseFloat(tr.cells[2].textContent.replace(/[^0-9.]/g, '')),
  })));
  for (const sortBy of [null, 'price']) {
    if (sortBy) await page.click(`th[data-sort="${sortBy}"] .th-sort`);
    const r = await rows();
    const cement = r.map((x, i) => (x.tier && /^Tier: (US, Europe, Japan|India and the rest of the world|China)$/.test(x.tier) ? i : -1)).filter(i => i >= 0);
    assert.equal(cement.length, 3, 'three cement tiers');
    assert.deepEqual(cement, [cement[0], cement[0] + 1, cement[0] + 2], `cement tiers contiguous${sortBy ? ' sorted by ' + sortBy : ''}`);
    assert.ok(r[cement[0]].price > r[cement[1]].price && r[cement[1]].price > r[cement[2]].price, 'ladder order: highest-paying first');
    assert.match(r[cement[0]].first, /^Cement clinker/);
    assert.ok(r[cement[1]].first.startsWith('Tier:') && r[cement[2]].first.startsWith('Tier:'), 'the name appears once');
  }
  assert.deepEqual(errors, []);
}));

test('a laddered market’s price chart draws its tiers and says how the ladder works', VIEW_TEST, () => withApp(async ({ page, base, errors }) => {
  await page.goto(base + '#/markets/cement');
  await simulationIdle(page);
  const card = await page.$('xpath=//h2[text()="Realized price"]/ancestor::section[1]');
  assert.match(await card.innerText(), /highest-paying tier first/);
  const labels = await card.$$eval('.chart-ref-label', t => t.map(x => x.textContent));
  for (const tier of ['US, Europe, Japan', 'India and the rest of the world', 'China']) assert.ok(labels.some(l => l.startsWith(tier)), tier);
  // Labels never overlap (methane's tiers are close together).
  await page.goto(base + '#/markets/methane');
  await simulationIdle(page);
  const ys = await page.$$eval('xpath=//h2[text()="Realized price"]/ancestor::section[1]//*[contains(@class,"chart-ref-label")]', t => t.map(x => x.getBBox()).map(b => [b.y, b.y + b.height]).sort((a, b) => a[0] - b[0]));
  for (let i = 1; i < ys.length; i++) assert.ok(ys[i][0] >= ys[i - 1][1] - 1, `ref labels ${i - 1} and ${i} overlap`);
  assert.deepEqual(errors, []);
}));

test('Plant runs the company simulation only for a later cost year', VIEW_TEST, () => withApp(async ({ page, base, errors }) => {
  await page.goto(base + '#/plant/green-ammonia');
  await page.waitForSelector('#view .kpi-value');
  await page.waitForTimeout(800);
  assert.deepEqual(await page.evaluate(() => ({ busy: Store.busy, result: Boolean(Store.result) })), { busy: false, result: false });
  assert.equal(await page.$$eval('#view .kpis .sim-result', k => k.length), 0, 'today’s numbers do not wait on the run');
  const later = await page.evaluate(() => Store.defaults().years > 1);
  if (later) {
    await page.selectOption('select[aria-label="Cost year"]', { index: 5 });
    await simulationIdle(page);
    assert.ok(await page.evaluate(() => Boolean(Store.result)), 'a later year runs it');
  }
  assert.deepEqual(errors, []);
}));

test('header buttons keep their labels on one line at every width; screen readers hear a run start and end only', VIEW_TEST, () => withApp(async ({ page, base, errors }) => {
  await page.goto(base + '#/company');
  await page.waitForSelector('#view .kpi');
  const announced = [];
  await page.exposeFunction('__announce', t => announced.push(t));
  await page.evaluate(() => new MutationObserver(() => window.__announce(document.getElementById('simAnnounce').textContent))
    .observe(document.getElementById('simAnnounce'), { childList: true, characterData: true, subtree: true }));
  await simulationIdle(page);
  await page.fill('#co-f-share', '20');
  await page.waitForFunction(() => Store.busy, null, { timeout: 5000 }).catch(() => {});
  await simulationIdle(page);
  assert.ok(announced.length <= 4, `announced ${announced.length} times: ${announced.join(' | ')}`);
  assert.equal(await page.$eval('#simStatus', s => s.getAttribute('role')), null, 'the ticking status is not a live region');
  for (const width of [1024, 1180, 1280, 1366, 1440, 1600]) {
    await page.setViewportSize({ width, height: 800 });
    await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    const tall = await page.$$eval('.app-header .icon-button', bs => bs.filter(b => b.getBoundingClientRect().height > 34).map(b => b.textContent));
    assert.deepEqual(tall, [], `wrapped header buttons at ${width}px`);
    assert.equal(await page.$eval('.app-header', h => h.scrollWidth - h.clientWidth), 0, `header overflows at ${width}px`);
  }
  assert.deepEqual(errors, []);
}));
