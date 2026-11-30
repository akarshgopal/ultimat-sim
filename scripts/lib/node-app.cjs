// The app's scenario store (js/store.js) and the engine globals it reads, loaded in Node: the same
// script list as index.html, minus the views and the browser-only chart kit, in a vm context of its
// own. Gives scripts the exact configs the app builds (Store.toConfig, Store.FRONTIER, design units
// with their supply-pressure curves and scoreboard variants) without a browser.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..', '..');
const BROWSER_ONLY = new Set(['js/ui/charts.js', 'js/app.js']);

function appScripts() {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  return [...html.matchAll(/<script[^>]*\bsrc="([^"]+)"/g)].map(m => m[1])
    .filter(s => !s.startsWith('js/views/') && !BROWSER_ONLY.has(s));
}

function loadApp() {
  const noop = () => {};
  const ctx = vm.createContext({
    console, setTimeout, clearTimeout, URLSearchParams,
    location: { hash: '', search: '', href: 'http://localhost/' },
    document: { addEventListener: noop, createElement: () => ({ style: {} }) },
  });
  ctx.globalThis = ctx;
  for (const s of appScripts()) vm.runInContext(fs.readFileSync(path.join(ROOT, s), 'utf8'), ctx, { filename: s });
  return ctx;
}

module.exports = { ROOT, appScripts, loadApp };
