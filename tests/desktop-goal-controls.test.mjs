// GOAL CONTROLS — DESKTOP FACE.
// The OBJECTIVE card's PAUSE and STOP buttons act on the goal the card shows:
// PAUSE posts /api/goals/<id>/pause while running and becomes RESUME (posting
// /api/goals/<id>/run) while paused; STOP posts /api/goals/<id>/stop only while
// the goal is running. Both are disabled whenever their action would do nothing.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const MODULE = new URL('../src/ui/desktop/command-centre.js', import.meta.url);
const realSetTimeout = globalThis.setTimeout;
const IDS = [
  'cc-goals', 'cc-goals-note', 'cc-objective-kicker', 'cc-objective-title', 'cc-objective-meta', 'cc-objective-note',
  'cc-pause', 'cc-stop', 'cc-foot-goal', 'cc-captured', 'cc-workspace', 'cc-foot-egress', 'cc-foot-build',
  'cc-operator', 'cc-approval', 'cc-approval-note', 'cc-approval-title', 'cc-approval-path',
  'cc-delegate-modal', 'cc-delegate-question', 'cc-delegate-status', 'cc-delegate-model', 'cc-waiting', 'cc-asked', 'cc-authority-note', 'cc-foot-approval',
];

function makeNode(id) {
  return {
    id, textContent: '', className: '', hidden: false, disabled: false, title: '', children: [], listeners: [],
    addEventListener(type, fn) { this.listeners.push({ type, fn }); },
    appendChild(child) { this.children.push(child); return child; },
    get firstChild() { return this.children[0] || null; },
    removeChild(child) { this.children = this.children.filter((c) => c !== child); return child; },
    replaceChildren(...kids) { this.children = kids.slice(); },
    setAttribute() {},
    contains() { return false; },
  };
}

function makeWorld(initialGoals, nextGoals = {}, pending = []) {
  const nodes = new Map();
  for (const id of IDS) nodes.set(id, makeNode(id));
  const document = {
    getElementById(id) { return nodes.get(id) || null; },
    createElement() { return makeNode(''); },
    addEventListener() {},
  };
  const calls = [];
  let goalsBody = initialGoals;
  const fetch = async (path, options = {}) => {
    const p = String(path);
    calls.push({ path: p, options });
    const key = p.split('?')[0];
    const ok = (body) => ({ ok: true, status: 200, text: async () => JSON.stringify(body), json: async () => body });
    if (key === '/api/session') return ok({ csrf: 'test-csrf' });
    if (key === '/api/pending') return ok({ pending });
    if (key === '/api/goals') return ok(goalsBody);
    const post = key.match(/^\/api\/goals\/([^/]+)\/(pause|run|stop)$/);
    if (post && options.method === 'POST') {
      const id = decodeURIComponent(post[1]);
      const action = post[2];
      if (Object.hasOwn(nextGoals, id + ':' + action)) {
        goalsBody = nextGoals[id + ':' + action];
        return ok({ goal: goalsBody.goals[0] });
      }
      return ok({ goal: goalsBody.goals[0] });
    }
    return ok({});
  };
  return { nodes, document, fetch, calls };
}

async function bootFace(tag, initialGoals, nextGoals = {}, pending = []) {
  const world = makeWorld(initialGoals, nextGoals, pending);
  const saved = {
    document: globalThis.document, window: globalThis.window, fetch: globalThis.fetch, setInterval: globalThis.setInterval,
  };
  globalThis.document = world.document;
  globalThis.window = {};
  globalThis.fetch = world.fetch;
  globalThis.setInterval = () => 0;
  try {
    await import(MODULE.href + '?goal-controls=' + encodeURIComponent(tag));
    for (let i = 0; i < 200; i += 1) {
      await new Promise((resolve) => realSetTimeout(resolve, 0));
      if (String(world.nodes.get('cc-captured').textContent).startsWith('CAPTURED')) break;
    }
  } catch (error) {
    globalThis.document = saved.document;
    globalThis.window = saved.window;
    globalThis.fetch = saved.fetch;
    globalThis.setInterval = saved.setInterval;
    throw error;
  }
  return { world, saved };
}
function restore(saved) {
  globalThis.document = saved.document;
  globalThis.window = saved.window;
  globalThis.fetch = saved.fetch;
  globalThis.setInterval = saved.setInterval;
}
const goal = (status) => ({ goals: [{ id: 'g_1', objective: 'Write the file', status, workspace: 'E:/ws' }] });
const clickOf = (node) => node.listeners.find((l) => l.type === 'click');

test('a running goal offers PAUSE and STOP, and PAUSE posts the pause route with CSRF', async () => {
  const { world, saved } = await bootFace('running', goal('running'), { 'g_1:pause': goal('paused') });
  try {
    const pause = world.nodes.get('cc-pause');
    const stop = world.nodes.get('cc-stop');
    assert.equal(pause.textContent, 'PAUSE');
    assert.equal(pause.disabled, false, 'PAUSE is enabled while the goal is running');
    assert.equal(stop.disabled, false, 'STOP is enabled while the goal is running');
    assert.match(world.nodes.get('cc-objective-kicker').textContent, /RUNNING/, 'the card shows the true status');
    const note = world.nodes.get('cc-objective-note').textContent;
    assert.match(note, /next attempt boundary/i, 'the card says when a pause takes effect');
    assert.match(note, /already in flight finishes/i, 'the card never implies a pause kills a call mid-flight');
    await clickOf(pause).fn({ preventDefault() {} });
    const post = world.calls.find((c) => c.path === '/api/goals/g_1/pause' && c.options.method === 'POST');
    assert.ok(post, 'clicking PAUSE must post /api/goals/g_1/pause');
    assert.equal(post.options.headers['x-cipher-csrf'], 'test-csrf');
    assert.equal(world.nodes.get('cc-pause').textContent, 'RESUME', 'the card repaints paused as RESUME');
  } finally {
    restore(saved);
  }
});

test('a paused goal offers RESUME through the run route and refuses STOP', async () => {
  const { world, saved } = await bootFace('paused', goal('paused'), { 'g_1:run': goal('running') });
  try {
    const pause = world.nodes.get('cc-pause');
    const stop = world.nodes.get('cc-stop');
    assert.equal(pause.textContent, 'RESUME');
    assert.equal(pause.disabled, false, 'RESUME is enabled while the goal is paused');
    assert.equal(stop.disabled, true, 'STOP is disabled when the goal is not running');
    assert.match(world.nodes.get('cc-objective-kicker').textContent, /PAUSED/, 'the card shows the true status');
    await clickOf(pause).fn({ preventDefault() {} });
    const post = world.calls.find((c) => c.path === '/api/goals/g_1/run' && c.options.method === 'POST');
    assert.ok(post, 'clicking RESUME must post the existing run route');
    assert.equal(post.options.headers['x-cipher-csrf'], 'test-csrf');
    assert.equal(world.nodes.get('cc-pause').textContent, 'PAUSE', 'the card repaints running as PAUSE again');
  } finally {
    restore(saved);
  }
});

test('STOP posts the stop route for the running goal the card shows', async () => {
  const { world, saved } = await bootFace('stop', goal('running'), { 'g_1:stop': goal('stopped') });
  try {
    const stop = world.nodes.get('cc-stop');
    await clickOf(stop).fn({ preventDefault() {} });
    const post = world.calls.find((c) => c.path === '/api/goals/g_1/stop' && c.options.method === 'POST');
    assert.ok(post, 'clicking STOP must post /api/goals/g_1/stop');
    assert.equal(post.options.headers['x-cipher-csrf'], 'test-csrf');
    assert.equal(world.nodes.get('cc-stop').disabled, true, 'STOP is disabled once the goal is stopped');
    assert.equal(world.nodes.get('cc-pause').disabled, true, 'a stopped goal offers no RESUME');
  } finally {
    restore(saved);
  }
});

test('both controls are disabled when the goal is done, exhausted, blocked or absent', async () => {
  for (const status of ['stopped', 'done', 'exhausted', 'blocked', 'blocked_plan', 'open']) {
    const { world, saved } = await bootFace('state-' + status, goal(status));
    try {
      assert.equal(world.nodes.get('cc-pause').disabled, true, 'PAUSE/RESUME disabled for ' + status);
      assert.equal(world.nodes.get('cc-pause').textContent, 'PAUSE', 'no RESUME offered for ' + status);
      assert.equal(world.nodes.get('cc-stop').disabled, true, 'STOP disabled for ' + status);
      assert.ok(String(world.nodes.get('cc-objective-kicker').textContent).includes(status.toUpperCase()), 'the card shows the true status ' + status);
    } finally {
      restore(saved);
    }
  }
  const { world, saved } = await bootFace('none', { goals: [] });
  try {
    assert.equal(world.nodes.get('cc-pause').disabled, true, 'PAUSE disabled when there is no goal');
    assert.equal(world.nodes.get('cc-stop').disabled, true, 'STOP disabled when there is no goal');
  } finally {
    restore(saved);
  }
});

test('a stopped goal shows its recorded stopped_reason on the face', async () => {
  const withReason = { goals: [{ id: 'g_1', objective: 'Write the file', status: 'stopped', stopped_reason: 'stopped by operator', workspace: 'E:/ws' }] };
  const { world, saved } = await bootFace('stopped-reason', withReason);
  try {
    assert.match(world.nodes.get('cc-objective-note').textContent, /stopped by operator/, 'the objective note shows why the goal stopped');
    const li = world.nodes.get('cc-goals').children[0];
    const meta = li && li.children[1] ? String(li.children[1].textContent) : '';
    assert.match(meta, /stopped \(stopped by operator\)/, 'the MISSION row carries the stop cause');
  } finally {
    restore(saved);
  }
});

test('the shipped face starts both controls disabled so they never look live before a read', () => {
  const html = fs.readFileSync(new URL('../src/ui/desktop/index.html', import.meta.url), 'utf8');
  assert.match(html, /<button[^>]*id="cc-pause"[^>]*disabled/, 'PAUSE must ship disabled');
  assert.match(html, /<button[^>]*id="cc-stop"[^>]*disabled/, 'STOP must ship disabled');
});

test('#6 MISSION lists active goals first and hides finished clutter', async () => {
  const list = [
    { id: 'g_done', objective: 'finished fixture', status: 'done' },
    { id: 'g_stop', objective: 'stopped fixture', status: 'stopped' },
    { id: 'g_exh', objective: 'exhausted fixture', status: 'exhausted' },
    { id: 'g_open', objective: 'open probe', status: 'open' },
    { id: 'g_run', objective: 'live work', status: 'running' },
  ];
  const { world, saved } = await bootFace('mission-clean', { goals: list });
  try {
    const rows = world.nodes.get('cc-goals').children;
    assert.equal(rows.length, 2, 'only the active goals are listed');
    const ids = rows.map((li) => String(li.children[1].textContent));
    assert.ok(ids.some((t) => t.startsWith('g_run')), 'the running goal is listed');
    assert.ok(ids.some((t) => t.startsWith('g_open')), 'the open goal is listed');
    assert.ok(ids.every((t) => !t.startsWith('g_done') && !t.startsWith('g_stop') && !t.startsWith('g_exh')), 'finished goals are hidden');
    assert.match(world.nodes.get('cc-objective-kicker').textContent, /g_run/, 'the OBJECTIVE card prefers the running goal over a newer finished one');
    assert.match(world.nodes.get('cc-goals-note').textContent, /5 goal\(s\) on record - 2 active, 3 finished hidden/);
  } finally {
    restore(saved);
  }
});

test('#6 with nothing active, the newest finished goals are limited and counted', async () => {
  const list = ['a', 'b', 'c', 'd'].map((x) => ({ id: 'g_' + x, objective: 'fixture ' + x, status: 'done' }));
  const { world, saved } = await bootFace('mission-all-finished', { goals: list });
  try {
    assert.equal(world.nodes.get('cc-goals').children.length, 2, 'at most two finished goals are shown');
    assert.match(world.nodes.get('cc-goals-note').textContent, /no active goal; showing 2 newest, 2 finished hidden/);
    assert.match(world.nodes.get('cc-objective-kicker').textContent, /g_a/);
  } finally {
    restore(saved);
  }
});

test('#7 clicking OPERATOR with nothing pending gives visible feedback', async () => {
  const { world, saved } = await bootFace('operator-empty', goal('running'));
  try {
    const btn = world.nodes.get('cc-operator');
    const click = btn.listeners.find((l) => l.type === 'click');
    assert.ok(click, 'OPERATOR must have a click handler');
    click.fn({});
    assert.equal(btn.textContent, 'NOTHING WAITING');
    assert.equal(world.nodes.get('cc-approval-note').textContent, 'Nothing is waiting for you.');
  } finally {
    restore(saved);
  }
});

test('#7 clicking OPERATOR opens the cloud-delegation picker when one is waiting', async () => {
  const rec = { id: 'p_q1', kind: 'question', question: 'Which cloud model?', options: { type: 'cloud_model_choice', models: [{ key: 'nvidia|a', label: 'A' }, { key: 'nvidia|b', label: 'B' }], recommended: 'nvidia|b' } };
  const { world, saved } = await bootFace('operator-delegate', goal('running'), {}, [rec]);
  try {
    const modal = world.nodes.get('cc-delegate-modal');
    assert.equal(modal.hidden, false, 'the pending picker is shown on read');
    modal.hidden = true;
    const click = world.nodes.get('cc-operator').listeners.find((l) => l.type === 'click');
    click.fn({});
    assert.equal(modal.hidden, false, 'clicking OPERATOR re-opens the picker');
    assert.equal(world.nodes.get('cc-delegate-model').children.length, 2);
    assert.equal(world.nodes.get('cc-delegate-question').textContent, 'Which cloud model?');
  } finally {
    restore(saved);
  }
});

test('#6 goals not updated in 24h are hidden as old and the card says no active goal', async () => {
  const oldList = [
    { id: 'g_old1', objective: 'old fixture one', status: 'running', updated_at: '2026-11-18T16:01:49.415Z' },
    { id: 'g_old2', objective: 'old fixture two', status: 'open', updated_at: '2026-11-18T15:48:57.590Z' },
    { id: 'g_old3', objective: 'old done', status: 'done', updated_at: '2026-11-18T16:27:02.427Z' },
  ];
  const { world, saved } = await bootFace('mission-old', { goals: oldList });
  try {
    const rows = world.nodes.get('cc-goals').children;
    assert.equal(rows.length, 1, 'no old fixture fills the list');
    assert.equal(rows[0].textContent, 'NO ACTIVE GOAL');
    assert.match(world.nodes.get('cc-objective-kicker').textContent, /NO ACTIVE GOAL/);
    assert.match(world.nodes.get('cc-objective-title').textContent, /3 old goal record\(s\) are hidden/);
    assert.equal(world.nodes.get('cc-goals-note').textContent, '3 goal(s) on record - no active goal; 3 old record(s) hidden (not updated in 24h).');
    assert.equal(world.nodes.get('cc-pause').disabled, true);
    assert.equal(world.nodes.get('cc-stop').disabled, true);
  } finally {
    restore(saved);
  }
});
