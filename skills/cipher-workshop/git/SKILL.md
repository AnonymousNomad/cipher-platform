---
name: git
description: Source control inspection and commit — use when Cipher must read a repository's status, history, diffs, worktrees or refs, or record a local commit.
---

# Git

**TOOL** — Git 2.54.0.windows.1, executable `C:\Program Files\Git\cmd\git.exe` (verified: `git --version` → `git version 2.54.0.windows.1`). GitHub CLI `gh` 2.98.0 at `C:\Program Files\GitHub CLI\gh.exe`. Both run through `execFile` with an argv vector — never a shell string. **Verified on this machine:** `E:\pc-manager` is **not** a Git repository — `git -C E:\pc-manager status` exits **128** with `fatal: not a git repository (or any of the parent directories): .git`. Always resolve the repository root before acting.

**USE WHEN** — the operator asks about a repository's state ("what changed", "what is the branch", "what did you break"), when Cipher must read history or diffs to explain a change, when it must stage and commit an approved edit, or when it must detect drift between two refs. Git is the **only** source of truth for "is this file tracked, modified, staged, or untracked".

**DO NOT USE WHEN** — the question is about files, not revisions (use `fs.read` / the workspace capability; Git cannot see untracked-file contents). Do not use Git for remote work (fetch/push/PR) — that is Tier 3 network egress and belongs to the `gh`/remote lane, not here. Do not use `git` to move a repo between drives (copy the directory). Do not use it as a file-archiving tool (`git stash` is a working-tree mutation, not a backup). Do not use `git config --global` to "fix" identity — that mutates the operator's global config outside Cipher's workspace.

**INPUTS** — a **repository root path** (absolute, existing on a local volume); optionally a **ref** (branch, tag, or full 40-char SHA), a **pathspec** relative to the repo root, or a **commit message**. Refs must be resolved with `rev-parse --verify` before use; a ref that does not resolve is a hard failure, not an empty result. Never accept a path outside the repository root. **Identity:** this machine *does* have a global Git identity configured (`git config --get user.name` → `Neuro_Nomad`), so a commit without an explicit `-c user.name=` would silently inherit it. Cipher must always pass `-c user.name=… -c user.email=…` on `commit` so the authorship is deterministic and independent of the operator's global config.

**SAFE COMMANDS / INTERFACE** — all argv vectors, executed with `cwd` unset and `-C <repo>` always present (never `cd`):

Read-only (Tier 0):
```
['git', '-C', '<repo>', 'rev-parse', '--show-toplevel']
['git', '-C', '<repo>', 'rev-parse', '--verify', 'HEAD']
['git', '-C', '<repo>', 'status', '--porcelain=v2', '--branch']
['git', '-C', '<repo>', '-c', 'core.untrackedCache=false', '-c', 'status.showUntrackedFiles=all', 'status', '--porcelain=v1']
['git', '-C', '<repo>', 'diff', '--stat']
['git', '-C', '<repo>', 'diff', '--', '<pathspec>']
['git', '-C', '<repo>', 'diff', '--staged', '--', '<pathspec>']
['git', '-C', '<repo>', 'log', '-n10', '--pretty=format:%h\t%H\t%an\t%ad\t%s']
['git', '-C', '<repo>', 'show', '--no-patch', '--format=%H %s', '<sha>']
['git', '-C', '<repo>', 'cat-file', '-t', '<sha>']
['git', '-C', '<repo>', 'branch', '--show-current']
['git', '-C', '<repo>', 'worktree', 'list', '--porcelain']
['git', '-C', '<repo>', 'stash', 'list']
['git', '-C', '<repo>', 'remote', '-v']
['git', '-C', '<repo>', 'config', '--get', 'user.name']
['git', '-C', '<repo>', 'reflog', '-n10']
['git', '-C', '<repo>', 'ls-files', '-z']
['git', '-C', '<repo>', 'merge-base', '--is-ancestor', '<a>', '<b>']
['git', '-C', '<repo>', 'for-each-ref', '--format=%(refname:short)', 'refs/heads/']
['git', '-C', '<repo>', 'tag', '--list']
['git', '-C', '<repo>', 'rev-list', '--count', 'HEAD']
['git', '-C', '<repo>', 'show', '--stat', '--oneline', '<sha>']
['git', '-C', '<repo>', 'diff', '--name-status', 'HEAD~1..HEAD']
['git', '-C', '<repo>', 'status', '--porcelain=v2', '--branch', '--untracked-files=no']
['git', '-C', '<repo>', 'check-ignore', '-v', '<path>']
```

Mutating (Tier 2 — reversible):
```
['git', '-C', '<repo>', 'add', '--', '<pathspec>']
['git', '-C', '<repo>', '-c', 'user.name=Cipher', '-c', 'user.email=cipher@localhost', 'commit', '-m', '<message>']
```

Arguments Cipher MAY pass: `-C <repo>`, `-n<count>`, `--porcelain=v2`, `--pretty=format:...`, `-- <pathspec>`, `-c <key>=<value>` for read-only config overrides, `--no-patch`, `--stat`, `--staged`, `--is-ancestor`.

Arguments Cipher MUST NOT pass or commands it must never run:
- `push`, `pull`, `fetch`, `clone`, `remote add/remove/set-url` — network + remote mutation (Tier 3).
- `reset --hard`, `checkout -- .`, `clean -f`, `restore --source`, `branch -D`, `rebase`, `filter-branch` — destructive working-tree or history rewrites.
- `config --global`, `config --system`, `credential.*` writes — mutate operator state outside the workspace.
- Any `--exec`, `--upload-pack`, `-c core.pager=...` that could execute an arbitrary command.
- Never a shell string: no `cmd /c git ...`, no `&&` chaining, no redirection.
- Never let Git prompt: set `GIT_TERMINAL_PROMPT=0` in `env` for every invocation, so a credential request fails fast instead of hanging the Resident.

**OUTPUT** — `--porcelain=v2 --branch` is the stable machine format. Header lines start with `#` (`# branch.oid <sha>`, `# branch.head <branch>`); entry records start with `1` (ordinary change), `2` (rename/copy), `u` (unmerged), `?` (untracked). Each `1` record is space-separated: `1 <XY> <sub> <mH> <mI> <mW> <hH> <hI> <path>` — `XY` is the index/worktree state pair (`A.` = added to index, clean worktree; `M.` = modified in index; `.M` = modified in worktree). Paths are relative to the repo root. **Trap (verified on a fresh repo):** an **unborn branch** prints `# branch.oid (initial)` — `(initial)` is **not** a SHA. Any code that assumes `branch.oid` is a 40-hex string will mis-parse it; a repo with no commits has no `HEAD` at all. **Trustworthy:** `branch.head`, the `1`/`?` records, `rev-parse HEAD`, `cat-file -t`, `merge-base --is-ancestor` (exit code only). **Noise:** `git status` human output (localised, unstable), `--porcelain=v1` `??` counts when untracked dirs are collapsed (use `status.showUntrackedFiles=all` + `core.untrackedCache=false` to make the count deterministic), author date formatting, and the trailing "Exiting, please wait..." chatter from Git-for-Windows hooks.

**FAILURE MODES** —
- Not a repository → exit **128**, stderr `fatal: not a git repository (or any of the parent directories): .git`.
- Bad/missing ref → exit **128**, stderr `fatal: Needed a single revision` (`rev-parse --verify refs/heads/nope`). `merge-base --is-ancestor` returns **1** for "not an ancestor" — that is a *result*, not an error.
- Empty repository (no commits) → `rev-parse HEAD` exits **128**; `rev-parse --verify HEAD` is the only correct probe for "has this repo ever committed".
- Missing path or bad option → exit **128** with `fatal: ambiguous argument` / `error: unknown option`; the usage text is not an error signal.
- Lock contention → `fatal: Unable to create '<path>/.git/index.lock': File exists.` followed by `Another git process seems to be running in this repository, or the lock file may be stale` (exit 128). Do not delete the lock blindly — a Git process may be alive.
- `safe.directory` refusal → `fatal: detected dubious ownership in repository` (exit 128) on a repo owned by another SID.
- Credential prompt hang → Git blocks on stdin; prevented by `GIT_TERMINAL_PROMPT=0` (the process then exits 128 with `could not read Username`).
- Detached HEAD → `# branch.head (detached)` in porcelain v2; `branch --show-current` prints an empty line. This is a *state*, not an error.
- `fatal: ... is outside repository` → the pathspec escaped the repo root (a `..` path or an absolute path from another tree). Never widen it — resolve the path inside the repo instead.
- `fatal: ... is a shallow repository` → a shallow clone has truncated history; `git log` cannot see past the graft point. Report the shallow depth, do not "fix" it with a fetch.
- `warning: LF will be replaced by CRLF in <path>` → the `core.autocrlf` filter is active; the file's bytes on disk differ from the blob. The blob hash (from `cat-file`) is the truth, not the working-tree bytes.
- `error: Your local changes to the following files would be overwritten by checkout` → a mutating checkout was refused because the worktree is dirty. Resolve the conflict explicitly; never pass `-f`.

**DIAGNOSIS** — first separate *wrong directory* from *wrong command*: run `rev-parse --show-toplevel`; exit 128 with `not a git repository` means the path is not a repo (or is a subdirectory of one that was not passed with `-C`). Exit 128 with `Needed a single revision` means the repo is fine and the **ref** is wrong. Distinguish *clean tree* from *untracked noise*: a repo whose only records are `?` is **tracked-clean** — `git.mjs` in this repo already treats `??`-only output as not-dirty. Distinguish *staged* from *unstaged* by the `XY` pair, not by `git status` prose. If `status` counts flap between calls, the untracked cache is racing — force `-c core.untrackedCache=false -c status.showUntrackedFiles=all`. Distinguish *no commits yet* from *broken repo*: `# branch.oid (initial)` plus exit 128 from `rev-parse --verify HEAD` is an **unborn branch** — a valid, empty repository, not a failure.

**VERIFICATION** — a Git action is proven only by re-reading state after the call, never by exit code alone. After `commit`: re-run `['git','-C','<repo>','rev-parse','HEAD']` and confirm the SHA **changed** from the pre-commit value, then `['git','-C','<repo>','show','--no-patch','--format=%H %s','HEAD']` and confirm the subject matches the intended message, then `['git','-C','<repo>','status','--porcelain=v2','--branch']` and confirm the staged records for those paths are gone. After `add`: confirm the path now appears with index state `A.`/`M.` in porcelain v2. A commit that exits 0 but leaves the same `HEAD` SHA is a **no-op commit** (`nothing to commit`) and must be reported as such, not as success.

**ROLLBACK** — `commit` is reversible locally: `['git','-C','<repo>','reset','--soft','<pre-commit-sha>']` un-does the commit while keeping the index and worktree exactly as they are (safe — it does not touch file contents). Do **not** use `--hard` as a rollback: it destroys uncommitted work. `add` is reversible with `['git','-C','<repo>','reset','--','<pathspec>']` (mixed reset of the index only; worktree untouched). `reset --soft` does **not** restore the reflog timestamp or any signed/annotated tag — if a signed tag was pushed, the local undo is not a full undo. **Cannot be rolled back by Cipher:** anything already pushed to a remote, and any object garbage-collected after a `git gc`; and a `reset --hard`/`clean -f` already executed — file contents are gone.

**AUTHORITY** —
- **TIER 0 OBSERVE** — `rev-parse`, `status`, `diff`, `log`, `show`, `cat-file`, `worktree list`, `stash list`, `remote -v`, `config --get`, `reflog`, `ls-files`, `merge-base --is-ancestor`, `branch --show-current`. Set `GIT_OPTIONAL_LOCKS=0` in `env` so a read cannot refresh/write `.git/index`.
- **TIER 1 ADVISE** — proposing a commit message, proposing a branch name, proposing which paths to stage. Cipher produces the recommendation; the operator decides.
- **TIER 2 REVERSIBLE CONTROL** — `add`, `commit`, `checkout <ref>` (working-tree change, reversible), `stash push`, `reset --soft`/`--mixed`, `branch` creation/deletion of a local branch. Requires a grant or one-shot approval, and the rollback vector must be captured **before** the call (the pre-`HEAD` SHA).
- **TIER 3 PRIVILEGED/HIGH IMPACT** — `push`, `pull`, `fetch`, `clone`, `rebase`, `reset --hard`, `clean -f`, `filter-branch`, `remote` mutation, `gh` PR/issue/release creation, `gh auth login`. Explicit approval every time, no standing grant.
- **TIER 4 FORBIDDEN BY DEFAULT** — `push --force` / `--force-with-lease` to a shared branch, `git update-ref` against protected refs, `git config --global`/`--system` writes, `git credential approve`, and any command that embeds a credential in argv (it lands in the process table and in `state/evidence`). Blocked at the capability layer, not merely hidden from the operator.
