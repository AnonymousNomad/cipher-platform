// SESSION CAPTURE - Cipher WORK, the approved Surface B command centre with
// a plan of record.
//
// WHAT THIS IS
//   The live verifier (verify-surface-b-live.mjs) proves the composition
//   against an EMPTY acceptance home: the honest first-run state. The
//   approved reference shows a mission in flight. This capture shows the
//   same composition when a goal and a plan of record exist.
//
// WHAT IT IS NOT
//   It is NOT a fixture. The goal is created through the operator route of
//   the product (POST /api/goals) and the plan is approved through the
//   operator route of the product (POST /api/goals/:id/plan/approve). The
//   only substituted element is the AUTHORSHIP of the plan steps: the
//   product drafts them with a certified model and no model run is
//   authorised, so the operator supplies the steps instead - a path the
//   product itself supports (POST /api/goals/:id/plan/modify takes
//   operator-supplied steps).
//
//   NO STEP WAS EXECUTED. Every gate therefore reads
//   NOT EVALUATED - NO ATTEMPT RECORDED. No verdict is invented here.
//
// THE LABEL MATTERS
//   This artefact is NOT the gate artefact. The gate is the PASS_SURFACE_B_LIVE
//   run of the live verifier. This capture is the same composition with state
//   in it, filed separately so a first-run capture can never be mistaken for
//   a populated one.
//
//   THIS IS NOT A RESTORED SESSION AND NOT A REAL MISSION. It is an
//   operator-authored SYNTHETIC session with ZERO EXECUTED STEPS, captured
//   in the isolated acceptance home so the composition can be read with a
//   plan of record. Nothing in it was executed and no model was contacted.

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { measureTextIntegrity } from './lib/text-integrity.mjs';
import { measureObjectiveNote } from './lib/objective-note.mjs';

const stamp = new Date().toISOString().replace(/[:.]/g, String.fromCharCode(45));
const home = path.join('L:/CipherScratch', 'surface-b-synthetic-session-' + stamp);
process.env.CIPHER_HOME = home;
process.env.CIPHER_PORT = '8797';
process.env.COVERT_PORT = '8796';
process.env.CIPHER_PRODUCTION = '0';
process.env.CIPHER_ACTOR_WORKER = 'minimax';

const { startServer } = await import('../src/server.mjs');
const { getGoal } = await import('../src/goals.mjs');
const { createRevision } = await import('../src/plan/store.mjs');
const { listCapabilities } = await import('../src/workstation/index.mjs');
const { chromium } = await import(pathToFileURL('E:/nodejs/node-v26.4.0-win-x64/node_modules/@playwright/cli/node_modules/playwright-core/index.mjs').href);

const REPO = fileURLToPath(new URL('../', import.meta.url));
const outDir = path.join(REPO, 'artifacts', 'surface-b-synthetic-session-' + stamp);
fs.mkdirSync(outDir, { recursive: true });
const reportPath = path.join(outDir, 'report.json');
const shot = path.join(outDir, 'surface-b-synthetic-session-run.png');
const shotFull = path.join(outDir, 'surface-b-synthetic-session-run-full.png');
const noteShot = path.join(outDir, 'objective-note.png');

const OBJECTIVE = "Rebuild Cipher WORK as the approved command centre and prove every reading is bound to the route it names.";
const ACCEPTANCE = [
  "the RUN state shows six named gate steps and reports NOT EVALUATED for every step until one is executed",
  "every live reading is bound to the route named in its own panel header",
  "the composition is one viewport at 1440x900"
];
const GATE_STEPS = [
  ["S1", "PROFILE the approved command-centre reference and record the two reference states"],
  ["S2", "MEASURE the live host and record the readings the routes return"],
  ["S3", "PATCH the command-centre surfaces so every region binds to a named route"],
  ["S4", "TEST the composition against the recorded acceptance criteria"],
  ["S5", "VERIFY the captured evidence against the operator reference"],
  ["S6", "REPORT the slice and publish the evidence receipt"]
];
const STEPS = GATE_STEPS.map((entry, index) => ({
  id: entry[0],
  objective: entry[1],
  depends_on: index === 0 ? [] : [GATE_STEPS[index - 1][0]],
  tools: [],
  verify: [ACCEPTANCE[index % ACCEPTANCE.length]],
  risks: ["this step is not executed in this capture, so its verdict stays NOT EVALUATED"],
  rollback: "no step was executed, so there is nothing to roll back"
}));

// THE SANCTIONED ISOLATED PORTS. The Surface B acceptance capture owns
// Cipher 8797 and the Covert stub 8796. Both must be FREE before the
// launch and RELEASED after it, so this capture can never be confused
// with another run and can never reach a production listener.
const probePort = async (url) => {
  try {
    await fetch(url, { signal: AbortSignal.timeout(1500) });
    return true;
  } catch {
    return false;
  }
};
var portsBefore = null;

let browser = null;
let server = null;
let failure = null;
const consoleEntries = [];
const responseTimes = [];
var report = null;

try {
  portsBefore = {
    cipher_busy: await probePort("http://127.0.0.1:8797/desktop/work.html"),
    covert_busy: await probePort("http://127.0.0.1:8796/")
  };
  if (portsBefore.cipher_busy || portsBefore.covert_busy) {
    throw new Error("PORT_IN_USE - the sanctioned acceptance ports are not free");
  }
  ({ server } = await startServer());
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  page.on("console", (message) => { consoleEntries.push({ type: message.type(), text: String(message.text() || "").slice(0, 400) }); });
  page.on("pageerror", (error) => { consoleEntries.push({ type: "pageerror", text: String(error && error.message ? error.message : error).slice(0, 400) }); });
  page.on("response", () => { responseTimes.push(Date.now()); });

  await page.goto("http://127.0.0.1:8797/desktop/work.html", { waitUntil: "domcontentloaded", timeout: 120000 });
  await page.waitForFunction(() => {
    const gates = document.querySelectorAll("#cc-gates .step");
    const rail = document.getElementById("cc-mission-list");
    const railText = rail ? String(rail.textContent || "") : "";
    return gates.length === 6 && railText.indexOf("READING /api/goals") < 0;
  }, undefined, { timeout: 90000 });

  // THE OPERATOR SESSION. The same-device session is granted silently on
  // navigation; /api/session returns the CSRF token that the own client of
  // the product uses for mutations.
  const session = await page.evaluate(async () => {
    const response = await fetch("/api/session", { credentials: "same-origin" });
    return await response.json();
  });
  if (!session || !session.authenticated || !session.csrf) throw new Error("NO_SESSION - the same-device operator session was not granted");

  // THE GOAL - the operator route of the product.
  const created = await page.evaluate(async (payload) => {
    const response = await fetch("/api/goals", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json", "X-Cipher-CSRF": payload.csrf },
      body: JSON.stringify(payload.goal)
    });
    return { status: response.status, body: await response.json() };
  }, { csrf: session.csrf, goal: { title: "Surface B command centre acceptance", objective: OBJECTIVE, acceptance: ACCEPTANCE, workspace: REPO } });
  if (created.status !== 201 || !created.body || !created.body.goal) throw new Error("GOAL_CREATE_FAILED - HTTP " + created.status);
  const goalId = created.body.goal.id;

  // THE PLAN OF RECORD. The steps are operator-authored because no model run
  // is authorised. The draft is created with the plan store of the product
  // and approved through the operator route of the product.
  const goal = getGoal(goalId);
  if (!goal) throw new Error("GOAL_NOT_FOUND - " + goalId);
  const draft = createRevision({ goal, steps: STEPS, capabilities: listCapabilities() });

  const approved = await page.evaluate(async (payload) => {
    const response = await fetch("/api/goals/" + encodeURIComponent(payload.goalId) + "/plan/approve", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json", "X-Cipher-CSRF": payload.csrf },
      body: JSON.stringify({ plan_id: payload.planId, expected_version: payload.expectedVersion })
    });
    return { status: response.status, body: await response.json() };
  }, { csrf: session.csrf, goalId, planId: draft.id, expectedVersion: draft.version });
  if (approved.status !== 200) throw new Error("PLAN_APPROVE_FAILED - HTTP " + approved.status);

  // THE SURFACE MUST SHOW THE RECORDED STATE, not the empty shell.
  await page.waitForFunction(() => {
    const objective = document.getElementById("cc-objective-text");
    const gates = document.querySelectorAll("#cc-gates .step");
    const objectiveText = objective ? String(objective.textContent || "") : "";
    const gateText = Array.prototype.map.call(gates, (node) => String(node.textContent || "")).join(" | ");
    return objectiveText.indexOf("NO OBJECTIVE RECORDED") < 0
      && gates.length === 6
      && gateText.indexOf("NO STEP NAMED") < 0
      && gateText.indexOf("NOT EVALUATED - NO ATTEMPT RECORDED") >= 0;
  }, undefined, { timeout: 90000 });

  // SETTLE FOR QUIET so the capture is not taken mid-refresh.
  const settleStart = Date.now();
  let quietSince = Date.now();
  let seen = responseTimes.length;
  while (Date.now() - settleStart < 30000) {
    await page.waitForTimeout(150);
    if (responseTimes.length !== seen) { seen = responseTimes.length; quietSince = Date.now(); }
    else if (Date.now() - quietSince >= 1500) break;
  }
  const settle = { quiet_ms: Date.now() - quietSince, waited_ms: Date.now() - settleStart };

  // A VERDICT THAT CANNOT BE READ IS NOT A VERDICT. This capture exists to
  // show the populated composition, and the populated state carries the long
  // verdict NOT EVALUATED - NO ATTEMPT RECORDED. The inherited .step .sb
  // truncation rule cut that verdict off on screen while the DOM still held
  // the whole sentence, so this capture measures the RENDERED geometry and
  // refuses to publish a clipped verdict.
  const textIntegrity = await page.evaluate(measureTextIntegrity);
  const dom = await page.evaluate(() => {
    const flat = (value) => String(value || "").split(String.fromCharCode(10)).map((part) => part.trim()).filter(Boolean).join(" ");
    const text = (id) => { const node = document.getElementById(id); return node ? flat(node.textContent) : null; };
    const gates = Array.prototype.map.call(document.querySelectorAll("#cc-gates .step"), (node) => flat(node.textContent));
    return {
      home_out: text("home-out"),
      objective: text("cc-objective-text"),
      plan_state: text("cc-plan-state"),
      plan_id: text("cc-plan-id"),
      plan_source: text("cc-plan-source"),
      objective_note: text("cc-objective-note"),
      goal_id: text("cc-goal-id"),
      workspace: text("cc-workspace"),
      elapsed: text("cc-elapsed"),
      current_step: text("cc-current-step"),
      current_count: text("cc-current-count"),
      rail: text("cc-mission-list"),
      timeline: text("cc-timeline"),
      gates: gates,
      body_text: flat(document.body.innerText),
      engine_chip: (function () {
        const chip = document.getElementById('eng');
        const label = document.getElementById('eng-text');
        const pulse = document.getElementById('cc-pulse-big');
        return {
          chip_text: label ? String(label.textContent || '').trim() : null,
          chip_class: chip ? String(chip.className || '') : null,
          pulse_text: pulse ? String(pulse.textContent || '').trim() : null
        };
      })()
    };
  });
  // THE PLAN-OF-RECORD NOTE MUST BE ON SCREEN AND MUST BE TRUE. A note that
  // says NO PLAN OF RECORD while a plan of record is loaded contradicts the
  // composition, and a note the operator cannot read is not a reading. The
  // measurement carries the rectangle, so the pixels can be cropped exactly.
  const objectiveNote = await page.evaluate(measureObjectiveNote);
  await page.screenshot({ path: shot });
  if (objectiveNote && objectiveNote.present === true) {
    const pad = 6;
    await page.screenshot({ path: noteShot, clip: {
      x: Math.max(0, objectiveNote.rect.x - pad),
      y: Math.max(0, objectiveNote.rect.y - pad),
      width: objectiveNote.rect.width + pad * 2,
      height: objectiveNote.rect.height + pad * 2
    } });
  }
  await page.screenshot({ path: shotFull, fullPage: true });

  const reference = await page.evaluate(async (goalId) => {
    const read = async (url) => {
      const response = await fetch(url, { credentials: "same-origin" });
      return { status: response.status, body: await response.json() };
    };
    return {
      goals: await read("/api/goals?status=all&limit=20"),
      plan: await read("/api/plan/current?goal_id=" + encodeURIComponent(goalId)),
      goal: await read("/api/goals/" + encodeURIComponent(goalId))
    };
  }, goalId);

  report = {
    schema: "cipher.surface-b.session-capture.v1",
    at: new Date().toISOString(),
    label: "SYNTHETIC_SESSION - operator-authored plan of record; ZERO EXECUTED STEPS; no model contacted; NOT a restored session, NOT a real mission, NOT the gate artefact",
    verdict: "CAPTURED",
    failure: null,
    goal: { id: goalId, objective: OBJECTIVE, acceptance: ACCEPTANCE, create_status: created.status },
    plan: {
      id: draft.id,
      version: draft.version,
      approve_status: approved.status,
      status: approved.body && approved.body.plan ? approved.body.plan.status : null,
      author: "operator (no model run authorised)",
      steps: GATE_STEPS.map((entry) => entry[0] + " " + entry[1])
    },
    execution: {
      steps_executed: 0,
      attempts_recorded: 0,
      model_contacted: false,
      note: "Every gate reads NOT EVALUATED - NO ATTEMPT RECORDED because no step was executed."
    },
    dom: dom,
    text_integrity: textIntegrity,
    objective_note: objectiveNote,
    reference: reference,
    settle: settle,
    console: { entries: consoleEntries, page_errors: consoleEntries.filter((entry) => entry.type === "pageerror").length },
    screenshots: { run: shot, run_full: shotFull, objective_note: objectiveNote && objectiveNote.present === true ? noteShot : null },
    scratch_home: home,
    law: "NO PANEL INVENTS A READING. A VERDICT IS SHOWN ONLY WHEN A RECORDED ATTEMPT SUPPLIES IT.",
    owner_acceptance: "NOT_GRANTED - these captures are evidence for the operator decision, not the decision"
  };
} catch (error) {
  failure = String(error && (error.stack || error.message) ? (error.stack || error.message) : error);
  report = {
    schema: "cipher.surface-b.session-capture.v1",
    at: new Date().toISOString(),
    label: "SYNTHETIC_SESSION - operator-authored plan of record; ZERO EXECUTED STEPS; no model contacted; NOT a restored session, NOT a real mission, NOT the gate artefact",
    verdict: "FAILED",
    failure: failure,
    scratch_home: home,
    console: { entries: consoleEntries }
  };
} finally {
  if (browser) await browser.close().catch(() => {});
  if (server) await new Promise((resolve) => server.close(resolve));
}

// THE FIELD UNIT HOME MUST NAME THE HOME THIS PROCESS ACTUALLY RAN ON.
if (report && report.verdict === "CAPTURED" && report.dom && report.dom.home_out !== home) {
  report.verdict = "FAILED";
  report.failure = "HOME_LABEL_MISMATCH - the field unit read " + report.dom.home_out + " while the process ran on " + home;
}

// THE CHIP AND THE CARD MUST AGREE. Both read /api/engine; a topbar chip
// that disagrees with the engine card is a composition that contradicts
// itself on screen, so the capture fails instead of publishing it.
if (report && report.verdict === "CAPTURED" && report.dom && report.dom.engine_chip) {
  const chip = report.dom.engine_chip;
  if (chip.chip_text !== chip.pulse_text) {
    report.verdict = "FAILED";
    report.failure = "ENGINE_CHIP_CONTRADICTS_THE_ENGINE_CARD - the topbar chip read " + chip.chip_text + " while the engine card read " + chip.pulse_text;
  }
}

// THE VERDICT MUST BE READABLE. A capture whose gate verdict is cut off is
// not evidence, so the capture fails instead of publishing a clipped image.
if (report && report.verdict === "CAPTURED" && report.text_integrity) {
  if (report.text_integrity.gate_verdict_count !== 6) {
    report.verdict = "FAILED";
    report.failure = "GATE_VERDICTS_NOT_MEASURED - the capture measured " + report.text_integrity.gate_verdict_count + " visible gate verdicts instead of six";
  } else if (report.text_integrity.ok !== true) {
    report.verdict = "FAILED";
    report.failure = "VERDICT_NOT_READABLE - " + (report.text_integrity.reason || "text is clipped");
  }
}

// THE NOTE MUST BE THERE, VISIBLE, WHOLE AND TRUE. The capture approved a
// plan of record, so a note that says NO PLAN OF RECORD is a contradiction.
if (report && report.verdict === 'CAPTURED' && report.objective_note) {
  const note = report.objective_note;
  if (note.present !== true) {
    report.verdict = 'FAILED';
    report.failure = 'OBJECTIVE_NOTE_ABSENT - the plan-of-record note was not rendered';
  } else if (note.visible !== true || note.in_viewport !== true) {
    report.verdict = 'FAILED';
    report.failure = 'OBJECTIVE_NOTE_NOT_VISIBLE - the plan-of-record note is present but not visible in the viewport';
  } else if (note.readable !== true) {
    report.verdict = 'FAILED';
    report.failure = 'OBJECTIVE_NOTE_NOT_READABLE - the plan-of-record note is clipped';
  } else if (String(note.text || '').indexOf('PLAN OF RECORD') < 0 || String(note.text || '').indexOf('NO PLAN OF RECORD') >= 0) {
    report.verdict = 'FAILED';
    report.failure = 'OBJECTIVE_NOTE_CONTRADICTS_THE_PLAN - the note read ' + note.text + ' while a plan of record was approved';
  }
}

// THE PORT MUST BE RELEASED.
var portsAfter = null;
try {
  portsAfter = {
    cipher_busy: await probePort("http://127.0.0.1:8797/desktop/work.html"),
    covert_busy: await probePort("http://127.0.0.1:8796/")
  };
} catch {
  portsAfter = { probe_failed: true };
}
if (report && report.verdict === "CAPTURED") {
  report.ports = { before: portsBefore, after: portsAfter };
  if (portsAfter && (portsAfter.cipher_busy || portsAfter.covert_busy)) {
    report.verdict = "FAILED";
    report.failure = "PORT_NOT_RELEASED - a sanctioned acceptance port stayed bound after the capture";
  }
}
fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
console.log("SYNTHETIC_SESSION_CAPTURE " + report.verdict);
console.log("DIR " + outDir);
if (report.failure) console.log("FAILURE " + report.failure);
process.exit(report.verdict === "CAPTURED" ? 0 : 1);
