// THE TURN STRIP: the composer footer shows the live or last turn's TTFT,
// tok/s (with its measured source) and tokens; absent numbers say NOT MEASURED.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const REPO = path.resolve(import.meta.dirname, '..');
const read = (p) => fs.readFileSync(path.join(REPO, p), 'utf8');

test('index.html carries the turn strip under the composer form', () => {
  const html = read('src/ui/desktop/index.html');
  const formEnd = html.indexOf('id="chat-form"');
  const strip = html.indexOf('id="cc-turn-strip"');
  assert.ok(formEnd > 0 && strip > formEnd, 'the strip sits after the composer form');
  assert.match(html.slice(strip - 40, strip + 160), /class="turn-strip" id="cc-turn-strip"/);
  assert.match(html, /TTFT NOT MEASURED/);
});

test('paintEngine paints the strip from /api/turn with honest NOT MEASURED fallbacks', () => {
  const cc = read('src/ui/desktop/command-centre.js');
  assert.match(cc, /function paintTurnStrip\(turn\) \{/);
  assert.match(cc, /paintTurnStrip\(turn\);/);
  const body = cc.slice(cc.indexOf('function paintTurnStrip(turn)'), cc.indexOf('async function readJson'));
  assert.match(body, /parts\.push\('TTFT ' \+ \(ttft \|\| 'NOT MEASURED'\)\)/);
  assert.match(body, /parts\.push\(tps \|\| 'TOK\/S NOT MEASURED'\)/);
  assert.match(body, /parts\.push\(tokens \|\| 'TOKENS NOT MEASURED'\)/);
  assert.match(body, /tps_source \? ' \(' \+ t\.tps_source \+ '\)' : ''/);
  assert.match(body, /strip\.classList\.toggle\('live', live\)/);
  const css = read('src/ui/desktop/design-instrument.css');
  assert.match(css, /\.turn-strip\{margin:6px 0 0;font-family:var\(--mono\);font-size:10px/);
  assert.match(css, /\.turn-strip\.live\{color:var\(--cyan\)\}/);
});
