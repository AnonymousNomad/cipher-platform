# Phase 4 — the conversation affordances are WIRED: Steer versus Queue, Side Chat, manual Compact, Fork

**Date:** 2026-12-11
**Status:** IMPLEMENTED, TESTED and MEASURED live against the product own daemon and the real resident.
**PARTIAL: the manual Compact is wired but does not yet reduce the resident own model context, and Side Chat
and Fork are not yet persistent.**
**Companion:** evidence/phase-04-affordances.md is the unit evidence from 2026-12-08, when the mechanisms
existed, were verified, and NOTHING CALLED THEM.

**Evidence:** this file, evidence/phase-04-affordances-live.json
**Probe:** scripts/phase04-affordances-probe.mjs
**Product, uncommitted:** E:/pc-manager/src/harness/conversation-affordances.mjs (new), src/server.mjs, src/http-server.mjs, src/workstation/index.mjs, src/resident.mjs, src/task-context.mjs, tests/conversation-affordances-wiring.test.mjs (new)

## The gap this closed

src/harness/session-affordances.mjs implemented the four affordances and was verified. **Nothing called
it.** There was no steering line anywhere in the product: the word steer appeared only inside that unit.
A message that arrived while a turn was running had exactly one fate, and the platform chose it silently.

## What is wired now

- **The delivery decision.** /api/chat now asks the affordance layer what to do with an incoming message.
  With no turn live it is delivered immediately. With a turn live the operator must say whether the message
  **steers** that turn or **queues** for it, and a message without a mode is REFUSED with 409
  DELIVERY_MODE_REQUIRED_WHILE_A_TURN_IS_LIVE. The platform does not choose.
- **The steer reaches the running turn.** The resident takes the pending steers between its model calls and
  puts them into the conversation as OPERATOR STEER. A steer the turn never got to read is reported as NOT
  SEEN, because a steer the model never read is not a steer.
- **The queue answers.** A queued message waits for the live turn to close, is delivered at that point —
  never during the turn — and then runs as its own turn. A queue that swallowed a question would not be a
  queue.
- **Side Chat and Fork leave the main transcript byte-identical**, proved by digest.
- **A manual Compact is refused while a turn is live**, and writes a checkpoint when it is not.
- **Four bus capabilities**: conversation_affordances (read, class 0), conversation_side_chat,
  conversation_compact and conversation_fork (class 1, the operator approves each). Four routes:
  GET /api/session/affordances, POST /api/session/side-chat, POST /api/session/compact,
  POST /api/session/fork.

## What the live probe measured

Evidence: evidence/phase-04-affordances-live.json. The product own daemon, the certified resident READY
(digest f9dbbe3b), one turn running while three messages arrive against it.

| step | result |
|---|---|
| a message with no delivery mode | **409** DELIVERY_MODE_REQUIRED_WHILE_A_TURN_IS_LIVE, with the two modes named |
| a steer | **202** delivery steer — it reached the running turn |
| a queued message | **202** delivery queued — it waited for the turn to close |
| the live turn answer | Two prime numbers are 3 and 7, and 4 is not prime because it is divisible by 2. |
| steers not seen | **0** — the resident consumed the steer between model calls |
| queued message, delivered after the turn | Now tell me what is 7 times 6. answered with **7 times 6 is 42.**, state observant, no failure |
| side chat / fork / manual compact | 200 each, class 1, the main transcript digest unmoved |

**THE STEER IS PROVED DIRECTLY.** tests/steer-direct-proof.test.mjs drives the resident with an INJECTED
chat and captures the request the model actually receives: it carries exactly one message beginning
OPERATOR STEER, with the operator own words in it. A shorter answer could have been ordinary model
variation, so the request itself is the evidence, not the reply.

**A steer belongs to ONE turn.** The owning turn holds a token; only that token may take the pending
steers. A background turn with no token receives nothing and cannot swallow a steer aimed at the
operator chat turn, and a stale turn cannot close the session that came after it. Both are tests.

**And a control on the live question.** With the steer refused by the body validator in an earlier run
of this probe, the same question was answered in TWO sentences (Two prime numbers are 7 and 13. then
Four is not prime because it has more than two distinct positive divisors). With the steer delivered,
the answer came back as the single short sentence the steer asked for.

**Teardown:** the daemon stopped gracefully, both ports closed, no engine process left.

## Two defects the live run found, and their fixes

1. **The delivery field was refused before the route ran.** src/http-server.mjs allowed only the message
   key on the operator chat body, so a steer and a queued message both came back 400 INVALID_MESSAGE. The
   operator path now accepts delivery and validates it; the GUEST path stays message-only, because a
   guest cannot steer the operator turn.
2. **The queue delivered but never answered.** The first working run recorded queued_delivered 1 with no
   answer anywhere: the message was in the thread and nobody had replied. The queue now runs each queued
   message as its own turn after the live turn closes, and the answers ride on the turn delivery record.

## Tests

- tests/conversation-affordances-wiring.test.mjs — **14 tests**, new.
- tests/steer-direct-proof.test.mjs — **3 tests**, new: the direct steer proof, the ownership proof and the
  stale-turn proof.
- The affordance wiring, the steer proof, the verified unit, the failure-handling and the HTTP suites
  together: **68 of 68**.
- The turn, budget, ceiling, state, compaction, voice, projection, identity, failure-handling and HTTP
  suites: **150 of 150**.
- The 17 harness contract files: **174 of 174**.

## What this does not claim

- **The client does not yet offer these affordances.** They are reachable over the wire and on the bus; no
  button on the face calls them yet, and the face is owner-accepted as it stands.
- **A steer only lands if the turn makes another model call.** A single-call turn that has already called
  the model cannot be steered; the steer is reported as not seen rather than counted as delivered.
- **THE MANUAL COMPACT IS NOT MODEL-CONTEXT COMPACTION, and 4e is PARTIAL on that point.** The
  mechanism is wired and it behaves: it is refused while a turn is live and it writes a checkpoint when it
  is not, and the prefix does not move. But it compacts the CHAT THREAD, whose items are operator and reply
  turns and not archived tool outputs, so it archives nothing and it does not yet reduce the context the
  resident sends. The resident own context is compacted by the window policy (4a). Wiring the manual
  compact to the resident own conversation is the remaining work.
- **SIDE CHAT AND FORK ARE EPHEMERAL.** They return real sessions with real digests, but the sessions live
  in memory: there is no continuation route yet, so a side chat or a fork cannot be resumed in a later
  request. They are reachable and correct, not yet persistent.
- **A queued turn runs after the live turn, in the same request.** Its answer rides on the earlier request
  delivery record, and it is ALSO written into the chat thread as its own record — measured in the probe own
  chat-session.jsonl, whose second line is the queued turn with delivery queued in its turn.started — so the
  answer is retrievable through chat history and is not lost to the caller that got the 202 receipt.
- **A steer only lands if the turn makes another model call.** A single-call turn that has already called
  the model cannot be steered; the steer is reported as not seen rather than counted as delivered.
