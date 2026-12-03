import test from "node:test";
import assert from "node:assert/strict";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";

// CIPHER-HOME GUARD - a Cipher home is a directory Cipher OWNS.
//
// MEASURED 2026-12-03: a launch error started a daemon with
// CIPHER_HOME=C:\Users\Grey_ and it created its state layout inside the operator
// profile. The guard refuses a home that is the profile root, a drive root or a
// Windows system directory, or an ancestor of any of them. A home INSIDE the
// profile is still accepted - that is a separate decision, not this guard.

const CONFIG_URL = new URL("../src/config.mjs", import.meta.url).href;
const STAMP = new Date().toISOString().replace(/[:.]/g, "-");
const SAFE_HOME = path.join("C:/CipherMissions", "home-guard-" + STAMP);
process.env.CIPHER_HOME = SAFE_HOME;

const config = await import("../src/config.mjs");

test("a dedicated home is accepted", () => {
  assert.equal(config.unsafeCipherHomeReason(SAFE_HOME), null);
  assert.equal(config.CIPHER_HOME, SAFE_HOME);
});

test("the profile root is refused", () => {
  const reason = config.unsafeCipherHomeReason(os.homedir());
  assert.ok(reason, "the profile root must be refused");
  assert.match(reason, /protected directory/);
});

test("a drive root is refused", () => {
  const root = path.parse(os.homedir()).root;
  assert.match(config.unsafeCipherHomeReason(root), /drive root/);
});

test("a Windows system directory and its ancestors are refused", () => {
  const sys = process.env.SystemRoot || "C:\\Windows";
  assert.ok(config.unsafeCipherHomeReason(sys), "the system root must be refused");
  assert.ok(config.unsafeCipherHomeReason(path.dirname(sys)), "an ancestor of the system root must be refused");
});

test("a home inside the profile is still accepted", () => {
  const inside = path.join(os.homedir(), "AppData", "Local", "Temp", "cipher-home-" + STAMP);
  assert.equal(config.unsafeCipherHomeReason(inside), null);
});

test("importing config with a guarded home fails the process", () => {
  const result = spawnSync(process.execPath, ["--input-type=module", "-e", "await import(" + JSON.stringify(CONFIG_URL) + ")"], {
    env: { ...process.env, CIPHER_HOME: os.homedir() },
    encoding: "utf8",
    timeout: 30000,
  });
  assert.notEqual(result.status, 0, "the child must not exit 0");
  assert.match(result.stderr, /CIPHER_HOME_UNSAFE/);
});
