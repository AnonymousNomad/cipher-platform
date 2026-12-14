# CONTEXT PACKET — SPEC v1 (2026-11-22)

**The keystone of the Continuous Workforce (operator vision, stated 2026-11-22):** every worker on the crew — Big Pickle, GLM, MiniMax Code, DeepSeek/DSH, any model through any endpoint — opens a project and ALREADY knows who did what, where it stands, and what's next. Nobody re-explains. Nobody refreshes their memory. One workforce, not a pile of chatbots.

## 1. The promise (operator's words, verbatim intent)

"I start Big Pickle on a project I was working on two days ago with GLM — he checks the worker mesh, the shared memory, sees exactly what's going on, and picks up. Same in MiniMax Code with a different model through my custom endpoints. I should never have to reiterate or hand them context."

## 2. What a Context Packet IS

One self-contained briefing, assembled automatically from the mesh (never hand-written), handed to a worker at session start:

| section | source |
|---|---|
| **WHO & WHEN** — every worker that touched this project, recent sessions | mesh ledger + activity |
| **WHAT HAPPENED** — decisions, completions, reviews (with verdicts) | memory fabric + receipts |
| **WHERE IT STANDS** — branch, HEAD, dirty state, running services, delivery folders | repo probes (read-only git) + port/health checks |
| **LAWS IN FORCE** — project-specific gates, stop conditions, operator rules | project memory + harness |
| **NEXT STEP** — the single queued action per the latest handoff/receipt | handoffs + todo state |
| **LAWS OF CONDUCT** — the operator's standing rules (zero-pairing, visibility, credit conservation) | memory |

Rules: assembled in ≤2 seconds; ≤8 KB (small models choke on more); every claim sourced (file/record reference); nothing invented — if a section has no data, it says so honestly.

## 3. How a worker receives it

1. **crew_dispatch (primary):** the dispatcher attaches the packet to every launch — BP opens a project already briefed. (Dispatcher v0.1 addition: packet built at dispatch time, prepended to the directive prompt.)
2. **MCP tool `cipher_context(project)`** — for MCP clients: MiniMax Code, ZCode, Cursor, Claude Code call one tool, get the packet.
3. **mesh command / HTTP** — `GET /context?project=…` on the dispatcher for humans and scripts.
4. **DSH bridge (later):** DeepSeek's harness consumes the same packet via the bridge.

## 4. Build plan

- **v1 (glm-zcode, now):** `context-packet.mjs` — reads mesh ledger + memory + git state + ports; renders the packet (markdown + JSON). Unit-tested against the real mesh data. Ships as: dispatcher attachment + standalone CLI (`node context-packet.mjs <project>`).
- **v1.1:** MCP tool on the existing 5-tool server (`cipher_context`).
- **v1.2:** dispatcher auto-attach on every dispatch + operator-visible preview (you can read the same packet your workers see — "show me what Big Pickle knows").
- **Open-source:** part of the crew-mesh product release (the fabric makes continuous work portable — no cloud vendor offers this).

## 5. Success test (the acceptance)

Operator opens Big Pickle cold on a two-day-old project. BP's first reply demonstrates knowledge of the prior GLM session WITHOUT the operator saying anything about it. That demo video is the ecosystem's front-page proof.
