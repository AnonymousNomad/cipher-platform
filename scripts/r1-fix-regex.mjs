import fs from 'node:fs';
const p = 'E:/pc-manager/src/harness/subagent-runner.mjs';
let s = fs.readFileSync(p, 'utf8');
const clean = 'const UNPARSED_TOOL_CALL = /<\\|?\\/?tool_call\\|?>|\\bcall:[a-z_][a-z0-9_]*\\s*\\{/i;';
s = s.split(/\r?\n/).map((line) => (line.startsWith('const UNPARSED_TOOL_CALL') ? clean : line)).join('\n');
fs.writeFileSync(p, s, 'utf8');
console.log(s.split(/\r?\n/).find((l) => l.startsWith('const UNPARSED_TOOL_CALL')));
