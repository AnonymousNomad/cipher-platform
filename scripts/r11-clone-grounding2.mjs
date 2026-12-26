import fs from 'node:fs';
const src = fs.readFileSync('E:/cipher-platform/scripts/r11-b1-grounding-live.mjs', 'utf8').replaceAll('B1-grounded-20261218.json', 'B1-grounded2-20261218.json');
fs.writeFileSync('E:/cipher-platform/scripts/r11-b1-grounding2-live.mjs', src, 'utf8');
const w = fs.readFileSync('E:/cipher-platform/scripts/r11-b1-grounding-wait.mjs', 'utf8').replaceAll('B1-grounded-20261218.json', 'B1-grounded2-20261218.json');
fs.writeFileSync('E:/cipher-platform/scripts/r11-b1-grounding2-wait.mjs', w, 'utf8');
console.log('cloned');
