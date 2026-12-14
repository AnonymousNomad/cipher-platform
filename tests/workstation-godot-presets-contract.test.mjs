// Phase 4 refusals, remainder - the WORKSTATION godot_presets wrapper.
//
// MEASURED 2026-12-05: src/workstation/caps/godot.mjs listPresets() THROWS a typed
// containment refusal rather than returning an empty list, and the wrapper in
// src/workstation/index.mjs catches it and answers { ok:false, error }. The HTTP
// route /api/godot/presets was driven by tests/http-refusal-contract.test.mjs;
// this capability path was changed but never driven. This contract closes that.
//
// The contract runs against a scratch CIPHER_HOME. The authorised project is
// registered in state/projects.json; OUTSIDE sits outside every authorised root,
// and deliberately NOT under the scratch home, because the home IS a root.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after } from 'node:test';

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-godot-presets-'));
process.env.CIPHER_HOME = home;
process.env.CIPHER_MISSION_ROOT = path.join(home, 'missions');
process.env.COVERT_VISION_EXE = path.join(home, 'no-such-vision-cli.exe');
delete process.env.CIPHER_PRODUCTION;
delete process.env.CIPHER_ACTOR_WORKER;
delete process.env.CIPHER_DOC_ROOTS;

const PROJECT = path.join(home, 'registered-project');
const OUTSIDE = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-godot-presets-outside-'));
fs.mkdirSync(path.join(home, 'state'), { recursive: true });
fs.mkdirSync(PROJECT, { recursive: true });
fs.mkdirSync(OUTSIDE, { recursive: true });
fs.writeFileSync(path.join(home, 'state', 'projects.json'), JSON.stringify({ projects: [{ path: PROJECT, name: 'registered-project' }] }), 'utf8');
const PRESETS = '[preset.0]\nname="Linux"\nplatform="Linux"\nexport_path="builds/linux.x86_64"\n';
fs.writeFileSync(path.join(PROJECT, 'export_presets.cfg'), PRESETS, 'utf8');
fs.writeFileSync(path.join(OUTSIDE, 'export_presets.cfg'), PRESETS.replace('Linux', 'Stolen'), 'utf8');

const { invoke } = await import('../src/workstation/index.mjs?godot-presets-contract');
const { REFUSAL_CODES } = await import('../src/containment.mjs?godot-presets-contract');

after(() => {
  fs.rmSync(home, { recursive: true, force: true });
  fs.rmSync(OUTSIDE, { recursive: true, force: true });
});

test('an unauthorised project is a typed refusal, never a preset list', async () => {
  const envelope = await invoke('godot_presets', { project: OUTSIDE });
  assert.equal(envelope.ok, false, 'an unauthorised project must not answer ok');
  assert.equal(envelope.name, 'godot_presets');
  assert.equal(envelope.error, 'PATH_ESCAPE');
  assert.ok(REFUSAL_CODES.has(envelope.error), 'the code must be a declared containment code, read: ' + envelope.error);
  assert.equal('result' in envelope, false, 'the shape law: a refusal carries no result key');
  assert.equal(envelope.verification, 'failed');
});

test('an authorised project still answers its declared presets', async () => {
  const envelope = await invoke('godot_presets', { project: PROJECT });
  assert.equal(envelope.ok, true, 'an authorised project must answer, read: ' + JSON.stringify(envelope.error));
  const presets = envelope.result?.result?.presets;
  assert.ok(Array.isArray(presets), 'the envelope must carry a presets array');
  assert.equal(presets.length, 1);
  assert.equal(presets[0].name, 'Linux');
});

test('a missing project argument is refused, never answered as a project with no presets', async () => {
  const envelope = await invoke('godot_presets', {});
  assert.equal(envelope.ok, false, 'no project means no answer; an empty list would look like a project that declares none');
  assert.ok(REFUSAL_CODES.has(envelope.error), 'the refusal must be a declared containment code, read: ' + envelope.error);
  assert.equal('result' in envelope, false, 'the shape law: a refusal carries no result key');
});

test('the refusal is answered, not thrown out of invoke', async () => {
  const envelope = await invoke('godot_presets', { project: OUTSIDE });
  assert.equal(typeof envelope, 'object');
  assert.equal(envelope.ok, false);
  assert.notEqual(envelope.error, 'CAPABILITY_FAILED', 'a typed refusal must survive, not collapse into a generic failure');
});