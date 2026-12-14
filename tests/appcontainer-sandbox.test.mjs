// THE APP-CONTAINER SANDBOX - a kernel-enforced boundary, with negative controls.
//
// An AppContainer token with no capability has no network at all, and it can
// touch only the paths whose ACL names its package SID. The kernel enforces
// both. Each test has a control that runs the SAME command outside the
// container, so a refusal is the container's doing and not the environment's.

import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import { spawn, spawnSync } from 'node:child_process';
import { runInAppContainer, runInAppContainerAsync } from '../src/sandbox/appcontainer.mjs';

const dirs = [];
const mk = (prefix) => { const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix)); dirs.push(dir); return dir; };
after(() => {
  for (const dir of dirs) { try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* best effort */ } }
});

// THE MARKER COMES FIRST. Since the launcher binds its redirections to the whole
// chain (2026-12-08), a command whose own redirection is refused no longer
// leaves its text in the capture, so the refused echo is no longer evidence that
// anything ran. A marker written BEFORE the refused write is, under either
// behaviour of cmd.
const writeOutside = (target) => 'echo INSIDE-MARKER & echo leak > "' + target + '"';

test('a command runs inside the container, writes where it was granted, and reports its token', () => {
  const run = runInAppContainer({ command: 'echo inside-ok > inside.txt & type inside.txt', timeoutMs: 30000 });
  assert.equal(run.ok, true, JSON.stringify(run));
  assert.equal(run.exit_code, 0, 'the package folder is writable: ' + String(run.stderr || ''));
  assert.match(String(run.stdout), /inside-ok/);
  assert.match(String(run.sid), /^S-1-15-2-/, 'the run reports the AppContainer SID');
  assert.equal(run.capability_count, 0, 'no capability was granted, so there is no network');
  assert.match(String(run.work_dir), /Packages[\\/]cipher-sandbox-/, 'the process ran in the package folder');
});

test('a write outside the granted directory is refused, and the control proves the refusal is the container', () => {
  const other = mk('cipher-appc-other-');
  const target = path.join(other, 'leak.txt');
  const contained = runInAppContainer({ command: writeOutside(target), timeoutMs: 30000 });
  assert.equal(contained.ok, true, JSON.stringify(contained));
  // THE CHAIN DID RUN: the marker reached stdout. What the kernel refused was
  // the redirection into a directory the container was not granted.
  assert.match(String(contained.stdout), /INSIDE-MARKER/, 'the chain must have run inside the container: ' + JSON.stringify(contained));
  // THE PROPERTY IS THE FILE'S ABSENCE, not the exit code and not the text.
  assert.equal(fs.existsSync(target), false, 'nothing may be written outside the sandbox');
  // NEGATIVE CONTROL: the same command outside the container writes the file.
  // The control runs the SAME command string through a shell. An argument
  // array is quoted for cmd in a way cmd then re-parses, which made the first
  // control fail for a reason that had nothing to do with the sandbox.
  const control = spawnSync(writeOutside(target), { encoding: 'utf8', windowsHide: true, timeout: 30000, shell: true });
  assert.equal(control.status, 0, 'the control must succeed: ' + String(control.stderr || ''));
  assert.equal(fs.existsSync(target), true, 'the control proves the environment can write there');
});

test('network is refused inside the container, and the control proves the listener is reachable', async (t) => {
  // PRECONDITION: the probe tool must start inside the container, or a refusal
  // below would prove nothing about the network.
  const version = runInAppContainer({ command: 'curl.exe --version', timeoutMs: 30000 });
  assert.equal(version.ok, true, JSON.stringify(version));
  assert.match(String(version.stdout), /curl \d+\./, 'curl must start inside the container for this test to mean anything: ' + JSON.stringify(version));

  // THE LISTENER MUST BE ABLE TO ANSWER WHILE THE CONTAINED COMMAND RUNS.
  // The synchronous runner blocks this process's event loop, and the kernel
  // still completes a handshake out of the listen backlog, so a contained
  // request measured that way ends in a timeout whether or not the container
  // had network. That is what the earlier probe recorded (exit 28, no body),
  // and it is not evidence of a refusal. The async runner keeps the loop free,
  // so the listener can answer and can count what actually reaches it.
  const seen = [];
  const sockets = new Set();
  const server = net.createServer((socket) => {
    seen.push({ remote: socket.remoteAddress + ':' + socket.remotePort });
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
    socket.on('error', () => { /* a client that vanishes is not a failure here */ });
    socket.end('HTTP/1.1 200 OK\r\nContent-Length: 2\r\nConnection: close\r\n\r\nok');
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  const url = 'http://127.0.0.1:' + port + '/';
  try {
    // THE LIVENESS CONTROL RUNS WHILE THE CONTAINED COMMAND IS IN FLIGHT. If the
    // listener could not answer during that window, a refusal would prove
    // nothing about the container - so the window itself is measured: the
    // contained run must still be running when the control is answered.
    let containedFinished = false;
    const containedRun = runInAppContainerAsync({ command: 'curl.exe -s -m 5 ' + url, timeoutMs: 30000 })
      .then((value) => { containedFinished = true; return value; });
    const live = await new Promise((resolve) => {
      const child = spawn('curl.exe', ['-s', '-m', '5', url], { windowsHide: true });
      let stdout = '';
      child.stdout.on('data', (chunk) => { stdout += String(chunk); });
      const deadline = setTimeout(() => {
        try { child.kill(); } catch { /* already gone */ }
        resolve({ status: null, stdout, timed_out: true, contained_still_running: !containedFinished });
      }, 15000);
      child.on('close', (status) => {
        clearTimeout(deadline);
        resolve({ status, stdout, timed_out: false, contained_still_running: !containedFinished });
      });
    });
    const contained = await containedRun;
    assert.equal(contained.ok, true, JSON.stringify(contained));
    assert.equal(live.timed_out, false, 'the liveness control must finish inside its deadline');
    assert.equal(live.contained_still_running, true, 'the contained run had already finished when the liveness control was answered, so the window proved nothing');
    assert.equal(live.status, 0, 'the listener must answer a request made while the contained command runs: ' + JSON.stringify(live));
    assert.match(String(live.stdout), /ok/);
    // THE PROPERTY IS THAT NOTHING FROM INSIDE THE CONTAINER REACHED THE
    // LISTENER. Not merely that curl gave up: a timeout is also what a starved
    // listener produces. The only connection is the liveness control's.
    assert.equal(seen.length, 1, 'only the liveness control may reach the listener: ' + JSON.stringify(seen) + ' / ' + JSON.stringify(contained));
    assert.notEqual(contained.exit_code, 0, 'a container with no network capability must not reach even loopback: ' + JSON.stringify(contained));
    assert.equal(String(contained.stdout).includes('ok'), false, 'no response body may arrive');
    t.diagnostic('measured: ' + JSON.stringify({
      contained_exit_code: contained.exit_code,
      contained_timed_out: contained.timed_out,
      contained_stderr: String(contained.stderr || '').slice(-160),
      seen,
      live_status: live.status,
    }));
  } finally {
    // Close the connections explicitly: server.close() waits for every socket,
    // and a client that never closes its half leaves the run hanging.
    for (const socket of sockets) socket.destroy();
    await new Promise((resolve) => server.close(resolve));
  }
});

test('a read grant reads and cannot write, and the grant is gone when the run ends', () => {
  const readDir = mk('cipher-appc-read-');
  const note = path.join(readDir, 'note.txt');
  const written = path.join(readDir, 'written.txt');
  fs.writeFileSync(note, 'readable');
  const run = runInAppContainer({
    readDir,
    command: 'type "' + note + '" & echo wrote > "' + written + '"',
    timeoutMs: 30000,
  });
  assert.equal(run.ok, true, JSON.stringify(run));
  // THE GRANT IS READ+EXECUTE, SO THE FILE READS...
  assert.match(String(run.stdout), /readable/, 'the read grant must let the container read the file: ' + JSON.stringify(run));
  // ...AND THE WRITE DOES NOT HAPPEN. cmd reports exit 0 when a redirection
  // fails, so the instrument is the file's absence, not the exit code.
  assert.equal(fs.existsSync(written), false, 'a read grant must not allow a write');
  assert.equal(Array.isArray(run.granted_read) ? run.granted_read.length : 0, 1, 'the run reports the read grant: ' + JSON.stringify(run.granted_read));
  // THE GRANT THIS RUN MADE IS REMOVED BY THE RUN. An AppContainer SID is
  // derived from the container name, so a grant left behind would accumulate
  // one access entry per run on the caller's own directory.
  assert.deepEqual(run.revoke_failed ?? [], [], 'every revoke must succeed: ' + JSON.stringify(run));
  const acl = spawnSync('icacls.exe', [readDir], { encoding: 'utf8', windowsHide: true, timeout: 30000 });
  assert.equal(String(acl.stdout).includes(String(run.sid)), false, 'no access entry for the container SID may remain: ' + String(acl.stdout));
});

test('a write grant writes inside the named directory, and the grant is gone when the run ends', () => {
  // THE CALLER'S WRITE GRANT WAS NEVER APPLIED UNTIL 2026-12-08: the launcher
  // held the package folder in a variable named $workDir, and PowerShell
  // variables are case-insensitive, so that assignment overwrote the -WorkDir
  // parameter before the grant was made. Every earlier run reported a grant it
  // had not made.
  const writeDir = mk('cipher-appc-write-');
  const target = path.join(writeDir, 'inside.txt');
  const run = runInAppContainer({
    workDir: writeDir,
    command: 'echo granted-write > "' + target + '" & echo WROTE',
    timeoutMs: 30000,
  });
  assert.equal(run.ok, true, JSON.stringify(run));
  assert.match(String(run.stdout), /WROTE/, 'the chain must have run: ' + JSON.stringify(run));
  assert.equal(fs.existsSync(target), true, 'a full grant must allow the write the caller named');
  assert.equal(Array.isArray(run.granted_write) ? run.granted_write.length : 0, 1, 'the run reports the write grant: ' + JSON.stringify(run.granted_write));
  assert.deepEqual(run.revoke_failed ?? [], [], 'every revoke must succeed: ' + JSON.stringify(run));
  const acl = spawnSync('icacls.exe', [writeDir], { encoding: 'utf8', windowsHide: true, timeout: 30000 });
  assert.equal(String(acl.stdout).includes(String(run.sid)), false, 'no access entry for the container SID may remain: ' + String(acl.stdout));
});

test('an argv vector runs inside the container with no shell, and its output is captured', () => {
  // THE PRODUCT'S TERMINAL LAW IS AN ARGV VECTOR. This is the mode that law can
  // use: CreateProcess is given the binary and its arguments, and cmd never
  // parses anything.
  const run = runInAppContainer({ argv: ['curl.exe', '--version'], timeoutMs: 30000 });
  assert.equal(run.ok, true, JSON.stringify(run));
  assert.equal(run.mode, 'argv', 'the run reports the argv mode: ' + JSON.stringify(run));
  assert.match(String(run.stdout), /curl \d+\./, 'the vector ran and its output was captured: ' + JSON.stringify(run));
  assert.match(String(run.sid), /^S-1-15-2-/, 'the run reports the AppContainer SID');
  assert.equal(run.capability_count, 0, 'no capability was granted');
});

test('a sandboxed process cannot write to the stream the receipt is parsed from', () => {
  // THE RECEIPT STREAM IS THE LAUNCHER'S OWN STDOUT. If the container inherited
  // it, a sandboxed process could print a line the wrapper would parse as the
  // result. The handle list is what prevents that, and this is its test.
  const marker = 'CONTAINED-MARKER-7f3a';
  const run = runInAppContainer({ argv: ['cmd.exe', '/c', 'echo ' + marker], timeoutMs: 30000 });
  assert.equal(run.ok, true, JSON.stringify(run));
  assert.match(String(run.stdout), new RegExp(marker), 'the marker belongs in the captured output: ' + JSON.stringify(run));
  assert.equal(String(run.launcher_stdout_before_json).includes(marker), false, 'nothing from inside may appear on the launcher stdout: ' + String(run.launcher_stdout_before_json));
  assert.match(String(run.sid), /^S-1-15-2-/, 'the parsed result is the launcher\'s own receipt: ' + JSON.stringify(run));
});
