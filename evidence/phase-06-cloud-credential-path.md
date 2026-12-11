# Phase 6 — the credential path: the gate proven without a credential, and the live NVIDIA proof one command away

**Date:** 2026-12-11
**Status:** the GATE, the CEILING RULE and the DISCOVERY RULE are VERIFIED through the product own
transport against a loopback gateway. **A live NVIDIA mission has NOT been run: it needs the operator own
credential, which this agent may never read.**

**Companion:** evidence/phase-06-cloud-gate.md is the phase 6 gate record and holds the key half and the
schema half. This file holds what came after it.

**Evidence:** this file, evidence/full-suite-after-cloud-gate.tap
**Probe the operator runs:** scripts/phase06-nvidia-live-probe.mjs
**Product, uncommitted:** E:/pc-manager/tests/cloud-delegation-gate.test.mjs (new)

## What the cloud tier was actually missing

Not an implementation. The real provider, the transport, the meter, the redaction, the discovery rule and the
four operator routes all exist and were proven in phase 6 as tests. What was missing was four pieces of
STATE: a credential, an enabled slot, a spend ceiling and a discovery. No new product code was needed for
the path, and none was written.

## What was measured now — tests/cloud-delegation-gate.test.mjs, 7 of 7

The product own cloud route handlers, the REAL transport, a LOOPBACK gateway, and a credential this test
INVENTS:

| what | measured result |
|---|---|
| an unknown slot | refused by name: UNKNOWN_PROVIDER_SLOT |
| enabling a provider with no spend ceiling | refused, and the refusal names the ceiling |
| a slot with no credential | refused PROVIDER_CREDENTIAL_ABSENT, and it names the VARIABLE (CIPHER_CLOUD_AMD_PLAN_KEY), never a value |
| a model that was never DISCOVERED | refused MODEL_NOT_DISCOVERED, so a hosted identifier is never invented |
| the catalogue read | the discovery receipt names the provider, the model count and the egress |
| a real cloud mission | ok, model_result REAL_MODEL_RESULT, provider cloud:nvidia, the reply recorded |
| the credential ECHOED BACK in the response id, the model id and the reply text | it does not survive into the receipt; the echo is REDACTED, not merely dropped |

**How this differs from the phase 6 record.** The redaction of an echoed credential was already proven there
with the socket replaced. This test adds the three refusals that had not been driven through the real
transport end to end — the unknown slot, the missing ceiling and the undiscovered model — and repeats the
redaction independently, in a file that also proves the gate around it.

**WHAT THIS IS NOT:** it is not a live NVIDIA proof. The gateway was loopback and the credential was
invented. Nothing here shows that NVIDIA answers, that the operator account works, or that a hosted model is
reachable.

## What was measured at the real endpoint, unauthenticated

The NVIDIA endpoint is LIVE and reachable from this machine: GET https://integrate.api.nvidia.com/v1/models
answers **HTTP 200 in 0.23 s** with **33 model ids** and no credential. That is the product own discovery
path, measured today.

It is also why the delegation design says a model is DISCOVERED per provider and never hard-coded: NVIDIA
NIM serves its own catalogue, which is not the MiniMax catalogue, so the Overseer brain is a slot setting
and not a fixed model name.

## The credential, and the one step that is the operator own

The product reads CIPHER_CLOUD_NVIDIA_KEY from its own process environment. The owner keys currently live in
the MiniMax Code config as LITERALS, under the nvidia custom provider, and the product cannot see them
there.

**A bridge was written to read that literal and inject it into a child process. It was reviewed, judged
non-compliant with the goal law (credentials by name only, never a value), and DELETED. It was never run.**
Copying a secret between stores is not made compliant by not printing it, and authorisation to USE the
NVIDIA connection is not authorisation to relocate the secret.

**MEASURED, and it decides the workflow:** a USER-scope environment variable set AFTER this agent started
is **NOT inherited** by a later process. The USER scope holds it, but the agent process tree does not see
it. So the sanctioned path cannot reach a probe this agent launches.

**Therefore the live proof is the operator own single command, in a terminal that already holds the
variable.** The probe never reads, prints, logs, hashes or writes the value: it checks only whether the NAME
is present, hands the environment to the daemon untouched, and asserts INSIDE its own process that the
credential does not appear in the evidence it writes. Only the verdict leaves.

    pwsh -File scripts\set-cloud-keys.ps1 -Provider nvidia
    node scripts\phase06-nvidia-live-probe.mjs

**The probe fails closed when the variable is absent: CREDENTIAL_NOT_IN_ENVIRONMENT, exit 2.** Verified.

## What the live probe will measure, when it runs

1. The NVIDIA slot enabled with a spend ceiling, through the operator route.
2. The LIVE catalogue through the product own transport, and a discovery receipt naming it.
3. ONE bounded mission on a model chosen from that catalogue by a stated rule — never a hard-coded id.
4. The receipt naming the model, the usage, the cost and the egress.
5. The redaction verdict, computed inside the probe.

## What this does not claim

- **No live NVIDIA mission has run.** The credential has never been in this agent reach, by design.
- The AMD and MiniMax slots are untouched and still need the operator own keys.
- The delegation mode levels D1 to D3 are DESIGNED and not built; this proves the cloud machinery they will
  stand on.
