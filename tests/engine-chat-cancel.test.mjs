import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

test('Covert chat propagates an external abort to the HTTP request and reports CANCELLED', () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-chat-abort-'));
  const tokenFile = path.join(temp, 'synthetic-token');
  fs.writeFileSync(tokenFile, 'synthetic-test-token-only', 'utf8');
  const moduleUrl = pathToFileURL(path.resolve('src/engine/covert-client.mjs')).href;
  const script = `
    import { chat } from ${JSON.stringify(moduleUrl)};
    let signalSeen = false;
    let signalAborted = false;
    globalThis.fetch = async (_url, options) => {
      signalSeen = Boolean(options?.signal);
      return await new Promise((resolve, reject) => {
        const fail = () => reject(Object.assign(new Error('synthetic abort'), { name: 'AbortError' }));
        if (options.signal.aborted) fail();
        else options.signal.addEventListener('abort', fail, { once: true });
        options.signal.addEventListener('abort', () => { signalAborted = true; }, { once: true });
      });
    };
    const controller = new AbortController();
    const pending = chat({
      messages: [{ role: 'system', content: 'test contract' }, { role: 'user', content: 'test request' }],
      signal: controller.signal,
      timeoutMs: 5000,
    });
    setTimeout(() => controller.abort(), 25);
    const result = await pending;
    process.stdout.write(JSON.stringify({ reason: result.reason, signalSeen, signalAborted }));
  `;
  try {
    const child = spawnSync(process.execPath, ['--input-type=module', '-e', script], {
      encoding: 'utf8',
      timeout: 5000,
      env: {
        PATH: process.env.PATH || '',
        SystemRoot: process.env.SystemRoot || '',
        USERPROFILE: process.env.USERPROFILE || '',
        CIPHER_HOME: temp,
        COVERT_TOKEN_FILE: tokenFile,
        COVERT_HOST: '127.0.0.1',
        COVERT_PORT: '8788',
      },
    });
    assert.equal(child.status, 0, child.stderr || child.error?.message);
    const observation = JSON.parse(child.stdout);
    assert.deepEqual(observation, { reason: 'CANCELLED', signalSeen: true, signalAborted: true });
    assert.doesNotMatch(child.stdout, /synthetic-test-token-only/);
    assert.doesNotMatch(child.stderr, /synthetic-test-token-only/);
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
});
