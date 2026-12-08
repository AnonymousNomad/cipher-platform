# CLOUD ENDPOINT REGISTRY — 2026-12-07

> **SUPERSEDED 2026-12-08 by `CLOUD_ENDPOINT_REGISTRY_20261208.md`.** The MiniMax base URL is now
> verified and the AMD entry is re-assessed there. Kept, not deleted.

**Credentials by name only, never values.** The owner drops his keys in himself. Nothing in this file
and nothing in the repository ever holds a key value.

---

## 1. The three endpoints

| id | endpoint | base URL | protocol | credential variable |
|---|---|---|---|---|
| `nvidia` | NVIDIA NIM | `https://integrate.api.nvidia.com/v1` | OpenAI-compatible | `NVIDIA_API_KEY` |
| `amd` | AMD Token Lab | `https://api.tokenlab.amd.com/v1` | OpenAI-compatible | `AMD_TOKENLAB_API_KEY` |
| `minimax` | MiniMax platform | **NOT VERIFIED — read it from the docs before use** | Anthropic Messages, OpenAI Chat Completions, OpenAI Responses | `MINIMAX_API_KEY` |

---

## 2. What was verified, and what was not

### NVIDIA — verified from NVIDIA's own API catalog

From `https://build.nvidia.com/llms.txt` (OFFICIAL):

> All NVIDIA NIM APIs share a common base URL and auth scheme:
> - **Base URL:** `https://integrate.api.nvidia.com/v1`
> - **Auth:** Bearer token via `Authorization: Bearer $NVIDIA_API_KEY`
> - **API Key:** generate one at `https://build.nvidia.com/settings`

A second, independent source records the same base URL and notes that models marked "Free Endpoint" are
callable with a free NVIDIA Developer Program key, and that the service is not offered in a list of
countries under US embargo (SECONDARY). **The country restriction matters** — it is an availability
question, not a price question.

### AMD Token Lab — base URL from a third-party provider index

`https://api.tokenlab.amd.com/v1`, OpenAI-compatible, SDK `@ai-sdk/openai-compatible`. The source is a
third-party provider-metadata document, last modified 3 December 2026 (SECONDARY). **It has not been
confirmed against AMD's own documentation.** Round 7 recorded that the aggregator lists seven models,
all free-tier; that too is unconfirmed against AMD.

### MiniMax — protocols verified, base URL not

From the official API overview and OpenAI SDK pages (OFFICIAL): the platform offers
**Anthropic SDK (recommended)**, OpenAI SDK, and AI SDK, and exposes the **Anthropic Messages API**,
**OpenAI Chat Completions API** and **OpenAI Responses API**. It also publishes Rate Limits and an Error
Code Reference.

**The base URL is not verified.** The pages I fetched returned navigation only, and I will not invent
an endpoint. Read it from `https://platform.minimax.io/docs/api-reference/api-overview` before use.

---

## 3. What the platform must do with these

1. **Hold the credential in an environment variable, never in a file the platform writes.** The names
   above are the contract; the values are his.
2. **Never log, print, hash or store a key value.** Name the variable, never the value.
3. **A cloud turn emits the same evidence schema as a local turn**, in the same UI. That is the G12
   gate from the gap register and it does not change for a new endpoint.
4. **Record the observed cost per turn from the provider response.** Round 7 established that public
   list price is not his price, so a hard-coded price table will be wrong.
5. **The three endpoints are a routing target, not a default.** Round 2's routing layer decides which
   one a turn reaches; the platform must not silently fall back from one to another.

---

## 4. Open

- **The MiniMax base URL** — one page read, not yet obtained.
- **AMD Token Lab against AMD's own docs** — currently a third-party source.
- **His contracted rates, quotas and rate limits on all three** — only he has these.
- **Whether any of the three is reachable from his network and his region.**
