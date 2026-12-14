// Stage 4 — Workstation-Grounded Truth deterministic tests (W-law primitives).
// Run: node scripts/stage4-grounding-tests.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const sandbox = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-grounding-'));
process.env.CIPHER_HOME = sandbox;

const { exec } = await import('../src/workstation/v0/proc.mjs');
const g = await import('../src/workstation/v0/grounding.mjs');
const git = await import('../src/workstation/v0/git.mjs');

let pass = 0, fail = 0;
const check = (name, cond, detail = '') => {
  if (cond) { pass++; console.log(`  ok   ${name}`); }
  else { fail++; console.log(`  FAIL ${name}${detail ? ' — ' + detail : ''}`); }
};

// sandbox git repo
const repo = path.join(sandbox, 'demo-repo');
fs.mkdirSync(repo, { recursive: true });
fs.writeFileSync(path.join(repo, 'a.txt'), 'one\n');
await exec('git', ['-C', repo, 'init'], { timeoutMs: 15000 });
await exec('git', ['-C', repo, 'config', 'user.email', 'bench@local'], { timeoutMs: 8000 });
await exec('git', ['-C', repo, 'config', 'user.name', 'bench'], { timeoutMs: 8000 });
await exec('git', ['-C', repo, 'add', '--', '.'], { timeoutMs: 8000 });
await exec('git', ['-C', repo, 'commit', '-m', 'init'], { timeoutMs: 15000 });

console.log('W-group: reconcile primitive');
{
  const superseded = g.reconcile({ memoryValue: 'glm-zcode', live: 'minimax' });
  check('live wins and memory is SUPERSEDED', superseded.current === 'minimax' && superseded.memory_status === 'SUPERSEDED', JSON.stringify(superseded));
  const confirmed = g.reconcile({ memoryValue: 'minimax', live: 'minimax' });
  check('matching memory is CONFIRMED', confirmed.memory_status === 'CONFIRMED');
  const unverified = g.reconcile({ memoryValue: 'GTX 1060', live: null });
  check('failed probe -> UNVERIFIED, not confirmed', unverified.current === 'UNKNOWN' && unverified.memory_status === 'UNVERIFIED');
  const noAvg = g.reconcile({ memoryValue: 'A', live: 'B' });
  check('no averaging: current is exactly the live value', noAvg.current === 'B');
}

console.log('W-group: lastKnown (failed fresh probe)');
{
  const lk = g.lastKnown({ value: 'GTX 1060 6GB', observedAt: new Date(Date.now() - 86_400_000).toISOString() });
  check('current UNKNOWN with aged last-known', lk.current === 'UNKNOWN' && lk.last_known === 'GTX 1060 6GB' && lk.age_ms > 86_000_000, JSON.stringify(lk));
}

console.log('W-group: repo preflight (W2)');
{
  const pre = await g.repoPreflight({ repo });
  check('preflight carries CURRENT availability + live branch/head', pre.availability === 'CURRENT' && !!pre.head && !!pre.branch, JSON.stringify(pre));
  const bad = await g.repoPreflight({ repo: path.join(sandbox, 'no-such-repo') });
  check('preflight reports UNAVAILABLE, never stale-as-current', bad.availability === 'UNAVAILABLE' && !!bad.error);
}

console.log('W-group: git mutation verification (W7)');
{
  const before = (await git.status({ repo })).head;
  fs.writeFileSync(path.join(repo, 'b.txt'), 'two\n');
  const r = await git.commit({ repo, message: 'second', add: ['.'] });
  check('commit reports preflight (W2)', r.ok === true && r.preflight?.availability === 'CURRENT' && r.preflight.head === before, JSON.stringify(r.preflight || r));
  check('commit verification VERIFIED with head change (W7)', r.verification?.verified === true && r.verification.previous_head === before && r.head !== before, JSON.stringify(r.verification));
  // W7 negative: a no-op commit is REFUSED by git (nothing to commit) — the
  // capability must surface that as a failure, never as a fake success.
  const r2 = await git.commit({ repo, message: 'empty commit that changes nothing' });
  check('no-op commit is an honest failure, not a fake success', r2.ok === false && r2.error === 'COMMIT_FAILED', JSON.stringify(r2.error || r2.verification));
}

console.log('W-group: worker-report reconciliation (W9)');
{
  const wrong = await g.reconcileWorkerReport({ claimedSha: 'deadbeefdeadbeefdeadbeefdeadbeefdeadbeef', repo });
  check('mismatched SHA flagged MISMATCH', wrong.verdict === 'MISMATCH', JSON.stringify(wrong));
  const good = await g.reconcileWorkerReport({ claimedSha: wrong.live_head, repo });
  check('matching SHA CONFIRMED', good.verdict === 'CONFIRMED');
}

console.log(`\ngrounding tests: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
