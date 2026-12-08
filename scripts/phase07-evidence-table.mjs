// Append the measured drift table to the phase 7 evidence, from the two receipts.
import fs from 'node:fs';

const dir = 'E:/cipher-platform/evidence/';
const render = JSON.parse(fs.readFileSync(dir + 'phase-07-face-1440x900.render.json', 'utf8'));
const drift = JSON.parse(fs.readFileSync(dir + 'phase-07-face-1440x900.drift.json', 'utf8'));
const rows = drift.drift || [];
const lines = [];
lines.push('');
lines.push('| region | rectangle (x, y, w, h) | render mean RGB | reference mean RGB | delta | render luminance spread | reference luminance spread |');
lines.push('|---|---|---|---|---|---|---|');
for (const row of rows) {
  lines.push('| ' + row.region + ' | ' + [row.rect.x, row.rect.y, row.rect.w, row.rect.h].join(', ') + ' | ' + row.render_mean_rgb.join(', ') + ' | ' + row.reference_mean_rgb.join(', ') + ' | ' + row.delta_rgb + ' | ' + row.render_lum_sd + ' | ' + row.reference_lum_sd + ' |');
}
lines.push('');
lines.push('Images: render ' + drift.images.render.width + 'x' + drift.images.render.height + ', reference ' + drift.images.reference.width + 'x' + drift.images.reference.height + '.');
lines.push('Engine at capture: ' + JSON.stringify(render.engine) + '. Settle wait ' + render.settle_ms + ' ms.');
fs.appendFileSync(dir + 'phase-07-face.md', lines.join('\n') + '\n', 'utf8');
console.log('appended ' + rows.length + ' rows');
