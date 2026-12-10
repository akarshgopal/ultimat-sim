const assert = require('node:assert/strict');
const test = require('node:test');
const { VIEW_TEST, withApp, simulationIdle } = require('./helpers.js');

test('the P&ID fits the page by default and can go to full size', VIEW_TEST, () => withApp(async ({ page, base, errors }) => {
  await page.goto(base + '#/plant/green-ammonia');
  await page.waitForSelector('svg.pid');
  const size = () => page.$eval('svg.pid', s => ({ svg: Math.round(s.getBoundingClientRect().width), box: s.parentElement.clientWidth }));
  const fit = await size();
  assert.ok(fit.svg <= fit.box + 1, `fit: ${fit.svg}px in ${fit.box}px`);
  await page.click('button:has-text("Full size")');
  const full = await size();
  assert.ok(full.svg > full.box, `full size: ${full.svg}px in ${full.box}px`);
  await page.click('button:has-text("Fit to width")');
  assert.ok((await size()).svg <= fit.box + 1);
  assert.deepEqual(errors, []);
}, { viewport: { width: 1366, height: 900 } }));

test('prices also show in the unit each market is quoted in', VIEW_TEST, () => withApp(async ({ page, base, errors }) => {
  await page.goto(base + '#/abundance');
  await page.waitForSelector('#view .data-table tbody tr');
  const rowText = re => page.$$eval('#view .data-table tbody tr', (rs, src) => rs.map(r => r.innerText).find(t => new RegExp(src).test(t)) || '', re);
  assert.match(await rowText('Tier: China'), /\$42\.3\/t|\$42\/t/);
  assert.match(await rowText('Bulk pipeline gas'), /\$3\.0\d?\/MMBtu|\$3\.00\/MMBtu/);
  assert.match(await rowText('Diesel'), /\/bbl/);
  assert.deepEqual(errors, []);
}));

test('printing gives a clean report: no navigation or controls, light colours, and the source URL', VIEW_TEST, () => withApp(async ({ page, base, errors }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto(base + '#/markets/cement?kwh=0.01');
  await simulationIdle(page);
  await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')));
  await page.emulateMedia({ media: 'print', colorScheme: 'dark' });
  const got = await page.evaluate(() => ({
    nav: getComputedStyle(document.querySelector('.app-nav')).display,
    buttons: [...document.querySelectorAll('.app-header .icon-button')].every(b => getComputedStyle(b).display === 'none'),
    header: getComputedStyle(document.querySelector('.app-header')).position,
    card: getComputedStyle(document.querySelector('.card')).backgroundColor,
    source: document.getElementById('printInfo').textContent,
    sourceShown: getComputedStyle(document.getElementById('printInfo')).display,
  }));
  assert.equal(got.nav, 'none');
  assert.ok(got.buttons);
  assert.equal(got.header, 'static');
  assert.equal(got.card, 'rgb(255, 255, 255)', 'light card even in dark mode');
  assert.equal(got.sourceShown, 'block');
  assert.match(got.source, /Markets · cement · printed \d{4}-\d\d-\d\d · .*#\/markets\/cement\?kwh=0\.01/);
  assert.deepEqual(errors, []);
}));
