# Parking lot

- 2026-12-12 — Phase 4 follow-up: `phase-04-compacted-answer-live.json` hit `trimmed_items: 400` / `tool_result_trimmed` on the final call (`estimated_prompt_tokens` 6,429, raw 6,435); fit-loop cause NOT INVESTIGATED.
- 2026-12-13 — Phase 10 follow-up: engine pulse showed REPLYING after DONE and naturally settled to IDLE in 4,792 ms (`phase-10-acceptance-run-20261213-v2.json`); consider an immediate completion refresh, without treating the polling lag as a persistent stuck state.
- 2026-12-13 — Engine evidence exposure: `/v1/memory` reports `model_bytes` and `rss_bytes`, not KV bytes; `state_bytes_measured` is null. The dossier builder now preserves missing measurements as null/NOT_MEASURED; do not invent a KV number.
- 2026-12-14 (D93 installed acceptance): the captured Engine Pulse reads TPS NOT MEASURED while the same turn route reports 7.3 tok/s; reconcile the two telemetry projections in a separate UI-evidence lane. **RESOLVED D95:** client now reads public `tps`; real source/installed renders show 7.6/7.5, full suite zero delta.
