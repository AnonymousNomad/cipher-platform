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
];

function makeNode(id) {
  return {
    id, textContent: '', className: '', hidden: false, disabled: false, title: '', children: [], listeners: [],
    addEventListener(type, fn) { this.listeners.push({ type, fn }); },
    appendChild(child) { this.children.push(child); return child; },
    replaceChildren(...kids) { this.children = kids.slice(); },
    setAttribute() {},
    contains() { return false; },
  };
}

function makeWorld(initialGoals, nextGoals = {}) {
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

async function bootFace(tag, initialGoals, nextGoals = {}) {
  const world = makeWorld(initialGoals, nextGoals);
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

test('the shipped face starts both controls disabled so they never look live before a read', () => {
  const html = fs.readFileSync(new URL('../src/ui/desktop/index.html', import.meta.url), 'utf8');
  assert.match(html, /<button[^>]*id="cc-pause"[^>]*disabled/, 'PAUSE must ship disabled');
  assert.match(html, /<button[^>]*id="cc-stop"[^>]*disabled/, 'STOP must ship disabled');
});
