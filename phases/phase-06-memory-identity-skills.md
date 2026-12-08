# Phase 6 — Memory, identity, skills

**Status: PLANNED. Not authorised to build.**

## Purpose

Four memory layers, the Cipher Logs journal, one continuous persona, and a skill read/author path —
so that many different models feel like one model.

## Entry gate

The context contract from Phase 5 exists. Memory without a contract is a file dump: the layers in
`E:\CipherHome` are append-only logs today, with no scope, no grant, no expiry and no read path.

## Work items

1. **Declare each layer as a context source**: working, session, episodic (the Cipher Logs),
   semantic — each with a scope, a class, a grant, an expiry and an observability record.
2. **Give the journal a read path with provenance.** A recalled entry carries its date, its source
   and its evidence hash, and **may contradict the operator's recollection** and say why. The canon
   is explicit that the logs are not weight training and can disagree with what the operator
   remembers.
3. **Version identity.** One append-only chain with a receipt per change. Never a mode switch.
4. **Skill read/author path** in the open Agent Skills format — a directory with `SKILL.md` and
   `name` / `description` frontmatter. A malicious skill can direct tool calls and code execution,
   so provenance and review are part of the handling, not an afterthought.
5. **Prove model-independence** rather than asserting it.

## Exit gate

**Two different models hold one continuous identity across a model switch, shown in a transcript.**
A transcript, not a claim.

## What not to do

- Do not build a persona selector or a mode switch. The canon says a personality is integrated facets
  of one evolving personality, **not** alternating modes.
- Do not train anything on the journals. They are explicitly not weight training, and the programme
  mandate forbids gradient training on the first-party core.
- Do not let a model rewrite identity silently. Every change is a versioned, receipted event.
- Do not copy Nomad Chronicles prose into any artefact. Cite the path and the concepts only.
- Do not hand raw memory files to a model. The contract declares a projection.

## Risks

| risk | why it matters |
|---|---|
| a model's own output is written into its identity | the identity drifts into whatever the last model said |
| the sandbox leaks into the real world | a simulation has real effect — the canon forbids it |
| `E:\CipherHome\research/` is empty | the research layer the architecture expects has no content |
| `helix/` and `archive/` were not read in detail | their role is unassessed |

## Skills used

`own-computer-context-contract`, `claim-and-evidence-discipline`
