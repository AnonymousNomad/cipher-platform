// WS-5 items 7 and 8 boundary tests: asset3d honesty and plugin sandbox truth.
//
// Scratch only: tests/isolation.mjs gives this file its own temp CIPHER_HOME,
// and every plugin / workspace / asset runtime here is a temp directory. No
// live path is touched and no plugin child is given any real environment.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  assets3dState, generateAsset3D, resetAssets3dProbeCache, weightsPresent, assets3dConfig,
  MC_RESOLUTION_ABOVE_128_MIN_VRAM_MB, MC_RESOLUTION_VRAM_REFUSAL,
} from '../src/assets3d/routes.mjs';
import * as plugins from '../src/plugins/manager.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '..');
const PRESETS = path.join(REPO, 'src', 'plugins', 'presets.json');

// ------------------------------------------------------------------ asset3d
function tempAssetRuntime(t, { configYaml = true, ckpt = false } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-ws5-asset3d-'));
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

test('asset3d: mc_resolution above 128 is refused with a named reason when VRAM cannot be verified, never clamped into a failed run', async (t) => {
  const { root } = tempAssetRuntime(t);
  const img = path.join(root, 'pic.png');
  fs.writeFileSync(img, 'fakepng');
  let ran = 0;
  const run = async () => { ran += 1; return { ok: false, error: 'RUN_FAILED', code: 1, tail: 'CUDA OOM' }; };
  const failedProbe = async () => ({ ok: false, error: 'PROBE_TIMEOUT' });
  const r1 = await generateAsset3D({ image: img, mc_resolution: 256 }, { run, probe: failedProbe });
  assert.equal(r1.ok, false);
  assert.equal(r1.error, 'MC_RESOLUTION_VRAM_UNREPORTED', 'an unverifiable card cannot be assumed safe for a 256 grid');
  assert.equal(r1.detail.requested_mc_resolution, 256);
  assert.equal(r1.detail.required_vram_mb, MC_RESOLUTION_ABOVE_128_MIN_VRAM_MB);
  resetAssets3dProbeCache();
  const noVram = async () => ({ ok: true, cuda: true, gpu: 'unknown', vram_mb: null, torch: 'stub' });
  const r2 = await generateAsset3D({ image: img, mc_resolution: 192 }, { run, probe: noVram });
  assert.equal(r2.error, 'MC_RESOLUTION_VRAM_UNREPORTED');
  assert.equal(r2.detail.requested_mc_resolution, 192);
  assert.equal(ran, 0, 'no torch run may be spawned when above-128 placement cannot be verified');
});

test('asset3d: a below-need card refuses above 128 with the request preserved, while 128 and a verified larger card run', async (t) => {
  const { root } = tempAssetRuntime(t);
  const img = path.join(root, 'pic.png');
  fs.writeFileSync(img, 'fakepng');
  let ran = 0;
  let seenArgs = null;
  const run = async (cmd, args) => { ran += 1; seenArgs = args; return { ok: false, error: 'RUN_FAILED', code: 1, tail: 'boom' }; };
  const lowProbe = async () => ({ ok: true, cuda: true, gpu: '6 GB card', vram_mb: 6144, torch: 'stub' });
  const refused = await generateAsset3D({ image: img, mc_resolution: 512 }, { run, probe: lowProbe });
  assert.equal(refused.ok, false);
  assert.equal(refused.error, MC_RESOLUTION_VRAM_REFUSAL);
  assert.equal(refused.detail.requested_mc_resolution, 512, 'the caller request is reported, not a silently clamped value');
  assert.equal(refused.detail.effective_mc_resolution, 256);
  assert.equal(refused.detail.reported_vram_mb, 6144);
  assert.equal(refused.detail.required_vram_mb, MC_RESOLUTION_ABOVE_128_MIN_VRAM_MB);
  assert.equal(ran, 0);
  await generateAsset3D({ image: img, mc_resolution: 128 }, { run, probe: lowProbe });
  assert.equal(ran, 1, 'the measured 128 placement still runs on the 6 GB card');
  assert.equal(seenArgs[seenArgs.indexOf('--mc-resolution') + 1], '128');
  resetAssets3dProbeCache();
  const highProbe = async () => ({ ok: true, cuda: true, gpu: '12 GB card', vram_mb: 12288, torch: 'stub' });
  const ok256 = await generateAsset3D({ image: img, mc_resolution: 256 }, { run, probe: highProbe });
  assert.equal(ran, 2, 'a card that reports enough VRAM may run 256');
  assert.equal(seenArgs[seenArgs.indexOf('--mc-resolution') + 1], '256');
  assert.notEqual(ok256.error, MC_RESOLUTION_VRAM_REFUSAL);
});

test('asset3d: one weights predicate (config.yaml) and probe cache invalidation by reset, refresh and configured repo', async (t) => {
  const { root } = tempAssetRuntime(t, { configYaml: false, ckpt: true });
  assert.equal(weightsPresent(assets3dConfig()), false, 'model.ckpt without config.yaml is not usable weights');
  const probe = async () => ({ ok: true, cuda: true, vram_mb: 6144, torch: 'stub' });
  const st = await assets3dState({ probe });
  assert.equal(st.components.weights.present, false);
  assert.equal(st.refusals.WEIGHTS_MISSING, true);
  assert.equal(st.ready, false);
  const img = path.join(root, 'pic.png');
  fs.writeFileSync(img, 'fakepng');
  let ran = 0;
  const refused = await generateAsset3D({ image: img, mc_resolution: 128 }, { run: async () => { ran += 1; return { ok: true, code: 0, tail: '' }; }, probe });
  assert.equal(refused.error, 'WEIGHTS_MISSING', 'generate uses the same predicate as state');
  assert.equal(ran, 0);

  resetAssets3dProbeCache();
  let calls = 0;
  const counting = async () => { calls += 1; return { ok: true, cuda: true, vram_mb: 6144, torch: 'stub' }; };
  await assets3dState({ probe: counting });
  await assets3dState({ probe: counting });
  assert.equal(calls, 1, 'repeated state reads reuse the cached probe');
  resetAssets3dProbeCache();
  await assets3dState({ probe: counting });
  assert.equal(calls, 2, 'resetAssets3dProbeCache() invalidates the cache');
  const prevRepo = process.env.CIPHER_ASSET3D_REPO;
  process.env.CIPHER_ASSET3D_REPO = path.join(root, 'other-repo');
  await assets3dState({ probe: counting });
  assert.equal(calls, 3, 'a change to the configured repo is a new cache key');
  process.env.CIPHER_ASSET3D_REPO = prevRepo;
  await assets3dState({ probe: counting });
  assert.equal(calls, 4, 'restoring the repo path is a different key from the cached one');
  await assets3dState({ probe: counting, refresh: true });
  assert.equal(calls, 5, 'refresh re-measures');
});

// ------------------------------------------------------------------- plugins
function managerFor(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-ws5-plugins-'));
  const workspace = path.join(root, 'workspace');
  const pluginsDir = path.join(root, 'plugins');
  const statePath = path.join(root, 'state', 'plugins-trust.json');
  fs.mkdirSync(workspace, { recursive: true });
  fs.mkdirSync(pluginsDir, { recursive: true });
  fs.writeFileSync(path.join(workspace, 'hello.txt'), 'inside workspace');
  const manager = new plugins.PluginManager({ pluginsDir, statePath, presetsPath: PRESETS, workspaceRoots: [workspace] });
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  return { root, workspace, pluginsDir, statePath, manager };
}

function addPlugin(pluginsDir, id, capabilities, source) {
  const dir = path.join(pluginsDir, id);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'index.mjs'), source);
  fs.writeFileSync(path.join(dir, 'cipher-plugin.json'), JSON.stringify({
    id, name: id, version: '0.1.0', api_version: '1', description: 'ws5 boundary test plugin', capabilities, entry: 'index.mjs',
  }, null, 2));
  return dir;
}

test('plugins: no network, egress or credential capability is offered; network.localhost is refused by name', async (t) => {
  const { pluginsDir, manager } = managerFor(t);
  assert.equal(plugins.PLUGIN_CAPABILITIES.has('network.localhost'), false, 'network.localhost must not be an offered capability');
  for (const name of plugins.PLUGIN_CAPABILITIES) {
    assert.equal(/net|egress|credential|secret/i.test(name), false, 'capability ' + name + ' must not widen into network or credential access');
  }
  addPlugin(pluginsDir, 'net-plugin', ['network.localhost'], 'process.stdout.write(JSON.stringify({ ok: true }) + "\\n");');
  const list = await manager.load();
  const entry = list.find((p) => p.id === 'net-plugin');
  assert.ok(entry && entry.invalid, 'a manifest declaring network.localhost is rejected at load');
  assert.match(entry.invalid, /unsupported capability/i);
  assert.equal(entry.trusted, false);
  assert.equal(entry.enabled, false);
  assert.equal(typeof plugins.PLUGIN_CAPABILITY_POLICY, 'string');
  assert.match(plugins.PLUGIN_CAPABILITY_POLICY, /no network/i);
  assert.match(plugins.PLUGIN_CAPABILITY_POLICY, /credential/i);
  assert.equal(plugins.PLUGIN_NODE_FLOOR, '22.5', 'the sandbox Node floor is stated');
});

test('plugins: operator trust is required before execution and is a separate decision', async (t) => {
  const { pluginsDir, workspace, manager } = managerFor(t);
  addPlugin(pluginsDir, 'hello-plugin', ['ui.view'], 'process.stdout.write(JSON.stringify({ ok: true, hello: true }) + "\\n");');
  await manager.load();
  const before = manager.list().find((p) => p.id === 'hello-plugin');
  assert.equal(before.trusted, false);
  assert.equal(before.enabled, false);
  assert.equal(before.trust_required, true);
  await assert.rejects(() => manager.execute('hello-plugin', {}, { workspace }), /trust is required/);
  await manager.setTrust('hello-plugin', true);
  const after = manager.list().find((p) => p.id === 'hello-plugin');
  assert.equal(after.trusted, true);
  assert.equal(after.trust_required, false);
  const result = await manager.execute('hello-plugin', {}, { workspace });
  assert.equal(result.ok, true);
  await manager.setTrust('hello-plugin', false);
  await assert.rejects(() => manager.execute('hello-plugin', {}, { workspace }), /trust is required/);
});

test('plugins: sandbox flags are granted per declared capability and never include network', async (t) => {
  const { pluginsDir, workspace, manager } = managerFor(t);
  const source = 'process.stdout.write(JSON.stringify({ ok: true, execArgv: process.execArgv }) + "\\n");';
  const specs = {
    reader: ['workspace.read'],
    writer: ['workspace.read', 'workspace.write'],
    term: ['terminal.run'],
    ui: ['ui.view', 'command.register'],
  };
  for (const [id, caps] of Object.entries(specs)) addPlugin(pluginsDir, id, caps, source);
  await manager.load();
  for (const id of Object.keys(specs)) await manager.setTrust(id, true);
  const target = path.resolve(workspace);
  const run = {};
  for (const id of Object.keys(specs)) run[id] = await manager.execute(id, {}, { workspace });
  const expected = (id, extra) => [
    '--permission',
    '--allow-fs-read=' + path.join(pluginsDir, id),
    '--allow-fs-read=' + target,
    ...extra,
    '--no-addons',
  ];
  assert.deepEqual(run.reader.execArgv, expected('reader', []), 'workspace.read grants only read access to plugin dir and workspace');
  assert.deepEqual(run.writer.execArgv, expected('writer', ['--allow-fs-write=' + target]), 'workspace.write adds exactly the workspace write root');
  assert.deepEqual(run.term.execArgv, expected('term', ['--allow-child-process']), 'terminal.run adds exactly child-process permission');
  assert.deepEqual(run.ui.execArgv, expected('ui', []), 'ui.view and command.register add no runtime grant');
  for (const id of Object.keys(specs)) {
    assert.equal(run[id].execArgv.includes('--allow-net'), false, id + ' must never receive a network grant');
  }
});

test('plugins: the runtime, not a plugin check, refuses writes, child processes and network outside the declaration', async (t) => {
  const { pluginsDir, workspace, manager } = managerFor(t);
  addPlugin(pluginsDir, 'probe', ['workspace.read'], `
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import { spawnSync } from 'node:child_process';
let input = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (c) => { input += c; });
process.stdin.on('end', async () => {
  const { workspace } = JSON.parse(input || '{}');
  const out = { ok: true };
  try { out.read = fs.readFileSync(path.join(workspace, 'hello.txt'), 'utf8'); } catch (e) { out.readError = e.code || String(e && e.message); }
  try { fs.writeFileSync(path.join(workspace, 'written.txt'), 'no'); out.write = 'ALLOWED'; } catch (e) { out.writeError = e.code || String(e && e.message); }
  try { spawnSync(process.execPath, ['-e', '0']); out.child = 'ALLOWED'; } catch (e) { out.childError = e.code || String(e && e.message); }
  try {
    await new Promise((resolve, reject) => {
      const s = net.connect(9, '127.0.0.1');
      s.once('error', reject);
      s.once('connect', () => { s.destroy(); resolve(); });
    });
    out.net = 'ALLOWED';
  } catch (e) { out.netError = e.code || String(e && e.message); }
  process.stdout.write(JSON.stringify(out));
});
`);
  await manager.load();
  await manager.setTrust('probe', true);
  const res = await manager.execute('probe', {}, { workspace });
  assert.equal(res.ok, true);
  assert.equal(res.read, 'inside workspace', 'the declared workspace is readable');
  assert.equal(res.write, undefined);
  assert.equal(res.writeError, 'ERR_ACCESS_DENIED');
  assert.equal(fs.existsSync(path.join(workspace, 'written.txt')), false, 'the refused write never lands');
  assert.equal(res.child, undefined);
  assert.equal(res.childError, 'ERR_ACCESS_DENIED');
  assert.equal(res.net, undefined);
  assert.equal(res.netError, 'ERR_ACCESS_DENIED');
});

test('plugins: the environment handed to a plugin carries no secrets or Cipher settings', async (t) => {
  const { pluginsDir, workspace, manager } = managerFor(t);
  const prevSentinel = process.env.CIPHER_TEST_SENTINEL_SECRET;
  process.env.CIPHER_TEST_SENTINEL_SECRET = 'sentinel-not-a-real-secret';
  t.after(() => {
    if (prevSentinel === undefined) delete process.env.CIPHER_TEST_SENTINEL_SECRET;
    else process.env.CIPHER_TEST_SENTINEL_SECRET = prevSentinel;
  });
  addPlugin(pluginsDir, 'env-check', ['ui.view'], 'process.stdout.write(JSON.stringify({ ok: true, keys: Object.keys(process.env) }) + "\\n");');
  await manager.load();
  await manager.setTrust('env-check', true);
  const res = await manager.execute('env-check', {}, { workspace });
  assert.equal(res.ok, true);
  assert.ok(Array.isArray(res.keys) && res.keys.length > 0, 'PATH is passed so the plugin runtime works');
  // On Windows the OS itself adds these standard variables to every child even
  // when the parent passes env { PATH } only (measured with a bare spawnSync);
  // anything beyond PATH and those OS defaults would be a manager leak.
  const WINDOWS_OS_DEFAULTS = new Set(['HOMEDRIVE', 'HOMEPATH', 'LOGONSERVER', 'PATH', 'SYSTEMDRIVE', 'SYSTEMROOT', 'TEMP', 'USERDOMAIN', 'USERNAME', 'USERPROFILE', 'WINDIR']);
  const unexpected = res.keys.filter((k) => !WINDOWS_OS_DEFAULTS.has(k.toUpperCase()));
  assert.deepEqual(unexpected, [], 'only PATH and the Windows OS defaults may reach a plugin');
  assert.equal(res.keys.some((k) => /KEY|TOKEN|SECRET|CREDENTIAL|PASSWORD|CIPHER/i.test(k)), false, 'no credential or Cipher setting reaches a plugin');
  assert.equal(res.keys.includes('CIPHER_TEST_SENTINEL_SECRET'), false, 'an env var of the parent is not forwarded');
});

test('plugins: the computer-use builtin only advertises the platform surface and does not claim plugin-driven desktop control', async (t) => {
  const { manager, workspace } = managerFor(t);
  await manager.load();
  const preset = manager.presets().find((p) => p.id === 'computer-use');
  assert.ok(preset, 'the computer-use preset exists');
  assert.equal(/^Drive the real desktop/i.test(preset.description), false, 'the preset description must not claim the plugin drives the desktop');
  assert.match(preset.description, /advertis|does not drive|platform capability/i, 'the preset states the platform claim');
  await manager.installBuiltIn('computer-use');
  await manager.setTrust('computer-use', true);
  const res = await manager.execute('computer-use', { action: 'list' }, { workspace });
  assert.equal(res.ok, true);
  assert.ok(Array.isArray(res.capabilities) && res.capabilities.includes('computer_click'));
  assert.equal(res.drives_desktop, false, 'the builtin reports that it does not drive the desktop itself');
  assert.match(res.note, /does not drive|advertises/i);
});
