import test from 'node:test';
import assert from 'node:assert/strict';
import { parseSlashCommand, SLASH_HELP } from '../src/ui/slash-commands.js';

test('ordinary messages pass through unchanged', () => {
  assert.deepEqual(parseSlashCommand('hello Cipher'), { kind: 'message', message: 'hello Cipher' });
});

test('help lists only implemented commands and explains the authority boundary', () => {
  const result = parseSlashCommand('/help');
  assert.equal(result.kind, 'help');
  assert.equal(result.message, SLASH_HELP);
  assert.match(result.message, /normal model, tools, Authority, and approvals/);
});

test('mode command accepts only the two persistent operating profiles', () => {
  assert.deepEqual(parseSlashCommand('/mode Developer'), { kind: 'mode', mode: 'developer' });
  assert.deepEqual(parseSlashCommand('/mode personal'), { kind: 'mode', mode: 'personal' });
  assert.equal(parseSlashCommand('/mode admin').kind, 'invalid');
});

test('delegate command stages only a known local helper role and never authorizes execution', () => {
  assert.deepEqual(parseSlashCommand('/delegate planner Build a bounded milestone plan'), {
    kind: 'delegate', role: 'cipher-local-planner', objective: 'Build a bounded milestone plan',
  });
  assert.equal(parseSlashCommand('/delegate review Inspect these supplied test results').role, 'cipher-local-reviewer');
  assert.equal(parseSlashCommand('/delegate diagnose Explain this startup failure').role, 'cipher-local-debug-analyst');
  assert.equal(parseSlashCommand('/delegate reviewer').kind, 'invalid');
  assert.equal(parseSlashCommand('/delegate external Run a coding agent').kind, 'invalid');
  assert.equal(parseSlashCommand('/delegate reviewer Review this project').approval, undefined);
});

test('workflow commands produce bounded explicit prompts without executing tools', () => {
  const plan = parseSlashCommand('/plan Build a small website');
  assert.equal(plan.kind, 'workflow');
  assert.equal(plan.name, 'plan');
  assert.equal(plan.developerModeRequired, true);
  assert.match(plan.message, /Build a small website/);

  const review = parseSlashCommand('/review src/server.mjs');
  assert.match(review.message, /do not modify files/);
  const runTests = parseSlashCommand('/test profile route');
  assert.match(runTests.message, /existing authorized workflow/);
  assert.match(runTests.message, /exact command, exit code, totals, and failures/);
  assert.equal(parseSlashCommand('/explain').kind, 'invalid');
});

test('unknown and malformed slash commands fail closed with help guidance', () => {
  assert.match(parseSlashCommand('/deploy').message, /Unknown command/);
  assert.match(parseSlashCommand('/?').message, /Use \/help/);
});
