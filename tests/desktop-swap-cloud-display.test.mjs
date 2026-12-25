// DESKTOP: the selected cloud model reads as the active model, a swap shows a
// progress bar, and the THINKING summary block is wired to the declared channel.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (p) => fs.readFileSync(new URL('../src/ui/desktop/' + p, import.meta.url), 'utf8');

test('a swap shows a progress bar that is driven until the engine reports READY', () => {
  const html = read('index.html');
  const css = read('design-instrument.css');
  const cc = read('command-centre.js');
  assert.match(html, /id="cc-swap"/);
  assert.match(html, /id="cc-swap-label"/);
  assert.match(html, /class="swap-fill"/);
  assert.match(css, /\.swap-fill\{[^}]*animation:swap-slide/);
  assert.match(cc, /function paintSwap\(\)/);
  assert.match(cc, /state\.swap = sw/);
  assert.match(cc, /watchSwap\(sw\)/);
  assert.match(cc, /engine READY after/);
  assert.match(cc, /seam\.refreshEngineCard/);
  assert.ok(cc.includes('paintSwap();'), 'paintPulse calls paintSwap so the bar ticks');
});

test('a selected cloud model is painted as the active model in every readout', () => {
  const cc = read('command-centre.js');
  const app = read('app.js');
  assert.match(cc, /selected - plain messages go to the cloud\. Local engine:/);
  assert.match(cc, /text\('cc-pulse-big', 'CLOUD'\)/);
  assert.match(cc, /SELECTED MODEL/);
  assert.match(cc, /seam\.model = shownModel/);
  assert.match(cc, /seam\.repaintCard/);
  assert.match(app, /cloud model selected - local engine:/);
  assert.match(app, /seam\.repaintCard/);
  assert.match(app, /seam\.refreshEngineCard = refreshEngine/);
});

test('the face names the build it serves and the public repo', () => {
  const html = read('index.html');
  const cc = read('command-centre.js');
  assert.match(html, /id="cc-foot-build"/);
  // Plain text, not an anchor: the face link law allows only same-origin anchors.
  assert.match(html, /<span class="foot-repo">github\.com\/AnonymousNomad\/cipher-platform<\/span>/);
  assert.match(cc, /'BUILD ' \+ String\(status\.body\.version/);
});

test('the THINKING PROCESS card is blue with pale blue writing, appears when a prompt is sent and reads the summary channel', () => {
  const html = read('index.html');
  const app = read('app.js');
  const css = read('design-instrument.css');
  assert.match(html, /<details class="think" id="think-block" hidden>/);
  assert.match(html, /class="think-title">THINKING PROCESS</);
  assert.match(html, /id="think-flow"/);
  // blue card, pale blue writing - visibly different from the reply (the purple card retired)
  assert.match(css, /\.think\{[^}]*border:1px solid var\(--blue\)/);
  assert.match(css, /\.think-text\{[^}]*color:var\(--blue-soft\)/);
  assert.match(css, /\.think-flow\{[^}]*color:var\(--blue\)/);
  assert.match(app, /model\.reasoning_summary\.delta/);
  assert.match(app, /function beginReasoning\(\)/);
  assert.match(app, /thinking process/i);
  assert.match(app, /function finishReasoning\(\)/);
  assert.match(app, /beginReasoning\(\);/);
});
