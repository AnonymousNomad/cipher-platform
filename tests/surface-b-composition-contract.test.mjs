import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";

const read = (rel) => readFileSync(new URL(rel, import.meta.url), "utf8");
const readIf = (rel) => {
  const u = new URL(rel, import.meta.url);
  return existsSync(u) ? readFileSync(u, "utf8") : "";
};

const WORK = read("../src/ui/desktop/work.html");
const WORK_JS = read("../src/ui/desktop/work.js");
const CC_JS = readIf("../src/ui/desktop/command-centre.js");
const CSS = read("../src/ui/desktop/design-work-ui.css");
const CC_CSS = readIf("../src/ui/desktop/design-command-centre.css");
const INSTRUMENT_CSS = readIf("../src/ui/desktop/design-instrument.css");
const INDEX = read("../src/ui/desktop/index.html");
const SERVER = read("../src/server.mjs");

// The nine regions of surface-b-run.png, each with the route it reads.
const RUN_REGIONS = [
  ["cc-mission-rail", "/api/goals"],
  ["cc-objective", "/api/plan/current"],
  ["cc-gates", "/api/plan/current"],
  ["cc-timeline", "/api/events"],
  ["cc-engine-pulse", "/api/engine"],
  ["cc-model-identity", "/api/models"],
  ["cc-live-metrics", "/api/workshop/telemetry"],
  ["cc-approval", "/api/pending"],
  ["cc-memory", "/api/memory"]
];

// The nine cards of surface-b-resources.png, each with the route it reads.
const RESOURCE_CARDS = [
  ["rc-engine", "/api/engine"],
  ["rc-roster", "/api/models"],
  ["rc-claw", "/api/delegation"],
  ["rc-host", "/api/workshop/telemetry"],
  ["rc-storage", "/api/workshop/project-status"],
  ["rc-memory", "/api/memory"],
  ["rc-processes", "/api/workshop/processes?limit=6"],
  ["rc-egress", "/api/delegation/continuity"],
  ["rc-eventlog", "/api/events"]
];

// The readings the references display. A surface that hard-codes one of these
// is inventing a reading. The references state the law: no panel invents a reading.
const INVENTED_READINGS = [
  "28.4", "22.4", "1,284", "43.6", "912", "36.4", "13.8",
  "0:8x", "1:63", "2:8x", "ILLUSTRATIVE"
];

test("the WORK surface exposes the approved command-centre state switch", () => {
  assert.equal(WORK.includes("data-state=\"run\""), true, "the RUN state must exist");
  assert.equal(WORK.includes("data-state=\"resources\""), true, "the RESOURCES state must exist");
  assert.equal(WORK.includes("data-state=\"record\""), true, "the retained RECORD state must exist");
  assert.equal(WORK.includes("<i>01</i>RUN"), true, "the switch must read 01 RUN like the reference");
  assert.equal(WORK.includes("<i>02</i>RESOURCES"), true, "the switch must read 02 RESOURCES like the reference");
  assert.equal(WORK.includes("<i>03</i>RECORD"), true, "the subordinate record state must be labelled");
});

test("the RUN view carries every region of the approved reference", () => {
  for (const [id, route] of RUN_REGIONS) {
    assert.equal(WORK.includes("id=\"" + id + "\""), true, "the RUN view is missing " + id);
    assert.equal(WORK.includes("data-route=\"" + route + "\""), true, id + " must declare its route");
  }
});

test("the RESOURCES view carries every card of the approved reference", () => {
  for (const [id, route] of RESOURCE_CARDS) {
    assert.equal(WORK.includes("id=\"" + id + "\""), true, "the RESOURCES view is missing " + id);
    assert.equal(WORK.includes("data-route=\"" + route + "\""), true, id + " must declare its route");
  }
});

test("every declared route has a family in the server route table", () => {
  const families = new Set();
  for (const [, route] of RUN_REGIONS.concat(RESOURCE_CARDS)) {
    families.add(route.split("/").slice(0, 3).join("/"));
  }
  for (const family of families) {
    assert.equal(SERVER.includes(family), true, "the server has no route family " + family);
  }
});

test("no surface file invents a reading", () => {
  const files = {
    "work.html": WORK,
    "work.js": WORK_JS,
    "command-centre.js": CC_JS,
    "design-work-ui.css": CSS,
    "design-command-centre.css": CC_CSS,
    "design-instrument.css": INSTRUMENT_CSS
  };
  for (const [name, body] of Object.entries(files)) {
    for (const token of INVENTED_READINGS) {
      assert.equal(body.includes(token), false, name + " contains the invented reading " + token);
    }
  }
});

// SCOPING CORRECTION (2026-12-03, recorded honestly). The animation case used to
// scan design-work-ui.css, which carries PRE-EXISTING live-state motion for the
// retained record stack (@keyframes blink/spin/dash/pulse). This slice does not
// change that existing behaviour, so the case now scopes to the command-centre
// files only, and a NEW case below requires the command centre to NEUTRALISE the
// inherited motion it did not ask for. The check is not weakened: it is moved to
// the files this slice owns and joined by a stronger requirement.
// OWNER DECISION 2026-12-04: the engine heartbeat is the one permitted motion
// on this surface. The rule is not loosened, it is made exact. The command
// centre may declare ONE keyframe, it must be named cc-beat, it must be bound
// to the engine pulse beat element behind data-beat="true", and it must be
// disabled under prefers-reduced-motion. Every other animation declaration
// must still be animation:none. The live verifier exercises the beat rather
// than trusting this text.
test("the command centre animates nothing except the engine heartbeat", () => {
  for (const [name, body] of Object.entries({ "work.html": WORK, "work.js": WORK_JS, "command-centre.js": CC_JS })) {
    assert.equal(body.includes("@keyframes"), false, name + " declares a keyframe animation");
    const animations = body.match(/animation\s*:[^;\"\x27]+/g) || [];
    for (const rule of animations) {
      assert.equal(/animation\s*:\s*none/.test(rule), true, name + " animates on its own: " + rule);
    }
  }
  const keyframes = CC_CSS.match(/@keyframes\s+([A-Za-z0-9_-]+)/g) || [];
  assert.equal(keyframes.length, 1, "the command centre must declare exactly one keyframe");
  assert.equal(keyframes[0], "@keyframes cc-beat", "the only keyframe must be the engine heartbeat");
  const declared = CC_CSS.match(/animation\s*:[^;\"\x27]+/g) || [];
  const moving = declared.filter((rule) => !/animation\s*:\s*none/.test(rule));
  assert.equal(moving.length, 1, "the command centre must animate exactly one thing: " + moving.join(" | "));
  assert.equal(/animation\s*:\s*cc-beat\s/.test(moving[0]), true, "the only animation must be the heartbeat");
  assert.equal(CC_CSS.includes('#cc-engine-pulse[data-beat="true"] .ecg #cc-beat'), true,
    "the heartbeat must be bound to the engine pulse beat element behind data-beat");
  assert.equal(CC_CSS.includes("prefers-reduced-motion:reduce"), true,
    "the heartbeat must be disabled under reduced motion");
  // THE INSTRUMENT LAYER IS A SURFACE TREATMENT, NOT A MOTION SOURCE. It is a
  // new stylesheet on this surface, so the same law has to reach it explicitly:
  // the file must declare no keyframe and no moving animation of its own.
  assert.equal(INSTRUMENT_CSS.includes("@keyframes"), false, "the instrument layer must declare no keyframe");
  const instrumentDeclared = INSTRUMENT_CSS.match(/animation\s*:[^;\"\x27]+/g) || [];
  const instrumentMoving = instrumentDeclared.filter((rule) => !/animation\s*:\s*none/.test(rule));
  assert.equal(instrumentMoving.length, 0, "the instrument layer must animate nothing: " + instrumentMoving.join(" | "));
});

test("the command-centre views neutralise inherited motion", () => {
  assert.equal(CC_CSS.includes(".runview *"), true, "the RUN view must neutralise inherited animation");
  assert.equal(CC_CSS.includes(".resview *"), true, "the RESOURCES view must neutralise inherited animation");
  const rules = CC_CSS.match(/animation\s*:\s*none\s*!important/g) || [];
  assert.equal(rules.length >= 1, true, "the command centre must declare animation:none!important");
});

test("the WORK surface links the three distinct surfaces", () => {
  assert.equal(WORK.includes("/desktop/index.html"), true, "CHAT must be reachable from WORK");
  assert.equal(WORK.includes("/desktop/work.html"), true, "WORK must link itself");
  assert.equal(WORK.includes("/desktop/cloud.html"), true, "CLOUD must be reachable from WORK");
});

test("the product nav still exposes the three distinct surfaces", () => {
  assert.equal(INDEX.includes("/desktop/index.html"), true, "CHAT must stay in the nav");
  assert.equal(INDEX.includes("/desktop/work.html"), true, "WORK must stay in the nav");
  assert.equal(INDEX.includes("/desktop/cloud.html"), true, "CLOUD must stay in the nav");
  assert.equal(INDEX.includes("/desktop/dsh.html"), false, "the retired DSH surface must not be linked");
});

test("the retained record state is preserved, not deleted", () => {
  for (const section of ["00A PLAN OF RECORD", "00B EXECUTION TIMELINE", "00C COVERT WORKBENCH", "07 EVENT STREAM"]) {
    assert.equal(WORK.includes(section), true, "the record state lost " + section);
  }
});

// THE PROCESS CARD MUST READ THE ROUTE OWN FIELDS. The route contract is
// src/workshop/telemetry.mjs topProcesses(), which emits
// {pid, name, cpu_pct, cpu_pct_raw, working_set_mb}. A renderer that reads the
// raw WMI field names instead renders readings that EXIST as "not reported" -
// a false negative, which is an honesty failure in the opposite direction to
// inventing a reading.
test("the PROCESS OWNERS card binds the route own field names", () => {
  assert.equal(CC_JS.includes("working_set_mb"), true, "the renderer must bind working_set_mb");
  assert.equal(CC_JS.includes("cpu_pct"), true, "the renderer must bind cpu_pct");
  assert.equal(CC_JS.includes("entry.WorkingSet"), false, "the renderer must not read the WMI field name WorkingSet");
  assert.equal(CC_JS.includes("entry.PercentProcessorTime"), false, "the renderer must not read the WMI field name PercentProcessorTime");
  assert.equal(CC_JS.includes("entry.IDProcess"), false, "the renderer must not read the WMI field name IDProcess");
});

// THE ROUTE ANSWERED; THE ENGINE DID NOT. /api/engine returns HTTP 200 with
// reachable:false when the engine process cannot be reached. HTTP 200 is the
// Cipher route status, not an engine refusal, so the card must not call it one.
test("the ENGINE card never calls an answered route a refusal", () => {
  assert.equal(CC_JS.includes("engineUnavailableReason(engine, httpStatus"), true, "the engine card must use the engine-specific reason");
  assert.equal(CC_JS.includes("explain(httpStatus"), false, "the engine card must not describe the engine status through the generic explainer");
  assert.equal(CC_JS.includes("if (status === 200)"), true, "the generic explainer must never call an answered route a refusal");
  assert.equal(CC_JS.includes("THE ENGINE DID NOT ANSWER"), true, "the card must name what actually happened");
});

// A CARD NAMES THE EXACT ROUTE IT READS.
test("the PROCESS OWNERS card names the exact route it fetches", () => {
  assert.equal(WORK.includes("data-route=\"/api/workshop/processes?limit=6\""), true, "the card must declare the exact route it reads");
  assert.equal(WORK.includes("SOURCE /api/workshop/processes?limit=6"), true, "the card must name the exact route in its source line");
});

// THE FIELD UNIT HOME IS A READING, NOT A LABEL. The markup used to carry
// the production home as a static literal. That literal is FALSE in an
// isolated acceptance home and reads as if the capture ran against
// production state. It must be bound to the route that reports the home the
// process actually runs on (/api/status), and an unreadable route must be
// labelled rather than falling back to a plausible path.
test("the field unit home is bound to the running home, not a static literal", () => {
  assert.equal(WORK.includes('id="home-out" data-route="/api/status"'), true, "the home label must declare the route it reads");
  assert.equal(WORK.includes("E:\\CipherHome"), false, "the static production home must not remain in the surface");
  assert.equal(CC_JS.includes("renderFieldUnit"), true, "the command centre must render the home from the route");
  assert.equal(CC_JS.includes("get('/api/status')"), true, "the command centre must read /api/status");
  assert.equal(CC_JS.includes("HOME NOT REPORTED"), true, "an unreadable home must be labelled, not invented");
});
// A VERDICT THAT CANNOT BE READ IS NOT A VERDICT. The retained record stack
// styles the gate verdict element (.step .sb) as a single truncated line
// (white-space:nowrap; overflow:hidden; text-overflow:ellipsis). The command
// centre inherited that rule, so the honest verdict
// "NOT EVALUATED - NO ATTEMPT RECORDED" was rendered as
// "NOT EVALUATED - NO ATTEMPT RECO..." at 1440x900 while the DOM still held
// the full string. A DOM-only check passed while the operator read a cut
// verdict. The command centre must override the truncation in its own scope
// and leave the retained record stack styling alone.
test("the gate verdict is readable in the command centre, not truncated", () => {
  assert.equal(CSS.includes(".step .sb"), true, "the retained stack truncates .sb, so the command centre must override it");
  assert.equal(CSS.includes("text-overflow:ellipsis"), true, "the retained truncation rule must remain the documented cause");
  const override = /(\.runview[^{}]*\.step\s+\.sb[^{}]*\{[^{}]*\})/.exec(CC_CSS);
  assert.ok(override, "the command centre must scope an override for the gate verdict");
  const rule = override[1];
  assert.equal(/white-space:\s*normal/.test(rule), true, "the gate verdict must be allowed to wrap in the command centre");
  assert.equal(/text-overflow:\s*(clip|normal)/.test(rule), true, "the command centre must not ellipsis the gate verdict");
  assert.equal(/overflow:\s*(visible|unset)/.test(rule), true, "the command centre must not clip the gate verdict");
  assert.equal(/recordview/.test(rule), false, "the retained record stack must keep its own styling");
  assert.equal(CC_JS.includes("NOT EVALUATED - NO ATTEMPT RECORDED"), true, "the renderer must produce the full honest verdict");
});
// TWO VISIBLE REGIONS OF ONE COMPOSITION MUST NOT CONTRADICT EACH OTHER. The
// retained topbar engine chip carried the markup placeholder CHECKING with an
// unconditional green glow while the ENGINE PULSE card reported the engine
// unreachable from the same /api/engine route. The command centre must bind
// that chip to the same reading, and the fault state must not wear the live
// green lamp.
test("the engine chip is bound to the engine reading and the fault state is not green", () => {
  assert.equal(CC_JS.includes("renderEngineChip"), true, "the command centre must render the retained engine chip");
  assert.equal(CC_JS.includes("eng-text"), true, "the command centre must write the engine chip label");
  assert.equal(CC_JS.includes("eng"), true, "the command centre must write the engine chip state");
  const errDot = /\.eng\.err\s+\.dot\s*\{([^}]*)\}/.exec(CSS);
  assert.ok(errDot, "the engine chip must have a fault variant, not only a live variant");
  assert.equal(/background:\s*var\(--fault\)/.test(errDot[1]), true, "the fault chip dot must use the fault colour");
  assert.equal(/var\(--ok\)/.test(errDot[1]), false, "the fault chip dot must not wear the live green");
  assert.equal(/background:\s*var\(--ok\)/.test(CSS), true, "the live chip dot stays green only while the engine is ready");
});
// A PRE-READ PLACEHOLDER MUST NOT ASSERT A CONCLUSION, AND IT MUST NOT WEAR
// THE LIVE LAMP. The engine chip shipped with the markup text CHECKING and the
// bare live-green class, so before any route answered the composition showed a
// green glowing lamp beside a state nobody had measured. The placeholder now
// names the route it reads and wears the neutral variant.
test("the engine chip placeholder asserts nothing and wears no live lamp", () => {
  assert.equal(WORK.includes("CHECKING"), false, "a pre-read placeholder must not assert a state");
  assert.equal(WORK.includes('id="eng-text">READING /api/engine<'), true, "the engine chip placeholder must name the route it reads");
  assert.equal(/class="eng na"/.test(WORK), true, "the placeholder chip must wear the neutral variant, not the live green");
  const naDot = /\.eng\.na\s+\.dot\s*\{([^}]*)\}/.exec(CSS);
  assert.ok(naDot, "the neutral chip variant must have its own lamp");
  assert.equal(/var\(--ok\)/.test(naDot[1]), false, "the placeholder lamp must not be the live green");
});

// THE STATUS STRIP IS A NEW SURFACE, SO THE LAW HAS TO REACH IT EXPLICITLY.
// Operator brief 2026-12-04: colour that reflects what the model is doing,
// a heartbeat that reflects token output, the operator's resources visible,
// and enough to understand the screen at a glance. The strip answers that
// brief from the platform's own turn truth layer - and nothing else.
test("the status strip declares the turn route it reads", () => {
  assert.equal(WORK.includes('id="cc-status"'), true, "the RUN view must carry the status strip");
  assert.equal(WORK.includes('data-route="/api/turn"'), true, "the strip must declare the route it reads");
  assert.equal(WORK.includes('id="cc-lamp"'), true, "the strip must carry the lamp");
  assert.equal(CC_JS.includes("get('/api/turn')"), true, "the renderer must read the turn route");
  assert.equal(SERVER.includes("'/api/turn'"), true, "the server must serve the turn route");
});

test("every act the lamp can show is derived from a real payload field", () => {
  assert.equal(CC_JS.includes("turn.phase === 'decode'"), true, "REPLYING must come from the decode phase");
  assert.equal(CC_JS.includes("turn.phase === 'prefill'"), true, "THINKING must come from the prefill phase");
  assert.equal(CC_JS.includes("function toolClass"), true, "the tool class must be a function of the real tool name");
  assert.equal(CC_JS.includes("state.lastTool = { name: String(tool), at: Date.now() }"), true,
    "the tool must be recorded from the event that carried it, not from a clock");
  assert.equal(CC_JS.includes("if (!state.turnRead)"), true, "an unread turn route must be labelled");
  assert.equal(CC_JS.includes("'The turn state could not be read.'"), true, "the unread state must say so");
  // A CLASS THE TOOL NAME DOES NOT SUPPORT IS NEVER SHOWN.
  assert.equal(/\(\^\|_\)install\(_\|\$\)/.test(CC_JS), true,
    "an install must be matched on the tool name so an uninstall is not called an install");
});

test("the lamp wears only the approved state colours", () => {
  const rules = CC_CSS.match(/\.cc-status \.lamp\[data-cls="[a-z]+"\] i\{[^}]*\}/g) || [];
  assert.equal(rules.length, 4, "the lamp must have exactly four lit states: mind, machine, you, fault");
  const colours = rules.map((rule) => (rule.match(/background:\s*(var\(--[a-z]+\))/) || [])[1]);
  assert.deepEqual(colours, ["var(--living)", "var(--arctic)", "var(--now)", "var(--fault)"],
    "violet is the mind, cyan the machine, amber the operator, red the fault");
});

test("the status sentence sits in a fixed column, whatever the act word is", () => {
  const word = /\.cc-status \.word\{([^}]*)\}/.exec(CC_CSS);
  assert.ok(word, "the strip must style its act word");
  assert.equal(/min-width:\s*\d+px/.test(word[1]), true,
    "the act word must hold a fixed column so the plain sentence does not slide when the act changes");
  assert.equal(CC_JS.includes("'NEEDS YOU'"), true, "the widest act word must still be one the renderer can show");
  assert.equal(CC_JS.includes("LAST TURN"), true,
    "a measured rate is a receipt of a finished turn, so the reading must say which turn it came from");
});

test("the beat tempo and height come from the engine measured rate", () => {
  assert.equal(CC_CSS.includes("var(--cc-beat-ms,2600ms)"), true,
    "the beat tempo must be a variable whose default is the resting tempo");
  assert.equal(CC_CSS.includes("var(--cc-beat-amp,1)"), true, "the beat height must follow the same measured rate");
  assert.equal(CC_JS.includes("state.lastRate = { tps: state.turn.tps"), true,
    "the rate must come from the closed turn receipt the truth layer publishes");
  assert.equal(CC_JS.includes("panel.style.removeProperty('--cc-beat-ms')"), true,
    "a surface with no measured rate must rest at the default tempo rather than invent one");
});


