// A deadline that fires during the hardening step is not a proof that the
// hardening failed.
//
// MEASURED 2026-12-04: under a loaded machine the PowerShell step that hardens
// the auth directory took 10.4 s; the 10 s deadline killed it, ensureHttpToken
// threw HTTP_AUTH_STORE_UNAVAILABLE, and a daemon could not provision its own
// token at all - so the product failed on a clock, not on a defect in the
// directory.
//
// The step is injected here so the event can be produced exactly: a first
// attempt killed by its deadline, then a retry with a longer one.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { ensureHttpToken, httpTokenPath } from '../src/http-credential.mjs';

// The hardening step is a Windows PowerShell start; other platforms chmod.
const WINDOWS_ONLY = process.platform !== 'win32';

function killedByDeadline() {
  const error = new Error('spawnSync ETIMEDOUT');
  error.code = 'ETIMEDOUT';
  error.killed = true;
  return error;
}

test('a hardening step killed by its deadline is retried once, with a longer deadline', { skip: WINDOWS_ONLY }, () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-token-'));
  try {
    const calls = [];
    const execFileSyncImpl = (file, args, options) => {
      calls.push({ file, timeout: options.timeout });
      if (calls.length === 1) throw killedByDeadline();
      return Buffer.alloc(0);
    };
    const token = ensureHttpToken(home, { execFileSyncImpl });
    assert.match(token, /^[a-f0-9]{64}$/, 'a token is provisioned once the hardening step has succeeded');
    assert.equal(calls.length, 2, 'the killed step is retried exactly once');
    assert.ok(calls[1].timeout > calls[0].timeout, 'the retry must have a longer deadline than the attempt it replaces');
    assert.equal(fs.existsSync(httpTokenPath(home)), true, 'the token file is written');
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test('a hardening step that fails both times is still an honest refusal, and no token is written', { skip: WINDOWS_ONLY }, () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-token-'));
  try {
    const calls = [];
    const execFileSyncImpl = (file, args, options) => {
      calls.push({ timeout: options.timeout });
      throw killedByDeadline();
    };
    assert.throws(() => ensureHttpToken(home, { execFileSyncImpl }), /HTTP_AUTH_STORE_UNAVAILABLE/);
    assert.equal(calls.length, 2, 'both attempts are made before the refusal');
    assert.equal(fs.existsSync(httpTokenPath(home)), false, 'no token may be written when the hardening failed');
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});
