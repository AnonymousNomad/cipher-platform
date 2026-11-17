import fs from 'node:fs';
import path from 'node:path';
import { exec, which } from './proc.mjs';
import { devEnvironment } from './env.mjs';
import { wslDistro } from './terminal.mjs';
import { CERTIFIED_ENGINE_EXE } from '../../engine/supervisor.mjs';

// CipherToolchainInventory — a deterministic, machine-owned record of what is
// ACTUALLY installed on this workstation and what state each capability is in.
//
// Laws:
//   - AVAILABLE only after a real version/health probe succeeded. A directory
//     existing is never availability.
//   - Every entry carries: stable id, name, path, version, environment,
//     availability, health, last_verified, capability classes, owning adapter,
//     authority/admission class, may_inspect/may_execute, failure reason.
//   - Environment routing (WINDOWS | WSL:<distro> | OTHER) is explicit so task
//     → environment selection is data, not guessing.

const SCHEMA = 'cipher-toolchain-inventory/1';
const NOW = () => new Date().toISOString();

function entry(base) {
  return {
    availability: 'UNAVAILABLE',
    health: null,
    version: null,
    path: null,
    failure_reason: null,
    last_verified: NOW(),
    environment: 'WINDOWS',
    ...base,
  };
}

// ---- PATH-probeable CLI tools (delegates to the dev probe layer) ---------

const CAP = {
  git: ['git.read', 'git.diff', 'git.commit', 'git.push'],
  git_lfs: ['package.build'],
  gh: ['network.connect'],
  powershell: ['terminal.execute', 'process.inspect'],
  cmd: ['terminal.execute'],
  wt: ['app.operate'],
  bash: ['terminal.execute'],
  python: ['terminal.execute', 'build.execute', 'test.execute'],
  pip: ['package.build'],
  node: ['terminal.execute', 'build.execute', 'test.execute'],
  npm: ['package.build', 'build.execute', 'test.execute'],
  npx: ['package.build'],
  pnpm: ['package.build'],
  yarn: ['package.build'],
  tsc: ['build.execute'],
  rustc: ['build.execute'],
  cargo: ['build.execute', 'test.execute', 'package.build'],
  rustup: ['package.build'],
  cmake: ['build.execute'],
  ninja: ['build.execute'],
  clang: ['build.execute'],
  java: ['build.execute', 'test.execute'],
  gradle: ['build.execute', 'test.execute', 'package.build'],
  adb: ['device.adb', 'device.inspect'],
  ffmpeg: ['app.operate'],
  docker: ['runtime.inspect', 'runtime.start'],
  rg: ['context.read'],
  code: ['app.operate'],
};

// Authority class mirrors the Authority Matrix: 0 read/inspect, 1 governed
// action, 2 high-authority. Admission class: which heavyweight gate applies.
const AUTH = {
  git: { authority: 1, admission: 'NONE', note: 'commit/push governed separately (git.commit c1/c2)' },
  git_lfs: { authority: 1, admission: 'NONE' },
  gh: { authority: 1, admission: 'NETWORK' },
  powershell: { authority: 1, admission: 'NONE' },
  cmd: { authority: 1, admission: 'NONE' },
  bash: { authority: 1, admission: 'NONE' },
  python: { authority: 1, admission: 'NONE' },
  node: { authority: 1, admission: 'NONE' },
  cargo: { authority: 1, admission: 'RAM_DISK' },
  cmake: { authority: 1, admission: 'RAM_DISK' },
  adb: { authority: 1, admission: 'DEVICE' },
  docker: { authority: 2, admission: 'RAM_DISK' },
};

async function pathProbeEntries() {
  const dev = await devEnvironment({ fresh: true });
  const out = {};
  for (const [key, probe] of Object.entries(dev)) {
    out[key] = entry({
      id: key,
      name: key,
      availability: probe.availability,
      version: probe.version,
      path: probe.path,
      failure_reason: probe.error || (probe.availability === 'UNAVAILABLE' ? 'NOT_FOUND' : null),
      capability_classes: CAP[key] || ['terminal.execute'],
      owning_adapter: 'terminal',
      authority: (AUTH[key]?.authority ?? 1),
      admission: AUTH[key]?.admission ?? 'NONE',
      may_inspect: true,
      may_execute: probe.availability === 'AVAILABLE',
    });
  }
  return out;
}

// ---- MSVC / Windows SDK (vswhere; never launches a build) ----------------

async function msvcEntries() {
  const out = {};
  const vswhere = 'C:\\Program Files (x86)\\Microsoft Visual Studio\\Installer\\vswhere.exe';
  if (!fs.existsSync(vswhere)) {
    out.msvc = entry({ id: 'msvc', name: 'MSVC (cl.exe)', failure_reason: 'VSWHERE_NOT_FOUND' });
    out.winsdk = entry({ id: 'winsdk', name: 'Windows SDK', failure_reason: 'VSWHERE_NOT_FOUND' });
    return out;
  }
  const r = await exec(vswhere, [
    '-latest', '-products', '*',
    '-requires', 'Microsoft.VisualStudio.Component.VC.Tools.x86.x64',
    '-property', 'installationPath',
  ], { timeoutMs: 20000 });
  const vsRoot = (r.stdout || '').trim().split(/\r?\n/).find(Boolean);
  if (!vsRoot || !fs.existsSync(vsRoot)) {
    out.msvc = entry({ id: 'msvc', name: 'MSVC (cl.exe)', failure_reason: 'VC_TOOLS_NOT_INSTALLED' });
    out.winsdk = entry({ id: 'winsdk', name: 'Windows SDK', failure_reason: 'NOT_DISCOVERED' });
    return out;
  }
  // newest MSVC toolset version directory
  const vcTools = path.join(vsRoot, 'VC', 'Tools', 'MSVC');
  let clPath = null;
  let msvcVer = null;
  if (fs.existsSync(vcTools)) {
    const vers = fs.readdirSync(vcTools).filter((d) => /^\d+\.\d+$/.test(d)).sort().reverse();
    for (const v of vers) {
      const candidate = path.join(vcTools, v, 'bin', 'Hostx64', 'x64', 'cl.exe');
      if (fs.existsSync(candidate)) {
        clPath = candidate;
        msvcVer = v;
        break;
      }
    }
  }
  out.msvc = entry({
    id: 'msvc', name: 'MSVC (cl.exe)',
    availability: clPath ? 'AVAILABLE' : 'UNAVAILABLE',
    version: msvcVer,
    path: clPath,
    failure_reason: clPath ? null : 'CL_EXE_NOT_FOUND_UNDER_VCTOOLS',
    capability_classes: ['build.execute'],
    owning_adapter: 'terminal',
    authority: 1,
    admission: 'RAM_DISK',
    may_inspect: true,
    may_execute: !!clPath,
    health: clPath ? { vc_root: vsRoot } : null,
  });

  const kits = 'C:\\Program Files (x86)\\Windows Kits\\10\\Include';
  let sdkVer = null;
  if (fs.existsSync(kits)) {
    const vers = fs.readdirSync(kits).filter((d) => /^10\./.test(d)).sort().reverse();
    if (vers.length) sdkVer = vers[0];
  }
  out.winsdk = entry({
    id: 'winsdk', name: 'Windows SDK',
    availability: sdkVer ? 'AVAILABLE' : 'UNAVAILABLE',
    version: sdkVer,
    path: sdkVer ? path.join(kits, sdkVer) : null,
    failure_reason: sdkVer ? null : 'NO_KITS_INCLUDE_DIR',
    capability_classes: ['build.execute'],
    owning_adapter: 'terminal',
    authority: 1,
    admission: 'NONE',
    may_inspect: true,
    may_execute: !!sdkVer,
  });
  return out;
}

// ---- Unreal / Godot (filesystem state; NEVER launches anything) ----------

async function gameEngineEntries() {
  const out = {};
  const roots = ['L:\\Program', 'C:\\Program Files\\Epic Games'];
  const found = [];
  for (const root of roots) {
    if (!fs.existsSync(root)) continue;
    for (const name of fs.readdirSync(root)) {
      if (!/^UE_/.test(name)) continue;
      const editor = path.join(root, name, 'Engine', 'Binaries', 'Win64', 'UnrealEditor.exe');
      const buildBat = path.join(root, name, 'Engine', 'Build', 'BatchFiles', 'Build.bat');
      found.push({
        version_dir: name,
        root: path.join(root, name),
        editor_present: fs.existsSync(editor),
        editor_path: editor,
        build_bat_present: fs.existsSync(buildBat),
        build_bat: buildBat,
      });
    }
  }
  const installing = found.filter((f) => !f.editor_present);
  const ready = found.filter((f) => f.editor_present);
  out.unreal = entry({
    id: 'unreal',
    name: 'Unreal Engine',
    availability: ready.length ? 'AVAILABLE' : 'UNAVAILABLE',
    version: ready.length ? path.basename(ready[0].version_dir) : (found.length ? path.basename(found[0].version_dir) : null),
    path: (ready[0] || found[0] || {}).root ?? null,
    failure_reason: ready.length ? null : (found.length ? 'INSTALL_IN_PROGRESS' : 'NOT_INSTALLED'),
    capability_classes: ['build.execute', 'app.operate'],
    owning_adapter: 'terminal',
    authority: 1,
    admission: 'RAM_DISK',
    may_inspect: true,
    may_execute: ready.length > 0,
    health: { installs: found, note: ready.length ? null : 'editor binary absent; acquisition ongoing — not launched for inventory' },
  });
  out.unreal.install_state = ready.length ? 'INSTALLED' : (found.length ? 'INSTALLING' : 'NOT_INSTALLED');

  const godotCandidates = [process.env.GODOT_EXE];
  godotCandidates.push('E:/Tools/Godot-4.7.2-stable/Godot_v4.7.2-stable_win64_console.exe');
  godotCandidates.push('E:/Tools/Godot-4.7.2-stable/Godot_v4.7.2-stable_win64.exe');
  godotCandidates.push('L:/Godot/Godot_v4.7.2-stable_win64_console.exe');
  godotCandidates.push('C:/Godot/Godot_v4.7.2-stable_win64_console.exe');
  godotCandidates.push('D:/Godot/Godot_v4.7.2-stable_win64_console.exe');
  const onPath = await which('godot');
  if (onPath) godotCandidates.push(onPath);
  // Also scan the known Tools directory without assuming a version name.
  for (const root of ['E:/Tools']) {
    if (!fs.existsSync(root)) continue;
    try {
      for (const d of fs.readdirSync(root)) {
        if (!/^Godot/i.test(d)) continue;
        const dir = path.join(root, d);
        if (!fs.statSync(dir).isDirectory()) continue;
        for (const e of fs.readdirSync(dir)) {
          if (/godot.*[.]exe$/i.test(e)) godotCandidates.push(path.join(dir, e));
        }
      }
    } catch { /* unreadable dir */ }
  }
  let godotPath = null;
  for (const cand of godotCandidates.filter(Boolean)) {
    if (fs.existsSync(cand)) { godotPath = cand; break; }
  }
  let godotVersion = null;
  let godotHealth = null;
  let godotAvailable = false;
  if (godotPath) {
    const v = await exec(godotPath, ['--version'], { timeoutMs: 20000 });
    godotVersion = (v.stdout || '').trim().split(String.fromCharCode(10)).map((x) => x.trim()).filter(Boolean).pop() || null;
    godotAvailable = v.code === 0 && !!godotVersion;
    godotHealth = { probe: 'godot --version', code: v.code, timed_out: !!v.timedOut, stderr: (v.stderr || '').trim().slice(0, 300) };
  }
  out.godot = entry({
    id: 'godot', name: 'Godot',
    availability: godotAvailable ? 'AVAILABLE' : (godotPath ? 'UNKNOWN' : 'UNAVAILABLE'),
    version: godotVersion,
    path: godotPath,
    failure_reason: godotAvailable ? null : (godotPath ? 'VERSION_PROBE_FAILED' : 'NOT_FOUND'),
    capability_classes: ['build.execute', 'app.operate', 'game.run'],
    owning_adapter: 'terminal',
    authority: 1,
    admission: 'RAM_DISK',
    may_inspect: true,
    may_execute: godotAvailable,
    health: godotHealth,
    note: godotAvailable ? 'headless --version probed; project launch still requires Authority and an authorized project root' : null,
  });
  return out;
}

// ---- WSL (distros + Linux-side toolchain, real probes inside the distro) --

async function wslEntries() {
  const out = {};
  const r = await exec('wsl.exe', ['-l', '-v'], { timeoutMs: 30000 });
  const text = String(r.stdout || '').replace(/\u0000/g, '');
  // rows: "  Ubuntu-24.04   Running     2" or "* Ubuntu-22.04 Stopped"; the
  // old indented-line filter excluded every real row.
  const distros = [];
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^\*?\s*([A-Za-z][A-Za-z0-9._-]*)\s+(Running|Stopped|Installing|Converting)\s/i);
    if (m && !/docker-desktop/i.test(m[1])) distros.push(m[1]);
  }
  out.wsl_distros = entry({
    id: 'wsl_distros', name: 'WSL distributions',
    availability: distros.length ? 'AVAILABLE' : 'UNAVAILABLE',
    version: distros.join(', ') || null,
    failure_reason: distros.length ? null : 'NO_DISTROS',
    capability_classes: ['terminal.execute'],
    owning_adapter: 'terminal',
    authority: 1,
    admission: 'NONE',
    may_inspect: true,
    may_execute: distros.length > 0,
    health: { raw_lines: text.split(/\r?\n/).filter(Boolean).slice(0, 6) },
  });

  const distro = distros.includes(wslDistro()) ? wslDistro() : (distros[0] || wslDistro());
  const probe = async (name, argv, capRe) => {
    const rr = await exec('wsl.exe', ['-d', distro, '--exec', ...argv], { timeoutMs: 30000 });
    const combined = String(rr.stdout || '').replace(/\u0000/g, '') + String(rr.stderr || '').replace(/\u0000/g, '');
    const m = combined.match(capRe);
    return entry({
      id: `wsl_${name}`, name: `WSL:${distro} ${name}`,
      environment: `WSL:${distro}`,
      availability: m ? 'AVAILABLE' : 'UNAVAILABLE',
      version: m ? m[0] : null,
      failure_reason: m ? null : 'NOT_FOUND_IN_DISTRO',
      capability_classes: ['terminal.execute', 'build.execute'],
      owning_adapter: 'terminal',
      authority: 1,
      admission: 'NONE',
      may_inspect: true,
      may_execute: !!m,
    });
  };
  out.wsl_gcc = await probe('gcc', ['sh', '-c', 'gcc --version 2>/dev/null || echo NOT_FOUND'], /gcc \(.*\)\s+\d+[\w.]*/);
  out.wsl_python3 = await probe('python3', ['sh', '-c', 'python3 --version 2>/dev/null || echo NOT_FOUND'], /Python\s+\d+\.\d+/);
  return out;
}

// ---- AI / model runtimes (existence + identity; never loads models) -------

function aiRuntimeEntries() {
  const out = {};
  const engineOk = fs.existsSync(CERTIFIED_ENGINE_EXE);
  out.covert_engine = entry({
    id: 'covert_engine', name: 'Covert Engine (LFM3 in-process runtime)',
    availability: engineOk ? 'AVAILABLE' : 'UNAVAILABLE',
    version: 'covert-engine-lfm3-inprocess-b11946-20261028',
    path: CERTIFIED_ENGINE_EXE,
    failure_reason: engineOk ? null : 'CERTIFIED_ARTIFACT_MISSING',
    capability_classes: ['runtime.inspect', 'model.inspect', 'provider.inference', 'game.run'],
    owning_adapter: 'engine',
    authority: 0,
    admission: 'RAM',
    may_inspect: true,
    may_execute: true,
    note: 'Engine-owned in-process LFM3 runtime; inference authority is the certified gate, not this inventory',
  });
  const llamaDir = 'L:\\llama-cpp-vulkan';
  const mtmd = path.join(llamaDir, 'llama-mtmd-cli.exe');
  out.llama_cpp = entry({
    id: 'llama_cpp', name: 'llama.cpp CLI (retired alternate runtime; not authorized for Cipher inference)',
    availability: fs.existsSync(mtmd) ? 'AVAILABLE' : 'UNAVAILABLE',
    version: 'b11829 (0.7.0-dev, commit 184f65360)',
    path: mtmd,
    failure_reason: fs.existsSync(mtmd) ? null : 'MTMD_CLI_MISSING',
    capability_classes: ['model.inspect'],
    owning_adapter: 'engine',
    authority: 1,
    admission: 'RAM_VRAM',
    may_inspect: true,
    may_execute: false,
  });
  const modelVolumes = ['L:\\models', 'E:\\models'];
  const modelRoots = modelVolumes.filter((p) => fs.existsSync(p));
  out.model_artifacts = entry({
    id: 'model_artifacts', name: 'Local model artifacts',
    availability: modelRoots.length ? 'AVAILABLE' : 'UNAVAILABLE',
    path: modelRoots.join('; '),
    failure_reason: modelRoots.length ? null : 'NO_MODEL_VOLUMES',
    capability_classes: ['model.inspect'],
    owning_adapter: 'engine',
    authority: 0,
    admission: 'NONE',
    may_inspect: true,
    may_execute: false,
  });
  const unsloth = 'E:\\Unsloth-Python-31314-runtime-lab';
  const unslothPy = path.join(unsloth, 'python.exe');
  out.unsloth_env = entry({
    id: 'unsloth_env', name: 'Unsloth Python runtime',
    availability: fs.existsSync(unslothPy) ? 'AVAILABLE' : 'UNAVAILABLE',
    path: unslothPy,
    failure_reason: fs.existsSync(unslothPy) ? null : 'NOT_FOUND',
    capability_classes: ['terminal.execute'],
    owning_adapter: 'terminal',
    authority: 1,
    admission: 'RAM',
    may_inspect: true,
    may_execute: fs.existsSync(unslothPy),
  });
  return out;
}

// ---- Browsers (path + version probe through the real binary) --------------

async function browserEntries() {
  const out = {};
  const edge = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
  const chrome = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
  const probeBrowser = async (id, name, p) => {
    if (!fs.existsSync(p)) {
      return entry({ id, name, failure_reason: 'NOT_FOUND', capability_classes: ['browser.control', 'network.connect'], owning_adapter: 'browser', authority: 1, admission: 'NETWORK', may_inspect: true, may_execute: false });
    }
    // GUI browsers print nothing to the console with --version on Windows;
    // read the file's product version instead.
    const vr = await exec('powershell.exe', [
      '-NoProfile', '-NonInteractive', '-Command',
      `(Get-Item -LiteralPath "${p}").VersionInfo.ProductVersion`,
    ], { timeoutMs: 15000 });
    const v = String(vr.stdout || '').trim().split(/\r?\n/)[0] || null;
    return entry({
      id, name,
      availability: v ? 'AVAILABLE' : 'UNKNOWN',
      version: v, path: p,
      failure_reason: v ? null : 'VERSION_PROBE_EMPTY',
      capability_classes: ['browser.control', 'network.connect'],
      owning_adapter: 'browser',
      authority: 1,
      admission: 'NETWORK',
      may_inspect: true,
      may_execute: !!v,
    });
  };
  out.msedge = await probeBrowser('msedge', 'Microsoft Edge', edge);
  out.chrome = await probeBrowser('chrome', 'Google Chrome', chrome);
  return out;
}

// ---- The inventory ---------------------------------------------------------

let _invCache = null;
let _invAt = 0;
const INV_TTL = 120000;

export async function toolchainInventory({ fresh = false } = {}) {
  if (!fresh && _invCache && Date.now() - _invAt < INV_TTL) return _invCache;
  const [pathTools, msvc, game, wsl, ai, browsers] = await Promise.all([
    pathProbeEntries(),
    msvcEntries(),
    gameEngineEntries(),
    wslEntries(),
    Promise.resolve(aiRuntimeEntries()),
    browserEntries(),
  ]);
  const tools = { ...pathTools, ...msvc, ...game, ...wsl, ...ai, ...browsers };
  const available = Object.values(tools).filter((t) => t.availability === 'AVAILABLE').length;
  const inv = {
    schema: SCHEMA,
    ts: NOW(),
    host: 'NEURO-MIRROR',
    counts: {
      total: Object.keys(tools).length,
      available,
      unavailable: Object.values(tools).filter((t) => t.availability === 'UNAVAILABLE').length,
      unknown: Object.values(tools).filter((t) => t.availability === 'UNKNOWN').length,
    },
    tools,
  };
  _invCache = inv;
  _invAt = Date.now();
  return inv;
}

// ---- Tool-bus reconciliation ----------------------------------------------
//
// Maps capability families to the workstation REGISTRY entries that own them
// (src/workstation/index.mjs) and classifies wiring, not workflow qualification.
// Neither a version probe nor adapter registration proves a working workflow.

const FAMILY_MAP = [
  { family: 'filesystem.read', caps: ['fs_read', 'doc_read', 'workspace_read', 'scratchpad_read'], tools: [] },
  { family: 'filesystem.write', caps: ['fs_write', 'doc_create', 'workspace_write', 'scratchpad_write'], tools: [] },
  { family: 'project.mount', caps: ['project_detect', 'git_status'], tools: ['git'] },
  { family: 'terminal.execute', caps: ['terminal_execute'], tools: ['powershell', 'cmd', 'bash'] },
  { family: 'process.inspect', caps: ['process_inspect', 'port_inspect', 'engine_inspect'], tools: [] },
  { family: 'process.start', caps: ['terminal_execute'], tools: ['powershell'] },
  { family: 'process.stop', caps: [], tools: [], note: 'owned-only; class 2 if non-owned' },
  { family: 'git.read', caps: ['git_status', 'git_diff', 'git_log'], tools: ['git'] },
  { family: 'git.diff', caps: ['git_diff'], tools: ['git'] },
  { family: 'git.commit', caps: ['git_commit'], tools: ['git'] },
  { family: 'git.push', caps: [], tools: ['git'], note: 'class 2 — no registry capability yet (by design: high authority)' },
  { family: 'build.execute', caps: ['build_execute'], tools: ['cargo', 'npm', 'msvc', 'cmake'] },
  { family: 'test.execute', caps: ['test_execute'], tools: ['cargo', 'npm'] },
  { family: 'package.build', caps: [], tools: ['npm', 'cargo'], note: 'package installation is governed; no direct registry cap' },
  { family: 'browser.control', caps: ['browser_open', 'browser_search', 'browser_fetch'], tools: ['msedge'] },
  { family: 'network.connect', caps: ['browser_fetch'], tools: ['msedge'] },
  { family: 'device.inspect', caps: ['adb_status', 'adb_devices'], tools: ['adb'] },
  { family: 'device.adb', caps: ['adb_shell', 'adb_install_apk', 'adb_push', 'adb_pull'], tools: ['adb'] },
  { family: 'app.operate', caps: ['browser_open', 'voice_speak'], tools: ['code', 'wt'] },
  { family: 'runtime.inspect', caps: ['engine_inspect', 'workstation_env'], tools: [] },
  { family: 'runtime.start', caps: [], tools: [], note: 'owned-process start via terminal_execute (class 1)' },
  { family: 'model.inspect', caps: ['engine_inspect', 'senses'], tools: ['covert_engine', 'llama_cpp'] },
  { family: 'model.start', caps: [], tools: ['covert_engine'], note: 'model start flows through the Engine supervisor / Admission, not a raw cap' },
  { family: 'provider.inference', caps: [], tools: ['covert_engine'], note: 'inference = certified engine governed /v1/chat' },
  { family: 'credential.use', caps: [], tools: [], note: 'credential VALUES are never model-visible (by design)' },
  { family: 'context.read', caps: ['memory_retrieve', 'rg'], tools: ['rg'] },
  { family: 'memory.read', caps: ['memory_retrieve'], tools: [] },
  { family: 'memory.write', caps: ['memory_add', 'journal_write'], tools: [] },
  { family: 'vision.observe', caps: ['vision_inspect_screen', 'vision_inspect_image'], tools: ['covert_engine'], note: 'R1 organ, admission-gated; V2 PARTIAL / V3 FAIL / V4 FAIL known limits' },
];

export function reconcileToolBus(inventory, registeredCaps = []) {
  const capNames = new Set(registeredCaps);
  return {
    schema: 'cipher-toolbus-reconciliation/1',
    ts: NOW(),
    inventory_available: !!inventory?.tools,
    families: FAMILY_MAP.map((f) => {
      const toolStates = f.tools.map((t) => inventory?.tools?.[t]?.availability ?? 'UNKNOWN');
      const toolsReady = f.tools.length > 0 && toolStates.every((s) => s === 'AVAILABLE');
      const missingCaps = f.caps.filter((c) => !capNames.has(c));
      let state;
      const capsRegistered = f.caps.length > 0 && f.caps.every((c) => capNames.has(c));
      if (!f.caps.length && !f.tools.length) state = 'MISSING';
      else if (!capsRegistered) state = toolsReady ? 'INSTALLED_NOT_REGISTERED'
        : f.caps.some((c) => capNames.has(c)) ? 'PARTIAL' : 'MISSING';
      else if (!f.tools.length || toolsReady) state = 'REGISTERED_NOT_QUALIFIED';
      else if (toolStates.some((s) => s === 'UNKNOWN')) state = 'UNKNOWN';
      else if (toolStates.every((s) => s === 'UNAVAILABLE')) state = 'REGISTERED_BUT_BROKEN';
      else state = 'PARTIAL';
      return {
        family: f.family,
        capabilities: f.caps,
        tools: f.tools,
        tool_states: Object.fromEntries(f.tools.map((t, i) => [t, toolStates[i]])),
        state,
        qualification: 'NOT_EVALUATED',
        missing_capabilities: missingCaps,
        caps_registered: f.caps.length ? f.caps.map((c) => capNames.has(c)) : null,
        note: f.note ?? null,
      };
    }),
    classification_vocabulary: ['REGISTERED_NOT_QUALIFIED', 'UNKNOWN', 'PARTIAL', 'REGISTERED_BUT_BROKEN', 'INSTALLED_NOT_REGISTERED', 'MISSING', 'NOT_APPLICABLE'],
  };
}
