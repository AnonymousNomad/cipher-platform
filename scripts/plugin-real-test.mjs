import { pluginManager } from "../src/plugins/manager.mjs";
const mgr = pluginManager();
await mgr.load();
for (const id of ["git-review", "markdown-preview"]) await mgr.setTrust(id, true);
await mgr.load();

console.log("=== git-review against a REAL project ===");
try {
  const r = await mgr.execute("git-review", { max_files: 50 }, { workspace: "E:/black-vector" });
  console.log("  ok          :", r.ok);
  console.log("  repo root   :", r.repository_root);
  console.log("  branch      :", r.branch);
  console.log("  dirty       :", r.dirty);
  console.log("  files       :", (r.files || []).length);
  for (const f of (r.files || []).slice(0, 6)) console.log("     ", f.status, f.path);
  console.log("  diff stat   :", String(r.diff_stat || "").split("\n").slice(0, 4).join(" | "));
  console.log("  recent      :", (r.recent_commits || []).slice(0, 2).join(" | "));
} catch (e) { console.log("  FAILED:", String(e?.message || e)); }

console.log("\n=== markdown-preview on a REAL document ===");
try {
  const r = await mgr.execute("markdown-preview", { file: "README.md" }, { workspace: "E:/pc-manager" });
  console.log("  ok          :", r.ok);
  console.log("  file        :", r.file);
  console.log("  bytes       :", r.bytes);
  console.log("  headings    :", (r.headings || []).length);
  for (const h of (r.headings || []).slice(0, 5)) console.log("     ", "#".repeat(h.level), h.text);
  console.log("  html head   :", String(r.html || "").slice(0, 160));
} catch (e) { console.log("  FAILED:", String(e?.message || e)); }

console.log("\n=== a plugin may NOT be pointed outside the roots ===");
try {
  await mgr.execute("markdown-preview", { file: "hosts" }, { workspace: "C:/Windows/System32/drivers/etc" });
  console.log("  IT RAN - that is a security failure");
} catch (e) { console.log("  REFUSED:", String(e?.message || e)); }
