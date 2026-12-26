import fs from 'node:fs';
for (const [src, dst] of [['r11-b1-grounding-live.mjs','r11-b1-grounding3-live.mjs'], ['r11-b1-grounding-wait.mjs','r11-b1-grounding3-wait.mjs']]) {
  const t = fs.readFileSync('E:/cipher-platform/scripts/' + src, 'utf8').replaceAll('B1-grounded-20261218.json', 'B1-grounded3-20261218.json');
  fs.writeFileSync('E:/cipher-platform/scripts/' + dst, t, 'utf8');
}
console.log('cloned3');