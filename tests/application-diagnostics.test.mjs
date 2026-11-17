import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  extractCliDiagnosticRequest,
  extractApplicationQuery,
  formatApplicationDiagnosis,
  formatCliDiagnostic,
  normalizeApplicationQuery,
  resolveDiagnosticFollowup,
} from '../src/workstation/v0/application-diagnostics.mjs';
import { inspectDevTool } from '../src/workstation/v0/env.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('launch questions identify a named Windows app, including the observed common typo', () => {
  assert.equal(extractApplicationQuery("why won't MiniMax Code launch?"), 'MiniMax Code');
  assert.equal(extractApplicationQuery('minimax code wont lauch will you figure out why?'), 'minimax code');
  assert.equal(extractApplicationQuery('Can you check why the MiniMax Code will not launch?'), 'MiniMax Code');
});

test('application query validation rejects generic names and command-shaped input', () => {
  assert.equal(normalizeApplicationQuery('the app'), null);
  assert.equal(normalizeApplicationQuery('MiniMax Code; Remove-Item C:\\'), null);
  assert.equal(normalizeApplicationQuery('MiniMax Code\nGet-Process'), null);
  assert.equal(extractApplicationQuery("I won't launch into a story"), null);
});

test('Codex TUI startup errors are routed as CLI diagnostics, not Windows app names', () => {
  const prompt = 'Can you diagnose Codex not launching in terminal? Error: account/read failed during TUI bootstrap: account/read failed: workspace routing discovery failed (code -32603) PS E:\\>';
  assert.deepEqual(extractCliDiagnosticRequest(prompt), {
    name: 'codex',
    label: 'Codex CLI',
    errorCode: '-32603',
    observedStage: 'TUI bootstrap → account/read → workspace routing discovery',
  });
  assert.equal(extractCliDiagnosticRequest('Codex CLI is available in my terminal.'), null);
  assert.equal(extractCliDiagnosticRequest("Why wouldn't Codex launch in terminal? TUI startup error.")?.name, 'codex');
  assert.equal(extractApplicationQuery(prompt), null);
  assert.equal(extractApplicationQuery("Can you diagnose why MiniMax Code won't launch?"), 'MiniMax Code');
});

test('diagnostic continuations retain only a nearby CLI subject and require a fresh read-only check', () => {
  const original = 'Codex is failing in terminal TUI bootstrap at account/read; workspace routing discovery failed (code -32603).';
  const cliTurn = { intent: 'cli_diagnosis', operator: original, reply: 'Cause remains UNKNOWN.' };
  const followup = resolveDiagnosticFollowup('Can you diagnose it find out why and fix it?', [cliTurn]);
  assert.equal(followup.kind, 'cli');
  assert.equal(followup.request.name, 'codex');
  assert.equal(followup.message, original);

  const interrupted = resolveDiagnosticFollowup('WELL?', [
    cliTurn,
    { intent: 'model', operator: 'Can you diagnose it find out why and fix it?', reply: 'Thinking ended before a complete answer.' },
  ]);
  assert.equal(interrupted.kind, 'cli');

  assert.equal(resolveDiagnosticFollowup('WELL?', [
    cliTurn,
    { intent: 'model', operator: 'Tell me a joke instead.', reply: 'A joke.' },
  ]), null);
});

test('Codex diagnosis reports the boundary and probe without claiming root cause or repair', () => {
  const reply = formatCliDiagnostic(
    { label: 'Codex CLI', observedStage: 'TUI bootstrap → account/read → workspace routing discovery', errorCode: '-32603' },
    { availability: 'AVAILABLE', version: 'codex 1.2.3', path: 'C:\\Program Files\\Codex\\codex.exe' },
  );
  assert.match(reply, /not a Windows Start-menu\/app-registration diagnosis/);
  assert.match(reply, /-32603/);
  assert.match(reply, /codex 1\.2\.3/);
  assert.match(reply, /Cause remains UNKNOWN/);
  assert.match(reply, /no repair has been made/);
  assert.doesNotMatch(reply, /private reasoning|credentials were read/i);
});

test('CLI inspection rejects unregistered executable names without launching them', async () => {
  const result = await inspectDevTool('codex; Remove-Item C:\\');
  assert.equal(result.availability, 'UNSUPPORTED');
  assert.equal(result.error, 'NOT_REGISTERED');
  assert.equal(result.path, null);
});

test('ICU failure output names the observed boundary without claiming why the data is invalid', () => {
  const reply = formatApplicationDiagnosis('MiniMax Code', {
    availability: 'AVAILABLE',
    observed_at: '2026-11-02T03:04:00Z',
    start_menu: [{ name: 'MiniMax Code' }],
    installations: [{ name: 'MiniMax Code', version: '3.1.10.202' }],
    running_processes: [],
    recent_events: [{ id: 1001, event_name: 'AppHangTransient', time: '2026-11-01T22:43:00Z' }],
    app_log: { status: 'READABLE', signatures: [{ code: 'ICU_DATA_FORMAT_INVALID', count: 25 }] },
  });
  assert.match(reply, /U_INVALID_FORMAT_ERROR/);
  assert.match(reply, /Installed registration: MiniMax Code 3\.1\.10\./);
  assert.doesNotMatch(reply, /3\.1\.10 3\.1\.10/);
  assert.match(reply, /does not establish whether the data file is damaged or mismatched/);
  assert.match(reply, /did not launch or modify/);
  assert.doesNotMatch(reply, /CUDA|cuDNN|sudo|\.so/);
});

test('missing diagnostic evidence stays UNKNOWN rather than inventing a cause', () => {
  const reply = formatApplicationDiagnosis('Example Editor', {
    availability: 'AVAILABLE', start_menu: [], installations: [], running_processes: [], recent_events: [], app_log: { status: 'NOT_FOUND', signatures: [] },
  });
  assert.match(reply, /Cause: UNKNOWN/);
  assert.doesNotMatch(reply, /missing library|driver mismatch|corrupt executable/i);
});

test('the diagnostic script is read-only and does not return raw log lines or filesystem paths', () => {
  const script = fs.readFileSync(path.join(ROOT, 'src/workstation/v0/ps/application-diagnostics.ps1'), 'utf8');
  assert.doesNotMatch(script, /Start-Process|Remove-Item|Set-ItemProperty|Invoke-Expression|Invoke-WebRequest/i);
  assert.match(script, /LogName\s*=\s*'Application'/);
  assert.match(script, /Length\s+-gt\s+2097152/);
  assert.doesNotMatch(script, /stdout|raw_log|log_contents/i);
});
