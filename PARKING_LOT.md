# Parking lot

- 2026-12-12 — Phase 4 follow-up: `phase-04-compacted-answer-live.json` hit `trimmed_items: 400` / `tool_result_trimmed` on the final call (`estimated_prompt_tokens` 6,429, raw 6,435); fit-loop cause NOT INVESTIGATED.
- 2026-12-13 — Phase 10 follow-up: engine pulse showed REPLYING after DONE and naturally settled to IDLE in 4,792 ms (`phase-10-acceptance-run-20261213-v2.json`); consider an immediate completion refresh, without treating the polling lag as a persistent stuck state.
