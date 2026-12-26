const fs = require('node:fs');
const p = 'E:/pc-manager/src/cloud/transport.mjs';
let s = fs.readFileSync(p, 'utf8');
const a = "    const req = lib.request(target, { method: init.method || 'GET', headers }, (res) => {";
const b = "    // FRESH CONNECTION PER REQUEST (agent: false). MEASURED 2026-12-23: on this\n    // machine the default global keep-alive agent reused a pooled socket that\n    // NVIDIA's endpoint reset after ~39 s (read ECONNRESET, 0 tokens, for\n    // qwen/qwen4-35b-a3b and nemotron-3.5-bolt-e4b alike); the same request\n    // with agent:false answered HTTP 200. A long thinking call must not ride a\n    // socket the server may recycle mid-response.\n    const req = lib.request(target, { method: init.method || 'GET', headers, agent: false }, (res) => {";
if (!s.includes(a)) { console.log('anchor missing'); process.exit(1); }
if (!s.includes('agent: false')) { s = s.replace(a, b); fs.writeFileSync(p, s); console.log('transport patched agent:false'); } else console.log('already patched');
