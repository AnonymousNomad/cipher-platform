# Phase 6 entry gate — the official terms, re-read

**Date:** 2026-12-08 · **Status: READ — four pages OPENED, one AMD statement stays a search snippet**
The phase's entry gate says to re-check the official terms before building. This is that reading.

## What was opened, and what it says

| provider | source | provenance | what it says |
|---|---|---|---|
| MiniMax | `platform.minimax.io/docs/guides/rate-limits.md` | **OPENED**, HTTP 200, 4,336 B | LLM table: MiniMax-M4, MiniMax-M3.1-Flash and MiniMax-M3 — **200 RPM, 10,000,000 TPM** |
| MiniMax | `platform.minimax.io/docs/m-plan/faq.md` | **OPENED**, HTTP 200, 12,301 B | M Plan is "designed for individual, interactive developer use"; "Pay-as-you-go is recommended for production use"; M Plan API keys and standard pay-as-you-go API Keys "cannot be used interchangeably"; 5-hour and weekly usage windows with no carry-over; throttling "typically recovering within about one minute"; "Keep it secure; do not share it or commit it to a code repository" |
| MiniMax | `platform.minimax.io/docs/api-reference/errorcode.md` | **OPENED**, HTTP 200, 4,997 B | 1002 rate limit · 1045 task concurrency · 2045 rate growth · 2056 usage limit exceeded ("wait for the resource release in the next 5-hour window") · 2062 M Plan rate limit reached · 2067 usage limit reached and credit auto consumption is off · 1008 insufficient balance · 2053 insufficient credit · 2022 / 2061 / 2068 / 2069 model not available to this plan |
| MiniMax | `platform.minimax.io/docs/m-plan/usage-rules.md` | **OPENED**, HTTP 200, 3,460 B | "Usage limits and request rate limits are separate... A rate limit does not mean you have reached your usage limit." |
| NVIDIA | `build.nvidia.com/rate-limits` | **OPENED, with a caveat**: the page renders a 404 section; its own FAQ block carries the text | "The free tier runs on rate limits - up to 40 requests per minute (RPM) for most models, with no per-token billing. Your personal rate limit is shown in the top-right of the dashboard." "All models on build.nvidia.com are free to prototype with." |
| AMD | `developer.amd.com/cloud-credit` and `/cloud-credit/` | **NOT OPENED**: both URLs returned the AI Developer Program home page | The Token Lab terms were seen only as a **SEARCH-SNIPPET** from AMD's own domain: "Eligible AMD AI Developer Program members receive 5 complimentary Token Lab points with 30 day validity upon account activation... Token Lab usage is measured in points. Points consumed depend on the selected model and its applicable usage rate, as displayed on the platform." |

## What changed in the product because of this reading

- The MiniMax slot's terms now say what the pages say: individual interactive developer use, pay-as-you-go
  recommended for production, 200 RPM and 10,000,000 TPM, 5-hour and weekly windows with no carry-over, and
  that a rate limit is not a usage limit. The old string mentioned "off-peak pricing", which none of the pages
  read states.
- The NVIDIA slot's terms now quote NVIDIA's own FAQ wording ("up to 40 requests per minute for most models
  with no per-token billing; the account rate limit is shown in the dashboard") in place of the earlier
  secondary "about 40 requests per minute".
- The AMD slot's terms keep 5 points / 30 days and add that the per-model usage rate is shown on the platform.
  The figure remains a snippet, not an opened page.

## What this reading does not establish

- **AMD's base URL** (`https://api.tokenlab.amd.com/v1`) is still not AMD-official: the Token Lab page sits
  behind an account sign-in. It is corroborated by the AMD developer community and by third-party trackers,
  which is not confirmation.
- **"10 points / 20 requests per minute per key / extendable once by 15 days"** come from an AMD community
  post and third-party trackers. AMD's own indexed page says 5 points. Neither the 20 RPM nor the extension
  was read from AMD.
- **NVIDIA's per-account limit** is shown in the operator's dashboard. The platform cannot know it, so it
  never asserts one; a 429 with its retry-after is the honest surface.
- **Pay-as-you-go token pricing** for MiniMax was not read here. The slot is an M Plan key and is metered in
  M Plan units.

## The licence gate

No redistribution, embedding or commercial packaging is in scope for this phase, so no licence text was read
for it. The M4 licence question (D30) is unchanged: M4 has no published licence text, and the precedent read
on 2026-12-08 is the M3.1-Flash Community License.
