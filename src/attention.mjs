// ATTENTION GOVERNOR — deterministic policy layer between workstation events
// and operator interruption (pre-RC addendum Capability B).
//
// Law: the model may formulate a message AFTER policy decides whether/how it
// may reach the operator. It never decides interruption priority from scratch
// per event. Same inputs => same classification (pure function; all context
// injected; no clock reads inside classify()).
//
// Policy ladder (most → least intrusive):
//   IGNORE           drop entirely (duplicates, muted classes)
//   RECORD_ONLY      journal/evidence only, no surface
//   BADGE            droid badge counter, no toast
//   TOAST            transient toast
//   SPEAK_WHEN_IDLE  speak when operator is idle; badge while active
//   INTERRUPT        surface now regardless of activity (not over lock)
//   URGENT           surface now, over lock too (security/data-loss class)

export const LEVELS = ['IGNORE', 'RECORD_ONLY', 'BADGE', 'TOAST', 'SPEAK_WHEN_IDLE', 'INTERRUPT', 'URGENT'];

// Base severity per event type (overridable per-event via event.severity).
const BASE = {
  security_warning: 'URGENT',
  disk_failure: 'URGENT',
  disk_health_degraded: 'URGENT',
  resource_warning: 'URGENT',
  mission_checkpoint: 'SPEAK_WHEN_IDLE',
  worker_result: 'SPEAK_WHEN_IDLE',
  build_failure: 'INTERRUPT',
  test_failure: 'TOAST',
  build_passed: 'RECORD_ONLY',
  test_passed: 'RECORD_ONLY',
  dialog_appeared: 'TOAST',
  app_switch: 'RECORD_ONLY',
  download_complete: 'BADGE',
  windows_update: 'TOAST',
  device_event: 'BADGE',
  user_marked_important: 'INTERRUPT',
  notify: 'TOAST',
  unknown: 'BADGE',
};

const ORDER = Object.fromEntries(LEVELS.map((l, i) => [l, i]));

function clamp(level) {
  return ORDER[level] === undefined ? 'BADGE' : level;
}

/**
 * Classify one event. Pure: every environmental fact arrives via ctx.
 * ctx: {
 *   operator_active: bool      (recent keyboard/mouse activity)
 *   idle_seconds: number
 *   fullscreen: bool
 *   locked: bool
 *   foreground_app: string
 *   mission_relevant: bool
 *   already_reported: bool     (governor's dedupe memory says we surfaced it)
 *   muted: bool                (operator muted Cipher's interruptions)
 * }
 * event: { type, severity?, confidence?, deadline_s?, data_loss_risk? }
 */
export function classify(event, ctx = {}) {
  const {
    operator_active = false, idle_seconds = 0, fullscreen = false, locked = false,
    mission_relevant = false, already_reported = false, muted = false,
  } = ctx;
  const type = event?.type || 'unknown';
  const severity = event?.severity || BASE[type] || BASE.unknown;

  // 1 — duplicates never re-interrupt.
  if (already_reported) return clamp('IGNORE');

  // 2 — operator mute downgrades everything below URGENT to RECORD_ONLY.
  //     URGENT (security / data loss) still surfaces: safety over mute.
  if (muted) {
    return clamp(severity === 'URGENT' ? 'URGENT' : 'RECORD_ONLY');
  }

  // 3 — locked workstation: never speak/toast over the lock screen except
  //     URGENT (visible on return, badge only while locked).
  if (locked) {
    return clamp(severity === 'URGENT' ? 'URGENT' : 'RECORD_ONLY');
  }

  // 4 — fullscreen: downgrade non-urgent interruptions one step.
  let level = clamp(severity);
  if (fullscreen && ORDER[level] < ORDER.URGENT) {
    level = LEVELS[Math.max(0, ORDER[level] - 1)];
  }

  // 5 — SPEAK_WHEN_IDLE resolves by activity: idle → speak, active → badge.
  if (level === 'SPEAK_WHEN_IDLE') {
    if (operator_active || idle_seconds < 90) return clamp('BADGE');
    return clamp('SPEAK_WHEN_IDLE');
  }

  // 6 — mission relevance raises a RECORD_ONLY/BADGE one step (visibility
  //     without interruption), never above INTERRUPT by this rule alone.
  if (mission_relevant && ORDER[level] < ORDER.TOAST) {
    level = LEVELS[Math.min(ORDER[level] + 1, ORDER.INTERRUPT)];
  }

  // 7 — deadlines: anything with a hard deadline and a TOAST-or-better
  //     classification becomes at least INTERRUPT.
  if (typeof event?.deadline_s === 'number' && event.deadline_s <= 300 && ORDER[level] < ORDER.INTERRUPT) {
    level = 'INTERRUPT';
  }

  return clamp(level);
}

/**
 * Dedupe memory: returns true the first time a key is seen within the TTL,
 * false afterwards. Deterministic given the same call sequence.
 */
export function createGovernor({ ttl_ms = 5 * 60 * 1000 } = {}) {
  const seen = new Map(); // key -> first seen ms
  return {
    /** Classify with dedupe applied. `now_ms` injectable for tests. */
    route(event, ctx = {}, now_ms = Date.now()) {
      const key = event?.dedupe_key || `${event?.type || 'unknown'}:${event?.ref || ''}`;
      const prior = seen.get(key);
      const already_reported =
        prior !== undefined && now_ms - prior < ttl_ms;
      if (prior === undefined) seen.set(key, now_ms);
      // prune
      for (const [k, t] of seen) if (now_ms - t > ttl_ms) seen.delete(k);
      return { key, already_reported, policy: classify(event, { ...ctx, already_reported }) };
    },
    reset() { seen.clear(); },
  };
}
