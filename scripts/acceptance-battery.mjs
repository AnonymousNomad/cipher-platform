// ACCEPTANCE BATTERY - the thing the operator actually asked for.
//
//   "have it build a website, launch it to the server, check it, delete it;
//    build a video game, launch the server, play it, delete it, take it down"
//
// Every scenario runs the WHOLE loop and reports each stage truthfully:
//   1. ASK      the resident to build it, for real, in an isolated workspace
//   2. BUILD    the files must actually appear
//   3. SERVE    it is served over real HTTP on a real port
//   4. CHECK    a real browser (Edge via playwright-core) opens it and the
//                page is asserted - not assumed
//   5. PLAY     for the game: the page state must CHANGE under input
//   6. DELETE   the scope is torn down and the reclamation is VERIFIED:
//                the process is dead, the port is free, the directory is gone
//
// A stage that does not happen is reported as a stage that did not happen.
// The battery never rounds up.

import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { pathToFileURL } from 'node:url';
import { assertSafeCipherHome } from '../src/home-guard.mjs';

const BASE = 'http://127.0.0.1:8741';
const HOME = assertSafeCipherHome(process.env.CIPHER_HOME || 'E:\\CipherHome', 'the acceptance battery');
const imp = (r) => import(pathToFileURL(path.join('E:/pc-manager', r)).href);

const { createRunScope, trackProcess, trackPort, teardownRunScope, portIsFree } = await imp('src/continuity/run-scope.mjs');
const browser = await imp('src/capabilities/browser-dev.mjs');

const tok = fs.readFileSync(path.join(HOME, 'state', 'http-auth', 'operator.token'), 'utf8').trim();
const sres = await fetch(BASE + '/api/session/start', { method: 'POST', headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' }, body: '{}' });
const cookie = (sres.headers.getSetCookie?.() || []).map((c) => c.split(';')[0]).join('; ');
const sess = await sres.json();
const H = { 'Content-Type': 'application/json', Cookie: cookie, 'X-Cipher-CSRF': sess.csrf || '' };

async function chat(message) {
  const t0 = Date.now();
  const r = await fetch(BASE + '/api/chat', { method: 'POST', headers: H, body: JSON.stringify({ message }) }).then((x) => x.json());
  const tr = r.execution_trace || {};
  const tools = (tr.events || []).filter((e) => e.kind === 'tool.execution.started' || e.kind === 'tool.execution.completed').map((e) => e.data?.tool).filter(Boolean);
  return { reply: String(r.reply || ''), ms: Date.now() - t0, tools, trace: tr, mark: r.mark, state: r.state, intent: r.intent, usage: r.mark?.usage };
}

function serve(dir, port = 0) {
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json' };
  const srv = http.createServer((req, res) => {
    const rel = decodeURIComponent((req.url || '/').split('?')[0]);
    let file = path.join(dir, rel === '/' ? 'index.html' : rel.replace(/^\/+/, ''));
    if (!file.startsWith(path.resolve(dir))) { res.writeHead(403); return res.end('no'); }
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
    if (!fs.existsSync(file)) { res.writeHead(404); return res.end('not found'); }
    res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' });
    res.end(fs.readFileSync(file));
  });
  return new Promise((resolve) => srv.listen(port, '127.0.0.1', () => resolve({ srv, port: srv.address().port })));
}

function listFiles(dir) {
  const out = [];
  const walk = (d, depth) => {
    if (depth > 6) return;
    let entries = [];
    try { entries = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p, depth + 1);
      else out.push({ path: p, rel: path.relative(dir, p), bytes: fs.statSync(p).size });
    }
  };
  walk(dir, 0);
  return out;
}

const results = [];
async function scenario(name, spec) {
  const report = { name, stages: {}, ok: false };
  const scope = createRunScope({ label: `acceptance-${name}`, purpose: spec.purpose });
  report.stages.scope = { path: scope.root };
  let server = null; let port = null; let proc = null;

  try {
    // ---- 1. ASK ----
    const ask = await chat(spec.prompt(scope.root));
    report.stages.ask = {
      ms: ask.ms, tools: ask.tools, state: ask.state, intent: ask.intent,
      usage: ask.usage, reply_chars: ask.reply.length,
      reply_head: ask.reply.split('\n').slice(0, 4).join(' ').slice(0, 220),
    };

    // ---- 2. BUILD ----
    const files = listFiles(scope.root).filter((f) => f.rel !== 'scope.json');
    report.stages.build = { files: files.length, names: files.map((f) => f.rel).slice(0, 12), bytes: files.reduce((n, f) => n + f.bytes, 0) };

    if (!files.length) {
      report.stages.serve = { skipped: 'nothing was built' };
      report.stages.check = { skipped: 'nothing to serve' };
    } else {
      // ---- 3. SERVE ----
      const s = await serve(scope.root);
      server = s.srv; port = s.port;
      trackPort(scope, port);
      report.stages.serve = { port, url: `http://127.0.0.1:${port}/` };

      // ---- 4. CHECK (+ 5. PLAY) ----
      const opened = await browser.open({ url: `http://127.0.0.1:${port}/` });
      report.stages.check = { status: opened.status, title: opened.title, nav_error: opened.nav_error };
      if (spec.play) {
        const before = await browser.evaluate({ expression: spec.play.before });
        await browser.click({ selector: spec.play.selector }).catch((e) => { report.stages.play = { click_error: String(e?.message || e) }; });
        await browser.keys({ key: spec.play.key || 'ArrowRight' }).catch(() => {});
        const after = await browser.evaluate({ expression: spec.play.after });
        const changed = JSON.stringify(before?.value) !== JSON.stringify(after?.value);
        report.stages.play = { before: before?.value, after: after?.value, state_changed: changed };
      }
      const snap = await browser.snapshot({});
      report.stages.check.text_seen = String(snap.text).slice(0, 300);
      const shot = await browser.screenshot({ roots: [scope.root], path: 'proof.png' });
      report.stages.screenshot = { bytes: shot.bytes, path: shot.path };
      await browser.closeSession();
    }
  } catch (e) {
    report.error = String(e?.message || e);
  } finally {
    // ---- 6. DELETE / TEARDOWN ----
    if (server) { try { server.close(); } catch { /* already closed */ } }
    await new Promise((r) => setTimeout(r, 300));
    const receipt = await teardownRunScope(scope, { reason: 'acceptance-complete' });
    const portFree = port ? await portIsFree(port) : true;
    const dirGone = !fs.existsSync(scope.root);
    report.stages.teardown = {
      processes_killed: receipt.processes.length, residual: receipt.residual.length,
      port_free: portFree, directory_gone: dirGone, ok: receipt.ok,
    };
    // A scenario PASSES only if the thing was actually BUILT, actually
    // SERVED, actually CHECKED in a real browser, and actually RECLAIMED.
    // The earlier version scored PASS on teardown alone and reported a
    // success for a run that produced nothing - the battery lied, and a
    // battery that lies is worse than no battery.
    const built = (report.stages.build?.files || 0) > 0;
    const served = Boolean(report.stages.serve?.port);
    const checked = report.stages.check?.status === 200;
    const played = spec.play ? report.stages.play?.state_changed === true : true;
    report.ok = built && served && checked && played && receipt.ok && portFree && dirGone && !report.error;
    report.verdict = { built, served, checked, played, reclaimed: receipt.ok && portFree && dirGone };
  }
  results.push(report);
  const s = report.stages;
  console.log(`\n[${report.name}]`);
  console.log(`   ask     ${s.ask ? `${s.ask.ms}ms tools=${JSON.stringify(s.ask.tools)} state=${s.ask.state}` : 'NOT RUN'}`);
  console.log(`   build   ${s.build ? `${s.build.files} files, ${s.build.bytes} bytes: ${JSON.stringify(s.build.names)}` : 'NOT RUN'}`);
  console.log(`   serve   ${s.serve?.url || s.serve?.skipped || 'NOT RUN'}`);
  console.log(`   check   ${s.check ? `status=${s.check.status} title=${JSON.stringify(s.check.title)}` : 'NOT RUN'}`);
  if (s.play) console.log(`   play    before=${JSON.stringify(s.play.before)} after=${JSON.stringify(s.play.after)} CHANGED=${s.play.state_changed}`);
  if (s.screenshot) console.log(`   shot    ${s.screenshot.bytes} bytes`);
  console.log(`   delete  ${s.teardown ? `killed=${s.teardown.processes_killed} residual=${s.teardown.residual} port_free=${s.teardown.port_free} dir_gone=${s.teardown.directory_gone}` : 'NOT RUN'}`);
  console.log(`   RESULT  ${report.ok ? 'PASS' : 'FAIL'}${report.error ? '  error: ' + report.error : ''}`);
  return report;
}

// ---------------- SCENARIO 1: a website ----------------
await scenario('website', {
  purpose: 'build a static site, serve it, check it in a real browser, delete it',
  prompt: (dir) => `Build a complete static website and write the files into ${dir}.

Requirements:
- index.html with a <title>, an <h1> and at least one <p>
- style.css linked from index.html
- The heading text must be exactly: Cipher Static Site
- No frameworks, no build step, no network access. Plain HTML and CSS.

Write the files with the fs_write tool. When you are done, reply with the words DONE.`,
});

// ---------------- SCENARIO 2: a playable game ----------------
await scenario('boat-game', {
  purpose: 'build a web game, serve it, play it in a real browser, delete it',
  prompt: (dir) => `Build a small playable web game and write the files into ${dir}.

Requirements:
- index.html containing a <canvas id="sea"> element and a <button id="sail">
- The button must, when clicked, change the page state: set the text of
  <div id="hull"> to the word SAIL
- game.js linked from index.html, containing the click handler
- No frameworks, no network access.

Write the files with the fs_write tool. When you are done, reply with the word DONE.`,
  play: {
    selector: '#sail',
    key: 'ArrowRight',
    before: 'document.getElementById("hull") ? document.getElementById("hull").textContent : "MISSING"',
    after: 'document.getElementById("hull") ? document.getElementById("hull").textContent : "MISSING"',
  },
});

// ---------------- SUMMARY ----------------
const passed = results.filter((r) => r.ok).length;
console.log('\n' + '='.repeat(72));
console.log(`ACCEPTANCE BATTERY   ${passed}/${results.length} scenarios passed`);
for (const r of results) console.log(`  ${r.ok ? 'PASS' : 'FAIL'}  ${r.name}`);
fs.writeFileSync(path.join('E:/pc-manager/artifacts/cipher-stress', 'acceptance.json'),
  JSON.stringify({ schema: 'cipher.acceptance/1', generated_at: new Date().toISOString(), results }, null, 2));
console.log('report: E:\\pc-manager\\artifacts\\cipher-stress\\acceptance.json');
process.exit(passed === results.length ? 0 : 1);
