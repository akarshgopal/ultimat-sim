// The company simulation runs in a Web Worker; a scenario change supersedes a running worker by
// terminating it and starting another. A worker terminated while still loading its scripts reports an
// error (its importScripts is aborted): that must not switch the app to main-thread simulation, which
// freezes the page for the whole 25-year run.
const assert = require('node:assert/strict');
const test = require('node:test');
const { VIEW_TEST, withApp, simulationIdle } = require('./helpers.js');

test('a superseded worker’s aborted load does not send the simulation to the main thread', VIEW_TEST, () => withApp(async ({ page, base, errors }) => {
  // Hold one of the worker's engine scripts so the first worker is still loading when it is replaced.
  let held = 0;
  await page.route(/\/engine\/plant-design\.js/, async route => {
    held += 1;
    if (held === 2) await new Promise(r => setTimeout(r, 1500)); // the page loads it first, then worker 1
    await route.continue();
  });
  await page.addInitScript(() => {
    globalThis.mainThreadRuns = 0;
    globalThis.workerErrors = 0;
    const W = globalThis.Worker;
    globalThis.Worker = function Worker(...args) {
      const w = new W(...args);
      w.addEventListener('error', () => { globalThis.workerErrors += 1; });
      return w;
    };
    const hook = () => {
      const C = globalThis.FoundryCompany;
      if (!C || C.mainThreadHook) return;
      C.mainThreadHook = true;
      const sim = C.simulateCompany;
      C.simulateCompany = (...a) => { globalThis.mainThreadRuns += 1; return sim(...a); };
    };
    document.addEventListener('DOMContentLoaded', hook);
  });
  await page.goto(base + '#/company');
  await page.waitForFunction(() => globalThis.Store?.busy);
  // A new scenario while the first worker is still loading: it is terminated and replaced.
  await page.fill('#co-f-share', '20');
  await simulationIdle(page);
  const r = await page.evaluate(() => ({ mainThreadRuns: globalThis.mainThreadRuns, workerErrors: globalThis.workerErrors, share: Store.scenario.share, ran: Store.result?.config?.company?.marketShare ?? null }));
  assert.ok(held >= 2, 'the worker loaded the held script');
  assert.equal(r.workerErrors, 1, 'the replaced worker’s load was aborted');
  assert.equal(r.mainThreadRuns, 0, 'the simulation stayed in a worker');
  assert.equal(r.share, 20);
  assert.deepEqual(errors, []);
}));
