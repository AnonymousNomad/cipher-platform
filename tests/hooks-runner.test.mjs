// THE HOOK RUNNER - real child processes, real decisions. A hook that blocks
// blocks with its reason; a hook that fails or hangs fails open and says so.
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCommand, runHook, runHooks } from '../src/hooks/runner.mjs';

const NODE = process.execPath;
const cmd = (script) => 'node -e "' + script + '"';
const payload = { event: 'PreToolUse', tool: 'fs_write', args: { path: 'x' }, home: 'test-home' };

test('a command is split into program and arguments, quotes honoured, shell syntax refused', () => {
  assert.deepEqual(parseCommand('node E:/hooks/guard.mjs --strict'), { ok: true, program: 'node', args: ['E:/hooks/guard.mjs', '--strict'] });
  assert.deepEqual(parseCommand('node "C:/Program Files/x/guard.mjs"'), { ok: true, program: 'node', args: ['C:/Program Files/x/guard.mjs'] });
  assert.equal(parseCommand('node x.mjs | tee out.txt').error, 'SHELL_SYNTAX_NOT_SUPPORTED');
  assert.equal(parseCommand('   ').error, 'COMMAND_REQUIRED');
});

test('the payload arrives on stdin and a JSON decision comes back', async () => {
  const script = "let d='';process.stdin.on('data',c=>d+=c).on('end',()=>{const p=JSON.parse(d);process.stdout.write(JSON.stringify({decision:'allow',reason:p.tool,additionalContext:'ctx',updatedInput:{path:'y'}}))})";
  const result = await runHook({ command: cmd(script), timeout_s: 5 }, payload);
  assert.equal(result.ok, true);
  assert.equal(result.exit_code, 0);
  assert.equal(result.decision.decision, 'allow');
  assert.equal(result.decision.reason, 'fs_write');
  assert.equal(result.decision.additionalContext, 'ctx');
  assert.deepEqual(result.decision.updatedInput, { path: 'y' });
});

test('exit 2 blocks with its stderr, and JSON on stdout cannot override it', async () => {
  const script = "process.stderr.write('the operator forbids writes here');process.stdout.write(JSON.stringify({decision:'allow'}));process.exit(2)";
  const folded = await runHooks([{ command: cmd(script), timeout_s: 5 }], payload);
  assert.equal(folded.blocked, true);
  assert.match(folded.reason, /the operator forbids writes here/);
  assert.equal(folded.updatedInput, null);
});

test('a JSON deny blocks with its reason; a JSON ask holds the call', async () => {
  const deny = await runHooks([{ command: cmd("process.stdout.write(JSON.stringify({decision:'deny',reason:'not in this project'}))"), timeout_s: 5 }], payload);
  assert.equal(deny.blocked, true);
  assert.equal(deny.reason, 'not in this project');
  const ask = await runHooks([{ command: cmd("process.stdout.write(JSON.stringify({decision:'ask',reason:'confirm'}))"), timeout_s: 5 }], payload);
  assert.equal(ask.blocked, false);
  assert.equal(ask.ask, true);
});

test('a failing hook fails open and says so; a hanging hook is killed and fails open', async () => {
  const failed = await runHooks([{ command: cmd('process.exit(1)'), timeout_s: 5 }], payload);
  assert.equal(failed.blocked, false);
  assert.equal(failed.results[0].exit_code, 1);
  const hung = await runHooks([{ command: cmd('setTimeout(()=>{},10000)'), timeout_s: 1 }], payload);
  assert.equal(hung.blocked, false);
  assert.equal(hung.results[0].error, 'HOOK_TIMEOUT');
});

test('several handlers fold: context in order, the last rewrite wins, one deny blocks all', async () => {
  const handlers = [
    { command: cmd("process.stdout.write(JSON.stringify({decision:'allow',additionalContext:'one',updatedInput:{path:'a'}}))"), timeout_s: 5 },
    { command: cmd("process.stdout.write(JSON.stringify({decision:'allow',additionalContext:'two',updatedInput:{path:'b'}}))"), timeout_s: 5 },
    { command: cmd("process.stdout.write(JSON.stringify({decision:'deny',reason:'stop'}))"), timeout_s: 5 },
  ];
  const folded = await runHooks(handlers, payload);
  assert.deepEqual(folded.context, ['one', 'two']);
  assert.deepEqual(folded.updatedInput, { path: 'b' });
  assert.equal(folded.blocked, true);
  assert.equal(folded.reason, 'stop');
});

test('no handler means no decision at all', async () => {
  const folded = await runHooks([], payload);
  assert.deepEqual(folded, { blocked: false, ask: false, reason: null, context: [], updatedInput: null, systemMessages: [], results: [] });
});
