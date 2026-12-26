import fs from 'node:fs';
const p = 'E:/cipher-platform/decisions/DECISION_LOG.md';
let text = fs.readFileSync(p, 'utf8');
const iD130 = text.indexOf('\n\n## D130 — ');
const iD131 = text.indexOf('\n\n## D131 — ');
const iD132 = text.indexOf('\n\n## D132 — ');
const i1 = text.indexOf('\n\n**Gate status (WITHDRAWN):**', iD132);
const i2 = text.indexOf('\n\n**What the original entry claimed (withdrawn) / does not claim.**', iD132);
console.log(JSON.stringify({ iD130, iD131, iD132, i1, i2, len: text.length, occurrencesWithdrawnGate: (text.match(/Gate status \(WITHDRAWN\)/g) || []).length, occurrencesOriginalClaim: (text.match(/What the original entry claimed \(withdrawn\)/g) || []).length }));
if (iD130 < 0 || iD131 < 0 || iD132 < 0 || i1 < 0 || i2 < 0 || i2 < i1) { console.log('ABORT: anchors not as expected'); process.exit(1); }
const orph1 = text.slice(i1, i2);
const orph2 = text.slice(i2);
let next = text.slice(0, i1).replace(/\s+$/, '') + '\n';
// put orph2 back to D129 (just before D130 heading)
const iD130b = next.indexOf('\n\n## D130 — ');
next = next.slice(0, iD130b) + orph2.replace(/\s+$/, '') + '\n' + next.slice(iD130b);
// put orph1 back to D130 (just before D131 heading)
const iD131b = next.indexOf('\n\n## D131 — ');
next = next.slice(0, iD131b) + orph1.replace(/\s+$/, '') + '\n' + next.slice(iD131b);
fs.writeFileSync(p, next, 'utf8');
console.log('REPAIRED');
