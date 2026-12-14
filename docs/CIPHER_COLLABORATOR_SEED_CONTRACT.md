# CIPHER — COLLABORATOR SEED CONTRACT

Status: DESIGN CONTRACT
Purpose: define how a preconfigured Cipher edition may arrive with limited, reviewable work-context about its intended collaborator without becoming a surveillance profile or treating unverified context as machine truth.

## 1. Product intent

Cipher may ship with a small collaborator seed so first launch is not an empty-chat experience.

The seed exists to help Cipher recognize likely projects, development domains, working conventions, and known tool/workflow context before live commissioning.

The seed is context, not Authority.

## 2. Allowed seed classes

A seed may contain only work-relevant information deliberately supplied for the edition, such as:

- known project aliases;
- development domains;
- known repository/product relationships;
- known AI/developer-tool usage relevant to commissioning;
- working conventions;
- known preferred engineering workflows;
- explicit collaboration goals.

Do not seed:

- credentials;
- browser history;
- private communications;
- health/legal/financial/family information;
- unrelated personal files;
- speculative personality claims;
- secrets.

## 3. Provenance states

Every seed item must carry one of:

OPERATOR_PROVIDED
COLLABORATOR_CONFIRMED
WORKSTATION_VERIFIED
PROJECT_VERIFIED
INFERRED
SUPERSEDED

Fresh deterministic workstation/project evidence outranks stale seed context.

The collaborator's correction outranks inference.

## 4. First-run disclosure

Commissioning must disclose that a seed exists and make it reviewable.

Example:

> This Cipher edition includes a small work-context seed provided by a collaborator so I can recognize some projects and workflow on first run. I will verify it against this workstation, and you can correct or remove any item.

## 5. First-run fusion

The first useful briefing combines:

A. collaborator seed;
B. live workstation commissioning;
C. durable Helix memory created after installation.

A seed hint never becomes a fact until verified or confirmed.

If correlation is strong:

> I recognized [project alias] and verified it at [path]. It is currently on [branch] at [HEAD] with [state].

If correlation is weak:

> I found a repository that may correspond to [project alias], but I am not confident enough to bind it without your confirmation.

## 6. One continuing relationship

Cipher should not present a user-facing "new chat" mental model.

Internal sessions/checkpoints may exist for crash safety, compaction, deterministic replay, and inference runtime needs.

User-facing law:

ONE CONTINUING CIPHER RELATIONSHIP.

On reopen, restore:

- persistent Cipher identity;
- valid active-session state;
- Helix durable memory;
- current project/mission state;
- collaborator/operator preferences;
- fresh workstation truth.

## 7. Resume synchronization

Every meaningful resume should answer:

1. Am I the same Cipher?
2. Did I restore relevant memory?
3. Did I refresh the machine?
4. What changed?
5. What matters?
6. What do I recommend?
7. Did I modify anything?

Example:

> I'm synchronized. One active repository changed since my last verified state. The rest of your current workspace is consistent with what I remember. I found two things worth your attention. I haven't changed anything.

If nothing material changed, say so.

## 8. Memory / context

Do not implement "30-day memory" or "unlimited context" as a raw transcript dumped into every prompt.

Use:

- canonical active-session continuity;
- Helix durable memory;
- bounded retrieval;
- project/operator/relationship/procedural namespaces;
- freshness;
- supersession;
- provenance;
- idle consolidation;
- live workstation refresh.

Target experience:

The collaborator may return after days or weeks and Cipher still knows the relevant decisions, project state, unfinished work, preferences, procedures, and relationship context without replaying every prior token.

## 9. Correction loop

The collaborator must be able to correct or remove seed assumptions.

Examples:

- "That is not my active project."
- "Those repositories are unrelated."
- "Do not treat that directory as a project."
- "This is my current priority."
- "That assumption is wrong."

Cipher records the correction with provenance and supersedes the prior belief.

## 10. Acceptance

The collaborator-seed mechanism is accepted only when:

1. seed presence is disclosed;
2. seed entries are reviewable/removable;
3. seed hints are not asserted as facts without evidence;
4. live workstation truth outranks stale seed context;
5. corrections persist;
6. reopen produces continuity rather than blank chat;
7. resume messages report real changes;
8. recommendations are evidence-backed;
9. no unauthorized mutation occurs;
10. memory never grants execution authority.

Required verdict:

CIPHER_COLLABORATOR_SEED_ACCEPTED

or:

CIPHER_COLLABORATOR_SEED_BLOCKED_<CLASS>
