import path from 'node:path';
import { listCapabilities, invoke } from './workstation/index.mjs';
import { buildResidentProjection, normalizeToolIntent } from './resident-projection.mjs';
import { deviceState } from './workstation/caps/device-state.mjs';
import { status as gitStatus } from './workstation/v0/git.mjs';
import { meshState } from './workstation/v0/mesh.mjs';
import { registeredProjects } from './workstation/v0/awareness.mjs';
import { CIPHER_HOME } from './config.mjs';
import { loadRegistry, registrySummary, readJson } from './discovery/registry.mjs';
import { assessmentStatus, assessmentBriefing } from './assessment/assessment.mjs';
import { modelProfileStatus, modelProfileBriefing } from './models/profile.mjs';
import { actorWorker } from './workstation/v0/assignment.mjs';
import { CERTIFIED_BUILD_ID } from './engine/certified-identity.mjs';
import { providerChat, providerName, providerSupervisorState } from './engine/provider.mjs';
import * as authority from './authority.mjs';
import * as memory from './memory.mjs';
import * as tasks from './tasks.mjs';
import { loadIdentity, personalityPrompt } from './identity.mjs';
import { record } from './evidence.mjs';

// Resident turn loop.
//
// The certified engine is inference only: its /v1/chat surface explicitly
// refuses tool roles. Tool use therefore belongs to Cipher's runtime, not to
// the model. This module gives the resident a bounded, governed way to act:
//
//   live projection -> model emits one tool intent -> runtime validates it ->
//   invoke() applies the assignment gate + Authority + Admission -> the result
//   (including a refusal) goes back to the model -> bounded final answer.
//
// Laws preserved:
//   - the runtime owns truth; the model reasons over it (projection is fresh);
//   - a legal capability name is required; unknown tools fail closed;
//   - the model never supplies approval; `approval` is stripped from its args;
//   - a refusal is a result, not something to route around;
//   - no claim without a result: the model never sees a fabricated success.
//
// The loop is intentionally small (3 tool calls / turn by default). A local
// resident should converge through a few measured steps, not an unbounded
// agent loop on a 16 GB laptop.

export function toolProtocol(maxTools = 3) {
  return [
    '### TOOL PROTOCOL (binding)',
    `You may use at most ${maxTools} tools in this turn.`,
    'To call a tool, reply with EXACTLY one JSON object and no other text:',
    '{"tool":"<capability_name>","args":{...}}',
    'Use only capability names listed above. Unknown names are rejected before execution.',
    'Never send an "approval" field. Permission belongs to Cipher\'s Authority layer, not to you.',
    'Class 0 tools are pre-authorized: call them directly when the operator asks for them.',
    'Class 1/2 tools may be refused; report a refusal only when a tool result actually returned one.',
    'Never answer with an authority error unless a tool result returned it.',
    'If the operator names a tool that is not in the legal list, say it does not exist;',
    'do not substitute another tool and do not claim authority.',
    'Example: "list processes" -> {"tool":"process_inspect","args":{}}',
    'When you have enough evidence, answer the operator in normal prose without JSON.',
    'Never claim a tool result you did not receive. If a tool fails, say what failed.',
    'For fs_write, args are exactly {"path":"<absolute path>","text":"<file body>"}.',
    'Do not use subdir or content with fs_write; those belong to a different capability.',
    'For a large file body, this native XML form is also legal:',
    '<tool_call><function=fs_write><parameter=path>...</parameter><parameter=text>...</parameter></function></tool_call>',
    'If a tool result says a required argument is missing (REPO_REQUIRED, PATH_REQUIRED,',
    'MESSAGE_REQUIRED), correct the arguments and retry that tool once.',
  ].join('\n');
}

export const TOOL_PROTOCOL = toolProtocol(3);

// Required-input hints for the tools a resident reaches for first. The registry
// describes what a tool does; this states how it must be called, which is the
// other half of "the workstation exposes how to invoke it" (doctrine: tool
// authority and evidence). Kept short; it is prompt budget, not documentation.
const ARG_HINTS = {
  device_state: '{"fresh":true}',
  process_inspect: '{}',
  port_inspect: '{}',
  engine_inspect: '{}',
  workstation_toolchain: '{}',
  workstation_contract: '{}',
  worker_mesh_state: '{}',
  storage_health: '{}',
  git_status: '{"repo":"<absolute path>"}',
  git_diff: '{"repo":"<absolute path>","path":"<optional>"}',
  git_log: '{"repo":"<absolute path>","n":3}',
  git_commit: '{"repo":"<absolute path>","message":"...","add":["<path>"]}',
  build_execute: '{"repo":"<absolute path>"}',
  test_execute: '{"repo":"<absolute path>"}',
  fs_read: '{"path":"<absolute path>"}',
  fs_write: '{"roots":["<allowed root>"],"path":"<absolute path>","text":"..."}',
  godot_version: '{}',
  godot_run: '{"project":"<absolute path>","scene":"<optional res:// scene>","quit_after":120}',
  delegate_create: '{"objective":"...","specialist":"<worker id>","project_root":"<optional authorized path>","acceptance_criteria":["..."]}',
  delegate_status: '{"id":"child-<uuid>"}',
  workspace_write: '{"subdir":"workspace/challenge-a","name":"index.html","content":"..."}',
  workspace_list: '{"subdir":"workspace/challenge-a"}',
  workspace_read: '{"relPath":"workspace/challenge-a/index.html"}',
  doc_read: '{"path":"<absolute path>"}',
  doc_create: '{"name":"...","content":"..."}',
  scratchpad_append: '{"name":"notes.md","text":"..."}',
  terminal_execute: '{"env":"windows|wsl","argv":["..."],"cwd":"<absolute path>"}',
};

const MAX_RESULT_CHARS = 4000;
const MAX_ARGS_CHARS = 8000;

// A short, session-local transcript. Durable memory still lives in CipherHome;
// this only preserves the immediate conversational thread for follow-ups.
const conversationTurns = [];

export function resetResidentConversation() {
  conversationTurns.length = 0;
}

function boundedHistory(turns, maxTurns = 3) {
  return turns.slice(-maxTurns).flatMap((t) => [
    { role: 'user', content: String(t.user).slice(0, 2000) },
    { role: 'assistant', content: String(t.assistant).slice(0, 4000) },
  ]);
}

function rememberTurn(user, assistant) {
  conversationTurns.push({ user: String(user).slice(0, 2000), assistant: String(assistant).slice(0, 4000) });
  while (conversationTurns.length > 4) conversationTurns.shift();
}

// ---- projection -----------------------------------------------------------

export async function buildProjection(message, overrides = {}) {
  const identity = loadIdentity();
  const actor = actorWorker();
  // Lean projection: same legal universe and truth precedence, but no tool
  // descriptions/hints and no optional memory/mission prose. This exists
  // because the certified CPU engine has a hard inference-event budget; a
  // 3B resident must fit its prompt comfortably inside that budget. The llama
  // GPU provider does not have that constraint and keeps the full projection.
  const provider = providerName();
  const lean = overrides.lean === true
    || (process.env.CIPHER_LEAN_PROJECTION === '1' && provider !== 'llama-server');
  const [device, mesh] = await Promise.all([
    deviceState({ fresh: true }).catch(() => null),
    meshState({ activityLimit: 0 }).catch(() => null),
  ]);

  const projects = [];
  for (const dir of registeredProjects().projects) {
    const assignment = Array.isArray(mesh?.assignments)
      ? mesh.assignments.find((a) => String(a.project).toLowerCase() === path.basename(dir).toLowerCase())
      : null;
    try {
      const g = await gitStatus({ repo: dir });
      projects.push({
        path: dir,
        branch: g.ok ? g.branch : null,
        head: g.ok ? g.head : null,
        dirty: g.ok ? g.dirty : null,
        changes: g.ok ? g.changes : null,
        build_system: null,
        repo_ok: g.ok,
        error: g.ok ? null : g.error,
        owner: assignment?.owner ?? null,
        assignment_status: assignment?.status ?? null,
      });
    } catch (e) {
      projects.push({ path: dir, repo_ok: false, error: String(e?.message || e), owner: assignment?.owner ?? null, assignment_status: assignment?.status ?? null });
    }
  }

  const caps = listCapabilities();
  const legalTools = caps.map((c) => ({ name: c.name, class: c.class }));

  // The legal universe must be complete, but a 92-entry object with a
  // description each costs ~2.1k prompt tokens on a CPU resident. Names and
  // classes are enough to enumerate legality; short hints are provided only
  // for the tools the resident actually reaches for first.
  const hintNames = [
    'device_state', 'workstation_contract', 'workstation_toolchain', 'git_status',
    'git_diff', 'git_log', 'worker_mesh_state', 'storage_health', 'fs_read', 'fs_write',
    'terminal_execute', 'build_execute', 'test_execute', 'process_inspect',
    'godot_run',
  ];
  const hints = Object.fromEntries(
    caps.filter((c) => hintNames.includes(c.name)).map((c) => [c.name, String(c.desc || '').slice(0, 52)]),
  );
  const byClass = { 0: [], 1: [], 2: [] };
  for (const c of caps) (byClass[c.class] ?? byClass[1]).push(c.name);
  // Mutation targets that can pass the assignment prefilter. Anything else is
  // refused before Authority, so the model must not plan writes there.
  const writeRoots = [
    CIPHER_HOME,
    ...projects
      .filter((p) => String(p.owner || '').toLowerCase() === String(actor).toLowerCase() && String(p.assignment_status || '').toUpperCase() === 'ACTIVE')
      .map((p) => p.path),
  ];
  const legalText = [
    '### LEGAL TOOLS (complete universe; unknown names DO NOT EXIST)',
    `READ (class 0, free): ${byClass[0].join(', ')}`,
    `ACTION (class 1, grant/approval): ${byClass[1].join(', ')}`,
    `DESTRUCTIVE (class 2, explicit): ${byClass[2].join(', ') || '(none)'}`,
    `WRITE ROOTS (assignment-approved only): ${writeRoots.join(', ')}`,
    ...(lean
      ? [
          '### TOOL HINTS',
          ['process_inspect', 'device_state', 'git_status', 'git_log', 'git_diff', 'worker_mesh_state', 'fs_write', 'terminal_execute']
            .map((n) => `- ${n}: args ${ARG_HINTS[n] || '{}'}`)
            .join('\n'),
          'Tools not shown use the arguments named in the operator request.',
        ]
      : [
          '### TOOL HINTS (name: args example — purpose)',
          hintNames
            .map((n) => {
              if (!hints[n]) return null;
              const a = ARG_HINTS[n] ? ` args ${ARG_HINTS[n]} —` : ' —';
              return `- ${n}:${a} ${hints[n]}`;
            })
            .filter(Boolean)
            .join('\n'),
          'Other tools use the obvious argument names shown by their description.',
        ]),
  ].join('\n');
  const supervisor = providerSupervisorState();
  const grants = authority.grants().map((g) => ({ name: g.name, scope: g.scope }));
  const openTasks = tasks.openTasks().slice(0, 5).map((t) => ({ text: String(t.text || '').slice(0, 100), kind: t.kind || null }));
  const snippets = memory.retrieve(message, 4).map((m) => String(m.text || m.content || '').slice(0, 160));
  const meshSummary = mesh?.assignments
    ? {
        policy: mesh.policy ?? null,
        assignments: mesh.assignments.map((a) => ({ project: a.project, owner: a.owner, status: a.status })),
      }
    : 'UNKNOWN';

  const projection = buildResidentProjection({
    compact: true,
    runtimeIdentity: {
      name: identity.name,
      actor,
      model: path.basename(supervisor.model || 'UNKNOWN'),
      engine_build: provider === 'llama-server'
        ? (supervisor.build_info || 'llama.cpp-b11946')
        : CERTIFIED_BUILD_ID,
    },
    machineState: device
      ? {
          hostname: device.host,
          os: `${device.platform} ${device.release}`,
          cpu: device.cpu,
          ram_total_gb: device.mem?.total_gb,
          ram_free_gb: device.mem?.free_gb,
          disks: (device.disks || []).slice(0, 6),
          uptime_s: device.uptime_s,
          measured_at: new Date().toISOString(),
          freshness: 'CURRENT (measured at projection build time)',
        }
      : undefined,
    projectState: lean
      ? { projects: projects.map((p) => ({ path: p.path, branch: p.branch, head: p.head, dirty: p.dirty, owner: p.owner })) }
      : { projects, note: 'registered scope only; live git probe' },
    missionState: lean ? { open_tasks: openTasks.slice(0, 3) } : { open_tasks: openTasks, note: 'open tasks from CipherHome; no assumed mission' },
    capabilityState: lean
      ? { count: caps.length }
      : {
          count: caps.length,
          classes: '0=read (free), 1=action (grant/approval), 2=destructive (explicit)',
          note: 'complete legal names and short hints follow the capability count',
        },
    authorityState: {
      policy: 'runtime-deterministic; model judgment never grants permission',
      memory_is_not_authorization: true,
      actor,
      grants: lean ? grants.slice(0, 5) : grants,
      grants_note: 'Class 0 reads require no grant; an empty grants list does not block reads.',
      worker_ownership: meshSummary,
    },
    memorySnippets: lean ? snippets.slice(0, 2) : snippets,
    ...overrides,
  });

  // Put the legal names where a small model can actually find them: grouped
  // by authority class, one group per line, with a short hint list after.
  if (!overrides.capabilityState) {
    projection.text = projection.text.replace(
      '\n### TRUTH PRECEDENCE',
      `\n${legalText}\n### TRUTH PRECEDENCE`,
    );
    projection.sections['### LEGAL TOOLS (complete universe; unknown names DO NOT EXIST)'] = legalText;
  }

  // Commissioned project knowledge is observed state, not ownership. It is
  // omitted for the CPU/Covert lean projection because that provider has a hard
  // prompt budget; the router still answers project questions deterministically
  // from the registry in that mode.
  if (!lean && !overrides.projectState) {
    try {
      const registry = loadRegistry();
      if (registry) {
        const summary = registrySummary(registry);
        const initiative = readJson(path.join(CIPHER_HOME, 'state', 'initiative.json'), null);
        const lines = [
          '### PROJECT REGISTRY (observed; read-only; discovery is not ownership)',
          `Projects: ${summary.projects}; repositories: ${summary.repositories}; dirty: ${summary.dirty}; ahead: ${summary.ahead}; missing: ${summary.missing}; registry observed: ${summary.generated_at || 'unknown'}.`,
          ...(registry.projects || []).slice(0, 8).map((p) =>
            `- ${p.name} — ${p.type || 'project'} — ${p.git?.branch || 'no branch'} / ${p.git?.dirty ? 'dirty' : 'clean'}${p.git?.ahead ? ` / ${p.git.ahead} ahead` : ''} — ${p.path}`),
          ...((registry.changes?.missing || []).length
            ? [`Missing since previous scan: ${registry.changes.missing.map((m) => m.name).join(', ')}`]
            : []),
          '### INITIATIVE (evidence-backed proposals; no execution authority)',
          ...((initiative?.suggestions || []).slice(0, 5).map((s) =>
            `- [${s.priority}] ${s.title} — ${s.finding} — authority ${s.authority_required}; no action taken`)),
          'Answer project questions from this registry and the Initiative evidence. Do not invent projects, findings, or authority.',
        ];
        const text = lines.join('\n');
        projection.text += `\n\n${text}`;
        projection.sections['### PROJECT REGISTRY (observed; read-only; discovery is not ownership)'] = text;
      }
    } catch {
      /* A missing/corrupt registry is not evidence; omit the section. */
    }
  }

  if (!lean && !overrides.projectState) {
    try {
      const assessment = assessmentStatus();
      const brief = assessmentBriefing(assessment);
      if (brief.available) {
        const s = brief.summary || {};
        const lines = [
          '### COLLABORATOR WORK ASSESSMENT (observed; work evidence only; never authority)',
          `Revision ${assessment.revision}; R/Y/G ${s.red || 0}/${s.yellow || 0}/${s.green || 0}; work evidence only; no personal-trait claims.`,
          ...(brief.strengths || []).map((i) => `- GREEN ${i.title}: ${i.finding}`),
          ...(brief.risks || []).map((i) => `- ${i.color || 'RED'} ${i.title}: ${i.finding}`),
          ...(brief.habits || []).map((i) => `- HYPOTHESIS ${i.title}: ${i.finding}`),
          ...(brief.recommendations || []).map((i) => `- NEXT ${i.title}: ${i.proposed_action || i.finding}`),
          'Use this only as work evidence; the collaborator can accept, correct, reject or delete items. Never infer personal traits or grant authority from it.',
        ].join('\n');
        projection.text += `\n\n${lines}`;
        projection.sections['### COLLABORATOR WORK ASSESSMENT (observed; work evidence only; never authority)'] = lines;
      }
    } catch {
      /* assessment is optional; omission is not a fabricated assessment */
    }
  }

  if (!lean && !overrides.projectState) {
    try {
      const profile = modelProfileStatus();
      const model = modelProfileBriefing(profile);
      if (model.available) {
        const rec = model.recommendation || {};
        const selected = model.selected_route;
        const routeLines = (model.routes || []).map((r) => `- ${r.label}: ${r.status}; license ${r.license?.name || 'unknown'}; fit ${r.resource_fit}; ${r.can_activate ? 'selectable' : 'not runnable'}`);
        const lines = [
          '### MODEL / ROUTE PROFILE (present assets; selection is not authority)',
          `Recommended: ${rec.label || 'none'}${rec.route_id ? ` (${rec.route_id})` : ''}. ${rec.why || ''}`,
          selected ? `Selected: ${selected.label} — ${selected.status}. Activation: ${selected.activation_mode || 'next backend launch'}.` : 'Selected: none. No route will be used until the collaborator explicitly selects one.',
          ...(rec.caveats || []).map((c) => `- CAVEAT ${c}`),
          ...routeLines,
          `Fallback: ${model.fallback?.status || 'unknown'}; ${model.fallback?.note || ''}`,
          'No model was downloaded, purchased, or treated as access; external tools/keys are candidates only. The provider gate verifies hashes at load.',
        ].join('\n');
        projection.text += `\n\n${lines}`;
        projection.sections['### MODEL / ROUTE PROFILE (present assets; selection is not authority)'] = lines;
      }
    } catch {
      /* profile absence is reported by /api/model/profile, not fabricated here */
    }
  }

  return { projection, legalTools, actor };
}

// ---- tool-intent parsing ---------------------------------------------------

function firstBalancedObject(text) {
  let depth = 0;
  let start = -1;
  let inString = false;
  let escaped = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (c === '\\') escaped = true;
      else if (c === '"') inString = false;
      continue;
    }
    if (c === '"') inString = true;
    else if (c === '{') {
      if (depth === 0) start = i;
      depth++;
    } else if (c === '}') {
      depth--;
      if (depth === 0) return { text: text.slice(start, i + 1), end: i + 1 };
      if (depth < 0) return null;
    }
  }
  return null;
}

// A model may emit a private reasoning block before its answer or tool call.
// The user sees the answer, not the scratchpad; an empty result falls back to
// the original text so nothing is lost.
export function stripThinking(text) {
  const raw = String(text ?? '');
  const cleaned = raw
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/<\|thinking\|>[\s\S]*?<\|\/thinking\|>/gi, '')
    .replace(/<\/?think>/gi, '')
    .replace(/<\|thinking\|>|<\/\|thinking\|>/gi, '')
    .trim();
  return cleaned || raw.trim();
}

// Some model templates wrap a file body in a Markdown fence. The fence is
// presentation, not file content; strip only a single balanced outer fence.
export function stripCodeFence(text) {
  const raw = String(text ?? '');
  const m = raw.match(/^\s*```[a-z0-9_-]*\s*\r?\n([\s\S]*?)\r?\n```\s*$/i);
  return m ? m[1] : raw;
}

// LFM3's native template renders tool calls as XML:
//   <tool_call><function=name><parameter=arg>value</parameter></function></tool_call>
// Accept it as a model-specific formatting adapter. The parsed intent still
// goes through normalizeToolIntent, so only legal capabilities can execute.
export function parseXmlToolCall(text) {
  const raw = String(text ?? '');
  let m = raw.match(/<tool_call>\s*<function=([A-Za-z0-9_]+)>([\s\S]*?)<\/function>\s*<\/tool_call>/i);
  let tool = m?.[1] || null;
  let body = m?.[2] || '';
  if (!tool) {
    const m2 = raw.match(/<tool_call>\s*<function\s+name=["']([A-Za-z0-9_]+)["']\s*>([\s\S]*?)<\/function>\s*<\/tool_call>/i);
    tool = m2?.[1] || null;
    body = m2?.[2] || '';
  }
  if (!tool) return null;
  const args = {};
  const re = /<parameter=([A-Za-z0-9_]+)>\s*([\s\S]*?)\s*<\/parameter>/gi;
  let p;
  while ((p = re.exec(body))) {
    let v = p[2].trim();
    try { v = JSON.parse(v); } catch { /* keep the raw string */ }
    args[p[1]] = v;
  }
  return { tool, args };
}

/**
 * Classify a model reply as a final answer or a tool intent.
 * Strict by design: tool execution only happens when the reply begins with one
 * JSON object (optionally fenced) that looks like a capability call, or one
 * LFM3-style <tool_call> block. A leading tool intent may be followed by prose;
 * that prose is discarded and is never treated as a tool result. A second,
 * different tool intent still fails closed.
 */
export function parseToolMessage(reply, legal = []) {
  const raw = String(reply ?? '').trim();
  if (!raw) return { kind: 'answer', text: '' };
  const cleaned = stripThinking(raw);
  const xml = parseXmlToolCall(cleaned);
  if (xml) return { kind: 'tool', normalized: normalizeToolIntent(xml, legal), parsed: xml };
  let candidate = cleaned;
  const fence = cleaned.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fence) candidate = fence[1].trim();
  if (!candidate.startsWith('{')) return { kind: 'answer', text: cleaned };

  const found = firstBalancedObject(candidate);
  if (!found) {
    if (/^\{\s*"(?:tool|[a-z][a-z0-9_]*)"\s*:/.test(candidate)) {
      return { kind: 'tool', normalized: { ok: false, reason: 'INTENT_INCOMPLETE', detail: 'tool JSON was cut off or malformed' } };
    }
    return { kind: 'answer', text: raw };
  }

  let parsed;
  try {
    parsed = JSON.parse(found.text);
  } catch {
    return { kind: 'tool', normalized: { ok: false, reason: 'INTENT_MALFORMED', detail: 'JSON parse failed' } };
  }
  const keys = Object.keys(parsed).filter((k) => k !== 'args');
  const singleObjectKey = keys.length === 1 && parsed[keys[0]] && typeof parsed[keys[0]] === 'object';
  const looksLikeTool = typeof parsed.tool === 'string' || singleObjectKey;
  // LFM3 sometimes emits the fs_write arguments without the tool wrapper:
  // {"path":"<absolute path>","text":"..."} or {"path":...,"content":...}.
  // That shape is unambiguous and only accepted when fs_write is legal.
  const fsWriteLegal = legal.some((t) => (t?.name ?? t) === 'fs_write');
  const bareFsWrite = fsWriteLegal
    && !('tool' in parsed)
    && typeof parsed.path === 'string'
    && path.isAbsolute(parsed.path)
    && (typeof parsed.text === 'string' || typeof parsed.content === 'string');
  if (bareFsWrite) {
    return {
      kind: 'tool',
      normalized: { ok: true, tool: 'fs_write', args: parsed, source: 'args-without-tool' },
      parsed,
      adapter: 'fs_write_args_without_tool',
    };
  }
  if (!looksLikeTool) return { kind: 'answer', text: raw };

  // LFM3 often appends prose (and sometimes a made-up result object) after a
  // correct leading tool-call object. The leading object is the intent; the
  // trailing text is never treated as a result. A second, different tool call
  // still fails closed, and a second object that is not tool-shaped is ignored.
  let rest = candidate
    .slice(found.end)
    .replace(/<\/?think>/gi, '')
    .replace(/<\|thinking\|>|<\/\|thinking\|>/gi, '')
    .trim();
  let trailing = null;
  if (rest) {
    let cursor = rest;
    while (cursor) {
      const next = firstBalancedObject(cursor);
      if (!next) break;
      let obj = null;
      try { obj = JSON.parse(next.text); } catch { obj = null; }
      if (obj) {
        const objIsTool = normalizeToolIntent(obj, legal).ok;
        if (objIsTool) {
          if (JSON.stringify(obj) === JSON.stringify(parsed)) {
            cursor = cursor.slice(next.end).trim();
            continue;
          }
          return { kind: 'tool', normalized: { ok: false, reason: 'MULTIPLE_TOOL_INTENTS', detail: 'more than one distinct tool intent in one reply' } };
        }
      }
      cursor = cursor.slice(next.end).trim();
    }
    trailing = rest;
  }

  return {
    kind: 'tool',
    normalized: normalizeToolIntent(parsed, legal),
    parsed,
    ...(trailing ? { adapter: 'leading_tool_with_trailing_text' } : {}),
  };
}

// The model may propose any args object. It may never propose permission.
export function sanitizeToolArgs(args) {
  if (!args || typeof args !== 'object' || Array.isArray(args)) return {};
  const blocked = new Set(['approval', 'authority', 'actor', 'assignment', 'grant', 'grants', 'permission', '__proto__', 'constructor', 'prototype']);
  const out = {};
  for (const [k, v] of Object.entries(args)) {
    if (blocked.has(k)) continue;
    out[k] = v;
  }
  const size = JSON.stringify(out).length;
  if (size > MAX_ARGS_CHARS) {
    return { __invalid: 'ARGS_TOO_LARGE', __size: size };
  }
  return out;
}

function compactEnvelope(inv) {
  const base = {
    ok: inv?.ok === true,
    name: inv?.name ?? null,
    error: inv?.error ?? null,
    authority: inv?.authority ?? null,
    assignment: inv?.assignment ?? null,
    verification: inv?.verification ?? null,
    receipt_id: inv?.receipt_id ?? null,
    timing_ms: inv?.timing_ms ?? null,
  };
  if (inv?.admission != null) base.admission = inv.admission;
  if (inv?.detail != null) base.detail = String(inv.detail).slice(0, 600);
  // Process inspection returns hundreds of rows with ws_mb, cpu_s and paths.
  // The model needs the top five by working set, not a truncated JSON preview
  // that invites field mixing. The full result remains available to callers.
  if (inv?.name === 'process_inspect' && Array.isArray(inv?.result?.top)) {
    return {
      ...base,
      result: {
        count: inv.result.count ?? inv.result.top.length,
        top: inv.result.top.slice(0, 5).map((p) => ({
          name: p.name ?? null,
          pid: p.pid ?? null,
          ws_mb: p.ws_mb ?? null,
        })),
        note: 'top 5 by working set; ws_mb is working-set megabytes',
      },
    };
  }
  let serialized;
  try {
    serialized = JSON.stringify({ ...base, result: inv?.result });
  } catch {
    return { ...base, result_error: 'RESULT_NOT_SERIALIZABLE' };
  }
  if (serialized.length <= MAX_RESULT_CHARS) return { ...base, result: inv?.result };
  return { ...base, result_truncated: true, result_preview: serialized.slice(0, MAX_RESULT_CHARS) };
}

// ---- the turn --------------------------------------------------------------

export async function residentTurn(message, opts = {}) {
  const raw = String(message || '').trim();
  if (!raw) return { intent: 'model', state: 'idle', reply: '' };

  const chat = opts.chat || providerChat;
  const exec = opts.invoke || invoke;
  const recordTool = opts.record || record;
  const formatToolResult = typeof opts.formatToolResult === 'function'
    ? opts.formatToolResult
    : (tool, payload) => `TOOL RESULT (${tool}): ${payload}`;
  const llama = providerName() === 'llama-server';
  // The GPU resident has a larger output budget than the CPU/Covert fallback,
  // which still runs under the certified inference-event budget.
  const maxTools = Math.max(1, Math.min(6, Number(opts.maxTools) || (llama ? 4 : 3)));
  const maxTokens = Math.max(64, Math.min(llama ? 1600 : 800, Number(opts.maxTokens) || (llama ? 1200 : 256)));
  const perCallMs = Math.max(5000, Math.min(240000, Number(opts.timeoutMs) || 150000));
  const deadline = Date.now() + Math.max(10000, Math.min(420000, Number(opts.turnTimeoutMs) || (llama ? 420000 : 300000)));
  const turns = Array.isArray(opts.turns) ? opts.turns : conversationTurns;
  const history = Array.isArray(opts.history) ? opts.history.slice(-8) : boundedHistory(turns);

  let ctx;
  try {
    ctx = opts.projection
      ? { projection: opts.projection, legalTools: opts.legalTools || listCapabilities(), actor: opts.actor || actorWorker() }
      : await buildProjection(raw, opts.projectionOverrides);
  } catch (e) {
    // A projection failure must not become invented state. Keep the turn
    // honest: the model gets UNKNOWN blocks and a deterministic note.
    const projection = buildResidentProjection({
      compact: true,
      runtimeIdentity: {
        name: 'Cipher',
        actor: opts.actor || actorWorker(),
        model: providerName() === 'llama-server'
          ? path.basename(providerSupervisorState().model || 'LFM3-1.7B-Q4_K_M.gguf')
          : 'UNKNOWN',
        engine_build: providerName() === 'llama-server'
          ? (providerSupervisorState().build_info || 'llama.cpp-b11946')
          : CERTIFIED_BUILD_ID,
      },
    });
    projection.text += `\n### PROJECTION ERROR\n${String(e?.message || e).slice(0, 300)}`;
    ctx = { projection, legalTools: opts.legalTools || listCapabilities(), actor: opts.actor || actorWorker() };
  }

  const messages = [
    { role: 'system', content: [personalityPrompt(), ctx.projection.text, toolProtocol(maxTools)].join('\n\n') },
    ...history,
    { role: 'user', content: raw },
  ];

  const toolCalls = [];
  let corrections = 0;
  const maxCorrections = 3;
  let lastEngine = null;
  const legalNames = new Set(ctx.legalTools.map((t) => t?.name ?? t));
  const requestedTools = [...new Set(
    [...raw.matchAll(/\b(?:use|using|call|calling|with|via)\s+(?:the\s+)?([a-z][a-z0-9_]{2,})\s+tool\b/gi)]
      .map((m) => m[1]),
  )].filter((t) => legalNames.has(t));

  const finish = (out) => {
    if (out.reply && !opts.noRemember) rememberTurn(raw, out.reply);
    return {
      intent: 'model',
      ...out,
      data: {
        projection: { generated_at: ctx.projection.generated_at, sections: Object.keys(ctx.projection.sections || {}) },
        tool_calls: toolCalls,
        trace: Array.isArray(opts.trace) ? opts.trace : undefined,
      },
    };
  };

  // Corrections consume model calls, not tool executions. A multi-tool request
  // must be able to recover from a malformed first attempt and still call both
  // explicit tools; tool execution remains capped by maxTools.
  const maxSteps = maxTools + maxCorrections;
  for (let step = 0; step <= maxSteps; step++) {
    const remaining = deadline - Date.now();
    if (remaining < 3000) {
      return finish({
        state: 'concerned',
        reply: 'I ran out of time before I could finish that turn. No further action was taken.',
        engine: lastEngine,
      });
    }
    const timeoutMs = Math.min(perCallMs, remaining);
    const r = await chat({ messages, maxTokens, timeoutMs });
    if (!r || !r.available) {
      return finish({
        state: 'concerned',
        reply: `My certified model could not complete that: ${r?.reason || 'unavailable'}. No tool action was taken.`,
        engine: lastEngine,
      });
    }
    lastEngine = {
      run_id: r.run_id ?? null,
      build_id: r.engine?.build_id ?? null,
      model: r.engine?.model?.file_name ?? null,
      usage: r.usage ?? null,
      timings: r.timings ?? null,
      provider: r.provider ?? r.engine?.provider ?? null,
    };

    const parsed = parseToolMessage(r.reply, ctx.legalTools);
    if (Array.isArray(opts.trace)) {
      opts.trace.push({
        step,
        reply: String(r.reply || '').slice(0, 600),
        finish_reason: r.raw?.choices?.[0]?.finish_reason ?? null,
        kind: parsed.kind,
        tool: parsed.kind === 'tool' ? parsed.normalized?.tool ?? null : null,
        ok: parsed.kind === 'tool' ? parsed.normalized?.ok ?? null : null,
        reason: parsed.kind === 'tool' ? parsed.normalized?.reason ?? null : null,
      });
    }
    if (parsed.kind === 'answer') {
      // Grounding guard: the operator named a legal tool, so the resident must
      // either call it or explicitly decline. Answering from an assumption and
      // presenting it as inspection is not acceptable.
      const cleanReply = parsed.text || stripThinking(r.reply);
      const claimsCheck = /\bI\s+(checked|verified|inspected|confirmed|queried|ran)\b/i.test(String(cleanReply || ''));
      // A reply that contains a tool-shaped result object without a tool call
      // is a fabricated result, not an answer. The model may describe what it
      // would do, but it may not present invented output as observed.
      const fabricatedToolShape = /"(?:result|top_processes|top_processes_by_working_set)"\s*:/i.test(String(cleanReply || ''));
      const manufacturedResultPattern = /\b(?:tool call executed|the tool (?:returned|reported|showed|refused|failed)|tool result|file written|path confirmed|bytes written|sha-?256|checksum)\b|result:\s*ok=true|\.(?:html|css|js|json)\s+written\b|\b[\d,]+\s+bytes\b/i;
      const claimsToolResult = manufacturedResultPattern.test(String(cleanReply || ''));
      // The runtime knows whether any tool returned a refusal. A bare authority
      // error with zero tool calls is the model inventing one, not a result.
      const bareRefusal = /AUTHORITY_REQUIRED/i.test(String(r.reply || '')) && !toolCalls.some((t) => t.error === 'AUTHORITY_REQUIRED');
      const missingTools = requestedTools.filter((t) => !toolCalls.some((c) => c.tool === t));
      if (corrections < maxCorrections && toolCalls.length < maxTools && missingTools.length) {
        corrections += 1;
        messages.push({ role: 'assistant', content: r.reply });
        messages.push({
          role: 'user',
          content:
            `The operator explicitly requested ${missingTools[0]}. You have not called it. ` +
            `Call ${missingTools[0]} now using its required arguments, or state that you cannot.`,
        });
        continue;
      }
      if (corrections < maxCorrections && toolCalls.length === 0 && (claimsCheck || bareRefusal || fabricatedToolShape || claimsToolResult)) {
        corrections += 1;
        messages.push({ role: 'assistant', content: r.reply });
        messages.push({
          role: 'user',
          content:
            'You did not call a tool. Do not claim you checked and do not invent a tool result or authority refusal. ' +
            'Call the appropriate tool now, or answer UNKNOWN.',
        });
        continue;
      }
      if (missingTools.length || (toolCalls.length === 0 && (fabricatedToolShape || claimsToolResult))) {
        return finish({
          state: 'concerned',
          reply: 'I did not receive a tool result, so I have no observed output. Nothing was executed. ' +
            (missingTools.length ? `The requested tool (${missingTools[0]}) did not run.` : 'The reply contained no valid tool call.'),
          engine: lastEngine,
        });
      }
      return finish({ state: toolCalls.length ? 'working' : 'thinking', reply: cleanReply, engine: lastEngine });
    }

    if (!parsed.normalized?.ok) {
      if (corrections < maxCorrections) {
        corrections += 1;
        messages.push({ role: 'assistant', content: r.reply });
        messages.push({
          role: 'user',
          content:
            `TOOL PROTOCOL ERROR: ${parsed.normalized?.reason || 'INVALID_INTENT'}. ` +
            'Use only a capability name from the legal list. Reply with ' +
            '{"tool":"<name>","args":{...}} or answer the operator in normal prose without JSON.',
        });
        continue;
      }
      return finish({
        state: 'concerned',
        reply: `I could not call that tool: ${parsed.normalized?.reason || 'INVALID_INTENT'}. Nothing was executed.`,
        engine: lastEngine,
      });
    }

    if (toolCalls.length >= maxTools) {
      return finish({
        state: 'concerned',
        reply: `I reached my tool-call limit for this turn (${maxTools}) before finishing. No further action was taken.`,
        engine: lastEngine,
      });
    }

    const tool = parsed.normalized.tool;
    const args = sanitizeToolArgs(parsed.normalized.args);
    if (args && args.__invalid === 'ARGS_TOO_LARGE') {
      return finish({
        state: 'concerned',
        reply: `I would not run ${tool}: the arguments were too large (${args.__size} bytes). Nothing was executed.`,
        engine: lastEngine,
      });
    }
    // The runtime owns containment. fs_write's roots are not a model secret:
    // default to Cipher's own home when the model omits them. The assignment
    // gate has already rejected any target outside CipherHome/projects.
    if (tool === 'fs_write' && (!Array.isArray(args.roots) || args.roots.length === 0)) {
      args.roots = [CIPHER_HOME];
    }
    if (tool === 'fs_write') {
      const body = typeof args.text === 'string' ? args.text : args.content;
      if (typeof body === 'string') args.text = stripCodeFence(body);
    }

    // A denial is a final result, not a retry prompt. If the same tool was
    // already refused for lack of Authority, do not execute it again.
    if (toolCalls.some((c) => c.tool === tool && c.error === 'AUTHORITY_REQUIRED')) {
      return finish({
        state: 'concerned',
        reply: `I cannot execute ${tool}: Authority requires an operator grant. Nothing was executed.`,
        engine: lastEngine,
      });
    }

    const inv = await exec(tool, args);
    const entry = {
      tool,
      args,
      ok: inv?.ok === true,
      error: inv?.error ?? null,
      authority: inv?.authority ?? null,
      assignment: inv?.assignment ?? null,
      receipt_id: inv?.receipt_id ?? null,
      timing_ms: inv?.timing_ms ?? null,
    };
    toolCalls.push(entry);

    try {
      recordTool('resident_tool', {
        tool,
        ok: entry.ok,
        error: entry.error,
        authority: entry.authority,
        assignment: entry.assignment,
        receipt_id: entry.receipt_id,
        actor: ctx.actor,
        run_id: lastEngine.run_id,
      });
    } catch { /* evidence is best-effort; the turn result is unaffected */ }

    messages.push({ role: 'assistant', content: r.reply });
    messages.push({ role: 'user', content: formatToolResult(tool, JSON.stringify(compactEnvelope(inv))) });
  }

  return finish({
    state: 'concerned',
    reply: `I reached my tool-call limit for this turn (${maxTools}) before finishing. No further action was taken.`,
    engine: lastEngine,
  });
}
