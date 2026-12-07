# REDACTION REPORT — WHAT MUST BE REMOVED BEFORE PUBLICATION

Written 2026-12-05 by minimax. Measured, not estimated.

Scope of the scan: every .md, .txt, .json, .mjs and .csv file under docs/ in both repositories, plus both AGENT_NOTES.md files. 651 files scanned.

## 1. Credential-shaped strings

The scan looked for JWT prefixes, sk- keys, nvapi- keys, PEM blocks, Bearer headers and token/password/secret/api-key assignments.

| Pattern | Files | Occurrences |
|---|---|---|
| JWT (eyJ...) | 0 | 0 |
| sk- prefix | 0 | 0 |
| nvapi- prefix | 0 | 0 |
| PEM BEGIN block | 0 | 0 |
| token/password/secret/api-key assignment | 0 | 0 |
| Bearer header | 1 | 1 |

One file contains a Bearer header followed by at least 16 token characters:

- File: E:/covert-nightshift-integration/docs/design/local-runtime-lab/evidence/RT16-deterministic-test-results.json
- Line: 46

The value was not printed, copied or transmitted. It must be inspected by the operator and removed or replaced with a placeholder before this corpus is published. Whether it is a live credential or an illustrative example was not determined, because determining it would require reading the value.

## 2. Machine identifiers

The corpus is written from a real machine and leaks that machine's identity.

| Pattern | Files | Occurrences |
|---|---|---|
| Operator username (Grey_) | 44 | 128 |
| Absolute C:/Users paths | 33 | 99 |
| Absolute E:/ paths | 251 | 1580 |

Publication consequence: as it stands the corpus publishes the operator's Windows account name and the exact directory layout of a private machine. A redaction pass that rewrites the username to a neutral token and converts absolute paths to repository-relative paths is required. The paths are also the reason the documents are hard to read on any machine other than this one.

## 3. Content that must never be published

- Operator-agent prompts. Our own system and agent prompts are excluded from any public record by standing instruction.
- Anything under the excluded weights directory.
- Memory files, which are continuity context and not evidence.
- The disaster-recovery copy, which contains full history and must not be uploaded to a public site.

## 4. What this scan does not cover

- Binary and image files (53 .png and 7 .jpg in the Covert docs tree) were not scanned for embedded text or EXIF metadata.
- .cpuprofile files (4, 3.4 MB) were not scanned; CPU profiles can embed absolute paths and command lines.
- Source files outside docs/ were not scanned.

These are gaps, not passes.

## 5. Resolution of the Bearer finding

The flagged string was inspected with its value masked. Line 46 of the file reads:

    Bearer <REDACTED-16-CHARS> use and secret non-disclosure

The 16 characters are two lowercase words joined by a hyphen, and the surrounding text is a policy sentence about credential-store use and secret non-disclosure. It is prose in a deterministic-test-results record, **not a credential.**

Conclusion: the corpus contains no credential-shaped strings. The publication blocker is the machine-identifier leakage in section 2, not a secret.