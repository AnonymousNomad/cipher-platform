import fs from "node:fs";
import path from "node:path";
const { runClawTask } = await import("file:///E:/pc-manager/src/delegation/claw-adapter.mjs");
const WORK = path.join("E:\\CipherHome\\state", "claw-diag-" + Date.now());
fs.mkdirSync(path.join(WORK, "src"), { recursive: true });
fs.mkdirSync(path.join(WORK, "test"), { recursive: true });
fs.writeFileSync(path.join(WORK, "package.json"), JSON.stringify({ name: "d", version: "1.0.0", scripts: { test: "node --test \"test/**/*.test.js\"" } }));
fs.writeFileSync(path.join(WORK, "src", "parse.js"), "module.exports = { parseAmount: () => { throw new Error('not implemented'); } };\n");
fs.writeFileSync(path.join(WORK, "test", "parse.test.js"), "const t=require('node:test');const a=require('node:assert/strict');const {parseAmount}=require('../src/parse.js');\nt('plain',()=>{a.equal(parseAmount('12'),12)});\n");
const out = await runClawTask({
  objective: "Implement parseAmount in src/parse.js so the test passes.",
  workspace: WORK, acceptance: ["test passes"], maxSteps: 6, maxToolCalls: 10,
});
console.log("=== TRACE ===");
for (const t of out.trace) console.log(JSON.stringify(t));
console.log("=== stopReason:", out.stopReason, "verdict:", out.verdict, "ok:", out.ok);
