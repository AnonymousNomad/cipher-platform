# Q12 — Memory and identity: what exists, and what one identity across models needs

**Answer: three of the four layers exist as files, and none of them exists as a layer. They are
append-only logs with no read path, no scope, no grant and no expiry. That is the whole gap.**

## What exists — LOCAL, `E:\CipherHome`

| path | contents |
|---|---|
| `memory/` | `archive/`, `helix/`, `device.jsonl` (152,482 B), `operator.jsonl`, `self.jsonl` (175,618 B), `working.jsonl` (107,624 B) |
| `journal/` | 35 daily JSONL files from 2026-10-20 onward |
| `identity/` | `identity.json` (443 B), `personality.json` (4,225 B), `personality.json.r3n-preimage` (3,579 B) |
| `scratchpad/` | 13 items |
| `sandbox/` | 1 item (`commissioning-fixtures`) |
| `research/` | **0 items** |
| `documents/` | 1 item |

The four layers the architecture calls for map onto these as: **working** (`working.jsonl`),
**session** (per-conversation, not a separate store), **episodic** (`journal/` — the Cipher Logs),
**semantic** (`self.jsonl`, `operator.jsonl`, `device.jsonl`, `helix/`).

## The canon basis — cited, never copied

From `E:\The-Unbound-Book\spinoff-nomad-cipher\notes\00-chronicles-canon-and-studio-20261110.md`
(32,787 B, read in full). **The Nomad Chronicles are unreleased commercial IP: the concepts below are
cited as design constraints; no prose is reproduced in this repository or in any artefact.**

- The underlying model and runtime are **not** identical to memory, retrieval journals, personality
  configuration, permissions and tools.
- Continuity is carried by **journals, not weights**.
- The Cipher Logs are a retrievable journal that is explicitly **not** weight training and **can
  contradict the operator's recollection**.
- A personality is integrated facets of one distinct evolving personality, **not** a set of
  alternating modes — therefore **no mode-switching persona**, no "assistant mode" versus "agent mode".
- Autonomy is earned and visible, never covert.
- The runtime lives on a host; thin clients only connect to it.
- Sandbox simulations cannot have real-world effect, and privileged actions require the operator's
  authorisation.

## What is missing for one identity across models

1. **A read path.** Nothing turns `self.jsonl` into a declared projection with a scope, a grant and
   an expiry. A model today would have to be handed raw files.
2. **A context contract.** The brief's contract (Q11) is unbuilt, so there is no statement of what a
   model actually receives. This is gap **G9, severity critical**.
3. **An identity version chain.** `personality.json` has a `.r3n-preimage` beside it, which suggests
   a re-anchoring step; there is no chain, no supersession record and no receipt.
4. **Model-independence as a tested property.** "One identity across a model switch" is currently an
   intention. The Phase 6 exit gate turns it into a transcript.
5. **A journal that can disagree.** The canon says the logs may contradict the operator's
   recollection. Nothing in the current structure lets a model cite a journal entry against a
   present-tense instruction and be right.

## What to do

1. **Make each layer a declared context source**, with scope, class, grant, expiry and an
   observability record — the brief's contract, not a file dump.
2. **Give the journal a read path with provenance.** A recalled entry must carry its date, its
   source and its evidence hash, and must be able to contradict the operator and say why.
3. **Version identity.** One chain, append-only, with a receipt per change. Never a mode switch.
4. **Prove model-independence.** Two different models, one continuous identity, shown in a
   transcript — the Phase 6 exit gate.
5. **Keep the sandbox honest.** A simulated action must be visible as simulated and must have no
   real-world effect, and the gate must be able to prove it.

## What not to do

- Do not build a persona selector. The canon forbids alternating modes; the platform has one
  continuous identity.
- Do not train anything on the journals. They are explicitly not weight training, and the programme
  mandate forbids gradient training on the first-party core.
- Do not let identity be re-written silently by a model. Every change is a versioned, receipted event.
- Do not copy Chronicles prose into any artefact, the site or the showcase record.

## Open issues

- `research/` is empty, so the research layer the architecture expects has no content yet.
- `helix/` and `archive/` were not read in detail this session; their role is unassessed.
- Whether the existing journal entries are good enough to be the episodic layer, or need
  re-anchoring, is unassessed.

## Dependencies

Q11 (the context contract), Phase 6.

## Threat matrix

| threat | consequence | mitigation |
|---|---|---|
| a model's own output is written into its identity | the identity drifts into whatever the last model said | identity changes are versioned and receipted, never implicit |
| journals are treated as training data | the programme mandate is violated | the logs are a journal, explicitly not weight training |
| a persona mode is added "for convenience" | the single continuous identity becomes a set of masks | no mode selector; one identity, tested across a model switch |
| raw memory files are handed to a model | the model sees everything, with no scope and no audit | the context contract, with a declared projection |
| a sandbox action leaks into the real world | a simulation has real effect | sandbox has no real-world effect, and the gate proves it |
| Chronicles prose is quoted into a public artefact | unreleased commercial IP is published | cite the path and the concepts only |
