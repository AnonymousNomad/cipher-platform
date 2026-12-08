# CLOUD ENDPOINT REGISTRY — 2026-12-08 (verified, reconciled)

**Supersedes `CLOUD_ENDPOINT_REGISTRY_20261207.md`.** Revised on 2026-12-08 after the harness inspection
found that the product already declares these endpoints with its own credential variable names.

**Credentials by name only, never values.**

---

## 1. The endpoints, as the product declares them

| id | product slot | base URL | protocol | credential variable | base URL provenance |
|---|---|---|---|---|---|
| `minimax` | `minimax` | `https://api.minimax.io/v1` | OpenAI Chat Completions | `CIPHER_CLOUD_MINIMAX_KEY` | OFFICIAL |
| `nvidia` | `nvidia` | `https://integrate.api.nvidia.com/v1` | OpenAI Chat Completions | `CIPHER_CLOUD_NVIDIA_KEY` | OFFICIAL |
| `amd` | `amd-token-plan` | `https://api.tokenlab.amd.com/v1` | OpenAI Chat Completions | `CIPHER_CLOUD_AMD_PLAN_KEY` | SECONDARY × several, **not AMD-official** |
| `amd2` | `amd-token-plan2` | same base | OpenAI Chat Completions | `CIPHER_CLOUD_AMD_PLAN2_KEY` | same |

Source of the slot table: `E:\pc-manager\src\cloud\providers.mjs`. Machine-readable contract:
`contracts/cloud-endpoints.json`. Setup: `contracts/cloud-endpoints.md`.

**Every slot is OFF by default and needs a spend ceiling before a call may be made.** Neither was changed.

---

## 2. Provenance

| label | meaning |
|---|---|
| OPENED | the page was fetched and read in this session |
| SEARCH-SNIPPET | only the search result text was seen |
| MEASURED | taken from this machine on 2026-12-08 |

### MiniMax — OPENED, official

| source | what it established |
|---|---|
| `https://platform.minimax.io/docs/guides/quickstart-preparation` | both base URLs and the credential variable shapes |
| `https://platform.minimax.io/docs/api-reference/text-openai-api` | `reasoning_content`, `reasoning_split`, `reasoning_effort`, the ignored sampling parameters, `max_completion_tokens`, the multi-turn append rule, the input limits |
| `https://platform.minimax.io/docs/api-reference/text-anthropic-api` | the Anthropic-compatible surface and its thinking blocks |
| `https://platform.minimax.io/docs/api-reference/api-overview` | the three models, 1,000,000 context each, and the two key kinds |
| `https://platform.minimax.io/docs/guides/rate-limits` | 200 RPM and 10,000,000 TPM for the three LLM models |

### NVIDIA — OPENED, official

| source | what it established |
|---|---|
| `https://build.nvidia.com/llms.txt` | base URL, Bearer auth, key location, OpenAI compatibility, free trial tier |
| `https://build.nvidia.com/models.md` | the catalogue exists and is paginated |

### AMD — OPENED for existence, SEARCH-SNIPPET for the base URL

| source | label | what it established |
|---|---|---|
| `https://developer.amd.com/ai-developer-program/` | OPENED | Token Lab exists and is instant API access for members |
| `https://notebooks.amd.com/tokenlab` | OPENED | the documentation sits behind an AMD account sign-in |
| provider-metadata index, 3 Dec 2026 | SEARCH-SNIPPET | the base URL, about 20 RPM per key, points-based, 30-day access extendable once |
| developer write-up, Nov 2026 | SEARCH-SNIPPET | the same base URL |
| open-source agent provider definition | SEARCH-SNIPPET | the same base URL and a variable name; docs at `notebooks.amd.com/tokenlab` |
| two model catalogues | SEARCH-SNIPPET | seven models; a third source lists six |

**No AMD page states the base URL.** The endpoint is corroborated, not confirmed.

---

## 3. Measured on this machine, 2026-12-08

Unauthenticated `GET {base}/models`, from this box:

| endpoint | result | first byte |
|---|---|---|
| NVIDIA | **HTTP 200, 32 models** — the list is public | 476 ms |
| AMD Token Lab | HTTP 401 — auth required, the healthy answer | 220 ms |
| MiniMax | HTTP 401 — auth required | 645 ms |

All three are reachable from this network and this region, which closes the reachability question the
2026-12-07 registry left open. **NVIDIA model discovery works with no key at all.**

**Credential presence at the time of writing: none.** All four `CIPHER_CLOUD_*_KEY` variables were absent
from user, machine and process scope.

---

## 4. What changed against the 2026-12-07 registry

| item | 2026-12-07 | 2026-12-08 |
|---|---|---|
| MiniMax base URL | NOT VERIFIED | `https://api.minimax.io/v1`, OFFICIAL |
| MiniMax surface | not recorded | the product uses the OpenAI-compatible surface; reasoning arrives as `reasoning_content` |
| MiniMax model identifiers | not recorded | `MiniMax-M4`, `MiniMax-M3.1-Flash`, `MiniMax-M3`, OFFICIAL |
| MiniMax key kinds | not recorded | pay-as-you-go and M Plan subscription are separate |
| MiniMax sampling | not recorded | `temperature` fixed at 1, `top_p` at 0.95 |
| credential variable names | invented vendor names | the product's own `CIPHER_CLOUD_*` names |
| AMD base URL | third-party, one source | third-party, several independent sources; still not AMD-official |
| reachability from this box | open | measured, all three reachable |
| NVIDIA model list | not recorded | public, HTTP 200, 32 models |

## 5. Open

- **AMD's base URL against AMD's own documentation** — one authenticated call closes it.
- **Which MiniMax key kind the platform should hold** — a credential choice, and the slot assumes M Plan.
- **NVIDIA's free-tier terms at phase entry** — the slot records about 40 requests per minute, which is
  SECONDARY, and phase 7's entry gate says to re-read the official terms.
