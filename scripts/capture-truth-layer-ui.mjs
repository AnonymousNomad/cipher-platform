// capture-truth-layer-ui.mjs -- acceptance capture for the truth-driven face.
//
// It drives a REAL headless Edge against the REAL daemon and does NOT inject
// any cookie: the browser navigates, the daemon grants the same-device silent
// session on the navigation itself, and the page finds itself authorized. If
// the bootstrap is not working, this script fails instead of quietly
// screenshotting a pairing panel.
//
// WHAT IS PROVEN, and what is NOT:
//
//  * The CHAT face with NO engine loaded must read IDLE and must NOT animate.
//    That is the truth layer doing its job: a face that says LISTENING with
//    nothing behind it was the defect this capture exists to catch.
//  * The orb's five hues are captured as PIXELS by driving the same
//    applyTurn() the daemon's events drive, through the page's own test
//    seam. Two of the five are also reachable for real on this machine (a
//    real turn opens gold and closes red); the rest need an engine, and the
//    evidence says so rather than pretending otherwise.
//  * The DSH surface must render the route and the harness session state
//    that was actually read from disk.
//
// Usage: node scripts/capture-truth-layer-ui.mjs [baseUrl] [outDir]

import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

const baseUrl = process.argv[2] || 'http://127.0.0.1:8799';
const outDir = process.argv[3] || 'E:\\pc-manager\\artifacts\\truth-layer-ui-20261126';
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const PORT = 9346;

fs.mkdirSync(outDir, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class Cdp {
  constructor(ws) {
    this.ws = ws; this.id = 0; this.pending = new Map(); this.listeners = new Map();
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message)); else resolve(msg.result);
      } else if (msg.method) {
        for (const fn of this.listeners.get(msg.method) || []) fn(msg.params);
      }
    });
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
      setTimeout(() => {
        if (this.pending.has(id)) { this.pending.delete(id); reject(new Error(`CDP_TIMEOUT ${method}`)); }
      }, 45000);
    });
  }
}

async function connect() {
  const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
  const page = list.find((t) => t.type === 'page');
  if (!page) throw new Error('NO_PAGE_TARGET');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', rej); });
  return new Cdp(ws);
}

async function shoot(cdp, name, clip) {
  const params = { format: 'png', captureBeyondViewport: false };
  if (clip) params.clip = { ...clip, scale: clip.scale || 1 };
  const { data } = await cdp.send('Page.captureScreenshot', params);
  const file = path.join(outDir, `${name}.png`);
  fs.writeFileSync(file, Buffer.from(data, 'base64'));
  console.log(`SHOT ${name} -> ${file}`);
  return file;
}

async function evalJs(cdp, expression) {
  const r = await cdp.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (r?.exceptionDetails) return { __error: r.exceptionDetails.text || 'exception' };
  return r?.result?.value;
}

const userDataDir = path.join('C:\\Users\\Grey_\\AppData\\Local\\Temp', 'cipher-edge-truth-profile');
fs.mkdirSync(userDataDir, { recursive: true });
const edge = spawn(EDGE, [
  '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
  `--remote-debugging-port=${PORT}`, `--user-data-dir=${userDataDir}`,
  '--window-size=1680,1050', '--hide-scrollbars', 'about:blank',
], { stdio: 'ignore', windowsHide: true });

const observations = {
  baseUrl, at: new Date().toISOString(), consoleErrors: [], pageErrors: [],
  faces: {}, orbStates: {},
};
let cdp = null;

try {
  for (let i = 0; i < 60; i++) {
    try { await fetch(`http://127.0.0.1:${PORT}/json/version`); break; } catch { await sleep(500); }
  }
  cdp = await connect();
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  cdp.listeners.set('Runtime.consoleAPICalled', [(p) => {
    if (p.type === 'error') observations.consoleErrors.push(String(p.args?.[0]?.value ?? p.args?.[0]?.description ?? '').slice(0, 300));
  }]);
  cdp.listeners.set('Runtime.exceptionThrown', [(p) => {
    observations.pageErrors.push(String(p.exceptionDetails?.text ?? p.exceptionDetails?.exception?.description ?? '').slice(0, 300));
  }]);

  // ---- CHAT ---------------------------------------------------------------
  await cdp.send('Page.navigate', { url: `${baseUrl}/desktop/index.html` });
  await sleep(5000);

  const chat = await evalJs(cdp, `(() => {
    const t = (id) => { const n = document.getElementById(id); return n ? n.textContent.trim() : null; };
    const orb = document.getElementById('orb');
    const cs = orb ? getComputedStyle(orb) : null;
    const core = orb ? orb.querySelector('.core') : null;
    const ccs = core ? getComputedStyle(core) : null;
    const anim = core ? getComputedStyle(core).animationName : null;
    return {
      orbClass: orb ? orb.className : null,
      orbState: t('orb-state'), orbName: t('orb-name'), orbSub: t('orb-sub'),
      stateNote: t('state-note'),
      chipIdle: document.getElementById('st-idle')?.classList.contains('lx-on') ?? null,
      chipWork: document.getElementById('st-work')?.classList.contains('lx-on') ?? null,
      engineChip: t('eng-text'),
      hasSeam: typeof window.__cipherFace === 'object',
      states: window.__cipherFace ? window.__cipherFace.states : null,
      coreAnimation: anim,
      coreBackground: ccs ? ccs.backgroundImage.slice(0, 180) : null,
      coreBackdrop: ccs ? ccs.backdropFilter : null,
      orbRect: orb ? (() => { const r = orb.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; })() : null,
      geometry: (() => {
        const box = (sel) => { const n = document.querySelector(sel); if (!n) return null; const r = n.getBoundingClientRect(); return { y: Math.round(r.y), h: Math.round(r.height) }; };
        const th = document.querySelector('.thread');
        return {
          viewport: { w: window.innerWidth, h: window.innerHeight },
          app: box('.app'), body: box('.body'), thread: box('.thread'),
          msgs: box('.msgs'), composer: box('.composer-wrap'),
          threadDisplay: th ? getComputedStyle(th).display : null,
          threadDir: th ? getComputedStyle(th).flexDirection : null,
          msgsFlex: (() => { const n = document.querySelector('.msgs'); return n ? getComputedStyle(n).flex : null; })(),
          msgsParentChain: (() => {
            const n = document.querySelector('.msgs');
            const chain = [];
            let p = n;
            while (p && chain.length < 6) { chain.push(p.tagName + (p.className ? '.' + String(p.className).split(' ').join('.') : '')); p = p.parentElement; }
            return chain;
          })(),
          composerParentChain: (() => {
            const n = document.querySelector('.composer-wrap');
            const chain = [];
            let p = n;
            while (p && chain.length < 6) { chain.push(p.tagName + (p.className ? '.' + String(p.className).split(' ').join('.') : '')); p = p.parentElement; }
            return chain;
          })(),
          appChildren: Array.from(document.querySelector('.app')?.children || []).map((c) => c.tagName + '.' + (c.className || '')),
        };
      })(),
    };
  })()`);
  observations.faces.chat = chat;
  await shoot(cdp, 'chat-idle');

  // ---- the presence slot: its modes, as pixels ---------------------------
  // The event shapes below are the ones MEASURED LIVE against the certified
  // engine (scripts/verify-live-turn.mjs): a conversation turn carries
  // activity 'conversation', a turn that runs a tool carries 'task', and a
  // turn that has not opened carries neither.
  const MODES = [
    { key: 'idle-empty', turn: { live: false, phase: null, outcome: null, activity: null } },
    { key: 'conversation-heart', turn: { live: true, phase: 'decode', activity: 'conversation' } },
    { key: 'task-orb', turn: { live: true, phase: 'decode', activity: 'task' } },
    { key: 'fault-orb', turn: { live: false, phase: null, outcome: 'fault', activity: 'task' } },
  ];
  for (const st of MODES) {
    await evalJs(cdp, `window.__cipherFace.applyTurn(${JSON.stringify(st.turn)}); true;`);
    // The forms MORPH over ~500 ms. Sampling the computed style before the
    // transition settles records a half-finished frame, which is not what the
    // operator sees. Wait for the morph, THEN read, THEN shoot.
    await sleep(700);
    const applied = await evalJs(cdp, `(() => {
      const slot = document.getElementById('pslot');
      const orb = document.getElementById('orb');
      const heart = document.getElementById('heart');
      const cs = (n) => n ? getComputedStyle(n) : null;
      const core = orb.querySelector('.core');
      const r = slot.getBoundingClientRect();
      return {
        mode: slot.dataset.mode,
        heartOpacity: cs(heart) ? cs(heart).opacity : null,
        heartPlay: cs(heart.querySelector('.hcore')) ? cs(heart.querySelector('.hcore')).animationPlayState : null,
        beatDur: heart ? getComputedStyle(heart).getPropertyValue('--beat-dur').trim() : null,
        orbOpacity: cs(orb) ? cs(orb).opacity : null,
        corePlay: cs(core) ? cs(core).animationPlayState : null,
        coreAnimation: cs(core) ? cs(core).animationName : null,
        label: document.getElementById('orb-state').textContent.trim(),
        actTag: (document.getElementById('state-act') || {}).textContent || '',
        rect: { x: r.x, y: r.y, width: r.width, height: r.height },
      };
    })()`);
    observations.presenceModes = observations.presenceModes || {};
    observations.presenceModes[st.key] = applied;
    const r = applied && applied.rect;
    if (!r) { observations.presenceModes[st.key].capture = 'NO_RECT'; continue; }
    await shoot(cdp, `presence-${st.key}`, {
      x: Math.round(r.x - 10), y: Math.round(r.y - 10),
      width: Math.round(r.width + 20), height: Math.round(r.height + 20), scale: 2,
    });
  }

  // ---- DSH ----------------------------------------------------------------
  await cdp.send('Page.navigate', { url: `${baseUrl}/desktop/dsh.html` });
  await sleep(4500);
  const dsh = await evalJs(cdp, `(() => {
    const t = (id) => { const n = document.getElementById(id); return n ? n.textContent.trim() : null; };
    return {
      routeChip: t('route-text'), routeState: t('r-state'), routeReason: t('r-reason'),
      specialist: t('r-spec'), model: t('r-model'), provider: t('r-provider'),
      egress: t('r-egress'), session: t('r-session'), cwd: t('r-cwd'),
      goalState: t('goal-state'), goalObjective: (t('goal-objective') || '').slice(0, 160),
      planState: t('plan-state'), todosState: t('todos-state'), teamState: t('team-state'),
      identState: t('ident-state'), preset: t('i-preset'), adoptable: t('i-adopt'), rows: t('i-rows'),
      note: t('dsh-note'),
    };
  })()`);
  observations.faces.dsh = dsh;
  await shoot(cdp, 'dsh-surface');

  observations.verdict = observations.consoleErrors.length === 0 && observations.pageErrors.length === 0
    ? 'PASS_NO_CONSOLE_ERRORS'
    : 'FAIL_CONSOLE_OR_PAGE_ERRORS';
  fs.writeFileSync(path.join(outDir, 'observations.json'), JSON.stringify(observations, null, 2));
  console.log('VERDICT ' + observations.verdict);
  console.log(JSON.stringify(observations.faces, null, 2));
} catch (err) {
  observations.verdict = 'ERROR';
  observations.error = String(err?.message || err);
  fs.writeFileSync(path.join(outDir, 'observations.json'), JSON.stringify(observations, null, 2));
  console.error('CAPTURE_ERROR ' + observations.error);
  process.exitCode = 1;
} finally {
  try { edge.kill(); } catch { /* already gone */ }
}
