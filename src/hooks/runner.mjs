// THE HOOK RUNNER - one command, one payload on stdin, one decision.
//
// Exit 2 blocks and its stderr is the reason; it cannot be overridden by the
// JSON on stdout. Any other non-zero exit is logged and the hook FAILS OPEN.
// Exit 0 may print a JSON decision: { decision, reason, additionalContext,
// updatedInput, systemMessage }. Unknown fields are ignored, never guessed.

import { spawn as nodeSpawn, spawnSync } from 'node:child_process';
import { childEnvironment } from '../mcp/client.mjs';

const MAX_OUTPUT_BYTES = 65536;
const MAX_REASON_CHARS = 600;
const EVENT_BUDGET_MS = 15000;

// "node E:/hooks/guard.mjs --strict" -> program + arguments, quotes honoured.
// No shell is used, so pipes and redirects are refused by name.
export function parseCommand(command) {
  const text = String(command || '').trim();
  const parts = text.match(/(?:[^\s"]+|"[^"]*")+/g) || [];
  if (!parts.length) return { ok: false, error: 'COMMAND_REQUIRED' };
  const cleaned = [];
  for (const part of parts) {
    const quoted = part.startsWith('"') && part.endsWith('"') && part.length > 1;
    // No shell is used, so a metacharacter inside a quoted argument is literal
    // and safe; one OUTSIDE quotes means the operator meant a pipeline or a
    // redirect, which this runner cannot honour - refused by name.
    if (!quoted && /[|<>;&`$]/.test(part)) return { ok: false, error: 'SHELL_SYNTAX_NOT_SUPPORTED', detail: part.slice(0, 120) };
    cleaned.push(quoted ? part.slice(1, -1) : part);
  }
  return { ok: true, program: cleaned[0], args: cleaned.slice(1) };
}

function killTree(child) {
  if (process.platform === 'win32' && child.pid) {
    try { spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true, timeout: 5000 }); } catch { /* best effort */ }
  }
  try { child.kill(); } catch { /* already gone */ }
}

export function runHook(handler, payload, { spawn = nodeSpawn, env = {} } = {}) {
  const parsed = parseCommand(handler.command);
  if (!parsed.ok) return Promise.resolve({ ok: false, error: parsed.error, detail: parsed.detail, exit_code: null, timed_out: false, decision: null });
  const needsShell = /\.(cmd|bat)$/i.test(parsed.program);
  return new Promise((resolve) => {
    let child = null;
    let stdout = '';
    let stderr = '';
    let settled = false;
    const finish = (result) => { if (!settled) { settled = true; resolve(result); } };
    let timer = null;
    try {
      child = needsShell
        ? spawn(handler.command, { shell: true, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'], env: childEnvironment({ CIPHER_HOOK_EVENT: String(payload.event || ''), CIPHER_HOME: String(payload.home || ''), ...env }) })
        : spawn(parsed.program, parsed.args, { shell: false, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'], env: childEnvironment({ CIPHER_HOOK_EVENT: String(payload.event || ''), CIPHER_HOME: String(payload.home || ''), ...env }) });
    } catch (err) {
      finish({ ok: false, error: 'HOOK_SPAWN_FAILED', detail: String(err && err.message ? err.message : err), exit_code: null, timed_out: false, decision: null });
      return;
    }
    const timeoutMs = Math.max(1, Number(handler.timeout_s) || 5) * 1000;
    timer = setTimeout(() => { killTree(child); finish({ ok: false, error: 'HOOK_TIMEOUT', exit_code: null, timed_out: true, decision: null, stderr: stderr.slice(-MAX_REASON_CHARS) }); }, timeoutMs);
    if (child.stdout) { child.stdout.setEncoding('utf8'); child.stdout.on('data', (c) => { if (stdout.length < MAX_OUTPUT_BYTES) stdout += c; }); }
    if (child.stderr) { child.stderr.setEncoding('utf8'); child.stderr.on('data', (c) => { if (stderr.length < MAX_OUTPUT_BYTES) stderr += c; }); }
    if (child.stdin) {
      child.stdin.on('error', () => { /* the exit handler reports the truth */ });
      try { child.stdin.write(JSON.stringify(payload) + '\n'); child.stdin.end(); } catch { /* the exit handler reports it */ }
    }
    child.on('error', (err) => { clearTimeout(timer); finish({ ok: false, error: 'HOOK_SPAWN_FAILED', detail: String(err && err.message ? err.message : err), exit_code: null, timed_out: false, decision: null }); });
    child.on('exit', (code) => {
      clearTimeout(timer);
      let decision = null;
      const out = stdout.trim();
      if (out.startsWith('{')) {
        try {
          const parsedJson = JSON.parse(out);
          if (parsedJson && typeof parsedJson === 'object' && !Array.isArray(parsedJson)) {
            decision = {
              decision: typeof parsedJson.decision === 'string' ? parsedJson.decision : null,
              reason: typeof parsedJson.reason === 'string' ? parsedJson.reason.slice(0, MAX_REASON_CHARS) : null,
              additionalContext: typeof parsedJson.additionalContext === 'string' ? parsedJson.additionalContext.slice(0, 4000) : null,
              updatedInput: parsedJson.updatedInput && typeof parsedJson.updatedInput === 'object' && !Array.isArray(parsedJson.updatedInput) ? parsedJson.updatedInput : null,
              systemMessage: typeof parsedJson.systemMessage === 'string' ? parsedJson.systemMessage.slice(0, 600) : null,
            };
          }
        } catch { decision = null; }
      }
      finish({ ok: code === 0, exit_code: code, timed_out: false, stdout: out.slice(0, MAX_REASON_CHARS), stderr: stderr.trim().slice(0, MAX_REASON_CHARS), decision });
    });
  });
}

// Run every handler that applies and fold their answers into one.
//   blocked        exit 2 or decision "deny" - the call does not run
//   ask            decision "ask" - the call is held for the operator
//   context        additionalContext lines, in handler order
//   updatedInput   the last rewrite (only meaningful for PreToolUse)
export async function runHooks(handlers, payload, options = {}) {
  const list = Array.isArray(handlers) ? handlers : [];
  const out = { blocked: false, ask: false, reason: null, context: [], updatedInput: null, systemMessages: [], results: [] };
  const deadline = Date.now() + (Number(options.budgetMs) || EVENT_BUDGET_MS);
  for (const handler of list) {
    if (Date.now() >= deadline) { out.results.push({ error: 'HOOK_EVENT_BUDGET_EXCEEDED' }); break; }
    const result = await runHook(handler, payload, options);
    out.results.push({ command: handler.command, exit_code: result.exit_code, error: result.error || null, decision: result.decision ? result.decision.decision : null });
    if (result.timed_out || result.error === 'HOOK_TIMEOUT') continue; // a hook that hangs fails open, and says so
    if (result.exit_code === 2) {
      out.blocked = true;
      out.reason = out.reason || (result.stderr || 'a hook blocked this call');
      continue;
    }
    if (result.exit_code !== 0 || !result.decision) continue; // logged, fails open
    const d = result.decision;
    if (d.decision === 'deny') { out.blocked = true; out.reason = out.reason || d.reason || 'a hook denied this call'; }
    else if (d.decision === 'ask' && !out.blocked) { out.ask = true; out.reason = out.reason || d.reason || 'a hook asked for the operator'; }
    if (d.additionalContext) out.context.push(d.additionalContext);
    if (d.updatedInput) out.updatedInput = d.updatedInput;
    if (d.systemMessage) out.systemMessages.push(d.systemMessage);
  }
  return out;
}
