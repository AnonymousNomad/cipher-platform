// THE SEAT CONTROL PROOF - the operator's own choice, driven through the real form.
//
// WHAT THIS PROVES
//   That a person can choose WHICH local model answers a delegated helper turn
//   from the surface where delegation already lives: the Missions deck form.
//   The proof uses the product's own /delegate entry point, picks a choice in
//   the real select, submits the real form, and reads back three things: the
//   request the browser actually sent, the task the daemon actually ran, and
//   the card the operator actually sees.
//
// WHAT THIS NEVER TOUCHES
//   Production. Ports 8741 and 8788 are never contacted, and a request naming
//   either is REFUSED rather than sent. Nothing may leave loopback. The seat
//   runs on its own port with its own token inside a scratch home, the Cipher
//   daemon is a scratch instance on its own port, and the certified artifact
//   directory is never written.
//
// WHY THE RESIDENT PATH IS NOT DRIVEN HERE
//   The scratch daemon's resident engine port is held by this script's own
//   socket, so the supervisor's ownership decision can only refuse: this proof
//   cannot spawn a resident engine and cannot reach the production one. The
//   default choice (no seat, no job) is therefore left deliberately unproven
//   here. It is the unchanged resident path, and the unit test proves that it
//   adds no request keys.

import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL, fileURLToPath } from 'node:url';

const REPO = fileURLToPath(new URL('../', import.meta.url));
const STAMP = new Date().toISOString().replace(/[:.]/g, '-');
const HOME = path.join('L:/CipherScratch', 'seat-control-' + STAMP);
const OUT = path.join(REPO, 'artifacts', 'seat-control-' + STAMP);

const SEAT_ID = process.env.SEAT_CONTROL_SEAT || 'distill-cpu';
const SEAT_PORT = Number(process.env.SEAT_CONTROL_SEAT_PORT || 8794);
const CIPHER_PORT = String(process.env.SEAT_CONTROL_CIPHER_PORT || 8796);
const RESIDENT_PORT = Number(process.env.SEAT_CONTROL_RESIDENT_PORT || 8795);
const PRODUCTION_PORTS = [8741, 8788];

// CIPHER_HOME MUST be scratch before any src import.
process.env.CIPHER_HOME = HOME;
process.env.CIPHER_PORT = CIPHER_PORT;
process.env.CIPHER_PRODUCTION = '0';
process.env.CIPHER_ACTOR_WORKER = 'minimax';
process.env.COVERT_PORT = String(RESIDENT_PORT);
process.env.COVERT_TOKEN_FILE = path.join(HOME, 'state', 'resident-engine-token');

fs.mkdirSync(path.join(HOME, 'state'), { recursive: true });
fs.mkdirSync(OUT, { recursive: true });

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const redact = (text) => String(text == null ? '' : text).replace(/\b[0-9a-fA-F]{64}\b/g, '<redacted-64hex>');
const isLoopback = (target) => /^https?:\/\/(127\.0\.0\.1|localhost|\[::1\])(:|\/|$)/i.test(String(target));
const has64 = (text) => /\b[0-9a-fA-F]{64}\b/.test(String(text || ''));
const hasCredentialPath = (text) => /["']token_file["']\s*:|engine-token\.txt|\.token["']/i.test(String(text || ''));

const nodeOrigins = [];
const externalOrigins = [];
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  const target = String(url);
  nodeOrigins.push(target.replace(/\?.*$/, ''));
  if (!isLoopback(target)) externalOrigins.push(target.replace(/\?.*$/, ''));
  for (const port of PRODUCTION_PORTS) {
    if (target.includes(':' + port)) throw new Error('PRODUCTION_CONTACT_REFUSED ' + target);
  }
  return realFetch(url, init);
};

const residentGuard = net.createServer((socket) => { try { socket.destroy(); } catch { /* nothing to do */ } });
await new Promise((resolve, reject) => {
  residentGuard.once('error', reject);
  residentGuard.listen(RESIDENT_PORT, '127.0.0.1', resolve);
});

const { startSeat, stopSeat, seatStatus } = await import('../src/engine/seat-launcher.mjs');
const { seatEntry } = await import('../src/models/seats.mjs');
const { startServer } = await import('../src/server.mjs');
const { chromium } = await import(pathToFileURL('E:/nodejs/node-v26.4.0-win-x64/node_modules/@playwright/cli/node_modules/playwright-core/index.mjs').href);

function listeners(ports) {
  try {
    const out = execFileSync('powershell.exe', ['-NoProfile', '-Command',
      'Get-NetTCPConnection -LocalPort ' + ports.join(',') + ' -State Listen -ErrorAction SilentlyContinue | Select-Object LocalPort,OwningProcess | ConvertTo-Json -Compress'],
      { encoding: 'utf8', timeout: 25000, windowsHide: true });
    const text = String(out).trim();
    if (!text) return {};
    const parsed = JSON.parse(text);
    const rows = Array.isArray(parsed) ? parsed : [parsed];
    const map = {};
    for (const row of rows) map[String(row.LocalPort)] = Number(row.OwningProcess);
    return map;
  } catch {
    return {};
  }
}

const TASK_A = {
  role: 'cipher-local-planner',
  objective: 'State in one sentence what a Python list comprehension does. Do not write code.',
  acceptance: 'Exactly one sentence, no code block.',
  constraints: 'No code.',
};
const TASK_B = {
  role: 'cipher-local-reviewer',
  objective: 'Name the three primary colours of pigment in one short sentence. Do not write code.',
  acceptance: 'Exactly one sentence, no code block.',
  constraints: 'No code.',
};

const report = {
  schema: 'cipher-seat-control/1',
  at: new Date().toISOString(),
  label: 'ISOLATED INSTANCE - the seat choice driven through the real Missions form; production 8741/8788 never contacted',
  home: HOME,
  ports: { seat: SEAT_PORT, cipher: Number(CIPHER_PORT), resident_guard: RESIDENT_PORT },
  resident_guard: { port: RESIDENT_PORT, held: true, reason: 'SUPERVISOR_OWNERSHIP_DECISION_IS_REFUSE_WHEN_PORT_IS_HELD_BY_ANOTHER_PROCESS' },
  port_table_before: null,
  seat_start: null,
  session: null,
  commission: null,
  deck: null,
  seats_route: null,
  routing_control: null,
  turn_a_named_seat: null,
  turn_b_job_routed: null,
  turn_c_forced_unconfigured: null,
  task_list: null,
  default_choice: null,
  screenshots: [],
  port_table_after: null,
  seat_stop: null,
  node_origins: null,
  browser_origins: null,
  console: { errors: [], page_errors: [] },
  checks: {},
  failure: null,
  verdict: null,
};

let browser = null;
let server = null;
let seatStarted = false;
let seatStopped = false;
const browserRequests = [];
const localHelperPosts = [];

const apiGet = (page, p) => page.evaluate(async (route) => {
  const response = await fetch(route, { credentials: 'same-origin' });
  const text = await response.text();
  let body = null;
  try { body = JSON.parse(text); } catch { body = null; }
  return { status: response.status, body, raw: text };
}, p);

function taskProjection(task) {
  if (!task || typeof task !== 'object') return null;
  return {
    id: task.id ?? null,
    status: task.status ?? null,
    dispatch_status: task.dispatch_status ?? null,
    seat: task.seat ?? null,
    job: task.job ?? null,
    role: task.role?.id ?? null,
    result_present: typeof task.result?.text === 'string',
    result_chars: typeof task.result?.text === 'string' ? task.result.text.length : null,
    result_head: typeof task.result?.text === 'string' ? redact(task.result.text).slice(0, 300) : null,
    engine_seat: task.engine?.seat ?? null,
    engine_build_id: task.engine?.build_id ?? null,
    attribution_seat: task.verification?.attribution?.seat ?? null,
    attribution_seat_label: task.verification?.attribution?.seat_label ?? null,
    independent_model: task.verification?.attribution?.independent_model ?? null,
    shared_model: task.verification?.attribution?.shared_model ?? null,
    error: task.error ?? null,
    error_detail: task.error_detail ? redact(String(task.error_detail)).slice(0, 200) : null,
    history: Array.isArray(task.history) ? task.history.map((entry) => String(entry.event || 'UNKNOWN')) : [],
  };
}

const readRouting = (page) => page.evaluate(() => {
  const select = document.querySelector('[data-local-helper-form] select[name="routing"]');
  if (!select) return null;
  const options = [...select.querySelectorAll('option')].map((option) => ({
    value: option.value,
    label: option.textContent,
    disabled: option.disabled,
    title: option.getAttribute('title') || '',
    group: option.parentElement && option.parentElement.tagName === 'OPTGROUP' ? option.parentElement.getAttribute('label') : '',
  }));
  const note = document.querySelector('[data-local-helper-routing-note]');
  return { selected: select.value, options, note: note ? note.textContent : '' };
});

async function dismissCommission(page) {
  // On a fresh home the product shows its first-run commissioning dialog,
  // which intercepts every click until it is dismissed. The operator's own
  // control for that is the dialog's 'Not now' button: it records a local
  // preference, hides the dialog and starts no scan.
  const state = await page.evaluate(() => {
    const dialog = document.querySelector('#commission');
    if (!dialog || dialog.hidden) return { visible: false, has_later: false };
    return { visible: true, has_later: Boolean(document.querySelector('#commission-later')) };
  });
  if (!state.visible) return { dismissed: false };
  if (!state.has_later) return { dismissed: false, visible: true, reason: 'NO_NOT_NOW_BUTTON' };
  await page.click('#commission-later', { timeout: 10000 });
  return { dismissed: true, via: 'the dialog own Not now button' };
}

async function openMissionsDeck(page, objective) {
  // The operator's own entry point: the /delegate command opens the deck at
  // MISSIONS and stages the form. Nothing here reaches into the module.
  await dismissCommission(page);
  let slashError = null;
  try {
    await page.fill('#input', '/delegate planner ' + objective);
    await page.click('#send', { timeout: 20000 });
    await page.waitForSelector('[data-local-helper-form]', { timeout: 45000 });
    return { via: 'slash_command_delegate', form: true };
  } catch (error) {
    slashError = redact(String(error && error.message ? error.message : error)).slice(0, 200);
  }
  await dismissCommission(page);
  await page.evaluate(() => { const deck = document.querySelector('#deck'); if (deck) deck.hidden = false; });
  await page.click('#deck-nav [data-section="missions"]', { timeout: 20000 });
  await page.waitForSelector('[data-local-helper-form]', { timeout: 45000 });
  return { via: 'fallback_reveal_deck_and_missions_tab', form: true, slash_error: slashError };
}

async function probeForcedDisabledOption(page, value) {
  // A disabled option cannot be chosen by a person. This forces the value in
  // the DOM and then asks the BROWSER what the form would actually send. The
  // first version clicked submit instead: the browser's own form serialisation
  // omits a disabled option, so that click posted a DEFAULT (resident) turn
  // this proof never intended to drive.
  await dismissCommission(page);
  const before = localHelperPosts.length;
  await page.evaluate((forced) => {
    const select = document.querySelector('[data-local-helper-form] select[name="routing"]');
    select.value = forced;
  }, value);
  const measured = await page.evaluate(() => {
    const form = document.querySelector('[data-local-helper-form]');
    const select = form.querySelector('select[name="routing"]');
    const data = new FormData(form);
    const selected = select.options[select.selectedIndex] || null;
    return {
      select_value: select.value,
      form_data_routing: data.get('routing'),
      selected_option_disabled: selected ? selected.disabled : null,
    };
  });
  await page.selectOption('[data-local-helper-form] select[name="routing"]', '');
  return {
    forced_value: value,
    select_value: measured.select_value,
    form_data_routing: measured.form_data_routing,
    selected_option_disabled: measured.selected_option_disabled,
    posts_during_probe: localHelperPosts.length - before,
  };
}

async function submitTurn(page, label, values) {
  await dismissCommission(page);
  const before = localHelperPosts.length;
  await page.selectOption('[data-local-helper-form] select[name="routing"]', values.routing);
  if (values.role) await page.selectOption('[data-local-helper-form] select[name="role"]', values.role);
  if (values.objective) await page.fill('[data-local-helper-form] input[name="objective"]', values.objective);
  await page.fill('[data-local-helper-form] textarea[name="acceptance_criteria"]', values.acceptance);
  await page.fill('[data-local-helper-form] textarea[name="constraints"]', values.constraints);
  await page.check('[data-local-helper-form] input[name="approved"]');

  const routingAtSubmit = await page.evaluate(() => {
    const select = document.querySelector('[data-local-helper-form] select[name="routing"]');
    return select ? select.value : null;
  });

  const cardsBefore = await page.evaluate(() => [...document.querySelectorAll('[data-local-helper-card]')].map((card) => card.dataset.taskId));
  const submittedAt = Date.now();
  await page.click('[data-local-helper-submit]');
  // The NEW card is the one whose id was not on screen before the click. Reading
  // "the first card in the history" returned the PREVIOUS turn's finished task,
  // and a 624 ms probe then looked like a completed turn.
  let taskId = null;
  const cardDeadline = Date.now() + 30000;
  while (Date.now() < cardDeadline && !taskId) {
    taskId = await page.evaluate((known) => {
      const ids = [...document.querySelectorAll('[data-local-helper-card]')].map((card) => card.dataset.taskId);
      return ids.find((id) => id && !known.includes(id)) || null;
    }, cardsBefore);
    if (!taskId) await sleep(500);
  }

  const record = {
    label,
    routing_chosen: values.routing,
    routing_at_submit: routingAtSubmit,
    cards_before: cardsBefore.length,
    new_card_found: Boolean(taskId),
    task_id: taskId,
    post_body: null,
    post_body_carries_credential_path: null,
    settled: false,
    final: null,
    final_raw_carries_credential_path: null,
    card: null,
    wall_ms: null,
  };

  if (!taskId) { record.wall_ms = Date.now() - submittedAt; return record; }
  const deadline = Date.now() + 240000;
  let last = null;
  while (Date.now() < deadline) {
    const got = await apiGet(page, '/api/delegation/local/' + encodeURIComponent(taskId));
    const task = got.body && got.body.task ? got.body.task : null;
    if (task) last = task;
    if (task && ['COMPLETE', 'FAILED', 'CANCELLED'].includes(task.status)) {
      record.settled = true;
      record.final = taskProjection(task);
      record.final_raw_carries_credential_path = hasCredentialPath(got.raw);
      break;
    }
    await sleep(2000);
  }
  record.wall_ms = Date.now() - submittedAt;

  // The card is re-rendered by the form's own poller; give it one beat.
  await sleep(2500);
  record.card = await page.evaluate((id) => {
    const card = document.querySelector('[data-local-helper-card][data-task-id="' + id + '"]');
    if (!card) return null;
    const seatLine = card.querySelector('[data-local-helper-seat]');
    const chip = card.querySelector('.chip');
    return {
      seat_line: seatLine ? seatLine.textContent : null,
      status_chip: chip ? chip.textContent : null,
      has_result_details: Boolean(card.querySelector('details')),
    };
  }, taskId);

  const posts = localHelperPosts.slice(before);
  const post = posts.length ? posts[posts.length - 1] : null;
  record.post_body = post && post.body ? {
    role: post.body.role ?? null,
    objective_present: typeof post.body.objective === 'string' && post.body.objective.length > 0,
    acceptance_criteria_count: Array.isArray(post.body.acceptance_criteria) ? post.body.acceptance_criteria.length : null,
    approved: post.body.approved ?? null,
    seat: Object.hasOwn(post.body, 'seat') ? post.body.seat : '<absent>',
    job: Object.hasOwn(post.body, 'job') ? post.body.job : '<absent>',
    keys: Object.keys(post.body).sort(),
  } : null;
  record.post_body_carries_credential_path = post ? hasCredentialPath(JSON.stringify(post.body || {})) : null;
  return record;
}

try {
  report.port_table_before = listeners([...PRODUCTION_PORTS, SEAT_PORT, Number(CIPHER_PORT), RESIDENT_PORT]);

  const seat = seatEntry(SEAT_ID);
  if (!seat) throw new Error('SEAT_MISSING_FROM_TABLE ' + SEAT_ID);
  if (seat.lane !== 'sidecar') throw new Error('SEAT_IS_NOT_A_SIDECAR ' + SEAT_ID);

  const started = await startSeat(SEAT_ID, { port: SEAT_PORT });
  report.seat_start = {
    ok: started.ok === true,
    started: started.started === true,
    reason: started.reason ?? null,
    detail: started.detail ? redact(String(started.detail)).slice(0, 300) : null,
    pid: started.pid ?? null,
    port: started.port ?? null,
    ready_ms: started.ready_ms ?? null,
    identity: started.identity ?? null,
    placement: started.placement ?? null,
  };
  if (started.ok !== true) throw new Error('SEAT_START_REFUSED ' + (started.reason || 'UNKNOWN'));
  seatStarted = true;
  report.seat_status_after_start = await seatStatus(SEAT_ID);

  ({ server } = await startServer());

  browser = await chromium.launch({ channel: 'msedge', headless: true });
  const page = await browser.newPage();
  page.on('request', (request) => {
    const url = request.url();
    browserRequests.push({ url, method: request.method() });
    if (request.method() === 'POST' && url.includes('/api/delegation/local') && !url.includes('/cancel')) {
      let body = null;
      try { body = JSON.parse(request.postData() || 'null'); } catch { body = null; }
      localHelperPosts.push({ url: url.replace(/\?.*$/, ''), body });
    }
  });
  page.on('console', (message) => { if (message.type() === 'error') report.console.errors.push(message.text().slice(0, 300)); });
  page.on('pageerror', (error) => report.console.page_errors.push(redact(String(error && error.message ? error.message : error)).slice(0, 300)));

  await page.goto('http://127.0.0.1:' + CIPHER_PORT + '/index.html', { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForSelector('#deck-nav', { timeout: 90000 });
  await sleep(1500);
  report.commission = await dismissCommission(page);

  const session = await apiGet(page, '/api/session');
  report.session = {
    status: session.status,
    authenticated: session.body?.authenticated === true,
    role: session.body?.role ?? null,
    csrf_present: typeof session.body?.csrf === 'string' && session.body.csrf.length > 0,
  };

  report.deck = await openMissionsDeck(page, TASK_A.objective);

  const seatsRoute = await apiGet(page, '/api/seats');
  const projection = seatsRoute.body && Array.isArray(seatsRoute.body.seats) ? seatsRoute.body : null;
  report.seats_route = {
    status: seatsRoute.status,
    schema: seatsRoute.body?.schema ?? null,
    seat_ids: projection ? projection.seats.map((s) => s.id) : [],
    carries_digest: projection ? projection.seats.some((s) => JSON.stringify(s).includes('sha256')) : null,
    carries_credential_path: hasCredentialPath(seatsRoute.raw),
  };

  report.routing_control = await readRouting(page);

  // TURN A - the operator names a seat.
  report.turn_a_named_seat = await submitTurn(page, 'named_seat', {
    routing: 'seat:' + SEAT_ID,
    acceptance: TASK_A.acceptance,
    constraints: TASK_A.constraints,
  });

  // TURN B - the operator names a kind of work and lets the router pick.
  report.turn_b_job_routed = await submitTurn(page, 'job_routed', {
    routing: 'job:sidecar',
    role: TASK_B.role,
    objective: TASK_B.objective,
    acceptance: TASK_B.acceptance,
    constraints: TASK_B.constraints,
  });

  // TURN C - a seat that cannot serve is forced into the control. The question
  // is what the BROWSER would send, so nothing is submitted here.
  report.turn_c_forced_unconfigured = await probeForcedDisabledOption(page, 'seat:omni-gpu');

  const listRoute = await apiGet(page, '/api/delegation/local');
  report.task_list = {
    status: listRoute.status,
    ids: Array.isArray(listRoute.body?.tasks) ? listRoute.body.tasks.map((task) => String(task.id)) : [],
  };

  // The default choice on a fresh form: no seat and no job.
  report.default_choice = await page.evaluate(() => {
    const select = document.querySelector('[data-local-helper-form] select[name="routing"]');
    return select ? { value: select.value, label: select.options[select.selectedIndex] ? select.options[select.selectedIndex].textContent : null } : null;
  });

  const formShot = path.join(OUT, 'missions-seat-control.png');
  await page.locator('[data-local-helper-form]').screenshot({ path: formShot });
  report.screenshots.push({ file: path.basename(formShot), what: 'the Missions local-helper form with the Which model answers control' });
  const historyShot = path.join(OUT, 'missions-seat-control-history.png');
  await page.locator('[data-local-helper-history]').screenshot({ path: historyShot });
  report.screenshots.push({ file: path.basename(historyShot), what: 'the task cards after the three turns' });
} catch (error) {
  report.failure = redact(String(error && error.message ? error.message : error));
} finally {
  if (browser) { try { await browser.close(); } catch { /* best effort */ } }
  if (server) { try { await new Promise((resolve) => server.close(resolve)); } catch { /* best effort */ } }
  if (seatStarted && !seatStopped) {
    try {
      const stopped = await stopSeat(SEAT_ID);
      seatStopped = true;
      report.seat_stop = {
        ok: stopped.ok === true,
        stopped: stopped.stopped === true,
        reason: stopped.reason ?? null,
        pid: stopped.pid ?? null,
        port: stopped.port ?? null,
        port_free: stopped.port_free ?? null,
        via: stopped.via ?? null,
      };
    } catch (error) {
      report.seat_stop = { error: redact(String(error && error.message ? error.message : error)) };
    }
  }
  try { residentGuard.close(); } catch { /* best effort */ }
  await sleep(1500);
  report.port_table_after = listeners([...PRODUCTION_PORTS, SEAT_PORT, Number(CIPHER_PORT), RESIDENT_PORT]);
  report.node_origins = nodeOrigins.slice(0, 300);
  report.browser_origins = browserRequests.map((r) => r.url.replace(/\?.*$/, '')).slice(0, 300);

  const before = report.port_table_before || {};
  const after = report.port_table_after || {};
  const nodeProduction = nodeOrigins.filter((t) => PRODUCTION_PORTS.some((port) => t.includes(':' + port)));
  const browserHttp = browserRequests.map((r) => r.url).filter((u) => /^https?:/i.test(u));
  const browserProduction = browserHttp.filter((u) => PRODUCTION_PORTS.some((port) => u.includes(':' + port)));
  const browserExternal = browserHttp.filter((u) => !isLoopback(u));

  const control = report.routing_control || { options: [] };
  const optionValues = control.options.map((o) => o.value);
  const optionOf = (value) => control.options.find((o) => o.value === value) || null;
  const sidecarIds = report.seats_route?.seat_ids || [];
  const turnA = report.turn_a_named_seat || {};
  const turnB = report.turn_b_job_routed || {};
  const turnC = report.turn_c_forced_unconfigured || {};

  const unexpectedConsole = report.console.errors.filter((text) => !/Failed to load resource/.test(text));

  report.checks = {
    seat_started_by_product_launcher: report.seat_start?.ok === true && report.seat_start?.started === true,
    seat_identity_matches_pin: report.seat_start?.identity?.matches === true,
    session_authenticated_operator: report.session?.authenticated === true && report.session?.role === 'operator',
    deck_form_reached: report.deck?.form === true,
    routing_control_present: control.options.length > 0,
    routing_default_is_the_resident: control.selected === '' && optionOf('') !== null,
    routing_offers_the_running_seat_enabled: (() => {
      const option = optionOf('seat:' + SEAT_ID);
      return Boolean(option) && option.disabled === false;
    })(),
    routing_offers_every_job: ['assistant', 'research', 'code', 'plan', 'game', 'sidecar'].every((job) => optionValues.includes('job:' + job)),
    // An empty option list must NOT pass these two: `.every` over nothing is
    // true, and the first version of this instrument let that happen.
    routing_never_offers_the_production_seat_as_a_seat: control.options.length > 0 && !optionValues.includes('seat:resident'),
    routing_unconfigured_seats_are_disabled: control.options.length > 0 && control.options
      .filter((o) => o.value.startsWith('seat:') && o.value !== 'seat:' + SEAT_ID)
      .every((o) => o.disabled === true && /not configured/i.test(o.label)),
    routing_note_is_present: /engine must already be running/i.test(control.note || ''),
    routing_option_count_matches_the_seat_table: (() => {
      const expectedJobs = 6;
      const sidecars = Math.max(0, sidecarIds.length - 1);
      return control.options.length === 1 + sidecars + expectedJobs;
    })(),
    turn_a_post_carried_the_seat_only: turnA.post_body?.seat === SEAT_ID && turnA.post_body?.job === '<absent>',
    turn_a_task_completed: turnA.final?.status === 'COMPLETE',
    turn_a_answered_by_the_seat: turnA.final?.engine_seat === SEAT_ID && turnA.final?.attribution_seat === SEAT_ID,
    turn_a_independent_model_recorded: turnA.final?.independent_model === true && turnA.final?.shared_model === false,
    turn_a_result_has_text: turnA.final?.result_present === true && turnA.final?.result_chars > 0,
    turn_a_card_names_the_seat: typeof turnA.card?.seat_line === 'string' && turnA.card.seat_line.includes('Answered by'),
    turn_b_post_carried_the_job_only: turnB.post_body?.job === 'sidecar' && turnB.post_body?.seat === '<absent>',
    turn_b_task_completed: turnB.final?.status === 'COMPLETE',
    turn_b_answered_by_the_seat: turnB.final?.engine_seat === SEAT_ID && turnB.final?.attribution_seat === SEAT_ID,
    turn_b_card_names_the_seat: typeof turnB.card?.seat_line === 'string' && turnB.card.seat_line.includes('Answered by'),
    turn_c_forced_option_is_disabled: turnC.selected_option_disabled === true && turnC.select_value === 'seat:omni-gpu',
    turn_c_disabled_option_contributes_nothing: turnC.form_data_routing === null,
    turn_c_probe_posted_nothing: turnC.posts_during_probe === 0,
    turn_task_ids_are_distinct: Boolean(turnA.task_id) && Boolean(turnB.task_id) && turnA.task_id !== turnB.task_id,
    turn_cards_were_new: turnA.new_card_found === true && turnB.new_card_found === true,
    only_the_two_intended_turns_exist: (report.task_list?.ids || []).length === 2
      && (report.task_list?.ids || []).includes(turnA.task_id)
      && (report.task_list?.ids || []).includes(turnB.task_id),
    default_choice_sends_nothing: report.default_choice?.value === '',
    no_credential_path_in_any_answer: [turnA, turnB].every((t) => t.post_body !== null && t.final !== null && t.post_body_carries_credential_path !== true && t.final_raw_carries_credential_path !== true)
      && report.seats_route?.carries_credential_path === false,
    no_production_request: nodeProduction.length === 0 && browserProduction.length === 0,
    no_external_request: externalOrigins.length === 0 && browserExternal.length === 0,
    production_pids_unchanged: before['8741'] === after['8741'] && before['8788'] === after['8788'],
    seat_stopped_by_product_launcher: report.seat_stop?.stopped === true,
    seat_port_released: after[String(SEAT_PORT)] === undefined,
    resident_guard_port_released: after[String(RESIDENT_PORT)] === undefined,
    cipher_port_released: after[String(CIPHER_PORT)] === undefined,
    no_page_errors: report.console.page_errors.length === 0,
    no_unexpected_console_errors: unexpectedConsole.length === 0,
    screenshots_written: report.screenshots.length === 2 && report.screenshots.every((s) => fs.existsSync(path.join(OUT, s.file))),
  };
  report.failure_checks = Object.entries(report.checks).filter(([, ok]) => !ok).map(([name]) => name);
  report.verdict = report.failure === null && report.failure_checks.length === 0 ? 'PASS_SEAT_CONTROL' : 'FAIL_SEAT_CONTROL';
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2), 'utf8');
}

console.log('VERDICT=' + report.verdict);
console.log('FAILURE=' + JSON.stringify(report.failure));
console.log('FAILED_CHECKS=' + JSON.stringify(report.failure_checks));
console.log('DECK_VIA=' + (report.deck ? report.deck.via : 'none'));
console.log('OPTIONS=' + JSON.stringify((report.routing_control?.options || []).map((o) => ({ v: o.value, d: o.disabled, l: o.label.slice(0, 60) }))));
console.log('TURN_A=' + JSON.stringify({ post: report.turn_a_named_seat?.post_body, status: report.turn_a_named_seat?.final?.status, seat: report.turn_a_named_seat?.final?.engine_seat, card: report.turn_a_named_seat?.card, ms: report.turn_a_named_seat?.wall_ms }));
console.log('TURN_B=' + JSON.stringify({ post: report.turn_b_job_routed?.post_body, status: report.turn_b_job_routed?.final?.status, seat: report.turn_b_job_routed?.final?.engine_seat, card: report.turn_b_job_routed?.card, ms: report.turn_b_job_routed?.wall_ms }));
console.log('TURN_C=' + JSON.stringify(report.turn_c_forced_unconfigured));
console.log('TASK_LIST=' + JSON.stringify(report.task_list));
console.log('TEXT_A=' + JSON.stringify(report.turn_a_named_seat?.final?.result_head ?? null));
console.log('TEXT_B=' + JSON.stringify(report.turn_b_job_routed?.final?.result_head ?? null));
console.log('OUT=' + OUT);
