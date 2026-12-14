import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const wrapper = path.join(here, 'phase09-with-requester-audit.ps1');

test('an audited run writes only its explicitly named run, analysis and wrapper receipts', () => {
  const source = fs.readFileSync(wrapper, 'utf8');
  assert.match(source, /\[string\]\$RunRecord/, 'the wrapper must bind the run path before any command executes');
  assert.match(source, /\[string\]\$ReceiptPath/, 'the wrapper must bind the receipt path before any command executes');
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-requester-routing-'));
  const runRecord = path.join(home, 'adaptive-run.json');
  const analysisFile = path.join(home, 'adaptive-run-egress.json');
  const receiptPath = path.join(home, 'audit-receipt.json');
  const capture = path.join(home, 'node-args.json');
  const command = String.raw`
function auditpol {
  if ($args -contains '/get') {
    Write-Output 'System audit policy'
    Write-Output 'Category/Subcategory                      Setting'
    Write-Output 'Object Access'
    Write-Output '  Filtering Platform Connection           No Auditing'
  } else {
    Write-Output 'The command was successfully executed.'
  }
  $global:LASTEXITCODE = 0
}
function Start-Process {
  return [pscustomobject]@{ Id = 4242; ExitCode = 0 }
}
function Get-WinEvent {
  $e = [pscustomobject]@{ RecordId = 1 }
  $e | Add-Member -MemberType ScriptMethod -Name ToXml -Value {
    '<Event><EventData><Data Name="ProcessID">4242</Data></EventData></Event>'
  }
  return @($e)
}
function node {
  $json = ConvertTo-Json -InputObject @($args) -Compress
  [System.IO.File]::WriteAllText($env:CIPHER_TEST_CAPTURE, $json, [System.Text.Encoding]::UTF8)
  $global:LASTEXITCODE = 0
}
& $env:CIPHER_TEST_WRAPPER -Mode wake -RunRecord $env:CIPHER_TEST_RUN_RECORD -ReceiptPath $env:CIPHER_TEST_RECEIPT
`;
  const result = spawnSync('pwsh', ['-NoProfile', '-NonInteractive', '-Command', command], {
    encoding: 'utf8',
    timeout: 30000,
    windowsHide: true,
    env: {
      ...process.env,
      CIPHER_TEST_WRAPPER: wrapper,
      CIPHER_TEST_RUN_RECORD: runRecord,
      CIPHER_TEST_RECEIPT: receiptPath,
      CIPHER_TEST_CAPTURE: capture,
    },
  });
  assert.equal(result.status, 0, result.stderr || result.stdout);
  const args = JSON.parse(fs.readFileSync(capture, 'utf8').replace(/^\uFEFF/, ''));
  assert.deepEqual(args.slice(1), ['wake', runRecord]);
  const receipt = JSON.parse(fs.readFileSync(receiptPath, 'utf8').replace(/^\uFEFF/, ''));
  assert.equal(receipt.run_record, runRecord);
  assert.equal(receipt.analysis_file, analysisFile);
  assert.equal(receipt.preflight.events_found, 1);
  assert.equal(receipt.restore.attempted, true);
  assert.equal(receipt.restore.no_auditing_confirmed, true);
});
