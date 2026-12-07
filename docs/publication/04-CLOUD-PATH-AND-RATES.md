# 04 - CLOUD PATH AND RATES

Date: 2026-12-06 (restart stamp 20261206T003329Z)
Author: minimax, Worker Mesh assignment pc-manager
Labels: VERIFIED / MEASURED / NOT VERIFIED / BLOCKED

## 1. What was wrong

The NVIDIA compatibility proxy that this desktop app's own nvidia and nvidia-2 providers point at was not running. Both providers are configured with base URL http://127.0.0.1:17865/v1 and nothing was listening on that port. The last line in the previous proxy log is 2026-12-03T17:37:20Z, so the cloud path had been dead for about two days.

Nothing restarted it. There is no scheduled task and no supervisor for this process on this machine. That is the defect: a cloud path that dies silently and stays dead.

## 2. What was done

Started the deployed proxy with the identical node binary and launch pattern recorded in the v5 cutover script.

- node: C:/NomadicLabs/runtime/node-v26.4.0-win-x64/node.exe (v26.4.0)
- script: C:/MiniMaxData/tools/nvidia-openai-compat-proxy.cjs
- pid 17816, listening 127.0.0.1:17865
- logs: C:/MiniMaxData/logs/nvidia-compat-proxy.out-restart-20261206T003329Z.log and the matching .err file
- healthz reports version 7, attemptSilenceKill false, emitsErrorFrames false, commitsNon2xxAsStream false, perAccountMaxInFlight 4

No credential was read, printed or handled. The proxy holds no key of its own; it forwards the authorization header the app already sends. Only the sha256 of the script and the pid were recorded.

## 3. Proof a real cloud model answers - VERIFIED

A child agent was launched on model custom_provider:nvidia/minimaxai/minimax-m3.1-flash, which is this app's own configured default model. It returned:

    CLOUD-PATH-OK MiniMax-M3.1

That is a real NVIDIA-hosted model answering through the app's own connection, over the proxy, after the restart.

## 4. There are two different NVIDIA paths - do not confuse them

(a) This desktop app. Its nvidia and nvidia-2 providers point at the local proxy on 17865, and the proxy forwards to integrate.api.nvidia.com. This path works now.

(b) Cipher Platform's own cloud tier. Its nvidia slot points DIRECTLY at https://integrate.api.nvidia.com/v1 and never uses the proxy. This path has never run.

## 5. Cipher's cloud tier has never executed - MEASURED

- E:/CipherHome/state/cloud does not exist. No provider state, no receipts, no rate table.
- All four slots in src/cloud/providers.mjs have default_enabled false.
- Zero CIPHER_CLOUD_* environment variables are set on this machine. credentialState would report present false for every slot, so every call would be refused with PROVIDER_CREDENTIAL_ABSENT.
- Enabling a slot goes through the cloud-provider-set route, which is operator-authenticated. No model can reach it. That is by design and it is correct.

The four variables the daemon's launching environment needs:

- CIPHER_CLOUD_MINIMAX_KEY
- CIPHER_CLOUD_NVIDIA_KEY
- CIPHER_CLOUD_AMD_PLAN_KEY
- CIPHER_CLOUD_AMD_PLAN2_KEY

Plus the base URL overrides CIPHER_CLOUD_MINIMAX_BASE_URL, CIPHER_CLOUD_NVIDIA_BASE_URL, CIPHER_CLOUD_AMD_PLAN_BASE_URL and CIPHER_CLOUD_AMD_PLAN2_BASE_URL if wanted. Only names are recorded here; no value was read.

## 6. Rate evidence, retrieved 2026-12-06

### NVIDIA - VERIFIED, primary source

NVIDIA's own pages state: 'All models on build.nvidia.com are free to prototype with. Once you hit rate limits, see the Deploy section to use partner endpoints or deploy a NIM locally.' And: 'The free tier runs on rate limits - up to 40 requests per minute (RPM) for most models, with no per-token billing.'

Sources, all carrying the same FAQ text:

- https://build.nvidia.com/models
- https://build.nvidia.com/rate-limits
- https://www.nvidia.com/en-us/data-center/ai-launchpad/

So the per-token rate for this endpoint is 0 USD and the real limit is 40 RPM.

Caveat that matters for a daily driver: NVIDIA says free to PROTOTYPE with. This is a trial and evaluation tier, not a production tier. If Cipher is to be used daily, this endpoint is a prototype lane, not the destination.

### MiniMax - VERIFIED, primary source, but it does not price his key

https://platform.minimax.io/docs/pricing/overview lists pay-as-you-go prices:

- MiniMax-M4: 0.80 USD input, 3.10 USD output per million tokens, 0.05 cache read
- MiniMax-M3.1-Flash: 0.15 USD input, 0.60 USD output per million tokens, 0.015 cache read

These are the public pay-as-you-go prices. Cipher's own minimax slot declares billing_unit M_PLAN with terms 'M Plan usage rules and off-peak pricing', which is a subscription, not a per-token rate. So the published table does NOT price his key. Per-call cost on his M Plan key is not derivable from public pages.

### AMD Token Lab - NOT VERIFIED

- https://notebooks.amd.com/tokenlab requires an AMD AI Developer Program sign-in. No public pricing was reachable.
- A third-party pull request (aaif-goose/goose #13933) states Token Lab does not bill in money, each key gets 5 usage points, and models deduct points per million tokens: 0.28/0.56 input/output for DeepSeek-V4.1-Flash, 0.14/0.28 for DeepSeek-V4-Flash, 0.035/0.07 for the rest.
- A second third-party site states 10 complimentary points and about 20 RPM.
- Cipher's own source says 5 complimentary points with 30 day validity.

The point RATES and the point GRANT conflict across sources, and none of them is AMD. AMD cost stays NOT_REPORTED.

## 7. Why rates.json was deliberately NOT written

The meter in src/cloud/meter.mjs keys the rate table by model id: rates[model].input_per_1m and rates[model].output_per_1m, plus a non-empty unit string. The rate for NVIDIA is uniform across the endpoint, but the model id set is only known from the provider's own catalogue, and Cipher refuses any model that was never discovered.

The proxy's own /v1/models is a static fixture, not NVIDIA's catalogue. Every entry carries the same created timestamp, and it lists a non-chat entry (perplexity-ai/pplx-decider-v1.3) carrying supported_endpoints. It is not evidence of what NVIDIA hosts.

So writing a rate table now would mean inventing the id set. That is exactly the fabrication the goal forbids. The rate table is written from the discovered catalogue once a slot is enabled and a discovery receipt exists. Until then the meter honestly reports cost NOT_REPORTED with reason RATE_NOT_VERIFIED, and a cost ceiling refuses the call rather than guessing.

## 8. What is still needed from the operator

1. Set the four CIPHER_CLOUD_* key variables in the environment that launches the Cipher daemon.
2. Enable the slots he wants, through the operator-authenticated route.
3. Confirm the M Plan per-call terms for his MiniMax key, and the AMD point schedule from his own AMD account page.
4. Decide whether the NVIDIA free tier, which NVIDIA describes as free to prototype with, is acceptable as a daily lane.