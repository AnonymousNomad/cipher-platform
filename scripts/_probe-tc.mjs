import fs from 'node:fs';
const t = fs.readFileSync('E:/pc-manager/src/task-context.mjs', 'utf8');
const i = t.indexOf("    class: 'web',");
console.log('webAt', i);
console.log(JSON.stringify(t.slice(i - 6, i + 190)));
const cand = "  {\n    class: 'web',\n    re: /\\b(web|website|internet|url|browser|online|search (?:the )?web|google|fetch this page)\\b/i,\n  },\n  {\n    class: 'research',";
console.log('cand includes', t.includes(cand));
console.log('candJSON', JSON.stringify(cand));
