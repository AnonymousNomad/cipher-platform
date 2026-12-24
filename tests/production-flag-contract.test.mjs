import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

// PRODUCTION-FLAG CONTRACT - who the daemon claims to be, and which projection
// it builds, when the environment is silent.
//
// THE LAWS THIS FILE LOCKS:
//   1. THE ENVIRONMENT IS THE VALUE. No code default may invent a production
//      identity or a lean projection the environment did not declare.
//   2. FAIL CLOSED. A silent environment is not production: the actor comes
//      from CIPHER_ACTOR_WORKER and the projection stays full.
//   3. CALL-TIME READS. A script that sets the environment AFTER a static
//      import must still be honoured (ESM hoisting), so the accessors may
//      never capture the environment at module load.
//   4. ONE DEFINITION OF THE SEMANTICS. actorWorker(), /api/status and
//      buildProjection() must agree, because the actor gates project mutation
//      in src/workstation/v0/assignment.mjs (checkCapability -> ownershipVerdict).
//
// MEASURED 2026-12-03: src/config.mjs exported CIPHER_PRODUCTION and
// CIPHER_LEAN_PROJECTION as module-level constants defaulting to "1". No file
// in the repository imported them, while the three call sites read process.env
// directly, so the documented default never applied and a live /api/status
// answered actor=glm-zcode production=false.
//
// DECIDED 2026-12-03 (operator): the undeclared case fails closed. A silent
// start no longer inherits glm-zcode ownership; it owns nothing until it
// declares CIPHER_ACTOR_WORKER or CIPHER_PRODUCTION=1.

// ISOLATED STATE. Never the production CipherHome. C:/CipherMissions is the
// healthy-volume mission root declared by src/config.mjs.
const STAMP = new Date().toISOString().replace(/[:.]/g, "-");
const HOME = path.join("C:/CipherMissions", "production-flag-" + STAMP);
fs.mkdirSync(HOME, { recursive: true });
process.env.CIPHER_HOME = HOME;
delete process.env.CIPHER_PRODUCTION;
delete process.env.CIPHER_LEAN_PROJECTION;
delete process.env.CIPHER_ACTOR_WORKER;

const config = await import("../src/config.mjs");
const { actorWorker, actorAssignmentView, UNASSIGNED_ACTOR } = await import("../src/workstation/v0/assignment.mjs");

test("a silent environment is not production, keeps the full projection and owns nothing", () => {
  assert.equal(config.isProduction(), false);
  assert.equal(config.isLeanProjection(), false);
  assert.equal(actorWorker(), UNASSIGNED_ACTOR);
});

test("the environment is read at call time, not captured at import", () => {
  process.env.CIPHER_PRODUCTION = "1";
  assert.equal(config.isProduction(), true);
  assert.equal(actorWorker(), "minimax");
  delete process.env.CIPHER_PRODUCTION;
  assert.equal(config.isProduction(), false);
  assert.equal(actorWorker(), UNASSIGNED_ACTOR);
});

test("a declared development actor is used verbatim", () => {
  process.env.CIPHER_ACTOR_WORKER = "minimax";
  assert.equal(actorWorker(), "minimax");
  delete process.env.CIPHER_ACTOR_WORKER;
});

test("production identity wins over a declared development actor", () => {
  process.env.CIPHER_ACTOR_WORKER = "minimax";
  process.env.CIPHER_PRODUCTION = "1";
  assert.equal(actorWorker(), "minimax");
  delete process.env.CIPHER_PRODUCTION;
  delete process.env.CIPHER_ACTOR_WORKER;
});

test("only the exact string 1 declares production or a lean projection", () => {
  for (const value of ["0", "true", "yes", "", " 1", "1 "]) {
    process.env.CIPHER_PRODUCTION = value;
    process.env.CIPHER_LEAN_PROJECTION = value;
    assert.equal(config.isProduction(), false, "CIPHER_PRODUCTION=" + JSON.stringify(value) + " must not be production");
    assert.equal(config.isLeanProjection(), false, "CIPHER_LEAN_PROJECTION=" + JSON.stringify(value) + " must not be lean");
  }
  delete process.env.CIPHER_PRODUCTION;
  delete process.env.CIPHER_LEAN_PROJECTION;
});

test("the config module no longer exports a captured default", () => {
  assert.equal(config.CIPHER_PRODUCTION, undefined);
  assert.equal(config.CIPHER_LEAN_PROJECTION, undefined);
});

test("an undeclared start owns nothing in the awareness view", () => {
  const view = actorAssignmentView([
    { project: "pc-manager", owner: "minimax", status: "ACTIVE" },
    { project: "other", owner: "glm-zcode", status: "ACTIVE" },
  ]);
  assert.equal(view.every((a) => a.mine === false), true);
});
