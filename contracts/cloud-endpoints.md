# Cloud endpoints — setup and key drop-in

**Written 2026-12-08. Revised the same day. Credentials by name only — no key value is ever read,
printed, logged, hashed or stored by this repository.**

The machine-readable contract is `contracts/cloud-endpoints.json`. This file is the human half.

---

## The endpoints already exist in the product

`E:\pc-manager\src\cloud\providers.mjs` declares four slots — MiniMax, NVIDIA, and two AMD Token Lab
plans. **Every slot is OFF by default, and a slot that is enabled still needs a spend ceiling before a
single call may be made.** Neither setting is changed by this repository; both are yours.

What was genuinely missing was verification of the base URLs and a safe way to drop the keys in. Both
are now done.

## The three endpoints

| id | product slot | base URL | protocol | credential variable | base URL provenance |
|---|---|---|---|---|---|
| `minimax` | `minimax` | `https://api.minimax.io/v1` | OpenAI Chat Completions | `CIPHER_CLOUD_MINIMAX_KEY` | OFFICIAL |
| `nvidia` | `nvidia` | `https://integrate.api.nvidia.com/v1` | OpenAI Chat Completions | `CIPHER_CLOUD_NVIDIA_KEY` | OFFICIAL |
| `amd` | `amd-token-plan` | `https://api.tokenlab.amd.com/v1` | OpenAI Chat Completions | `CIPHER_CLOUD_AMD_PLAN_KEY` | corroborated by third parties, **not AMD-official** |
| `amd2` | `amd-token-plan2` | same base | OpenAI Chat Completions | `CIPHER_CLOUD_AMD_PLAN2_KEY` | same |

Each slot also honours a base-URL override variable (`CIPHER_CLOUD_MINIMAX_BASE_URL`,
`CIPHER_CLOUD_NVIDIA_BASE_URL`, `CIPHER_CLOUD_AMD_PLAN_BASE_URL`, `CIPHER_CLOUD_AMD_PLAN2_BASE_URL`),
which is how a loopback compatibility proxy is reached without editing the table.

## How to drop your keys in

```
pwsh -File E:\cipher-platform\scripts\set-cloud-keys.ps1
pwsh -File E:\cipher-platform\scripts\verify-cloud-endpoints.ps1 -Probe
```

Input is hidden, the value lives in that process's memory only for the length of the call, and nothing is
written to a file. `-Provider minimax|nvidia|amd|amd2` does one; `-Clear` removes them from the user scope.

**A correction worth knowing.** The first version of this contract used the vendors' own variable names —
`NVIDIA_API_KEY`, `AMD_TOKENLAB_API_KEY`, `MINIMAX_API_KEY`. The product reads the `CIPHER_CLOUD_*` names
above. Keys dropped into the vendor names would have been invisible to it. The contract and both scripts
were rewritten the same day.

**The trade, stated plainly.** A user-scope environment variable is readable by any process running as
this user. That is deliberate: the alternative — a key in a file the platform writes — is worse, because a
file outlives the process and gets copied, backed up and indexed.

## What was verified, and how

### MiniMax — verified from MiniMax's own documentation

The product reaches MiniMax over the **OpenAI-compatible** base. This contract keeps that, so all three
providers share one wire protocol. An earlier recommendation to use the Anthropic Messages surface was
**withdrawn** once the OpenAI surface was read properly: it carries the same thinking, as
`reasoning_content`.

| fact | consequence |
|---|---|
| thinking arrives in `reasoning_content`, streamed as `delta.reasoning_content` | the transcript store keeps reasoning as a first-class field |
| `reasoning_split: true` separates thinking; M4 and M3.1-Flash cannot set it to false | the split is a request field, not a post-process |
| `reasoning_effort` accepts low, medium, high, xhigh, max; default max; `none` returns 400 | the cloud reasoning control is real, and it is the same ladder the face shows |
| M4 and M3.1-Flash always think; `disabled` returns 400 | there is no no-thinking cloud turn on those two models |
| `temperature` is fixed at 1 and `top_p` at 0.95 | a receipt must record that sampling was not honoured, never claim a value took effect |
| `max_completion_tokens` is the field for new integrations; `max_tokens` is legacy and counts thinking tokens | too small a value yields `finish_reason: length` with empty content |
| multi-turn tool conversations must append the complete `response_message`, including `tool_calls` and `reasoning_content` | reasoning continuity is a storage obligation |
| published LLM limit: 200 RPM, 10,000,000 TPM | a 429 is a typed state with a retry-after, never a model failure |

### NVIDIA — verified from NVIDIA's own catalogue

> **Base URL:** `https://integrate.api.nvidia.com/v1`
> **Auth:** Bearer token via `Authorization: Bearer $NVIDIA_API_KEY`
> **API Key:** Generate one at https://build.nvidia.com/settings

NVIDIA states every NIM endpoint at that base implements the OpenAI Chat Completions API, and that all
models offer a free trial tier with no credit card required.

**Measured on this machine, 2026-12-08:** an unauthenticated `GET /v1/models` returned **HTTP 200 with 32
models**, so NVIDIA model discovery works before any key exists. AMD and MiniMax both returned **401** for
the same unauthenticated request, which is the healthy answer.

### AMD Token Lab — corroborated, not confirmed

AMD's own AI Developer Program page lists Token Lab as instant API access for members and links to
`https://notebooks.amd.com/tokenlab`, which sits behind an AMD account sign-in. **No AMD page states the
base URL.** `https://api.tokenlab.amd.com/v1` is reported identically by several independent third
parties. One authenticated `GET /v1/models` with your key closes it, and `-Probe` does exactly that.

The product's slot records 5 complimentary points with 30-day validity; a third-party index records 10
points, 30 days, extendable once by 15 days. They disagree and neither is AMD-official. Third-party model
lists disagree too — seven models in two sources, six in another — so the list is discovered at runtime.

## What the platform must do with these

1. Hold the credential in an environment variable, never in a file the platform writes.
2. Never log, print, hash or store a key value. Name the variable, never the value.
3. A cloud turn emits the same evidence schema as a local turn, in the same UI.
4. Record the **observed** cost per turn from the provider response. A hard-coded price table will be
   wrong; what you are charged is not what the vendor publishes. Beyond that, cost is yours, not the
   platform's concern.
5. A model entry names its provider and protocol explicitly. No silent fallback between providers.
6. Model identifiers for NVIDIA and AMD are discovered at runtime. MiniMax identifiers are official and
   may be named.

## Open

- **AMD's base URL against AMD's own documentation** — one authenticated call closes it.
- **Which MiniMax key kind to hold** — pay-as-you-go or M Plan subscription. They are not interchangeable,
  and the product's slot assumes an M Plan key.
- **NVIDIA's free-tier terms at phase entry.** The product's slot records about 40 requests per minute;
  phase 7's entry gate says to re-read the official terms.
