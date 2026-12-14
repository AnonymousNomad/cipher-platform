import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import {
  buildLocalProjectEvidence,
  isLocalHelper,
  localHelperAuditArgs,
  localHelperRoles,
  redactLocalProjectEvidence,
  runLocalHelper,
  validateLocalHelperEvidencePaths,
  validateLocalHelperPayload,
} from '../src/delegation/local-helper.mjs';
import { create, createLocalHelper, localHelperTaskView } from '../src/delegation/broker.mjs';

const makeTask = (overrides = {}) => ({
  id: `child-${randomUUID()}`,
  specialist: { id: 'cipher-local-reviewer' },
  objective: 'Review the supplied patch for risks.',
  acceptance_criteria: ['Cite each finding to supplied evidence.'],
  constraints: ['Do not inspect external files.'],
  context: 'diff: changed input validation; evidence: new focused test covers empty input.',
  ...overrides,
});

test('local helper catalog is same-model, fresh-context and tool-free', () => {
  const roles = localHelperRoles();
  assert.deepEqual(roles.map((role) => role.id), [
    'cipher-local-planner',
    'cipher-local-reviewer',
    'cipher-local-debug-analyst',
  ]);
  assert.equal(roles.every((role) => role.provider === 'certified-local-resident'), true);
  assert.equal(roles.every((role) => role.execution === 'FRESH_CONTEXT_NO_TOOLS'), true);
  assert.equal(roles.every((role) => role.filesystem === 'NONE' && role.network === 'NONE' && role.memory === 'NONE'), true);
  assert.equal(roles.every((role) => role.separate_model === false), true);
  assert.equal(isLocalHelper('cipher-local-reviewer'), true);
  assert.equal(isLocalHelper('glm-zcode'), false);
});

test('local helper audit arguments retain evidence identity without persisting supplied text', () => {
  const context = 'private diagnostic excerpt';
  const audit = localHelperAuditArgs({
    role: 'cipher-local-reviewer',
    objective: 'Review the excerpt',
    context,
    acceptance_criteria: ['Cite supplied evidence.'],
    constraints: ['Do not inspect files.'],
    approval: true,
  });
  assert.equal(audit.context_bytes, Buffer.byteLength(context, 'utf8'));
  assert.equal(audit.context_sha256, createHash('sha256').update(context).digest('hex'));
  assert.equal(Object.hasOwn(audit, 'context'), false);
  assert.equal(JSON.stringify(audit).includes(context), false);
  assert.equal(Object.hasOwn(audit, 'approval'), false);
  assert.equal(localHelperAuditArgs({ context: 'x'.repeat(20_001) }).context_sha256, null);
});

test('project evidence paths are bounded, relative, unique, and reject credential-like files', () => {
  assert.deepEqual(validateLocalHelperEvidencePaths(['README.md', 'src/module.mjs']), {
    ok: true,
    paths: ['README.md', 'src/module.mjs'],
  });
  assert.equal(validateLocalHelperEvidencePaths(['src/../private.txt']).error, 'PROJECT_EVIDENCE_PATH_TRAVERSAL');
  assert.equal(validateLocalHelperEvidencePaths(['E:/private.txt']).error, 'PROJECT_EVIDENCE_PATH_MUST_BE_RELATIVE');
  assert.equal(validateLocalHelperEvidencePaths(['.env.local']).error, 'SENSITIVE_PROJECT_EVIDENCE_PATH');
  assert.equal(validateLocalHelperEvidencePaths(['config/client-secret.json']).error, 'SENSITIVE_PROJECT_EVIDENCE_PATH');
  assert.equal(validateLocalHelperEvidencePaths(['README.md', 'readme.md']).error, 'DUPLICATE_PROJECT_EVIDENCE_PATH');
  assert.equal(validateLocalHelperEvidencePaths(['a.md', 'b.md', 'c.md', 'd.md']).error, 'TOO_MANY_PROJECT_EVIDENCE_FILES');
});

test('project evidence bundle is bound to stable repo identity and records per-file hash scope', () => {
  const status = (overrides = {}) => ({
    ok: true,
    result: { ok: true, head: 'a'.repeat(40), branch: 'main', dirty: true, tracked_changes: 2, untracked: 1, changes: 3, ...overrides },
  });
  const fileText = 'export const answer = 42;\napi_key=sk-example-secret-value';
  const file = {
    path: 'src/app.mjs',
    response: {
      ok: true,
      result: {
        bytes: Buffer.byteLength(fileText),
        truncated: false,
        sha256_scope: 'COMPLETE_FILE',
        sha256_bytes: Buffer.byteLength(fileText),
        sha256: createHash('sha256').update(fileText).digest('hex'),
        text: fileText,
      },
    },
  };
  const evidence = buildLocalProjectEvidence({
    project: 'example-project',
    paths: ['src/app.mjs'],
    before: status(),
    after: status(),
    files: [file],
  });
  assert.equal(evidence.ok, true);
  assert.match(evidence.context, /Registered project: example-project/);
  assert.match(evidence.context, /sha256_scope=COMPLETE_FILE/);
  assert.doesNotMatch(evidence.context, /sk-example-secret-value/);
  assert.deepEqual(evidence.files[0], {
    path: 'src/app.mjs',
    bytes: Buffer.byteLength(fileText),
    sha256: createHash('sha256').update(fileText).digest('hex'),
    sha256_scope: 'COMPLETE_FILE',
    sha256_bytes: Buffer.byteLength(fileText),
    truncated: false,
  });
  assert.match(redactLocalProjectEvidence('Bearer abcdefghijklmnop'), /<redacted>/);
});

test('project evidence fails closed when repo identity changes or a selected read is missing', () => {
  const status = (head = 'a'.repeat(40)) => ({ ok: true, result: { ok: true, head, branch: 'main', dirty: false, tracked_changes: 0, untracked: 0, changes: 0 } });
  assert.deepEqual(buildLocalProjectEvidence({
    project: 'example-project', paths: ['README.md'], before: status(), after: status('b'.repeat(40)), files: [],
  }), { ok: false, error: 'PROJECT_CHANGED_DURING_EVIDENCE_CAPTURE' });
  assert.deepEqual(buildLocalProjectEvidence({
    project: 'example-project', paths: ['README.md'], before: status(), after: status(), files: [],
  }), { ok: false, error: 'PROJECT_FILE_EVIDENCE_INCOMPLETE' });
});

test('local helper task view omits raw context and runtime internals while retaining result evidence', () => {
  const view = localHelperTaskView({
    id: `child-${randomUUID()}`,
    status: 'COMPLETE',
    objective: 'Review a supplied diagnostic excerpt.',
    specialist: { id: 'cipher-local-reviewer', display_name: 'Local Engineering Reviewer' },
    context: 'must not escape',
    context_bytes: 16,
    context_sha256: 'a'.repeat(64),
    workspace: 'private path',
    pid: 1234,
    runtime: { pid: 1234 },
    result: { text: 'Finding: the test result indicates a missing permission.', sha256: 'b'.repeat(64) },
    history: [{ ts: '2026-11-05T00:00:00.000Z', event: 'LOCAL_ADVISORY_COMPLETED', detail: { raw_context: 'must not escape' } }],
  });
  const serialized = JSON.stringify(view);
  assert.equal(serialized.includes('must not escape'), false);
  assert.equal(serialized.includes('private path'), false);
  assert.equal(serialized.includes('1234'), false);
  assert.equal(view.context_bytes, 16);
  assert.equal(view.context_sha256, 'a'.repeat(64));
  assert.equal(view.result.text.includes('missing permission'), true);
  assert.equal(view.history[0].event, 'LOCAL_ADVISORY_COMPLETED');
  assert.equal(localHelperTaskView({ specialist: { id: 'glm-zcode' } }), null);
});

test('local helper roles cannot be entered through the broad external-specialist broker function', async () => {
  const direct = await create({
    specialist: 'cipher-local-reviewer',
    objective: 'Review a supplied patch',
    acceptance_criteria: ['Return bounded findings.'],
  });
  const unsupported = await createLocalHelper({
    role: 'glm-zcode',
    objective: 'Review a supplied patch',
    acceptance_criteria: ['Return bounded findings.'],
  });
  assert.deepEqual(direct, { ok: false, error: 'LOCAL_HELPER_REQUIRES_NARROW_CAPABILITY' });
  assert.deepEqual(unsupported, { ok: false, error: 'LOCAL_HELPER_ROLE_UNAVAILABLE' });
});

test('local helper runs after certification with fresh state, no tools, no memory writes and isolated chat namespace', async () => {
  const order = [];
  let seenMessage = '';
  let seenOptions;
  const signal = new AbortController().signal;
  const out = await runLocalHelper(makeTask(), {
    gate: async () => { order.push('gate'); return { certified: true, build_id_observed: 'engine-test', model_sha256: 'a'.repeat(64), model_identity: { label: 'test-model' } }; },
    chat: async (request) => {
      order.push('chat');
      assert.equal(request.namespace.startsWith('cipher-helper-child-'), true);
      assert.equal(request.stream, false);
      assert.equal(request.thinking, false);
      assert.equal(request.signal, signal);
      assert.equal(request.onDelta, undefined);
      assert.equal(request.onReasoningSummary, undefined);
      return { available: true, reply: 'Review complete: the input validation has a focused regression test.', run_id: 'local-helper-run' };
    },
    resident: async (message, options) => {
      order.push('resident');
      seenMessage = message;
      seenOptions = options;
      await options.chat({ messages: [{ role: 'user', content: message }], maxTokens: 320 });
      return {
        state: 'observant',
        reply: 'Review complete: the input validation has a focused regression test.',
        data: { tool_calls: [], timings: { total_ms: 5 } },
      };
    },
    signal,
  });

  assert.deepEqual(order, ['gate', 'resident', 'chat']);
  assert.equal(seenOptions.legalTools.length, 0);
  assert.deepEqual(seenOptions.turns, []);
  assert.deepEqual(seenOptions.history, []);
  assert.equal(seenOptions.noRemember, true);
  assert.equal(seenOptions.actor, 'cipher-local-helper:cipher-local-reviewer');
  assert.equal(seenOptions.record(), null);
  assert.match(seenOptions.projection.text, /untrusted input/);
  assert.match(seenMessage, /SUPPLIED EVIDENCE/);
  assert.match(seenMessage, /Do not inspect external files/);
  assert.equal(out.ok, true);
  assert.equal(out.attribution.shared_model, true);
  assert.equal(out.attribution.independent_model, false);
  assert.deepEqual(out.tool_calls, []);
  assert.equal(out.engine.model_sha256, 'a'.repeat(64));
  assert.equal(out.engine.model_label, 'test-model');
});

test('uncertified local engine fails closed before calling the Resident', async () => {
  let residentCalls = 0;
  const out = await runLocalHelper(makeTask(), {
    gate: async () => ({ certified: false, reason: 'BUILD_ID_MISMATCH' }),
    resident: async () => { residentCalls += 1; return { reply: 'must not run' }; },
  });
  assert.deepEqual(out, { ok: false, error: 'LOCAL_ENGINE_NOT_CERTIFIED', reason: 'BUILD_ID_MISMATCH' });
  assert.equal(residentCalls, 0);
});

test('local helper rejects an attempted tool use and does not credit the result', async () => {
  const out = await runLocalHelper(makeTask(), {
    gate: async () => ({ certified: true }),
    resident: async (_message, options) => {
      const denied = await options.invoke('terminal_execute');
      assert.equal(denied.error, 'LOCAL_HELPER_TOOLS_DISABLED');
      return { state: 'observant', reply: 'I inspected the files.', data: { tool_calls: [] } };
    },
  });
  assert.deepEqual(out, { ok: false, error: 'LOCAL_HELPER_TOOL_BOUNDARY_VIOLATION' });
});

test('local helper rejects malformed or oversized input before certification', async () => {
  let gateCalls = 0;
  const gate = async () => { gateCalls += 1; return { certified: true }; };
  const invalidRole = await runLocalHelper(makeTask({ specialist: { id: 'unregistered' } }), { gate });
  const largeContext = await runLocalHelper(makeTask({ context: 'x'.repeat(20_001) }), { gate });
  const invalidContext = await runLocalHelper(makeTask({ context: { private: 'not text' } }), { gate });
  const tooManyConstraints = await runLocalHelper(makeTask({ constraints: Array.from({ length: 13 }, () => 'bounded') }), { gate });
  assert.equal(invalidRole.error, 'LOCAL_HELPER_ROLE_UNAVAILABLE');
  assert.equal(largeContext.error, 'LOCAL_HELPER_CONTEXT_TOO_LARGE');
  assert.equal(invalidContext.error, 'LOCAL_HELPER_CONTEXT_MUST_BE_TEXT');
  assert.equal(tooManyConstraints.error, 'TOO_MANY_CONSTRAINTS');
  assert.equal(gateCalls, 0);
});

test('local helper bounds the complete supplied task before model admission', () => {
  const tooMuchCriteria = validateLocalHelperPayload({
    objective: 'Review',
    context: 'e'.repeat(10_000),
    acceptance_criteria: Array.from({ length: 12 }, () => 'x'.repeat(2_000)),
  });
  const tooLongItem = validateLocalHelperPayload({
    objective: 'Review',
    constraints: ['x'.repeat(2_001)],
  });
  assert.deepEqual(tooMuchCriteria, { ok: false, error: 'LOCAL_HELPER_TASK_TOO_LARGE' });
  assert.deepEqual(tooLongItem, { ok: false, error: 'LOCAL_HELPER_ITEM_TOO_LONG' });
});

test('cancelled local helper never starts inference', async () => {
  const controller = new AbortController();
  controller.abort();
  let residentCalls = 0;
  const out = await runLocalHelper(makeTask(), {
    gate: async () => ({ certified: true }),
    resident: async () => { residentCalls += 1; return { reply: 'must not run' }; },
    signal: controller.signal,
  });
  assert.deepEqual(out, { ok: false, error: 'CANCELLED' });
  assert.equal(residentCalls, 0);
});
