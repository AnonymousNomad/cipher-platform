// node --test suite for the DSH specialist route (src/delegation/dsh-adapter.mjs).
// Hermetic: no real harness is launched. spawnTask is exercised through the
// module's own child_process import only in the live-probe file, never here.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import * as dsh from '../src/delegation/dsh-adapter.mjs';
import * as route from '../src/delegation/specialist-adapter.mjs';

test('dsh: the specialist id is claimed by the dsh kind, not by opencode', () => {
  assert.equal(dsh.isDshSpecialist('ds-41'), true);
  assert.equal(dsh.isDshSpecialist('DS-41'), true, 'case-insensitive: operator writes DS-41');
  assert.equal(dsh.isDshSpecialist('glm-zcode'), false);
  assert.equal(dsh.isDshSpecialist(''), false);

  assert.equal(route.kindFor('ds-41'), 'dsh');
  // existing routes must not be stolen by the new kind
  assert.equal(route.kindFor('glm-zcode'), 'opencode');
});

test('dsh: model identity resolves to DeepSeek-V4.1-Flash on amd-token-plan2', () => {
  assert.equal(dsh.modelFor('ds-41'), 'DeepSeek-V4.1-Flash');
  assert.equal(route.modelFor('ds-41'), 'DeepSeek-V4.1-Flash');

  const p = dsh.providerFor('DeepSeek-V4.1-Flash');
  assert.ok(p, 'provider must be declared for a DSH model');
  assert.equal(p.provider, 'amd-token-plan2');
  assert.equal(p.transport, 'HTTPS');
  assert.equal(p.gateway, 'https://api.tokenlab.amd.com/v1');
  // LAW 2: the egress statement must be present and explicit, never the Claw's null
  assert.ok(String(p.note || '').toLowerCase().includes('reaches'),
    'egress note must name that the request reaches the provider');
  assert.equal(route.providerFor('DeepSeek-V4.1-Flash').provider, 'amd-token-plan2');
});

test('dsh: CLAW models never resolve to the dsh provider (provenance not blurred)', () => {
  const clawModels = Object.values(route.claw.CLAW_TIERS).map((t) => t.model).filter(Boolean);
  assert.ok(clawModels.length > 0, 'test needs at least one claw model');
  for (const m of clawModels) {
    assert.equal(dsh.providerFor(m), null, 'claw model ' + m + ' must not be claimed by dsh');
    assert.equal(route.providerFor(m), null, 'claw model ' + m + ' still resolves local (no egress)');
  }
});

// The bound session must be the HEADLESS-CREATED IDE-lane session, never the
// operator's own desktop session.
//
// WHY (MEASURED 2026-11-26 against the live DSH session store at
// C:\Users\Grey_\.dsh\storages\session_projcache\sessions\):
//   session-edd0da2c-...  (operator desktop) -> agentPreset.val = "cordis"
//       DSH REFUSES machine adoption of a session whose log records a preset:
//       "a supervisor cannot silently drive someone else's conversation under
//       a different composition". Its cwd is the operator's DSH workspace.
//   session-d4b49ff4-...  (headless IDE lane) -> agentPreset.val = null, and
//       its recorded cwd is C:\NomadicLabs\crew-mesh - the cwd the adapter
//       declares. Adoption compares the recorded cwd with the running cwd and
//       refuses a mismatch.
//
// The old pin asserted the PRESET-BEARING session, which DSH refuses. The
// binding was corrected and the pin went stale; a stale pin that forbids the
// correct behaviour is itself a defect.
const HEADLESS_IDE_SESSION = 'session-d4b49ff4-fd85-4273-b397-0ed17ef3c561';
const OPERATOR_DESKTOP_SESSION = 'session-edd0da2c-0d70-4651-870a-c5ae57d4f7d9';

test('dsh: sticky session id is bound to the specialist, not discovered', () => {
  const s = dsh.sessionFor('ds-41');
  assert.equal(s, HEADLESS_IDE_SESSION, 'the adoptable headless session is bound');
  assert.notEqual(s, OPERATOR_DESKTOP_SESSION, 'the preset-bearing desktop session must never be bound');
  assert.equal(dsh.sessionFor('nobody'), null);
  assert.equal(dsh.laneFor('ds-41'), 'C:/NomadicLabs/droid-crew/lane-deepseek-ide-v2');
  assert.equal(dsh.cwdFor('ds-41'), 'C:/NomadicLabs/crew-mesh');
  assert.equal(dsh.cwdFor('nobody'), null);
});

// The check that would have CAUGHT the stale pin: it reads the real session
// record and asserts the two rules DSH actually enforces. It is skipped when
// the store is not on this machine, so the hermetic suite stays hermetic.
test('dsh: the bound session carries NO preset and its recorded cwd matches (live store)', (t) => {
  const store = path.join(os.homedir(), '.dsh', 'storages', 'session_projcache', 'sessions');
  const id = dsh.sessionFor('ds-41');
  const file = path.join(store, `${id}.json`);
  if (!fs.existsSync(file)) {
    t.skip('the DSH session store is not present on this machine');
    return;
  }
  const rec = JSON.parse(fs.readFileSync(file, 'utf8'));
  const row = rec?.record?.rows?.[0] ?? {};
  assert.equal(row.agentPreset?.val ?? null, null,
    'a session that records an agent preset cannot be machine-adopted by DSH');
  const recorded = String(rec?.record?.identity?.cwd ?? '');
  const declared = String(dsh.cwdFor('ds-41') ?? '');
  assert.equal(recorded.replace(/\\/g, '/'), declared.replace(/\\/g, '/'),
    'the session\'s recorded cwd must match the adapter\'s declared cwd, or adoption refuses it');
});

test('dsh: admission refuses a second session and refuses below the RAM reserve', () => {
  const second = dsh.admission({ activeSessions: 1 });
  assert.equal(second.allowed, false);
  assert.equal(second.reason, 'DSH_ADMISSION_SESSION_LIMIT');
  assert.equal(second.maxSessions, 1, 'one DSH session by default');

  // the first one is admitted on this box (the live probe asserts the real number)
  const first = dsh.admission({ activeSessions: 0 });
  assert.equal(typeof first.free_ram_bytes, 'number');
  assert.equal(first.reserve_bytes, 1536 * 1024 * 1024);
  if (first.free_ram_bytes < first.reserve_bytes) {
    assert.equal(first.reason, 'DSH_ADMISSION_LOW_RAM');
  } else {
    assert.equal(first.allowed, true);
  }
});

test('dsh: route availability fails closed when the harness is missing', () => {
  // The harness lives on E:; if it is absent the route must be UNPUBLISHED, never
  // PUBLISHED-by-default. This asserts the structure that makes that true.
  const exe = dsh.executable();
  const route0 = dsh.routeAvailability('DeepSeek-V4.1-Flash');
  assert.ok(['PUBLISHED', 'UNPUBLISHED', 'UNKNOWN'].includes(route0.state));
  if (!exe) {
    assert.equal(route0.state, 'UNPUBLISHED');
    assert.equal(route0.reason, 'DSH_EXECUTABLE_MISSING');
  }
});

test('dsh: status() publishes a route without blurring the claw route', async () => {
  const st = dsh.status();
  assert.equal(st.schema, undefined, 'dsh status is a sub-summary, schema lives on the route layer');
  assert.ok(st.specialists['ds-41']);
  assert.equal(st.specialists['ds-41'].model, 'DeepSeek-V4.1-Flash');
  assert.equal(st.resume_existing_session, true, 'a DSH run resumes its worker session');

  const all = await route.status();
  assert.equal(all.schema, 'cipher-specialist-adapter/1');
  assert.ok(all.claw && all.opencode && all.dsh, 'the aggregate status names every kind');
  assert.ok(Array.isArray(all.dsh.specialists) || typeof all.dsh.specialists === 'object');
});
