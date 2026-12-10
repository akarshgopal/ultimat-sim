import { execSync } from 'node:child_process';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const BUILD_ID = getBuildId();

// Ship exactly what the browser loads: the page, its styles and scripts, the simulation
// worker's imports, the generated data files, and the precomputed default run. Plant models, the solver and
// generators run in Node only (scripts/build-pathways.mjs, scripts/build-sites.mjs).
const INCLUDE = [
  'index.html', 'app.css', 'css', 'js', 'favicon.svg', 'og-image.png', 'sw.js', 'LICENSE', 'NOTICE',
  'engine/utilization.js', 'engine/company.js', 'engine/plant-design.js', 'engine/footprint.js', 'engine/feed-conditions.js', 'data/site-climate.js', 'engine/designs', 'data/pathways.js', 'data/markets.js', 'data/sites.js', 'data/bom.js',
];
await fs.rm(DIST, { recursive: true, force: true });
await fs.mkdir(DIST, { recursive: true });
for (const entry of INCLUDE) {
  const target = path.join(DIST, entry);
  await fs.mkdir(path.dirname(target), { recursive: true });
  await fs.cp(path.join(ROOT, entry), target, { recursive: true });
}
// The default and frontier scenarios' company runs, so the views that show them open without simulating.
const { buildDefaultRun } = await import('./build-default-run.mjs');
for (const scenario of ['default', 'frontier']) {
  const run = await buildDefaultRun(path.join(DIST, 'data', `${scenario}-run.json`), { scenario });
  console.log(`Precomputed the ${scenario} run (${(run.bytes / 1e6).toFixed(2)} MB)`);
}
const indexPath = path.join(DIST, 'index.html');
// Point the app at the precomputed run (js/store.js), versioned like the other assets.
const withRun = (await fs.readFile(indexPath, 'utf8')).replace('</head>',
  '  <meta name="foundry-default-run" content="data/default-run.json">\n  <meta name="foundry-frontier-run" content="data/frontier-run.json">\n  <meta name="foundry-offline" content="sw.js">\n</head>');
await fs.writeFile(indexPath, rewriteLocalAssetUrls(withRun, BUILD_ID)
  .replace('content="data/default-run.json"', `content="data/default-run.json?v=${BUILD_ID}"`)
  .replace('content="data/frontier-run.json"', `content="data/frontier-run.json?v=${BUILD_ID}"`));

console.log(`Built dist/ with asset version ${BUILD_ID}`);

function getBuildId() {
  const envBuildId = (
    process.env.BUILD_ID ||
    process.env.VERCEL_GIT_COMMIT_SHA ||
    process.env.GITHUB_SHA ||
    ''
  ).trim();

  if (envBuildId) return envBuildId.slice(0, 12);

  try {
    return execSync('git rev-parse --short HEAD', {
      cwd: ROOT,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return new Date().toISOString().replace(/[-:.TZ]/g, '').slice(0, 14);
  }
}

function rewriteLocalAssetUrls(html, buildId) {
  return html.replace(/\b(src|href)=(["'])([^"']+)\2/g, (match, attribute, quote, url) => {
    if (!shouldVersionAssetUrl(url)) return match;
    const separator = url.includes('?') ? '&' : '?';
    return `${attribute}=${quote}${url}${separator}v=${buildId}${quote}`;
  });
}

function shouldVersionAssetUrl(url) {
  if (/^(?:[a-z]+:)?\/\//i.test(url)) return false;
  if (/^(?:data:|mailto:|tel:|#)/i.test(url)) return false;
  return /\.(?:css|js)(?:$|[?#])/i.test(url);
}
