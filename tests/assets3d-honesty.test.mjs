// asset3d honesty: one weights predicate for state and generate, a named VRAM
// refusal above the measured 128 placement on a 6 GB card, and a cached probe.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  assets3dState, generateAsset3D, resetAssets3dProbeCache, weightsPresent, assets3dConfig,
} from '../src/assets3d/routes.mjs';

function tempRuntime(t, { configYaml = true, ckpt = false } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-asset3d-honesty-'));
  const repo = path.join(root, 'TripoSR');
  const weights = path.join(root, 'weights');
  fs.mkdirSync(repo, { recursive: true });
  fs.mkdirSync(weights, { recursive: true });
  fs.writeFileSync(path.join(repo, 'run.py'), '# stub\n');
  if (configYaml) fs.writeFileSync(path.join(weights, 'config.yaml'), 'x: 1\n');
  if (ckpt) fs.writeFileSync(path.join(weights, 'model.ckpt'), 'stub weights\n');
  const keys = ['CIPHER_ASSET3D_ROOT', 'CIPHER_ASSET3D_REPO', 'CIPHER_ASSET3D_WEIGHTS', 'CIPHER_ASSET3D_OUT', 'CIPHER_ASSET3D_PYTHON', 'CIPHER_ASSET3D_HF', 'CIPHER_ASSET3D_U2NET', 'CIPHER_ASSET3D_TMP'];
  const prev = {};
  for (const key of keys) prev[key] = process.env[key];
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
  resetAssets3dProbeCache();
  t.after(() => {
    for (const key of keys) {
      if (prev[key] === undefined) delete process.env[key]; else process.env[key] = prev[key];
    }
    resetAssets3dProbeCache();
    fs.rmSync(root, { recursive: true, force: true });
  });
  return { root, repo, weights };
}

test('state and generate agree on the single weights predicate (config.yaml)', async (t) => {
  const { root } = tempRuntime(t, { configYaml: false, ckpt: true });
  assert.equal(weightsPresent(assets3dConfig()), false);
  const probe = async () => ({ ok: true, cuda: true, gpu: 'STUB GPU', vram_mb: 6144, torch: 'stub' });
  const st = await assets3dState({ probe });
  assert.equal(st.components.weights.present, false, 'model.ckpt without config.yaml is not usable weights');
  assert.equal(st.refusals.WEIGHTS_MISSING, true);
  assert.equal(st.ready, false);
  const img = path.join(root, 'pic.png');
  fs.writeFileSync(img, 'fakepng');
  let ran = 0;
  const refused = await generateAsset3D({ image: img }, {
    run: async () => { ran += 1; return { ok: true, code: 0, tail: '' }; },
    probe,
  });
  assert.equal(refused.error, 'WEIGHTS_MISSING');
  assert.equal(ran, 0);
});

test('generate refuses mc_resolution above 128 when the reported VRAM is below the measured need', async (t) => {
  const { root } = tempRuntime(t);
  const img = path.join(root, 'pic.png');
  fs.writeFileSync(img, 'fakepng');
  const probe = async () => ({ ok: true, cuda: true, gpu: '6 GB card', vram_mb: 6144, torch: 'stub' });
  let ran = 0;
  const run = async () => { ran += 1; return { ok: false, error: 'RUN_FAILED', code: 1, tail: 'would have OOMed' }; };
  const refused = await generateAsset3D({ image: img, mc_resolution: 256 }, { run, probe });
  assert.equal(refused.ok, false);
  assert.equal(refused.error, 'MC_RESOLUTION_VRAM_INSUFFICIENT');
  assert.equal(refused.detail.reported_vram_mb, 6144);
  assert.equal(refused.detail.required_vram_mb, 8192);
  assert.equal(ran, 0, 'the torch run must not be spawned for a refused placement');
  // The measured 128 placement still runs on the same 6 GB card.
  const accepted = await generateAsset3D({ image: img, mc_resolution: 128 }, { run, probe });
  assert.notEqual(accepted.error, 'MC_RESOLUTION_VRAM_INSUFFICIENT');
  assert.equal(ran, 1);
});

test('the state probe is cached per process and refresh re-measures', async (t) => {
  tempRuntime(t);
  let calls = 0;
  const probe = async () => { calls += 1; return { ok: true, cuda: true, gpu: 'STUB GPU', vram_mb: 6144, torch: 'stub' }; };
  const first = await assets3dState({ probe });
  const second = await assets3dState({ probe });
  assert.equal(calls, 1, 'the second state read reuses the cached probe');
  assert.deepEqual(second.components.gpu, first.components.gpu);
  const refreshed = await assets3dState({ probe, refresh: true });
  assert.equal(calls, 2, 'refresh asks the runtime again');
  assert.equal(refreshed.components.gpu.vram_mb, 6144);
});
