// DESKTOP MODEL LINEUP - the reading of /api/models and its wiring.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { lineupModel } from '../src/ui/desktop/lineup.js';

const tier = (over = {}) => ({
  id: 'cipher', label: 'Cipher', active: false, ready: true,
  verification: 'MEASURED', identity_state: 'PRESENT_IDENTITY_UNVERIFIED', ...over,
});

test('an unreadable lineup route is named, never an empty lineup', () => {
  const m = lineupModel({ ok: false, status: 500, body: null });
  assert.equal(m.readable, false);
  assert.match(m.note, /\/api\/models/);
  assert.equal(m.rows.length, 0);
});

test('the lineup rows are the roster tiers with honest states and swap only on READY non-active tiers', () => {
  const m = lineupModel({
    ok: true,
    body: {
      active_tier: 'cipher',
      tiers: [
        tier({ active: true }),
        tier({ id: 'gemma4-12b-hauhaucs', label: 'Cipher Deep (Gemma 12B HauhauCS)', verification: 'UNVERIFIED' }),
        tier({ id: 'cipher-forge', label: 'Cipher Forge', ready: false, identity_state: 'MODEL_FILE_MISSING', verification: 'MEASURED' }),
      ],
      considered: [{ id: 'qwen4-35b-a3b' }, { id: 'gemma4-26b-a4b' }],
    },
  });
  assert.equal(m.readable, true);
  assert.equal(m.rows.length, 3);
  assert.equal(m.rows[0].state, 'ACTIVE');
  assert.equal(m.rows[0].can_swap, false);
  assert.equal(m.rows[1].can_swap, true);
  assert.match(m.rows[1].state, /READY - UNVERIFIED/);
  assert.equal(m.rows[2].can_swap, false);
  assert.match(m.rows[2].state, /NOT READY - MODEL_FILE_MISSING/);
  assert.match(m.note, /2 of 3 tier\(s\) ready/);
  assert.match(m.note, /2 considered/);
});

test('the composer reads /api/models and /api/cloud/state and the MODEL menu swaps with CSRF', () => {
  const cc = fs.readFileSync(new URL('../src/ui/desktop/command-centre.js', import.meta.url), 'utf8');
  const html = fs.readFileSync(new URL('../src/ui/desktop/index.html', import.meta.url), 'utf8');
  assert.doesNotMatch(html, /id="cc-lineup"/);
  assert.match(html, /id="cc-model-btn"/);
  assert.match(html, /id="cc-model-menu"/);
  assert.match(html, /id="cc-model-local"/);
  assert.match(html, /id="cc-model-cloud"/);
  assert.match(html, /LOCAL MODELS/);
  assert.match(html, /CLOUD MODELS/);
  assert.match(cc, /readJson\('\/api\/models'\)/);
  assert.match(cc, /readJson\('\/api\/cloud\/state'\)/);
  assert.match(cc, /fetch\('\/api\/models\/swap', \{ method: 'POST', headers, body: JSON\.stringify\(\{ tier_id: tierId \}\) \}\)/);
  assert.match(cc, /paintLineup\(lineup\)/);
  assert.match(html, /id="cc-model-ondisk"/);
  assert.match(cc, /paintOnDisk\(model\.onDisk/);
});

test('the MODEL menu opens UPWARD from the composer: a menu anchored below the last row lands off-screen', () => {
  // Measured 2026-12-21 in the served face at 1440x900 (the desktop window
  // client size): top-anchored menu had rect top 859 -> bottom 1417 and was
  // invisible. The anchor is bottom:calc(100% + ...) with top:auto.
  const css = fs.readFileSync(new URL('../src/ui/desktop/design-instrument.css', import.meta.url), 'utf8');
  const rule = /\.cc-model-menu\{[^}]*\}/.exec(css);
  assert.ok(rule, 'a .cc-model-menu rule exists');
  assert.match(rule[0], /bottom:calc\(100% \+ 6px\)/);
  assert.match(rule[0], /top:auto/);
  assert.doesNotMatch(rule[0], /top:calc\(100% \+ 6px\)/);
  // Cloud rows truncate long ids, so each row carries the full id as its title.
  const cc = fs.readFileSync(new URL('../src/ui/desktop/command-centre.js', import.meta.url), 'utf8');
  assert.match(cc, /li\.title = String\(id\) \+ ' - ' \+ provider/);
});

test('the on-disk group lists ONLY considered records the daemon reports present, read-only with a synopsis, never a swap target', () => {
  const m = lineupModel({
    ok: true,
    body: {
      active_tier: 'cipher-omni',
      tiers: [tier({ id: 'cipher', label: 'Gemma 4 E4B Heretic', best_for: 'resident', params_label: 'E4B', quant: 'Q4_K_M' }), tier({ id: 'cipher-omni', label: 'LFM3-Omni 2B', best_for: 'eyes and ears', active: true })],
      considered: [
        { id: 'nemotron-3.5-bolt-e4b', label: 'NVIDIA Nemotron 3.5 Bolt E4B', best_for: 'NPC and persona seat', arch: 'gemma4', present: true },
        { id: 'cipher-forge', label: 'Qwen 3.5 4B', best_for: 'deleted', arch: 'qwen35', present: false },
        { id: 'z-image-turbo', label: 'Z-Image Turbo', best_for: 'graphics', arch: 'diffusion-z-image' },
      ],
    },
  });
  assert.equal(m.rows.length, 2);
  assert.equal(m.rows[0].best_for, 'resident');
  assert.deepEqual(m.onDisk.map((r) => r.id), ['nemotron-3.5-bolt-e4b']);
  assert.equal(m.onDisk[0].best_for, 'NPC and persona seat');
  assert.equal('can_swap' in m.onDisk[0], false, 'on-disk rows are never swap targets');
});

