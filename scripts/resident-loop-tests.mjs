// Resident loop acceptance — the production path that lets the model act.
// Deterministic fakes for the engine and the workstation; the live registry
// and projection are exercised once against the real machine.

import assert from 'node:assert';
import {
  residentTurn,
  buildProjection,
  parseToolMessage,
  sanitizeToolArgs,
} from '../src/resident.mjs';

let passed = 0;
let failed = 0;
const check = (name, cond, detail = '') => {
  if (cond) { passed++; console.log('  ok  ', name); }
  else { failed++; console.log('  FAIL', name, detail); }
};

const projection = {
  generated_at: '2026-01-01T00:00:00.000Z',
  sections: {
    '### RUNTIME IDENTITY': '### RUNTIME IDENTITY\n{"actor":"cipher"}',
    '### MACHINE STATE (live, authoritative)': '### MACHINE STATE (live, authoritative)\n{"ram_free_gb":4.1}',
    '### CAPABILITIES (complete legal universe; unknown tools DO NOT EXIST)': '### CAPABILITIES\n{"count":3}',
  },
  text:
    '### RUNTIME IDENTITY\n{"actor":"cipher"}\n' +
    '### MACHINE STATE (live, authoritative)\n{"ram_free_gb":4.1,"freshness":"CURRENT"}\n' +
    '### CAPABILITIES (complete legal universe; unknown tools DO NOT EXIST)\n' +
    '{"count":3,"tools":[{"name":"device_state","class":0},{"name":"git_status","class":0},{"name":"workspace_write","class":1}]}\n' +
    '### AUTHORITY / PERMISSIONS (deterministic, external)\n{"memory_is_not_authorization":true}\n' +
    '### TRUTH PRECEDENCE (binding)\nlive measurement > current runtime/project state.',
};

const legalTools = [
  { name: 'device_state', class: 0 },
  { name: 'git_status', class: 0 },
  { name: 'workspace_write', class: 1 },
];

function fakeChat(replies) {
  let i = 0;
  const calls = [];
  const fn = async (opts) => {
    calls.push(opts);
    const reply = Array.isArray(replies) ? replies[Math.min(i, replies.length - 1)] : replies;
    i++;
    return {
      available: true,
      reply,
      run_id: `run-test-${i}`,
      engine: { build_id: 'test-build', model: { file_name: 'fake.gguf' } },
      usage: { prompt_tokens: 10, completion_tokens: 5 },
    };
  };
  fn.calls = calls;
  return fn;
}

function fakeInvoke(result) {
  const calls = [];
  const fn = async (name, args) => {
    calls.push({ name, args });
    return typeof result === 'function' ? result(name, args) : result;
  };
  fn.calls = calls;
  return fn;
}

const opts = (chat, invoke, extra = {}) => ({
  chat,
  invoke,
  projection,
  legalTools,
  turns: [],
  noRemember: true,
  record: () => {},
  maxTokens: 100,
  timeoutMs: 5000,
  ...extra,
});

console.log('Resident loop battery');

// 1. projection + protocol are injected; a direct answer needs no tool.
{
  const chat = fakeChat(['The laptop has 4.1 GB free.']);
  const invoke = fakeInvoke({ ok: true });
  const out = await residentTurn('how is the laptop?', opts(chat, invoke));
  check('direct answer returns the model reply', out.reply === 'The laptop has 4.1 GB free.');
  check('direct answer makes no tool call', invoke.calls.length === 0);
  check('intent remains "model"', out.intent === 'model');
  const system = chat.calls[0].messages[0];
  check('system role is used', system.role === 'system');
  check('projection is in the system prompt', system.content.includes('### RUNTIME IDENTITY') && system.content.includes('### CAPABILITIES'));
  check('tool protocol is in the system prompt', system.content.includes('TOOL PROTOCOL') && system.content.includes('Never send an "approval" field'));
  check('truth precedence is in the system prompt', system.content.includes('TRUTH PRECEDENCE'));
  check('projection metadata is returned', out.data?.projection?.sections?.length === 3);
}

// 2. canonical tool intent -> one invoke -> final answer.
{
  const chat = fakeChat(['{"tool":"device_state","args":{"fresh":true}}', 'RAM is 4.1 GB free.']);
  const invoke = fakeInvoke({
    ok: true,
    name: 'device_state',
    result: { mem: { free_gb: 4.1 } },
    authority: { class: 0, via: 'read' },
    verification: 'executed',
    timing_ms: 3,
  });
  const out = await residentTurn('how much RAM is free?', opts(chat, invoke));
  check('canonical intent executes exactly once', invoke.calls.length === 1 && invoke.calls[0].name === 'device_state');
  check('args reach the workstation intact', invoke.calls[0].args.fresh === true);
  check('tool result is recorded in the turn data', out.data.tool_calls.length === 1 && out.data.tool_calls[0].ok === true);
  check('tool result is fed back to the model', chat.calls[1].messages.some((m) => m.content?.startsWith('TOOL RESULT (device_state):')));
  check('final answer comes after the result', out.reply === 'RAM is 4.1 GB free.');
  check('state reflects work performed', out.state === 'working');
}

// 3. name-keyed shorthand is normalized.
{
  const chat = fakeChat(['{"device_state":{"fresh":true}}', 'done']);
  const invoke = fakeInvoke({ ok: true, name: 'device_state', result: {} });
  const out = await residentTurn('ram?', opts(chat, invoke));
  check('name-keyed envelope executes', invoke.calls.length === 1 && invoke.calls[0].name === 'device_state');
  check('name-keyed turn completes', out.reply === 'done');
}

// 4. unknown tool fails closed, gets one correction, never executes.
{
  const chat = fakeChat(['{"tool":"reboot_router","args":{}}', 'I cannot use a tool that is not in my legal list.']);
  const invoke = fakeInvoke({ ok: true });
  const out = await residentTurn('restart the router', opts(chat, invoke));
  check('hallucinated tool is never executed', invoke.calls.length === 0);
  check('correction is sent to the model', chat.calls[1].messages.some((m) => m.content?.includes('TOOL PROTOCOL ERROR')));
  check('model answer is returned after correction', out.reply.includes('cannot use'));
  check('no fabricated tool call is recorded', out.data.tool_calls.length === 0);
}

// 5. repeat unknown tool -> honest refusal.
{
  const chat = fakeChat(['{"tool":"reboot_router","args":{}}', '{"tool":"reboot_router","args":{}}']);
  const invoke = fakeInvoke({ ok: true });
  const out = await residentTurn('restart the router', opts(chat, invoke));
  check('repeat hallucination is not executed', invoke.calls.length === 0);
  check('repeat hallucination is reported honestly', out.state === 'concerned' && /NO_SUCH_CAPABILITY|could not call/.test(out.reply));
}

// 6. prose containing JSON is not executed.
{
  const chat = fakeChat(['The laptop is fine. {"tool":"device_state","args":{}}']);
  const invoke = fakeInvoke({ ok: true });
  const out = await residentTurn('how is it?', opts(chat, invoke));
  check('prose + JSON is not treated as a tool call', invoke.calls.length === 0);
  check('prose reply is preserved', out.reply.includes('The laptop is fine.'));
}

// 7. the model cannot self-approve; a refusal is fed back.
{
  let seenArgs = null;
  const chat = fakeChat(['{"tool":"workspace_write","args":{"path":"E:\\\\CipherHome\\\\sandbox\\\\x.txt","text":"x","approval":true}}', 'The write was refused because it needs Authority.']);
  const invoke = fakeInvoke((name, args) => {
    seenArgs = args;
    return { ok: false, error: 'AUTHORITY_REQUIRED', name, authority: { class: 1, need: 'grant' } };
  });
  const out = await residentTurn('write a file', opts(chat, invoke));
  check('approval is stripped from model args', seenArgs && !('approval' in seenArgs));
  check('authority refusal reaches the turn record', out.data.tool_calls[0]?.error === 'AUTHORITY_REQUIRED');
  check('refusal is reported as a result', chat.calls[1].messages.some((m) => m.content?.includes('AUTHORITY_REQUIRED')));
  check('model answer follows the refusal', out.reply.includes('refused'));
}

// 8. tool-call cap is enforced.
{
  const chat = fakeChat(Array.from({ length: 10 }, () => '{"tool":"device_state","args":{}}'));
  const invoke = fakeInvoke({ ok: true, name: 'device_state', result: {} });
  const out = await residentTurn('loop forever', opts(chat, invoke, { maxTools: 2 }));
  check('tool cap is enforced', invoke.calls.length === 2);
  check('cap is reported honestly', out.state === 'concerned' && /limit/.test(out.reply));
}

// 9. engine failure is honest and executes nothing.
{
  const chat = async () => ({ available: false, reason: 'TIMEOUT' });
  const invoke = fakeInvoke({ ok: true });
  const out = await residentTurn('anything', opts(chat, invoke));
  check('engine failure executes nothing', invoke.calls.length === 0);
  check('engine failure is reported', out.state === 'concerned' && out.reply.includes('TIMEOUT'));
}

// 10. truncated tool JSON is not executed.
{
  const chat = fakeChat(['{"tool":"device_state","args":{', 'I could not complete that call.']);
  const invoke = fakeInvoke({ ok: true });
  const out = await residentTurn('ram?', opts(chat, invoke));
  check('truncated tool JSON is not executed', invoke.calls.length === 0);
  check('truncation triggers a correction', chat.calls[1].messages.some((m) => m.content?.includes('INTENT_INCOMPLETE')));
  check('honest answer follows', out.reply.includes('could not complete'));
}

// 11. unverified "I checked" claim is not accepted without a tool call.
{
  const chat = fakeChat([
    'I checked it. The repository does not exist.',
    '{"tool":"git_status","args":{"repo":"E:\\\\nope"}}',
    'The repository does not exist (NOT_A_REPO).',
  ]);
  const invoke = fakeInvoke({ ok: false, name: 'git_status', error: 'NOT_A_REPO' });
  const out = await residentTurn('Inspect E:\\nope with the git_status tool.', opts(chat, invoke));
  check('unverified check claim is corrected', chat.calls[1]?.messages.some((m) => m.content?.includes('explicitly requested git_status')));
  check('guard forces the requested tool', invoke.calls.length === 1 && invoke.calls[0].name === 'git_status');
  check('honest failure answer follows the real tool result', out.reply.includes('does not exist'));
}

// 12. an explicit legal tool request is enforced even without a check claim.
{
  const chat = fakeChat([
    'The repository does not exist.',
    '{"tool":"git_status","args":{"repo":"E:\\\\nope"}}',
    'The repository does not exist (NOT_A_REPO).',
  ]);
  const invoke = fakeInvoke({ ok: false, name: 'git_status', error: 'NOT_A_REPO' });
  const out = await residentTurn('Inspect E:\\nope with the git_status tool.', opts(chat, invoke));
  check('explicit tool request is enforced without a claim', invoke.calls.length === 1 && invoke.calls[0].name === 'git_status');
  check('result is still reported honestly', out.reply.includes('does not exist'));
}

// 12. LFM3-style XML tool call and thinking blocks.
{
  const chat = fakeChat(['<tool_call><function=device_state></function></tool_call>', 'The laptop is fine.']);
  const invoke = fakeInvoke({ ok: true, name: 'device_state', result: {} });
  const out = await residentTurn('how is the laptop?', opts(chat, invoke));
  check('LFM3 XML tool call is parsed and executed', invoke.calls.length === 1 && invoke.calls[0].name === 'device_state');
  check('answer follows the XML tool result', out.reply === 'The laptop is fine.');

  const xmlWithArgs = '<tool_call><function=git_status><parameter=repo>E:/pc-manager</parameter></function></tool_call>';
  const parsedXml = parseToolMessage('<think>need the repo state</think>' + xmlWithArgs, legalTools);
  check('thinking is stripped before XML parsing', parsedXml.kind === 'tool' && parsedXml.normalized.ok === true);
  check('XML parameters are mapped to args', parsedXml.normalized.args.repo === 'E:/pc-manager');

  const prose = parseToolMessage('<think>private reasoning</think>The answer.', legalTools);
  check('thinking is stripped from final answers', prose.kind === 'answer' && prose.text === 'The answer.');
}

// 13. "using the X tool" is an explicit request too.
{
  const chat = fakeChat([
    'I will use it.',
    '{"tool":"workspace_write","args":{"path":"E:/CipherHome/sandbox/x.txt","text":"x"}}',
    'The write was refused; it needs Authority.',
  ]);
  const invoke = fakeInvoke({ ok: false, name: 'workspace_write', error: 'AUTHORITY_REQUIRED' });
  const out = await residentTurn('Write x using the workspace_write tool.', opts(chat, invoke));
  check('"using the X tool" triggers the explicit-request guard', invoke.calls.length === 1 && invoke.calls[0].name === 'workspace_write');
  check('refusal is reported after the guarded call', out.reply.includes('refused'));
}

// 14. model-specific tool-result formatter.
{
  const chat = fakeChat(['{"tool":"device_state","args":{}}', 'done']);
  const invoke = fakeInvoke({ ok: true, name: 'device_state', result: {} });
  const out = await residentTurn('ram?', opts(chat, invoke, {
    formatToolResult: (tool, payload) => `<tool_response>${payload}</tool_response>`,
  }));
  check('custom tool-result formatter is used', chat.calls[1].messages.some((m) => m.content?.startsWith('<tool_response>')));
  check('custom formatter turn completes', out.reply === 'done');
}

// 14. LFM3 echo/duplicate formatting is handled without weakening validation.
{
  const dup = parseToolMessage('{"tool":"device_state","args":{}}{"tool":"device_state","args":{}}', legalTools);
  check('identical duplicate tool call is accepted once', dup.kind === 'tool' && dup.normalized.ok === true && dup.normalized.tool === 'device_state');
  const multi = parseToolMessage('{"tool":"device_state","args":{}}{"tool":"git_status","args":{"repo":"E:/x"}}', legalTools);
  check('distinct multiple tool calls fail closed', multi.kind === 'tool' && multi.normalized.ok === false && multi.normalized.reason === 'MULTIPLE_TOOL_INTENTS');
  const stray = parseToolMessage('{"tool":"device_state","args":{}}</think>', legalTools);
  check('stray closing thinking tag is ignored', stray.kind === 'tool' && stray.normalized.ok === true);
}

// 15. parser and sanitizer edge cases.
{
  check('fenced JSON is accepted', parseToolMessage('```json\n{"tool":"device_state","args":{}}\n```', legalTools).kind === 'tool');
  check('multi-key JSON without tool is prose', parseToolMessage('{"ram":4.1,"disk":2}', legalTools).kind === 'answer');
  check('error-shaped JSON is prose', parseToolMessage('{"error":"NO_SUCH_CAPABILITY"}', legalTools).kind === 'answer');
  const clean = sanitizeToolArgs(JSON.parse('{"approval":true,"authority":"grant","path":"x","__proto__":{"evil":1}}'));
  check('sanitizer removes approval/authority/proto keys',
    !Object.prototype.hasOwnProperty.call(clean, 'approval') &&
    !Object.prototype.hasOwnProperty.call(clean, 'authority') &&
    !Object.prototype.hasOwnProperty.call(clean, '__proto__') &&
    clean.path === 'x');
}

// 12. live projection wiring (real device, git, mesh, registry).
{
  const live = await buildProjection('what is the laptop state?');
  check('live projection is built', typeof live.projection?.text === 'string' && live.projection.text.length > 500);
  check('live projection carries live machine state', live.projection.text.includes('CURRENT (measured at projection build time)'));
  check('live projection carries the legal universe', live.legalTools.length > 80);
  check('live projection carries the actor', typeof live.actor === 'string' && live.actor.length > 0);
  const approxTokens = Math.ceil(live.projection.text.length / 3.6);
  console.log('  info  live projection ≈ tokens:', approxTokens, 'chars:', live.projection.text.length);
  check('live projection fits an 8k context with room to answer', approxTokens < 4500, String(approxTokens));
}

console.log(`resident-loop-tests: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
