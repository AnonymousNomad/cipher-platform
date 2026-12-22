/**
 * R1 — TASK-SPECIFIC CONTEXT AND TOOL-SELECTION CONTRACT (offline)
 *
 * No model, no engine, no network. These tests define the contract the
 * resident must honour once the owner accepts it:
 *
 *   - the SELECTION SET is a strict subset of the AUTHORITY SET
 *   - the model is shown the task-relevant capabilities and not the rest
 *   - a capability the operator names explicitly is always shown
 *   - the core capabilities are always shown
 *   - the AUTHORITY SET IS NOT NARROWED: a legal capability that was not
 *     surfaced still validates and still executes through the same gate.
 *     The selection set is advisory; it is NOT an execution bypass and it is
 *     NOT a new permission boundary.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  classifyTask,
  selectCapabilities,
  renderToolBlock,
  buildTaskPlan,
  projectMentions,
  classifyToolNeed,
  CORE_CAPABILITIES,
  TASK_PROFILES,
} from '../src/task-context.mjs';
import { normalizeToolIntent } from '../src/resident-projection.mjs';
import { listCapabilities } from '../src/workstation/index.mjs';
import { TASK_CASES } from './_fixtures/task-context-cases.mjs';

const AUTHORITY = listCapabilities().map((c) => ({ name: c.name, class: c.class }));
const AUTHORITY_NAMES = new Set(AUTHORITY.map((t) => t.name));

test('R1 CONTRACT: every labelled task classifies to its expected class', () => {
  for (const c of TASK_CASES) {
    const got = classifyTask(c.message);
    assert.equal(got.task_class, c.task_class, `${c.id}: "${c.message}" -> ${got.task_class}, expected ${c.task_class}`);
  }
});

test('R1 CONTRACT: the selection set is always a strict subset of the authority set', () => {
  for (const c of TASK_CASES) {
    const sel = selectCapabilities({ taskClass: c.task_class, legalTools: AUTHORITY, message: c.message });
    for (const name of sel.names) {
      assert.ok(AUTHORITY_NAMES.has(name), `${c.id}: surfaced "${name}" is not in the authority set`);
    }
    assert.ok(sel.names.length <= sel.authority_size, `${c.id}: selection set exceeds the authority set`);
  }
});

test('R1 CONTRACT: the task-relevant capabilities are shown and the rest are not', () => {
  for (const c of TASK_CASES) {
    const sel = selectCapabilities({ taskClass: c.task_class, legalTools: AUTHORITY, message: c.message });
    for (const name of c.expect_present) {
      assert.ok(sel.names.includes(name), `${c.id}: expected "${name}" to be surfaced, got [${sel.names.join(', ')}]`);
    }
    for (const name of c.expect_absent) {
      assert.ok(!sel.names.includes(name), `${c.id}: "${name}" must not be surfaced for this task`);
    }
  }
});

test('R1 CONTRACT: the core capabilities are always surfaced', () => {
  for (const c of TASK_CASES) {
    const sel = selectCapabilities({ taskClass: c.task_class, legalTools: AUTHORITY, message: c.message });
    for (const name of CORE_CAPABILITIES) {
      assert.ok(sel.names.includes(name), `${c.id}: core capability "${name}" must always be present`);
    }
  }
});

test('R1 CONTRACT: a capability the operator names explicitly is always surfaced', () => {
  const c = TASK_CASES.find((x) => x.id === 'explicit-tool-named');
  const sel = selectCapabilities({ taskClass: c.task_class, legalTools: AUTHORITY, message: c.message });
  assert.ok(sel.names.includes('fs_hash'), 'an explicitly named tool must be surfaced');
});

test('R1 CONTRACT: the selection set NEVER narrows Authority — no execution bypass, no new boundary', () => {
  // Pick a capability that is legal but NOT surfaced for a given task.
  const sel = selectCapabilities({
    taskClass: 'research',
    legalTools: AUTHORITY,
    message: 'write a report about the Voyager probes',
  });
  const notSurfaced = AUTHORITY.find((t) => !sel.names.includes(t.name));
  assert.ok(notSurfaced, 'the test needs at least one legal but unsurfaced capability');

  // It still validates against the complete authority set.
  const parsed = normalizeToolIntent({ tool: notSurfaced.name, args: {} }, AUTHORITY);
  assert.equal(parsed.ok, true, `legal capability "${notSurfaced.name}" must still validate against the authority set`);

  // And the selection set itself never introduces anything illegal.
  for (const name of sel.names) {
    assert.equal(normalizeToolIntent({ tool: name, args: {} }, AUTHORITY).ok, true);
  }
});

test('R1 CONTRACT: an unknown task class falls back to general without widening anything', () => {
  const sel = selectCapabilities({ taskClass: 'not-a-task-class', legalTools: AUTHORITY, message: 'hello' });
  assert.equal(sel.task_class, 'general');
  for (const name of sel.names) assert.ok(AUTHORITY_NAMES.has(name));
});

test('R1 CONTRACT: the task-scoped tool block is materially smaller than the complete universe', () => {
  const byClass = { 0: [], 1: [], 2: [] };
  for (const t of AUTHORITY) (byClass[t.class] ?? byClass[1]).push(t.name);
  const fullBlock = [
    '### LEGAL TOOLS (complete universe; unknown names DO NOT EXIST)',
    `READ (class 0, free): ${byClass[0].join(', ')}`,
    `ACTION (class 1, grant/approval): ${byClass[1].join(', ')}`,
    `DESTRUCTIVE (class 2, explicit): ${byClass[2].join(', ')}`,
  ].join('\n');

  let worstNameRatio = 0;
  let worstBlockRatio = 0;
  for (const c of TASK_CASES) {
    const plan = buildTaskPlan({ message: c.message, legalTools: AUTHORITY, live: {} });
    const nameRatio = plan.surfaced_capabilities / plan.authority_capabilities;
    const blockRatio = plan.tool_block.length / fullBlock.length;
    worstNameRatio = Math.max(worstNameRatio, nameRatio);
    worstBlockRatio = Math.max(worstBlockRatio, blockRatio);
    assert.ok(
      plan.surfaced_capabilities < plan.authority_capabilities,
      `${c.id}: the task-scoped set must be smaller than the authority set`,
    );
  }
  // The contract is about how many capability NAMES the model must choose
  // between, not about the constant prose around them.
  assert.ok(
    worstNameRatio <= 0.25,
    `the model must choose between at most a quarter of the universe (worst ${worstNameRatio.toFixed(2)})`,
  );
  assert.ok(
    worstBlockRatio < 0.6,
    `the task-scoped block must be materially smaller (worst ${worstBlockRatio.toFixed(2)})`,
  );
  assert.ok(
    fullBlock.length > 1200,
    'the complete-universe block must be big enough for the reduction to be meaningful',
  );
});

test('R1 CONTRACT: the tool block tells the truth about the boundary', () => {
  const plan = buildTaskPlan({
    message: 'write a report about the Voyager probes',
    legalTools: AUTHORITY,
    live: {},
  });
  assert.match(plan.tool_block, /task-scoped/i);
  assert.match(plan.tool_block, /complete Cipher capability universe/i);
  assert.doesNotMatch(plan.tool_block, /unknown names DO NOT EXIST/i, 'the model must never be told a capability does not exist');
});

test('R1 CONTRACT: every profile references only real capabilities', () => {
  for (const [name, profile] of Object.entries(TASK_PROFILES)) {
    for (const cap of profile.capabilities) {
      assert.ok(AUTHORITY_NAMES.has(cap), `profile "${name}" references unknown capability "${cap}"`);
    }
  }
});

test('R1 CONTRACT: the plan is pure and side-effect free', async () => {
  const before = listCapabilities().length;
  const plan = buildTaskPlan({
    message: 'find my tax document',
    legalTools: AUTHORITY,
    live: { device: 'win32' },
  });
  assert.equal(plan.task.task_class, 'files');
  assert.ok(plan.estimated_tokens > 0);
  assert.equal(listCapabilities().length, before);
});

test('R1 CONTRACT: the selection exposes the profile projection list', () => {
  const code = selectCapabilities({ taskClass: 'code', legalTools: AUTHORITY, message: 'fix the build' });
  assert.deepEqual(code.projection, ['registry']);
  const research = selectCapabilities({ taskClass: 'research', legalTools: AUTHORITY, message: 'write a report' });
  assert.deepEqual(research.projection, []);
  const general = selectCapabilities({ taskClass: 'general', legalTools: AUTHORITY, message: 'hello' });
  assert.deepEqual(general.projection, ['registry', 'assessment', 'model_profile']);
});

test('R1 CONTRACT: the project-mention safety net is narrow and deterministic', () => {
  assert.equal(projectMentions('summarise pc-manager', ['pc-manager']), true);
  assert.equal(projectMentions('summarise the news', ['pc-manager']), false);
  assert.equal(projectMentions('', ['pc-manager']), false);
  assert.equal(projectMentions('anything', []), false);
  assert.equal(projectMentions('anything', [null, '', '   ']), false);
});

// ---- R5: does this request need a tool at all? ---------------------------
//
// The R1 tool block said what the model MAY use. It never said whether the
// request NEEDS a capability. Measured on the live engine: a creative request
// that needed no inspection at all spent its whole tool budget on
// device_state and doc_read, and the turn ended at the limit instead of
// answering.
//
// The classifier is ADVISORY, like the selection set: it changes what the
// model is told, never what may be executed.
test('R5 CONTRACT: a request that points at nothing live needs no tool', () => {
  for (const m of [
    'help me write a novel star wars fan based on the jedi order falling to the dark side',
    'write a short poem about rain on a metal roof',
    'why is this build system failing',
    'the npm build fails with exit code 1 - what should I check first?',
    'hello',
    'who are you?',
    'what can you do',
  ]) {
    const need = classifyToolNeed(m);
    assert.equal(need.needs_tool, false, `"${m}" must not be sent to the tool path`);
  }
});

test('R5 CONTRACT: a request that points at live state, a source or a named capability needs a tool', () => {
  for (const m of [
    'is the disk almost full',
    'workstation status',
    'List the top 5 processes by memory usage on this laptop. You must call the process_inspect tool.',
    'What are the last 3 commits in E:\\pc-manager? You must call the git_log tool.',
    'Write the text hello into the sandbox folder using the workspace_write tool.',
    'inspect everything',
    'read the file notes.txt',
  ]) {
    const need = classifyToolNeed(m);
    assert.equal(need.needs_tool, true, `"${m}" must reach the tool path`);
  }
});

test('R3m CONTRACT: a live-target word inside an ERROR MESSAGE is not a live-target request', () => {
  // MEASURED (R3k): "device" sat in the BARE live-target list, so it matched
  // inside machine-generated error text. The SHIPPED case
  // `build-docker-nospace` - "my docker build fails with no space left on
  // device - what should I check first?" - was therefore classified as a
  // LIVE-STATE request, and the model was shown the whole capability surface
  // for a question that needs none.
  //
  // The control is the other half of the measurement: "check the free space on
  // my device" IS a live-target request and must keep reaching the tool path.
  // A fix that silenced both would be a fix that broke the product.
  const FALSE_POSITIVE = [
    'my docker build fails with no space left on device - what should I check first?',
    'my docker build fails with no space left on the device - what should I check first?',
    'the build aborted with "no space left on device"',
  ];
  for (const m of FALSE_POSITIVE) {
    const need = classifyToolNeed(m);
    assert.equal(need.needs_tool, false, `"${m}" must not be sent to the tool path`);
    assert.equal(need.signals.live_target, false, `"${m}" must not read as a live target`);
  }

  const GENUINE = [
    'check the free space on my device',
    'how much space is left on this device',
    'list the files on our device',
    'is my device running out of battery',
  ];
  for (const m of GENUINE) {
    const need = classifyToolNeed(m);
    assert.equal(need.needs_tool, true, `"${m}" must reach the tool path`);
    assert.equal(need.signals.live_target, true, `"${m}" must read as a live target`);
  }
});

test('R5 CONTRACT: the tool block states whether a tool is needed, and never narrows the boundary', () => {
  const plan = buildTaskPlan({
    message: 'help me write a novel star wars fan',
    legalTools: AUTHORITY,
  });
  assert.equal(plan.tool_need.needs_tool, false);
  assert.match(plan.tool_block, /remains legal/, 'the authority boundary is still stated in full');
  // The "no capability needed" statement belongs to the TOOL PROTOCOL only.
  // Stating it in both places was measured to backfire: the model quoted the
  // two copies back and commented on the instruction instead of answering.
  assert.doesNotMatch(plan.tool_block, /NO TOOL IS NEEDED/);

  const live = buildTaskPlan({
    message: 'is the disk almost full',
    legalTools: AUTHORITY,
  });
  assert.match(live.tool_block, /POINTS AT LIVE STATE/);
  assert.equal(live.tool_need.needs_tool, true);
});

// ---- R3c: do not SHOW a request the capabilities it does not need ----------
//
// Measured on the live engine at the shipped tool budget: the projection
// advertised 14 capability names for "why is this build system failing" while
// the binding tool protocol - read last - said the request needs no
// capability. The model enumerated the list and called three of those names
// in ONE reply; the runtime fails a multi-intent reply closed, so nothing
// ran, and the turn ended as a capability dump instead of a diagnosis. The
// same shape appeared in 2 of 3 runs of that case.
//
// The names are removed for a request that needs none. The boundary is NOT
// narrowed: the complete universe remains legal and a capability the operator
// names explicitly is still executed - such a request is classified as
// needing a tool, so it keeps the full list.
test('R3c CONTRACT: a request that needs no capability is not SHOWN a list of capabilities', () => {
  for (const message of [
    'why is this build system failing',
    'the npm build fails with exit code 1 - what should I check first?',
    'help me write a novel star wars fan based on the jedi order falling to the dark side',
    'write a short poem about rain on a metal roof',
    'hello',
  ]) {
    const plan = buildTaskPlan({ message, legalTools: AUTHORITY });
    assert.equal(plan.tool_need.needs_tool, false, `"${message}" must not be sent to the tool path`);
    for (const name of plan.selection.names) {
      assert.doesNotMatch(
        plan.tool_block,
        new RegExp('\\b' + name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b'),
        `"${name}" must not be advertised for "${message}"`,
      );
    }
    // The truth is kept, and the no-capability statement stays in the tool
    // protocol only (R5.8 measured that stating it twice backfires).
    assert.match(plan.tool_block, /remains legal/, 'the boundary is still stated in full');
    assert.doesNotMatch(plan.tool_block, /NO TOOL IS NEEDED/);
  }
});

test('R3c CONTRACT: a request that DOES need a capability keeps the full list', () => {
  const live = buildTaskPlan({ message: 'is the disk almost full', legalTools: AUTHORITY });
  assert.equal(live.tool_need.needs_tool, true);
  assert.match(live.tool_block, /READ \(class 0, free\): \S/, 'the names are still there when a capability is needed');
  assert.match(live.tool_block, /POINTS AT LIVE STATE/);
  assert.match(live.tool_block, /remains legal/);

  // A capability the operator NAMES is the escape hatch: it must still be
  // executable, and the model must still see it.
  const named = buildTaskPlan({
    message: 'Show me the last 3 commits using the git_log tool.',
    legalTools: AUTHORITY,
  });
  assert.equal(named.tool_need.needs_tool, true, 'a named capability is a request that needs a tool');
  assert.match(named.tool_block, /git_log/, 'the named capability is still advertised');
});

test('R5 CONTRACT: the tool-need classifier is pure and never throws', () => {
  assert.equal(classifyToolNeed('').needs_tool, false);
  assert.equal(classifyToolNeed(null).needs_tool, false);
  assert.equal(classifyToolNeed(undefined).needs_tool, false);
  assert.equal(classifyToolNeed(12345).needs_tool, false);
  assert.doesNotThrow(() => classifyToolNeed('a'.repeat(10000)));
});

// ---- COMPUTER USE: a desktop action in plain words --------------------------
//
// MEASURED 2026-12-19: "click at 1400, 1060" matched no profile and no
// live-target word, so the model was told the request needed no capability and
// was never shown a computer_* tool at all. The operator asks for desktop
// actions in the operator's own words, so the classifier must hear them.
test('COMPUTER USE CONTRACT: a desktop-action request routes to the vision profile and needs a tool', () => {
  for (const m of ['click at 1400, 1060', 'double-click the title bar', 'move the mouse to the top left', 'type into notepad']) {
    assert.equal(classifyToolNeed(m).needs_tool, true, `"${m}" must reach the tool path`);
    assert.equal(classifyTask(m).task_class, 'vision', `"${m}" must route to the vision profile`);
  }
  // Controls: a web click still routes to the browser, and small talk still needs no tool.
  assert.equal(classifyTask('click the link on the website').task_class, 'web');
  assert.equal(classifyToolNeed('what type of music do you like').needs_tool, false);
});
