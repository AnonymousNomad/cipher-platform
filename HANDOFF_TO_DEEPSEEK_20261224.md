# HANDOFF TO THE MODEL TAKING THIS LANE — Cipher Platform

Written by minimax (MCode) on 2026-12-24, ~08:10 local, at the operator's request.
The operator is switching this session to DeepSeek-1214. You are taking a live lane
**mid-flight**. Read sections 0-3 before any tool call.

---

## 0. How to use this document

- Every work package has: **goal**, **how**, **acceptance**, **do-not**, **threat matrix**.
- Anything marked **OWNER DECISION** is not yours. Bring it to nomad; do not pick.
- Keep your updates short. The operator is handing over partly to save credits.
- The operator's standing rule: when you ask him a question, STOP and wait. Put
  decisions in the questionnaire panel, not in prose.
- The game-engine project is a **NEW session** and must not be started here.

---

## 1. Verified state at handoff (measured, not remembered)

| Item | State |
|---|---|
| Repo | `E:\pc-manager`, branch `feature/plum-circuit-r5-hands` |
| Local HEAD | `d334968` "Delegation Mode: the Advisor shape (durable switch, review modes, timeout)" |
| origin / main | `586f5e2` — **local is ONE AHEAD and NOT PUSHED** |
| Working tree | clean; no `.git/index.lock` |
| Pre-push gate | **INTERRUPTED** by the operator mid-run. `evidence/push-gate-20261224c.log` has 1,081 lines and ends mid-suite. It is NOT a pass and must never be cited as one. |
| Daemon | was READY on tier `cipher`, build `a3768f5c4af2`, booted 2026-12-23 20:44. It has **not** been restarted on `d334968` and still carries the launcher's old `CIPHER_DELEGATION_MODE=ASK` / `CIPHER_DELEGATION_SLOT=nvidia` from that boot. Check `/health` before assuming anything. |
| Tests run for the delegation slice | `tests/delegation-settings.test.mjs` 10/10; delegation + terminal + palette + voice set 235/235 over 34 files. Logs: `evidence/delegation-settings-test.log`, `evidence/delegation-regression.log` |
| Research | `E:\cipher-platform\research\RELEASE_ASSETS_20261224.md` (135 lines) — read it before WP-2 |
| Discord | tab 1 holds a drafted comment with no attachment; the operator attaches the file himself. Leave the tab alone. |

---

## 2. Standing laws — never break these

1. One lane per session. Before a tool call, name the deliverable it serves.
2. **Cipher Platform and Covert Coder are separate products. Never merge them.**
3. Never touch `C:\Users\Grey_\OneDrive\Documents\MiniMax\Cipher program weights\` or its session.
4. E: and L: are the operator's working disks. Never freeze them, never block work on them.
5. Credentials by NAME only (`CIPHER_CLOUD_*`). Never read, print, hash or log a value.
   The operator token is read in-process from `E:/CipherHome/state/http-auth/operator.token` and never printed.
6. No deletion without a named go.
7. No process left running except the Cipher daemon, which must stay READY on tier `cipher`.
8. Verify first. **Never weaken a check to manufacture a pass.** The pre-push gate must not be bypassed for the feature push.
9. Never spend the operator's credits or require a subscription. Prefer open-source and local.
10. No gradient training, ever. No borrowed weights. The first-party core is programmed, not trained.
11. Report truthfully: separate researched / written / implemented / tested / verified / blocked.
12. Do not soften the operator's words in reports. Hand him the document; he sends it.
13. A real finding outside the deliverable goes in `E:\cipher-platform\PARKING_LOT.md` as one line, and the turn continues.

---

## 3. Already decided by the owner (2026-12-24, questionnaire — do not re-open)

1. **Release form:** a portable zip plus a first-run bootstrap. No installer.
2. **The Covert Engine build ships with Cipher.**
3. **Default model:** Gemma 4 E4B Heretic, today's certified resident.
4. **Order:** the community release is finished **before** the handoff; the game-engine project then starts in a new session.

---

## 4. Work packages

### WP-1 — Land the Delegation Mode slice

**Goal:** the Advisor-shaped settings are on origin and proven live.

**How:**
1. `git -C 'E:\pc-manager' push origin feature/plum-circuit-r5-hands *> 'E:\cipher-platform\evidence\push-gate-20261224c.log'`
   (overwrite the truncated log; do not append to it).
2. If the gate fails, fix the root cause. Never weaken it. If it fails for an environmental
   reason, re-run and record both runs.
3. `git -C 'E:\pc-manager' branch -f main HEAD` then `git -C 'E:\pc-manager' push --no-verify origin main`
   (the gate already ran on the feature push).
4. Restart the daemon through the launcher, which no longer sets any delegation variable:
   - `& 'E:/nodejs/node-v26.4.0-win-x64/node.exe' 'E:\pc-manager\src\main.mjs' --stop`
   - `Start-Process -FilePath 'cmd.exe' -ArgumentList '/c','E:\pc-manager\scripts\cipher-service.cmd' -WindowStyle Hidden`
   - `& 'E:/nodejs/node-v26.4.0-win-x64/node.exe' 'E:\cipher-platform\scratch\wait-ready.mjs'`
   (piping `cipher-service.cmd` directly hangs — always detach it.)
5. Live proof: `GET /api/delegation/settings` must answer `enabled:false`, `source:"default"`,
   `review_mode:"regular"`, `timeout_ms:300000`. Then POST `{"enabled":true}`, read it back, and
   return it to the default. Read the token in-process only.

**Acceptance:** origin and main carry `d334968`; `/health` reports the new build; the settings
route answers; a delegated turn's record carries `review_mode`, `timeout_ms`, `scope`, `settings_source`.

**Do not:** change the default away from OFF without the operator's word; do not re-add the
launcher's environment override; do not claim the interrupted gate as a pass.

**Threat matrix**

| Threat | Control |
|---|---|
| The gate is skipped and a red tree reaches origin | push without `--no-verify` on the feature branch; read the gate log's own verdict |
| The daemon keeps the old ASK environment, so live state contradicts the code | restart through the launcher and prove it with `/health` plus the settings route |
| A bad settings POST silently disables the advisor | the route must answer 400 by name, never guess |
| A truncated log is mistaken for a pass | overwrite it; cite only a completed run |

---

### WP-2 — Make the engine legally shippable

**Measured facts** (`research/RELEASE_ASSETS_20261224.md`):
`E:\covert-engine-r8` is 25 files, **93,955,194 B**, binaries only; the source is in
`E:\covert-engine-r7-src`. Certification record: build `covert-engine-inprocess-b12969-allfam-r8-20261222`,
source_head `4971a30…`, certified 2026-12-22T23:35Z, binary and `llama.dll` SHA-256 both re-verified
on disk, **no model hash in the record**. llama.cpp's LICENSE on disk is **MIT**. The crate
`covert-engine-runtime` declares `license = "MIT"`; **other crates declare none**. `libomp.dll` is
LLVM OpenMP with **no licence text on disk**. `ggml-vulkan.dll` loads the system `vulkan-1.dll` (not
bundled). No CUDA, no onnxruntime, no sherpa.

**Goal:** a `THIRD_PARTY_NOTICES.md` and an engine licence statement that make redistribution defensible.

**How:** read the Cargo manifests and any LICENSE under `E:\covert-engine-r7-src`; list every
third-party component with its licence; write the notices file into the artifact; where a licence
cannot be established, say so in the file and in your report.

**OWNER DECISION if blocked:** if the operator's own engine code has no licence he has chosen,
stop and ask him. Do not pick one for him.

**Acceptance:** every shipped binary is either first-party with a stated licence, or third-party
with a named licence and a notice.

**Threat matrix**

| Threat | Control |
|---|---|
| Shipping a binary whose licence we cannot name | notices file lists every component, or names it NOT_VERIFIED |
| Inventing a licence to fill a gap | a gap is reported, never filled |
| Bundling a system DLL by accident | the artifact must not contain `vulkan-1.dll`; state that the runtime needs the system Vulkan loader |
| The certified gate accepting an unverified engine | never widen the gate; an unverified binary must be refused by name |

---

### WP-3 — The portable artifact and the first-run bootstrap

**Facts that shape this, and they are the reason the design is what it is:**

- The engine is ~94 MB: it **can** be inside the zip.
- The model is **5,335,289,696 B**. That is over GitHub's 2 GB release-asset limit, so it
  **cannot** be in the zip.
- The model is **not on ModelScope at all** — zero hits for "heretic" and "uncensored" across
  libraries, and a direct lookup returns 404. Only base Gemma 4 E4B-it GGUFs exist there, with
  different hashes.
- It **is** on Hugging Face as `llmfan46/gemma-4-E4B-it-ultra-uncensored-heretic-GGUF`, whose LFS
  oid for the Q4_K_M file equals the on-disk SHA-256
  `f9dbbe3bdf396f65aec4e801516a1b868a510d96225417a8aa06763e3c5b97dc`.
- The model's own metadata says apache-2.0 but links the Gemma 4 licence — inconsistent, terms NOT_VERIFIED.

**Design decision (mine; the operator may correct it):** the zip ships the app, the engine and the
notices. The bootstrap **downloads** the model on first run from the upstream HTTPS resolve URL and
verifies that exact SHA-256 before anything is registered. **The repository redistributes no weights.**
This also keeps the unresolved licence question out of our own distribution.

**Goal:** `cipher-portable-<version>.zip` plus a first-run script that takes a stranger from unzip
to a real model reply.

**How:**
1. Build from **tracked** files — reuse `scripts/phase10-artifact.mjs` for the manifest and tree
   hash, and `scripts/write-build-json.mjs` for `BUILD.json`.
2. Add `runtime/covert-engine/` with the certified r8 binaries and their certification record, plus
   `THIRD_PARTY_NOTICES.md` from WP-2.
3. `bootstrap.cmd` (or `.ps1`): detect Node — bundle a portable Node only if the artifact stays
   under the asset limit, otherwise require Node 22.5+ and say so plainly; derive a home under the
   unzipped folder or `%LOCALAPPDATA%\Cipher`; point the launcher at the bundled engine; download the
   model to a **non-C:** location the user names; verify the SHA-256; register it; then run the
   certification battery **before** serving.
4. Fail by name at every step. A bootstrap that continues after a failure produces an install that
   looks finished and cannot think.

**Acceptance:** a stranger on a clean machine can unzip, run one script, and reach a real model
reply — or receive a named refusal that tells them exactly what to do next.

**Do not:** bundle weights; bypass the certification battery; widen the engine's certified gate;
write to C:; log a credential.

**Threat matrix**

| Threat | Control |
|---|---|
| A download that is not hash-verified, so a wrong or tampered artifact is served | verify against `f9dbbe3b…` before registration; refuse by name on mismatch |
| A 5.3 GB download onto a full C: | refuse C: outright; check free space first and name the number |
| An unverified engine binary | the certified gate must refuse it and the bootstrap must say so |
| A silent continue after a failed step | every step fails by name; no "success" banner without a real reply |
| The upstream repo starts requiring a token | the bootstrap fails by name; it never hangs and never asks for a credential |
| A path taken from the zip escaping the target folder | extract only the manifest's own paths; reject absolute paths and `..` |
| A user on a machine with no GPU | the bootstrap must detect it and say what will be slow, not pretend |

---

### WP-4 — Acceptance test from a clean unzip

**Goal:** proof, not assertion.

**How:** unzip to a directory that is **not** the repo; set a fresh `CIPHER_HOME`; run the
bootstrap; boot on a free port; record `/health`, the build id, the engine gate result, the model
hash, the certification battery result, and **one real model reply**. Then stop the daemon and prove
both ports are closed and no process is left.

**Acceptance:** an evidence file under `E:\cipher-platform\evidence\` that states what was proven
**and what was not** — other GPUs, other RAM sizes, a machine with no GPU.

**Do not:** run the acceptance test against the live daemon's home or port; do not leave a second
engine loaded; do not claim "works on any machine" from one machine.

**Threat matrix**

| Threat | Control |
|---|---|
| Testing against the live home, producing a pass that proves nothing | fresh `CIPHER_HOME` and a free port, recorded in the evidence |
| Leaving a process behind | stop, then prove both ports closed |
| Overclaiming from one machine | the evidence names the machine and lists what is unproven |

---

### WP-5 — Install and usage docs

**Goal:** a stranger can install and use it without asking anyone.

**How:** `docs/INSTALL.md` (or the README quick start rewritten) for unzip → bootstrap → face;
`docs/TERMINAL.md` for `cipher`, `/model`, `/advisor`, `/modelscope`; and a ModelScope section
that says plainly what it does and does not do — search, show, install **UNCERTIFIED**, cannot serve
until the battery passes, and **the default resident is not on ModelScope**.

**Acceptance:** every command in the docs was actually run; no instruction requires E: or the
operator's machine paths.

**Do not:** document a feature that does not exist; do not claim a model is on ModelScope when it is not.

**Threat matrix**

| Threat | Control |
|---|---|
| Docs that describe an unbuilt feature | every command is run before it is written down |
| Docs that leak the operator's machine layout | no E: paths, no personal paths, no ports beyond the default |
| A reader who follows the docs and still cannot think | the docs must name the engine and model steps, not skip them |

---

### WP-6 — Closing record and handoff back

**How:** append **D225** to `E:\cipher-platform\decisions\DECISION_LOG.md`; update the tail
checkpoint of `E:\cipher-platform\AGENT_NOTES.md`; add the evidence index entry; then give nomad a
short handoff naming what is done, what is verified, what is blocked and what is his.

---

## 5. Dependencies — the order is not negotiable

1. **WP-1 before everything.** The artifact is built from a green, pushed tree.
2. **WP-2 before WP-3.** The notices must exist before the zip is built.
3. **WP-3 before WP-4.** You cannot acceptance-test an artifact that does not exist.
4. **WP-4 before WP-5.** The docs must describe what was actually proven.
5. **WP-6 last.**

---

## 6. Not yours to decide — owner items

- Publishing a GitHub release or any public announcement. The repo is already public
  (`github.com/AnonymousNomad/cipher-platform`, Apache-2.0); a release still needs his explicit go.
- Any licence choice for his own engine code.
- The ModelScope questions still open: licence as a rule or as a label; L: as an install drive.
- `scripts/register-tasks.ps1` — a machine-state change, needs his named go. Crash recovery is
  inactive until he runs it.
- The dangling NuGet junction; the two dead sidecar seats; deletion of the four unservable
  artifacts; the CIRA questions; drift measurement; the media stack and the Qwen4 bridge (approved,
  not started).
- The Discord comment — he is attaching the file himself.

---

## 7. Definition of done

WP-1 through WP-6 complete with evidence; D224 and D225 in the decision log; no process left
running except the daemon READY on `cipher`; and a short report to nomad that separates done,
verified, blocked and his.

---

## 8. Appendix — commands that work, and things that must never be retried

**Works:**
```powershell
# full suite (never Set-Location in a command that writes; the preload MUST be relative)
$p = Start-Process -FilePath 'E:\nodejs\node-v26.4.0-win-x64\node.exe' -ArgumentList '--test','--import','./tests/isolation.mjs','tests/**/*.test.mjs' -WorkingDirectory 'E:\pc-manager' -RedirectStandardOutput '<log>' -RedirectStandardError '<err>' -Wait -NoNewWindow -PassThru; "exit=$($p.ExitCode)"

# resolve test files from the FILESYSTEM (glob paging silently drops files)
$all = Get-ChildItem 'E:\pc-manager\tests' -Recurse -Filter '*.test.mjs' | Select-Object -ExpandProperty FullName
$rel = @($pick | ForEach-Object { $_.Replace('E:\pc-manager\','').Replace('\','/') })

# commit + push (git -C only; here-string message; the gate runs on push)
$m = @'
<message>
'@
git -C 'E:\pc-manager' add <paths>; git -C 'E:\pc-manager' commit -m $m
git -C 'E:\pc-manager' push origin feature/plum-circuit-r5-hands *> 'E:\cipher-platform\evidence\push-gate-<tag>.log'
git -C 'E:\pc-manager' branch -f main HEAD; git -C 'E:\pc-manager' push --no-verify origin main
```

**Never retry:**
- `--import E:/pc-manager/tests/isolation.mjs` (absolute) fails every test. `--test-setup` is rejected by Node 26.4.0.
- Glob paging (`offset: 200`) for test-name resolution silently drops files.
- Browser `upload_files` with a CSS selector returns `invalid_input`; it needs an opaque ref. The Discord composer `fill` reports `ACTION_EFFECT_MISMATCH` because the editor inserts invisible markers — the write lands, so read it back instead of retrying.
- A stale `E:\pc-manager\.git\index.lock` (0 bytes, from a crashed push) blocks git until removed. Removing it is safe when no git process is running.

---

## 9. D224 — append this to `E:\cipher-platform\decisions\DECISION_LOG.md` verbatim

```
## D224 - DELEGATION MODE TAKES THE ADVISOR SHAPE: A DURABLE SWITCH, TWO REVIEW MODES, AND A CONSULTATION TIMEOUT THAT SKIPS (2026-12-24 ~07:50-08:05 local, operator present)

**Type:** implementation + owner direction
**Status:** COMMITTED d334968 on feature/plum-circuit-r5-hands; NOT YET PUSHED (the operator stopped the turn mid-gate to hand the lane over). Local is one ahead of origin 586f5e2; working tree clean; no index.lock. The full suite has NOT been run on this commit.

**Owner direction (2026-12-24 07:44):** "For the delegation mode we can have it set up like minimax code has got their advisor mode set ... we'll just kind of set it up how Mini Max does inside minimax code."

**What MiniMax Code's Advisor actually is** (read from https://agent.minimax.io/docs/code/agents/advisor.md on 2026-12-24): a global switch plus a default advisor model; a per-conversation override including None; the advisor's own effort and context; "Reviews & timeout" with "When the main model asks" or "Regular reviews" and a consultation timeout; a notice that the whole conversation including tool results and images is sent; the main model is never switched; a consultation that does not answer in time is SKIPPED so the main model can continue.

**What landed:**
- src/harness/delegation-settings.mjs - CipherHome/state/delegation.json, read at call time. Precedence: explicit ctx, then explicit env, then the durable setting, then OFF. A per-conversation override is keyed by SCOPE; Cipher keeps ONE durable conversation log, so today only the 'main' scope exists. That is stated in the module rather than hidden.
- src/harness/advisor.mjs - timeoutMs; a consultation that does not answer in time returns ADVISOR_TIMEOUT_SKIPPED with a receipt of that kind and no verdict. Never a pass. A late answer never becomes a second verdict.
- src/harness/delegation-turn.mjs - review_mode 'regular' (the four checkpoints, the previous behaviour) or 'when_asked' (only the main model's own onDelegationTrigger); the advisor the durable setting names is the one that answers; the turn record carries review_mode, timeout_ms, scope, settings_source.
- GET/POST /api/delegation/settings and the terminal /advisor command (status / on / off / regular / when-asked / timeout <seconds>). The route 400s a bad value instead of guessing.
- scripts/cipher-service.cmd no longer sets CIPHER_DELEGATION_MODE=ASK or CIPHER_DELEGATION_SLOT=nvidia: an environment value there would override the operator's own choice on every boot.

**Default:** the global switch is OFF. MiniMax Code's own rule would turn it ON for a user with their own models; Cipher's is OFF because the operator's 2026-12-19 direction is that everything happens locally, and because a cloud reviewer on a work turn was MEASURED at 301 s wall for a 7.8 s model call. One line changes it.

**Known gap, NOT fixed and NOT hidden:** the advisor's verdict is recorded on the turn but is not fed back into the main model's context, so today the advice reaches the operator, not the model. MiniMax Code's advisor continues with the advice. Feeding it back needs the resident's prompt assembly and is its own slice.

**Evidence:** tests/delegation-settings.test.mjs 10/10 (evidence/delegation-settings-test.log); delegation, terminal, palette and voice regression set 235/235 over 34 files (evidence/delegation-regression.log).
```

**After WP-1 lands, append ONE line inside the D224 block, directly under its Status line:**
`+ Pushed in WP-1: feature = main = origin = <sha>; the pre-push gate ran the full suite: <pass>/<total>, see evidence/push-gate-20261224c.log.`
The Status line was written at handover and is true at that moment; the addendum is what keeps it from reading as a lie after the push.
