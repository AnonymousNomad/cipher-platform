// STAGE 1 · REASONING READABILITY (WS-9 items 2, 3, 10).
// The model's reasoning for a turn stays readable after the turn: one THINKING
// PROCESS card per turn in the desktop face, rendered from /api/chat/history,
// and /history in the terminal prints the reasoning (or one honest line when
// the turn carries none). Pure functions first, then the shipped client module
// driven against a stand-in DOM, then the /history command and wrap().
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  reasoningFromTurn, reasoningFromBody, cloudReasoning, headerInfo, shortModel, thinkingText,
  stateText, noSummaryLine, foldOnFinish, logAtEnd,
} from '../src/ui/desktop/reasoning.js';
import { wrap } from '../src/tui/render.mjs';
import { commandHandlers } from '../src/tui/commands.mjs';

const MODEL = 'gemma-4-E4B-it-ultra-uncensored-heretic-Q4_K_M.gguf';

// A trace shaped exactly like the live history records measured 2026-12-23:
// execution_trace is an OBJECT whose events carry kind/data, and reasoning is
// { capability, userFacingSummary, privateReasoningObserved, disclosure }.
function traceWith({ text = '', capability = text ? 'declared-summary-channel-observed' : 'declared-summary-channel-empty', model = MODEL, privateObserved = Boolean(text) } = {}) {
  const events = [{ id: 'e0', at: '2026-12-23T17:42:45.000Z', kind: 'turn.started', data: { status: 'accepted' } }];
  if (text) events.push({ id: 'e1', at: '2026-12-23T17:42:46.000Z', kind: 'model.reasoning_summary.delta', data: { text: text.slice(0, 4) } });
  events.push({
    id: 'e2', at: '2026-12-23T17:42:47.000Z', kind: 'model.reasoning_capability',
    data: {
      provider: 'covert-engine',
      summaryChannelDeclared: capability.indexOf('declared-summary-channel') === 0,
      summaryObserved: Boolean(text),
      privateReasoningObserved: capability === 'private-reasoning-suppressed' || Boolean(privateObserved),
      disclosure: 'summary-only',
    },
  });
  if (text) events.push({ id: 'e3', at: '2026-12-23T17:42:47.100Z', kind: 'model.reasoning_summary.completed', data: { text } });
  return {
    schema: 'cipher.execution-trace/1', id: 'trace-1', createdAt: '2026-12-23T17:42:45.000Z', status: 'completed',
    model: { provider: 'covert-engine', name: model, build: 'covert-engine-inprocess-b12969-allfam-r8-20261222' },
    reasoning: { capability, userFacingSummary: Boolean(text), privateReasoningObserved: capability === 'private-reasoning-suppressed' || Boolean(privateObserved), disclosure: 'summary-only' },
    events,
  };
}

function historyTurn(overrides = {}) {
  const text = overrides.text === undefined ? 'The user asks what Cipher is. Plan: state the product identity in one sentence.' : overrides.text;
  const trace = overrides.trace === undefined ? traceWith({ text }) : overrides.trace;
  return {
    id: 'turn-1', ts: '2026-12-23T17:42:45.186Z', operator: 'In one short sentence, what is Cipher?',
    reply: 'Cipher is a local AI assistant.', intent: 'model', state: 'observant',
    mark: { model: MODEL, summary: '24.1 tok/s · 2246→130 tok · ttft 9.50s · turn 15.8s' },
    execution_trace: trace,
    ...overrides.extra,
  };
}

// ---- pure: extraction from the turn record ----------------------------------

test('reasoningFromTurn reads the completed summary from a history turn', () => {
  const text = 'The user asks what Cipher is. Plan: state the product identity in one sentence.';
  const r = reasoningFromTurn(historyTurn({ text }));
  assert.equal(r.text, text);
  assert.equal(r.chars, text.length);
  assert.equal(r.model, MODEL);
  assert.equal(r.state, 'recorded');
  assert.equal(r.thinking, 'on');
  assert.equal(r.at, '2026-12-23T17:42:45.186Z');
});

test('reasoningFromTurn prefers the completed event and falls back to the delta frames', () => {
  const deltasOnly = {
    execution_trace: {
      model: { name: MODEL },
      reasoning: { capability: 'declared-summary-channel-observed', userFacingSummary: true, privateReasoningObserved: true },
      events: [
        { kind: 'model.reasoning_summary.delta', data: { text: 'Plan: ' } },
        { kind: 'model.reasoning_summary.delta', data: { text: 'answer pong.' } },
      ],
    },
  };
  const fromDeltas = reasoningFromTurn(deltasOnly);
  assert.equal(fromDeltas.text, 'Plan: answer pong.');
  assert.equal(fromDeltas.state, 'recorded');
  const both = {
    execution_trace: {
      model: { name: MODEL },
      events: [
        { kind: 'model.reasoning_summary.delta', data: { text: 'partial' } },
        { kind: 'model.reasoning_summary.completed', data: { text: '  the full summary  ' } },
      ],
    },
  };
  const r = reasoningFromTurn(both);
  assert.equal(r.text, 'the full summary');
  assert.equal(r.chars, 'the full summary'.length);
});

test('reasoningFromTurn: a declared channel with no summary text is empty, never a fabricated summary', () => {
  const r = reasoningFromTurn(historyTurn({ trace: traceWith({ text: '', capability: 'declared-summary-channel-empty', privateObserved: false }) }));
  assert.equal(r.text, '');
  assert.equal(r.chars, 0);
  assert.equal(r.state, 'empty');
  assert.equal(r.thinking, 'not-reported');
  assert.equal(r.model, MODEL);
});

test('reasoningFromTurn: a turn with no trace is NOT REPORTED and keeps the mark model', () => {
  const r = reasoningFromTurn({ operator: 'hey', reply: 'hi', mark: { model: MODEL } });
  assert.equal(r.text, '');
  assert.equal(r.state, 'not-reported');
  assert.equal(r.thinking, 'not-reported');
  assert.equal(r.model, MODEL);
});

test('reasoningFromTurn: private reasoning without a summary channel is suppressed', () => {
  const r = reasoningFromTurn(historyTurn({ trace: traceWith({ text: '', capability: 'private-reasoning-suppressed', privateObserved: true }) }));
  assert.equal(r.text, '');
  assert.equal(r.state, 'suppressed');
  assert.equal(r.thinking, 'suppressed');
});

test('reasoningFromTurn tolerates an array-shaped trace', () => {
  const r = reasoningFromTurn({ execution_trace: [{ kind: 'model.reasoning_summary.completed', data: { text: 'array shaped' } }] });
  assert.equal(r.text, 'array shaped');
  assert.equal(r.state, 'recorded');
  assert.equal(r.model, '');
});

test('reasoningFromBody: POST body reasoning_summary, then the carried trace, then an empty body is unrecorded', () => {
  const fromField = reasoningFromBody({ reasoning_summary: '  Plan: reply pong.  ' });
  assert.equal(fromField.text, 'Plan: reply pong.');
  assert.equal(fromField.chars, 17);
  assert.equal(fromField.source, 'body.reasoning_summary');
  const fromTrace = reasoningFromBody({ execution_trace: traceWith({ text: 'carried trace' }) });
  assert.equal(fromTrace.text, 'carried trace');
  assert.equal(fromTrace.state, 'recorded');
  const emptyDeclared = reasoningFromBody({ execution_trace: traceWith({ text: '', capability: 'declared-summary-channel-empty', privateObserved: false }) });
  assert.equal(emptyDeclared.text, '');
  assert.equal(emptyDeclared.state, 'empty');
  assert.ok(emptyDeclared.capability, 'a carried trace with no reasoning event is still a reading');
  const nothing = reasoningFromBody({});
  assert.equal(nothing.text, '');
  assert.equal(nothing.capability, '');
  const cloud = cloudReasoning('nvidia', 'qwen/qwen4-35b-a3b');
  assert.equal(cloud.state, 'no-channel');
  assert.equal(cloud.text, '');
  assert.equal(cloud.model, 'cloud:nvidia/qwen/qwen4-35b-a3b');
});

// ---- pure: card header and state wording ------------------------------------

test('headerInfo always carries model, character count and thinking state', () => {
  assert.equal(headerInfo({ model: MODEL, chars: 486, thinking: 'on' }), 'gemma-4-E4B-it-ultra-uncensored-heretic-Q4_K_M · 486 ch · thinking on');
  assert.equal(shortModel('E:\\models\\gemma-4-E4B-it.gguf'), 'gemma-4-E4B-it');
  assert.equal(shortModel('cloud:nvidia/qwen/qwen4-35b-a3b'), 'cloud:nvidia/qwen/qwen4-35b-a3b');
  assert.equal(headerInfo({}), 'model NOT REPORTED · 0 ch · thinking NOT REPORTED');
  assert.equal(headerInfo({ chars: -5 }), 'model NOT REPORTED · 0 ch · thinking NOT REPORTED');
  assert.equal(thinkingText('on'), 'thinking on');
  assert.equal(thinkingText('off'), 'thinking off · instant');
  assert.equal(thinkingText('not-read'), 'thinking NOT READ');
  assert.equal(thinkingText('unavailable'), 'thinking UNAVAILABLE');
  assert.equal(thinkingText('whatever'), 'thinking NOT REPORTED');
});

test('the no-summary wording never asserts the old SSE-lane claim and names its reason', () => {
  for (const state of ['empty', 'suppressed', 'no-channel', 'not-read', 'not-reported', undefined]) {
    const line = noSummaryLine(state);
    assert.equal(line.includes('No reasoning summary was returned'), false, 'state ' + state + ' repeats the old claim');
    assert.match(line, /^(No reasoning summary recorded|No reasoning summary read yet|No reasoning channel)/);
  }
  assert.match(noSummaryLine('empty'), /summary channel was declared and carried no text/);
  assert.match(noSummaryLine('not-read'), /NOT READ/);
  assert.match(noSummaryLine('not-reported'), /NOT REPORTED/);
  assert.equal(stateText('recorded'), 'complete');
  assert.equal(stateText('empty'), 'no summary');
  assert.equal(stateText('not-reported'), 'NOT REPORTED');
  assert.equal(stateText('no-channel'), 'no reasoning channel');
});

test('card-state logic: a finished turn keeps its reasoning readable and folds only a card with nothing to read', () => {
  assert.equal(foldOnFinish({ hasText: true }), false, 'reasoning that was recorded stays readable');
  assert.equal(foldOnFinish({}), true, 'a card with nothing to read folds to its header');
  assert.equal(foldOnFinish({ hasText: false }), true);
  assert.equal(foldOnFinish({ operatorOpened: true }), false, 'the operator decided: never overridden');
  assert.equal(foldOnFinish({ expanded: true }), false);
  assert.equal(foldOnFinish({ operatorOpened: true, expanded: true, hasText: true }), false);
  assert.equal(foldOnFinish(undefined), true);
});

test('card-state logic: the log follows new output only when it is already at the end', () => {
  assert.equal(logAtEnd({ scrollTop: 900, scrollHeight: 1000, clientHeight: 100 - 0 }), true, 'exactly at the end is at the end');
  assert.equal(logAtEnd({ scrollTop: 980, scrollHeight: 1000, clientHeight: 100 }), true, 'within the slack');
  assert.equal(logAtEnd({ scrollTop: 200, scrollHeight: 1000, clientHeight: 180 }), false, 'reading further up is never yanked');
  assert.equal(logAtEnd(null), true, 'a stand-in DOM with no metrics behaves as before');
  assert.equal(logAtEnd({ scrollTop: 0, scrollHeight: 0, clientHeight: 0 }), true);
});

// ---- terminal: wrap and /history ---------------------------------------------

test('wrap soft-breaks a token longer than the column instead of clipping it', () => {
  const long = 'x'.repeat(50);
  const out = wrap(long, 12);
  assert.deepEqual(out.map((l) => l.length), [12, 12, 12, 12, 2]);
  assert.equal(out.join(''), long);
  const mixed = wrap('short ' + 'y'.repeat(30), 12);
  for (const l of mixed) assert.ok(l.length <= 12, 'line exceeds column: ' + JSON.stringify(l));
  // The space at the wrap point becomes the line break; nothing is lost.
  assert.equal(mixed.join(''), 'short' + 'y'.repeat(30));
  // ordinary text keeps its old behaviour: words whole, column respected
  const plain = wrap('one two three four five six seven eight nine ten', 12);
  for (const l of plain) assert.ok(l.length <= 12);
  assert.equal(plain.join(' '), 'one two three four five six seven eight nine ten');
  assert.deepEqual(wrap('a\n\nb', 20), ['a', '', 'b']);
});

test('/history prints the reasoning for each turn and one honest line when a turn has none', async () => {
  const summary = 'The user asks what Cipher is. Plan: state the product identity in one sentence.';
  const turns = [
    historyTurn({ text: summary }),
    { id: 'turn-2', ts: '2026-12-23T17:43:11.103Z', operator: 'Reply with exactly one word: pong', reply: 'pong', intent: 'model', state: 'observant', mark: { model: MODEL, summary: '2.1 tok/s' }, execution_trace: traceWith({ text: '', capability: 'declared-summary-channel-empty', privateObserved: false }) },
  ];
  const asked = [];
  const client = { get: async (path) => { asked.push(path); return { ok: true, data: { turns } }; } };
  const result = await commandHandlers.history({ args: '6', client, mode: 'none', width: 100 });
  assert.deepEqual(asked, ['/api/chat/history?limit=6']);
  const text = result.lines.join('\n');
  assert.ok(text.includes(summary), 'the recorded reasoning is printed');
  assert.ok(text.includes('thinking  '), 'reasoning lines carry the thinking label');
  assert.ok(text.includes(summary.length + ' ch · thinking on'), 'the reasoning header carries the character count and thinking state');
  assert.ok(text.includes('gemma-4-E4B-it-ultra-uncensored-heretic-Q4_K_M'), 'the reasoning header names the model');
  assert.ok(text.includes('no reasoning summary recorded'), 'a turn with no summary prints the honest line');
  assert.ok(text.includes('operator  In one short sentence, what is Cipher?'));
  assert.ok(text.includes('cipher    Cipher is a local AI assistant.'));
  assert.equal(text.includes('No reasoning summary was returned'), false);
});

test('/history wraps a long reasoning token to the column instead of letting it overflow', async () => {
  const long = 'token'.repeat(40);
  const client = { get: async () => ({ ok: true, data: { turns: [historyTurn({ text: long })] } }) };
  const result = await commandHandlers.history({ args: '1', client, mode: 'none', width: 60 });
  const plain = (line) => String(line).replace(/^\s*thinking\s*/, '');
  for (const l of result.lines) assert.ok(String(l).length <= 60, 'line longer than the column: ' + String(l).length);
  assert.ok(result.lines.some((l) => String(l).includes('…')), 'the long reasoning header is clipped to the column');
  const body = result.lines.filter((l) => l.startsWith('  thinking  ')).map(plain).join('').replace(/\s+/g, '');
  assert.ok(body.includes(long), 'the whole long token survives the wrap');
});

// ---- shipped desktop client: history cards, per-turn survival, honesty ------

function node(extra = {}) {
  const n = {
    id: '', textContent: '', value: '', disabled: false, className: '', dataset: {},
    children: [], hidden: false, open: false, scrollTop: 0, scrollHeight: 0, clientHeight: 0,
    listeners: {},
    classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
    addEventListener(name, fn) { (this.listeners[name] = this.listeners[name] || []).push(fn); },
    appendChild(child) { child.parentNode = this; this.children.push(child); return child; },
    replaceChildren(...kids) { this.children = kids; for (const k of kids) k.parentNode = this; },
    removeChild(child) { this.children = this.children.filter((c) => c !== child); child.parentNode = null; },
    remove() { if (this.parentNode) this.parentNode.removeChild(this); },
    querySelectorAll() { return []; },
    focus() {},
    ...extra,
  };
  return n;
}

function dom() {
  const nodes = new Map();
  return {
    nodes,
    getElementById(id) { if (!nodes.has(id)) nodes.set(id, node({ id })); return nodes.get(id); },
    createElement() { return node(); },
    createTextNode(text) { return node({ textContent: text }); },
    querySelectorAll() { return []; },
    addEventListener() {},
  };
}

function installDom(document) {
  globalThis.window = globalThis.window || {};
  globalThis.document = document;
  globalThis.setInterval = () => 0;
  globalThis.EventSource = undefined;
}

const okBody = (body) => ({ ok: true, status: 200, text: async () => JSON.stringify(body) });

test('history load renders one THINKING PROCESS card per turn, between the operator line and the reply', async () => {
  const document = dom();
  const summary = 'Plan: state the identity in one sentence.';
  const turns = [historyTurn({ text: summary }), historyTurn({ trace: null, operator: 'Reply with exactly one word: pong', reply: 'pong' })];
  installDom(document);
  globalThis.fetch = async (path) => {
    if (path === '/api/session') return okBody({ csrf: 'test-csrf' });
    if (path === '/api/chat/history') return okBody({ turns });
    if (path === '/api/engine') return okBody({ supervisor: { ready: true, phase: 'READY', model: 'test-model' }, model_identity: { sha256_observed: 'x' } });
    if (path === '/api/turn') return okBody({ live: false });
    if (path === '/api/thinking') return okBody({ enabled: true, available: true });
    return okBody({});
  };
  await import('../src/ui/desktop/app.js?stage1-history');
  await new Promise((resolve) => setTimeout(resolve, 80));
  const log = document.getElementById('chat-log');
  const cards = log.children.filter((c) => c.className === 'think');
  assert.equal(cards.length, 2, 'one THINKING PROCESS card per turn');
  assert.equal(log.children[0].className, 'tl op', 'operator line comes first');
  assert.equal(log.children[1].className, 'think', 'card sits between operator and reply');
  assert.equal(log.children[2].className, 'tl model');
  const first = cards[0];
  assert.equal(first.hidden, false);
  assert.equal(first.open, true, 'a recorded turn keeps its reasoning readable after a reload');
  const firstParts = first.children;
  const firstSummary = firstParts[0];
  const meta = firstSummary.children[2];
  const info = firstSummary.children[3];
  assert.equal(firstSummary.children[0].textContent, 'THINKING PROCESS');
  assert.equal(meta.textContent, 'complete');
  assert.equal(info.textContent, headerInfo({ model: MODEL, chars: summary.length, thinking: 'on' }));
  assert.equal(firstParts[1].textContent, summary, 'the reasoning body is the recorded summary');
  assert.equal(firstParts[1].className, 'think-text');
  const actions = firstParts[2];
  assert.equal(actions.className, 'think-actions');
  assert.deepEqual(actions.children.map((b) => b.textContent), ['EXPAND FULL', 'COPY', '']);
  assert.equal(actions.children[1].disabled, false, 'COPY is live when there is reasoning text');
  const second = cards[1];
  assert.equal(second.open, false, 'a card with nothing to read folds to its header');
  assert.equal(second.children[0].children[2].textContent, 'NOT REPORTED');
  assert.match(second.children[1].textContent, /No reasoning summary recorded for this turn/);
  assert.match(second.children[0].children[3].textContent, /0 ch · thinking NOT REPORTED/);
  assert.equal(second.children[2].children[1].disabled, true, 'COPY is disabled when there is no text to copy');
});

test('a new send keeps the previous turn card and reads the finished turn reasoning from history', async () => {
  const document = dom();
  const firstText = 'First turn reasoning stays visible.';
  const secondText = 'Second turn reasoning came back from history.';
  const firstTurn = historyTurn({ text: firstText, operator: 'first question', reply: 'first answer' });
  let posted = false;
  const calls = [];
  installDom(document);
  globalThis.fetch = async (path, options = {}) => {
    calls.push({ path, method: options.method || 'GET' });
    if (path === '/api/session') return okBody({ csrf: 'test-csrf' });
    if (path === '/api/chat/history') {
      if (!posted) return okBody({ turns: [firstTurn] });
      return okBody({ turns: [firstTurn, historyTurn({ text: secondText, operator: 'second question', reply: 'second answer', extra: { id: 'turn-2', mark: { model: MODEL, run: 'run-2' } } })] });
    }
    if (path === '/api/engine') return okBody({ supervisor: { ready: true, phase: 'READY', model: 'test-model' }, model_identity: { sha256_observed: 'x' } });
    if (path === '/api/turn') return okBody({ live: false });
    if (path === '/api/thinking') return okBody({ enabled: true, available: true });
    if (path === '/api/chat' && options.method === 'POST') { posted = true; return okBody({ reply: 'second answer', mark: { run: 'run-2' } }); }
    return okBody({});
  };
  await import('../src/ui/desktop/app.js?stage1-send');
  const seam = globalThis.window.__cipherFace;
  await new Promise((resolve) => setTimeout(resolve, 80));
  const log = document.getElementById('chat-log');
  assert.equal(log.children.filter((c) => c.className === 'think').length, 1);
  document.getElementById('chat-input').value = 'second question';
  await seam.send();
  // The first card is built by the client; the live card is the static
  // #think-block of index.html (in the real page its class is "think").
  const cards = log.children.filter((c) => c.className === 'think' || c.id === 'think-block');
  assert.equal(cards.length, 2, 'one card per turn after the send: the previous one is still there');
  const first = cards[0];
  assert.equal(first.hidden, false, 'the previous turn card is not hidden by the next send');
  assert.equal(first.children[1].textContent, firstText, 'the previous turn keeps its own reasoning');
  assert.equal(first.children[0].children[2].textContent, 'complete');
  // The live card is the static #think-block of index.html, filled from history.
  const liveRoot = document.getElementById('think-block');
  assert.equal(log.children.includes(liveRoot), true, 'the live card sits in the transcript');
  assert.equal(liveRoot.hidden, false);
  assert.equal(document.getElementById('think-text').textContent, secondText);
  assert.equal(document.getElementById('think-state').textContent, 'complete');
  assert.equal(document.getElementById('think-info').textContent, headerInfo({ model: MODEL, chars: secondText.length, thinking: 'on' }));
  assert.equal(liveRoot.open, true, 'the finished turn keeps its reasoning readable');
  assert.equal(calls.some((c) => c.path === '/api/chat/history' && c.method === 'GET' && posted), true, 'history was re-read after the turn');
});

test('a finished turn with no summary shows the honest history state, never the old SSE-lane claim', async () => {
  const document = dom();
  const firstTurn = historyTurn({ text: '', trace: null, operator: 'old', reply: 'old reply' });
  let posted = false;
  installDom(document);
  globalThis.fetch = async (path, options = {}) => {
    if (path === '/api/session') return okBody({ csrf: 'test-csrf' });
    if (path === '/api/chat/history') {
      if (!posted) return okBody({ turns: [firstTurn] });
      return okBody({ turns: [firstTurn, historyTurn({ text: '', operator: 'pong', reply: 'pong', trace: traceWith({ text: '', capability: 'declared-summary-channel-empty', privateObserved: false }), extra: { id: 'turn-2', mark: { model: MODEL, run: 'run-3' } } })] });
    }
    if (path === '/api/engine') return okBody({ supervisor: { ready: true, phase: 'READY', model: 'test-model' }, model_identity: { sha256_observed: 'x' } });
    if (path === '/api/turn') return okBody({ live: false });
    if (path === '/api/thinking') return okBody({ enabled: true, available: true });
    if (path === '/api/chat' && options.method === 'POST') { posted = true; return okBody({ reply: 'pong', mark: { run: 'run-3' } }); }
    return okBody({});
  };
  await import('../src/ui/desktop/app.js?stage1-empty');
  const seam = globalThis.window.__cipherFace;
  await new Promise((resolve) => setTimeout(resolve, 80));
  document.getElementById('chat-input').value = 'pong';
  await seam.send();
  assert.equal(document.getElementById('think-state').textContent, 'no summary');
  assert.match(document.getElementById('think-text').textContent, /No reasoning summary recorded for this turn/);
  assert.equal(document.getElementById('think-text').textContent.includes('No reasoning summary was returned'), false);
});

test('a cloud turn opens a card with the honest no-reasoning-channel state', async () => {
  const document = dom();
  installDom(document);
  globalThis.fetch = async (path, options = {}) => {
    if (path === '/api/session') return okBody({ csrf: 'test-csrf' });
    if (path === '/api/chat/history') return okBody({ turns: [] });
    if (path === '/api/engine') return okBody({ supervisor: { ready: true, phase: 'READY', model: 'test-model' }, model_identity: { sha256_observed: 'x' } });
    if (path === '/api/turn') return okBody({ live: false });
    if (path === '/api/thinking') return okBody({ enabled: true, available: true });
    if (path === '/api/cloud/mission' && options.method === 'POST') return okBody({ ok: true, run: { text: 'cloud answer' } });
    return okBody({});
  };
  await import('../src/ui/desktop/app.js?stage1-cloud');
  const seam = globalThis.window.__cipherFace;
  seam.cloudPick = { provider: 'nvidia', model: 'qwen/qwen4-35b-a3b' };
  await new Promise((resolve) => setTimeout(resolve, 80));
  document.getElementById('chat-input').value = 'hello cloud';
  await seam.send();
  const log = document.getElementById('chat-log');
  const cards = log.children.filter((c) => c.className === 'think');
  assert.equal(cards.length, 1);
  assert.equal(cards[0].children[0].children[2].textContent, 'no reasoning channel');
  assert.match(cards[0].children[1].textContent, /No reasoning channel/);
  assert.match(cards[0].children[0].children[3].textContent, /cloud:nvidia\/qwen\/qwen4-35b-a3b · 0 ch · thinking NOT REPORTED/);
  assert.equal(cards[0].children[2].children[1].disabled, true);
});

test('the shipped client no longer asserts a no-summary claim from the event lane alone', () => {
  const app = fs.readFileSync(new URL('../src/ui/desktop/app.js', import.meta.url), 'utf8');
  assert.equal(app.includes('No reasoning summary was returned'), false);
  assert.match(app, /summary not read yet/);
  assert.match(app, /settleTurnReasoning\(body, message\)/);
  assert.match(app, /appendTurn\(log, turn, \{ withReasoning: true \}\)/);
  assert.match(app, /EXPAND FULL/);
  assert.match(app, /COPY/);
  const thinking = fs.readFileSync(new URL('../src/ui/desktop/reasoning.js', import.meta.url), 'utf8');
  assert.equal(thinking.includes('No reasoning summary was returned'), false);
});
