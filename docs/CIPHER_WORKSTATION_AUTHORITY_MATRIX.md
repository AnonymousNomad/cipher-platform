# Cipher Workstation — Authority Matrix

**Status:** contract (V0 build follows) · **Owner:** `E:\pc-manager`
**Implementation:** `src/authority.mjs` — **VERIFIED 12/12** (`auth-test.mjs`)
**Companion:** `docs/CIPHER_WORKSTATION_ARCHITECTURE.md`

**Do NOT invent a parallel permission engine.** This matrix maps the directive's tiers onto
the **existing, verified** Authority semantics. Authority is the single gate between intent
and effect, and it is already wired into `invoke()` (`src/workstation/index.mjs:101`).

---

## 1. Existing semantics (verified in code)

`src/authority.mjs`:

- `POLICY` — class `0` = read (`require:'none'`), class `1` = action (`require:'grant'`),
  class `2` = destructive (`require:'explicit'`).
- `DESTRUCTIVE` set — `adb_reboot`, `adb_uninstall` are class 2 regardless of registry class
  (`authority.mjs:30`).
- `classify(name, registryClass)` — destructive-by-name wins, else registry class, else 1.
- `grant(name,{scope})` / `revoke(name,scope)` — standing grants persisted to
  `state/authority.json`; every decision appended to `state/evidence/authority.jsonl`.
- `decide(name,{registryClass,approval,actor})` — `approval:true` = explicit per-call;
  class-1 with a stored grant = `standing_grant`.
- Wired: `invoke()` passes `{registryClass: cap.class, approval}` and blocks when not allowed
  (`AUTHORITY_REQUIRED`).

**Two laws (CIPHER-ARCHITECTURE §12):** (1) memory ≠ authorization; (2) destructive/organizing
actions need stronger authority than reads.

---

## 2. Directive tier → existing class mapping

| Directive tier | Existing class | `require` | Examples |
|---|---|---|---|
| **LOW FRICTION** — inspect machine/process/Git, read authorized project files, previously approved read-only diagnostics | **0** | `none` | `device_state`, `git.status/diff/log`, `process.inspect`, `fs.read/search`, `engine.inspect`, `adb_status/devices/logcat/package_info/storage`, `browser_fetch/links` |
| **GOVERNED EXECUTION** — modify files, compile/build, run tests, start owned processes, install APKs, network access, use credential refs | **1** (grant) | per-call approval **or** standing grant | `workspace_write`, `doc_create`, `terminal.execute`, `build.execute`, `test.execute`, `process.start/stop`, `git.commit`, `adb_install_apk/push/pull/open_activity`, `camera_snapshot`, `voice_speak` |
| **HIGH AUTHORITY** — Git push, software install, system config, destructive filesystem ops, killing non-owned processes, credential/account actions, externally consequential actions | **2** (explicit) | **explicit, non-standing** each time | `git.push`, `process.stop(non-owned)`, `adb_reboot`, `adb_uninstall`, software install, system config, credential/account actions |

---

## 3. Hard rules

1. **Inference ≠ permission.** `engine.inspect` success or a `worker.delegate` result grants
   **no** effect right. The effects boundary is separate.
2. **Memory ≠ authorization.** A stored memory (or a restored mission state saying "I had
   permission") never grants current permission.
3. **Class-2 cannot be satisfied by a standing grant.** `require:'explicit'` demands a
   per-call `approval:true`; a stored grant does not bypass it. (Verified: `decide()` only
   honors standing grants when `policy.require === 'grant'`.)
4. **No standing-grant bypass for destructive ops.** Even if a grant exists, class-2 still
   requires explicit approval.
5. **Worker-originated mutations are re-gated.** A patch returned by a worker is *data* until
   Cipher submits it through Authority and Verification.
6. **Every decision is audited** to `state/evidence/authority.jsonl`.
7. **Denied stays denied.** A denied request is not auto-retried; it requires a new explicit
   operator decision.

---

## 4. Destructive-capability list (extend carefully)

Current `DESTRUCTIVE = { adb_reboot, adb_uninstall }`. V0 additions to consider (each must be
an **explicit** class-2 by-name entry, not a blanket category):

`fs.delete` (recursive), `process.stop` on a non-owned pid, `git.push`, `software.install`,
`system.config.write`, `credential.use`.

Additions are made one-by-one with a test, never by broadening a category.

---

## 5. Admission (distinct from Authority)

- **Authority** = "is Cipher *allowed*?"
- **Admission** = "can the *resource* support it?" (local organ/VRAM gate in
  `src/engine/admission.mjs`; Covert Engine's own admission governs inference).

Both must pass for a resource-bound effect. Authority never implies admission, and admission
never implies authority.
