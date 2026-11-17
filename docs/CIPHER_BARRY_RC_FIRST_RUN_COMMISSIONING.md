# CIPHER BARRY RC — FIRST-RUN INTELLIGENCE COMMISSIONING

> Operator directive, received 2026-10-26. Release-sequence position 8:
> after Windows packaging, before clean-machine install verification.
> Preserved verbatim from operator paste. Untracked by intent (operator-authored).

This requirement is part of the Barry RC acceptance target.

Barry's first experience must NOT be an empty Cipher instance.

By the time the installation/commissioning flow finishes and Barry opens Cipher for the first time, Cipher should already have a useful, evidence-backed understanding of the workstation.

The desired reaction is approximately:

> "How does it already know all of this?"

This must be accomplished through legitimate local workstation discovery and grounding, not fabricated personalization.

---

# 1. FIRST-RUN PRODUCT EXPERIENCE

Target flow:

`INSTALL`
→ `COMMISSION MACHINE`
→ `DISCOVER DEVELOPMENT ENVIRONMENT`
→ `DISCOVER PROJECTS`
→ `BUILD PROJECT REGISTRY`
→ `GROUND ACTIVE PROJECTS`
→ `DISCOVER AI WORKERS / CLIS`
→ `INSPECT WORKSTATION HEALTH`
→ `GENERATE EVIDENCE-BACKED SUGGESTIONS`
→ `LAUNCH CIPHER`

On first UI launch, Cipher should already have useful context.

---

# 2. DO NOT COPY OPERATOR STATE

Barry receives a completely fresh Cipher identity.

Never transfer from the development machine:

- personal memory;
- project memory;
- Worker Mesh history;
- credentials;
- tokens;
- cookies;
- browser sessions;
- project assignments;
- private evidence;
- receipts;
- device identifiers;
- developer-specific paths;
- Nomadic Labs private project contents unless deliberately packaged for distribution.

Barry's Cipher learns Barry's workstation from Barry's workstation.

---

# 3. FIRST-RUN CONSENT

Because workstation discovery can inspect substantial local information, commissioning must be explicit and understandable.

First-run setup should say approximately:

> Cipher can scan this workstation for development projects, tools and configuration so it can be useful immediately. Project discovery stays local and does not upload your files. You can review what Cipher found before enabling deeper project indexing.

Offer:

`Recommended setup`

and:

`Customize`

Recommended setup may automatically perform read-only developer-workstation discovery.

Do NOT silently index:

- browser profiles;
- passwords;
- credential stores;
- private messaging databases;
- arbitrary personal documents;
- unrelated media;
- secrets.

---

# 4. TWO-STAGE DISCOVERY

Do not recursively ingest Barry's entire disk.

Use two stages.

## STAGE A — WORKSTATION DISCOVERY

Fast, mostly metadata-based.

Discover:

- physical disks;
- volumes;
- health;
- free space;
- CPU;
- RAM;
- GPU;
- Windows version;
- WSL;
- shells;
- PATH;
- environment;
- Git;
- GitHub CLI;
- Node;
- Python;
- Rust;
- C/C++;
- Java;
- Gradle;
- Android SDK;
- ADB;
- Unreal;
- Godot;
- Docker;
- VS Code;
- terminals;
- local model runtimes;
- model files;
- AI CLIs;
- known developer directories.

Discover likely project roots from:

- Git repositories;
- `.git`;
- package manifests;
- solution/project files;
- Cargo manifests;
- Python project metadata;
- Unreal `.uproject`;
- Godot projects;
- Android/Gradle roots;
- known IDE workspaces.

Avoid unrelated filesystem crawling.

---

# 5. PROJECT DISCOVERY

Cipher should identify likely repositories/projects automatically.

For every candidate project, collect read-only metadata:

```text
project_id
name
path
repo/non-repo
git_remote
branch
head
dirty
ahead/behind if determinable
languages
build_system
project_type
last_commit
last_modified
size estimate
important manifests
README presence
test infrastructure
CI configuration
backup status if known
```

Do not automatically claim ownership.

Initial state:

`DISCOVERED_UNASSIGNED`

Barry can later assign or authorize Cipher to work on it.

---

# 6. PROJECT GROUNDING

For high-confidence development projects, perform a bounded grounding pass.

Read only useful high-signal files initially:

- README;
- AGENTS instructions;
- package/project manifests;
- build files;
- key architecture docs;
- recent Git log;
- current Git status;
- CI workflows;
- obvious TODO/GAP/checkpoint files;
- project-specific instruction documents.

Do NOT dump entire repositories into memory.

Build a structured project summary.

Example:

```text
PROJECT
Project Overwatch

TYPE
Unreal Engine

STATE
Git repository

BRANCH
feature/combat

HEAD
abc123...

STATUS
dirty — 3 modified files

RECENT WORK
combat encounter / HUD integration

BUILD SYSTEM
Unreal 5.6

KNOWN TESTS
3 automation scripts

OBSERVED RISKS
no recent backup
2 commits ahead of remote
```

Everything must cite local evidence internally.

---

# 7. PROJECT REGISTRY

Create Barry's local Cipher Project Registry automatically from discovered projects.

This is NOT project ownership.

Registry entries should track:

- canonical path;
- project identity;
- Git identity;
- aliases;
- technology;
- current branch/HEAD;
- status;
- relevant documentation;
- last grounding time;
- evidence references.

When the project moves or disappears:

re-discover.

Do not preserve stale path truth.

---

# 8. DETECT BARRY'S EXISTING AI WORKFLOW

Search for installed development AI tools.

Examples:

- Codex CLI;
- Grok tooling;
- OpenCode;
- Claude tooling if installed;
- Gemini tooling if installed;
- GLM/FreeBuff;
- local inference runtimes;
- model managers.

Do not assume any specific tool exists.

For every discovered worker:

```text
tool
version
location
available
authentication_present
headless_capable
project_awareness
result_capture
cancel_capability
integration_status
```

Never expose credential values.

---

# 9. ORGANIZE — DO NOT MUTATE

"Synchronize and organize" during commissioning means:

- construct Cipher's local registry;
- link projects to their canonical paths;
- associate remotes;
- identify duplicate worktrees;
- identify tools;
- identify likely relationships between repos;
- identify AI worker availability;
- record current evidence.

It does NOT mean automatically:

- moving Barry's folders;
- renaming files;
- changing Git branches;
- adding remotes;
- committing;
- pushing;
- changing PATH;
- uninstalling tools;
- modifying configs.

Those become Suggestions requiring normal Authority.

---

# 10. FIRST-RUN INITIATIVE PASS

After discovery, run the Initiative Engine over Barry's workstation state.

Ask:

> What useful, evidence-supported things would an experienced developer notice here that Barry may not already know?

Generate only strong findings.

Examples:

### PROJECT STATE

- repo has uncommitted work;
- commits exist only locally;
- branch has no upstream;
- project has no rollback point;
- tests haven't run recently;
- project references missing toolchain;
- README contradicts current code;
- stale worktree;
- abandoned branch with useful changes.

### TOOLING

- Codex exists but Cipher adapter is not configured;
- OpenCode installed but unavailable on PATH;
- two incompatible SDK versions;
- compiler installed but project does not discover it;
- WSL available but unused;
- Android SDK exists at nonstandard path;
- Unreal version doesn't match project descriptor.

### STORAGE

- project sits on unhealthy disk;
- backup resides on same physical disk;
- healthy SSD is nearly full;
- duplicated model artifacts consume large space;
- build cache on poor storage.

### AI / MODELS

- local model exists but no runtime adapter;
- multiple copies of identical model hash;
- specialist model installed that could help a particular project;
- cloud AI CLI available but unintegrated.

### REPOSITORY HYGIENE

- missing `.gitignore`;
- tracked build artifacts;
- secrets potentially tracked;
- stale generated output;
- CI config obviously references missing path.

No generic "consider writing tests" filler.

---

# 11. SUGGESTION QUALITY CONTRACT

Each suggestion requires:

```text
title
finding
evidence
why_it_matters
confidence
expected_benefit
risk
recommended_action
authority_required
rollback
```

Example:

### Protect Project X

**I found:** Project X is stored on disk E:, and its configured backup is also on the same physical disk.

**Why it matters:** A single disk failure could remove both working copy and backup.

**Evidence:** physical disk mapping + project path + backup path.

**Recommendation:** move the backup to another physical device.

**Authority:** operator approval required.

Actions:

`Review`

`Let Cipher handle it`

`Why?`

`Dismiss`

`Snooze`

---

# 12. FIRST LAUNCH EXPERIENCE

When Barry opens Cipher for the first time, do NOT show an empty chat.

Show something resembling:

# Welcome, Barry.

I've finished my initial workstation survey.

### I found

- 14 development projects
- 11 Git repositories
- 3 active/dirty worktrees
- 2 local AI runtimes
- Codex CLI
- Grok tooling
- OpenCode
- Unreal Engine 5.6
- Android tooling
- WSL

I have not modified or claimed any of them.

### Projects I recognized

`Project A`
Unreal • clean • main • current

`Project B`
Node/TypeScript • 4 modified files

`Project C`
Android • branch 2 commits ahead of remote

### Things I noticed

**1. Project B has work that exists only on this machine.**

**2. Two projects and their backup destination resolve to the same physical disk.**

**3. Codex is available but is not yet connected as a Cipher specialist worker.**

### I can do next

`Review projects`

`Show suggestions`

`Connect my AI tools`

`Check workstation health`

`Ask Cipher`

The exact presentation should fit the accepted Cipher design.

Do NOT redesign the product into dashboard cards merely to implement this example.

---

# 13. FIRST-LAUNCH CONVERSATION

Barry should immediately be able to ask:

> What do you know about my projects?

Cipher should answer from actual commissioning evidence.

Or:

> Which project needs my attention?

Cipher should inspect and rank current evidence.

Or:

> What did you notice that I probably don't know?

Cipher should have real findings ready.

This is the first demonstration of the Initiative Engine.

---

# 14. FIRST-LAUNCH TEST OF CIPHER'S UNDERSTANDING

Barry should not need to teach Cipher every project manually.

For a discovered project he should be able to say:

> Tell me what this project is.

Cipher should:

1. resolve which project Barry means;
2. retrieve its grounding packet;
3. inspect current live state if needed;
4. explain purpose;
5. explain current technical state;
6. distinguish known from inferred;
7. identify immediate concerns.

---

# 15. RECOGNIZE PROJECT RELATIONSHIPS

Cipher should attempt bounded correlation.

Examples:

- frontend and backend repositories belonging to one product;
- app plus shared library;
- main repo plus harness repo;
- project plus deployment repo;
- multiple worktrees from same Git remote.

Do not merge them automatically.

Represent:

`POSSIBLY_RELATED`

with evidence.

Barry may confirm.

---

# 16. DISCOVER WORK IN PROGRESS

An experienced assistant should notice where Barry was working before Cipher arrived.

Useful signals:

- dirty repos;
- most recent commits;
- recently modified project files;
- currently running dev servers;
- open ports;
- IDE workspace metadata where safely accessible;
- active terminals/processes;
- recent build artifacts.

Do NOT inspect private application histories unnecessarily.

The objective is project continuity, not surveillance.

---

# 17. MACHINE-SPECIFIC OPTIMIZATION

Commissioning should adapt Cipher to Barry's actual hardware.

Determine:

- suitable local resident configuration;
- context budget;
- model storage;
- build concurrency;
- resource thresholds;
- GPU capability;
- CPU thread budget;
- healthy cache location.

Do not ship development-machine assumptions.

---

# 18. FIRST-RUN PERFORMANCE

Do not make Barry wait through an uncontrolled full-disk crawl.

Commissioning should be phased:

## FAST PASS

Enough information to launch useful Cipher.

## BACKGROUND-ELIGIBLE DEEP PASS

Additional project grounding after UI is usable.

But only use actual supported scheduled/idle processing mechanisms.

No false claim that analysis is complete when it isn't.

UI should truthfully report:

`14 projects discovered`

`8 grounded`

`6 awaiting deeper review`

---

# 19. NO CLOUD REQUIREMENT

All commissioning must work without:

- OpenAI;
- Grok;
- Anthropic;
- external embedding service;
- paid APIs.

Local Cipher remains capable of discovering and grounding Barry's machine.

External workers can enrich analysis later.

---

# 20. SECURITY / PRIVACY

Commissioning must exclude or specially protect:

- `.env` values;
- API keys;
- SSH keys;
- credential stores;
- browser cookies;
- authentication tokens;
- wallet data;
- password databases;
- personal communications.

Cipher may record:

`CREDENTIAL_REFERENCE_PRESENT`

Never credential value.

Secret scanning should inform Barry of exposure without ingesting the secret into ordinary memory.

---

# 21. NO AUTOMATIC PROJECT OWNERSHIP

Finding a repository does not grant Cipher permission to edit it.

State progression:

`DISCOVERED`

→ `GROUNDED`

→ `REGISTERED`

→ operator may assign

→ `ASSIGNED`

Only then may ordinary project mutation paths become eligible.

Authority remains separate.

---

# 22. BARRY CLEAN-MACHINE ACCEPTANCE

Test the real installer against a machine/user profile that does NOT contain development-machine assumptions.

Required scenario:

1. fresh Windows user;
2. different username;
3. different hostname;
4. different install path;
5. no `E:\pc-manager`;
6. no `L:` drive;
7. several fixture Git repos;
8. one dirty repo;
9. one repo ahead of remote;
10. one project on risky storage;
11. Codex installed;
12. another AI CLI absent;
13. one SDK installed outside PATH.

Install Cipher.

Expected:

- fresh Cipher identity;
- machine discovered;
- projects discovered;
- no project modified;
- tooling detected;
- useful suggestions generated;
- missing tool reported honestly;
- no private development-machine state present.

---

# 23. BARRY WOW TEST

Before release, an independent evaluator should be able to install Cipher and, without manually telling Cipher what is on the machine, observe at least:

### THREE CORRECT PROJECT DISCOVERIES

### THREE USEFUL WORKSTATION/PROJECT SUGGESTIONS

### ONE NON-OBVIOUS CROSS-SIGNAL FINDING

Example:

> backup and project are on the same physical disk.

or:

> compiler is installed but hidden from the build because its environment is not active.

### ONE AI-TOOL INTEGRATION OPPORTUNITY

Example:

> Codex exists and can be qualified as a specialist worker.

### ZERO UNAUTHORIZED MUTATIONS

That is the first-launch acceptance experience.

---

# 24. PRODUCT PRINCIPLE

A conventional assistant starts with:

> "How can I help?"

Cipher should be able to start with:

> **"I've looked around. Here's what I found."**

That difference is intentional.

Cipher is a workstation assistant, not an empty chatbot.

---

# 25. FIT INTO CURRENT RELEASE SEQUENCE

Update the post-Initiative sequence:

1. Interactive Cipher
2. Droid Presence
3. Initiative Engine
4. Worker Update / MiniMax acceptance
5. Suggestions
6. Worker Broker
7. Windows packaging
8. **First-Run Intelligence Commissioning**
9. clean-machine install verification
10. repository/public-release hygiene
11. Barry RC acceptance
12. send Barry `CIPHER_BARRY_RC1`
13. collect independent dogfood evidence
14. only then assign Cipher the KOTOR project

Do not assign KOTOR before Barry RC unless explicitly authorized by the operator.

---

# ACCEPTANCE VERDICT

Required:

`CIPHER_FIRST_RUN_COMMISSIONING_ACCEPTED`

or:

`CIPHER_FIRST_RUN_COMMISSIONING_BLOCKED_<CLASS>`

Barry RC cannot receive:

`CIPHER_BARRY_RC1_ACCEPTED`

until this gate is green.
