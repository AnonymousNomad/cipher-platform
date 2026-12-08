# Skills

One skill per gap in the **ide-landscape** gap register (G1–G14), plus six platform skills the
engine and Harness Sync phases call. Each skill is a directory with a `SKILL.md` carrying
`name` and `description` frontmatter — the open Agent Skills format.

**Gap id collision, recorded:** `G11`–`G14` exist in two registers with different meanings. This
repository uses `docs/research/2026-12-01-harness-and-ide-research/ide-landscape-and-gap-register.md`,
where **G11 is installability**. Always name the register with the id.

## Gap → skill

| gap | area | skill | phase | severity |
|---|---|---|---|---|
| G1 | harness | `shared-harness-and-model-registry` | 4, 5 | critical |
| G2 | agency | `agent-write-path` | 5 | critical |
| G3 | reversibility | `reversible-writes` | 5 | critical |
| G4 | tools | `mcp-tool-mounting` | 5 | high |
| G5 | local first | `offline-completion` | 9 | high |
| G6 | delegation | `cross-model-delegation` | 7 | high |
| G7 | session state | `resumable-sessions` | 3 | high |
| G8 | measurement | `deterministic-replay` | 4, 5 | high |
| G9 | own computer | `own-computer-context-contract` | 5, 6 | critical |
| G10 | local agent surface | `real-local-agent-droid` | 5 | high |
| G11 | installability | `clean-install-acceptance` | 10 | high |
| G12 | cloud | `harness-driven-cloud-surface` | 7 | critical |
| G13 | instrumentation | `per-turn-instrumentation` | 3, 5 | high |
| G14 | sovereignty | `egress-proof` | 9 | high |

## Platform skills

| skill | phase | what it governs |
|---|---|---|
| `two-tier-compute-placement` | 2, 3 | the 6 GB GPU plus 16 GB RAM split, admission, and reporting the mode |
| `prefix-cache-discipline` | 2, 3 | byte-identical prefix, content-addressed reuse, measured hit rate |
| `grammar-tool-calls` | 2 | shape-only grammars, native templates, refusal stays representable |
| `probe-ladder-and-permission` | 4 | L0–L3, permission keyed on identity, isolation, "not measured" |
| `dossier-identity-and-env-key` | 4, 7 | what the environment key must express, and migration of the roster |
| `claim-and-evidence-discipline` | all | labels, receipts, and the rule that a green gate is not acceptance |

## How a skill is written here

Every `SKILL.md` states: **what to do**, **why**, **what not to do**, **issues**, **dependencies**
and a **threat matrix**. A skill that hides an unresolved question is a bad skill — open questions
stay in the research note and are named in the skill's issues.

Skills are read by the platform at runtime, and a malicious skill can direct tool calls and code
execution. Provenance and review are part of the handling, and that is stated in Phase 6.
