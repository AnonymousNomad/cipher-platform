// THE BUILD ORB (operator 2026-12-25, v2): in BUILD mode the top-right heartbeat
// becomes a 3D translucent crystal ball — glass shell + wireframe globe grid
// spinning like a globe at the measured chunk rate, inner glow pulsing in the
// activity colour; TALK/PLAN keep the EKG strip.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const REPO = path.resolve(import.meta.dirname, '..');
const read = (p) => fs.readFileSync(path.join(REPO, p), 'utf8');

const { createPulse, orbSpinMs, SPIN_MIN_MS, SPIN_MAX_MS, SPIN_BASE_MS, PULSE } = await import('../src/ui/desktop/pulse.js');

test('orbSpinMs: measured chunk rate -> clamped spin period; no rate -> null (still)', () => {
  assert.equal(SPIN_MIN_MS, 500);
  assert.equal(SPIN_MAX_MS, 4000);
  assert.equal(SPIN_BASE_MS, 6000);
  assert.equal(orbSpinMs(0), null);
  assert.equal(orbSpinMs(null), null);
  assert.equal(orbSpinMs(undefined), null);
  assert.equal(orbSpinMs(1), 4000, 'slow stream clamps to the slowest spin');
  assert.equal(orbSpinMs(2), 3000);
  assert.equal(orbSpinMs(12), 500);
  assert.equal(orbSpinMs(100), 500, 'fast stream clamps to the fastest spin');
});

test('pulse.rate() is the measured chunk count in the last second', () => {
  let t = 100000;
  const pulse = createPulse({ now: () => t });
  pulse.onTurn({ state: 'open', phase: 'decode', activity: 'conversation' });
  pulse.noteDelta(); pulse.noteDelta(); pulse.noteDelta();
  assert.equal(pulse.rate(), 3);
  assert.equal(pulse.activity(), PULSE.REPLYING);
  t += 1500;
  assert.equal(pulse.rate(), 0, 'chunks older than a second are not a rate');
});

test('index.html mounts the crystal-globe SVG inside the top-right heartbeat chip', () => {
  const html = read('src/ui/desktop/index.html');
  const top = html.slice(html.indexOf('class="top-right"'), html.indexOf('class="sub"'));
  assert.match(top, /<span class="orb-hb" id="cc-orb" data-activity="idle" data-spin="off" aria-hidden="true"><svg class="orb-svg" viewBox="0 0 32 32"/);
  assert.match(top, /<radialGradient id="orb-glass"/);
  assert.match(top, /<circle class="orb-glow"/);
  assert.match(top, /<g class="orb-grid"/);
  assert.match(top, /class="orb-mer m1"/);
  assert.match(top, /class="orb-mer m2"/);
  assert.match(top, /class="orb-mer m3"/);
  assert.match(top, /class="orb-par"/);
  assert.match(top, /<circle class="orb-shell"/);
  assert.match(top, /<circle class="orb-spec"/);
  assert.ok(top.indexOf('id="cc-hb-svg"') < top.indexOf('id="cc-orb"'), 'the orb sits beside the EKG strip in the same chip');
});

test('the face switches the chip to mode-build, colours the orb by activity and spins at the measured rate', () => {
  const cc = read('src/ui/desktop/command-centre.js');
  assert.match(cc, /import \{ createPulse, flatPoints, staticBeatPoints, orbSpinMs, PULSE \} from '\.\/pulse\.js';/);
  assert.match(cc, /hbChip\.classList\.toggle\('mode-build', seam\.mode === 'build'\)/);
  assert.match(cc, /orb\.setAttribute\('data-activity', view\.activity\)/);
  assert.match(cc, /const upm = typeof pulse\.rate === 'function' \? orbSpinMs\(pulse\.rate\(\)\) : null;/);
  assert.match(cc, /orb\.setAttribute\('data-spin', 'on'\)/);
  assert.match(cc, /orb\.style\.setProperty\('--spin', spin \+ 'ms'\)/);
  assert.match(cc, /orb\.setAttribute\('data-spin', 'off'\)/);
  const app = read('src/ui/desktop/app.js');
  assert.match(app, /__cipherFace\.mode = mode/);
});

test('CSS: crystal globe (glass shell, wireframe grid, spinning meridians, pulsing glow) in the activity colours', () => {
  const css = read('src/ui/desktop/design-instrument.css');
  assert.match(css, /\.orb-hb\{--orb:var\(--dim\);display:none;width:22px;height:22px;flex:none;position:relative;filter:drop-shadow\(0 0 4px color-mix\(in srgb, var\(--orb\) 60%, transparent\)\)\}/);
  assert.match(css, /\.orb-grid\{fill:none;stroke:var\(--orb\);stroke-width:\.7;opacity:\.55\}/);
  assert.match(css, /\.orb-shell\{fill:url\(#orb-glass\);stroke:color-mix\(in srgb, var\(--orb\) 70%, white 30%\);stroke-opacity:\.55;stroke-width:\.9\}/);
  assert.match(css, /\.orb-spec\{fill:#ffffff;opacity:\.5;filter:blur\(\.6px\)\}/);
  assert.match(css, /\.orb-hb\[data-spin="on"\] \.orb-mer\{animation:orb-globe var\(--spin,2600ms\) linear infinite\}/);
  assert.match(css, /\.orb-hb\[data-spin="on"\] \.orb-mer\.m2\{animation-delay:calc\(var\(--spin,2600ms\) \* -0\.33\)\}/);
  assert.match(css, /\.orb-hb\[data-spin="on"\] \.orb-mer\.m3\{animation-delay:calc\(var\(--spin,2600ms\) \* -0\.66\)\}/);
  assert.match(css, /\.orb-hb\[data-spin="on"\] \.orb-glow\{animation:orb-pulse 1\.5s ease-in-out infinite\}/);
  assert.match(css, /@keyframes orb-globe\{0%\{transform:scaleX\(1\)\}50%\{transform:scaleX\(0\)\}100%\{transform:scaleX\(1\)\}\}/);
  assert.match(css, /@keyframes orb-pulse\{0%,100%\{opacity:\.2\}50%\{opacity:\.55\}\}/);
  for (const [a, token] of [['idle', '--dim'], ['working', '--cyan'], ['replying', '--violet'], ['tool', '--copper'], ['searching', '--mint'], ['debugging', '--warn'], ['error', '--bad']]) {
    assert.match(css, new RegExp('\\.orb-hb\\[data-activity="' + a + '"\\]\\{--orb:var\\(' + token + '\\)\\}'), a);
  }
  assert.match(css, /\.hb\.mode-build \.ecg-top\{display:none\}/);
  assert.match(css, /\.hb\.mode-build \.orb-hb\{display:inline-block\}/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)\{\.orb-hb\[data-spin="on"\] \.orb-mer,\.orb-hb\[data-spin="on"\] \.orb-glow\{animation:none\}\}/);
});
