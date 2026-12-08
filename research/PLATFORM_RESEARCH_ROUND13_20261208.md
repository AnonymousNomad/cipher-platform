# PLATFORM RESEARCH — ROUND 13, 2026-12-08

Scope: **the three limits the harness states about itself**, and what the published evidence says about
each. The owner asked for one more round before he sets the master goal, and the harness inspection
produced three questions that the earlier twelve rounds do not answer:

1. how to prove "no external connection" beyond a single process;
2. whether a user-space path boundary is a security boundary;
3. whether "exactly once" is the right claim.

---

## 0. Provenance

| label | meaning |
|---|---|
| OPENED | the page was fetched and read in this session |
| SEARCH-SNIPPET | only the search result text was seen. Two of these pages were fetched and returned navigation chrome only, so they are **not** OPENED |

---

## 1. A user-space path check is a guardrail, not a boundary

This is the finding that should shape the next decision, and it is uncomfortable for the harness.

From a 2026 survey of AI-agent sandboxing on Linux (OPENED):

> Natural-language system prompts, LLM refusal training, and user-space string path checks are
> probabilistic UX guardrails, never security boundaries. Every Linux system executing an AI coding agent
> or MCP server must assume the agent process is already steered by an adversary and enforce deterministic
> containment in Ring 0 VFS mounts, seccomp-BPF, Landlock, network namespaces, and an out-of-sandbox
> credential proxy.

The same source lists the disclosures that make the point, all from 2025 and none needing a kernel bug:

| disclosure | what it was |
|---|---|
| CVE-2025-53773 | a prompt injection in an untrusted README made an agent write `autoApprove: true` into its own workspace settings, enabling arbitrary shell execution |
| CVE-2025-54135, CVE-2025-54136 | the same self-modification escalation through an MCP server rewriting its own config |
| GHSA-6hqx-gqrx-c5r2 | a workspace-scoped agent planted `core.fsmonitor` in `.git/config`, executed later by the developer's own `git status` |
| **CVE-2025-53109, CVE-2025-53110** | **a reference filesystem MCP server checked confinement with naive string-prefix matching — `/home/user/repo-secret` matched `/home/user/repo` — and followed symlinks outside its allowed directories** |
| **GHSA-p9cv-8g75-4xcg** | **a post-validation symlink-swap race bypassed user-space `realpath` checks before `open()`** |
| CVE-2025-6514 | connecting to an untrusted remote MCP endpoint triggered client command injection through a crafted OAuth URL, CVSS 9.6 |

**What this means for the harness, stated fairly.** `resolveInside` is not naive: it resolves relative
paths against the scoped root, it compares **real** paths, and it refuses symlink escapes by default. That
is materially better than the string-prefix pattern that failed in CVE-2025-53109. But it is the same
*class* as GHSA-p9cv-8g75-4xcg: a check performed in user space, then a filesystem call. Between the check
and the open, the filesystem can change.

**The threat model decides whether this matters.** Cipher's harness is built to contain a model that may
be wrong or steered — approvals are bound, writes are one named file, the write path is reversible. It is
**not** built to contain an adversary who already has write access to the workspace and is racing the
checker. As soon as a mission executes workspace code — which the write path does, through its named test —
the second threat model is in play.

So the adjustment is not "rebuild the path check". It is: **name the threat model on the face, and put a
kernel-level layer under anything that executes workspace code.**

## 2. Proving no egress beyond one process

The harness guard already says what it does not cover: sockets opened by a child process. The published
answer on Linux is consistent across sources: an empty network namespace plus a host-side proxy.

- Two shipping agent sandboxes pass `--unshare-net` (`CLONE_NEWNET`), placing the agent inside a network
  namespace containing **only an unrouted loopback interface** — no external NIC, no raw IP, UDP or ICMP
  egress, and no link-local metadata or RFC 1918 reachability (OPENED).
- Policy-controlled access is then granted by a host supervisor that binds an HTTP `CONNECT` and SOCKS5
  proxy on a UNIX domain socket bind-mounted into the sandbox, so the policy decision stays outside.
- The same sandboxes install an in-process `seccomp-BPF` filter and optionally `Landlock`. Two rules are
  worth copying: **block `io_uring_setup`, `io_uring_enter` and `io_uring_register`**, because an
  asynchronous `IORING_OP_SOCKET` or `IORING_OP_CONNECT` bypasses `seccomp` inspection of the `socket()`
  family; and **block `AF_VSOCK`**, which is a transport out of the box.
- The credential rule is the strongest idea in the pattern: **real API bearer tokens stay exclusively
  inside the out-of-sandbox credential-injecting proxy.** The agent never holds the key at all.

**On Windows the answer is weaker, and it is worth knowing that before designing for it.** Microsoft's own
AppContainer documentation describes network isolation with granular grants for Internet, Intranet and
server access (SEARCH-SNIPPET). A Microsoft Q&A answer on Windows Sandbox is blunter: no single documented
Windows client feature provides path-specific policy plus selective IPv4, IPv6 and DNS egress rules plus an
independent per-descendant attestation interface; Windows Sandbox is the closest and still lacks a
documented proof or audit interface (SEARCH-SNIPPET).

**So on this machine today, the honest position is:** the in-process guard is what exists, it states its
own limit, and a mission that spawns a child is outside the proof. The kernel-level pattern is available on
a Linux host — which is a question for the Nomad OS lane, not this one.

## 3. "Exactly once" is the wrong claim; idempotency is the right one

From a workflow-engineering source (OPENED):

> Idempotency does not mean every step executes only once. It means repeat attempts have a known,
> controlled effect.

> A caller may lose its connection before learning what a downstream system did... From the caller's
> perspective, a timeout is uncertainty, not proof of failure.

The design it describes: give each meaningful operation a **stable identity**, **persist its status and
result**, and make retries **check that record before repeating a side effect** — with an atomic operation
or a uniqueness rule for the check-then-create step, because two copies can otherwise both pass the check.
It also separates an attempt from an outcome: several attempts, one intended result.

**Applied to the harness.** The approval seam already has the right shape — a durable record, byte-exact
arguments, an id, a decided_by, a status. What it claims is too strong: it enforces exactly-once against
the ledger and against a process-local in-flight set, and it says so. With thin clients and an OS-level
daemon, a second process can pass the same check. **The claim becomes: an approval executes at most once
per durable record, enforced by an atomic uniqueness rule in the store — not by a set in one process.**

## 4. What this changes for Cipher

1. **Name the threat model on the face.** The harness contains a model that may be wrong or steered. It
   does not contain an adversary racing the checker. Say which one the receipts prove.
2. **Put a kernel-level layer under anything that executes workspace code** — on Linux, an empty network
   namespace, `seccomp-BPF` with `io_uring` and `AF_VSOCK` blocked, `Landlock`, and a host-side proxy.
3. **On Windows, state the egress proof's boundary instead of implying more.** The client OS does not
   document a per-descendant attestation interface.
4. **Replace the exactly-once claim with idempotency** over a durable key with an atomic uniqueness rule.
5. **Keep the credential out of the agent's environment where the host allows it.** A host-side
   credential-injecting proxy is stronger than an environment variable, because the agent never holds the
   key. On this machine the environment variable stays; it is the weaker of the two and it is honest about
   it.
6. **None of this is a rebuild.** Items 1, 3 and 4 are statements and one store rule.

## 5. Still open after this round

- **Whether the Nomad OS host can provide namespaces, seccomp and Landlock.** That is the OS lane's
  question, and it decides whether item 2 is available at all.
- **Whether a host-side credential proxy is worth building** against the simplicity of an environment
  variable. Not decided here.
- **Nothing in this round was measured on this machine.**

## 6. Sources

| # | source | label |
|---|---|---|
| 1 | [Isolating AI coding agents, MCP servers and untrusted code execution](https://raw.githubusercontent.com/MaliParag/trust-chain/main/books/linux/src/chapters/17-ai-agent-sandboxes.md) — the guardrail-not-boundary principle, the 2025 disclosures, the namespace and proxy pattern, the `io_uring` and `AF_VSOCK` rules | OPENED |
| 2 | [Workflow idempotency for reliable execution](https://flowwright.com/blog/workflow-idempotency) — stable identity, persisted status, atomic check-then-create, attempt versus outcome | OPENED |
| 3 | [AppContainer isolation — Win32 apps](https://learn.microsoft.com/en-us/windows/win32/secauthz/appcontainer-isolation) — network and process isolation with granular grants | SEARCH-SNIPPET |
| 4 | [Can Windows provide separate, verifiable isolation?](https://learn.microsoft.com/en-au/answers/questions/6094061/can-windows-provide-separate-verifiable-isolation) — no single documented Windows client feature meets path policy plus selective egress plus per-descendant attestation | SEARCH-SNIPPET |
| 5 | [sandy — Windows sandbox requirements](https://github.com/bisq-network/sandy/blob/main/docs/windows.md) — filesystem confinement by capability and access control entries | SEARCH-SNIPPET |
| 6 | [Sandbox mechanics: namespaces, cgroups and seccomp](https://www.cs.utexas.edu/~witchel/378AC/lectures/950_sandbox_mechanics-slides.pdf) — deny-by-default, what each mechanism bounds | SEARCH-SNIPPET |
| 7 | [Idempotency in Conductor workflows](https://orkes.io/content/idempotency) — idempotency keys at workflow and worker level | SEARCH-SNIPPET |

**Counted: 7 sources. 2 OPENED, 5 SEARCH-SNIPPET.**

**Local evidence this round builds on and does not re-derive:**
`E:\pc-manager\src\harness\egress-guard.mjs` (the stated process-only limit and the re-entrancy fix),
`E:\pc-manager\src\harness\pending-approval.mjs` (the exactly-once claim and its process-level scope),
`E:\pc-manager\src\containment.mjs` and `src\workstation\v0\fs.mjs` (the one path policy and the real-path
comparison), and `research/HARNESS_INSPECTION_20261208.md` (174 of 174 harness contract tests passing).
