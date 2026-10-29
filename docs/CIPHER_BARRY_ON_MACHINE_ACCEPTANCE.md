# Cipher on Barry's Machine — Acceptance Checklist

This checklist is for the operator and Barry after an explicitly approved
private package exists. It is not a release instruction. Do not publish,
screenshot the private letter, or send credentials.

## Current private candidate (operator-side)

- Artifact: `C:\NomadicLabs\control-plane\private\barry\rc3-dist\Cipher-2.0.2-barry-rc1-win-x64.zip`
- SHA-256: `8dc20c5c9185c7e8efc942edd1153cd8a1c72fc560149baae81d190871d68dd6`
- Source: `pc-manager` commit `4e4fd10`, edition `barry`
- Host payload: prebuilt resource-admitted WinForms/WebView2 payload; backend/UI source current
- Release status: `PRIVATE_RELEASE_CANDIDATE_PENDING_ACCEPTANCE`; distribution `NOT_APPROVED`
- Personal letter: `PENDING_OPERATOR_APPROVAL` and intentionally excluded from the candidate
- Clean-user full acceptance has been run on the previous RC1 candidate; RC3 operator install/smoke is verified, RC3 clean-user repeat remains.

Do not send this candidate or its path to Barry until the operator approves the
package, license position and delivery channel.

### DPAPI prerequisite

The operator's `Grey_` profile currently has an unusable CurrentUser DPAPI
store (a fresh Task Scheduler token fails too), while a password-authenticated
clean local profile passes. For any Cyber SOP secret-custody test, run under a
normal password-authenticated profile or repair the affected user's DPAPI
master keys with operator involvement. Do not delete or re-own master keys
casually.

## Preconditions

- A private package was explicitly approved for this machine.
- The machine is Barry's own Windows profile/host, not the operator's.
- No operator `CipherHome`, model, token, or evidence was copied.
- Internet access is optional; Cipher must work offline with deterministic
  tools even when no model route is present.
- Windows WebView2 Evergreen Runtime is available (installer does not download
  it).

## A. Install and identity isolation

1. Extract the private package to a normal folder.
2. Run `Install-Cipher.cmd`; confirm the install directory and `CipherHome`
   paths on screen.
3. Launch Cipher.
4. Record: install directory, `CipherHome`, process/port, and the new Cipher
   identity id/name from the UI or `/api/status`.
5. Confirm the home, identity and history are empty/new and do not contain the
   operator's identity or memories.

**Expected:** a separate identity and home. `CIPHER_HOME` must not point to an
operator path.

## B. First-run consent and discovery

1. Let Cipher open the first-run survey.
2. Read the consent text. Approve only the roots Barry authorizes.
3. Wait for Stage A/B to finish. Do not treat a launcher screen as acceptance.
4. Record the project/repository counts, dirty/ahead counts, and any errors.

**Expected:** read-only discovery; no project mutation; missing tools/Git are
reported, not invented.

## C. Evolving Collaborator Assessment

1. Open **Assessment**.
2. Confirm R/Y/G items cite project/Git/tool evidence and carry confidence,
   revision and freshness.
3. Accept one item, correct one with Barry's own words, reject one, and delete
   one. Reload the panel and confirm the corrections persist.
4. Confirm the assessment makes no personal-trait, health, family, financial or
   other unverifiable claims, and grants no execution authority.
5. If there are no projects or no readable Git repositories, confirm the
   assessment remains incomplete and the letter stays hidden.

**Expected:** evidence-backed assessment; corrections survive restart; no
early letter.

## D. Model onboarding and license decision

1. Open **Model**. Record detected routes, runtime/model/template/tokenizer
   paths, sizes, license names, resource fit and verification state.
2. Confirm external tools/keys are labeled candidates only; presence is not
   access.
3. Choose **Verify files** on a detected local route. Record whether pinned
   hashes match. A mismatch disables the route.
4. Review the license:
   - LFM3/LFM2.5: LFM Open License v1.0; commercial use conditional on the
     licensor threshold.
   - Qwen2.5-Coder-3B: Qwen Research License; non-commercial without a separate
     license.
5. Select a route explicitly and acknowledge the license when required. Restart
   Cipher. Record whether the provider reports ready/certified and whether the
   selected route status changes to applied.
6. Do not download or purchase a model during acceptance.

**Expected:** no automatic download; no account purchase; no silent model
switch; the provider gate verifies at load.

## E. Cipher's Ears

1. Open the microphone permission prompt and allow it explicitly.
2. Press the mic button. Confirm a visible recording state and elapsed time.
3. Speak a short sentence; press the mic again to stop. Confirm local
   transcription appears and is handed to the Resident.
4. Start another recording and cancel it. Confirm Cipher says it stopped and
   does not claim a transcript.
5. Confirm no cloud STT endpoint is configured and no audio remains in the
   scratchpad.

**Expected:** local push-to-talk; visible state; cancel; honest failure;
no silent cloud egress.

## F. Cyber SOP Harness (only if source is staged)

1. Open **Cyber SOP**. Confirm the source/license/revision and inventory are
   read-only.
2. Confirm the adapter says inspection-only, with SOP execution, tool dispatch,
   external targets and network disabled.
3. Attempting a nonexistent execute action must be refused; do not attempt real
   target work.
4. Record the test evidence. If full harness tests require DPAPI and the host
   denies it, record the blocker; do not report a full test pass.
5. Do not claim a cybersecurity certification or DoD readiness.

## G. Private letter gate

1. Do not open the letter while its manifest release status is
   `PENDING_OPERATOR_APPROVAL`. That is the current state.
2. If and only if the operator has explicitly changed the approval status to
   `OPERATOR_APPROVED` and the assessment is complete with recommendations:
   open the letter entry, read it, and verify the byte count/hash shown by
   Cipher matches the approved private asset.
3. Confirm it can be reread.
4. Do not screenshot it, paste it into chat, save it to the repository, or send
   it to a third party.

If the assessment is blocked or approval is pending, leave the letter queued
and report the blocker. No assessment result grants approval.

## H. Evidence to return

Return only non-sensitive evidence:

- timestamps, package version/commit, install and home paths (redact if needed);
- identity isolation result;
- discovery counts and errors;
- assessment revision and correction persistence (no private content);
- model routes, licenses, hash-match results and provider readiness;
- EARS transcription/cancel results (no private speech);
- Cyber SOP source/test evidence and DPAPI blocker;
- letter gate result and hash/size only, never its content;
- screenshots taken before the letter is opened only.

Verdict vocabulary: `PASS`, `PARTIAL`, `BLOCKED`, `NOT_EVALUATED`. A configured
fallback or a present file is not a tested capability.
