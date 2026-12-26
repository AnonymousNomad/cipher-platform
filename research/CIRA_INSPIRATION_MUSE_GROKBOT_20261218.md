# CIRA inspiration research — Meta Muse and xAI Grok Bot

**2026-12-18 · research note at the owner's request, for the CIRA design. Nothing below is implemented.**

Provenance labels: **OPENED** = page fetched and read this session; **SEARCH-EXTRACT** = page body read through the search tool's extraction; **SECONDARY** = third-party summary, not a primary source, unverified.

---

## 1. Meta Muse — what it is, what it is used for, how it operates, abilities

**What it is**
- Meta's **personal AI agent**, launched 8 September 2026 (about.fb.com newsroom, SEARCH-EXTRACT); in the EU from 7 December 2026, India 15 December 2026 (newsroom, SEARCH-EXTRACT). Tagline: "AI that gets it done."
- Powered by **Muse Spark**, "Meta's most capable model to date, built for real-world agentic work" (newsroom, SEARCH-EXTRACT).
- Positioned against chatbots: "It doesn't just answer questions, it actually does the work."

**What it is used for** (official FAQ, SEARCH-EXTRACT): answer questions, complete tasks, browse the web, make purchases, generate images, create documents, connect apps via Connectors, set reminders, track goals, monitor things in the background. Consumer life-and-work tasks: email, calendar, travel, shopping, research (secondary examples).

**How it operates**
- **Muse Secure VM** (ai.meta.com/muse, SEARCH-EXTRACT; muse.ai/security-and-privacy, OPENED): a persistent, isolated Linux computer in the cloud with a full browser, storage, CPU and memory, **shared by the user and the agent**; the user can **intervene at any point**. Work continues after the app is closed; it comes back when something changes or needs approval.
- **Goal -> action plan -> progress**: give a goal or a task, it builds an action plan, tracks progress and proactively takes tasks off the plate; learns and suggests ideas under the user's direction.
- **Memory you control** (security page, OPENED): remembers what matters; the user can read, edit, delete or ask it to forget.
- **Sentinel — a separate permission agent** (security page, OPENED): "Every interaction with the outside world runs through a Sentinel, which is a separate agent from your Muse. Muse proposes actions, but only Sentinel can grant permission to perform an action." It asks the user for approval when needed (e.g. before sending an email or making a purchase).
- **Secure Credentials Store** (OPENED): credentials stored outside the model; Muse can complete an authorised action **without the AI model seeing the password**. Checkout uses Link by Stripe one-time card numbers so the real card stays private.
- **Connectors** with per-connector permissions the user sets (OPENED); **builds its own tool** if a task needs one that doesn't exist (SEARCH-EXTRACT).
- **Surfaces**: Muse app on mobile and desktop, WhatsApp, message or voice mode (SEARCH-EXTRACT). Free with limits; paid subscription tiers (newsroom, SEARCH-EXTRACT).

**Abilities checklist:** web browsing, multi-step task execution, connectors, background/async work, goals + plans + reminders, memory, document and image generation, purchases with approval, voice.

**What is not public:** the internal harness, agent loop, tool protocol and scheduling internals are not documented in what we opened. Third-party security commentary (reports of permissive defaults, a vulnerability report) is SECONDARY and unverified here.

---

## 2. xAI Grok Bot — what it is, what it is used for, how it operates, abilities

**What it is**
- Launched 11 August 2026 (x.ai news, OPENED): **"your team of always-on agents"** — AI teammates you can give real work to. Beta for SuperGrok / Cursor subscribers, desktop and iOS (OPENED).
- Built as an internal prototype first; teams used Bots for sales outbound, marketing campaigns, office operations, bug fixes (OPENED).

**What it is used for**
- End-to-end multi-step jobs across apps, inboxes and websites: sales Bot updating the CRM with call notes and drafting follow-ups; ops Bot seating new hires and processing invoices from Gmail; engineering Bot reproducing a bug in the product UI, filing the ticket, handing the fix to a debugging Bot (OPENED). Docs examples: decks, campaigns, calendar sync, inbox sorting, weekly plans, project updates.

**How it operates**
- **A computer of its own (shared)**: Bots share a persistent cloud computer with a **browser, filesystem and terminal**; files persist between tasks; **each Bot gets its own screen** so several work at once, and the user can **watch any screen live**; a sign-in by one Bot signs the others in (how-grok-bot-works, OPENED).
- **Named durable teammates**: a Bot has a name, a job, its own conversation and working context that develops over time (bots doc, OPENED).
- **Primary Bot + specialist Bots**: a chief-of-staff sits on top with a specialist per lane; **Bots message each other and share context in threads**; group chats where Bots pass work, assign ownership and pull the user in only for judgment calls (news OPENED).
- **Memory** (how-it-works, OPENED): each Bot has its own memory — preferences, rules, a **dated work log**; a few shared facts about the user (name, time zone); the user can ask it to remember, fix or forget; logins and cards stay out of memory (in Vault).
- **Skills and routines** (skills doc, OPENED): a **skill** is a reusable set of instructions (when to use it, inputs and access, sequence of work, validation, what to return, what requires approval); a **routine** tells a Bot **when** to run a workflow — **on a schedule or when an event happens in an app**; test before enabling; **teach a workflow by demonstration** (records visible computer interaction up to 10 minutes); skills shared across Bots / team.
- **Auto Review and approvals** (how-it-works + approvals doc, OPENED): checks each action before it runs a command, uses an app or uses the computer; most actions go ahead on their own; when one needs the user, an **approval card** shows the action and its details and waits. **Custom rules in plain words** ("send an email" -> Ask first / Allow automatically). Card answers: **Allow once / Always allow (saves a rule) / Deny**; warnings like "This can't be undone"; cards raised by background work **expire after 30 minutes**, chat-raised cards do not; **outside text never counts as the user's request**.
- **Vault / Secure Form / 1Password** (OPENED): credentials go into the page **by reference** so the Bot does not read them; a saved card fills at checkout; API keys come through a secure secret card hidden from chat; for SSO/passkey/CAPTCHA the Bot **hands the user the computer** ("Open computer" -> "Take control" -> tell the Bot to continue).
- **Proactive initiative** (initiative doc, OPENED): the primary Bot spots work and **offers** (a suggested-routine card — it never creates a routine on its own), flags app problems, follows up, can move its own report-only routines onto event triggers; periodic check-ins read connected apps, memory and routines, and stay quiet when nothing is worth raising.
- **Extensibility**: plugins and custom MCP servers; can hand coding work to Grok Build cloud agents and attach results; app catalog (Slack, Notion, Google Drive, Gmail, Google Calendar, Granola, ...) (OPENED).
- **Surfaces**: desktop, mobile, Slack, X; call or voice note a Bot (OPENED).

**What is not public:** the internal harness implementation, model, storage and scheduling internals.

---

## 3. What we take into CIRA

| Idea (source) | CIRA adoption |
|---|---|
| Sentinel: a separate agent grants every outside action; the agent proposes, the guard permits (Muse) | A CIRA **Gate** layer — separate from the CIRA proposing model — built on Cipher's authority classes + pending ledger + an auto-review rules engine; outbound and side-effecting actions pass through it; the operator is looped in for approvals |
| Credentials never seen by the model, used by reference (Muse Secure Credentials Store; Grok Bot Vault / Secure Form) | Cipher already keeps keys out of the model (USER-scope env, named only); CIRA sees secret **names**, capabilities inject values; a Vault-style store and by-reference login fill are the extension |
| Persistent dedicated computer shared by user and agent, intervene any time (Muse Secure VM) | CIRA's persistent workspace + Cipher's sandbox/AppContainer + computer-use overlay with human takeover (overlay built, D123; takeover UX to design) |
| Goal -> action plan -> progress tracking (Muse) | CIRA matters carry a plan + progress; the operator sees them |
| Memory you control: read, edit, delete, forget (Muse) | CIRA memory commands through chat, every edit receipted |
| Builds its own tool when a task needs one (Muse) | CIRA can author a skill or plugin under approval and provenance (ties to R5) |
| Connectors with per-connector permissions (Muse) | Capability grants scoped per service/connector |
| Primary Bot (chief of staff) + specialist Bots, messaging each other (Grok Bot) | CIRA is the chief of staff; specialist **task sessions** (R1 background subagents, one job per role) report back; inter-agent messages kept in threads with receipts |
| Shared persistent computer with per-Bot screens, live watch (Grok Bot) | Shared workspace for task sessions; each task has its own session log/screen entry in the face |
| Per-Bot memory: preferences, rules, dated work log + shared user facts (Grok Bot) | CIRA memory split the same way: shared operator facts, CIRA rules/preferences, dated work log (= receipted actions) |
| Skills (6-field schema) + routines on schedule or event trigger; test before enabling; teach by demonstration (Grok Bot) | CIRA skill schema with those fields; routine trigger kinds schedule/event; mandatory test run; teach-by-demo via computer-use capture (later) |
| Auto Review + plain-word rules (Ask first / Allow automatically) + approval card semantics (Allow once / Always allow / Deny; warnings; background-card expiry) (Grok Bot) | CIRA auto-review rules engine wrapping the pending ledger; plain-language rules; card fields and expiry per origin |
| Proactive check-ins that offer and never auto-create (Grok Bot) | CIRA heartbeat: suggests routines/tasks, never creates without the operator's yes; quiet when nothing |
| Plugins + custom MCP servers; hand coding work to cloud agents (Grok Bot) | R5 ecosystem + existing cloud delegation (D118–D121) under the operator's ceilings |

**What stays ours (differentiators):** local-first sovereignty (works with no cloud; cloud is an operator-picked metered escape hatch); authority classes 0/1/2 with standing grants and a durable pending ledger; receipts with evidence hashes on every action; honest NOT_MEASURED / NOT_REPORTED states; one identity across model switches; resource discipline (Worker Mesh leases, 6 GB card); our Worker Mesh crew coordination.

**Not adopted now:** payment automation / one-time cards (no payments feature in Cipher), phone calling, consumer hardware, WhatsApp/mobile surfaces.

---

*Sources opened or extracted this session: ai.meta.com/muse (SEARCH-EXTRACT), about.fb.com/news/2026/09/introducing-muse-personal-ai-agent/ (SEARCH-EXTRACT), muse.ai/security-and-privacy (OPENED), x.ai/news/introducing-grok-bot (OPENED), docs.grok.com/grok-bot/overview, /how-grok-bot-works.md, /skills-routines-and-automations.md, /initiative.md, /approvals-security-and-privacy.md, /bots, /chat-and-collaboration (OPENED).*
