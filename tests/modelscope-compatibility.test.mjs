import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateCompatibility, parseShardName, validateSplit, groupQuants, findQuantGroup,
  ADMITTED_ARCHITECTURES, RESIDENT_CEILING_BYTES, formatBytes,
} from '../src/modelscope/compatibility.mjs';

const sha = (n) => String(n).padStart(64, '0').slice(-64);
const file = (p, size, hash) => ({ path: p, size, sha256: hash === undefined ? sha(p.length + size) : hash, type: 'blob' });
const publicModel = { private: false, gated: false, visibility: 'public', tags: ['library:gguf'], tasks: ['text-generation'], license: 'apache-2.0', downloads: 10, likes: 1 };

test('the admitted architecture list is exactly the engine allow-list', () => {
  assert.deepEqual([...ADMITTED_ARCHITECTURES].sort(), ['deepseek2', 'gemma4', 'inkling2_loop', 'lfm2', 'lfm3', 'qwen2', 'qwen35', 'qwen4exp'].sort());
  assert.equal(RESIDENT_CEILING_BYTES, 15 * 1024 ** 3);
  assert.equal(formatBytes(1024 ** 3), '1.0 GiB');
});

test('FITS when public, hashed, complete, admitted architecture from the header, and within the ceiling', () => {
  const r = evaluateCompatibility({
    model: publicModel,
    files: [file('model-Q4_K_M.gguf', 5 * 1024 ** 3)],
    architecture: 'gemma4', headerRead: true, architectureHint: 'qwen3',
  });
  assert.equal(r.ok, true);
  assert.equal(r.verdict, 'FITS');
  assert.equal(r.installable, true);
  assert.equal(r.provisional, false);
  assert.equal(r.architecture_source, 'HEADER');
  assert.equal(r.architecture, 'gemma4');
  assert.match(r.verdict_line, /^FITS/);
});

test('the GGUF header is authoritative over a misleading ModelScope tag hint', () => {
  const hintLied = evaluateCompatibility({ model: publicModel, files: [file('m.gguf', 1000)], architecture: 'qwen3', headerRead: true, architectureHint: 'qwen2' });
  assert.equal(hintLied.ok, false);
  assert.equal(hintLied.verdict, 'ARCHITECTURE NOT ADMITTED');
  assert.equal(hintLied.architecture_source, 'HEADER');
  const hintUnadmitted = evaluateCompatibility({ model: publicModel, files: [file('m.gguf', 1000)], architecture: null, headerRead: false, architectureHint: 'qwen3' });
  assert.equal(hintUnadmitted.verdict, 'ARCHITECTURE NOT ADMITTED');
  assert.equal(hintUnadmitted.architecture_source, 'HINT');
  const hintAdmittedProvisional = evaluateCompatibility({ model: publicModel, files: [file('m.gguf', 1000)], architecture: null, headerRead: false, architectureHint: 'lfm3' });
  assert.equal(hintAdmittedProvisional.verdict, 'FITS');
  assert.equal(hintAdmittedProvisional.provisional, true);
  assert.equal(hintAdmittedProvisional.architecture_source, 'HINT');
  const missingHeader = evaluateCompatibility({ model: publicModel, files: [file('m.gguf', 1000)], architecture: null, headerRead: true });
  assert.equal(missingHeader.verdict, 'ARCHITECTURE NOT ADMITTED');
});

test('TOO LARGE measures the selected quant against the 15 GiB resident ceiling', () => {
  const r = evaluateCompatibility({ model: publicModel, files: [file('big.gguf', 16 * 1024 ** 3)], architecture: 'gemma4', headerRead: true });
  assert.equal(r.ok, false);
  assert.equal(r.verdict, 'TOO LARGE');
  assert.equal(r.installable, false);
  assert.match(r.verdict_line, /16\.0 GiB/);
  const exact = evaluateCompatibility({ model: publicModel, files: [file('edge.gguf', 15 * 1024 ** 3)], architecture: 'gemma4', headerRead: true });
  assert.equal(exact.verdict, 'FITS');
});

test('INCOMPLETE SPLIT refuses a missing shard (every <n>-of-<N> must be present)', () => {
  const p = parseShardName('Qwen4-Q4_K_M-00001-of-00002.gguf');
  assert.deepEqual({ prefix: p.prefix, part: p.part, total: p.total }, { prefix: 'Qwen4-Q4_K_M', part: 1, total: 2 });
  const missing = evaluateCompatibility({
    model: publicModel,
    files: [file('Qwen4-Q4_K_M-00001-of-00002.gguf', 1000)],
    architecture: 'qwen4exp', headerRead: true,
  });
  assert.equal(missing.ok, false);
  assert.equal(missing.verdict, 'INCOMPLETE SPLIT');
  assert.match(missing.reason, /1 of 2|missing/i);
});

test('INCOMPLETE SPLIT refuses a shard set whose count disagrees with the header split.count', () => {
  const files = [
    file('Qwen4-Q4_K_M-00001-of-00002.gguf', 1000),
    file('Qwen4-Q4_K_M-00002-of-00002.gguf', 1000),
  ];
  const good = evaluateCompatibility({ model: publicModel, files, architecture: 'qwen4exp', headerRead: true, splitHeaderCount: 2 });
  assert.equal(good.verdict, 'FITS');
  const bad = evaluateCompatibility({ model: publicModel, files, architecture: 'qwen4exp', headerRead: true, splitHeaderCount: 3 });
  assert.equal(bad.ok, false);
  assert.equal(bad.verdict, 'INCOMPLETE SPLIT');
  const headerExpectsMore = evaluateCompatibility({ model: publicModel, files: [file('single.gguf', 1000)], architecture: 'qwen4exp', headerRead: true, splitHeaderCount: 2 });
  assert.equal(headerExpectsMore.verdict, 'INCOMPLETE SPLIT');
});

test('NO PUBLISHER HASH refuses any selected file without a SHA-256 in the tree', () => {
  const r = evaluateCompatibility({
    model: publicModel,
    files: [
      file('a.gguf', 100),
      { path: 'b.gguf', size: 100, sha256: null, type: 'blob' },
    ],
    architecture: 'gemma4', headerRead: true,
  });
  assert.equal(r.ok, false);
  assert.equal(r.verdict, 'NO PUBLISHER HASH');
  assert.match(r.reason, /b\.gguf/);
});

test('GATED refuses private, gated and non-public repositories', () => {
  for (const model of [
    { ...publicModel, private: true },
    { ...publicModel, gated: true },
    { ...publicModel, visibility: 'private' },
    { ...publicModel, visibility: 'gated' },
  ]) {
    const r = evaluateCompatibility({ model, files: [file('m.gguf', 1000)], architecture: 'gemma4', headerRead: true });
    assert.equal(r.ok, false);
    assert.equal(r.verdict, 'GATED');
  }
});

test('GATED outranks the other disqualifiers; structural checks outrank fit', () => {
  const gatedTooLarge = evaluateCompatibility({ model: { ...publicModel, gated: true }, files: [file('big.gguf', 16 * 1024 ** 3)], architecture: 'qwen3', headerRead: true });
  assert.equal(gatedTooLarge.verdict, 'GATED');
  const noHashIncomplete = evaluateCompatibility({
    model: publicModel,
    files: [{ path: 'x-00001-of-00002.gguf', size: 10, sha256: null }, { path: 'x-00002-of-00002.gguf', size: 10, sha256: sha(2) }],
    architecture: 'qwen4exp', headerRead: true,
  });
  assert.equal(noHashIncomplete.verdict, 'NO PUBLISHER HASH');
  const unadmittedTooLarge = evaluateCompatibility({ model: publicModel, files: [file('big.gguf', 16 * 1024 ** 3)], architecture: 'qwen3', headerRead: true });
  assert.equal(unadmittedTooLarge.verdict, 'ARCHITECTURE NOT ADMITTED');
});

test('groupQuants separates single files, split sets and sidecars and preserves incomplete sets', () => {
  const tree = [
    file('Q4_K_M/Model-Q4_K_M.gguf', 200),
    file('Q8_0/Model-Q8_0-00001-of-00002.gguf', 100),
    file('Q8_0/Model-Q8_0-00002-of-00002.gguf', 100),
    file('Q8_0/mmproj-F16.gguf', 50),
    file('Q4_K_M/README.md', 5),
    { path: 'Q2/Model-Q2-00001-of-00002.gguf', size: 10, sha256: sha(1), type: 'blob' },
  ];
  const groups = groupQuants(tree);
  assert.equal(groups.length, 3);
  const single = groups.find((g) => g.key === 'Model-Q4_K_M');
  assert.ok(single);
  assert.equal(single.kind, 'single');
  assert.equal(single.total_bytes, 200);
  const split = groups.find((g) => g.kind === 'split' && g.key === 'Q8_0/Model-Q8_0');
  assert.ok(split);
  assert.equal(split.shards, 2);
  assert.equal(split.total_bytes, 200);
  assert.equal(split.incomplete, false);
  const incomplete = groups.find((g) => g.incomplete === true);
  assert.ok(incomplete);
  assert.equal(findQuantGroup(groups, 'Q8_0/Model-Q8_0').kind, 'split');
  assert.equal(findQuantGroup(groups, 'Model-Q4_K_M').kind, 'single');
  assert.equal(findQuantGroup(groups, 'nope'), null);
  assert.equal(validateSplit([]).ok, true);
});
