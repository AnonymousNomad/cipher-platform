import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import { exec } from '../../workstation/v0/proc.mjs';
import { health, props } from './llama-client.mjs';
import { llamaAdmission } from './llama-admission.mjs';
import {
  LLAMA_PORT,
  LLAMA_SERVER_EXE,
  LLAMA_SERVER_SHA256,
  LLAMA_BUILD_INFO,
  LLAMA_MODEL_PATH,
  LLAMA_MODEL_SHA256,
  LLAMA_TEMPLATE_PATH,
  LLAMA_TEMPLATE_SHA256,
  LLAMA_CTX,
  LLAMA_NGL,
  LLAMA_API_KEY_FILE,
  LLAMA_RUNTIME_LABEL,
  llamaEndpoint,
} from './llama-identity.mjs';

// Certified provider gate for the isolated llama.cpp runtime.
//
// The gate refuses a runtime that is merely reachable. It proves:
//   1. the pinned llama-server.exe owns the loopback port (live process image hash),
//   2. the loaded model path, context, slot count and build match the pins,
//   3. the model and chat-template bytes match their pinned SHA-256,
//   4. the command line carries the required runtime/template/auth flags,
//   5. the local API-key boundary is present,
//   6. Resource Admission allows the running provider.
//
// Refusal vocabulary is explicit; a refusal is never reported as certified.

const shaCache = new Map();

function sha256File(file) {
  let st;
  try {
    st = fs.statSync(file);
  } catch (e) {
    return Promise.resolve({ ok: false, error: `STAT_FAILED: ${e?.message || e}` });
  }
  const key = `${file.toLowerCase()}|${st.size}|${st.mtimeMs}`;
  if (shaCache.has(key)) return Promise.resolve(shaCache.get(key));
  return new Promise((resolve) => {
    const h = crypto.createHash('sha256');
    const s = fs.createReadStream(file);
    s.on('data', (c) => h.update(c));
    s.on('error', (e) => resolve({ ok: false, error: String(e?.message || e) }));
    s.on('end', () => {
      const result = { ok: true, sha256: h.digest('hex'), bytes: st.size };
      shaCache.set(key, result);
      resolve(result);
    });
  });
}

function norm(p) {
  return String(p || '').trim().toLowerCase().replace(/\\/g, '/').replace(/\/+$/, '');
}

function normCmd(s) {
  return String(s || '').toLowerCase().replace(/\\/g, '/').replace(/\s+/g, ' ').trim();
}

async function listenerPid(port) {
  const ps = `$ErrorActionPreference='SilentlyContinue'
$c = Get-NetTCPConnection -State Listen -LocalPort ${port}
if ($c) { $c | Select-Object -First 1 -ExpandProperty OwningProcess }`;
  const net = `$ErrorActionPreference='SilentlyContinue'
netstat -ano -p TCP | Select-String -Pattern (':${port}\\s+\\S+\\s+LISTENING\\s+(\\d+)') | ForEach-Object { $_.Matches[0].Groups[1].Value } | Select-Object -First 1`;
  for (const script of [ps, net]) {
    for (let attempt = 0; attempt < 2; attempt++) {
      const r = await exec('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script], { timeoutMs: 20000 });
      const pid = Number((r.stdout || '').trim().split(/\s+/)[0]);
      if (Number.isFinite(pid) && pid > 0) return pid;
    }
  }
  return null;
}

async function processInfo(pid) {
  const script = `$ErrorActionPreference='SilentlyContinue'
$p = Get-CimInstance Win32_Process -Filter "ProcessId = ${pid}"
if ($p) { $p.ExecutablePath; '---'; $p.CommandLine }`;
  const r = await exec('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script], { timeoutMs: 20000 });
  const text = String(r.stdout || '').trim();
  if (!text) return null;
  const [exePath, ...rest] = text.split(/\r?\n---\r?\n/);
  return { path: exePath.trim() || null, commandLine: rest.join('\n---\n').trim() || null };
}

function apiKeyPresent(file) {
  try {
    const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
    return lines.some((l) => {
      const t = l.trim();
      return t && !t.startsWith('#') && t.length >= 16;
    });
  } catch {
    return false;
  }
}

export async function verifyLlamaProvider({ pins = {} } = {}) {
  const P = {
    port: Number(pins.port ?? LLAMA_PORT),
    serverExe: pins.serverExe ?? LLAMA_SERVER_EXE,
    serverSha256: pins.serverSha256 ?? LLAMA_SERVER_SHA256,
    buildInfo: pins.buildInfo ?? LLAMA_BUILD_INFO,
    modelPath: pins.modelPath ?? LLAMA_MODEL_PATH,
    modelSha256: pins.modelSha256 ?? LLAMA_MODEL_SHA256,
    templatePath: pins.templatePath ?? LLAMA_TEMPLATE_PATH,
    templateSha256: pins.templateSha256 ?? LLAMA_TEMPLATE_SHA256,
    ctx: Number(pins.ctx ?? LLAMA_CTX),
    ngl: Number(pins.ngl ?? LLAMA_NGL),
    apiKeyFile: pins.apiKeyFile ?? LLAMA_API_KEY_FILE,
  };

  const base = {
    provider: 'llama-server',
    runtime: LLAMA_RUNTIME_LABEL,
    checked_at: new Date().toISOString(),
    certified: false,
    reason: null,
    expected: {
      port: P.port,
      build_info: P.buildInfo,
      model_path: P.modelPath,
      model_sha256: P.modelSha256,
      template_sha256: P.templateSha256,
      ctx: P.ctx,
      ngl: P.ngl,
      auth: 'local-api-key-file',
    },
  };

  const h = await health();
  if (!h.ready) {
    return { ...base, reason: h.status === 401 || h.status === 403 ? 'UNAUTHORIZED' : 'LLAMA_NOT_READY', detail: h.reason ?? null, status: h.status };
  }

  const pr = await props();
  if (!pr.ok || !pr.body) {
    return { ...base, reason: 'LLAMA_PROPS_UNAVAILABLE', status: pr.status, detail: pr.error ?? null };
  }
  const loaded = pr.body;
  if (norm(loaded.model_path) !== norm(P.modelPath)) {
    return { ...base, reason: 'LLAMA_MODEL_PATH_MISMATCH', observed: loaded.model_path };
  }
  const loadedCtx = Number(loaded.n_ctx ?? loaded.default_generation_settings?.n_ctx);
  if (loadedCtx !== P.ctx) {
    return { ...base, reason: 'LLAMA_CTX_MISMATCH', observed: loaded.n_ctx ?? loaded.default_generation_settings?.n_ctx ?? null };
  }
  if (Number(loaded.total_slots) !== 1) {
    return { ...base, reason: 'LLAMA_SLOTS_MISMATCH', observed: loaded.total_slots };
  }
  if (String(loaded.build_info || '').indexOf(String(P.buildInfo)) === -1) {
    return { ...base, reason: 'LLAMA_BUILD_MISMATCH', observed: loaded.build_info };
  }

  const pid = await listenerPid(P.port);
  if (!pid) return { ...base, reason: 'LLAMA_LISTENER_UNRESOLVED' };
  const info = await processInfo(pid);
  if (!info?.path) return { ...base, reason: 'LLAMA_LISTENER_UNRESOLVED', listener_pid: pid };

  const exeSha = await sha256File(info.path);
  if (!exeSha.ok) return { ...base, reason: 'LLAMA_LISTENER_UNRESOLVED', listener_pid: pid, detail: exeSha.error };
  if (exeSha.sha256 !== P.serverSha256) {
    return { ...base, reason: 'LLAMA_BINARY_HASH_MISMATCH', listener_pid: pid, listener_path: info.path, observed: exeSha.sha256 };
  }

  const modelSha = await sha256File(P.modelPath);
  if (!modelSha.ok) return { ...base, reason: 'LLAMA_MODEL_HASH_MISMATCH', detail: modelSha.error };
  if (modelSha.sha256 !== P.modelSha256) {
    return { ...base, reason: 'LLAMA_MODEL_HASH_MISMATCH', observed: modelSha.sha256 };
  }

  // R3n: the chat template is EMBEDDED in the model artifact for this
  // runtime. There is no separate template file to hash, so the template is
  // proven by two things instead: the MODEL bytes match their pin (the
  // template lives inside them), and the running server reports a non-empty
  // chat template.
  let tplSha = { ok: true, sha256: null, bytes: 0 };
  if (P.templatePath) {
    tplSha = await sha256File(P.templatePath);
    if (!tplSha.ok) return { ...base, reason: 'LLAMA_TEMPLATE_HASH_MISMATCH', detail: tplSha.error };
    if (tplSha.sha256 !== P.templateSha256) {
      return { ...base, reason: 'LLAMA_TEMPLATE_HASH_MISMATCH', observed: tplSha.sha256 };
    }
  } else if (typeof loaded.chat_template !== 'string' || loaded.chat_template.length === 0) {
    return { ...base, reason: 'LLAMA_CHAT_TEMPLATE_ABSENT' };
  }

  const cmd = normCmd(info.commandLine);
  const missing = [];
  if (!cmd.includes(norm(P.serverExe))) missing.push('server_exe');
  if (!cmd.includes(norm(P.modelPath))) missing.push('model_path');
  if (P.templatePath && !cmd.includes(norm(P.templatePath))) missing.push('template_path');
  if (!cmd.includes('--api-key-file')) missing.push('--api-key-file');
  if (!cmd.includes(norm(P.apiKeyFile))) missing.push('api_key_file_path');
  if (!cmd.includes('--jinja')) missing.push('--jinja');
  if (!cmd.includes('--no-reasoning-preserve')) missing.push('--no-reasoning-preserve');
  if (!new RegExp(`--port\\s+${P.port}\\b`).test(cmd)) missing.push(`--port ${P.port}`);
  if (!new RegExp(`-c\\s+${P.ctx}\\b`).test(cmd)) missing.push(`-c ${P.ctx}`);
  if (!new RegExp(`-np\\s+1\\b`).test(cmd)) missing.push('-np 1');
  if (!new RegExp(`-ngl\\s+${P.ngl}\\b`).test(cmd)) missing.push(`-ngl ${P.ngl}`);
  if (missing.length) {
    return { ...base, reason: 'LLAMA_COMMAND_MISMATCH', listener_pid: pid, listener_path: info.path, missing };
  }
  if (!apiKeyPresent(P.apiKeyFile)) {
    return { ...base, reason: 'LLAMA_AUTH_FILE_MISSING', listener_pid: pid, auth_file: P.apiKeyFile };
  }

  const admission = await llamaAdmission({ forStart: false });
  if (!admission.allowed) {
    return { ...base, reason: 'RESOURCE_ADMISSION_REFUSED', listener_pid: pid, admission };
  }

  return {
    ...base,
    certified: true,
    reason: 'CERTIFIED',
    listener_pid: pid,
    listener_path: info.path,
    binary_sha256: exeSha.sha256,
    model_path: P.modelPath,
    model_sha256: modelSha.sha256,
    template_path: P.templatePath,
    template_sha256: tplSha.sha256,
    build_info: loaded.build_info,
    ctx: loadedCtx,
    ngl: P.ngl,
    device: P.ngl > 0 ? 'GPU_VULKAN' : 'CPU',
    endpoint: llamaEndpoint(),
    chat_template_present: typeof loaded.chat_template === 'string' && loaded.chat_template.length > 0,
    admission,
  };
}

let cached = null;
const TTL_OK = 30_000;
const TTL_FAIL = 3_000;

export async function certifiedLlamaGate() {
  const now = Date.now();
  if (cached && now - cached.at < (cached.verdict.certified ? TTL_OK : TTL_FAIL)) {
    return { ...cached.verdict, cached: true };
  }
  const verdict = await verifyLlamaProvider();
  cached = { at: now, verdict };
  return verdict;
}

export function resetLlamaGate() {
  cached = null;
}
