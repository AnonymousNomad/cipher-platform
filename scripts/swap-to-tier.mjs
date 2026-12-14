import fs from "node:fs";
const BASE = "http://127.0.0.1:8741";
const token = fs.readFileSync("E:/CipherHome/state/http-auth/operator.token", "utf8").trim();
const s = await fetch(BASE + "/api/session/start", { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: "{}" });
const cookie = (s.headers.getSetCookie?.() || []).map((c) => c.split(";")[0]).join("; ");
const { csrf } = await s.json();
const r = await fetch(BASE + "/api/models/swap", { method: "POST", headers: { Cookie: cookie, "X-Cipher-CSRF": csrf, "Content-Type": "application/json" }, body: JSON.stringify({ tier_id: process.argv[2] || "cipher-deep", actor: "certification" }) });
console.log("  swap ->", r.status, (await r.text()).slice(0, 280));
