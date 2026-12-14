import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { seatProjection } from '../src/models/seats.mjs';

// The control that lets the operator choose WHICH local model answers a
// delegated helper turn. The server already accepts 'seat' or 'job'; this is
// the surface half of that contract, and it is tested before it is written.

const load = () => import('../src/ui/local-helper-routing.js');

const PROJECTION = {
  schema: 'cipher-seat-table/1',
  seats: [
    {
      id: 'resident',
      label: 'Cipher (resident)',
      lane: 'production',
      jobs: ['assistant', 'research', 'code', 'plan', 'game', 'sidecar'],
      endpoint: { configured: true, host: '127.0.0.1', port: 1, source: 'config' },
    },
    {
      id: 'omni-gpu',
      label: 'Cipher Omni (GPU seat)',
      lane: 'sidecar',
      jobs: ['assistant', 'plan'],
      endpoint: {
        configured: false,
        reason: 'NOT_CONFIGURED',
        detail: 'set CIPHER_SEAT_OMNI_GPU_PORT and CIPHER_SEAT_OMNI_GPU_TOKEN_FILE to address this seat',
      },
    },
    {
      id: 'distill-cpu',
      label: 'Cipher Forge distill (CPU sidecar)',
      lane: 'sidecar',
      jobs: ['sidecar'],
      endpoint: { configured: true, host: '127.0.0.1', port: 8794, source: 'env' },
    },
  ],
};

test('the default choice sends neither a seat nor a job', async () => {
  const { routingPayload } = await load();
  for (const choice of ['', null, undefined]) {
    const result = routingPayload(choice);
    assert.equal(result.ok, true);
    assert.deepEqual(result.payload, {});
  }
});

test('naming a seat sends only the seat', async () => {
  const { routingPayload } = await load();
  const result = routingPayload('seat:distill-cpu');
  assert.equal(result.ok, true);
  assert.deepEqual(result.payload, { seat: 'distill-cpu' });
  assert.equal(Object.hasOwn(result.payload, 'job'), false);
});

test('naming a job sends only the job', async () => {
  const { routingPayload } = await load();
  const result = routingPayload('job:sidecar');
  assert.equal(result.ok, true);
  assert.deepEqual(result.payload, { job: 'sidecar' });
  assert.equal(Object.hasOwn(result.payload, 'seat'), false);
});

test('a choice that is not a well-formed seat or job is refused instead of posted', async () => {
  const { routingPayload } = await load();
  for (const choice of ['seat:', 'job:', 'distill-cpu', 'seat:distill cpu', 'seat:distill/cpu', 'SEAT:distill-cpu', 'seat', 'job:sidecar:extra']) {
    const result = routingPayload(choice);
    assert.equal(result.ok, false, 'must refuse ' + JSON.stringify(choice));
    assert.equal(result.error, 'ROUTING_CHOICE_INVALID');
    assert.equal(result.payload, undefined);
  }
});

test('the choices are built from the seat table and never offer the production seat as a seat', async () => {
  const { routingChoices } = await load();
  const routing = routingChoices(PROJECTION);
  assert.equal(routing.loaded, true);
  assert.equal(routing.options[0].value, '');
  const seatValues = routing.options.filter((o) => o.value.startsWith('seat:')).map((o) => o.value);
  assert.deepEqual(seatValues.sort(), ['seat:distill-cpu', 'seat:omni-gpu']);
  assert.equal(seatValues.includes('seat:resident'), false);
});

test('an unconfigured seat is offered disabled, with the reason it cannot serve', async () => {
  const { routingChoices } = await load();
  const routing = routingChoices(PROJECTION);
  const omni = routing.options.find((o) => o.value === 'seat:omni-gpu');
  const distill = routing.options.find((o) => o.value === 'seat:distill-cpu');
  assert.equal(omni.disabled, true);
  assert.match(omni.label, /not configured/i);
  assert.match(omni.title, /CIPHER_SEAT_OMNI_GPU_PORT/);
  assert.equal(distill.disabled, false);
  assert.equal(/not configured/i.test(distill.label), false);
});

test('a job that no configured sidecar seat offers is disabled and says why', async () => {
  const { routingChoices } = await load();
  const routing = routingChoices(PROJECTION);
  const sidecarJob = routing.options.find((o) => o.value === 'job:sidecar');
  const research = routing.options.find((o) => o.value === 'job:research');
  assert.equal(sidecarJob.disabled, false);
  assert.equal(research.disabled, true);
  assert.match(research.title, /no configured seat/i);
  assert.equal(routing.options.some((o) => o.value === 'job:assistant'), true);
});

test('a seat table that did not load offers only the resident model', async () => {
  const { routingChoices, routingSelectMarkup } = await load();
  for (const broken of [null, undefined, {}, { schema: 'something-else/9', seats: [] }, { schema: 'cipher-seat-table/1' }]) {
    const routing = routingChoices(broken);
    assert.equal(routing.loaded, false);
    assert.equal(routing.options.length, 1);
    assert.equal(routing.options[0].value, '');
  }
  const markup = routingSelectMarkup(routingChoices(null));
  assert.equal(markup.includes('<optgroup'), false);
  assert.match(markup, /seat list could not be loaded/i);
});

test('the rendered control escapes seat data and carries the honest note', async () => {
  const { routingChoices, routingSelectMarkup } = await load();
  const hostile = {
    schema: 'cipher-seat-table/1',
    seats: [
      {
        id: 'evil',
        label: 'Evil <script>alert(1)</script> seat',
        lane: 'sidecar',
        jobs: ['code'],
        endpoint: { configured: true, host: '127.0.0.1', port: 8799, source: 'env' },
      },
    ],
  };
  const markup = routingSelectMarkup(routingChoices(hostile));
  assert.equal(markup.includes('<script>'), false);
  assert.equal(markup.includes('&lt;script&gt;'), true);
  assert.equal(markup.includes('name="routing"'), true);
  assert.equal(markup.includes('data-local-helper-routing'), true);
  assert.match(markup, /engine must already be running/i);
  assert.match(markup, /never substitutes/i);
});

test('the real seat projection produces one option per sidecar seat and per offered job', async () => {
  const { routingChoices } = await load();
  const projection = seatProjection();
  const routing = routingChoices(projection);
  assert.equal(routing.loaded, true);
  const sidecars = projection.seats.filter((seat) => seat.lane === 'sidecar');
  const offeredJobs = [...new Set(sidecars.flatMap((seat) => seat.jobs))];
  const values = routing.options.map((o) => o.value);
  assert.equal(values.length, 1 + sidecars.length + offeredJobs.length);
  assert.equal(new Set(values).size, values.length, 'no option may be offered twice');
  for (const seat of sidecars) {
    const option = routing.options.find((o) => o.value === 'seat:' + seat.id);
    assert.ok(option, 'missing option for ' + seat.id);
    assert.equal(option.disabled, seat.endpoint.configured !== true);
  }
  for (const job of offeredJobs) {
    assert.equal(values.includes('job:' + job), true, 'missing option for job ' + job);
  }
  for (const seat of projection.seats.filter((s) => s.lane !== 'sidecar')) {
    assert.equal(values.includes('seat:' + seat.id), false, 'a non-sidecar seat must not be offered as a seat');
  }
});

test('the deck wires the control into the local helper form', () => {
  const deck = readFileSync(new URL('../src/ui/deck.js', import.meta.url), 'utf8');
  assert.match(deck, /from '\.\/local-helper-routing\.js'/);
  // The deck may read the seat projection directly or through its shared
  // read helper; either way the route must be the deck's own source.
  assert.match(deck, /(jget|ask)\('\/api\/seats'\)/);
  assert.match(deck, /routingSelectMarkup\(/);
  assert.match(deck, /routingPayload\(/);
  // The refusal must be shown, never posted.
  assert.match(deck, /ROUTING_CHOICE_INVALID|routing\.ok !== true|routingResult\.ok !== true/);
});

test('the task card names the seat that answered', () => {
  const deck = readFileSync(new URL('../src/ui/deck.js', import.meta.url), 'utf8');
  assert.match(deck, /Answered by/);
  assert.match(deck, /engine\?\.seat/);
});
