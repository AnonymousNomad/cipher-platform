// WS-4 PALETTE TAB — pressing Tab in the composer must fill the selected
// slash command and leave the client running with its input stream flowing.
//
// Node's legacy `node:readline` Interface overrides _tabComplete to call the
// completer callback-style (`completer(line, callback)`) and pauses stdin
// until that callback runs. This test drives the real `interactive()` client
// through a fake TTY so a Tab that leaves stdin paused fails here instead of
// silently exiting the process with its event loop drained.
import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { interactive } from '../src/tui/main.mjs';

const plain = (s) => String(s || '').replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '');
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitFor(check, label, timeoutMs = 1500) {
  const until = Date.now() + timeoutMs;
  while (Date.now() < until) {
    if (check()) return;
    await delay(10);
  }
  assert.fail('timed out waiting for ' + label);
}

function fakeClient() {
  const down = async () => ({ ok: false, status: 0, data: null, error: 'UNREACHABLE' });
  return { get: down, post: down };
}

async function startClient() {
  const input = new PassThrough();
  input.isTTY = true;
  input.setRawMode = () => {};
  const counts = { pauses: 0, resumes: 0 };
  const pause = input.pause.bind(input);
  const resume = input.resume.bind(input);
  input.pause = () => { counts.pauses++; return pause(); };
  input.resume = () => { counts.resumes++; return resume(); };

  const chunks = [];
  const output = Object.assign(new EventEmitter(), {
    isTTY: true,
    columns: 92,
    rows: 30,
    write: (chunk) => { chunks.push(String(chunk)); return true; },
  });

  const stdinDesc = Object.getOwnPropertyDescriptor(process, 'stdin');
  const stdoutDesc = Object.getOwnPropertyDescriptor(process, 'stdout');
  Object.defineProperty(process, 'stdin', { configurable: true, enumerable: true, value: input });
  Object.defineProperty(process, 'stdout', { configurable: true, enumerable: true, value: output });
  const restore = () => {
    Object.defineProperty(process, 'stdin', stdinDesc);
    Object.defineProperty(process, 'stdout', stdoutDesc);
  };

  const client = fakeClient();
  const ctx = {
    client, mode: 'none', width: 92, stream: output,
    turnMode: 'build', engine: { status: 'OFFLINE', tier: '', model: '', ctx: '', ready: false },
  };
  const run = interactive({ client, mode: 'none', ctx });
  const text = () => plain(chunks.join(''));
  try {
    await waitFor(() => text().includes('opens the command menu'), 'boot banner');
  } catch (error) {
    restore();
    throw error;
  }
  return { input, output, chunks, counts, text, run, restore };
}

test('Tab fills the selected slash command and leaves the composer receiving keys', async () => {
  const client = await startClient();
  try {
    client.input.write('/');
    client.input.write('m');
    client.input.write('o');
    await waitFor(() => client.text().includes('Tab fill'), 'palette open on /mo');
    assert.ok(client.text().includes('❯ /models'), 'selection starts on /models');

    client.input.write('\t');
    await waitFor(() => client.text().includes('└──╼ $ /models'), 'Tab fills /models into the composer');
    await delay(30);
    assert.equal(client.input.readableFlowing, true, 'stdin must be flowing after Tab (readline paused it for completion)');

    client.input.write('z');
    await waitFor(() => client.text().includes('└──╼ $ /modelsz'), 'keys typed after Tab reach the composer');
  } finally {
    // Close through readline's own Ctrl+C path so listeners and the run promise settle.
    client.input.emit('keypress', '\x03', { ctrl: true, name: 'c', sequence: '\x03' });
    await Promise.race([client.run, delay(400)]);
    client.restore();
    client.input.destroy();
  }
});
