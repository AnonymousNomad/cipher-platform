const fs = require('node:fs');
const p = 'E:/pc-manager/src/tui/commands.mjs';
let s = fs.readFileSync(p, 'utf8');
const a = "{ name: 'model', group: 'model', args: '<tier-id>', summary: 'swap the live model to a ready tier' },";
const b = "{ name: 'model', group: 'model', args: '<tier-id> | cloud:<provider>:<model>', summary: 'swap the live local tier, or select a cloud model for plain messages' },";
if (!s.includes(a)) { console.log('summary anchor missing'); process.exit(1); }
s = s.replace(a, b);
const a2 = "noteLine(mode, (m.considered ? m.considered.length : 0) + ' further models are on record but are not roster tiers. /models lists the swappable tiers.'),";
const b2 = "noteLine(mode, (m.considered ? m.considered.length : 0) + ' further models are on record but are not roster tiers. /models lists the swappable tiers; /model cloud:<provider> lists cloud models.'),";
if (s.includes(a2)) s = s.replace(a2, b2);
fs.writeFileSync(p, s);
console.log('usage text updated');
