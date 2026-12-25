// IMAGE GENERATION capability - offline tests.
//
// No model, no GPU, no network and no real runtime: every test injects a stub
// spawn (deps.spawnImpl) and a temporary runtime record. The real spawn path is
// proven by the live measurement recorded in evidence/, not here.
//
// CIPHER_HOME is redirected to a temp directory BEFORE the capability is
// imported, so no test reads or writes owner state. The card lease is never
// taken for real: a test either says the host has RAM to spare
// (freeRamBytes) or injects its own supervisor.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const TMP_HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-image-home-'));
process.env.CIPHER_HOME = TMP_HOME;

const {
  IMAGE_RUNTIME_SCHEMA,
  generate,
  status,
  configure,
  buildArgs,
  normaliseJob,
  loadRuntimeConfig,
  cardNeed,
} = await import('../src/capabilities/image-generate.mjs');

const PNG_HEAD = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
// A host with RAM to spare never takes a lease, whatever the real machine has.
const NO_LEASE = { freeRamBytes: 64 * 1024 ** 3 };

function makeDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-image-case-'));
}

function writeRecord(dir, overrides = {}) {
  const config = {
    schema: IMAGE_RUNTIME_SCHEMA,
    exe: path.join(dir, 'sd-cli.exe'),
    diffusion_model: path.join(dir, 'z_image_turbo-Q4_K.gguf'),
    llm: path.join(dir, 'Qwen3-4B-Instruct-2507-Q4_K_M.gguf'),
    vae: path.join(dir, 'ae.safetensors'),
    output_dir: path.join(dir, 'images'),
    offload_to_cpu: true,
    vae_tiling: true,
    timeout_ms: 5000,
    defaults: { width: 1024, height: 1024, steps: 8, cfg_scale: 1.0 },
    ...overrides,
  };
  for (const file of [config.exe, config.diffusion_model, config.llm, config.vae]) {
    if (!fs.existsSync(file)) fs.writeFileSync(file, 'x');
  }
  const configPath = path.join(dir, 'image-runtime.json');
  fs.writeFileSync(configPath, JSON.stringify(config));
  return { config, configPath };
}

function stubRuntime({ code = 0, error = null, ms = 1200, writeOutput = true, wait = null, log = 'stub runtime log line\n' } = {}) {
  const calls = [];
  const impl = async ({ exe, argv, logPath, timeoutMs }) => {
    calls.push({ exe, argv, logPath, timeoutMs });
    fs.writeFileSync(logPath, log);
    if (wait) await wait;
    if (writeOutput) {
      const out = argv[argv.indexOf('-o') + 1];
      fs.writeFileSync(out, PNG_HEAD);
    }
    return { code, error, ms };
  };
  impl.calls = calls;
  return impl;
}

// The supervisor as the capability sees it. Nothing here touches a real engine.
function supervisorDouble({ running = true, ready = true, busy = false, resumeReady = true } = {}) {
  const calls = { state: 0, busy: 0, pause: 0, resume: 0 };
  let isRunning = running;
  let isReady = ready;
  const sup = {
    calls,
    state: () => { calls.state += 1; return { running: isRunning, ready: isReady }; },
    busy: async () => { calls.busy += 1; return busy; },
    pause: () => { calls.pause += 1; isRunning = false; isReady = false; return { ok: true, reason: 'STOPPED' }; },
    resume: () => { calls.resume += 1; isRunning = true; isReady = resumeReady; return { ok: true }; },
  };
  // The engine's port answers only while the double says the engine runs.
  sup.portAccepts = async () => isRunning;
  return sup;
}

// Every existing call goes through this, so no test depends on the host's RAM.
const generateHermetic = (args, deps = {}) => generate(args, { ...NO_LEASE, ...deps });

test('no runtime record: the request is refused by name and nothing is spawned', async () => {
  const dir = makeDir();
  const spawnImpl = stubRuntime();
  const res = await generateHermetic({ prompt: 'a blue ball' }, { configPath: path.join(dir, 'absent.json'), spawnImpl, seed: 1 });
  assert.equal(res.ok, false);
  assert.equal(res.error, 'IMAGE_RUNTIME_NOT_CONFIGURED');
  assert.equal(spawnImpl.calls.length, 0);
});

test('a record with the wrong schema or a missing field is refused', async () => {
  const dir = makeDir();
  const badSchema = path.join(dir, 'bad-schema.json');
  fs.writeFileSync(badSchema, JSON.stringify({ schema: 'something-else', exe: 'x' }));
  const a = await generateHermetic({ prompt: 'x' }, { configPath: badSchema, spawnImpl: stubRuntime(), seed: 1 });
  assert.equal(a.error, 'IMAGE_RUNTIME_RECORD_INVALID');

  const missingField = path.join(dir, 'missing.json');
  fs.writeFileSync(missingField, JSON.stringify({ schema: IMAGE_RUNTIME_SCHEMA, exe: 'x', diffusion_model: 'y' }));
  const b = await generateHermetic({ prompt: 'x' }, { configPath: missingField, spawnImpl: stubRuntime(), seed: 1 });
  assert.equal(b.error, 'IMAGE_RUNTIME_RECORD_INVALID');
  assert.match(b.detail, /llm/);
  assert.match(b.detail, /vae/);
});

test('a component that is not on disk is refused before any spawn', async () => {
  const dir = makeDir();
  const { configPath } = writeRecord(dir);
  fs.rmSync(path.join(dir, 'ae.safetensors'));
  const spawnImpl = stubRuntime();
  const res = await generateHermetic({ prompt: 'a blue ball' }, { configPath, spawnImpl, seed: 1 });
  assert.equal(res.error, 'IMAGE_COMPONENT_MISSING');
  assert.match(res.detail, /vae=/);
  assert.equal(spawnImpl.calls.length, 0);
});

test('the prompt is required, bounded, and a non-string is refused', async () => {
  const dir = makeDir();
  const { configPath } = writeRecord(dir);
  const spawnImpl = stubRuntime();
  for (const args of [{}, { prompt: '   ' }, { prompt: 42 }]) {
    const res = await generateHermetic(args, { configPath, spawnImpl, seed: 1 });
    assert.equal(res.error, 'PROMPT_REQUIRED');
  }
  const long = await generateHermetic({ prompt: 'a'.repeat(4001) }, { configPath, spawnImpl, seed: 1 });
  assert.equal(long.error, 'PROMPT_TOO_LONG');
  assert.equal(spawnImpl.calls.length, 0);
});

test('size, steps, cfg and seed are validated, and a side is rounded to a multiple of 64', () => {
  const config = { defaults: { width: 1024, height: 1024, steps: 8, cfg_scale: 1.0 } };
  assert.equal(normaliseJob({ prompt: 'x', width: 100 }, config, { seed: 1 }).error, 'IMAGE_SIZE_OUT_OF_RANGE');
  assert.equal(normaliseJob({ prompt: 'x', height: 4096 }, config, { seed: 1 }).error, 'IMAGE_SIZE_OUT_OF_RANGE');
  assert.equal(normaliseJob({ prompt: 'x', width: 'wide' }, config, { seed: 1 }).error, 'IMAGE_SIZE_INVALID');
  assert.equal(normaliseJob({ prompt: 'x', steps: 0 }, config, { seed: 1 }).error, 'IMAGE_STEPS_OUT_OF_RANGE');
  assert.equal(normaliseJob({ prompt: 'x', steps: 31 }, config, { seed: 1 }).error, 'IMAGE_STEPS_OUT_OF_RANGE');
  assert.equal(normaliseJob({ prompt: 'x', cfg_scale: -1 }, config, { seed: 1 }).error, 'IMAGE_CFG_OUT_OF_RANGE');
  assert.equal(normaliseJob({ prompt: 'x', seed: -5 }, config).error, 'IMAGE_SEED_OUT_OF_RANGE');
  const ok = normaliseJob({ prompt: ' x ', width: 1000, height: 512, steps: 4, cfg_scale: 1 }, config, { seed: 77 });
  assert.equal(ok.ok, true);
  assert.equal(ok.job.width, 1024);
  assert.equal(ok.job.height, 512);
  assert.equal(ok.job.prompt, 'x');
  assert.equal(ok.job.seed, 77);
  assert.equal(ok.job.tileable, false);
});

test('the argv vector is exact: the prompt is a FILE, never a command-line argument', () => {
  const config = {
    diffusion_model: 'D:/m/z.gguf', llm: 'D:/m/q.gguf', vae: 'D:/m/ae.safetensors',
    offload_to_cpu: true, vae_tiling: true, backend: 'vulkan0', max_vram_gb: 2.5, threads: 6,
  };
  const argv = buildArgs(config, {
    prompt_path: 'D:/out/a.prompt.txt', negative_path: null, output_path: 'D:/out/a.png',
    width: 1024, height: 768, steps: 8, cfg_scale: 1, seed: 42, tileable: false,
  });
  assert.deepEqual(argv, [
    '--diffusion-model', 'D:/m/z.gguf',
    '--llm', 'D:/m/q.gguf',
    '--vae', 'D:/m/ae.safetensors',
    '--prompt-file', 'D:/out/a.prompt.txt',
    '-o', 'D:/out/a.png',
    '-W', '1024',
    '-H', '768',
    '--steps', '8',
    '--cfg-scale', '1',
    '-s', '42',
    '--log-level', 'info',
    '--offload-to-cpu',
    '--vae-tiling',
    '--backend', 'vulkan0',
    '--max-vram', '2.5',
    '-t', '6',
  ]);
  assert.ok(!argv.some((a) => /a blue ball/.test(a)), 'no prompt text on the command line');
});

test('a tileable texture adds --circular and a negative prompt travels in its own file', async () => {
  const dir = makeDir();
  const { configPath } = writeRecord(dir);
  const spawnImpl = stubRuntime();
  const res = await generateHermetic({ prompt: 'seamless mossy stone', negative_prompt: 'blurry', tileable: true }, { configPath, spawnImpl, seed: 5 });
  assert.equal(res.ok, true);
  assert.equal(res.tileable, true);
  const argv = spawnImpl.calls[0].argv;
  assert.ok(argv.includes('--circular'));
  const negFile = argv[argv.indexOf('--negative-prompt-file') + 1];
  assert.equal(fs.readFileSync(negFile, 'utf8').trim(), 'blurry');
});

test('a successful run returns the file the product chose, with the settings that made it', async () => {
  const dir = makeDir();
  const { config, configPath } = writeRecord(dir);
  const spawnImpl = stubRuntime({ ms: 2500 });
  const res = await generateHermetic(
    { prompt: 'a blue ball on a wooden table', width: 512, height: 512, output_path: 'C:/somewhere/else.png', path: 'C:/nope.png' },
    { configPath, spawnImpl, seed: 1234, now: () => new Date(2026, 11, 25, 3, 30, 0) },
  );
  assert.equal(res.ok, true);
  assert.equal(res.seed, 1234);
  assert.equal(res.width, 512);
  assert.equal(res.height, 512);
  assert.equal(res.steps, 8);
  assert.equal(res.cfg_scale, 1);
  assert.equal(res.seconds, 2.5);
  assert.equal(res.bytes, PNG_HEAD.length);
  assert.equal(res.model, 'z_image_turbo-Q4_K.gguf');
  assert.equal(res.text_encoder, 'Qwen3-4B-Instruct-2507-Q4_K_M.gguf');
  assert.equal(res.vae, 'ae.safetensors');
  assert.equal(path.dirname(res.image_path), config.output_dir);
  assert.match(path.basename(res.image_path), /^img-20261225-033000-s1234\.png$/);
  assert.equal(fs.readFileSync(res.prompt_path, 'utf8').trim(), 'a blue ball on a wooden table');
  assert.equal(spawnImpl.calls.length, 1);
  assert.equal(spawnImpl.calls[0].timeoutMs, 5000);
  assert.ok(!spawnImpl.calls[0].argv.includes('C:/somewhere/else.png'), 'the model cannot choose the output path');
  assert.equal(res.card_lease.paused_resident, false, 'a host with RAM to spare never pauses the resident');
});

test('a zero exit with no file is IMAGE_OUTPUT_MISSING, never a success', async () => {
  const dir = makeDir();
  const { configPath } = writeRecord(dir);
  const res = await generateHermetic({ prompt: 'x' }, { configPath, spawnImpl: stubRuntime({ writeOutput: false }), seed: 1 });
  assert.equal(res.ok, false);
  assert.equal(res.error, 'IMAGE_OUTPUT_MISSING');
});

test('a non-zero exit reports the exit code and the tail of the log', async () => {
  const dir = makeDir();
  const { configPath } = writeRecord(dir);
  const res = await generateHermetic(
    { prompt: 'x' },
    { configPath, spawnImpl: stubRuntime({ code: 3, writeOutput: false, log: 'loading weights\nVulkan buffer allocation failed\n' }), seed: 1 },
  );
  assert.equal(res.ok, false);
  assert.equal(res.error, 'IMAGE_GENERATION_FAILED');
  assert.equal(res.exit_code, 3);
  assert.match(res.reason, /Vulkan buffer allocation failed/);
});

test('a timeout is reported as a timeout, with the budget that was spent', async () => {
  const dir = makeDir();
  const { configPath } = writeRecord(dir, { timeout_ms: 1234 });
  const res = await generateHermetic({ prompt: 'x' }, { configPath, spawnImpl: stubRuntime({ error: 'TIMEOUT', code: -1, writeOutput: false }), seed: 1 });
  assert.equal(res.ok, false);
  assert.equal(res.error, 'IMAGE_GENERATION_TIMEOUT');
  assert.equal(res.timeout_ms, 1234);
});

test('a runtime that cannot be started is reported as such', async () => {
  const dir = makeDir();
  const { configPath } = writeRecord(dir);
  const res = await generateHermetic(
    { prompt: 'x' },
    { configPath, spawnImpl: stubRuntime({ error: 'RUNTIME_NOT_FOUND', code: -1, writeOutput: false }), seed: 1 },
  );
  assert.equal(res.error, 'IMAGE_RUNTIME_NOT_STARTED');
});

test('only one generation runs at a time', async () => {
  const dir = makeDir();
  const { configPath } = writeRecord(dir);
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  const first = generateHermetic({ prompt: 'first' }, { configPath, spawnImpl: stubRuntime({ wait: gate }), seed: 1 });
  const second = await generateHermetic({ prompt: 'second' }, { configPath, spawnImpl: stubRuntime(), seed: 2 });
  assert.equal(second.ok, false);
  assert.equal(second.error, 'IMAGE_GENERATION_BUSY');
  release();
  const done = await first;
  assert.equal(done.ok, true);
  const third = await generateHermetic({ prompt: 'third' }, { configPath, spawnImpl: stubRuntime(), seed: 3 });
  assert.equal(third.ok, true, 'the lock is released when the run ends');
});

test('status reports what is configured, what is on disk and whether a run would pause the resident', async () => {
  const dir = makeDir();
  const absent = await status({}, { configPath: path.join(dir, 'absent.json') });
  assert.equal(absent.ok, true);
  assert.equal(absent.configured, false);
  assert.equal(absent.ready, false);

  const { configPath } = writeRecord(dir);
  const ready = await status({}, { configPath, ...NO_LEASE, supervisor: supervisorDouble({ running: true, ready: true }) });
  assert.equal(ready.configured, true);
  assert.equal(ready.ready, true);
  assert.equal(ready.components.length, 3);
  assert.equal(ready.components[0].role, 'diffusion_model');
  assert.equal(ready.defaults.width, 1024);
  assert.equal(ready.memory.offload_to_cpu, true);
  assert.equal(ready.resident.running, true);
  assert.equal(ready.card.would_pause_resident, false, 'RAM to spare: no lease');

  const tight = await status({}, { configPath, freeRamBytes: 1024, supervisor: supervisorDouble({ running: true, ready: true }) });
  assert.equal(tight.card.needs_lease, true);
  assert.equal(tight.card.would_pause_resident, true);

  fs.rmSync(path.join(dir, 'sd-cli.exe'));
  const broken = await status({}, { configPath, ...NO_LEASE, supervisor: supervisorDouble() });
  assert.equal(broken.configured, true);
  assert.equal(broken.ready, false);
  assert.equal(broken.runtime.exists, false);
});

test('configure writes a record only for files that exist, and status then reads it', async () => {
  const dir = makeDir();
  const files = {
    exe: path.join(dir, 'sd-cli.exe'),
    diffusion_model: path.join(dir, 'z.gguf'),
    llm: path.join(dir, 'q.gguf'),
    vae: path.join(dir, 'ae.safetensors'),
  };
  for (const f of Object.values(files)) fs.writeFileSync(f, 'x');
  const configPath = path.join(dir, 'state', 'image-runtime.json');

  const missing = configure({ ...files, vae: path.join(dir, 'nope.safetensors') }, { configPath });
  assert.equal(missing.ok, false);
  assert.equal(missing.error, 'IMAGE_COMPONENT_MISSING');
  assert.equal(fs.existsSync(configPath), false);

  const written = configure(
    { ...files, offload_to_cpu: true, max_vram_gb: 2.5, pause_resident: false, defaults: { width: 512, height: 512, steps: 8, cfg_scale: 1 }, digests: { diffusion_model: 'A'.repeat(64), llm: 'not-a-digest' }, build: '0a45f1e' },
    { configPath },
  );
  assert.equal(written.ok, true);
  const loaded = loadRuntimeConfig({ configPath });
  assert.equal(loaded.ok, true);
  assert.equal(loaded.config.max_vram_gb, 2.5);
  assert.equal(loaded.config.pause_resident, false);
  assert.equal(loaded.config.digests.diffusion_model, 'a'.repeat(64));
  assert.equal(loaded.config.digests.llm, undefined, 'a malformed digest is dropped, not stored');
  const after = await status({}, { configPath, ...NO_LEASE, supervisor: supervisorDouble() });
  assert.equal(after.ready, true);
  assert.equal(after.card.pause_allowed, false);
});

// ---- THE CARD LEASE --------------------------------------------------------

test('cardNeed is measured host RAM against the weights plus a reserve', () => {
  const dir = makeDir();
  const { config } = writeRecord(dir);
  const roomy = cardNeed(config, { freeRamBytes: 64 * 1024 ** 3 });
  assert.equal(roomy.needs_lease, false);
  assert.equal(roomy.weights_bytes, 3, 'the three fixture weights are one byte each');
  const tight = cardNeed(config, { freeRamBytes: 1024 });
  assert.equal(tight.needs_lease, true);
  assert.equal(tight.required_bytes, 3 + 1024 * 1024 * 1024);
});

test('a run that cannot fit beside the resident pauses it, generates, and resumes it', async () => {
  const dir = makeDir();
  const { configPath } = writeRecord(dir);
  const supervisor = supervisorDouble({ running: true, ready: true });
  const spawnImpl = stubRuntime();
  const res = await generate(
    { prompt: 'a blue ball' },
    { configPath, spawnImpl, seed: 9, freeRamBytes: 1024, supervisor, portAccepts: supervisor.portAccepts, sleep: async () => {} },
  );
  assert.equal(res.ok, true);
  assert.equal(supervisor.calls.pause, 1, 'the resident was paused once');
  assert.equal(supervisor.calls.resume, 1, 'and resumed once');
  assert.equal(res.card_lease.paused_resident, true);
  assert.equal(res.card_lease.resumed, true);
  assert.equal(res.card_lease.reason, 'RESIDENT_PAUSED_FOR_THE_CARD');
  assert.equal(spawnImpl.calls.length, 1, 'the generation ran between the pause and the resume');
});

test('a busy resident is refused before anything is paused', async () => {
  const dir = makeDir();
  const { configPath } = writeRecord(dir);
  const supervisor = supervisorDouble({ running: true, ready: true, busy: true });
  const spawnImpl = stubRuntime();
  const res = await generate(
    { prompt: 'x' },
    { configPath, spawnImpl, seed: 1, freeRamBytes: 1024, supervisor, portAccepts: supervisor.portAccepts, sleep: async () => {} },
  );
  assert.equal(res.ok, false);
  assert.equal(res.error, 'IMAGE_RUNTIME_ENGINE_BUSY');
  assert.equal(supervisor.calls.pause, 0, 'a lease never interrupts a request');
  assert.equal(spawnImpl.calls.length, 0);
});

test('a record that forbids pausing refuses while the resident holds the card', async () => {
  const dir = makeDir();
  const { configPath } = writeRecord(dir, { pause_resident: false });
  const supervisor = supervisorDouble({ running: true, ready: true });
  const res = await generate(
    { prompt: 'x' },
    { configPath, spawnImpl: stubRuntime(), seed: 1, freeRamBytes: 1024, supervisor, portAccepts: supervisor.portAccepts, sleep: async () => {} },
  );
  assert.equal(res.ok, false);
  assert.equal(res.error, 'IMAGE_RUNTIME_NEEDS_THE_CARD');
  assert.equal(supervisor.calls.pause, 0);
});

test('a resident that is already stopped needs no lease', async () => {
  const dir = makeDir();
  const { configPath } = writeRecord(dir);
  const supervisor = supervisorDouble({ running: false, ready: false });
  const res = await generate(
    { prompt: 'x' },
    { configPath, spawnImpl: stubRuntime(), seed: 1, freeRamBytes: 1024, supervisor, portAccepts: supervisor.portAccepts, sleep: async () => {} },
  );
  assert.equal(res.ok, true);
  assert.equal(res.card_lease.paused_resident, false);
  assert.equal(res.card_lease.reason, 'RESIDENT_NOT_RUNNING');
  assert.equal(supervisor.calls.pause, 0);
});

test('a resident that does not release the card is put back and the run is refused', async () => {
  const dir = makeDir();
  const { configPath } = writeRecord(dir);
  const supervisor = supervisorDouble({ running: true, ready: true });
  // The double keeps saying the engine runs, so the pause never completes.
  const res = await generate(
    { prompt: 'x' },
    { configPath, spawnImpl: stubRuntime(), seed: 1, freeRamBytes: 1024, supervisor, portAccepts: async () => true, pauseTimeoutMs: 20, sleep: async () => {} },
  );
  assert.equal(res.ok, false);
  assert.equal(res.error, 'IMAGE_RUNTIME_LEASE_FAILED');
  assert.equal(supervisor.calls.pause, 1);
  assert.equal(supervisor.calls.resume, 1, 'the resident was asked to come back');
});

test('a resident that does not come back READY fails the whole call, with the image path kept', async () => {
  const dir = makeDir();
  const { configPath } = writeRecord(dir);
  const supervisor = supervisorDouble({ running: true, ready: true, resumeReady: false });
  const res = await generate(
    { prompt: 'x' },
    { configPath, spawnImpl: stubRuntime(), seed: 1, freeRamBytes: 1024, supervisor, portAccepts: supervisor.portAccepts, resumeTimeoutMs: 20, sleep: async () => {} },
  );
  assert.equal(res.ok, false, 'a brain that is down is not a successful turn');
  assert.equal(res.error, 'IMAGE_RUNTIME_RESIDENT_NOT_RESUMED');
  assert.equal(res.card_lease.resumed, false);
  assert.match(res.detail, /DID NOT COME BACK READY/);
  assert.ok(res.image_path, 'the image that was produced is still named');
});

test('a failed generation still resumes the resident', async () => {
  const dir = makeDir();
  const { configPath } = writeRecord(dir);
  const supervisor = supervisorDouble({ running: true, ready: true });
  const res = await generate(
    { prompt: 'x' },
    { configPath, spawnImpl: stubRuntime({ code: 3, writeOutput: false }), seed: 1, freeRamBytes: 1024, supervisor, portAccepts: supervisor.portAccepts, sleep: async () => {} },
  );
  assert.equal(res.error, 'IMAGE_GENERATION_FAILED');
  assert.equal(supervisor.calls.resume, 1);
  assert.equal(res.card_lease.resumed, true);
});
