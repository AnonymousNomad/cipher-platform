// C0 FACE FIXES — quick closures from the 2026-12-24 face audit:
// #8 cloud RUN hint order, #2 INSTALLED hides absent roster records,
// #7 OPERATOR pill is a real control, #4/#5 source regressions.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const REPO = path.resolve(import.meta.dirname, '..');
const read = (p) => fs.readFileSync(path.join(REPO, p), 'utf8');

const { missionHint } = await import('../src/ui/desktop/cloud.js');
const { installedTiers } = await import('../src/ui/desktop/settings-helpers.js');

test('#8 the cloud RUN hint names the objective first, in the gate\'s own order', () => {
  const slot = { id: 'nvidia', enabled: true, credential: { present: true } };
  const empty = missionHint({ objective: '', slot: null });
  assert.match(empty, /objective/i);
  assert.match(empty, /OBJECTIVE_REQUIRED/);
  assert.match(missionHint({ objective: '   ', slot }), /objective/i, 'an empty objective is named before a ready slot');
  assert.match(missionHint({ objective: 'do it', slot: null }), /Choose a slot/);
  assert.match(missionHint({ objective: 'do it', slot: { ...slot, enabled: false } }), /OFF/);
  assert.match(missionHint({ objective: 'do it', slot: { ...slot, credential: { present: false } } }), /No credential/);
  assert.match(missionHint({ objective: 'do it', slot }), /metered/);
  const cloud = read('src/ui/desktop/cloud.js');
  assert.match(cloud, /mission-objective'\); if \(objective\) objective\.addEventListener\('input', runWarn\)/);
  assert.match(cloud, /function runWarn\(\)[\s\S]*missionHint\(/);
});

test('#2 INSTALLED hides roster records whose artifact is not on disk and counts them', () => {
  const { list, absent } = installedTiers([
    { id: 'cipher', present: true },
    { id: 'lfm25-2.6b-uncensored-q8', present: false },
    { id: 'legacy-no-field' },
    null,
  ]);
  assert.deepEqual(list.map((t) => t.id), ['cipher', 'legacy-no-field']);
  assert.equal(absent, 2, 'present:false and a null record are not installed');
  assert.deepEqual(installedTiers(undefined), { list: [], absent: 0 });
  const settings = read('src/ui/desktop/settings.js');
  assert.match(settings, /installedTiers\(m\.tiers\)/);
  assert.match(settings, /roster record\(s\) not on disk hidden/);
});

test('#7 the face OPERATOR pill is a real control that answers a click', () => {
  const html = read('src/ui/desktop/index.html');
  assert.match(html, /<button[^>]*id="cc-operator"[^>]*>OPERATOR<\/button>/);
  assert.equal((html.match(/id="cc-operator"/g) || []).length, 1);
  const cc = read('src/ui/desktop/command-centre.js');
  assert.match(cc, /addEventListener\('click', operatorClick\)/);
  assert.match(cc, /NOTHING WAITING/);
  assert.match(cc, /APPROVAL WAITING/);
  assert.match(read('src/ui/desktop/design-instrument.css'), /\.op-btn:hover/);
});

test('#4/#5 regressions: capture state is cleared after a capture; a cancelled close is not ERROR', () => {
  const audio = read('src/capabilities/audio.mjs');
  assert.match(audio, /if \(!keepActive && active && active\.child === child\) active = null;/);
  assert.match(audio, /captureToWav\(\{ device: selected, duration_s: seconds, outFile: wav, keepActive: true \}\)/);
  const app = read('src/ui/desktop/app.js');
  assert.match(app, /function closedTurnState\(body\)/);
  assert.match(app, /setState\(closedTurnState\(body\)\)/);
  assert.match(app, /state\.turn\.outcome === 'fault' && !cancelled \? 'error' : 'idle'/);
});
