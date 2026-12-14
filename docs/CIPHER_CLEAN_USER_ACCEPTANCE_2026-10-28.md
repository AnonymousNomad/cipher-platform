# CIPHER — SEPARATE CLEAN-WINDOWS-USER ACCEPTANCE

Date: 2026-10-28
Certified release baseline: `b7f632d` (preserved; artifact not rebuilt for this test)
Artifact: `desktop\dist\Cipher-1.0.0-win-x64.zip`
SHA-256: `646c6bfc4447307cb36d8873b42bdf826208daa83243c7c44a47e870b04c590c`

Verdict: **CIPHER_CLEAN_WINDOWS_USER_ACCEPTED** for first-run/desktop onboarding.
This is **not** `CIPHER_BARRY_RC1_ACCEPTED`; see `docs/CIPHER_BARRY_RC_BLOCKERS_2026-10-28.md`.

## 1. Test environment

- A real standard local Windows account `CipherCleanTest` was created and logged on
  with a generated password that was never printed or persisted.
- Separate profile: `C:\Users\CipherCleanTest`.
- Per-user install: `C:\Users\CipherCleanTest\AppData\Local\Programs\Cipher`.
- Separate CipherHome: `C:\Users\CipherCleanTest\AppData\Local\CipherHome`.
- Separate ports: backend `8755`, llama-server `8895`, WebView2 CDP `9333`.
- Public fixtures: `C:\Users\Public\CipherCleanProjects` (four repositories owned by the
  clean user: dirty, clean, no-upstream, broken-build).
- The operator app was stopped only to avoid the session-wide single-instance mutex;
  the operator backend and `E:\CipherHome` were left untouched.
- The installer detected the external model/runtime:
  `E:\models\lfm3-1.7b\LFM3-1.7B-Q4_K_M.gguf` and
  `L:\llama-cpp-lfm3\b11946\llama-server.exe`; model SHA verification is delegated to the
  certified provider gate at startup.

## 2. First-run flow (real UI clicks)

The clean page was driven through CDP with real DOM button events; screenshots are page
captures at a 1240×840 emulated viewport.

1. Consent screen was present with Recommended setup/Customize.
2. **Recommended setup was clicked**.
3. Scan completed: **4 projects, 4 Git repositories, 1 dirty, 7 evidence-backed findings**.
4. Briefing was rendered and Close clicked. It correctly reported `main` branches and
   `repo-dirty` as dirty; no false local-only warnings after fixture ownership was corrected.
5. **Projects** was clicked; the panel listed all four projects with `main`, dirty/clean,
   and a **Refresh discovery** action.
6. **Refresh discovery** was clicked; the registry regenerated
   (`18:19:47` → `18:20:17`) with 1 dirty and no false missing entries.
7. A real **Details** action opened `repo-broken-build` with
   `main`, HEAD `c4f0502…`, last commit, README excerpt, and its broken-build finding.
8. **Suggestions** was clicked; the panel showed 7 proposals:
   dirty work in `repo-dirty` (HIGH), broken build in `repo-broken-build` (HIGH),
   no upstream on `repo-no-upstream` (MEDIUM), and four true npm-unavailable toolchain
   findings. The clean repository generated no false warning.
9. A grounded question was entered into the real composer:
   “What projects did you find?” → **4 projects, 1 dirty, correct `main` branches**.
10. A free-form LFM3 question was entered: “what is 2 + 2?” →
    **`2 + 2 = 4`**; engine ready/certified.

Screenshots and JSON evidence:
- `desktop/evidence/clean-user/clean-consent.png`
- `desktop/evidence/clean-user/clean-briefing-final.png`
- `desktop/evidence/clean-user/clean-projects-final.png`
- `desktop/evidence/clean-user/clean-projects-refreshed-final.png`
- `desktop/evidence/clean-user/clean-project-detail-final.png`
- `desktop/evidence/clean-user/clean-suggestions-current.png`
- `desktop/evidence/clean-user/clean-grounded-current.png`
- `desktop/evidence/clean-user/clean-model-current.png`
- `desktop/evidence/clean-user/clean-ui-final.json`
- `desktop/evidence/clean-user/clean-ui-current.json`
- `desktop/evidence/clean-user/install.log`
- `desktop/evidence/clean-user/launch.log`
- `desktop/evidence/clean-user/env.json`

## 3. Model/runtime onboarding

- The installed clean profile detected and configured the external certified LFM3 model
  and llama.cpp runtime; no operator CipherHome or API key was used.
- The clean user's backend created its **own** API key under its own CipherHome.
- The provider supervisor started PID 24032 on 8895, loaded the model in ~94.9 s under
  contention with the operator's provider on 8800, and reported
  `ready:true`, `certified:true`.
- The clean user's model question returned `2 + 2 = 4` through the Cipher UI.
- No model weights were copied into the package or CipherHome. A machine without the
  model/runtime would still install and brief, but inference would honestly report the
  missing dependency.

## 4. Identity isolation

| Fact | Clean user | Operator |
|---|---|---|
| Identity ID | `ba62e332-3220-4375-9d3b-439c3b10860c` | `97288b21-a1d6-420a-8388-db097cba1846` |
| Home | `C:\Users\CipherCleanTest\AppData\Local\CipherHome` | `E:\CipherHome` |
| Operator memories | 0 | 2 |
| Project paths | `C:\Users\Public\CipherCleanProjects\…` | operator projects |
| Process ownership | Cipher, backend, llama and WebView2 all `CipherCleanTest` | separate |

The clean registry contains no operator project paths and no operator memory. The operator
identity, memory and documents were not read or copied. The clean user had its own new
identity and only its Public fixture projects.

## 5. What passed / what is limited

Passed:
- separate clean Windows user and profile;
- per-user artifact install without operator data;
- first-run consent and scan;
- project registry with correct Git branch/dirty/remote data;
- real Projects, Refresh, Details and Suggestions interaction;
- grounded project answer and LFM3 chat;
- model/runtime detection, provider certification and actual inference;
- identity and process isolation.

Limitations:
- This is a separate **user/profile on the same machine and hostname**, not a separate PC.
- The clean user used the operator machine's external model weights/runtime; a Barry
  edition still needs a personalized model configuration and its own first-run dependency
  decision.
- The clean projects are synthetic Public fixtures, not Barry's workstation.
- Git is system-installed and available to the clean user; Node/npm are not on the clean
  user's PATH, so the npm-unavailable recommendations are truthful. The earlier
  detached/local-only readings were caused by fixtures created under another owner and
  were corrected by recreating them under the clean user.
- No Android/tablet acceptance was attempted.
- No Evolving Collaborator Assessment, Cipher's Ears, personalized model profile, verified
  Cyber SOP integration, or Nomad letter is claimed.
- The clean-user account is disabled after evidence capture; its profile remains for
  inspection. The certified release artifact and `E:\CipherHome` were not modified.

## 6. Verdict boundary

The clean-user first-run/desktop gate is green. Barry's distribution remains blocked by
the capability requirements listed in `docs/CIPHER_BARRY_RC_BLOCKERS_2026-10-28.md`.
`CIPHER_BARRY_RC1` was not created or distributed.
