// PHASE 10 - a clean install, keyed to the artifact hash.
//
// Three rules, from the research this phase rests on:
//   1. redirect the whole user environment to a temporary directory, because a
//      test that touches the real home is not a clean-install test;
//   2. key the evidence to the artifact hash - "it installed" is not evidence,
//      "this exact tree installed and produced this result" is;
//   3. report what was NOT proven as plainly as what was.

import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import net from 'node:net';
import path from 'node:path';
import { treeManifest } from './phase10-artifact.mjs';

const manifestFile = process.argv[2] || 'E:/cipher-platform/evidence/phase-10-artifact-manifest.json';
const outFile = process.argv[3] || 'E:/cipher-platform/evidence/phase-10-clean-install.json';
const port = Number(process.argv[4] || 8762);
const enginePort = Number(process.argv[5] || 8792);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const manifest = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
const source = manifest.source;
const checks = [];
const record = {
  schema: 'cipher-phase10-clean-install/1',
  at: new Date().toISOString(),
  artifact_tree_sha256: manifest.tree_sha256,
  manifest_file: manifestFile,
  source,
  checks,
};

// THE SOURCE MUST STILL BE THE ARTIFACT. If the tree moved under the manifest,
// nothing below means anything.
const now = treeManifest(source);
checks.push({
  name: 'source matches the manifest hash',
  ok: now.tree_sha256 === manifest.tree_sha256,
  detail: { manifest: manifest.tree_sha256, now: now.tree_sha256, file_count: now.files.length },
});
if (!checks[0].ok) {
  record.ok = false;
  record.stopped_here = 'ARTIFACT_HASH_MISMATCH';
  fs.writeFileSync(outFile, JSON.stringify(record, null, 2) + '\n', 'utf8');
  console.log(JSON.stringify(record, null, 1));
  process.exit(1);
}

// THE INSTALL IS A COPY, AND THE COPY IS HASHED AGAINST THE ARTIFACT.
const installDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-phase10-install-'));
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-phase10-home-'));
fs.cpSync(source, installDir, { recursive: true });
const copied = treeManifest(installDir);
checks.push({
  name: 'the installed copy is the artifact',
  ok: copied.tree_sha256 === manifest.tree_sha256,
  detail: { install_dir: installDir, tree_sha256: copied.tree_sha256, file_count: copied.files.length, bytes: copied.total_bytes },
});

const env = { ...process.env, CIPHER_HOME: home, CIPHER_PORT: String(port), COVERT_PORT: String(enginePort), COVERT_TOKEN_FILE: path.join(home, 'state', 'engine-token') };
const daemon = spawn(process.execPath, [path.join(installDir, 'src', 'main.mjs')], { env, cwd: installDir, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
let daemonLog = '';
daemon.stdout.on('data', (c) => { daemonLog += String(c); });
daemon.stderr.on('data', (c) => { daemonLog += String(c); });

function portOpen(p) {
  return new Promise((resolve) => {
    const sock = net.connect({ host: '127.0.0.1', port: p });
    const done = (v) => { try { sock.destroy(); } catch { /* ignore */ } resolve(v); };
    sock.setTimeout(1500);
    sock.on('connect', () => done(true));
    sock.on('error', () => done(false));
    sock.on('timeout', () => done(false));
  });
}

const base = 'http://127.0.0.1:' + port;
let auth = null;
async function api(pathname) {
  // LIVE status runs KWS and STT probes sequentially, each with its own 60 s
  // ceiling. A 60 s HTTP budget aborts before both real measurements can finish.
  const res = await fetch(base + pathname, { headers: auth ? { Authorization: 'Bearer ' + auth } : {}, signal: AbortSignal.timeout(180000) });
  const text = await res.text();
  let json;
  try { json = JSON.parse(text); } catch { json = { unparsed: text.slice(0, 400) }; }
  return { status: res.status, json };
}

let failure = null;
try {
  const started = Date.now();
  let up = false;
  while (Date.now() - started < 180000) {
    try { const r = await fetch(base + '/health', { signal: AbortSignal.timeout(3000) }); if (r.status === 200) { up = true; break; } } catch { /* not up */ }
    await sleep(500);
  }
  checks.push({ name: 'the installed daemon answers /health', ok: up, detail: { waited_ms: Date.now() - started } });
  if (!up) throw new Error('INSTALLED_DAEMON_NEVER_ANSWERED_HEALTH');

  const tokenStart = Date.now();
  while (Date.now() - tokenStart < 60000 && !auth) {
    try { const t = fs.readFileSync(path.join(home, 'state', 'http-auth', 'operator.token'), 'utf8').trim(); if (t) auth = t; } catch { /* not written yet */ }
    if (!auth) await sleep(500);
  }
  checks.push({ name: 'the install writes its own operator token into the temporary home', ok: Boolean(auth), detail: { home } });

  const senses = await api('/api/senses');
  checks.push({ name: 'the install serves the senses route', ok: senses.status === 200, detail: { status: senses.status } });

  const live = await api('/api/voice/live');
  const liveResult = live.json?.result ?? null;
  checks.push({
    name: 'the install serves the LIVE status and reports the runtime honestly',
    ok: live.status === 200 && Boolean(liveResult) && liveResult.on === false,
    detail: { status: live.status, on: liveResult?.on ?? null, qualified: liveResult?.qualified ?? null, missing: liveResult?.missing ?? null },
  });
} catch (error) {
  failure = String(error && error.message ? error.message : error);
  record.error = failure;
} finally {
  const stop = spawnSync(process.execPath, [path.join(installDir, 'src', 'main.mjs'), '--stop'], { env, cwd: installDir, encoding: 'utf8', timeout: 90000, windowsHide: true });
  const deadline = Date.now() + 60000;
  while (Date.now() < deadline) { if (!(await portOpen(port)) && !(await portOpen(enginePort))) break; await sleep(1000); }
  record.stop = { exit_code: stop.status, daemon_port_open: await portOpen(port), engine_port_open: await portOpen(enginePort) };
  record.daemon_log_tail = daemonLog.slice(-300);
}

record.ok = failure === null && checks.every((c) => c.ok === true);
record.not_proven = [
  'a model turn: the models are separate artifacts and are not part of this tree',
  'the shipping format: this gate verifies a hash-keyed tree, and a package can wrap it',
  'the operator home: nothing here touched it, by construction',
];
record.finished_at = new Date().toISOString();
fs.writeFileSync(outFile, JSON.stringify(record, null, 2) + '\n', 'utf8');
console.log(JSON.stringify(record, null, 1));
process.exit(record.ok ? 0 : 1);
