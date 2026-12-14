// Attention Governor acceptance battery (addendum §16).
// Deterministic: same inputs => same classification.
import { classify, createGovernor, LEVELS } from '../src/attention.mjs';

let passed = 0, failed = 0;
function check(name, cond, detail = '') {
  if (cond) { passed++; console.log('  ok  ', name); }
  else { failed++; console.log('  FAIL', name, detail); }
}
const baseCtx = { operator_active: true, idle_seconds: 0, fullscreen: false, locked: false };

console.log('Attention Governor battery');

// determinism
{
  const e = { type: 'test_failure' };
  check('same inputs produce same classification',
    JSON.stringify(classify(e, baseCtx)) === JSON.stringify(classify(e, { ...baseCtx })));
}

// the directive's cases
check('passing test while operator actively typing -> RECORD_ONLY',
  classify({ type: 'test_passed' }, baseCtx) === 'RECORD_ONLY',
  classify({ type: 'test_passed' }, baseCtx));
check('worker completion while active -> BADGE (speak only when idle)',
  classify({ type: 'worker_result' }, baseCtx) === 'BADGE',
  classify({ type: 'worker_result' }, baseCtx));
check('worker completion while idle -> SPEAK_WHEN_IDLE',
  classify({ type: 'worker_result' }, { ...baseCtx, operator_active: false, idle_seconds: 300 }) === 'SPEAK_WHEN_IDLE',
  classify({ type: 'worker_result' }, { operator_active: false, idle_seconds: 300 }));
check('disk failure threatening dirty work -> URGENT',
  classify({ type: 'disk_failure', data_loss_risk: true }, baseCtx) === 'URGENT');
check('low disk warning -> URGENT (resource/security class)',
  classify({ type: 'disk_health_degraded' }, baseCtx) === 'URGENT');
check('test failure -> TOAST (surface but not interrupt)',
  classify({ type: 'test_failure' }, baseCtx) === 'TOAST',
  classify({ type: 'test_failure' }, baseCtx));
check('security-critical event -> URGENT even while locked',
  classify({ type: 'security_warning' }, { ...baseCtx, locked: true }) === 'URGENT');
check('locked workstation suppresses toasts (RECORD_ONLY)',
  classify({ type: 'notify' }, { ...baseCtx, locked: true }) === 'RECORD_ONLY');
check('fullscreen downgrades interruption one step (TOAST->BADGE)',
  classify({ type: 'test_failure' }, { ...baseCtx, fullscreen: true }) === 'BADGE',
  classify({ type: 'test_failure' }, { ...baseCtx, fullscreen: true }));
check('fullscreen never downgrades URGENT',
  classify({ type: 'security_warning' }, { ...baseCtx, fullscreen: true }) === 'URGENT');
check('build failure interrupts',
  classify({ type: 'build_failure' }, baseCtx) === 'INTERRUPT');

// mute behavior
check('muted downgrades toasts to RECORD_ONLY',
  classify({ type: 'notify' }, { ...baseCtx, muted: true }) === 'RECORD_ONLY');
check('muted still surfaces URGENT',
  classify({ type: 'security_warning' }, { ...baseCtx, muted: true }) === 'URGENT');

// dedupe via governor
{
  const g = createGovernor({ ttl_ms: 60000 });
  const e = { type: 'notify', ref: 'same-thing' };
  const r1 = g.route(e, baseCtx, 1000);
  const r2 = g.route(e, baseCtx, 2000);
  const r3 = g.route(e, baseCtx, 70000);
  check('first delivery is not a duplicate', r1.already_reported === false && r1.policy !== 'IGNORE');
  check('duplicate within TTL -> IGNORE', r2.policy === 'IGNORE');
  check('after TTL the same ref may surface again', r3.already_reported === false && r3.policy !== 'IGNORE');
}

// hard deadline raises
check('deadline <= 300s raises BADGE to INTERRUPT',
  classify({ type: 'download_complete', deadline_s: 120 }, baseCtx) === 'INTERRUPT',
  classify({ type: 'download_complete', deadline_s: 120 }, baseCtx));

// mission relevance nudges visibility
check('mission-relevant badge raises to TOAST',
  classify({ type: 'device_event', }, { ...baseCtx, mission_relevant: true }) === 'TOAST',
  classify({ type: 'device_event' }, { ...baseCtx, mission_relevant: true }));

check('all policy levels exist', LEVELS.length === 7);

console.log(`attention-tests: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
