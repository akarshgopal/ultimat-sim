// The design docs' numbers are checked facts (scripts/doc-facts.cjs): each comes from the code through
// docs/designs/<doc>.facts.js, and docs/designs/facts.lock.json keeps what they rendered to. This runs
// nothing: it checks that the lock was made from the current code and that each doc still says it.
// When it fails, `npm run docs:facts` recomputes the facts and rewrites the numbers in the docs.
const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const { inputsHash, LOCK, DOCS } = require('../scripts/doc-facts.cjs');

const lock = JSON.parse(fs.readFileSync(LOCK, 'utf8'));

test('the doc facts were computed from the current engine, data and facts files', () => {
  assert.equal(lock.inputsHash, inputsHash(), 'the code behind the design docs changed: run `npm run docs:facts`');
});

test('every design doc with a facts file says what its facts say', () => {
  const withFacts = fs.readdirSync(DOCS).filter(f => f.endsWith('.facts.js')).map(f => f.replace(/\.facts\.js$/, '.md')).sort();
  assert.deepEqual(Object.keys(lock.docs).sort(), withFacts);
  for (const [doc, phrases] of Object.entries(lock.docs)) {
    const text = fs.readFileSync(path.join(DOCS, doc), 'utf8');
    for (const p of phrases) assert.ok(text.includes(p), `${doc} no longer says "${p}": run \`npm run docs:facts\` or fix the phrase in ${doc.replace(/\.md$/, '.facts.js')}`);
  }
});
