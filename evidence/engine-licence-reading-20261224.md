# Covert Engine licence — what each claim rests on, 2026-12-24

Scope: the licence of the Covert Engine r8 runtime that the portable artifact ships. The
`THIRD_PARTY_NOTICES.md` file records a conflict; this note shows what each side rests on, so the
operator can settle it in one line. Every claim is MEASURED this session or quoted from a file.

## 1. The MIT claim (the only declaration that travels with the source)

`E:\covert-engine-r7-src\crates\covert-engine-runtime\Cargo.toml` (the crate that builds
`covert-engine.exe`):

    [package]
    name = "covert-engine-runtime"
    version = "0.1.0"
    license = "MIT"

    [[bin]]
    name = "covert-engine"
    path = "src/main.rs"

MEASURED: of the seven workspace crates, only this one declares a `license` field.

## 2. The Apache-2.0 claim

`E:\pc-manager\THIRD_PARTY_NOTICES.md`, the pre-existing row (written 2026-12-21):

    | Covert Engine (r7) | ... | Apache-2.0 (Cipher Platform licence; the engine is a separate product artefact) | n/a — not in this repo |

MEASURED, three things about that row:

- its own "where its text was read" column says **"n/a — not in this repo"** — no licence text was
  read for it;
- the licence-gate reading note for that date, `evidence/licence-texts-read-20261221.md` (35 lines,
  opened this session), covers the Nemotron model licence and others but **never mentions the Covert
  Engine**;
- the engine source tree carries no licence file: `E:\covert-engine-r7-src` root holds
  `Cargo.toml`, `Cargo.lock`, `README.md`, `AGENT_NOTES.md`, `.gitignore` and directories, and
  no `LICENSE`; `README.md` contains no occurrence of "licen" and `AGENT_NOTES.md` only mentions a
  "license/SBOM" checklist item.

So the Apache-2.0 row is an assumption (that the engine follows Cipher Platform's licence), not a
reading. The engine is not in the Cipher repository, so the repository's Apache-2.0 `LICENSE` does
not reach it.

## 3. What the decision needs

- If MIT stands: the notices file keeps the MIT statement and must name a copyright holder; adding
  a `LICENSE` file to the engine source tree would make the declaration self-contained.
- If Apache-2.0 was the intent: the engine source needs an Apache-2.0 declaration of its own, and
  the notices file must say that instead.
- Until one of those is done, the artifact ships a binary whose licence is stated only by a crate
  manifest, and the notices file must keep saying so rather than implying a settled licence.

**Status: unchanged as a release blocker — the conflict is real and the operator decides. This note
removes the guesswork: one side has a declaration, the other has no reading behind it.**
