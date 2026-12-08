// Append the capture readings and the measured drift table to the phase 7 evidence.
import fs from 'node:fs';

const dir = 'E:/cipher-platform/evidence/';
const render = JSON.parse(fs.readFileSync(dir + 'phase-07-face-1440x900.render.json', 'utf8'));
const drift = JSON.parse(fs.readFileSync(dir + 'phase-07-face-1440x900.drift.json', 'utf8'));
const rows = drift.drift || [];
const text = (render.measured && render.measured.__text) || {};
const lines = [];
lines.push('');
lines.push('## The capture after the fix');
lines.push('');
lines.push('Readings the page showed at capture: chip `' + text.chip + '` - pulse `' + text.pulse + '` - model `' + text.model + '` - build `' + text.detail + '` - "' + text.line + '" - CPU `' + text.cpu + '` - memory `' + text.memory + '` records - events `' + text.events + '` - authority `' + text.waiting + '`.');
lines.push('');
lines.push('Engine at capture: `' + JSON.stringify(render.engine) + '`. The capture waited ' + render.settle_ms + ' ms for the metrics cell to leave its initial state.');
lines.push('');
lines.push('| region | rectangle (x, y, w, h) | render mean RGB | reference mean RGB | delta | render luminance spread | reference luminance spread |');
lines.push('|---|---|---|---|---|---|---|');
for (const row of rows) {
  lines.push('| ' + row.region + ' | ' + [row.rect.x, row.rect.y, row.rect.w, row.rect.h].join(', ') + ' | ' + row.render_mean_rgb.join(', ') + ' | ' + row.reference_mean_rgb.join(', ') + ' | ' + row.delta_rgb + ' | ' + row.render_lum_sd + ' | ' + row.reference_lum_sd + ' |');
}
lines.push('');
lines.push('Images: render ' + drift.images.render.width + 'x' + drift.images.render.height + ', reference ' + drift.images.reference.width + 'x' + drift.images.reference.height + '.');
fs.appendFileSync(dir + 'phase-07-face.md', lines.join('\n') + '\n', 'utf8');
console.log('appended ' + rows.length + ' drift rows; cpu=' + text.cpu);
