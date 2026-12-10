const assert = require('node:assert/strict');
const test = require('node:test');
const { VIEW_TEST, withApp } = require('./helpers.js');

const sortedBy = page => page.$eval('#view .data-table th[aria-sort]', th => `${th.dataset.sort}:${th.getAttribute('aria-sort')}`);

test('a table keeps the reader’s sort when the scenario changes', VIEW_TEST, () => withApp(async ({ page, base, errors }) => {
  for (const [view, column, kwh] of [['abundance', 'name', 0.01], ['markets', 'name', 0.015], ['sites', 'name', 0.02]]) {
    await page.goto(base + `#/${view}`); // (a hash-only goto keeps the last scenario, hence a new kwh each time)
    await page.waitForSelector('#view .data-table tbody tr');
    await page.click(`#view .data-table th[data-sort="${column}"] .th-sort`);
    const chosen = await sortedBy(page);
    assert.match(chosen, new RegExp(`^${column}:`), view);
    // Mark the table, change the scenario, and wait for a freshly drawn one.
    await page.$eval('#view .data-table', t => { t.dataset.old = '1'; });
    await page.evaluate(([v, k]) => { location.hash = `#/${v}?kwh=${k}`; }, [view, kwh]);
    await page.waitForSelector('#view .data-table:not([data-old]) tbody tr', { timeout: 60000 });
    assert.equal(await sortedBy(page), chosen, `${view} keeps its sort`);
  }
  assert.deepEqual(errors, []);
}));

test('Energy keeps the reader’s place while break-evens re-solve', VIEW_TEST, () => withApp(async ({ page, base, errors }) => {
  await page.goto(base + '#/energy');
  await page.waitForSelector('.en-curve svg');
  await page.waitForSelector('#view .data-table tbody tr');
  await page.evaluate(() => window.scrollTo(0, 1200));
  const before = await page.evaluate(() => window.scrollY);
  assert.ok(before > 1000, `scrolled to ${before}`);
  await page.evaluate(() => { location.hash = '#/energy?kwh=0.01'; });
  // While solving, the old chart stays on the page (faded), so nothing collapses.
  await page.waitForFunction(() => document.querySelector('.v-energy.is-solving') || !document.querySelector('.v-energy .chart-empty'));
  assert.ok(await page.$('.en-curve svg'), 'chart kept while solving');
  await page.waitForFunction(() => !document.querySelector('.v-energy.is-solving'));
  assert.ok(Math.abs((await page.evaluate(() => window.scrollY)) - before) < 50, 'scroll position kept');
  assert.deepEqual(errors, []);
}));

test('on a wide screen the header lines up with the content column', VIEW_TEST, () => withApp(async ({ page, base, errors }) => {
  await page.goto(base + '#/pathways');
  await page.waitForSelector('#view .data-table tbody tr');
  const got = await page.evaluate(() => {
    const main = document.querySelector('.app-main');
    const pad = parseFloat(getComputedStyle(main).paddingLeft);
    const right = parseFloat(getComputedStyle(main).paddingRight);
    const box = main.getBoundingClientRect();
    const buttons = [...document.querySelectorAll('.app-header .icon-button')].filter(b => b.offsetParent);
    return {
      brand: document.querySelector('.brand').getBoundingClientRect().left,
      contentLeft: box.left + pad,
      lastButton: Math.max(...buttons.map(b => b.getBoundingClientRect().right)),
      contentRight: box.right - right,
      table: (t => [t.scrollWidth, t.clientWidth])(document.querySelector('#view .table-scroll')),
    };
  });
  assert.ok(Math.abs(got.brand - got.contentLeft) <= 1, `brand at ${got.brand}, content at ${got.contentLeft}`);
  assert.ok(Math.abs(got.lastButton - got.contentRight) <= 1, `buttons end at ${got.lastButton}, content at ${got.contentRight}`);
  assert.ok(got.table[0] <= got.table[1], `Pathways table fits without scrolling sideways: ${got.table}`);
  assert.deepEqual(errors, []);
}, { viewport: { width: 2560, height: 1200 } }));

test('reduced motion turns off fades and smooth scrolling', VIEW_TEST, () => withApp(async ({ page, base, errors }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(base + '#/abundance');
  await page.waitForSelector('#view .data-table tbody tr');
  const got = await page.evaluate(() => ({
    transition: getComputedStyle(document.querySelector('.v-abundance .kpis')).transitionDuration,
    scroll: UI.scrollBehavior(),
  }));
  assert.equal(got.transition, '0s');
  assert.equal(got.scroll, 'auto');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  assert.equal(await page.evaluate(() => UI.scrollBehavior()), 'smooth');
  assert.deepEqual(errors, []);
}));
