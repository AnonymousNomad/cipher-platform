import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';

// Independent specialist-session adapter.
//
// Uses the installed opencode CLI in a NEW process and NEW session. It never
// passes --continue/--session, never attaches to an existing worker, and never
// touches the current ZCode session. The child runs in the task's isolated
// workspace with an explicit model. A pending task is not "dispatched" until a
// real session id is observed.

const EXE_CANDIDATES = [
  process.env.CIPHER_OPENCODE_EXE,
  'E:/nodejs/node-v26.4.0-win-x64/node_modules/.opencode-ai-3SSEl1GE/bin/opencode.exe',
  'E:/nodejs/node-v26.4.0-win-x64/opencode.cmd',
];

const MODELS = {
  // Free routes observed with cost=0 during adapter qualification.
  'glm-zcode': process.env.CIPHER_DELEGATION_GLM_MODEL || 'opencode/glm-5.3-flash-free',
  deepseek: process.env.CIPHER_DELEGATION_DEEPSEEK_MODEL || 'opencode/deepseek-v4.1-flash-free',
  // MiniMax's paid route is not auto-selected. An operator may configure an
  // approved model explicitly; otherwise the task remains pending.
  minimax: process.env.CIPHER_DELEGATION_MINIMAX_MODEL || null,
};

export function executable() {
  for (const p of EXE_CANDIDATES.filter(Boolean)) {
    try { if (fs.statSync(p).isFile()) return p; } catch { /* not here */ }
  }
  return null;
}

export function modelFor(specialist) {
  return MODELS[String(specialist || '').toLowerCase()] || null;
}

export function status() {
  const exe = executable();
  return {
    available: !!exe,
    executable: exe,
    interface: 'opencode run --pure --dir <workspace> --model <model> --title <child-id> --format json',
    independent_session: true,
    resume_existing_session: false,
    models: Object.fromEntries(Object.entries(MODELS).map(([k, v]) => [k, v])),
    reason: exe
      ? 'New-process/new-session adapter available; per-specialist model must be explicitly mapped'
      : 'OPENCODE_CLI_NOT_FOUND',
  };
}

export function admission({ activeSessions = 0 } = {}) {
  const free = os.freemem();
  const reserve = 512 * 1024 * 1024;
  const maxSessions = Number(process.env.CIPHER_DELEGATION_MAX_SESSIONS || 1);
  if (activeSessions >= maxSessions) {
    return { allowed: false, reason: 'RESOURCE_ADMISSION_SESSION_LIMIT', activeSessions, maxSessions, free_ram_bytes: free };
  }
  if (free < reserve) {
    return { allowed: false, reason: 'RESOURCE_ADMISSION_LOW_RAM', free_ram_bytes: free, reserve_bytes: reserve, activeSessions, maxSessions };
  }
  return { allowed: true, reason: 'ADMITTED', free_ram_bytes: free, reserve_bytes: reserve, activeSessions, maxSessions };
}

function promptFor(task, model) {
  return [
    'You are a freshly provisioned specialist session, not the Cipher Resident.',
    `Child task id: ${task.id}`,
    `Specialist worker: ${task.specialist.id}`,
    `Model route: ${model}`,
    `Isolated workspace: ${task.workspace}`,
    '',
    `OBJECTIVE: ${task.objective}`,
    '',
    'ACCEPTANCE CRITERIA:',
    ...(task.acceptance_criteria || []).map((x, i) => `${i + 1}. ${x}`),
    '',
    'CONSTRAINTS:',
    '- Work only inside the isolated workspace named above.',
    '- Do not read, write, or mutate any other project or active worker session.',
    '- Do not access the network unless the task explicitly grants it.',
    '- Do not claim an action or result you did not perform.',
    '- Return a concise result with concrete evidence (files, commands, observations).',
    '- Attribution: this work is specialist-authored; it is not a Cipher Resident achievement.',
    '',
    'Begin now. Return the result in your final response.',
  ].join('\n');
}

/**
 * Spawn one independent specialist session.
 * Returns { child, pid, model }. Events: ack, text, usage, done, error.
 */
export function spawnTask({ task, onEvent }) {
  const exe = executable();
  if (!exe) {
    onEvent?.({ type: 'error', error: 'OPENCODE_CLI_NOT_FOUND' });
    return { child: null, pid: null, model: null };
  }
  const model = modelFor(task.specialist?.id);
  if (!model) {
    onEvent?.({ type: 'error', error: 'NO_BUDGETED_MODEL_FOR_SPECIALIST', specialist: task.specialist?.id });
    return { child: null, pid: null, model: null };
  }
  const args = [
    'run',
    '--pure',
    '--dir', task.workspace,
    '--model', model,
    '--title', task.id,
    '--format', 'json',
    ...(task.permissions?.auto_approve_tools === true ? ['--auto'] : []),
    promptFor(task, model),
  ];
  const child = spawn(exe, args, {
    cwd: task.workspace,
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let buf = '';
  let stderr = '';
  const consume = (chunk) => {
    buf += chunk.toString('utf8');
    let idx;
    while ((idx = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, idx).trim();
      buf = buf.slice(idx + 1);
      if (!line) continue;
      let ev = null;
      try { ev = JSON.parse(line); } catch { continue; }
      if (ev.sessionID && (ev.type === 'step_start' || ev.type === 'text')) {
        onEvent?.({ type: 'ack', session_id: ev.sessionID });
      }
      if (ev.type === 'text' && ev.part?.text) {
        onEvent?.({ type: 'text', session_id: ev.sessionID, text: ev.part.text });
      }
      if (ev.type === 'step_finish' && ev.part) {
        onEvent?.({ type: 'usage', session_id: ev.sessionID, tokens: ev.part.tokens || null, cost: ev.part.cost ?? null, reason: ev.part.reason || null });
      }
    }
  };
  child.stdout.on('data', consume);
  child.stderr.on('data', (c) => { stderr = (stderr + c.toString('utf8')).slice(-8000); });
  child.on('error', (e) => onEvent?.({ type: 'error', error: 'SPAWN_FAILED', detail: String(e?.message || e) }));
  child.on('exit', (code, signal) => onEvent?.({ type: 'done', exit_code: code, signal: signal || null, stderr }));
  return { child, pid: child.pid, model };
}

export function cancel(pid) {
  const n = Number(pid);
  if (!Number.isFinite(n) || n <= 0) return { ok: false, error: 'INVALID_PID' };
  try {
    spawnSync('taskkill.exe', ['/PID', String(n), '/T', '/F'], { windowsHide: true, stdio: 'ignore', timeout: 15000 });
    return { ok: true, pid: n };
  } catch (e) {
    return { ok: false, error: String(e?.message || e) };
  }
}
