// THE 3D ASSET BRIDGE - single image to textured 3D mesh on a local GPU.
//
// WHY THIS EXISTS
// ===============
// Cipher is the operator's local video-game development studio. The roster
// brains write code, NPCs and design; z-image-turbo will cover 2D art. This
// module is the THIRD pillar: an image-to-3D generator that turns one concept
// image into a real mesh file (.obj) on this machine, with no cloud call.
//
// HONESTY RULES (the same as the rest of Cipher)
// ==============================================
//   - the engine is NOT the Covert Engine: this is a separate Python/PyTorch
//     runtime (TripoSR) in its own venv on E:, never a roster tier;
//   - every request records a receipt; a refusal says WHY (model missing,
//     GPU unavailable, input missing, timeout, non-zero exit);
//   - no invented numbers: GPU name, VRAM, runtime versions and timing are
//     read from the actual run;
//   - an unknown model id is refused, never silently served by another.

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { record } from '../evidence.mjs';
import { homePath } from '../home.mjs';

export const ASSETS3D_ROUTE_SCHEMA = 'cipher-assets3d-routes/1';

// WHAT THIS BRIDGE CAN RUN. Measured on this box 2026-12-22 (GTX 1060 6 GB,
// Pascal sm_61, torch 2.8.0+cu126): TripoSR 1.5B at mc-resolution 128 uses
// ~5 GB VRAM and finishes in ~10 s after model load. mc-resolution 256 runs
// OUT OF MEMORY on the 6 GB card. The placement defaults below are the
// MEASURED ones, not the upstream defaults.
export const ASSET_MODELS = [
  {
    id: 'triposr',
    label: 'TripoSR 1.5B (Tripo AI + Stability AI, MIT)',
    task: 'image-to-3d',
    licence: 'MIT (code) / MIT (weights: stabilityai/TripoSR)',
    output: 'mesh.obj (vertex-colour mesh; --bake-texture for UV atlas + PNG)',
    default_mc_resolution: 128,
    default_chunk_size: 4096,
    notes: 'Measured on the GTX 1060 6 GB (Pascal): 128 works; 256 raises CUDA OOM. Needs torch +cu126 (Pascal has no bf16/flash-attn) and uses skimage marching cubes when torchmcubes cannot build.',
  },
];

// MEASURED VRAM FLOOR FOR mc_resolution ABOVE 128. The GTX 1060 6 GB (reported
// 6144 MB) measured CUDA OOM at mc_resolution 256; 128 is the measured
// placement (~5 GB). No larger card was measured, so >128 requires at least
// 8 GB REPORTED and is refused by name below that. When the probe cannot
// report usable VRAM the card cannot be verified, so >128 is refused too
// (MC_RESOLUTION_VRAM_UNREPORTED) instead of being silently clamped and run
// into an out-of-memory failure.
export const MC_RESOLUTION_ABOVE_128_MIN_VRAM_MB = 8192;
export const MC_RESOLUTION_VRAM_REFUSAL = 'MC_RESOLUTION_VRAM_INSUFFICIENT';
export const MC_RESOLUTION_VRAM_UNREPORTED = 'MC_RESOLUTION_VRAM_UNREPORTED';

export const ASSETS3D_ROUTES = [
  { id: 'assets3d-state', path: '/api/assets3d/state', method: 'GET', auth: 'OPERATOR', description: 'The local 3D asset generator: models, runtime readiness (GPU, venv, weights) and recent receipts.' },
  { id: 'assets3d-generate', path: '/api/assets3d/generate', method: 'POST', auth: 'OPERATOR', description: 'Generate one 3D mesh from one image on the local GPU (TripoSR). Body: {model?, image, output_name?, mc_resolution?, chunk_size?, bake_texture?, texture_resolution?}.' },
];

export function matchAssets3DRoute(pathname, method) {
  if (!pathname || !method) return null;
  const wanted = String(method).toUpperCase();
  return ASSETS3D_ROUTES.find((route) => route.path === pathname && route.method === wanted) || null;
}

const HOME_ROOT = 'E:/asset3d';

export function assets3dConfig(env = process.env) {
  return {
    root: env.CIPHER_ASSET3D_ROOT || HOME_ROOT,
    python: env.CIPHER_ASSET3D_PYTHON || path.join(env.CIPHER_ASSET3D_ROOT || HOME_ROOT, 'venv', 'Scripts', 'python.exe'),
    repo: env.CIPHER_ASSET3D_REPO || path.join(env.CIPHER_ASSET3D_ROOT || HOME_ROOT, 'TripoSR'),
    weights: env.CIPHER_ASSET3D_WEIGHTS || path.join(env.CIPHER_ASSET3D_ROOT || HOME_ROOT, 'weights', 'TripoSR'),
    outputs: env.CIPHER_ASSET3D_OUT || path.join(env.CIPHER_ASSET3D_ROOT || HOME_ROOT, 'out'),
    hf: env.CIPHER_ASSET3D_HF || path.join(env.CIPHER_ASSET3D_ROOT || HOME_ROOT, 'hf'),
    u2net: env.CIPHER_ASSET3D_U2NET || path.join(env.CIPHER_ASSET3D_ROOT || HOME_ROOT, 'u2net'),
    tmp: env.CIPHER_ASSET3D_TMP || path.join(env.CIPHER_ASSET3D_ROOT || HOME_ROOT, 'tmp'),
  };
}

function exists(p) { try { return fs.existsSync(p); } catch { return false; } }

// Run one tiny child to read the real runtime facts. Never guessed.
function probePython(cfg) {
  return new Promise((resolve) => {
    let done = false;
    const finish = (v) => { if (!done) { done = true; resolve(v); } };
    if (!exists(cfg.python)) return finish({ ok: false, error: 'PYTHON_MISSING', detail: cfg.python });
    let child;
    try {
      child = spawn(cfg.python, ['-c', 'import torch, json; d={"torch": torch.__version__, "cuda": bool(torch.cuda.is_available())}; d["gpu"] = torch.cuda.get_device_name(0) if d["cuda"] else None; d["vram_mb"] = int(torch.cuda.get_device_properties(0).total_memory/1048576) if d["cuda"] else None; print(json.dumps(d))'], { cwd: cfg.repo, windowsHide: true, env: { ...process.env }, stdio: ['ignore', 'pipe', 'pipe'] });
    } catch (e) {
      return finish({ ok: false, error: 'SPAWN_FAILED', detail: String(e.message || e) });
    }
    let out = '';
    child.stdout.on('data', (d) => { out += d; });
    const timer = setTimeout(() => { try { child.kill(); } catch {} finish({ ok: false, error: 'PROBE_TIMEOUT' }); }, 60000);
    child.on('error', (e) => { clearTimeout(timer); finish({ ok: false, error: 'SPAWN_FAILED', detail: String(e.message || e) }); });
    child.on('close', (code) => {
      clearTimeout(timer);
      try {
        const j = JSON.parse(out.trim().split(/\r?\n/).pop());
        finish({ ok: code === 0, ...j });
      } catch { finish({ ok: false, error: 'PROBE_UNPARSEABLE', code, detail: out.slice(-400) }); }
    });
  });
}

// ONE WEIGHTS PREDICATE FOR STATE AND GENERATE. TripoSR loads config.yaml from
// the weights directory; state used to count model.ckpt OR config.yaml, so a
// weights dir with only model.ckpt read ready:true and then refused WEIGHTS_MISSING.
export function weightsPresent(cfg) {
  return exists(path.join(cfg.weights, 'config.yaml'));
}

// THE STATE PROBE IS CACHED PER PROCESS, keyed by the configured python and
// repo; each call otherwise spawns Python and pays a torch import. The cache
// is invalidated ONLY by resetAssets3dProbeCache(); refresh:true (or
// ?refresh=1 on the GET route); or a change to CIPHER_ASSET3D_PYTHON /
// CIPHER_ASSET3D_REPO, which changes the cache key. Weights presence is NOT
// cached: it is a cheap stat on config.yaml, read fresh on every call.
let _probeCache = null;
export function resetAssets3dProbeCache() {
  _probeCache = null;
}
async function probeCached(cfg, { refresh = false, probe = probePython } = {}) {
  const key = cfg.python + '|' + cfg.repo;
  if (!refresh && _probeCache && _probeCache.key === key) return _probeCache.value;
  const value = await probe(cfg);
  _probeCache = { key, value };
  return value;
}

export async function assets3dState({ refresh = false, probe = probePython } = {}) {
  const cfg = assets3dConfig();
  const weightsOk = weightsPresent(cfg);
  const repoOk = exists(path.join(cfg.repo, 'run.py'));
  const py = await probeCached(cfg, { refresh, probe });
  const gpu = py.ok && py.cuda === true
    ? { available: true, name: py.gpu, vram_mb: py.vram_mb, cuda: py.cuda }
    : { available: false, cuda: false, error: py.error || 'CUDA_UNAVAILABLE' };
  return {
    schema: ASSETS3D_ROUTE_SCHEMA,
    runtime: 'python-pytorch (separate from the Covert Engine text engine)',
    models: ASSET_MODELS.map((m) => ({ ...m, weights: cfg.weights, default_mc_resolution: m.default_mc_resolution, default_chunk_size: m.default_chunk_size })),
    ready: repoOk && weightsOk && py.ok && py.cuda === true,
    components: {
      repo: { present: repoOk, path: cfg.repo },
      weights: { present: weightsOk, path: cfg.weights },
      python: { present: exists(cfg.python), path: cfg.python, error: py.error || null, torch: py.torch || null },
      gpu,
      outputs_dir: cfg.outputs,
    },
    refusals: {
      REPO_MISSING: !repoOk,
      WEIGHTS_MISSING: !weightsOk,
      PYTHON_MISSING: !exists(cfg.python),
      CUDA_UNAVAILABLE: !(py.ok && py.cuda === true),
    },
  };
}

function safeFileName(name) {
  const base = path.basename(String(name || 'asset')).replace(/[^a-zA-Z0-9._-]+/g, '-').slice(0, 60) || 'asset';
  return /\.(obj|glb)$/i.test(base) ? base : base + '.obj';
}

// Run one generation. Resolves with the route payload; never throws.
export async function generateAsset3D(body = {}, { run = (cmd, args, opts) => spawnRun(cmd, args, opts), probe = probePython } = {}) {
  const request = body && typeof body === 'object' ? body : {};
  const modelId = String(request.model || 'triposr').trim();
  const model = ASSET_MODELS.find((m) => m.id === modelId);
  if (!model) return { ok: false, error: 'UNKNOWN_ASSET_MODEL', detail: modelId, models: ASSET_MODELS.map((m) => m.id) };
  const image = String(request.image || '').trim();
  if (!image) return { ok: false, error: 'IMAGE_REQUIRED' };
  if (!exists(image)) return { ok: false, error: 'IMAGE_NOT_FOUND', detail: image };
  const cfg = assets3dConfig();
  if (!exists(path.join(cfg.repo, 'run.py'))) return { ok: false, error: 'REPO_MISSING', detail: cfg.repo };
  if (!weightsPresent(cfg)) return { ok: false, error: 'WEIGHTS_MISSING', detail: cfg.weights };
  if (!exists(cfg.python)) return { ok: false, error: 'PYTHON_MISSING', detail: cfg.python };

  const rawMc = Number(request.mc_resolution);
  const requestedMc = Number.isFinite(rawMc) && rawMc > 0 ? rawMc : model.default_mc_resolution;
  const mcResolution = Math.max(64, Math.min(256, requestedMc));
  const chunkSize = Math.max(1024, Math.min(16384, Number(request.chunk_size) || model.default_chunk_size));
  // 256 OOMS ON THE 6 GB CARD. Above the measured 128 placement the reported
  // VRAM must clear the measured need; a card that cannot be verified is
  // refused by name rather than silently clamped into an OOM failure. The
  // caller's request is preserved in the refusal detail.
  if (mcResolution > 128) {
    let py = null;
    try { py = await probeCached(cfg, { probe }); } catch { py = null; }
    const vramMb = py && py.ok === true && py.cuda === true ? Number(py.vram_mb) : NaN;
    const measured = 'mc_resolution 256 raised CUDA OOM on the 6144 MB GTX 1060; mc_resolution 128 is the measured placement';
    if (!Number.isFinite(vramMb) || vramMb <= 0) {
      return {
        ok: false,
        error: MC_RESOLUTION_VRAM_UNREPORTED,
        detail: {
          requested_mc_resolution: requestedMc,
          effective_mc_resolution: mcResolution,
          reported_vram_mb: null,
          required_vram_mb: MC_RESOLUTION_ABOVE_128_MIN_VRAM_MB,
          measured,
        },
      };
    }
    if (vramMb < MC_RESOLUTION_ABOVE_128_MIN_VRAM_MB) {
      return {
        ok: false,
        error: MC_RESOLUTION_VRAM_REFUSAL,
        detail: {
          requested_mc_resolution: requestedMc,
          effective_mc_resolution: mcResolution,
          reported_vram_mb: vramMb,
          required_vram_mb: MC_RESOLUTION_ABOVE_128_MIN_VRAM_MB,
          measured,
        },
      };
    }
  }
  const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14) + '-' + Math.random().toString(36).slice(2, 6);
  const outName = safeFileName(request.output_name || path.basename(image, path.extname(image)) + '-' + stamp);
  const outDir = path.join(cfg.outputs, outName.replace(/\.(obj|glb)$/i, ''));
  const slotDir = path.join(outDir, '0');
  fs.mkdirSync(slotDir, { recursive: true });
  const logFile = path.join(outDir, 'run.log');

  const args = [path.join(cfg.repo, 'run.py'), image, '--pretrained-model-name-or-path', cfg.weights, '--output-dir', outDir, '--device', 'cuda:0', '--mc-resolution', String(mcResolution), '--chunk-size', String(chunkSize)];
  if (request.bake_texture === true) {
    args.push('--bake-texture', '--texture-resolution', String(Math.max(256, Math.min(2048, Number(request.texture_resolution) || 1024))));
  }
  if (request.no_remove_bg === true) args.push('--no-remove-bg');

  const started = Date.now();
  const env = { ...process.env, HF_HOME: cfg.hf, U2NET_HOME: cfg.u2net, TEMP: cfg.tmp, TMP: cfg.tmp, PYTHONIOENCODING: 'utf-8' };
  const timeoutMs = Math.max(30000, Math.min(1800000, Number(request.timeout_ms) || 900000));
  let res;
  try {
    res = await run(cfg.python, args, { cwd: cfg.repo, env, timeoutMs, logFile });
  } catch (e) {
    res = { ok: false, error: 'SPAWN_FAILED', detail: String(e.message || e), code: null, tail: '' };
  }
  const elapsedMs = Date.now() - started;
  const meshPath = path.join(slotDir, 'mesh.obj');
  const glbPath = path.join(slotDir, 'mesh.glb');
  const produced = exists(meshPath) ? meshPath : (exists(glbPath) ? glbPath : null);
  const receipt = record('asset3d.generate', {
    model: model.id, image, output_name: outName, out_dir: outDir, mc_resolution: mcResolution, chunk_size: chunkSize,
    bake_texture: request.bake_texture === true, ok: Boolean(res.ok && produced), error: res.ok ? (produced ? null : 'OUTPUT_MISSING') : (res.error || 'RUN_FAILED'),
    exit_code: res.code ?? null, elapsed_ms: elapsedMs, mesh_path: produced, mesh_bytes: produced ? (() => { try { return fs.statSync(produced).size; } catch { return null; } })() : null,
  });
  if (!res.ok) {
    return { ok: false, error: res.error || 'RUN_FAILED', exit_code: res.code ?? null, elapsed_ms: elapsedMs, out_dir: outDir, log: res.tail || '', receipt_id: receipt.id, receipt };
  }
  if (!produced) {
    return { ok: false, error: 'OUTPUT_MISSING', elapsed_ms: elapsedMs, out_dir: outDir, log: res.tail || '', receipt_id: receipt.id, receipt };
  }
  return {
    ok: true,
    model: model.id, label: model.label,
    mesh: { path: produced, bytes: receipt.mesh_bytes, format: path.extname(produced).replace('.', '') },
    out_dir: outDir, log_file: logFile,
    placement: { mc_resolution: mcResolution, chunk_size: chunkSize, device: 'cuda:0', bake_texture: request.bake_texture === true },
    elapsed_ms: elapsedMs,
    receipt_id: receipt.id, receipt,
  };
}

// Spawn the child, stream its output to the log file and keep the tail.
// A run that outlives timeoutMs is terminated and reported as TIMEOUT; it is
// not left behind.
export function spawnRun(cmd, args, { cwd, env, timeoutMs, logFile } = {}) {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (v) => { if (!settled) { settled = true; resolve(v); } };
    let tail = '';
    let child;
    try {
      child = spawn(cmd, args, { cwd, env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    } catch (e) { return finish({ ok: false, error: 'SPAWN_FAILED', detail: String(e.message || e), code: null, tail: '' }); }
    let logStream = null;
    try { logStream = fs.createWriteStream(logFile, { flags: 'a' }); } catch { logStream = null; }
    const onData = (d) => {
      const s = d.toString();
      tail = (tail + s).slice(-4000);
      if (logStream) { try { logStream.write(s); } catch {} }
    };
    child.stdout.on('data', onData);
    child.stderr.on('data', onData);
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      try { child.kill(); } catch {}
      setTimeout(() => { try { if (child.exitCode === null) child.kill('SIGKILL'); } catch {} }, 4000).unref?.();
    }, Math.max(1000, Number(timeoutMs) || 900000));
    child.on('error', (e) => { clearTimeout(timer); try { logStream?.end(); } catch {} finish({ ok: false, error: 'SPAWN_FAILED', detail: String(e.message || e), code: null, tail }); });
    child.on('close', (code) => {
      clearTimeout(timer);
      try { logStream?.end(); } catch {}
      if (timedOut) return finish({ ok: false, error: 'TIMEOUT', code, tail });
      // A non-zero exit is a failure even when a partial file exists.
      if (code !== 0) return finish({ ok: false, error: 'RUN_FAILED', code, tail });
      finish({ ok: true, code: 0, tail });
    });
  });
}

export const assets3dRouteHandlers = {
  'assets3d-state': async ({ q } = {}) => {
    const raw = q && typeof q.get === 'function' ? q.get('refresh') : (q && q.refresh);
    return assets3dState({ refresh: raw === '1' || raw === true });
  },
  'assets3d-generate': async ({ body }) => generateAsset3D(body),
};
