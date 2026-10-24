# Design DNA

**What Cipher is, architecturally, and why.**

This document records the architecture we actually built and proved — not an
aspiration. Every claim here is backed by a runnable artifact in this
repository.

---

## 1. The one idea

Small models are not made reliable by asking them to hold more in their
heads. They are made reliable by **removing from their heads** everything a
deterministic system can answer.

> **The model supplies judgment. The workstation supplies state.
> The harness supplies truth.**

Three parts, three responsibilities, no overlap.

```
                       ┌─────────────────────────────┐
                       │   MODEL — cognition         │
                       │   judge · plan · select     │
                       │   adapt · explain           │
                       └──────────────┬──────────────┘
                                      │ asks; never assumes
                       ┌──────────────▼──────────────┐
                       │  WORKSTATION — the world    │
                       │  state · instruments        │
                       │  deterministic execution    │
                       │  measurement                │
                       └──────────────┬──────────────┘
                                      │ real results
                       ┌──────────────▼──────────────┐
                       │  HARNESS — governance       │
                       │  mission · authority        │
                       │  verification · recovery    │
                       │  evidence                   │
                       └─────────────────────────────┘
```

---

## 2. Cipher does not carry the workstation in context

This is the first-class architectural property, and everything else follows
from it.

A language model cannot hold a filesystem, a tool inventory, a permission
model, a build system, and a machine's live telemetry inside a context
window. Attempting it produces the classic small-model failure: **confident
invention** — a jest test for a project that has no jest, a diagnosis with no
sensor behind it, a "fixed" file that was never read.

So the workstation is **externalized**. The model does not remember; it
**queries**.

| What is externalized | Where it lives | How the model reaches it |
|---|---|---|
| project state | the real filesystem | `read_file`, `list_files`, `search_text` |
| tool inventory | `artifacts/cipher-workshop/tool-inventory.json` | `capabilities` |
| capability status | `src/workshop/registry.mjs` (live health probes) | `capabilities`, `registry_status` |
| operating procedure | `skills/cipher-workshop/<tool>/SKILL.md` | `manual <tool>` |
| workflows | `src/workshop/recipes.mjs` | `recipe <id>` |
| tool selection | `src/workshop/resolver.mjs` | `resolve <task>` |
| machine state | `src/workshop/telemetry.mjs` | `telemetry <signal>` |
| permissions | `src/authority.mjs` (tiers) | enforced by the harness, never granted by prompt |
| build/test truth | the project's own scripts | `run_build`, `run_test` |
| evidence | `E:\CipherHome\state\evidence\ledger.jsonl` | mission receipts |
| recovery | checkpoints + hashes | `git`, fixture hashing |

The consequence is the sentence that matters:

> **Cipher's competence is bounded by the workshop, not by the size of the
> prompt.**

Add a tool, a manual, or a recipe, and capability grows without touching the
model and without enlarging its context.

---

## 3. The three laws

### Law 1 — The model may not certify itself

A model asserting "it works" is not evidence. Every claim is checked by
something that did not produce it:

```
BUILDER   makes the change
VERITAS   runs the deterministic checks (exit codes, assertions, hashes)
GHOST     attacks the work adversarially, looking for the shortcut
REPAIR    acts only on what VERITAS and GHOST found
RECEIPT   records what happened, hashed
```

Proved in `scripts/cipher-workshop/closed-loop.mjs` — 17/17, with a real
defect, a real failing test, a real repair, and a GHOST that specifically
catches the *tempting* wrong fix (special-casing the test's inputs instead of
fixing the logic).

### Law 2 — Inference is never authority

Asking a model and acting on a machine are different acts with different
gates.

```
Cipher → certified engine → /v1/chat → EngineHost → engine → tokens
                                        ↑ inference ends here

intent → Authority → Admission → adapter → Verification → receipt
                                        ↑ effects happen here
```

Proved in the S3 mission: after the model answered, a class-1 effect was
still refused with `AUTHORITY_REQUIRED`, and the inference path created no
grant and no allowed decision.

### Law 3 — A reading is a triple, never a number

The workstation reports truth, including the truth that it does not know.

```js
{ state: 'VALUE',       value: 22, unit: '%', source: 'typeperf' }
{ state: 'UNAVAILABLE', reason: 'no counter sample yet' }
{ state: 'UNSUPPORTED', reason: 'NVML refused to initialise (WDDM)' }
{ state: 'STALE',       value: 22, age_ms: 91000, reason: 'older than the poll window' }
```

A sensor that is **absent** and a sensor reading **zero** are different
facts, and collapsing them is how a system starts lying. On this machine the
law immediately paid for itself: GPU telemetry is `UNSUPPORTED`, CPU package
temperature is `UNSUPPORTED`, and the disk genuinely is 96% full.

---

## 4. Selection, not recall

The resolver turns a task and a repository into a plan, and explains each
choice:

```
resolve("fix the failing test in this repo")
  → ctest   [MISSING]  — Repository uses CMakeLists.txt.
  → npm     [READY]    — Repository uses package.json.
  → node    [READY]    — Repository uses package.json.
  → pytest  [MISSING]  — Repository uses pyproject.toml.
```

Unavailable tools are **shown**, never hidden. A plan that quietly omits a
missing tool teaches the model to hallucinate it later.

**Repository truth decides.** `CMakeLists.txt` selects CMake; a `Cargo.toml`
selects Cargo. CMake is a *generator* — it does not replace a repository's
own authoritative build system.

---

## 5. Manuuals before memory

A small model cannot be trusted to remember a modern API signature. So it is
not asked to.

Every tool has an operating manual with the same headings:

```
TOOL · USE WHEN · DO NOT USE WHEN · INPUTS · SAFE COMMANDS
OUTPUT · FAILURE MODES · DIAGNOSIS · VERIFICATION · ROLLBACK · AUTHORITY
```

The `ROLLBACK` and `AUTHORITY` sections are the important ones. A tool you
cannot undo is not a tool, it is a risk with a CLI.

---

## 6. Authority is a property of the code, not the prompt

Five tiers, declared per capability, enforced by the harness:

| Tier | Meaning | Enforcement |
|---|---|---|
| OBSERVE | read-only | runs freely |
| ADVISE | may recommend | mutates nothing |
| REVERSIBLE | reversible control | needs permission **and** a rollback |
| PRIVILEGED | high impact | explicit approval every time |
| FORBIDDEN | never | **not implemented** — it cannot be called because it does not exist |

The strongest guarantee is the last row. Tier 4 actions are absent from the
codebase rather than guarded at runtime.

Cipher's own process runs as a **standard user, never elevated**. Privilege
lives in short-lived, single-purpose helpers the model cannot address as a
generic shell.

---

## 7. The droid is a view

The persistent overlay is deliberately weak: it renders state and transports
input.

- it holds **no** authority;
- it cannot act on the machine;
- it reports exactly what the daemon reports, including "blocked";
- it is a **native WPF layered window** — per-pixel transparent,
  `WS_EX_NOACTIVATE`, topmost — compiled with the in-box C# compiler, so it
  costs one small process and **zero downloads**.

Single click → chat bubble. Double click → control deck. Drag → it remembers.
Right click → quick menu.

The droid exists because a companion that requires opening an application is
not a companion.

---

## 8. The visual language is a contract, not decoration

Glacier Ocean is the identity: deep Alaskan water, glacial light, frosted
glass, a liquid core rather than a face.

But the design carries a rule: **every surface must correspond to real
capability state, or say `NOT CONNECTED` / `NOT SUPPORTED` / `BLOCKED` /
`PLANNED`.**

No fake gauges. No decorative "AI power" percentages. A panel that shows a
sensor the machine does not have is a lie with a border-radius.

The nine control-deck concepts (HOME, BODY, MIND, HANDS, MISSIONS, MEMORY,
SHIELD, GAMES, SETTINGS) exist to answer the operator's real questions, and
GAMES says plainly that it is **not built**.

---

## 9. What this buys

The measurable consequence, stated narrowly:

> The workshop lets the same model reach correct results more often on
> bounded engineering work, because it can *look* instead of *guess*.

It does **not** make a 1.2B model equivalent to a frontier model. It does not
claim general intelligence improvement. A model still has to be able to
follow a tool protocol at all — and when it cannot (measured: a reasoning
model that truncates inside `<think>` never emits a tool call), the workshop
correctly shows **no benefit**, because the workshop does not pretend the
model did something it did not.

That is the point. The architecture is designed so the answer can be
**negative** and still be true.

---

## 10. The invariant list

If a future change breaks any of these, it breaks Cipher:

1. The model never supplies state it could look up.
2. Inference never confers authority.
3. A reading is a triple, never a bare number.
4. A missing tool is shown, never omitted.
5. Tier 4 capabilities do not exist in code.
6. The builder never certifies its own work.
7. Every mutating action has a rollback or is refused.
8. The droid holds no authority.
9. Every UI surface reflects measured state or says it does not know.
10. A claim without a receipt is not a claim.
