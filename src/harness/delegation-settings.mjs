// DELEGATION MODE SETTINGS - the Advisor shape, durably.
//
// MiniMax Code's Advisor has five controls: a global switch, a default advisor
// model, a per-conversation override (including None), the advisor's own effort
// and context, and "Reviews & timeout" (when the main model asks / regular
// reviews, plus a consultation timeout that SKIPS the consultation so the main
// model can continue).
//
// This module is the durable half of that: one file under CipherHome/state,
// read at CALL time, never captured at import.
//
// TWO THINGS THIS MODULE DOES NOT PRETEND:
//   1. Cipher keeps ONE durable conversation log (src/session.mjs). The
//      per-conversation override is therefore keyed by a SCOPE, and today only
//      the 'main' scope exists. The key generalises when Cipher gains more
//      conversations; it does not invent conversations that do not exist.
//   2. Effort and context are reported NOT_SET when nobody configured them.
//      They are never defaulted from the main model.
//
// Precedence, highest first: an explicit ctx value (tests and callers), then an
// explicit environment variable, then the durable setting, then the default.

import fs from 'node:fs';
import path from 'node:path';
import { homePath } from '../home.mjs';

export const DELEGATION_SETTINGS_SCHEMA = 'cipher-delegation-settings/1';
export const DELEGATION_STATE_SCHEMA = 'cipher-delegation-state/1';
export const REVIEW_MODES = Object.freeze(['when_asked', 'regular']);
export const DEFAULT_REVIEW_MODE = 'regular';
// MiniMax Code's own figure: five minutes per consultation, then skip.
export const DEFAULT_CONSULTATION_TIMEOUT_MS = 300000;
export const MIN_TIMEOUT_MS = 1000;
export const MAX_TIMEOUT_MS = 3600000;
export const DEFAULT_SCOPE = 'main';

// What the operator is told the moment the switch goes on.
export const DELEGATION_NOTICE = 'Every consultation sends the WHOLE conversation - including tool results - to the advisor model. When that model is a hosted provider, the content goes to that provider.';

const FILE = () => homePath('state', 'delegation.json');

function text(value) {
  if (value === null || value === undefined) return null;
  const trimmed = String(value).trim();
  return trimmed ? trimmed : null;
}

function bool(value, fallback) {
  if (value === true || value === false) return value;
  if (typeof value === 'string') {
    const t = value.trim().toLowerCase();
    if (t === 'on' || t === 'true' || t === 'yes' || t === '1') return true;
    if (t === 'off' || t === 'false' || t === 'no' || t === '0') return false;
  }
  return fallback;
}

function timeoutMs(value, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return fallback;
  return Math.min(MAX_TIMEOUT_MS, Math.max(MIN_TIMEOUT_MS, Math.floor(n)));
}

function normalizeConversation(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  let advisor = 'default';
  const rawAdvisor = src.advisor;
  if (rawAdvisor === 'none' || rawAdvisor === null) {
    advisor = 'none';
  } else if (typeof rawAdvisor === 'string') {
    const t = rawAdvisor.trim();
    advisor = (!t || t === 'default') ? 'default' : t;
  } else if (rawAdvisor && typeof rawAdvisor === 'object') {
    const slot = text(rawAdvisor.slot);
    const model = text(rawAdvisor.model);
    advisor = (slot || model) ? { slot, model } : 'default';
  }
  return { advisor, effort: text(src.effort), context: text(src.context) };
}

export function normalizeSettings(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const global = src.global && typeof src.global === 'object' ? src.global : {};
  const conversations = {};
  const rawConversations = src.conversations && typeof src.conversations === 'object' ? src.conversations : {};
  for (const [scope, value] of Object.entries(rawConversations)) {
    const key = text(scope);
    if (key) conversations[key] = normalizeConversation(value);
  }
  return {
    schema: DELEGATION_SETTINGS_SCHEMA,
    global: {
      enabled: bool(global.enabled, false),
      default_slot: text(global.default_slot),
      default_model: text(global.default_model),
    },
    review_mode: REVIEW_MODES.includes(src.review_mode) ? src.review_mode : DEFAULT_REVIEW_MODE,
    timeout_ms: timeoutMs(src.timeout_ms, DEFAULT_CONSULTATION_TIMEOUT_MS),
    conversations,
  };
}

export function readSettings({ file = null } = {}) {
  try {
    return normalizeSettings(JSON.parse(fs.readFileSync(file || FILE(), 'utf8')));
  } catch {
    // No file, or a file that cannot be parsed: the defaults, never a guess.
    return normalizeSettings(null);
  }
}

// A write that fails leaves the previous file; the value returned is what the
// next read will actually see, so a failed write can never be reported as a
// setting that took effect.
export function writeSettings(patch = {}, { file = null } = {}) {
  const target = file || FILE();
  const current = readSettings({ file: target });
  const next = normalizeSettings({
    ...current,
    ...patch,
    global: { ...current.global, ...(patch.global && typeof patch.global === 'object' ? patch.global : {}) },
    conversations: { ...current.conversations, ...(patch.conversations && typeof patch.conversations === 'object' ? patch.conversations : {}) },
  });
  try {
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, JSON.stringify({ ...next, at: new Date().toISOString() }, null, 2), 'utf8');
  } catch { /* the read below reports the truth either way */ }
  return readSettings({ file: target });
}

function normalizeMode(raw) {
  const mode = String(raw).trim().toUpperCase();
  if (mode === 'D0' || mode === 'OFF' || mode === '0') return 'OFF';
  if (mode === 'D1' || mode === 'ASK' || mode === '1') return 'ASK';
  // An unknown mode is kept verbatim so the turn refuses it BY NAME.
  return mode;
}

export function resolveDelegation({ ctx = {}, env = process.env, file = null, scope = null } = {}) {
  const settings = readSettings({ file });
  const scopeKey = text(scope ?? ctx.conversation ?? ctx.delegationScope) || DEFAULT_SCOPE;
  const conversation = settings.conversations[scopeKey] || null;

  const ctxMode = text(ctx.delegationMode);
  const envMode = text(env && env.CIPHER_DELEGATION_MODE);
  const explicit = ctxMode || envMode;

  let mode;
  let source;
  if (explicit) {
    mode = normalizeMode(explicit);
    source = ctxMode ? 'ctx' : 'env';
  } else if (settings.global.enabled) {
    mode = 'ASK';
    source = 'settings';
  } else {
    mode = 'OFF';
    source = 'default';
  }

  // A per-conversation None turns the advisor off for that scope. It does not
  // override an explicit ctx/env mode: those are deliberate overrides.
  let scopeOverride = null;
  if (!explicit && conversation && conversation.advisor === 'none') {
    mode = 'OFF';
    scopeOverride = 'none';
  }

  const target = conversation && conversation.advisor && typeof conversation.advisor === 'object'
    ? conversation.advisor
    : null;

  const slot = text(ctx.delegationSlot) || text(env && env.CIPHER_DELEGATION_SLOT)
    || (target && target.slot) || settings.global.default_slot || null;
  const model = text(ctx.delegationModel) || text(env && env.CIPHER_DELEGATION_MODEL)
    || (target && target.model) || settings.global.default_model || null;
  const effort = text(ctx.delegationEffort) || text(env && env.CIPHER_DELEGATION_EFFORT)
    || (conversation && conversation.effort) || null;
  const context = text(ctx.delegationContext) || text(env && env.CIPHER_DELEGATION_CONTEXT)
    || (conversation && conversation.context) || null;

  return {
    schema: 'cipher-delegation-resolved/1',
    mode,
    source,
    scope: scopeKey,
    scope_override: scopeOverride,
    review_mode: settings.review_mode,
    timeout_ms: settings.timeout_ms,
    slot,
    model,
    effort,
    context,
    settings,
  };
}

// What a route and the terminal client show. No credential ever appears here:
// a slot is named, a key never is.
export function delegationState({ env = process.env, file = null } = {}) {
  const resolved = resolveDelegation({ env, file });
  return {
    schema: DELEGATION_STATE_SCHEMA,
    enabled: resolved.mode === 'ASK',
    mode: resolved.mode,
    source: resolved.source,
    scope: resolved.scope,
    scope_override: resolved.scope_override,
    review_mode: resolved.review_mode,
    timeout_ms: resolved.timeout_ms,
    default_slot: resolved.settings.global.default_slot,
    default_model: resolved.settings.global.default_model,
    effort: resolved.effort,
    context: resolved.context,
    conversations: resolved.settings.conversations,
    notice: DELEGATION_NOTICE,
  };
}
