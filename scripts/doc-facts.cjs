// Checked facts for the docs: the design docs (docs/designs/*.md), docs/*.md and the README.
//
// Each doc's numbers come from a facts file beside it, docs/designs/<doc>.facts.js or docs/<doc>.facts.js
// (a facts file for a doc elsewhere names it: `doc: 'README.md'`, relative to the repository root):
//
//   module.exports = {
//     scenarios: { frontier: { base: 'frontier' }, recipe: { base: 'frontier', ds: { urea: null } } },
//     facts: ({ board, fmt }) => [
//       ['frontier urea at ${}/kg', fmt(board('frontier').row('urea').lcopUsdPerKg, 3)],
//     ],
//   };
//
// A fact is a phrase from the doc with `{}` for each number, and the numbers as the code gives them.
// Scenarios are abundance scoreboards run through the app's own store (scripts/lib/node-app.cjs):
//   base      'today' (Store.defaults()) or 'frontier' (+ Store.FRONTIER: every lean design, 10× PV, II 1.5)
//   ds        designs to set ({ preset, overrides }) or drop (null), on top of the base's
//   scenario  other scenario keys (e.g. { kwh: 0.01 })
//   markets   per-market patches (e.g. { naphtha: { worldDemandTPerYear: 203e6 } })
//   config    a deep patch of the engine config the store builds
// Design-module numbers are computed in the facts function itself (require the module).
//
//   node scripts/doc-facts.cjs          compute every fact, report the doc phrases that differ
//   node scripts/doc-facts.cjs --write  rewrite those numbers in the docs and the lock (npm run docs:facts)
//   … --only urea.md,smelter.md         just those docs (the lock keeps the others' phrases)
//
// docs/designs/facts.lock.json keeps every rendered phrase and a hash of the inputs (engine/, data/,
// the store, the facts files). tests/doc-facts.test.js checks, without running anything, that the
// lock is current and that every doc still says what the lock says.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const os = require('node:os');
const { Worker, isMainThread, parentPort } = require('node:worker_threads');

const ROOT = path.join(__dirname, '..');
const DOCS = path.join(ROOT, 'docs', 'designs');
const LOCK = path.join(DOCS, 'facts.lock.json');

// ------------------------------------------------------------------ inputs and their hash
function walk(dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(p));
    else if (/\.(c?js|json)$/.test(e.name)) out.push(p);
  }
  return out;
}
function inputFiles() {
  return [
    ...walk(path.join(ROOT, 'engine')), ...walk(path.join(ROOT, 'data')),
    // Every app script the runner loads (the store reads js/ui/kit.js, among others), and the page that lists them.
    ...require('./lib/node-app.cjs').appScripts().map(s => path.join(ROOT, s)), path.join(ROOT, 'index.html'),
    path.join(ROOT, 'scripts', 'lib', 'node-app.cjs'), __filename,
    // Scripts the facts files reuse (the weather stress test behind docs/weather-stress.md and the README).
    path.join(ROOT, 'scripts', 'weather-stress.mjs'),
    ...factFiles(),
  ].map(p => path.relative(ROOT, p).split(path.sep).join('/')).filter((p, i, all) => all.indexOf(p) === i).sort();
}
function factFiles() {
  return [DOCS, path.join(ROOT, 'docs')].flatMap(dir => fs.readdirSync(dir).filter(f => f.endsWith('.facts.js')).sort().map(f => path.join(dir, f)));
}
// Each facts file and the doc it checks (repository-relative, as the lock keys them).
function factDocs() {
  return factFiles().map(file => {
    const named = require(file).doc;
    const doc = named ? path.join(ROOT, named) : file.replace(/\.facts\.js$/, '.md');
    return { file, doc: path.relative(ROOT, doc).split(path.sep).join('/') };
  });
}
function inputsHash() {
  const h = crypto.createHash('sha256');
  for (const rel of inputFiles()) h.update(rel + '\0').update(fs.readFileSync(path.join(ROOT, rel))).update('\0');
  return h.digest('hex');
}

// ------------------------------------------------------------------ phrases
const NUMBER = '[−+-]?\\d[\\d,]*(?:\\.\\d+)?';
const escape = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function phraseRegex(phrase) {
  return new RegExp(phrase.split('{}').map(escape).join(`(${NUMBER})`), 'g');
}
function render(phrase, values) {
  const parts = phrase.split('{}');
  if (parts.length - 1 !== values.length) throw new Error(`"${phrase}": ${parts.length - 1} placeholders, ${values.length} values`);
  return parts.map((p, i) => p + (i < values.length ? String(values[i]) : '')).join('');
}

// Number formatting as the docs write it: a true minus sign, thousands separators on request.
function fmt(v, digits = 2) {
  if (!Number.isFinite(v)) throw new Error(`not a number: ${v}`);
  const s = Math.abs(v).toFixed(digits);
  return (v < 0 && Number(s) !== 0 ? '−' : '') + s;
}
fmt.pct = (fraction, digits = 1) => fmt(fraction * 100, digits);
fmt.int = v => fmt(v, 0).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
fmt.sig = (v, n = 3) => {
  if (v === 0) return '0';
  const digits = Math.max(0, n - 1 - Math.floor(Math.log10(Math.abs(v))));
  return fmt(Number(v.toPrecision(n)), digits);
};
fmt.signed = (v, digits = 1) => (v > 0 ? '+' : '') + fmt(v, digits);

// ------------------------------------------------------------------ scenarios (worker side)
function deepMerge(target, patch) {
  for (const [k, v] of Object.entries(patch || {})) {
    if (v && typeof v === 'object' && !Array.isArray(v) && target[k] && typeof target[k] === 'object') deepMerge(target[k], v);
    else target[k] = v;
  }
  return target;
}
function runScenario(app, spec) {
  const Store = app.Store;
  const Company = app.FoundryCompany;
  const s = spec.base === 'frontier' ? { ...Store.defaults(), ...Store.FRONTIER } : Store.defaults();
  const ds = { ...(s.ds || {}) };
  for (const [id, entry] of Object.entries(spec.ds || {})) {
    if (entry === null) delete ds[id];
    else ds[id] = entry;
  }
  Object.assign(s, spec.scenario || {}, { ds });
  // A copy: the store hands back the same memoized design units each time, and a patch must not leak
  // into the next scenario run in this worker.
  const config = structuredClone(Store.toConfig(s));
  config.build.allowPathways = null;
  deepMerge(config, spec.config);
  const markets = { ...app.FoundryMarkets.MARKETS };
  for (const [id, patch] of Object.entries(spec.markets || {})) markets[id] = { ...markets[id], ...patch };
  const board = Company.abundanceScoreboard({ pathways: app.FoundryPathways.PATHWAYS, markets, sites: app.FoundrySites.SITES, config }, { sizeMultiple: Store.RANK_SIZE_MULTIPLE });
  return JSON.parse(JSON.stringify({ totals: board.totals, rows: board.rows.map(({ sites, ...r }) => r) }));
}

if (!isMainThread) {
  const app = require('./lib/node-app.cjs').loadApp();
  parentPort.on('message', ({ key, spec }) => {
    try { parentPort.postMessage({ key, board: runScenario(app, spec) }); } catch (e) { parentPort.postMessage({ key, error: e.stack || String(e) }); }
  });
  return;
}

// ------------------------------------------------------------------ main
const canonical = v => (v && typeof v === 'object' && !Array.isArray(v)
  ? `{${Object.keys(v).sort().map(k => `${JSON.stringify(k)}:${canonical(v[k])}`).join(',')}}`
  : JSON.stringify(v));

async function runAll(specs) {
  const keys = Object.keys(specs);
  const out = {};
  if (!keys.length) return out;
  const n = Math.max(1, Math.min(keys.length, os.availableParallelism?.() || os.cpus().length, 4));
  const queue = [...keys];
  await Promise.all(Array.from({ length: n }, () => new Promise((resolve, reject) => {
    const w = new Worker(__filename);
    const next = () => {
      const key = queue.shift();
      if (key === undefined) { w.terminate(); resolve(); return; }
      w.postMessage({ key, spec: specs[key] });
    };
    w.on('message', m => {
      if (m.error) { w.terminate(); reject(new Error(`scenario ${m.key}: ${m.error}`)); return; }
      out[m.key] = m.board;
      process.stderr.write('.');
      next();
    });
    w.on('error', reject);
    next();
  })));
  process.stderr.write('\n');
  return out;
}

function withRow(board, name) {
  if (!board) throw new Error(`no scenario "${name}"`);
  return {
    ...board,
    row(product, pathwayId) {
      const r = board.rows.find(x => x.product === product && (!pathwayId || x.pathwayId === pathwayId));
      if (!r) throw new Error(`scenario "${name}": no row for ${product}${pathwayId ? ` (${pathwayId})` : ''}`);
      return r;
    },
  };
}

async function main() {
  const write = process.argv.includes('--write');
  const onlyArg = process.argv[process.argv.indexOf('--only') + 1];
  if (process.argv.includes('--only') && (!onlyArg || onlyArg.startsWith('--'))) throw new Error('usage: --only <doc>[,<doc>…]');
  // --only takes doc names (urea, urea.md) or repository paths (docs/designs/urea.md, README.md).
  const only = process.argv.includes('--only') ? new Set(onlyArg.split(',').map(d => (d.endsWith('.md') ? d : `${d}.md`))) : null;
  const picked = doc => !only || only.has(doc) || only.has(path.basename(doc));
  const all = factDocs();
  const defs = all.filter(d => picked(d.doc)).map(d => ({ ...d, def: require(d.file) }));
  const specs = {};
  for (const d of defs) for (const spec of Object.values(d.def.scenarios || {})) specs[canonical(spec)] = spec;
  const t0 = Date.now();
  const boards = await runAll(specs);
  process.stderr.write(`${Object.keys(specs).length} scoreboards in ${((Date.now() - t0) / 1000).toFixed(0)} s\n`);

  // With --only, the other docs keep what the lock already has for them.
  const prev = fs.existsSync(LOCK) ? JSON.parse(fs.readFileSync(LOCK, 'utf8')).docs : {};
  const lock = { inputsHash: inputsHash(), docs: {} };
  for (const { doc } of all) if (!picked(doc) && prev[doc]) lock.docs[doc] = prev[doc];
  let changed = 0;
  let missing = 0;
  for (const { doc, def } of defs) {
    const docPath = path.join(ROOT, doc);
    let text = fs.readFileSync(docPath, 'utf8');
    const board = name => withRow(boards[canonical(def.scenarios?.[name] || {})], name);
    const facts = def.facts({ board, fmt, require });
    lock.docs[doc] = [];
    for (const [phrase, ...values] of facts) {
      const want = render(phrase, values);
      lock.docs[doc].push(want);
      const hits = [...text.matchAll(phraseRegex(phrase))];
      if (hits.length !== 1) {
        missing++;
        console.log(`${doc}: "${phrase}" is in the doc ${hits.length} times (want once): ${want}`);
        continue;
      }
      if (hits[0][0] === want) continue;
      changed++;
      console.log(`${doc}: ${hits[0][0]}\n  → ${want}`);
      text = text.slice(0, hits[0].index) + want + text.slice(hits[0].index + hits[0][0].length);
    }
    if (write) fs.writeFileSync(docPath, text);
  }
  if (write && !missing) {
    lock.docs = Object.fromEntries(Object.keys(lock.docs).sort().map(d => [d, lock.docs[d]]));
    fs.writeFileSync(LOCK, JSON.stringify(lock, null, 2) + '\n');
  }
  const total = Object.values(lock.docs).reduce((s, a) => s + a.length, 0);
  console.log(`${total} facts in ${defs.length} docs: ${changed} ${write ? 'updated' : 'differ'}, ${missing} not found once${write && missing ? ' (lock not written)' : ''}`);
  if (missing || (!write && changed)) process.exitCode = 1;
}

module.exports = { inputsHash, inputFiles, factDocs, phraseRegex, render, fmt, LOCK, DOCS, ROOT };
if (require.main === module) main().catch(e => { console.error(e); process.exit(1); });
