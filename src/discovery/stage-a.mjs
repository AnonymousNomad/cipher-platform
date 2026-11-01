import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { toolchainInventory } from '../workstation/v0/toolchain.mjs';
import { storageHealth } from '../workstation/v0/storage.mjs';
import { hardware } from '../workstation/v0/env.mjs';
import { exec, which } from '../workstation/v0/proc.mjs';
import { defaultDiscoveryRoots } from './paths.mjs';

// Stage A is metadata-first. It probes tools and machine health, but it does
// not walk project trees and it never reads credential stores, browser
// profiles or arbitrary personal documents.
const AI_TOOLS = [
  { tool: 'codex', commands: ['codex'], args: ['--version'] },
  { tool: 'opencode', commands: ['opencode'], args: ['--version'] },
  { tool: 'grok', commands: ['grok'], args: ['--version'] },
  { tool: 'claude', commands: ['claude'], args: ['--version'] },
  { tool: 'gemini', commands: ['gemini'], args: ['--version'] },
  { tool: 'aider', commands: ['aider'], args: ['--version'] },
  { tool: 'goose', commands: ['goose'], args: ['--version'] },
  { tool: 'ollama', commands: ['ollama'], args: ['--version'] },
  { tool: 'covert-engine-lfm3', commands: ['covert-engine-lfm3.exe'], paths: [process.env.COVERT_ENGINE_EXE, 'E:/covert-engine-lfm3-runtime/covert-engine-lfm3.exe'], args: ['--version'] },
];

function now() { return new Date().toISOString(); }

async function probeAiTool(spec) {
  let found = null;
  let command = null;
  for (const candidate of (spec.paths || []).filter(Boolean)) {
    try { if (fs.statSync(candidate).isFile()) { found = candidate; command = candidate; break; } } catch { /* not here */ }
  }
  for (const candidate of spec.commands) {
    if (found) break;
    const p = await which(candidate);
    if (p) { found = p; command = candidate; break; }
  }
  if (!found) {
    return { tool: spec.tool, available: false, reason: 'NOT_FOUND', authentication_present: 'UNKNOWN', integration_status: 'ABSENT' };
  }
  let version = null;
  let versionError = null;
  try {
    const r = await exec(found, spec.args, { timeoutMs: 8000, maxBuffer: 256 * 1024 });
    const text = `${r.stdout}\n${r.stderr}`.trim();
    version = text.split(/\r?\n/).find(Boolean) || null;
    if (r.code !== 0) versionError = r.error || `EXIT_${r.code}`;
  } catch (e) {
    versionError = String(e?.message || e);
  }
  return {
    tool: spec.tool,
    command,
    path: found,
    available: true,
    version,
    version_error: versionError,
    authentication_present: 'UNKNOWN', // presence is not guessed from credential files
    headless_capable: 'UNKNOWN',
    project_awareness: 'UNKNOWN',
    result_capture: 'UNKNOWN',
    cancel_capability: 'UNKNOWN',
    integration_status: 'DETECTED_NOT_INTEGRATED',
  };
}

function configuredModel() {
  // R3o: the CIPHER_LLAMA_MODEL_PATH fallback is gone with the retired
  // llama-server provider. The source label names the variable the path
  // actually came from, so discovery never misreports where it looked.
  const p = process.env.COVERT_ENGINE_MODEL;
  const source = 'COVERT_ENGINE_MODEL';
  if (!p) return null;
  try {
    const st = fs.statSync(p);
    return {
      path: p,
      bytes: st.size,
      availability: st.isFile() ? 'AVAILABLE' : 'UNAVAILABLE',
      source,
      sha256_verified: false,
    };
  } catch {
    return { path: p, availability: 'UNAVAILABLE', source };
  }
}

export async function discoverWorkstation({ roots = [] } = {}) {
  const started = Date.now();
  const errors = [];
  const [toolchain, storage, hw, aiTools] = await Promise.all([
    toolchainInventory({ fresh: true }).catch((e) => { errors.push(`toolchain: ${String(e?.message || e)}`); return null; }),
    storageHealth({ fresh: true }).catch((e) => { errors.push(`storage: ${String(e?.message || e)}`); return null; }),
    hardware({ fresh: true }).catch((e) => { errors.push(`hardware: ${String(e?.message || e)}`); return null; }),
    Promise.all(AI_TOOLS.map((t) => probeAiTool(t).catch((e) => ({ tool: t.tool, available: false, reason: String(e?.message || e) })))),
  ]);

  const effectiveRoots = roots.length ? roots : defaultDiscoveryRoots();
  const cpus = os.cpus();
  const osInfo = {
    platform: process.platform,
    arch: os.arch(),
    hostname: os.hostname(),
    release: os.release(),
    system_version: typeof process.getSystemVersion === 'function' ? process.getSystemVersion() : null,
    cpu_model: cpus[0]?.model || null,
    cpu_cores: cpus.length,
    ram_bytes: os.totalmem(),
    free_ram_bytes: os.freemem(),
    uptime_s: os.uptime(),
  };

  return {
    schema: 'cipher-workstation-discovery/1',
    generated_at: now(),
    elapsed_ms: Date.now() - started,
    policy: {
      mode: 'READ_ONLY_METADATA',
      excluded: ['browser profiles', 'credential stores', 'password managers', 'private messaging', 'wallet data', 'SSH private keys', '.env values'],
      note: 'Tool availability and machine health only; no project files read in Stage A.',
    },
    os: osInfo,
    toolchain: toolchain?.tools || null,
    toolchain_meta: toolchain ? { schema: toolchain.schema, generated_at: toolchain.generated_at, error: toolchain.error ?? null } : { error: 'TOOLCHAIN_UNAVAILABLE' },
    storage: storage || { availability: 'UNAVAILABLE', error: 'STORAGE_UNAVAILABLE' },
    hardware: hw || { availability: 'UNKNOWN', error: 'HARDWARE_UNAVAILABLE' },
    ai_tools: aiTools,
    configured_model: configuredModel(),
    roots: effectiveRoots,
    errors,
  };
}
