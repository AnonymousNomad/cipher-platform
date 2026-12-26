
const fs = require('fs');
const p = 'E:/pc-manager/src/assets3d/routes.mjs';
let s = fs.readFileSync(p, 'utf8');
const anchor = "  if (!exists(path.join(cfg.weights, 'config.yaml'))) return { ok: false, error: 'WEIGHTS_MISSING', detail: cfg.weights };";
if (!s.includes(anchor)) { console.log('anchor missing'); process.exit(1); }
if (!s.includes('PYTHON_MISSING')) {
  const add = anchor + "\n  if (!exists(cfg.python)) return { ok: false, error: 'PYTHON_MISSING', detail: cfg.python };";
  s = s.replace(anchor, add);
  fs.writeFileSync(p, s);
  console.log('patched PYTHON_MISSING');
} else console.log('already');
