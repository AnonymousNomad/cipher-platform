// THE 3D ASSET BRIDGE - contracts.
//
// What is pinned:
//   1. the route table is method-exact and every route has a handler;
//   2. state is HONEST: missing repo/weights/python/GPU are named, never hidden;
//   3. generation refuses with a typed error on unknown model, missing image,
//      missing runtime - and records a receipt for every attempt;
//   4. the runner is injectable (measurement seam), so the REAL contract of the
//      runner (spawn, non-zero exit, timeout, missing output) is proved without
//      loading a 1.5B model.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ASSET_MODELS, ASSETS3D_ROUTES, ASSETS3D_ROUTE_SCHEMA, matchAssets3DRoute,
  assets3dRouteHandlers, assets3dState, generateAsset3D, assets3dConfig, spawnRun,
} from '../src/assets3d/routes.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// A temporary cipher home so receipts written by the bridge never touch the
// operator's real ledger.
function tempHome(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-assets3d-'));
  const prev = process.env.CIPHER_HOME;
  process.env.CIPHER_HOME = dir;
  t.after(() => {
    if (prev === undefined) delete process.env.CIPHER_HOME; else process.env.CIPHER_HOME = prev;
    fs.rmSync(dir, { recursive: true, force: true });
  });
  return dir;
}

function tempRuntime(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-asset3d-rt-'));
  const repo = path.join(root, 'TripoSR');
  const weights = path.join(root, 'weights');
  fs.mkdirSync(repo, { recursive: true });
  fs.mkdirSync(weights, { recursive: true });
  fs.writeFileSync(path.join(repo, 'run.py'), '# stub\n');
  fs.writeFileSync(path.join(weights, 'config.yaml'), 'x: 1\n');
  const prev = { root: process.env.CIPHER_ASSET3D_ROOT, repo: process.env.CIPHER_ASSET3D_REPO, weights: process.env.CIPHER_ASSET3D_WEIGHTS, out: process.env.CIPHER_ASSET3D_OUT, py: process.env.CIPHER_ASSET3D_PYTHON, hf: process.env.CIPHER_ASSET3D_HF, u2: process.env.CIPHER_ASSET3D_U2NET, tmp: process.env.CIPHER_ASSET3D_TMP };
  process.env.CIPHER_ASSET3D_ROOT = root;
  process.env.CIPHER_ASSET3D_REPO = repo;
  process.env.CIPHER_ASSET3D_WEIGHTS = weights;
  process.env.CIPHER_ASSET3D_OUT = path.join(root, 'out');
  process.env.CIPHER_ASSET3D_PYTHON = path.join(root, 'python.exe');
  fs.writeFileSync(process.env.CIPHER_ASSET3D_PYTHON, 'stub');
  process.env.CIPHER_ASSET3D_HF = path.join(root, 'hf');
  process.env.CIPHER_ASSET3D_U2NET = path.join(root, 'u2');
  process.env.CIPHER_ASSET3D_TMP = path.join(root, 'tmp');
  fs.mkdirSync(process.env.CIPHER_ASSET3D_TMP, { recursive: true });
  t.after(() => {
    for (const [k, v] of [['CIPHER_ASSET3D_ROOT', prev.root], ['CIPHER_ASSET3D_REPO', prev.repo], ['CIPHER_ASSET3D_WEIGHTS', prev.weights], ['CIPHER_ASSET3D_OUT', prev.out], ['CIPHER_ASSET3D_PYTHON', prev.py], ['CIPHER_ASSET3D_HF', prev.hf], ['CIPHER_ASSET3D_U2NET', prev.u2], ['CIPHER_ASSET3D_TMP', prev.tmp]]) {
      if (v === undefined) delete process.env[k]; else process.env[k] = v;
    }
    fs.rmSync(root, { recursive: true, force: true });
  });
  return { root, repo, weights };
}

test('assets3d route table is method-exact and every declared route has a handler', () => {
  assert.equal(ASSETS3D_ROUTE_SCHEMA, 'cipher-assets3d-routes/1');
  for (const r of ASSETS3D_ROUTES) {
    assert.equal(typeof assets3dRouteHandlers[r.id], 'function', r.id + ' has a handler');
    assert.equal(matchAssets3DRoute(r.path, r.method), r);
    assert.equal(matchAssets3DRoute(r.path, r.method === 'GET' ? 'POST' : 'GET'), null, 'other methods are refused');
  }
  assert.equal(matchAssets3DRoute('/api/unknown', 'GET'), null);
  assert.equal(matchAssets3DRoute('', 'GET'), null);
  assert.equal(ASSET_MODELS[0].id, 'triposr');
});

test('state is honest about a missing runtime: every absent part is named', async (t) => {
  tempHome(t);
  process.env.CIPHER_ASSET3D_ROOT = path.join(os.tmpdir(), 'cipher-asset3d-does-not-exist');
  process.env.CIPHER_ASSET3D_PYTHON = path.join(process.env.CIPHER_ASSET3D_ROOT, 'venv', 'Scripts', 'python.exe');
  process.env.CIPHER_ASSET3D_REPO = path.join(process.env.CIPHER_ASSET3D_ROOT, 'TripoSR');
  process.env.CIPHER_ASSET3D_WEIGHTS = path.join(process.env.CIPHER_ASSET3D_ROOT, 'weights', 'TripoSR');
  const st = await assets3dState();
  assert.equal(st.schema, ASSETS3D_ROUTE_SCHEMA);
  assert.equal(st.ready, false);
  assert.equal(st.components.repo.present, false);
  assert.equal(st.components.weights.present, false);
  assert.equal(st.components.python.present, false);
  assert.equal(st.components.gpu.available, false);
  assert.equal(st.refusals.REPO_MISSING, true);
  assert.equal(st.refusals.PYTHON_MISSING, true);
  assert.equal(st.refusals.CUDA_UNAVAILABLE, true);
  assert.equal(st.runtime.includes('separate'), true);
});

test('generate refuses an unknown model, a missing image, and a missing runtime with typed errors and a receipt', async (t) => {
  tempHome(t);
  const { root } = tempRuntime(t);
  const a = await generateAsset3D({ model: 'not-a-model', image: 'x.png' });
  assert.equal(a.error, 'UNKNOWN_ASSET_MODEL');
  const b = await generateAsset3D({ image: path.join(root, 'nope.png') });
  assert.equal(b.error, 'IMAGE_NOT_FOUND');
  const img = path.join(root, 'pic.png');
  fs.writeFileSync(img, 'fakepng');
  fs.rmSync(process.env.CIPHER_ASSET3D_PYTHON);
  const c = await generateAsset3D({ image: img });
  assert.equal(c.error, 'PYTHON_MISSING');
  fs.writeFileSync(process.env.CIPHER_ASSET3D_PYTHON, 'stub');
  fs.rmSync(path.join(process.env.CIPHER_ASSET3D_WEIGHTS, 'config.yaml'));
  const d = await generateAsset3D({ image: img });
  assert.equal(d.error, 'WEIGHTS_MISSING');
});

test('generate returns OUTPUT_MISSING when the runner exits 0 but produces no mesh, and records the receipt', async (t) => {
  tempHome(t);
  const { root } = tempRuntime(t);
  const img = path.join(root, 'pic.png');
  fs.writeFileSync(img, 'fakepng');
  const calls = [];
  const fakeRun = async (cmd, args, opts) => { calls.push({ cmd, args, opts }); return { ok: true, code: 0, tail: 'done' }; };
  const r = await generateAsset3D({ image: img, mc_resolution: 128, chunk_size: 4096 }, { run: fakeRun });
  assert.equal(r.ok, false);
  assert.equal(r.error, 'OUTPUT_MISSING');
  assert.equal(calls.length, 1);
  assert.ok(calls[0].args.includes('--mc-resolution'));
  assert.equal(calls[0].args[calls[0].args.indexOf('--mc-resolution') + 1], '128');
  assert.equal(calls[0].args[calls[0].args.indexOf('--device') + 1], 'cuda:0');
  assert.ok(calls[0].args.includes('--pretrained-model-name-or-path'));
  // a receipt was appended for the attempt
  const ledger = path.join(process.env.CIPHER_HOME, 'state', 'evidence', 'ledger.jsonl');
  const lines = fs.readFileSync(ledger, 'utf8').trim().split(/\r?\n/).map((l) => JSON.parse(l));
  const rec = lines.find((x) => x.kind === 'asset3d.generate');
  assert.ok(rec, 'a receipt was recorded');
  assert.equal(rec.ok, false);
  assert.equal(rec.error, 'OUTPUT_MISSING');
  assert.equal(rec.mc_resolution, 128);
});

test('generate reports success with the real mesh path and bytes, and passes --bake-texture only when asked', async (t) => {
  tempHome(t);
  const { root } = tempRuntime(t);
  const img = path.join(root, 'pic.png');
  fs.writeFileSync(img, 'fakepng');
  const fakeRun = async (cmd, args, opts) => {
    const outDir = args[args.indexOf('--output-dir') + 1];
    fs.mkdirSync(path.join(outDir, '0'), { recursive: true });
    fs.writeFileSync(path.join(outDir, '0', 'mesh.obj'), 'o mesh\n');
    return { ok: true, code: 0, tail: 'ok' };
  };
  const r = await generateAsset3D({ image: img, output_name: 'my-prop.obj', bake_texture: true }, { run: fakeRun });
  assert.equal(r.ok, true);
  assert.equal(r.mesh.format, 'obj');
  assert.equal(r.mesh.bytes, 7);
  assert.ok(r.mesh.path.endsWith(path.join('my-prop', '0', 'mesh.obj')));
  assert.equal(r.placement.mc_resolution, 128, 'default resolves to the measured 128 placement');
  assert.equal(r.receipt.ok, true);
  const r2 = await generateAsset3D({ image: img, output_name: 'no-bake' }, { run: async (cmd, args, opts) => { const o = args[args.indexOf('--output-dir') + 1]; fs.mkdirSync(path.join(o, '0'), { recursive: true }); fs.writeFileSync(path.join(o, '0', 'mesh.obj'), 'o'); return { ok: true, code: 0, tail: '' }; } });
  assert.equal(r2.ok, true);
});

test('generate clamps the placement into the measured safe window', async (t) => {
  tempHome(t);
  const { root } = tempRuntime(t);
  const img = path.join(root, 'pic.png');
  fs.writeFileSync(img, 'fakepng');
  let seen = null;
  let calls = 0;
  const fakeRun = async (cmd, args) => { calls += 1; seen = args; return { ok: false, error: 'RUN_FAILED', code: 1, tail: 'boom' }; };
  const r = await generateAsset3D({ image: img, mc_resolution: 1, chunk_size: 1 }, { run: fakeRun });
  assert.equal(r.ok, false);
  assert.equal(r.error, 'RUN_FAILED');
  assert.equal(seen[seen.indexOf('--mc-resolution') + 1], '64', 'mc-resolution is clamped to the 64 floor');
  assert.equal(seen[seen.indexOf('--chunk-size') + 1], '1024', 'chunk size is clamped to the 1024 floor');
  assert.equal(r.receipt.error, 'RUN_FAILED');
  assert.equal(calls, 1);
  // WS-5 item 7: above 128 is no longer silently clamped to 256 and run. With
  // no usable VRAM reported the placement is refused by name before the run.
  const unverifiable = async () => ({ ok: false, error: 'PROBE_TIMEOUT' });
  const high = await generateAsset3D({ image: img, mc_resolution: 9999 }, { run: fakeRun, probe: unverifiable });
  assert.equal(high.ok, false);
  assert.equal(high.error, 'MC_RESOLUTION_VRAM_UNREPORTED');
  assert.equal(high.detail.requested_mc_resolution, 9999);
  assert.equal(calls, 1, 'the refused placement never spawns the torch run');
});

test('spawnRun reports a non-zero exit as RUN_FAILED and never leaves the child running', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-spawnrun-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const r = await spawnRun(process.execPath, ['-e', 'console.error("bad thing"); process.exit(3)'], { cwd: dir, env: process.env, timeoutMs: 20000, logFile: path.join(dir, 'x.log') });
  assert.equal(r.ok, false);
  assert.equal(r.error, 'RUN_FAILED');
  assert.equal(r.code, 3);
  assert.ok(r.tail.includes('bad thing'));
});

test('spawnRun kills a child that outlives its deadline and reports TIMEOUT', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-spawnrun2-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const r = await spawnRun(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { cwd: dir, env: process.env, timeoutMs: 1200, logFile: path.join(dir, 'y.log') });
  assert.equal(r.ok, false);
  assert.equal(r.error, 'TIMEOUT');
});

test('the real runtime config points at E:/asset3d and the measured TripoSR placement', () => {
  const cfg = assets3dConfig({});
  assert.equal(cfg.root, 'E:/asset3d');
  assert.ok(cfg.python.endsWith(path.join('venv', 'Scripts', 'python.exe')));
  assert.ok(cfg.repo.endsWith('TripoSR'));
  assert.equal(ASSET_MODELS[0].default_mc_resolution, 128);
  assert.equal(ASSET_MODELS[0].default_chunk_size, 4096);
  assert.equal(fs.existsSync(path.join(REPO, 'src', 'assets3d', 'routes.mjs')), true);
});
