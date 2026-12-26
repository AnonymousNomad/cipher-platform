// THE HEADER HEARTBEAT: the EKG strip lives in the top-right bar, always in
// view, painted from the same pulse truth layer and activity colours.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const REPO = path.resolve(import.meta.dirname, '..');
const read = (p) => fs.readFileSync(path.join(REPO, p), 'utf8');

test('index.html mounts the compact heartbeat in the top-right bar', () => {
  const html = read('src/ui/desktop/index.html');
  const top = html.slice(html.indexOf('class="top-right"'), html.indexOf('class="sub"'));
  assert.match(top, /id="cc-hb-svg"[^>]*data-activity="idle"/);
  assert.match(top, /<polyline id="cc-hb" points="0,34 300,34"\/>/);
  assert.match(top, /id="cc-hb-word">IDLE</);
  assert.ok(top.indexOf('cc-hb-svg') < top.indexOf('id="eng"'), 'the heartbeat sits before the engine chip in the top-right');
});

test('paintPulse paints the header heartbeat from the same view as the card strip', () => {
  const cc = read('src/ui/desktop/command-centre.js');
  const start = cc.indexOf('function paintPulse()');
  const end = cc.indexOf('async function readJson');
  const body = cc.slice(start, end);
  assert.match(body, /const svgTop = \$\(\'cc-hb-svg\'\);/);
  assert.match(body, /svgTop\.setAttribute\('data-activity', view\.activity\)/);
  assert.match(body, /lineTop\.setAttribute\('points', view\.points\)/);
  assert.match(body, /text\('cc-hb-word', String\(view\.activity \|\| 'idle'\)\.toUpperCase\(\)\)/);
  assert.equal((body.match(/pulse\.step\(\)/g) || []).length, 1, 'the pulse is stepped ONCE per paint and both strips read that view');
});

test('the header heartbeat reuses the activity colour rules and stays compact', () => {
  const css = read('src/ui/desktop/design-instrument.css');
  assert.match(css, /\.ecg-top\{width:92px;height:22px;margin:0;background:transparent;border:0;border-radius:0;flex:none\}/);
  // every activity colour rule targets .ecg[data-activity=...] so the header strip
  // (class "ecg ecg-top") is coloured by the same semantics.
  for (const a of ['idle', 'working', 'replying', 'tool', 'searching', 'debugging', 'error']) {
    assert.match(css, new RegExp('\\.ecg\\[data-activity="' + a + '"\\] polyline\\{'));
  }
  assert.match(css, /\.hb\{padding:3px 8px;gap:7px\}/);
});
