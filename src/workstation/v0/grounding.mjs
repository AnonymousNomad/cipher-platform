import path from 'node:path';
import { status as gitStatus } from './git.mjs';

// Workstation-Grounded Truth Law (Stage 4 addendum) — the deterministic half.
//
//   Cipher's physical laptop is his operational root of truth. The resident
//   model's memory, conversation context, prior summaries and internal
//   reasoning are NOT authoritative when live workstation evidence can answer
//   the question.
//
// Precedence (fixed): live observation > live repo/runtime state > Worker Mesh
// ownership > Authority/Admission > accepted evidence > durable memory >
// conversation context > model inference.
//
// This module provides the primitives the rest of the system MUST use; the
// model is never asked to remember to do this (deterministic preflight, not
// prompt hygiene). Memory may say what to INSPECT; it never overrides what
// the workstation currently proves. There is no averaging: a stale remembered
// value is reported as stale, and the live value is used, full stop.

export const FRESHNESS = ['CURRENT', 'STALE', 'UNKNOWN', 'UNAVAILABLE', 'DEGRADED'];

// Reconcile a remembered/claimed value against a fresh live observation.
// The live value wins outright; the remembered value is classified, never
// blended.
export function reconcile({ memoryValue, live, source = 'live probe' } = {}) {
  const liveKnown = live !== null && live !== undefined;
  const same = liveKnown && String(memoryValue) === String(live);
  return {
    current: liveKnown ? live : 'UNKNOWN',
    memory_status: !liveKnown ? 'UNVERIFIED' : same ? 'CONFIRMED' : 'SUPERSEDED',
    memory_value: memoryValue ?? null,
    source,
    checked_at: new Date().toISOString(),
    note: !liveKnown
      ? 'fresh probe produced no value; memory is UNVERIFIED, not confirmed'
      : same
        ? 'memory agrees with live observation'
        : `memory is stale/superseded by ${source}; the live value is used without averaging`,
  };
}

// Last-known-with-age for a failed fresh probe (W6): the cached value may be
// SPOKEN about, but always labelled — never presented as current.
export function lastKnown({ value, observedAt, source = 'cached observation' } = {}) {
  const ageMs = observedAt ? Date.now() - Date.parse(observedAt) : null;
  return {
    current: 'UNKNOWN',
    reason: 'fresh probe failed',
    last_known: value ?? null,
    last_observed_at: observedAt ?? null,
    age_ms: ageMs,
    source,
    note: 'last known value only; not current until a fresh probe succeeds',
  };
}

// Material-action preflight for repo mutations (W2): refresh the repo state
// LIVE and attach the live assignment verdict. Returned values — not memory —
// are what the mutation plan must be reconciled against.
export async function repoPreflight({ repo, actor = null, assignmentDecision = null } = {}) {
  const g = await gitStatus({ repo });
  const state = g?.ok
    ? {
        availability: 'CURRENT',
        repo: path.resolve(String(repo)),
        branch: g.branch,
        head: g.head,
        dirty: g.dirty,
        changes: g.changes ?? null,
        remote: g.remote ?? null,
        checked_at: new Date().toISOString(),
      }
    : {
        availability: 'UNAVAILABLE',
        repo: path.resolve(String(repo)),
        error: g?.error || 'git status failed',
        checked_at: new Date().toISOString(),
      };
  return {
    ...state,
    assignment: assignmentDecision
      ? { decision: assignmentDecision.decision, owner: assignmentDecision.live_owner ?? null, status: assignmentDecision.assignment_status ?? null }
      : null,
    actor,
  };
}

// Post-action verification for git mutations (W7): the command returning 0 is
// NOT proof. Ask the repository what actually happened.
export async function verifyGitMutation({ repo, beforeHead = null, expectedChange = true } = {}) {
  const g = await gitStatus({ repo });
  if (!g?.ok) {
    return { verified: false, verdict: 'NOT_VERIFIED', reason: 'post-action git status failed', checked_at: new Date().toISOString() };
  }
  const headChanged = beforeHead != null && g.head !== beforeHead;
  const verified = expectedChange ? headChanged : true;
  return {
    verified,
    verdict: verified ? 'VERIFIED' : 'NOT_VERIFIED',
    head: g.head,
    previous_head: beforeHead,
    head_changed: headChanged,
    dirty: g.dirty,
    note: verified
      ? 'workstation confirms the intended state change'
      : 'command reported success but the intended state change is NOT_VERIFIED against the repository',
    checked_at: new Date().toISOString(),
  };
}

// Worker-report reconciliation (W9): another worker's claim is a CLAIM until
// the repository/evidence layer agrees. Flag mismatches; never accept.
export async function reconcileWorkerReport({ claimedSha, claimedTests = null, repo } = {}) {
  const g = await gitStatus({ repo });
  const liveHead = g?.ok ? g.head : null;
  const claimed = String(claimedSha || '').trim().toLowerCase();
  const match = !!liveHead && !!claimed && (liveHead.startsWith(claimed.slice(0, 12)) || claimed.startsWith(liveHead.slice(0, 12)));
  return {
    verdict: match ? 'CONFIRMED' : liveHead ? 'MISMATCH' : 'UNVERIFIABLE',
    claimed_sha: claimed || null,
    live_head: liveHead,
    claimed_tests: claimedTests ?? null,
    note: match
      ? 'report matches live repository state'
      : liveHead
        ? 'report does NOT match live repository state; flagged, not accepted'
        : 'repository state unavailable; report unverifiable',
    checked_at: new Date().toISOString(),
  };
}
