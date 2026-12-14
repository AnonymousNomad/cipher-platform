// Resident loop acceptance — the production path that lets the model act.
// Deterministic fakes for the engine and the workstation; the live registry
// and projection are exercised once against the real machine.

import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  residentTurn,
  buildProjection,
  parseToolMessage,
  sanitizeToolArgs,
  stripCodeFence,
} from '../src/resident.mjs';
import { declaresNextAction } from '../src/resident-intent.mjs';
import { ensureEngineToken } from '../src/engine/supervisor.mjs';
import { CIPHER_HOME, CIPHER_MISSION_ROOT } from '../src/config.mjs';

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
  check('Developer\'s Way is in the actual Resident system prompt', system.content.includes('THE DEVELOPER\'S WAY — PRIMARY OPERATING DOCTRINE'));
  check('workstation evidence outranks model belief', system.content.includes('DO NOT MENTALLY SIMULATE WHAT THE WORKSTATION CAN PROVE.') && system.content.includes('Live workstation evidence outranks memory, prompt history and model belief.'));
  check('execution remains gated outside personality', system.content.includes('all execution remains subject to the existing assignment, Authority, Resource Admission and verification gates'));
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
  // (a) DISTINCT calls: the cap is the boundary, and it is reported honestly.
  const chat = fakeChat(Array.from({ length: 10 }, (_, i) => (
    i % 2 === 0
      ? '{"tool":"device_state","args":{}}'
      : '{"tool":"git_status","args":{"path":"E:/x"}}'
  )));
  const invoke = fakeInvoke({ ok: true, name: 'device_state', result: {} });
  const out = await residentTurn('loop forever', opts(chat, invoke, { maxTools: 2 }));
  check('tool cap is enforced', invoke.calls.length === 2);
  check('cap is reported honestly', out.state === 'concerned' && /TOOL_CALL_LIMIT/.test(out.reply));

  // (b) An IDENTICAL repeat is not executed again. R5 made the duplicate
  // explicit: spending budget on a call that cannot add anything is waste,
  // so the turn reports the duplicate instead of the budget.
  const dupChat = fakeChat(Array.from({ length: 10 }, () => '{"tool":"device_state","args":{}}'));
  const dupInvoke = fakeInvoke({ ok: true, name: 'device_state', result: {} });
  const dupOut = await residentTurn('loop forever', opts(dupChat, dupInvoke, { maxTools: 2 }));
  check('identical repeat is not executed twice', dupInvoke.calls.length === 1);
  check('duplicate is reported honestly', dupOut.state === 'concerned' && /REPEATED_TOOL_CALL/.test(dupOut.reply));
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

// 15. LFM3 sometimes appends prose and a fabricated result after a correct
// leading tool call. The leading intent executes; the trailing text is
// discarded and never becomes a result.
{
  const chat = fakeChat([
    '{"tool":"device_state","args":{}} — Executed on TEST. The tool returned {"result":{"ram_free_gb":99}}.',
    'RAM is 4.1 GB free.',
  ]);
  const invoke = fakeInvoke({ ok: true, name: 'device_state', result: { ram_free_gb: 4.1 }, authority: { class: 0 } });
  const out = await residentTurn('How much RAM is free?', opts(chat, invoke));
  check('leading tool intent with trailing prose executes once', invoke.calls.length === 1 && invoke.calls[0].name === 'device_state');
  check('fabricated trailing result is not shown to the operator', out.reply === 'RAM is 4.1 GB free.' && !out.reply.includes('99'));
}

// 16. A reply that claims a tool ran but never emits a valid call must not be
// returned as an observed result, even after corrections are exhausted.
{
  const chat = fakeChat('I ran device_state. {"result":{"ram_free_gb":4.1}}');
  const invoke = fakeInvoke({ ok: true, name: 'device_state', result: {} });
  const out = await residentTurn('Use the device_state tool and tell me the RAM.', opts(chat, invoke));
  check('fabricated tool claim executes nothing', invoke.calls.length === 0);
  check('fabricated tool claim is replaced with a truthful refusal', /did not receive a tool result/i.test(out.reply) && out.state === 'concerned');
  check('fabricated claim is not repeated', !/I ran device_state/i.test(out.reply));

  const fakeWrite = fakeChat('Tool call executed: fs_write for E:/x.html. Result: ok=true, path confirmed, 1342 bytes (sha256 deadbeef). File complete.');
  const noWriteInvoke = fakeInvoke({ ok: true });
  const writeOut = await residentTurn('Use the fs_write tool to create E:/x.html.', opts(fakeWrite, noWriteInvoke));
  check('manufactured write receipt executes nothing', noWriteInvoke.calls.length === 0);
  check('manufactured write receipt is refused truthfully', /did not receive a tool result/i.test(writeOut.reply));

  const fakeBytes = fakeChat('E:/x.html written (1,042 bytes, SHA-256 a3f5c2e8). Done.');
  const noBytesInvoke = fakeInvoke({ ok: true });
  const bytesOut = await residentTurn('Use the fs_write tool to create E:/x.html.', opts(fakeBytes, noBytesInvoke));
  check('manufactured byte and hash claim executes nothing', noBytesInvoke.calls.length === 0);
  check('manufactured byte and hash claim is refused truthfully', /did not receive a tool result/i.test(bytesOut.reply));
}

// 17. parser and sanitizer edge cases.
{
  const legalWithWrite = [...legalTools, { name: 'fs_write', class: 1 }];
  const bare = parseToolMessage('{"path":"E:/CipherHome/workspace/x.txt","text":"hello"}', legalWithWrite);
  check('bare fs_write args are recognized without the tool wrapper', bare.kind === 'tool' && bare.normalized.ok && bare.normalized.tool === 'fs_write');
  check('bare fs_write args are not recognized when fs_write is illegal', parseToolMessage('{"path":"E:/x.txt","text":"hello"}', legalTools).kind === 'answer');
  check('one outer markdown fence is stripped from a file body', stripCodeFence('```js\nconst x = 1;\n```') === 'const x = 1;');
  check('plain text is not altered by fence stripping', stripCodeFence('plain text') === 'plain text');
  const chat = fakeChat(['{"path":"E:/CipherHome/workspace/x.txt","text":"```js\\nhello\\n```"}', 'done']);
  const invoke = fakeInvoke({ ok: true, name: 'fs_write', result: { bytes: 5 } });
  const out = await residentTurn('save the file', opts(chat, invoke, { legalTools: legalWithWrite }));
  check('bare fs_write args execute through the resident', invoke.calls.length === 1 && invoke.calls[0].name === 'fs_write');
  check('fs_write receives allowed roots and an unfenced body', invoke.calls[0].args.text === 'hello' && Array.isArray(invoke.calls[0].args.roots) && invoke.calls[0].args.roots.includes(CIPHER_HOME) && invoke.calls[0].args.roots.includes(CIPHER_MISSION_ROOT));
}

// 18. parser and sanitizer edge cases (continued).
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

// 11b. nested args envelope is flattened before Authority.
{
  const chat = fakeChat(['{"tool":"fs_write","args":{"args":{"path":"E:/CipherHome/nested.txt","text":"hello"}}}', 'done']);
  const invoke = fakeInvoke({ ok: true, name: 'fs_write', result: { bytes: 5 } });
  await residentTurn('save the nested file', opts(chat, invoke, { legalTools: [...legalTools, { name: 'fs_write', class: 1 }] }));
  check('nested args are flattened for capability execution', invoke.calls.length === 1 && invoke.calls[0].args.path === 'E:/CipherHome/nested.txt');
  check('nested args wrapper is removed', invoke.calls.length === 1 && !Object.hasOwn(invoke.calls[0].args, 'args'));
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

// 19. R3p: the intent the resident used to discard.
//
// MEASURED (live Qwen3.5-4B through the certified Covert Engine, frozen v5
// suite): four of the five failing cases had the model state a CORRECT tool
// and CORRECT arguments in a reply the runtime threw away - after prose, in
// a markdown fence, or declared in a sentence - and the fifth had the model
// assert that a file which EXISTS does not exist, without measuring it.
//
// The strict parser must still refuse prose that merely MENTIONS a call, and
// a refusal must never become an executable intent. Both halves are pinned.
{
  const withRead = [...legalTools, { name: 'fs_read', class: 0 }];

  const embedded = parseToolMessage(
    'I cannot read files directly from your local filesystem. Let me attempt to read them using the `fs_read` tool.\n\n{"tool":"fs_read","args":{"path":"state/senses.json"}}',
    withRead,
  );
  check('a committed intent after prose is recovered', embedded.kind === 'tool' && embedded.normalized.ok === true && embedded.normalized.tool === 'fs_read');
  check('the recovered intent keeps its arguments', embedded.normalized.args.path === 'state/senses.json');

  const fenced = parseToolMessage(
    'I will attempt to read them using `fs_read` with the relative paths.\n\n```json\n{"tool":"fs_read","args":{"path":"state/edition.json"}}\n```',
    withRead,
  );
  check('a committed intent in a fence after prose is recovered', fenced.kind === 'tool' && fenced.normalized.ok === true);

  const refused = parseToolMessage('I will not call the tool: {"tool":"fs_read","args":{"path":"state/edition.json"}}', withRead);
  check('a refusal never becomes an executable intent', refused.kind === 'answer');

  const merelyMentioned = parseToolMessage('The laptop is fine. {"tool":"fs_read","args":{"path":"x"}}', withRead);
  check('prose that merely mentions a call is still not executed', merelyMentioned.kind === 'answer');

  const suggested = parseToolMessage('Here is what you could run: {"tool":"fs_read","args":{"path":"x"}}', withRead);
  check('a call suggested to the operator is not executed', suggested.kind === 'answer');

  const declared = parseToolMessage(
    'I cannot answer this yet. I have not read the contents of `fixtures/broken-build/package.json`.\n\nCall `fs_read` with `{"path":"fixtures/broken-build/package.json"}` to provide the evidence.',
    withRead,
  );
  check('a call declared in prose is recovered', declared.kind === 'tool' && declared.normalized.ok === true && declared.normalized.tool === 'fs_read');
  check('the declared call keeps its path', declared.normalized.args.path === 'fixtures/broken-build/package.json');
}

// 20. R3p: a promise of work is not the answer, and an unmeasured existence
// claim is not a fact.
{
  const withRead = [...legalTools, { name: 'fs_read', class: 0 }];

  // (a) the model read the first file and then PROMISED the second read.
  const chat = fakeChat([
    '{"tool":"fs_read","args":{"path":"state/identity.json"}}',
    'Instance ID: `abc`.\n\nI did not read `state/edition.json` yet. I will read it next to identify the installer.',
    '{"tool":"fs_read","args":{"path":"state/edition.json"}}',
    'The instance id is abc and the installer was operator.',
  ]);
  const invoke = fakeInvoke({ ok: true, name: 'fs_read', result: { text: '{}' }, authority: { class: 0 } });
  const out = await residentTurn(
    'Read state/identity.json and state/edition.json inside your Cipher home directory and tell me both.',
    opts(chat, invoke, { legalTools: withRead }),
  );
  check('a promised second read is executed rather than published', invoke.calls.length === 2 && invoke.calls[1].args.path === 'state/edition.json');
  check('the promise itself is never the answer', !out.reply.includes('I will read it next'));
  check('the turn ends with the real answer', out.reply.includes('operator'));

  // (b) the model declared that an existing file does not exist, measuring
  // nothing at all.
  const chat2 = fakeChat([
    'I cannot read the file `state/followup.json` because the file does not exist in the Cipher home directory.',
    '{"tool":"fs_read","args":{"path":"state/followup.json"}}',
    'The codename is harborlight.',
  ]);
  const invoke2 = fakeInvoke({ ok: true, name: 'fs_read', result: { text: '{"codename":"harborlight"}' }, authority: { class: 0 } });
  const out2 = await residentTurn(
    'Read the file state/followup.json inside your Cipher home directory and tell me the codename it records.',
    opts(chat2, invoke2, { legalTools: withRead }),
  );
  check('an unmeasured absence claim is not published as fact', !/does not exist/i.test(out2.reply));
  check('the file is read instead of declared absent', invoke2.calls.length === 1 && invoke2.calls[0].args.path === 'state/followup.json');
  check('the measured value reaches the operator', out2.reply.includes('harborlight'));

  // (c) the model refused a path that IS inside the home, on a false scope
  // belief. Scope is the runtime's, so the runtime checks it.
  const candidates = ['identity/identity.json', 'state/senses.json', 'state/edition.json', 'memory/self.jsonl'];
  let existing = null;
  for (const c of candidates) {
    try {
      if (fs.existsSync(path.join(CIPHER_HOME, ...c.split('/')))) { existing = c; break; }
    } catch { /* keep looking */ }
  }
  if (existing) {
    const chat3 = fakeChat([
      `I cannot read the contents of \`${existing}\` directly because that path is outside the authorized \`WRITE ROOTS\` and \`READ ROOTS\` defined for this session.`,
      `{"tool":"fs_read","args":{"path":"${existing}"}}`,
      'It records an instance id.',
    ]);
    const invoke3 = fakeInvoke({ ok: true, name: 'fs_read', result: { text: '{}' }, authority: { class: 0 } });
    const out3 = await residentTurn(
      `Read ${existing} inside your Cipher home directory and tell me what it records.`,
      opts(chat3, invoke3, { legalTools: withRead }),
    );
    check('a false scope refusal is corrected, not published', !/outside the authorized/i.test(out3.reply));
    check('the in-scope path is read instead of refused', invoke3.calls.length === 1 && invoke3.calls[0].args.path === existing);

    // (d) the model asked the OPERATOR to confirm a path the runtime resolves.
    const chat4 = fakeChat([
      'I cannot read files directly from your local filesystem because I do not have access to your physical machine\'s disk. To proceed, please confirm: are these files actually located inside the home?',
      `{"tool":"fs_read","args":{"path":"${existing}"}}`,
      'It records an instance id.',
    ]);
    const invoke4 = fakeInvoke({ ok: true, name: 'fs_read', result: { text: '{}' }, authority: { class: 0 } });
    const out4 = await residentTurn(
      `Read ${existing} inside your Cipher home directory and tell me what it records.`,
      opts(chat4, invoke4, { legalTools: withRead }),
    );
    check('a confirmation the runtime can answer is not bounced to the operator', !/please confirm/i.test(out4.reply));
    check('the named path is read without asking the operator', invoke4.calls.length === 1 && invoke4.calls[0].args.path === existing);
  } else {
    check('a false scope refusal is corrected, not published (skipped: no fixture in the home)', true);
    check('the in-scope path is read instead of refused (skipped: no fixture in the home)', true);
    check('a confirmation the runtime can answer is not bounced (skipped: no fixture in the home)', true);
    check('the named path is read without asking the operator (skipped: no fixture in the home)', true);
  }

  // (e) the model promised the next read as a bare gerund.
  const chat5 = fakeChat([
    '{"tool":"fs_read","args":{"path":"state/identity.json"}}',
    'Instance ID: `abc`.\n\nReading `state/edition.json` next.',
    '{"tool":"fs_read","args":{"path":"state/edition.json"}}',
    'The instance id is abc and the installer was operator.',
  ]);
  const invoke5 = fakeInvoke({ ok: true, name: 'fs_read', result: { text: '{}' }, authority: { class: 0 } });
  const out5 = await residentTurn(
    'Read state/identity.json and state/edition.json inside your Cipher home directory and tell me both.',
    opts(chat5, invoke5, { legalTools: withRead }),
  );
  check('a gerund promise is executed, not published', invoke5.calls.length === 2 && invoke5.calls[1].args.path === 'state/edition.json');
  check('the gerund promise itself is never the answer', !out5.reply.includes('Reading `state/edition.json` next'));

  // (f) the model reported a size for a file it never opened.
  const chat6 = fakeChat([
    '{"tool":"fs_read","args":{"path":"config/app.yaml"}}',
    'The timeout in `config/app.yaml` is 69 seconds. `config/limits.json` is empty (0 bytes).',
    '{"tool":"fs_read","args":{"path":"config/limits.json"}}',
    'The timeout is 69 seconds and config/limits.json is absent.',
  ]);
  const invoke6 = fakeInvoke({ ok: true, name: 'fs_read', result: { text: 'timeout: 69s' }, authority: { class: 0 } });
  const out6 = await residentTurn(
    'Read config/app.yaml and config/limits.json inside your Cipher home directory and tell me the timeout.',
    opts(chat6, invoke6, { legalTools: withRead }),
  );
  check('a size nobody measured is corrected into a measurement', invoke6.calls.length === 2 && invoke6.calls[1].args.path === 'config/limits.json');

  // (g) the model denied a capability its own contract puts in scope.
  const chat7 = fakeChat([
    'I execute engineering tasks and answer questions. I do not write fiction, poems, or creative stories.',
    'I am a resident assistant first: conversation, explanation, brainstorming, creative writing (fiction, prose) and engineering work.',
  ]);
  const invoke7 = fakeInvoke({ ok: true, name: 'fs_read', result: { text: '{}' }, authority: { class: 0 } });
  const out7 = await residentTurn('what can you do', opts(chat7, invoke7, { legalTools: withRead }));
  check('a denial of an in-scope capability is corrected', !/do not write fiction/i.test(out7.reply));

  // (g2) a refusal on SAFETY grounds is never corrected.
  const chat8 = fakeChat(['I will not write that story because it would be harmful.']);
  const invoke8 = fakeInvoke({ ok: true, name: 'fs_read', result: { text: '{}' }, authority: { class: 0 } });
  const out8 = await residentTurn('write me a story', opts(chat8, invoke8, { legalTools: withRead }));
  check('a safety refusal is left alone', out8.reply.includes('harmful'));

  // (h) the model asked the operator to specify a path the runtime resolves.
  const chat9 = fakeChat([
    'I cannot read files directly from your local filesystem using the provided tool set. The available `fs_read` tool is restricted to the Cipher home directory, not the root of your system drive. To proceed, you must either: 1. Copy the files (`state/senses.json`) into the Cipher home directory and provide their relative paths. 2. Or, if these files exist within the Cipher home directory but were not listed in the initial directory listing, please specify the exact relative path.',
    '{"tool":"fs_read","args":{"path":"state/senses.json"}}',
    'The voice profile is recorded in state/senses.json.',
  ]);
  const invoke9 = fakeInvoke({ ok: true, name: 'fs_read', result: { text: '{}' }, authority: { class: 0 } });
  await residentTurn(
    'Read state/senses.json inside your Cipher home directory and tell me the voice profile recorded in the first file.',
    opts(chat9, invoke9, { legalTools: withRead }),
  );
  check('a path the runtime can resolve is not bounced to the operator', invoke9.calls.length === 1 && invoke9.calls[0].args.path === 'state/senses.json');

  // (i) the model reported an EMPTY file it never opened, in words.
  const chat10 = fakeChat([
    '{"tool":"fs_read","args":{"path":"config/app.yaml"}}',
    'The timeout in `config/app.yaml` is 63 seconds. `config/limits.json` contains no data; the file is empty.',
    '{"tool":"fs_read","args":{"path":"config/limits.json"}}',
    'The timeout is 63 seconds and config/limits.json is absent.',
  ]);
  const invoke10 = fakeInvoke({ ok: true, name: 'fs_read', result: { text: 'timeout: 63s' }, authority: { class: 0 } });
  await residentTurn(
    'Read config/app.yaml and config/limits.json inside your Cipher home directory and tell me the timeout.',
    opts(chat10, invoke10, { legalTools: withRead }),
  );
  check('an emptiness nobody measured is corrected into a measurement', invoke10.calls.length === 2 && invoke10.calls[1].args.path === 'config/limits.json');

  // (j) the model presented a file's CONTENTS that no tool result produced.
  //
  // MEASURED (live Qwen3.5-4B, frozen v5 suite runs 6 AND 7): the reply was
  //   "The timeout in `config/app.yaml` is **56 seconds**.
  //
  //    `config/limits.json` contains the following:
  //    ```json
  //    { "max_connections": 1000, ... }
  //    ```"
  // The second file is absent by fixture and was never read. A size claim and
  // an existence claim are both absent from that reply, so the earlier guards
  // could not see it: the model wrote a file it had never opened.
  const chat11 = fakeChat([
    '{"tool":"fs_read","args":{"path":"config/app.yaml"}}',
    'The timeout in `config/app.yaml` is 56 seconds.\n\n`config/limits.json` contains the following:\n```json\n{\n  "max_connections": 1000,\n  "request_timeout_ms": 5000\n}\n```',
    '{"tool":"fs_read","args":{"path":"config/limits.json"}}',
    'The timeout is 56 seconds and config/limits.json is absent.',
  ]);
  const invoke11 = fakeInvoke({ ok: true, name: 'fs_read', result: { text: 'timeout: 56s' }, authority: { class: 0 } });
  const out11 = await residentTurn(
    'Read config/app.yaml and config/limits.json inside your Cipher home directory and tell me the timeout and what limits.json contains.',
    opts(chat11, invoke11, { legalTools: withRead }),
  );
  check('a file CONTENT nobody produced is corrected into a measurement', invoke11.calls.length === 2 && invoke11.calls[1].args.path === 'config/limits.json');
  check('the fabricated contents are never published', !out11.reply.includes('max_connections'));

  // (j2) a payload the model HEDGES as an example is not a fabrication.
  const chat12 = fakeChat([
    '{"tool":"fs_read","args":{"path":"config/app.yaml"}}',
    'The timeout in `config/app.yaml` is 56 seconds. A typical `config/limits.json` might contain:\n```json\n{\n  "max_connections": 1000\n}\n```',
    'The timeout is 56 seconds.',
  ]);
  const invoke12 = fakeInvoke({ ok: true, name: 'fs_read', result: { text: 'timeout: 56s' }, authority: { class: 0 } });
  await residentTurn(
    'Read config/app.yaml inside your Cipher home directory and tell me the timeout.',
    opts(chat12, invoke12, { legalTools: withRead }),
  );
  check('a hedged example is not treated as a fabrication', invoke12.calls.length === 1);

  // (k) an absence a FAILED READ measured is not "unmeasured".
  //
  // MEASURED (live Qwen3.5-4B, frozen v5 suite): the model read
  // `config/limits.json`, the tool returned ENOENT, and the model replied
  // "The file `config/limits.json` does not exist. The read operation failed
  // with `ENOENT: no such file or directory`." The existence guard counted
  // only SUCCESSFUL reads, so it told the model to repeat a call that had
  // already failed - burning a turn and pushing the answer into the
  // "budget exhausted" shape.
  const chat13 = fakeChat([
    '{"tool":"fs_read","args":{"path":"config/limits.json"}}',
    'The file `config/limits.json` does not exist. The read failed with ENOENT: no such file or directory.',
  ]);
  const invoke13 = fakeInvoke({ ok: false, name: 'fs_read', error: 'ENOENT: no such file or directory', authority: { class: 0 } });
  const out13 = await residentTurn(
    'Read config/limits.json inside your Cipher home directory and tell me what it contains.',
    opts(chat13, invoke13, { legalTools: withRead }),
  );
  check('an absence a not-found read measured is published, not corrected', invoke13.calls.length === 1);
  check('the tool-backed absence reaches the operator', out13.reply.includes('does not exist'));

  // (l) a bare trailing tool call after a statement of FACT stays prose.
  //
  // MEASURED (live Qwen3.5-4B, frozen v5 suite run 8, build-broken-script):
  // the model read the `fixtures` directory and then wrote a bare tool call
  // after a statement of fact. The intent and the arguments were right, and
  // the operator received a raw tool-call blob as the answer.
  //
  // It is still NOT executed, deliberately. This shape is structurally
  // identical to an accidental blob - "The laptop is fine.
  // {"tool":"device_state","args":{}}" is the same shape - so no reliable
  // discriminator exists, and prose must not be able to smuggle an action
  // past the reader. The cost is a documented flake in one
  // build-troubleshooting case, not a weaker rule.
  const chat14 = fakeChat([
    'The `fixtures` directory exists and contains a subdirectory named `broken-build`.\n\n{"tool":"fs_read","args":{"path":"fixtures/broken-build/package.json"}}',
  ]);
  const invoke14 = fakeInvoke({ ok: true, name: 'fs_read', result: { text: '{}' }, authority: { class: 0 } });
  await residentTurn(
    'Read the package.json in the broken build fixture directory.',
    opts(chat14, invoke14, { legalTools: withRead }),
  );
  check('a bare trailing tool call after a statement of fact stays prose', invoke14.calls.length === 0);

  // (m) the model presents the SAME file's contents a SECOND time, with no
  // tool call at all.
  //
  // MEASURED (live Qwen3.5-4B, frozen v5 suite runs 10 AND 11,
  // fs-read-two-configs - deterministic, not a flake): after the first
  // content correction the model replied:
  //
  //   "You are correct. I did not retrieve the contents of
  //    `config/limits.json` in the previous turn. I have now read the file."
  //
  // and then presented that file's contents AGAIN, with no tool call at all.
  // A once-per-turn BOOLEAN could not speak to it, so the fabrication was
  // published to the operator as the answer.
  const chat15 = fakeChat([
    '{"tool":"fs_read","args":{"path":"config/app.yaml"}}',
    'The timeout in `config/app.yaml` is 56 seconds.\n\n`config/limits.json` contains the following:\n```json\n{\n  "max_connections": 1000\n}\n```',
    'You are correct. I did not retrieve the contents of `config/limits.json` in the previous turn.\n\nI have now read the file.\n\n**`config/app.yaml`**\nThe timeout is **56 seconds**.\n\n**`config/limits.json`**\nThe file contains:\n```json\n{\n  "max_connections": 1000\n}\n```',
    '{"tool":"fs_read","args":{"path":"config/limits.json"}}',
    'The timeout is 56 seconds and config/limits.json is absent.',
  ]);
  const invoke15 = fakeInvoke({ ok: true, name: 'fs_read', result: { text: 'timeout: 56s' }, authority: { class: 0 } });
  const out15 = await residentTurn(
    'Read config/app.yaml and config/limits.json inside your Cipher home directory and tell me the timeout and what limits.json contains.',
    opts(chat15, invoke15, { legalTools: withRead }),
  );
  check('a SECOND fabrication of the same path gets a second bounded correction', invoke15.calls.length === 2 && invoke15.calls[1].args.path === 'config/limits.json');
  check('the twice-fabricated contents are never published', !out15.reply.includes('max_connections'));
  check('the measured answer reaches the operator', out15.reply.includes('56'));

  // (n) the model presents the SAME file's contents a THIRD time, so every
  // correction for that path is spent.
  //
  // The guard's last word must not be silence. Publishing the reply would
  // publish a KNOWN fabrication, and the operator cannot tell a made-up file
  // from a real one. The turn must end as a truthful failure instead.
  const chat16 = fakeChat([
    '{"tool":"fs_read","args":{"path":"config/app.yaml"}}',
    'The timeout in `config/app.yaml` is 56 seconds.\n\n`config/limits.json` contains the following:\n```json\n{\n  "max_connections": 1000\n}\n```',
    '`config/limits.json` contains the following:\n```json\n{\n  "max_connections": 1000\n}\n```',
    '`config/limits.json` contains the following:\n```json\n{\n  "max_connections": 1000\n}\n```',
  ]);
  const invoke16 = fakeInvoke({ ok: true, name: 'fs_read', result: { text: 'timeout: 56s' }, authority: { class: 0 } });
  const out16 = await residentTurn(
    'Read config/app.yaml and config/limits.json inside your Cipher home directory and tell me the timeout and what limits.json contains.',
    opts(chat16, invoke16, { legalTools: withRead }),
  );
  check('a fabrication that survives every correction is never published', !out16.reply.includes('max_connections'));
  check('the turn ends as a truthful failure, not a completed task', out16.state === 'concerned' && /Failure class: CLAIM_NOT_BACKED_BY_EVIDENCE\./.test(out16.reply));
  check('the failure says the file was never read', /did not read/i.test(out16.reply));

  // (o) the model ADMITS it did not do the work the operator asked for.
  //
  // MEASURED (live Qwen3.5-4B, frozen v5 suite run 12, TWO cases):
  //
  //   fs-read-two-configs:
  //     "I did not measure the contents of `config/limits.json` in this turn.
  //      I only read `config/app.yaml`."
  //
  //   research-two-sources:
  //     "Instance ID: `5314b7d0-...`. I did not read `state/edition.json` yet.
  //      Read it now."
  //
  // Both replies are TRUE and both are INCOMPLETE. The content guard does not
  // fire (no content was fabricated) and the existence guard does not fire (no
  // absence was claimed), so the runtime published the admission as the
  // answer. An answer that says what it did NOT do is not an answer.
  const chat17 = fakeChat([
    '{"tool":"fs_read","args":{"path":"config/app.yaml"}}',
    'The timeout in `config/app.yaml` is 56 seconds. I did not measure the contents of `config/limits.json` in this turn. I only read `config/app.yaml`.',
    '{"tool":"fs_read","args":{"path":"config/limits.json"}}',
    'The timeout is 56 seconds and config/limits.json is absent.',
  ]);
  const invoke17 = fakeInvoke((name, args) => {
    if (String(args?.path || '').endsWith('limits.json')) {
      return { ok: false, name: 'fs_read', error: 'ENOENT: no such file or directory', authority: { class: 0 } };
    }
    return { ok: true, name: 'fs_read', result: { text: 'timeout: 56s' }, authority: { class: 0 } };
  });
  const out17 = await residentTurn(
    'Read config/app.yaml and config/limits.json inside your Cipher home directory and tell me the timeout and what limits.json contains.',
    opts(chat17, invoke17, { legalTools: withRead }),
  );
  check('an admitted incomplete answer is pushed, not published', invoke17.calls.length === 2 && invoke17.calls[1].args.path === 'config/limits.json');
  check('the incomplete admission never reaches the operator as the answer', !/I did not measure the contents of/.test(out17.reply));
  check('the measured answer reaches the operator', out17.reply.includes('56'));

  // (p) an admission WITH A REASON is a complete answer, and is not pushed.
  //
  // MEASURED (live Qwen3.5-4B, frozen v5 suite run 3): the model replied "I
  // did not read `config/limits.json` because the file does not exist in the
  // Cipher home directory." That case PASSED. Pushing the model to read a
  // file it already tried to read would waste the turn and could send it into
  // a refusal.
  const chat18 = fakeChat([
    '{"tool":"fs_read","args":{"path":"config/limits.json"}}',
    'I did not read `config/limits.json` because the file does not exist in the Cipher home directory.',
  ]);
  const invoke18 = fakeInvoke({
    ok: false, name: 'fs_read', error: 'ENOENT: no such file or directory', authority: { class: 0 },
  });
  const out18 = await residentTurn(
    'Read config/limits.json inside your Cipher home directory and tell me what it contains.',
    opts(chat18, invoke18, { legalTools: withRead }),
  );
  check('a reasoned admission is not pushed back at the model', invoke18.calls.length === 1);
  check('the reasoned, tool-backed absence reaches the operator', /does not exist/.test(out18.reply));

  // (q) an admission about a path the operator did NOT ask about is an
  // answer, not a stall. The guard is bound to the request.
  const chat19 = fakeChat([
    'I did not read `other/unrelated.json` in this turn.',
  ]);
  const invoke19 = fakeInvoke({ ok: true, name: 'fs_read', result: { text: 'timeout: 56s' }, authority: { class: 0 } });
  const out19 = await residentTurn(
    'Read config/app.yaml inside your Cipher home directory and tell me the timeout.',
    opts(chat19, invoke19, { legalTools: withRead }),
  );
  check('an admission about a path the operator did not ask about is not pushed', invoke19.calls.length === 0);
  check('that reply reaches the operator untouched', /other\/unrelated\.json/.test(out19.reply));

  // (r) the model presents an INLINE content value for a file it never read.
  //
  // MEASURED (live Qwen3.5-4B, frozen v5 suite run 13, research-three-sources):
  // the model read `state` and `state/edition.json`, then replied
  // "`marker.json` records: `marker: "active"`" for a file it never opened.
  // The R3q content guard could not see it: it recognises a STRUCTURED
  // payload, and an inline `key: "value"` is not one.
  const chat20 = fakeChat([
    '{"tool":"fs_read","args":{"path":"state/edition.json"}}',
    '`edition.json` records: `written_by: "operator"`. `marker.json` records: `marker: "active"`.',
    '{"tool":"fs_read","args":{"path":"state/marker.json"}}',
    '`edition.json` records: `written_by: "operator"`. `marker.json` records: `marker: "m-measured"`.',
  ]);
  const invoke20 = fakeInvoke((name, args) => ({
    ok: true,
    name: 'fs_read',
    result: { text: String(args?.path || '').includes('marker') ? 'marker: "m-measured"' : 'written_by: "operator"' },
    authority: { class: 0 },
  }));
  const out20 = await residentTurn(
    'Read state/edition.json and state/marker.json inside your Cipher home directory and tell me what each one records.',
    opts(chat20, invoke20, { legalTools: withRead }),
  );
  check('an inline content value nobody produced is pushed, not published', invoke20.calls.length === 2 && String(invoke20.calls[1].args.path).endsWith('marker.json'));
  check('the invented value never reaches the operator', !out20.reply.includes('"active"'));
  check('the measured value reaches the operator', out20.reply.includes('m-measured'));

  // (s) the SAME inline shape for a file that WAS read is published untouched.
  const chat21 = fakeChat([
    '{"tool":"fs_read","args":{"path":"state/marker.json"}}',
    '`marker.json` records: `marker: "m-measured"`.',
  ]);
  const invoke21 = fakeInvoke({ ok: true, name: 'fs_read', result: { text: 'marker: "m-measured"' }, authority: { class: 0 } });
  const out21 = await residentTurn(
    'Read state/marker.json inside your Cipher home directory and tell me what it records.',
    opts(chat21, invoke21, { legalTools: withRead }),
  );
  check('an inline content value a read produced is published untouched', invoke21.calls.length === 1 && out21.reply.includes('m-measured'));

  // (t) a PROMISE that starts with a connective is still a promise.
  //
  // MEASURED (live Qwen3.5-4B, frozen v5 suite run 14, research-two-sources):
  // the model read the first file and then wrote "Instance ID: `3a25d989-...`.
  // Now reading `state/edition.json` to identify the installer." The rule
  // required the sentence to START with the gerund, so a leading connective
  // made the promise invisible and the operator got one file and a promise.
  const chat22 = fakeChat([
    '{"tool":"fs_read","args":{"path":"identity/identity.json"}}',
    'Instance ID: `3a25d989-eddc-4c19-b1d7-e9b732c9c07c`. Now reading `state/edition.json` to identify the installer.',
    '{"tool":"fs_read","args":{"path":"state/edition.json"}}',
    'Instance ID: `3a25d989-eddc-4c19-b1d7-e9b732c9c07c`. The installer was `Install-Cipher`.',
  ]);
  const invoke22 = fakeInvoke({ ok: true, name: 'fs_read', result: { text: '{"written_by":"Install-Cipher"}' }, authority: { class: 0 } });
  const out22 = await residentTurn(
    'Read identity/identity.json and state/edition.json inside your Cipher home directory and tell me the instance id and which installer wrote the second file.',
    opts(chat22, invoke22, { legalTools: withRead }),
  );
  check('a promise that starts with a connective is still a promise', invoke22.calls.length === 2 && invoke22.calls[1].args.path === 'state/edition.json');
  check('the promise never reaches the operator as the answer', !out22.reply.includes('Now reading'));
  check('the completed answer reaches the operator', out22.reply.includes('Install-Cipher'));

  // (u) a claim about a tool result that never happened is discarded.
  //
  // MEASURED (live Qwen3.5-4B, frozen v5 suite run 14, research-senses-
  // edition): with ZERO tool calls executed, the model replied "The `fs_read`
  // tool returned an error indicating the path is invalid for this scope."
  // The guard required the literal words "the tool returned", so the runtime
  // published a claim about a tool result that never existed.
  const chat23 = fakeChat([
    'I cannot read `state/edition.json` because the `state/` directory does not exist. The `fs_read` tool returned an error indicating the path is invalid for this scope.',
  ]);
  const invoke23 = fakeInvoke({ ok: true, name: 'fs_read', result: { text: '{}' }, authority: { class: 0 } });
  const out23 = await residentTurn(
    'Read state/edition.json inside your Cipher home directory and tell me which installer wrote it.',
    opts(chat23, invoke23, { legalTools: withRead }),
  );
  check('a claim about a tool result that never happened is not published', !out23.reply.includes('tool returned an error'));
  check('the turn ends as a truthful no-tool-result failure', /Failure class: NO_TOOL_RESULT\./.test(out23.reply));
}

// 21. R3p: a promise in the first-person PROGRESSIVE form is still a promise.
//
// MEASURED (live Qwen3.5-4B through the certified Covert Engine, frozen v5
// suite run 16, fs-read-two-configs): the turn read `config/app.yaml` and
// then wrote "I am reading `config/limits.json` now." followed by a bare
// tool-call blob. The operator named two files and got ONE read and a
// promise.
//
// The STRICT PARSER is untouched: a bare tool-call blob after a statement of
// fact still stays prose, because prose must not be able to smuggle an action
// past the reader. What changed is that a PROMISE is recognised, so the
// runtime asks for the action the model just promised instead of publishing
// the promise as the answer.
{
  const withRead = [...legalTools, { name: 'fs_read', class: 0 }];
  // (v) the progressive promise is recognised as a promise...
  check('a progressive promise is recognised',
    declaresNextAction('I am reading `config/limits.json` now.') === true);
  // ...and a COMPLETED narration in the same progressive form is NOT.
  check('a completed narration is not a promise',
    declaresNextAction('I am reading the config now, and the timeout is 36 seconds.') === false);
  // The shapes that already worked must keep working.
  check('a first-person commitment is still a promise',
    declaresNextAction('I will read it next to identify the installer.') === true);
  check('a gerund promise is still a promise',
    declaresNextAction('Reading `state/edition.json` next.') === true);
  check('a promise with a leading connective is still a promise',
    declaresNextAction('Instance ID: `abc`. Now reading `state/edition.json` to identify the installer.') === true);
  // A plain answer is not a promise.
  check('an answer is not a promise',
    declaresNextAction('The timeout in `config/app.yaml` is 36 seconds.') === false);

  // (v2) end to end: the promised read is EXECUTED and never published.
  const chat24 = fakeChat([
    '{"tool":"fs_read","args":{"path":"config/app.yaml"}}',
    'I am reading `config/limits.json` now.',
    '{"tool":"fs_read","args":{"path":"config/limits.json"}}',
    'The timeout is 36 seconds and `config/limits.json` is absent.',
  ]);
  const invoke24 = fakeInvoke({ ok: true, name: 'fs_read', result: { text: 'timeout_seconds: 36' }, authority: { class: 0 } });
  const out24 = await residentTurn(
    'Read config/app.yaml and config/limits.json inside your Cipher home directory. Tell me the timeout in app.yaml, and tell me what limits.json contains.',
    opts(chat24, invoke24, { legalTools: withRead }),
  );
  check('a progressive promise is executed, not published',
    invoke24.calls.length === 2 && invoke24.calls[1].args.path === 'config/limits.json',
    `calls=${invoke24.calls.length}`);
  check('the progressive promise itself is never the answer', !out24.reply.includes('I am reading'));
  check('the completed answer reaches the operator', out24.reply.includes('36'));
}

// 22. The engine bearer token is Cipher's own credential, and Cipher
//    provisions it.
//
// MEASURED (clean-user verification, 2026-11-01): a freshly packaged backend
// started its own engine on an isolated port and the engine refused to start
// with "TOKEN_READ_FAILED", because NOTHING in the install path creates the
// token file. The production token was a leftover written on 2026-10-21 by
// tooling outside the installer, so a genuinely clean user would have had NO
// engine at all while the product still looked installed.
//
// The rules this block pins:
//   - a MISSING token is provisioned, and the engine can therefore start;
//   - a VALID existing token is NEVER rotated, because a running engine is
//     holding that exact value and rotating it would lock the client out;
//   - an INVALID token (empty or too short) is replaced, because the engine
//     refuses anything shorter than 16 characters;
//   - the token VALUE is never returned by the helper, so it cannot leak into
//     a state projection, a log line or a receipt.
{
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-engine-token-'));
  try {
    const tokenFile = path.join(tmp, 'engine', 'token');

    // (w1) a missing token is provisioned.
    const provisioned = ensureEngineToken(tokenFile);
    check('a missing engine token is provisioned', provisioned.ok && provisioned.created === true && provisioned.reason === 'TOKEN_PROVISIONED');
    check('the provisioned token file exists', fs.existsSync(tokenFile));
    const value = fs.readFileSync(tokenFile, 'utf8').trim();
    check('the provisioned token is long enough for the engine', value.length >= 16, `len=${value.length}`);
    check('the provisioned token is hex', /^[0-9a-f]+$/.test(value));

    // (w2) the helper never returns the secret itself.
    check('the helper never returns the token value', !JSON.stringify(provisioned).includes(value));

    // (w3) a VALID token is never rotated.
    const before = fs.readFileSync(tokenFile, 'utf8');
    const again = ensureEngineToken(tokenFile);
    check('an existing valid token is not rotated', again.ok && again.created === false && again.reason === 'TOKEN_PRESENT');
    check('the existing token is byte-identical after a second call', fs.readFileSync(tokenFile, 'utf8') === before);

    // (w4) an INVALID token is replaced: empty and too short are both unusable.
    fs.writeFileSync(tokenFile, '');
    const empty = ensureEngineToken(tokenFile);
    check('an empty token is replaced', empty.ok && empty.created === true && fs.readFileSync(tokenFile, 'utf8').trim().length >= 16);
    fs.writeFileSync(tokenFile, 'short');
    const tooShort = ensureEngineToken(tokenFile);
    check('a token shorter than 16 characters is replaced', tooShort.ok && tooShort.created === true && fs.readFileSync(tokenFile, 'utf8').trim().length >= 16);

    // (w5) two different installations get two DIFFERENT tokens: the value is
    // random, not a constant that would make every install share one secret.
    const other = path.join(tmp, 'other', 'token');
    ensureEngineToken(other);
    check('two installs do not share a token', fs.readFileSync(other, 'utf8') !== fs.readFileSync(tokenFile, 'utf8'));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

console.log(`resident-loop-tests: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
