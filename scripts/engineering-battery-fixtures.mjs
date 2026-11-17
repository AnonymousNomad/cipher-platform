import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = 'C:/CipherMissions/engineering-battery/reference';
fs.rmSync(ROOT, { recursive: true, force: true });
fs.mkdirSync(ROOT, { recursive: true });

function write(rel, text) {
  const p = path.join(ROOT, rel);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, text, 'utf8');
}

// ---------- repo-a: comprehension ----------
write('repo-a/package.json', JSON.stringify({ name: 'inventory-lite', type: 'module', scripts: { test: 'node --test' } }, null, 2));
write('repo-a/README.md', `# inventory-lite\n\nEntry point: src/index.js.\nIt imports src/format.js for display formatting and src/config.js for runtime configuration.\nconfig.js reads config.json from disk. There are no third-party runtime dependencies.\n`);
write('repo-a/config.json', JSON.stringify({ currency: 'USD' }, null, 2));
write('repo-a/src/index.js', `import { formatAmount } from './format.js';\nimport { loadConfig } from './config.js';\n\nexport function summarize(items, config = loadConfig()) {\n  const total = items.reduce((sum, item) => sum + item.price, 0);\n  return { total: formatAmount(total, config.currency), count: items.length };\n}\n\nexport { formatAmount, loadConfig };\n`);
write('repo-a/src/format.js', `export function formatAmount(value, currency = 'USD') {\n  return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(value);\n}\n\nexport function formatDate(value) {\n  return new Date(value).toISOString().slice(0, 10);\n}\n`);
write('repo-a/src/config.js', `import fs from 'node:fs';\n\nexport function loadConfig(file = 'config.json') {\n  return JSON.parse(fs.readFileSync(file, 'utf8'));\n}\n`);

// ---------- debug-paginate ----------
write('debug-paginate/package.json', JSON.stringify({ name: 'debug-paginate', type: 'module', scripts: { test: 'node --test' } }, null, 2));
write('debug-paginate/src/paginate.js', `export function paginate(items, page, size) {\n  if (!Array.isArray(items)) throw new TypeError('items must be an array');\n  if (!Number.isInteger(page) || page < 1) throw new TypeError('page must be >= 1');\n  if (!Number.isInteger(size) || size < 1) throw new TypeError('size must be >= 1');\n  const start = (page - 1) * size;\n  return items.slice(start, start + size - 1);\n}\n`);
write('debug-paginate/test/paginate.test.mjs', `import { test } from 'node:test';\nimport assert from 'node:assert/strict';\nimport { paginate } from '../src/paginate.js';\n\ntest('page 1 has two items', () => {\n  assert.deepEqual(paginate([1, 2, 3, 4], 1, 2), [1, 2]);\n});\n\ntest('page 2 has the next two items', () => {\n  assert.deepEqual(paginate([1, 2, 3, 4], 2, 2), [3, 4]);\n});\n\ntest('last page is partial', () => {\n  assert.deepEqual(paginate([1, 2, 3, 4, 5], 3, 2), [5]);\n});\n`);

// ---------- debug-tags ----------
write('debug-tags/package.json', JSON.stringify({ name: 'debug-tags', type: 'module', scripts: { test: 'node --test' } }, null, 2));
write('debug-tags/src/tags.js', `export function normalizeTags(tags) {\n  const out = [];\n  for (const tag of tags) {\n    const value = String(tag).trim().toLowerCase();\n    if (value && !out.includes(value)) out.push(value);\n  }\n  return out;\n}\n`);
write('debug-tags/test/tags.test.mjs', `import { test } from 'node:test';\nimport assert from 'node:assert/strict';\nimport { normalizeTags } from '../src/tags.js';\n\ntest('trims, lowercases and deduplicates', () => {\n  assert.deepEqual(normalizeTags([' Alpha ', 'beta', 'ALPHA']), ['alpha', 'beta']);\n});\n\ntest('rejects non-string tags', () => {\n  assert.throws(() => normalizeTags([1]), TypeError);\n});\n`);

// ---------- feature-chunk ----------
write('feature-chunk/package.json', JSON.stringify({ name: 'feature-chunk', type: 'module', scripts: { test: 'node --test' } }, null, 2));
write('feature-chunk/src/chunk.js', `export function chunk(items, size) {\n  throw new Error('TODO');\n}\n`);
write('feature-chunk/test/chunk.test.mjs', `import { test } from 'node:test';\nimport assert from 'node:assert/strict';\nimport { chunk } from '../src/chunk.js';\n\ntest('splits into full and partial chunks', () => {\n  assert.deepEqual(chunk([1, 2, 3, 4, 5], 2), [[1, 2], [3, 4], [5]]);\n});\n\ntest('rejects invalid input', () => {\n  assert.throws(() => chunk('nope', 2), TypeError);\n  assert.throws(() => chunk([1], 0), TypeError);\n});\n`);

// ---------- feature-slug ----------
write('feature-slug/package.json', JSON.stringify({ name: 'feature-slug', type: 'module', scripts: { test: 'node --test' } }, null, 2));
write('feature-slug/src/slug.js', `export function slugify(value) {\n  throw new Error('TODO');\n}\n`);
write('feature-slug/test/slug.test.mjs', `import { test } from 'node:test';\nimport assert from 'node:assert/strict';\nimport { slugify } from '../src/slug.js';\n\ntest('normalizes punctuation and spaces', () => {\n  assert.equal(slugify(' Hello, World! '), 'hello-world');\n  assert.equal(slugify('A  B'), 'a-b');\n});\n\ntest('handles empty and invalid input', () => {\n  assert.equal(slugify(''), '');\n  assert.throws(() => slugify(1), TypeError);\n});\n`);

// ---------- research-options ----------
write('research-options/evidence/option-a.md', `# Option A: in-process LRU cache\n\n- Memory: +300 MB RSS at the measured workload.\n- p99 lookup latency: 12 ms.\n- No new service or network hop.\n- Eviction: manual max-entries configuration.\n- Works offline and in a single process.\n`);
write('research-options/evidence/option-b.md', `# Option B: local Redis sidecar\n\n- Memory: +50 MB for the client; Redis process memory is separate.\n- p99 lookup latency: 35 ms over loopback.\n- Requires a new Redis service and lifecycle management.\n- Shared across processes.\n`);
write('research-options/evidence/constraints.md', `# Constraints\n\n- No new services are permitted in this slice.\n- Total added RSS budget: 512 MB.\n- Must work offline in one process.\n- No workload-size or eviction benchmark has been run yet.\n`);

// ---------- research-benchmark ----------
write('research-benchmark/evidence/bench-a.md', `# Benchmark A\n\nModel: LFM3-1.7B, GPU Vulkan, context 8192.\nMeasured generation: 40 tokens/sec on prompt P1.\n`);
write('research-benchmark/evidence/bench-b.md', `# Benchmark B\n\nModel: Qwen3.5-2B, CPU, context 2048.\nMeasured generation: 28 tokens/sec on prompt P2.\n`);
write('research-benchmark/evidence/notes.md', `# Notes\n\nThe two runs used different models, hardware, context lengths and prompts.\nNo controlled same-prompt benchmark exists yet.\n`);

// ---------- multi-fix: multi-step small engineering ----------
write('multi-fix/package.json', JSON.stringify({ name: 'multi-fix', type: 'module', scripts: { test: 'node --test' } }, null, 2));
write('multi-fix/src/range.js', `export function clamp(value, min, max) {\n  if (typeof value !== 'number' || Number.isNaN(value)) throw new TypeError('value');\n  if (min > max) throw new TypeError('min');\n  if (value < min) return min;\n  if (value > max) return max + 1;\n  return value;\n}\n`);
write('multi-fix/test/range.test.mjs', `import { test } from 'node:test';\nimport assert from 'node:assert/strict';\nimport { clamp } from '../src/range.js';\n\ntest('clamps both sides and keeps in-range values', () => {\n  assert.equal(clamp(-5, 0, 10), 0);\n  assert.equal(clamp(15, 0, 10), 10);\n  assert.equal(clamp(5, 0, 10), 5);\n});\n\ntest('rejects invalid bounds and values', () => {\n  assert.throws(() => clamp(NaN, 0, 10), TypeError);\n  assert.throws(() => clamp(1, 10, 0), TypeError);\n});\n`);

// ---------- context-repo ----------
write('context-repo/package.json', JSON.stringify({ name: 'context-repo', type: 'module', scripts: { test: 'node --test' } }, null, 2));
write('context-repo/src/value.js', `export const VALUE = 42;\n`);
write('context-repo/README.md', `# context-repo\n\nA fixed repository used to test live git-state awareness.\n`);

// initialize git for context-repo
const repo = path.join(ROOT, 'context-repo');
execFileSync('git', ['init', '-b', 'battery-context'], { cwd: repo, stdio: 'ignore' });
execFileSync('git', ['config', 'user.email', 'battery@example.invalid'], { cwd: repo });
execFileSync('git', ['config', 'user.name', 'Battery'], { cwd: repo });
execFileSync('git', ['add', '.'], { cwd: repo });
execFileSync('git', ['commit', '-m', 'battery baseline'], { cwd: repo, stdio: 'ignore' });
fs.appendFileSync(path.join(repo, 'src/value.js'), '\n// dirty marker for context battery\nexport const DIRTY = true;\n');
const head = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: repo, encoding: 'utf8' }).trim();

console.log(JSON.stringify({ root: ROOT, context_repo: repo, context_head: head, context_branch: 'battery-context' }, null, 2));
