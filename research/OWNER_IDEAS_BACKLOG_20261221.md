# Cipher Platform - owner ideas backlog (2026-12-21, from the owner's message)

Captured verbatim-in-intent; nothing here built yet. These are the owner's own ideas to return to after the gaps (engine gates, contest entry).

## 1. Inference controls for local models - research references
The owner wants inference controls in Cipher Platform for the local models, inspired by two projects:
- **ToolNeuron** - https://github.com/kibotu/ToolNeuron (Android, offline, GGUF/llama.cpp: chat, VLM, Stable Diffusion, tool calling, AI personas, RAG knowledge packs, TTS/STT).
- **PocketPal AI** - on-phone local LLM app (iOS/Android), known for inference settings / context management UI.
To do: open both repos, read how they expose inference parameters (temperature, top-p/k, repeat penalty, context size, system prompt, stop strings, seed, etc.), context management (history trimming/summaries), model loading/offload controls; design a Cipher inference-controls panel for local models in the existing face language. RESEARCH - next.

## 2. Built-in tool calling - the model does not call out to the outside
Owner question: does Cipher have tool calling built in so models don't make calls outside, all inside Cipher?
FACT CHECK (verified 2026-12-21): YES, the architecture already is that - the harness exposes SERVICE_TOOLS (context_observe, mission_manifest, registry_snapshot, review/challenge mandates, file_write, terminal_execute, network_probe, credential_read) plus COMPUTER_TOOLS. The model emits a tool call inside its chat reply and the harness executes it through its own capability bus, authority classes, approval ledger and receipts. No third-party tool service.
Remaining gap: a tool-call UI surface in the chat (colored tool-call blocks, results) and a coherent tool-call palette for local models; plus more tools for game-dev (browser, files, git, search).

## 3. UI ideas for the chat screen (theme stays; these are the owner's own ideas)
- **Chat-screen interactive question pills**: when the model has a question, it pops up pill windows in the chat for the operator to click and answer (like a questionnaire inline).
- **Schedule tasks / cron jobs from the chat**: the model can propose a scheduled task; the operator accepts it.
- **Heartbeat / EKG indicator (top-right)**:
  - while talking/chatting/planning: a heartbeat pulse; the EKG line is crystal-clear; color reflects what the model is doing;
  - while actually working (tool calling, debugging, building, searching, thinking): the EKG becomes a spinning translucent orb that reflects the activity.
  - Purple when in plan/daily chat is the current; the owner floats the colour reflecting the model's activity.
- **Colour-coded transcript blocks**: tool calls in one colour, thinking/reasoning in another, answers in another.
- **Readable model reasoning traces** - local AND cloud - with the proper reasoning level per model based on what each model offers (reasoning summary channel / thinking levels).
- Other: model pop-up question pills; cron/heartbeat control.

## 4. Notes
- Owner recalled these in one message 2026-12-21 11:13; asked to save them as something to look into next.
- Related existing record: research/CIRA_INSPIRATION_MUSE_GROKBOT_20261218.md, plans/NIGHT_PLAN_20261220.md (context-management lane), research/MAIN_SEAT_UNCENSORED_RECOMMENDATION_20261220.md.

## 5. Plugin idea (owner, 2026-12-21 ~19:00): "second opinion" plugin using the operator's own logged-in Gemini and DeepSeek chat accounts
Owner's idea: like the browser work he watched in OpenCode, a plugin where Cipher's model opens the built-in browser to his ALREADY-LOGGED-IN Gemini chat (gemini.google.com) and DeepSeek chat (chat.deepseek.com) accounts, asks for a second opinion / help, reads the answer back. Must be designed properly and set up in the harness so the model knows when and how to use it.
- Verified facts (2026-12-21): browser.mjs = open (opens external browser via cmd start)/search/fetch/links (HTTP fetch, no login); browser-dev.mjs = Playwright-core + Edge, LAUNCHES its own headless browser (ephemeral newContext, no persistent profile, no storageState) with open/evaluate/click/type/keys/snapshot/screenshot; it is not yet wired as a model tool in SERVICE_TOOLS; the desktop face has no embedded browser surface (CipherDesktop is one WebView2 on the Cipher face; links open external).
- Gap to design: persistent operator browser profile (or CDP attach to the operator's logged-in Edge) so accounts are already signed in; a model-facing tool pair (ask_gemini / ask_deepseek: send prompt, wait for reply, return text) exposed as harness tools with authority class + approval + receipts; anti-pattern/reliability guards (toS / CAPTCHA / streaming completion detection); clear toggling (plugin enable = it appears in the tool palette; the model knows when to use it via its tool description).
- Legal/ToS: check Google & DeepSeek terms on automated access to the consumer chat apps before building; these are the operator's own accounts.
- Status: idea parked; nothing built. Next candidate after hardening/docs/push and the CIRA build (R10).

