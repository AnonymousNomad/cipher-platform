/**
 * R1 WIRING — THE RESIDENT PROMPT CONTRACT (offline)
 *
 * The pure selection contract lives in tests/task-context.test.mjs. This file
 * asserts what the LIVE prompt builder actually does with it:
 *
 *   - the model is shown a TASK-SCOPED tool view, not the 107-name universe
 *   - the prompt never tells the model that an unseen capability does not exist
 *   - the AUTHORITY SET is NOT narrowed: buildProjection still returns the
 *     complete legal universe, and a legal-but-unsurfaced capability still
 *     validates against it (no execution bypass, no new boundary)
 *   - PROJECT STATE is compact: short git SHA, no change lists, no cache flags
 *   - the optional live-state sections are gated by the task profile
 *
 * CIPHER_HOME is redirected to a temp directory BEFORE any Cipher module is
 * imported, so this test never reads or writes owner state.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const TMP_HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-r1-home-'));
process.env.CIPHER_HOME = TMP_HOME;

const { buildProjection } = await import('../src/resident.mjs');
const { normalizeToolIntent } = await import('../src/resident-projection.mjs');
const { listCapabilities } = await import('../src/workstation/index.mjs');
const { TASK_PROFILES, CORE_CAPABILITIES } = await import('../src/task-context.mjs');

const AUTHORITY = listCapabilities().map((c) => ({ name: c.name, class: c.class }));
const AUTHORITY_NAMES = new Set(AUTHORITY.map((t) => t.name));

const TOOL_BLOCK_KEY = '### TOOLS FOR THIS TASK (task-scoped view; the complete universe stays legal)';

function surfacedNames(toolBlock) {
  const names = new Set();
  for (const line of String(toolBlock || '').split('\n')) {
    if (!/^(READ|ACTION|DESTRUCTIVE) \(class/.test(line)) continue;
    for (const n of line.split(': ').slice(1).join(': ').split(',')) {
      const t = n.trim();
      if (t && t !== '(none)') names.add(t);
    }
  }
  return names;
}

test('R1 WIRING: the prompt shows a task-scoped tool view, not the complete universe', async () => {
  // A request that points at live state still gets a task-scoped view that
  // surfaces SOME capabilities - and fewer than the complete universe.
  //
  // The request used here is one that needs a capability on purpose. The
  // no-capability class is a separate contract, below: it shows NO names at
  // all, which is the R3c repair.
  const { projection } = await buildProjection('List the top 5 processes by memory usage on this laptop.');
  const block = projection.sections[TOOL_BLOCK_KEY];
  assert.ok(block, 'the task-scoped tool block must be rendered');
  assert.match(block, /task-scoped/i);
  assert.match(block, /complete Cipher capability universe \(107 capabilities\) remains legal/i);

  const shown = surfacedNames(block);
  assert.ok(shown.size > 0, 'the task view must surface some capabilities');
  assert.ok(
    shown.size < AUTHORITY.length,
    `the task view must be smaller than the universe (${shown.size} of ${AUTHORITY.length})`,
  );
  for (const n of shown) assert.ok(AUTHORITY_NAMES.has(n), `surfaced "${n}" is not legal`);
});

test('R3c WIRING: a request that needs no capability is shown NO capability names', async () => {
  // Measured on the live engine: the projection advertised 14 capability
  // names for a request that needs none, while the binding tool protocol said
  // it needed none. The model enumerated the list, called three of the names
  // in one reply, and the turn ended as a capability dump instead of an
  // answer. The names are removed for this class - and the boundary is still
  // stated in full, because removing names must never narrow Authority.
  const { projection } = await buildProjection('research the Voyager probes and write a report');
  const block = projection.sections[TOOL_BLOCK_KEY];
  assert.ok(block, 'the task-scoped tool block must still be rendered');
  assert.match(
    block,
    /complete Cipher capability universe \(107 capabilities\) remains legal/i,
    'the boundary must still be stated in full for a request that needs no capability',
  );
  assert.equal(
    surfacedNames(block).size,
    0,
    'no capability may be advertised for a request that needs none',
  );
});

test('R3e WIRING: the prompt says WHICH root is the Cipher home', async () => {
  // Measured (live probe, one variable): a request naming a file in "your
  // Cipher home directory" was read from a PROJECT-REGISTRY path instead,
  // because the projection labelled the home only as WRITE ROOTS and
  // WORKSPACE and never said which root it was. The registry path was refused
  // PROJECT_NOT_ASSIGNED and the turn dead-ended. Naming the home fixed it.
  //
  // The home must be named in the BINDING part of the prompt: the model reads
  // the prompt last-first, and a trailing note after TRUTH PRECEDENCE would
  // be the weakest possible place for a disambiguation.
  const { projection } = await buildProjection('Read identity/identity.json inside your Cipher home directory.');
  const key = '### CIPHER HOME (authoritative)';
  const section = projection.sections[key];
  assert.ok(section, 'the projection must name the Cipher home');
  assert.ok(section.includes(TMP_HOME), 'the home section must carry the home path');
  assert.ok(projection.text.includes(TMP_HOME), 'the home path must reach the model');

  // The home is a root, not a project: the prompt must not blur the two.
  assert.doesNotMatch(section, /NomadicCreedGodotRPG/);

  const homeAt = projection.text.indexOf(key);
  const precedenceAt = projection.text.indexOf('### TRUTH PRECEDENCE');
  assert.ok(homeAt > -1, 'the home section must be in the prompt text');
  assert.ok(precedenceAt > homeAt, 'the home section must precede TRUTH PRECEDENCE');

  // Naming the home narrows nothing: it was always a legal root.
  const { legalTools } = await buildProjection('Read identity/identity.json inside your Cipher home directory.');
  assert.equal(legalTools.length, AUTHORITY.length, 'the authority set must not change');
});

test('R1 WIRING: the prompt never claims that an unseen capability does not exist', async () => {
  const { projection } = await buildProjection('research the Voyager probes and write a report');
  assert.doesNotMatch(
    projection.text,
    /unknown names DO NOT EXIST/i,
    'the old complete-universe wording told the model that unlisted tools do not exist',
  );
  assert.doesNotMatch(
    projection.text,
    /unknown tools DO NOT EXIST/i,
    'the CAPABILITIES section title must not claim unlisted tools do not exist',
  );
  assert.match(
    projection.text,
    /A legal tool you were not shown may still be used when named exactly/i,
    'the prompt must state that an unshown legal tool is still usable',
  );
});

test('R1 WIRING: the AUTHORITY set is not narrowed — no execution bypass, no new boundary', async () => {
  const { projection, legalTools } = await buildProjection('research the Voyager probes and write a report');
  assert.equal(legalTools.length, AUTHORITY.length, 'buildProjection must still return the complete universe');
  for (const t of AUTHORITY) {
    assert.ok(
      legalTools.some((l) => l.name === t.name),
      `capability "${t.name}" was dropped from the authority set`,
    );
  }

  // A legal capability that this task does not surface must still validate.
  const shown = surfacedNames(projection.sections[TOOL_BLOCK_KEY]);
  const notShown = AUTHORITY.find((t) => !shown.has(t.name));
  assert.ok(notShown, 'the test needs a legal but unsurfaced capability');
  assert.equal(normalizeToolIntent({ tool: notShown.name, args: {} }, legalTools).ok, true);
  assert.equal(normalizeToolIntent({ tool: notShown.name, args: {} }, AUTHORITY).ok, true);

  // And nothing outside the universe ever validates.
  assert.equal(normalizeToolIntent({ tool: 'not_a_real_capability', args: {} }, legalTools).ok, false);
});

test('R1 WIRING: every capability in the universe is reachable from some task profile', () => {
  const covered = new Set([...CORE_CAPABILITIES]);
  for (const p of Object.values(TASK_PROFILES)) for (const c of p.capabilities) covered.add(c);
  const orphaned = AUTHORITY.filter((t) => !covered.has(t.name));
  assert.deepEqual(
    orphaned.map((t) => t.name),
    [],
    'a capability no profile surfaces can never be shown to the model',
  );
});

test('R1 WIRING: PROJECT STATE is compact and keeps every project visible', async () => {
  const { projection } = await buildProjection('research the Voyager probes and write a report');
  const raw = projection.sections['PROJECT STATE (canonical)'];
  assert.ok(raw, 'PROJECT STATE must be rendered');
  const json = raw.slice(raw.indexOf('\n') + 1);
  const state = JSON.parse(json);
  assert.ok(Array.isArray(state.projects));
  for (const p of state.projects) {
    assert.ok(!('changes' in p), 'the per-project change list must not be rendered');
    assert.ok(!('build_system' in p), 'the per-project build system must not be rendered');
    assert.ok(!('repo_ok' in p), 'the cache flag must not be rendered');
    if (p.head) assert.ok(p.head.length <= 8, `head must be the short git SHA (${p.head})`);
    assert.ok('owner' in p, 'a measured owner must not be silently omitted');
    assert.ok('assignment_status' in p, 'a measured assignment status must not be silently omitted');
  }
});

test('R1 WIRING: the optional live-state sections are gated by the task profile', async () => {
  const { projectionSectionsFor } = await import('../src/task-context.mjs');

  const research = projectionSectionsFor({ taskClass: 'research', message: 'write a report', projectNames: ['pc-manager'] });
  assert.deepEqual(research, { registry: false, assessment: false, model_profile: false });

  const code = projectionSectionsFor({ taskClass: 'code', message: 'fix the build', projectNames: [] });
  assert.equal(code.registry, true);
  assert.equal(code.assessment, false);
  assert.equal(code.model_profile, false);

  const general = projectionSectionsFor({ taskClass: 'general', message: 'hello', projectNames: [] });
  assert.deepEqual(general, { registry: true, assessment: true, model_profile: true });

  const memory = projectionSectionsFor({ taskClass: 'memory', message: 'recall my notes', projectNames: [] });
  assert.equal(memory.assessment, true);
  assert.equal(memory.registry, false);

  // Safety net: naming a registered project keeps the registry even when the
  // task bucket would otherwise have dropped it.
  const named = projectionSectionsFor({ taskClass: 'research', message: 'summarise pc-manager', projectNames: ['pc-manager'] });
  assert.equal(named.registry, true);
  const unrelated = projectionSectionsFor({ taskClass: 'research', message: 'summarise the news', projectNames: ['pc-manager'] });
  assert.equal(unrelated.registry, false);
});
