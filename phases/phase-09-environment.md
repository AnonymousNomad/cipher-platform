# Phase 9 — Environment

**Status: PLANNED. Not authorised to build. WSL2 install needs the owner's explicit word and a reboot.**

## Purpose

The platform's own terminal, scratch pad, sandbox and metacognition — and proof that a sandboxed
action has no effect outside the sandbox.

## Entry gate

**A phase has proven it needs Linux.** Otherwise WSL2 is not installed at all. On a 16 GB box that
is already running a model server, WSL2 is a real cost, not a free Linux (see `research/q14`).

## Work items

1. **The sandbox**, with a provable boundary. Sandbox simulations must be visible as simulated and
   must have no real-world effect.
2. **Egress proof**: a full mission under network capture shows zero external connections. Gap
   **G14**.
3. **Offline completion** on the 6 GB card. Gap **G5** — the register calls this the strongest local
   differentiator and it is missing.
4. **The platform's own terminal and scratch pad.**
5. **Metacognition** as a declared, inspectable layer — not a decorative panel.

## Exit gate

**A sandboxed action provably has no effect outside the sandbox**, and a full mission under network
capture shows zero external connections.

## What not to do

- Do not install WSL2 without the owner's word. It is a system change with a reboot.
- Do not run the model server in WSL2. Both engine lineages are built and certified on Windows, and
  a WSL2 CUDA context can cost 1–2 GiB of a 6 GiB card.
- Do not cap WSL2 at the 50%-of-RAM default if it is installed. Set an explicit limit.
- Do not claim sovereignty. Prove it with a capture.

## Risks

| risk | why it matters |
|---|---|
| WSL2 claims half the RAM and does not return it under pressure | the model server is starved |
| a sandbox action leaks | a simulation has real effect, which the canon forbids |
| "sovereign" is asserted rather than measured | the register already marks this as an open gap |

## Skills used

`egress-proof`, `offline-completion`, `claim-and-evidence-discipline`
