const fs = require('node:fs');
const p = 'E:/pc-manager/README.md';
let s = fs.readFileSync(p, 'utf8');
const a = "`cipher.exe` still reaches EFS. Tests: `tests/terminal-client.test.mjs`.";
const b = "`cipher.exe` still reaches EFS. Tests: `tests/terminal-client.test.mjs`.\n\n`/model` targets both kinds of brain: a local tier id (e.g. `/model cipher-omni`) swaps the Covert Engine, \nand a cloud target (e.g. `/model cloud:nvidia:qwen/qwen4-35b-a3b`) routes plain messages to \n`POST /api/cloud/mission` for that provider + model until you switch back with a local tier id. \n`/model cloud:<provider>` lists the discovered catalogue, `/model cloud` lists every provider's. \nThe choice persists in `CipherHome/state/tui-selection.json`, so `-p` one-shots follow it. A cloud \nrefusal (NOT_A_MODEL_RESULT, transport error) is printed as a failure, never as an empty answer. \nTests: `tests/terminal-cloud-selection.test.mjs`.";
if (!s.includes(a)) { console.log('anchor missing'); process.exit(1); }
if (!s.includes('cloud:nvidia:qwen/qwen4-35b-a3b')) { s = s.replace(a, b); fs.writeFileSync(p, s); console.log('README cloud selection noted'); } else console.log('already noted');
