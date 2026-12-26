
const fs = require('fs');
const p = 'E:/pc-manager/src/assets3d/routes.mjs';
let s = fs.readFileSync(p, 'utf8');
const anchor = "  if (!exists(path.join(cfg.weights, 'config.yaml'))) return { ok: false, error: 'WEIGHTS_MISSING', detail: cfg.weights };";
const want = anchor + "\n  if (!exists(cfg.python)) return { ok: false, error: 'PYTHON_MISSING', detail: cfg.python };";
if (!s.includes("if (!exists(cfg.python)) return { ok: false, error: 'PYTHON_MISSING'")) {
  if (!s.includes(anchor)) { console.log('anchor missing'); process.exit(1); }
  s = s.replace(anchor, want);
  fs.writeFileSync(p, s);
  console.log('patched');
} else console.log('already present');
