// THE ADAPTER BETWEEN THE RESIDENT'S MESSAGES AND THE COMPACTION UNIT.
//
// The unit protects four things by KIND: the prefix, the latest tool rounds,
// every error result and control states. The resident's messages carry no kinds,
// so this adapter derives them - conservatively.
//
// CONSERVATIVE MEANS: anything this cannot classify with certainty becomes a
// plain message, and a plain message is never archived. A wrong guess here
// evicts the round the model is reasoning about, so the adapter refuses to guess.
//
// The shapes it reads are the resident's own, measured in src/resident.mjs:
//   - message 0 is the system prompt                       -> prefix
//   - an assistant message carrying <tool_call> / JSON     -> tool_call
//   - a user message starting with "TOOL RESULT (tool): "  -> tool output, or an
//     error result when its payload parses and says ok:false
//   - an injected state block (PROJECT STATE, MEMORY, CAPABILITIES, LIVE STATE,
//     WORKSPACE, MACHINE) or a compaction backstop         -> control
//   - everything else                                      -> message

import fs from 'node:fs';
import path from 'node:path';
import { homePath } from '../home.mjs';
import { readJson, readJsonl } from '../store.mjs';
import {
  compactStage1WithinLock,
  isProtectedItem,
  isToolCallText,
  protectedRounds,
  validateToolPairingChange,
  withCompactionLock,
  PROTECTED_TOOL_ROUNDS,
} from './compaction.mjs';

export const ADAPTER_SCHEMA = 'cipher-harness-compaction-adapter/1';
export const COMPACTION_BACKSTOP_MARKER = 'COMPACTION BACKSTOP (host-written; verbatim; not model recall)';

const TOOL_RESULT_PREFIX = 'TOOL RESULT (';
const CONTROL_PATTERN = /PROJECT STATE|MEMORY|CAPABILITIES|LIVE STATE|WORKSPACE|MACHINE|COMPACTION BACKSTOP/;

/** Derive the compaction items from the resident's messages. */
export function toItems(messages = []) {
  const items = [];
  let toolRound = 0;
  for (let index = 0; index < messages.length; index += 1) {
    const message = messages[index];
    const text = String(message?.content ?? '');
    const id = 'message-' + index;
    if (index === 0 && message?.role === 'system') {
      items.push({ id, kind: 'prefix', text, round: null, index });
      continue;
    }
    if (message?.role === 'user' && text.startsWith(TOOL_RESULT_PREFIX)) {
      toolRound += 1;
      const separator = text.indexOf('): ');
      const payload = separator === -1 ? '' : text.slice(separator + 3);
      let isError = false;
      try {
        const parsed = JSON.parse(payload);
        isError = parsed && parsed.ok === false;
      } catch { isError = false; }
      items.push({
        id: 'tool-result-' + toolRound,
        kind: isError ? 'error' : 'tool_output',
        text,
        round: toolRound,
        index,
      });
      continue;
    }
    if (message?.role === 'assistant' && isToolCallText(text)) {
      items.push({ id, kind: 'tool_call', text, round: null, index });
      continue;
    }
    if (CONTROL_PATTERN.test(text)) {
      items.push({ id, kind: 'control', text, round: null, index });
      continue;
    }
    items.push({ id, kind: 'message', text, round: null, index });
  }
  return items;
}

/**
 * The compaction protection predicate, in the resident's message indexes.
 * The fit loop uses this same set so it never trims or drops what compaction
 * protects: the prefix, every error result, control states and the latest five
 * tool rounds.
 */
export function protectedMessageIndexes(messages = [], protectedRoundCount = PROTECTED_TOOL_ROUNDS) {
  const items = toItems(messages);
  const protectedRoundSet = protectedRounds(items, protectedRoundCount);
  const indexes = new Set();
  for (const item of items) {
    if (Number.isInteger(item?.index) && isProtectedItem(item, protectedRoundSet)) indexes.add(item.index);
  }
  return indexes;
}

/* ---------------- WS-10 item 1: deterministic post-checkpoint backstops ---------------- */

/** True when a message is the host-written compaction backstop block. */
export function isCompactionBackstopMessage(message) {
  return String(message?.content ?? '').trimStart().startsWith(COMPACTION_BACKSTOP_MARKER);
}

function normalizeArchivePaths(archivePaths = []) {
  const list = Array.isArray(archivePaths) ? archivePaths : [];
  return list.map((entry) => {
    if (typeof entry === 'string') return { path: entry };
    if (!entry || typeof entry !== 'object') return null;
    return {
      id: entry.id ?? null,
      round: entry.round ?? null,
      path: entry.path ?? null,
      bytes: Number.isFinite(entry.bytes) ? entry.bytes : null,
    };
  }).filter((entry) => entry && entry.path);
}

function latestTypedUserRequestFromMessages(messages = []) {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index];
    if (message?.role !== 'user') continue;
    const text = String(message?.content ?? '');
    if (text.startsWith(TOOL_RESULT_PREFIX)) continue;
    if (isCompactionBackstopMessage(message)) continue;
    if (/^PROJECT STATE|MEMORY|CAPABILITIES|LIVE STATE|WORKSPACE|MACHINE/.test(text)) continue;
    if (/^OPERATOR STEER: /.test(text)) return text.slice('OPERATOR STEER: '.length);
    return text;
  }
  return null;
}

function readActiveGoals(limit = 10) {
  try {
    const rows = readJsonl(homePath('state', 'goals.jsonl'), 200);
    const byId = new Map();
    for (const row of rows) if (row && typeof row.id === 'string') byId.set(row.id, row);
    const terminal = new Set(['done', 'stopped', 'failed', 'cancelled']);
    return [...byId.values()]
      .filter((goal) => !terminal.has(String(goal.status)))
      .sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')))
      .slice(0, limit)
      .map((goal) => ({
        id: goal.id,
        status: String(goal.status || 'UNKNOWN'),
        title: goal.title ? String(goal.title) : '',
        objective: goal.objective ? String(goal.objective) : '',
        workspace: goal.workspace ? String(goal.workspace) : null,
      }));
  } catch { return []; }
}

function readOpenTodos(limit = 10) {
  try {
    const rows = readJson(homePath('tasks', 'tasks.json'), []);
    return (Array.isArray(rows) ? rows : [])
      .filter((task) => task && task.status === 'open')
      .slice(0, limit)
      .map((task) => ({
        id: task.id ?? null,
        owner: task.owner ?? null,
        kind: task.kind ?? null,
        text: String(task.text ?? ''),
        due: task.due ?? null,
      }));
  } catch { return []; }
}

function readInFlightSubagents(limit = 10) {
  try {
    const dir = homePath('state', 'subagents', 'tasks');
    const files = fs.readdirSync(dir).filter((name) => name.endsWith('.json'));
    const active = new Set(['QUEUED', 'RUNNING']);
    const out = [];
    for (const name of files) {
      try {
        const task = JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8'));
        if (!task || !active.has(String(task.status))) continue;
        out.push({
          id: task.id ?? null,
          role: task.role ?? null,
          status: String(task.status),
          objective: task.objective ? String(task.objective) : '',
        });
      } catch { /* an unreadable task file is skipped, never invented */ }
    }
    return out.slice(0, limit);
  } catch { return []; }
}

function readInFlightBackgroundTasks(limit = 10) {
  try {
    const dir = homePath('state', 'delegations');
    const files = fs.readdirSync(dir).filter((name) => /^child-.*\.json$/i.test(name));
    const active = new Set(['QUEUED', 'PENDING', 'PENDING_RESOURCE_ADMISSION', 'DISPATCHING', 'RUNNING']);
    const out = [];
    for (const name of files) {
      try {
        const task = JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8'));
        if (!task || !active.has(String(task.status))) continue;
        const specialist = task.specialist && typeof task.specialist === 'object'
          ? (task.specialist.id || task.specialist.display_name || null)
          : (task.specialist || null);
        out.push({
          id: task.id ?? null,
          status: String(task.status),
          specialist: specialist ? String(specialist) : null,
          objective: task.objective ? String(task.objective) : '',
        });
      } catch { /* an unreadable task file is skipped, never invented */ }
    }
    return out.slice(0, limit);
  } catch { return []; }
}

/**
 * Collect the host state that becomes the deterministic backstop. Nothing here
 * is produced by a model: goals/todos/subagents/delegations come from the
 * host's durable stores, the request is the operator's typed text, and the
 * archive paths are the receipts stage 1 just wrote.
 */
export function collectCompactionBackstopState({
  messages = [],
  latestUserRequest = null,
  archivePaths = [],
  goals = null,
  todos = null,
  subagents = null,
  backgroundTasks = null,
  now = () => new Date().toISOString(),
} = {}) {
  const request = latestUserRequest !== null && latestUserRequest !== undefined
    ? String(latestUserRequest)
    : latestTypedUserRequestFromMessages(messages);
  return {
    now: typeof now === 'function' ? now() : String(now || new Date().toISOString()),
    latestUserRequest: request,
    goals: Array.isArray(goals) ? goals : readActiveGoals(),
    todos: Array.isArray(todos) ? todos : readOpenTodos(),
    subagents: Array.isArray(subagents) ? subagents : readInFlightSubagents(),
    backgroundTasks: Array.isArray(backgroundTasks) ? backgroundTasks : readInFlightBackgroundTasks(),
    archivePaths: normalizeArchivePaths(archivePaths),
  };
}

/** Render the host-written, verbatim backstop message. */
export function buildCompactionBackstop(state = {}) {
  const {
    now = new Date().toISOString(),
    latestUserRequest = null,
    goals = [],
    todos = [],
    subagents = [],
    backgroundTasks = [],
    archivePaths = [],
  } = state && typeof state === 'object' ? state : {};
  const archives = normalizeArchivePaths(archivePaths);
  const lines = [];
  lines.push(COMPACTION_BACKSTOP_MARKER);
  lines.push('compaction_at: ' + String(now));
  lines.push('archive_paths (' + archives.length + '):');
  if (!archives.length) lines.push('- (none)');
  for (const a of archives) {
    lines.push('- ' + [a.path, a.bytes !== null ? a.bytes + ' bytes' : null, a.id !== null ? 'id=' + a.id : null, a.round !== null ? 'round=' + a.round : null].filter(Boolean).join(' '));
  }
  lines.push('active_goals (' + goals.length + '):');
  if (!goals.length) lines.push('- (none)');
  for (const g of goals) {
    const parts = [String(g.id ?? 'UNKNOWN'), '[' + String(g.status ?? 'UNKNOWN') + ']'];
    if (g.title) parts.push(String(g.title));
    if (g.objective) parts.push('objective: ' + String(g.objective));
    if (g.workspace) parts.push('workspace: ' + String(g.workspace));
    lines.push('- ' + parts.join(' '));
  }
  lines.push('open_todos (' + todos.length + '):');
  if (!todos.length) lines.push('- (none)');
  for (const t of todos) {
    const parts = [String(t.id ?? 'UNKNOWN'), '[' + String(t.owner ?? 'unknown') + '/' + String(t.kind ?? 'todo') + ']', String(t.text ?? '')];
    if (t.due) parts.push('due: ' + String(t.due));
    lines.push('- ' + parts.join(' '));
  }
  lines.push('in_flight_subagents (' + subagents.length + '):');
  if (!subagents.length) lines.push('- (none)');
  for (const s of subagents) {
    const parts = [String(s.id ?? 'UNKNOWN'), '[' + String(s.status ?? 'UNKNOWN') + ']'];
    if (s.role) parts.push('role: ' + String(s.role));
    if (s.objective) parts.push('objective: ' + String(s.objective));
    lines.push('- ' + parts.join(' '));
  }
  lines.push('background_tasks (' + backgroundTasks.length + '):');
  if (!backgroundTasks.length) lines.push('- (none)');
  for (const b of backgroundTasks) {
    const parts = [String(b.id ?? 'UNKNOWN'), '[' + String(b.status ?? 'UNKNOWN') + ']'];
    if (b.specialist) parts.push('specialist: ' + String(b.specialist));
    if (b.objective) parts.push('objective: ' + String(b.objective));
    lines.push('- ' + parts.join(' '));
  }
  lines.push('latest_user_request (verbatim):');
  lines.push('<<<');
  lines.push(latestUserRequest === null || latestUserRequest === undefined ? '(none)' : String(latestUserRequest));
  lines.push('>>>');
  return { role: 'user', content: lines.join('\n') };
}

/**
 * Append the host backstop AFTER the checkpoint. Any previous or forged
 * backstop block already in the transcript is removed first: the model cannot
 * edit or keep a stale copy of the host's state block.
 */
export function appendCompactionBackstop(messages = [], state = {}) {
  const list = Array.isArray(messages) ? messages : [];
  const kept = list.filter((message) => !isCompactionBackstopMessage(message));
  const block = buildCompactionBackstop(state);
  return { messages: [...kept, block], block, replaced: list.length - kept.length };
}

/* ---------------- WS-10 item 2: message-level pairing validation ---------------- */

/** Validate a proposed message-list change BEFORE it is applied. */
export function validateMessagePairingChange(beforeMessages = [], afterMessages = []) {
  return validateToolPairingChange(toItems(beforeMessages), toItems(afterMessages));
}

/** Replace a message range after validating pairing; never mutates input. */
export function replaceMessageRange(messages = [], { start, end, replacement = [] } = {}) {
  const list = Array.isArray(messages) ? messages : [];
  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end < start || end > list.length) {
    const error = new Error('COMPACTION_RANGE_INVALID');
    error.code = 'COMPACTION_RANGE_INVALID';
    throw error;
  }
  const derived = [...list.slice(0, start), ...(Array.isArray(replacement) ? replacement : []), ...list.slice(end)];
  validateMessagePairingChange(list, derived);
  return derived;
}

/** Trim message indexes after validating pairing; never mutates input. */
export function trimMessageIndexes(messages = [], indexes = []) {
  const list = Array.isArray(messages) ? messages : [];
  const remove = indexes instanceof Set ? indexes : new Set(Array.isArray(indexes) ? indexes : []);
  for (const index of remove) {
    if (!Number.isInteger(index) || index < 0 || index >= list.length) {
      const error = new Error('COMPACTION_RANGE_INVALID');
      error.code = 'COMPACTION_RANGE_INVALID';
      throw error;
    }
  }
  const derived = list.filter((_, index) => !remove.has(index));
  validateMessagePairingChange(list, derived);
  return derived;
}

/**
 * Find the tool-call message index paired with a result message, using the
 * same positional pairing as the validator. Returns null when the result has
 * no call.
 */
export function findPairedToolCallIndex(messages = [], resultIndex = -1) {
  const items = toItems(messages);
  const open = [];
  for (const item of items) {
    if (item.kind === 'tool_call') {
      open.push(item.index);
      continue;
    }
    if (item.kind === 'tool_output' || item.kind === 'error' || item.kind === 'tool_result') {
      const callIndex = open.length ? open.shift() : null;
      if (item.index === resultIndex) return callIndex;
    }
  }
  return null;
}

/**
 * Run stage 1 over the resident's messages and return the rewritten messages.
 * The caller decides whether to apply them; this function never mutates the
 * input. The whole transaction runs under the durable compaction lock, and any
 * unmatched lock blocks it before a single archive write. When the archive
 * changed the host appends the deterministic backstop block after the
 * checkpoint.
 */
export function compactResidentMessages({
  messages = [],
  archiveDir,
  thresholdBytes,
  protectedRoundCount,
  latestUserRequest = null,
  backstop = true,
  apply = null,
  compactionId = null,
  now = () => new Date().toISOString(),
} = {}) {
  if (!archiveDir) {
    return {
      schema: ADAPTER_SCHEMA,
      changed: false,
      messages,
      archived: [],
      items: toItems(messages),
      backstop_appended: false,
      backstop: null,
      model_calls: 0,
    };
  }
  return withCompactionLock({
    id: compactionId,
    now,
    run: ({ recordSummary }) => {
      fs.mkdirSync(archiveDir, { recursive: true });
      const items = toItems(messages);
      const result = compactStage1WithinLock({
        items,
        archiveDir,
        ...(thresholdBytes ? { thresholdBytes } : {}),
        ...(protectedRoundCount ? { protectedRoundCount } : {}),
        now,
      });
      const rewritten = messages.map((message) => ({ ...message }));
      for (const item of result.items) {
        if (item.archived === true && Number.isInteger(item.index)) {
          rewritten[item.index] = { ...rewritten[item.index], content: item.text };
        }
      }
      const changed = result.archived.length > 0;
      let nextMessages = rewritten;
      let block = null;
      if (changed && backstop !== false) {
        const explicit = backstop && typeof backstop === 'object' ? backstop : {};
        const state = collectCompactionBackstopState({
          messages,
          latestUserRequest: latestUserRequest !== null && latestUserRequest !== undefined ? latestUserRequest : explicit.latestUserRequest,
          archivePaths: result.archived,
          goals: explicit.goals,
          todos: explicit.todos,
          subagents: explicit.subagents,
          backgroundTasks: explicit.backgroundTasks,
          now,
        });
        const appended = appendCompactionBackstop(rewritten, state);
        nextMessages = appended.messages;
        block = appended.block;
      }
      recordSummary({
        stage: 'resident-messages',
        archived: result.archived.length,
        archived_bytes: result.archived_bytes,
        prefix_unchanged: result.prefix_unchanged,
        model_calls: 0,
        archive_paths: result.archived.map((a) => a.path),
        backstop_appended: Boolean(block),
      });
      if (typeof apply === 'function') apply(nextMessages);
      return {
        schema: ADAPTER_SCHEMA,
        changed,
        messages: nextMessages,
        archived: result.archived,
        archived_bytes: result.archived_bytes,
        prefix_unchanged: result.prefix_unchanged,
        model_calls: result.model_calls,
        items,
        backstop_appended: Boolean(block),
        backstop: block,
      };
    },
  });
}
