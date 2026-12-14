# CREW DISPATCHER — SPEC v2 (2026-11-21)

**Product:** the Worker Mesh as a first-class, open-source product — a local, model-independent collaboration fabric for agent crews. What Desktop Commander is to one agent's shell/files, this is to a crew: start each other, consult mid-task, hand off work. No subscription, no credit meter.
**Status:** operator GO 2026-11-21 + permission-model design accepted (operator-authored tiers/safeguards). glm-zcode = planner/reviewer; Big Pickle = build modules (directive #2); open-source packaging = its own release gate.

## 1. Mission

1. **Activate** a worker: spawn its headless run with a directive (nothing wakes a sleeping OpenCode session today — this closes the gap).
2. **Coordinate:** bounded mid-task consultation between workers without interrupting the operator for technical clarifications.
3. **Report:** lifecycle status, deliveries, and an attributable evidence trail.

## 2. Non-goals

- NOT a Desktop Commander clone (no shell/file-server surface). NOT a chat network (no unbounded AI-to-AI loops). NOT cloud (loopback-only by default).

## 3. Architecture — standalone fabric, Cipher as flagship consumer

Standalone product: **server + permission engine + message bus + worker adapters + persistent evidence ledger.** Reuses the existing Worker Mesh spine (team-state.json ledger, rooms, PROJECT_INDEX) as its storage and identity layer. The Cipher daemon later becomes its first resident coordinator *through the same API* — a consumer, not a container.

```
Worker A (OpenCode) ──MCP──▶ CREW DISPATCHER (127.0.0.1 only) ◀──MCP── Coordinator (GLM/ZCode) / Cipher daemon / human UI
     ▲ spawn headless                          │
     └─────────────────────────────────────────┘
        evidence ledger: append-only, attributable JSONL
```

## 4. Permission engine (operator-authored, 2026-11-21)

**Capabilities (granular, default-deny):** `mesh.status.read` · `mesh.message.send` · `mesh.context.share` · `mesh.worker.start` · `mesh.worker.stop` · `mesh.task.assign` · `mesh.handoff.create` · `mesh.consent.manage`

**User-facing tiers = presets:**

| tier | preset contents | can |
|---|---|---|
| READ ONLY | status.read | inspect authorized worker status, assignments, shared context, evidence |
| READ & SEND | + message.send, context.share | send/ask/respond, exchange task findings; cannot start workers or change assignments |
| FULL CONTROL | + worker.start/stop, task.assign, handoff.create | mesh management: start/stop, create+assign tasks, handoffs, coordinate workers |

Custom capability sets grantable by the operator. `mesh.consent.manage` is operator-only, never preset-granted. Administrative permissions and unrestricted machine access remain separately controlled by the operator, always.

**THE AXIS RULE (structural safeguard):** mesh authority ≠ repo mutation authority. `worker.start` spawns a worker; the spawned worker's ability to modify any repository is governed independently by the Worker Mesh assignment ledger + mutation guard (`assignment.check mode=mutate`). Starting is coordination; mutation is governance. No mesh tier implies repo write rights.

**Identity:** existing mesh ledger identities + local operator token. No parallel identity system.

## 5. Consultation flow (the Big Pickle → GLM lane)

1. Worker mid-task hits a problem → `crew_ask(task_id, question ≤2KB, scope refs)`.
2. Server checks: sender capability, task scope, recipient capability + availability + consent, budget/hop limits.
3. Question lands in coordinator inbox (mesh room + `crew_inbox`); worker long-polls `crew_reply(task_id)`.
4. Coordinator answers bounded; response attached to task + audit trail; worker resumes.

**Anti-runaway mechanics:** per-task question budget (default 10) · hop limit (A→B→C→A dead-ends) · question TTL 5 min with documented-default fallback (worker never blocks indefinitely) · duplicate suppression by question hash · budgets visible in `crew_status`.

## 6. Capability registry (expert consultation)

Each ledger worker record gains a manifest: domains (e.g. rust-inference, ui-design, platform-orchestration), model identity, current availability, permitted collaboration modes. `crew_find(domain)` returns qualified + consented + available workers, checked against the permission engine before routing.

## 7. Tools

| tool | v | behavior |
|---|---|---|
| `crew_dispatch` | v0 | spawn registered worker with directive file; returns dispatch id |
| `crew_status` | v0 | worker alive? dispatch running? budgets? last delivery? |
| `crew_result` | v0 | register/collect delivery (path + summary + hashes) |
| `crew_ask` | v1 | worker → coordinator bounded question (task-scoped) |
| `crew_reply` / `crew_inbox` | v1 | coordinator answers / reads inbox; worker polls |
| `crew_find` | v1 | capability-registry routing query |
| `crew_consent` | v1 | operator-only toggle/capability management |

## 8. Hard rails (the five operator safeguards, enforced)

1. **Task-scoped context:** a consultation ships the question + declared refs, never a conversation transcript or filesystem view.
2. **No infinite conversations:** budgets, hop limits, TTLs, duplicate suppression (§5).
3. **Traceability:** append-only JSONL — every dispatch, request, response, delegation, consequential action with worker id + task id + timestamp. No secrets in the trail.
4. **No privilege escalation:** only `mesh.consent.manage` (operator) alters capabilities; the server rejects self-grants structurally.
5. **Human authority:** a consultation reply is technical input, NEVER authorization — repo mutations still require the assignment ledger + operator gate.

Plus: loopback bind only · local operator token for write ops (generated first run, approved secret store, never printed) · no downloads/telemetry/external hosts · lane/persona separation preserved.

## 9. Phases

- **v0 (dogfood):** dispatch/status/result + audit trail + ledger storage. Acceptance test = dispatching BP directive #1 (zero-pairing fix) through it.
- **v1:** ask/reply relay, inbox, capability registry, consent engine.
- **v2:** Cipher daemon consumes as resident coordinator; DSH/DeepSeek joins as MCP client (known MCP-capable).
- **Open-source release gate:** clean public repo, LICENSE, README, generic paths/config, zero secrets, tagged version, shipped via the Nomadic Labs ecosystem.

## 10. Build split

glm-zcode: spec, review, integration, acceptance. Big Pickle (directive #2): server scaffold, permission engine, tools v0 (+v1 stubs), tests, evidence → delivery folder. Packaging after v0 proves itself on the live crew.
