import { exportBuild } from "../src/workstation/caps/godot.mjs";
const r = await exportBuild({
  project: "E:/black-vector/game",
  preset: "Android Direct",
  output: "builds/BLACK_VECTOR_CIPHER.apk",
  mode: "debug",
  approval: true,
  timeoutMs: 25 * 60 * 1000,
});
console.log(JSON.stringify({
  ok: r.ok, artifact: r.artifact, bytes: r.bytes, sha256: r.sha256,
  elapsed_ms: r.elapsed_ms, code: r.code,
  error: String(r.error || "").slice(-1200),
}, null, 2));
