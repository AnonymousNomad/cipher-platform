// THE HARNESS EGRESS GUARD, WIRED: a local mission is OBSERVED, not just claimed.
//
// MEASURED 2026-12-05, BEFORE THIS CONTRACT. withEgressGuard existed and was
// never called anywhere in src/. createKernel().runMission() called
// provider.next(...) unguarded, so the sovereignty claim - a mission on this
// machine needs no external connection - had never been measured for a real
// mission. The guard has since been made loopback-aware and re-entrant
// (tests/harness-egress-loopback-contract.test.mjs). This contract wires it.
//
// THE WIRING, IN ONE SENTENCE. A mission that executes LOCALLY runs inside the
// guard with loopback permitted, and the guard's report is attached to the run
// as run.egress. A mission that executes REMOTELY - the cloud lane - is not
// guarded: it exists to reach the cloud, and it is governed by provider-off,
// the ceiling and the cost meter instead.
//
// THE EVIDENCE SCHEMA DOES NOT MOVE. cipher-harness-evidence/1 is asserted by
// tests/cloud-delegation-parity.test.mjs, so the egress record is attached the
// way ok, steps and text already are.
//
// THIS FILE CANNOT EGRESS. The network layer is stubbed before any mission
// runs: a fetch to the probe host throws a marker instead of opening a socket,
// so no packet leaves this machine in the RED phase or in the GREEN phase. The
// laws assert that the guard refused BEFORE the network layer was reached.

import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import net from 'node:net';
import { Registries, createKernel, EVIDENCE_SCHEMA } from '../src/harness/index.mjs';

// A real loopback server, listening BEFORE any guard is installed. This is the
// certified engine's shape: the local provider reaches 127.0.0.1 over fetch.
const server = http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/plain' });
  res.end('LOCAL');
});
await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
const LOCAL = 'http://127.0.0.1:' + server.address().port + '/';

// A host that must never be reached. The stub below refuses it before any
// socket or DNS call, so nothing leaves this machine in either phase.
const PROBE_HOST = 'egress-probe.invalid';
const EXTERNAL = 'http://' + PROBE_HOST + '/';

const realFetch = globalThis.fetch;
const reached = [];
const armedFetch = async (input, init) => {
  const url = String(input && input.url ? input.url : input);
  if (url.indexOf(PROBE_HOST) !== -1) {
    reached.push(url);
    throw new Error('NETWORK_LAYER_REACHED_FOR_PROBE_HOST');
  }
  return realFetch(input, init);
};
globalThis.fetch = armedFetch;
const armedConnect = net.connect;

after(async () => {
  globalThis.fetch = realFetch;
  if (!server.listening) return;
  server.closeAllConnections?.();
  await new Promise((resolve) => server.close(resolve));
});

const tick = () => new Promise((resolve) => setImmediate(resolve));

// IS THE GUARD INSTALLED? The armed stubs are the baseline, so a patched API is
// simply one that is no longer the armed stub. No network is involved.
const guardState = () => ({
  fetch: globalThis.fetch !== armedFetch,
  net: net.connect !== armedConnect,
});

const PROBE_TOOL = {
  id: 'egress_probe',
  capability_class: 'read',
  execution: 'local',
  binding: { kind: 'internal', name: 'egress_probe' },
  egress: 'declared',
};

function buildKernel(invoke) {
  const regs = new Registries();
  regs.register('tool', PROBE_TOOL);
  regs.register('policy', { id: 'read', capability_class: 'read', decision: 'ALLOW', receipt_required: false });
  regs.register('mission', { id: 'm1', goal: 'prove the local mission is observed', acceptance: ['one probe call'], steps: ['egress_probe'] });
  return createKernel({ registries: regs, invoke });
}

// The provider is the observer: it is called INSIDE the mission, so what it
// sees about the patched globals is what the mission actually ran under.
function buildProvider({ url = null, observed = [] } = {}) {
  let asked = 0;
  const state = { calls: 0 };
  const provider = {
    id: 'fixture',
    model_result: 'NOT_A_MODEL_RESULT',
    async next() {
      state.calls += 1;
      observed.push(guardState());
      if (asked === 0 && url) {
        asked += 1;
        return { tool: 'egress_probe', args: { url } };
      }
      return { done: true, text: 'mission complete' };
    },
  };
  provider.state = state;
  return provider;
}

// delayBefore: suspend on a macrotask BEFORE the fetch, so a second mission or
// a foreign caller is genuinely active when this one reaches for the network.
// delayAfter: suspend AFTER the answer, so this mission's report is built last.
function probeInvoke({ delayBefore = false, delayAfter = false } = {}) {
  return async ({ args }) => {
    if (delayBefore) await tick();
    const res = await globalThis.fetch(args.url);
    const body = await res.text();
    if (delayAfter) await tick();
    return { ok: true, body };
  };
}

const run = (kernel, provider, execution) => kernel.runMission('m1', {
  provider,
  model: execution === 'local' ? 'cipher' : 'test-cloud',
  role: 'resident',
  maxSteps: 4,
  execution,
});

/* ------------------------------------------------------ the harness control */

test('CONTROL: this contract cannot egress - the probe host never reaches the network layer', async () => {
  const before = reached.length;
  await assert.rejects(() => globalThis.fetch(EXTERNAL), /NETWORK_LAYER_REACHED_FOR_PROBE_HOST/);
  assert.equal(reached.length, before + 1, 'the stub records the attempt and refuses to open a socket');
  assert.equal(guardState().fetch, false, 'no guard is installed outside a mission');
  assert.equal(guardState().net, false);
});

/* ------------------------------------------------- a local mission is guarded */

test('a local mission runs inside the guard', async () => {
  const observed = [];
  const kernel = buildKernel(probeInvoke());
  await run(kernel, buildProvider({ url: LOCAL, observed }), 'local');
  assert.ok(observed.length >= 1, 'the provider was asked for a decision');
  assert.equal(observed[0].fetch, true, 'the guard must patch fetch for the whole local mission');
  assert.equal(observed[0].net, true, 'the guard must patch net.connect for the whole local mission');
});

test('a local mission is refused before the network layer, and the mission still completes', async () => {
  const before = reached.length;
  const kernel = buildKernel(probeInvoke());
  const result = await run(kernel, buildProvider({ url: EXTERNAL }), 'local');
  assert.equal(reached.length, before, 'the guard must refuse before the network layer is reached');
  assert.equal(result.calls.length, 1);
  assert.equal(result.calls[0].ok, false);
  assert.equal(result.calls[0].error, 'EGRESS_BLOCKED_BY_HARNESS_GUARD');
  assert.equal(result.ok, true, 'a refused call is evidence, not a crash');
});

test('the refusal is on the run receipt', async () => {
  const kernel = buildKernel(probeInvoke());
  const result = await run(kernel, buildProvider({ url: EXTERNAL }), 'local');
  assert.equal(typeof result.egress, 'object', 'a local run must carry its egress record');
  assert.equal(result.egress.schema, 'cipher-harness-egress-guard/1');
  assert.equal(result.egress.scope, 'HARNESS_PROCESS');
  assert.equal(result.egress.allow_loopback, true, 'loopback is the machine, so it is permitted and recorded');
  assert.ok(result.egress.blocked_count >= 1, 'the receipt names what was refused');
  const blocked = result.egress.attempts.filter((a) => a.permitted !== true);
  assert.ok(blocked.length >= 1, 'at least one attempt was refused');
  assert.ok(blocked.some((a) => String(a.target).indexOf(PROBE_HOST) !== -1),
    'the blocked record names the host that was refused');
});

test('the evidence schema does not move and the receipt carries no nested run', async () => {
  const kernel = buildKernel(probeInvoke());
  const result = await run(kernel, buildProvider({ url: LOCAL }), 'local');
  assert.equal(result.schema, EVIDENCE_SCHEMA);
  assert.equal(result.schema, 'cipher-harness-evidence/1', 'the schema string is asserted elsewhere and must not move');
  assert.equal(typeof result.egress, 'object');
  assert.equal(result.egress.result, undefined, 'the guard report must not carry the run inside the run');
  assert.equal(typeof JSON.stringify(result), 'string', 'service.mjs hashes the run with JSON.stringify');
  assert.equal(typeof result.run_id, 'string');
  assert.equal(result.summary.calls, 1);
  assert.equal(result.summary.failed, 0);
});

test('a local mission still reaches its own machine, and the receipt records it', async () => {
  const kernel = buildKernel(probeInvoke());
  const result = await run(kernel, buildProvider({ url: LOCAL }), 'local');
  assert.equal(result.calls.length, 1);
  assert.equal(result.calls[0].ok, true, 'the certified engine on loopback must keep working');
  assert.equal(result.calls[0].result.body, 'LOCAL');
  assert.equal(typeof result.egress, 'object', 'a local run must carry its egress record');
  assert.equal(result.egress.blocked_count, 0);
  assert.ok(result.egress.attempts.some((a) => a.permitted === true), 'a permitted call is still recorded');
  assert.ok(result.egress.attempts.some((a) => String(a.target).indexOf('127.0.0.1') !== -1),
    'the receipt names the machine it reached instead of implying zero');
});

test('a local mission that reaches nothing reports a measured zero', async () => {
  const kernel = buildKernel(async () => ({ ok: true, quiet: true }));
  const result = await run(kernel, buildProvider({ url: LOCAL }), 'local');
  assert.equal(result.calls.length, 1);
  assert.equal(result.calls[0].ok, true);
  assert.equal(typeof result.egress, 'object', 'a local run must carry its egress record');
  assert.equal(result.egress.attempts_count, 0, 'zero external connections must be a MEASURED zero');
  assert.equal(result.egress.blocked_count, 0);
  assert.deepEqual(result.egress.attempts, []);
  assert.equal(result.egress.allow_loopback, true);
});

/* ------------------------------------------- the cloud lane is not guarded */

test('a remote mission is not guarded, and its record says so', async () => {
  const observed = [];
  const kernel = buildKernel(probeInvoke());
  const result = await run(kernel, buildProvider({ url: LOCAL, observed }), 'remote');
  assert.ok(observed.length >= 1);
  assert.equal(observed[0].fetch, false, 'the cloud lane exists to reach the cloud');
  assert.equal(observed[0].net, false);
  assert.equal(result.execution, 'remote');
  // ONE EVIDENCE SCHEMA. The egress record exists on BOTH tiers, so a reader
  // never has to know which tier produced a run to know what was observed.
  assert.equal(typeof result.egress, 'object', 'both tiers carry the egress record');
  assert.equal(result.egress.schema, 'cipher-harness-egress-guard/1');
  assert.equal(result.egress.scope, 'NOT_OBSERVED', 'a remote run was not observed, and must say so');
  assert.equal(result.egress.attempts, null, 'nothing was observed, so there is no attempt list');
  assert.equal(result.egress.attempts_count, null, 'a zero here would be a measured claim');
  assert.equal(result.egress.blocked_count, null);
});

test('both tiers emit the same evidence keys and the same egress shape', async () => {
  const localRun = await run(buildKernel(probeInvoke()), buildProvider({ url: LOCAL }), 'local');
  const remoteRun = await run(buildKernel(probeInvoke()), buildProvider({ url: LOCAL }), 'remote');
  assert.deepEqual(Object.keys(localRun).sort(), Object.keys(remoteRun).sort(),
    'one evidence schema: a tier must not add a key the other lacks');
  assert.deepEqual(Object.keys(localRun.egress).sort(), Object.keys(remoteRun.egress).sort(),
    'the egress record itself has one shape on both tiers');
});

/* ------------------------------------------ the guard leaves nothing behind */

test('the guard is gone when the mission ends', async () => {
  const kernel = buildKernel(probeInvoke());
  await run(kernel, buildProvider({ url: LOCAL }), 'local');
  assert.equal(globalThis.fetch, armedFetch, 'a mission must not leave fetch patched');
  assert.equal(net.connect, armedConnect, 'a mission must not leave net.connect patched');
});

test('a mission that does not exist installs nothing and returns no receipt', async () => {
  const observed = [];
  const kernel = buildKernel(probeInvoke());
  const provider = buildProvider({ url: LOCAL, observed });
  const result = await kernel.runMission('no-such-mission', { provider, model: 'cipher', maxSteps: 4, execution: 'local' });
  assert.equal(result.ok, false);
  assert.equal(result.error, 'UNKNOWN_MISSION');
  assert.equal(provider.state.calls, 0, 'the provider is never asked');
  assert.equal(observed.length, 0);
  assert.equal(result.egress, undefined);
  assert.equal(globalThis.fetch, armedFetch);
  assert.equal(net.connect, armedConnect);
});

/* ---------------------------------------------- overlapping missions */

test('two overlapping local missions both stay protected and both restore', async () => {
  const before = reached.length;
  const kernelA = buildKernel(probeInvoke({ delayBefore: true }));
  const kernelB = buildKernel(probeInvoke());
  const [resultA, resultB] = await Promise.all([
    run(kernelA, buildProvider({ url: EXTERNAL }), 'local'),
    run(kernelB, buildProvider({ url: LOCAL }), 'local'),
  ]);
  assert.equal(reached.length, before, 'neither mission reached the network layer');
  assert.equal(resultA.calls[0].ok, false);
  assert.equal(resultA.calls[0].error, 'EGRESS_BLOCKED_BY_HARNESS_GUARD');
  assert.equal(resultB.calls[0].ok, true, 'the second mission still reaches its own machine');
  assert.equal(resultB.calls[0].result.body, 'LOCAL');
  // THE OVERLAP IS PROVED, NOT ASSUMED: an attempt refused by one mission is
  // recorded in the other's receipt, which is only possible while both ran.
  assert.ok(resultB.egress.attempts.some((a) => a.permitted !== true && String(a.target).indexOf(PROBE_HOST) !== -1),
    'the guards must genuinely have overlapped');
  assert.equal(globalThis.fetch, armedFetch, 'overlapping missions must not leave fetch patched');
  assert.equal(net.connect, armedConnect);
});

/* ----------------------------------------------------------- the stated limit */

test('LIMIT: while a local mission runs, nothing else in this process can leave the machine', async () => {
  const before = reached.length;
  const kernel = buildKernel(probeInvoke({ delayBefore: true, delayAfter: true }));
  const foreign = (async () => {
    await tick();
    try { await globalThis.fetch(EXTERNAL); return 'reached'; } catch { return 'refused'; }
  })();
  const [result, foreignOutcome] = await Promise.all([
    run(kernel, buildProvider({ url: LOCAL }), 'local'),
    foreign,
  ]);
  assert.equal(foreignOutcome, 'refused', 'a caller that is not the mission is refused too');
  assert.equal(reached.length, before, 'nothing reached the network layer');
  assert.equal(result.calls[0].ok, true, 'the mission itself is unaffected');
  assert.ok(result.egress.attempts.some((a) => a.permitted !== true && String(a.target).indexOf(PROBE_HOST) !== -1),
    'the mission receipt shows an attempt it did not make, because the guard observes the PROCESS');
  assert.equal(result.egress.scope, 'HARNESS_PROCESS', 'the scope field is what makes that reading honest');
});
