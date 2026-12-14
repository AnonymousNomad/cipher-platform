---
name: npm
description: Node package and script operations — use when Cipher must list a project's declared scripts and dependencies, or run an already-installed npm script.
---

# npm

**TOOL** — npm CLI **11.17.0** (`npm --version` → `11.17.0`; verified on this machine). The launcher is `E:\nodejs\node-v26.4.0-win-x64\npm.cmd`, with `npx.cmd` beside it; the runtime it drives is Node **v26.4.0** at `E:\nodejs\node-v26.4.0-win-x64\node.exe`. On Windows the launcher is a `.cmd` file, so it must be invoked as `npm.cmd` (or via `cmd /c`) — never as a bare `npm` from `execFile` on Node ≥ 18.20/20.12, where spawning a `.cmd` without a shell is refused (`EINVAL`). Global root: `npm root -g` → `E:\nodejs\node-v26.4.0-win-x64\node_modules`; global prefix: `npm prefix -g` → `E:\nodejs\node-v26.4.0-win-x64`. **Cache is NOT in the default location**: `npm config get cache` → `E:\rnk-tooling\npm-cache` (contains `_cacache`, `_logs`, `_npx`).

**USE WHEN** — the operator asks what a project can do (its scripts), what it depends on, whether an install is consistent with `package.json`/`package-lock.json`, or asks Cipher to run a **project-defined** script (`npm run <name>`) that already exists on disk. npm is the right tool when the answer is defined *by a package manifest*, not by Cipher's judgement.

**DO NOT USE WHEN** — the operator wants a raw Node command (run `node` directly — do not wrap it in `npm run`; that adds a shell layer and a `node_modules/.bin` PATH mutation for no reason). Do not use npm to install anything automatically — `npm install` / `npm ci` / `npm exec` / `npx` write to `node_modules`, may run **arbitrary lifecycle scripts** (`preinstall`, `postinstall`), and `npm exec`/`npx` will **download packages from the network** if the package is not cached. Do not use `npm publish`, `npm login`, or `npm token` — credential operations are Tier 3/4. Do not use npm to manage Python, Rust, or Android dependencies.

**INPUTS** — a **project directory** containing `package.json` (Cipher's own project is `E:\pc-manager`: `"name": "cipher"`, `"version": "0.1.0"`, `"private": true`, `"type": "module"`, `"engines": {"node": ">=20"}`, scripts `start` → `node src/main.mjs` and `status` → `node src/main.mjs --status`, **zero dependencies**); optionally a **script name** that must already be listed in `package.json.scripts`; optionally a **package name** for read-only inspection. Script names are a closed set — never pass a free-form command to `npm run`.

**SAFE COMMANDS / INTERFACE** — argv vectors only; set `cwd` to the project directory, or pass `--prefix` explicitly (both verified):

Read-only (Tier 0):
```
['npm', 'ls', '--depth=0', '--json']                       # cwd = project dir
['npm', '--prefix', '<dir>', 'ls', '--depth=0', '--json']
['npm', 'ls', '--json', '--all']
['npm', 'ls', '-g', '--depth=0', '--json']
['npm', 'run']                                             # lists scripts, exit 0
['npm', '--prefix', '<dir>', 'run']
['npm', 'pkg', 'get', 'name', 'version']
['npm', '--prefix', '<dir>', 'pkg', 'get', 'name', 'version', 'scripts']
['npm', 'config', 'get', 'cache']
['npm', 'root', '-g']
['npm', 'prefix', '-g']
['npm', 'exec', '--no', '--', '<bin>', '--version']         # only for an ALREADY-INSTALLED bin; see caveats
['npm', 'pkg', 'get', 'scripts']
['npm', 'pkg', 'get', 'dependencies', 'devDependencies']
['npm', 'pkg', 'get', 'engines', 'type', 'private']
['npm', 'ls', '--depth=0', '--json', '--all']                # --all shows missing/extraneous entries
['npm', 'explain', '<pkg>']                                  # why is this package installed
['npm', 'config', 'get', 'registry']
['npm', 'config', 'get', 'offline']
```

Run an existing project script (Tier 2 — it executes arbitrary project code):
```
['npm', 'run', '<script>']                                 # cwd = project dir
['npm', '--prefix', '<dir>', 'run', '<script>']
['npm', 'run', '<script>', '--silent']
```

Arguments Cipher MAY pass: `--prefix <dir>`, `--depth=<n>`, `--json`, `--all`, `-g`, `--silent`, `run <script>`. Arguments Cipher MUST NOT pass: `--registry` (redirects the registry to an untrusted host), `--ignore-scripts` is *required* on any install (`--ignore-scripts` prevents lifecycle-script execution), `--force`, `--legacy-peer-deps`, `--global` installs, `--otp`, `--//registry.npmjs.org/:_authToken=…` (a token in argv is visible in the process table and lands in Cipher's evidence log — **never**).

**OUTPUT** — `npm ls --json` returns a JSON object. For a project with **no dependencies** — verified for `E:\pc-manager` — it is `{"version":"0.1.0","name":"cipher"}`, i.e. the manifest identity and **no `dependencies` key at all**; the same document comes back from the `--prefix` form. **Parse defensively: do not assume a `dependencies` key exists, and do not assume `{}`.** `npm pkg get` returns JSON (values are JSON-quoted strings: `"cipher"`). `npm run` with no arguments prints a human list of scripts and exits 0 — the script names it lists are the only names Cipher may pass to `npm run`. `npm config get cache` / `npm root -g` / `npm prefix -g` return single-line paths. **Trustworthy:** the JSON documents from `pkg get` and `ls`, the script-name list, the cache/root paths. **Noise:** npm's lifecycle banner (`> cipher@0.1.0 status`), `npm WARN` lines about peer deps and the funding message, and any `npm notice` progress output — none of it is data.

**Measured cost (this machine).**

| command | measured |
|---|---|
| `npm run` (list scripts) | 612 ms |
| `npm pkg get name version` | 612 ms |
| `npm ls --depth=0 --json` | **27,648 ms** — it walks the whole tree |
| `npm --prefix <dir> ls --depth=0 --json` (warm) | 1,378 ms |
| first invocation after a cold cache | **> 120,000 ms** (npm's own startup work) |

**Consequence:** `npm pkg get` is the cheap way to read the manifest; `npm ls --json` is an order of magnitude more expensive and must be budgeted. A cold first run that exceeds 120 s is **cache/log initialisation, not a hang** — retry once with a longer budget before concluding anything.

**FAILURE MODES** —
- `ENOENT` / `EINVAL` on spawn → you invoked `npm` instead of `npm.cmd`, or a `.cmd` without a shell on a Node version that refuses it.
- `npm ERR! code ENOENT` → the script name does not exist in `package.json.scripts`.
- `npm ERR! code E404` → the package is not in the registry **or** not in the local cache; a network attempt was made.
- `npm ERR! code ELIFECYCLE` → the script ran and returned non-zero. The script's own output is above the error.
- `npm ERR! code EPERM` / `EACCES` → a `node_modules` file is locked by a running process (common on Windows when a dev server holds the tree).
- `npm ERR! code ENOTEMPTY` / `EEXIST` → a partial install was left behind.
- `npm ERR! code ENOTFOUND` / `ENETUNREACH` → the registry was unreachable; a **network** attempt was made. Any command that reaches the registry is out of scope for offline work.
- `npm ERR! code E401` / `ENEEDAUTH` → the registry wanted credentials; npm is about to write an auth token into `~/.npmrc`. Stop — that is a credential write.
- `npm ERR! code ETARGET` → the requested version does not exist in the registry.
- `npm WARN deprecated <pkg>@<ver>` → advisory only; it does not change the exit code and must not be reported as a failure.
- `npm ERR! Missing: <pkg>@<ver> from lock file` → `package.json` and `package-lock.json` disagree; the lockfile is authoritative for reproducible installs.
- **`npm cache verify` exceeded 120 s** on this machine (verified). Treat it as a long-running operation with a large timeout, or do not run it at all — it is not a health check Cipher needs.
- **First invocation after a cold cache exceeded 120 s** (verified) while every later invocation was sub-second. This is npm's own startup work, not a hung script — retry once before escalating.
- **`npm ls --depth=0 --json` took 27.6 s** on this zero-dependency project (verified) — it walks the tree. Budget for it or use `npm pkg get` when the manifest is all you need.

**DIAGNOSIS** — separate "the tool is broken" from "the project is broken" by running `['npm','run']` (lists scripts) first: if that succeeds, npm works and the problem is the script or the project. If `npm ls --json` prints `{"version":…,"name":…}` (no `dependencies` key) but `npm ci` fails with `ENOTEMPTY`, the fault is a half-written `node_modules`, not the manifest. If `npm ls` reports `invalid` or `extraneous` entries, the tree has drifted from `package-lock.json` — `npm ci` (with `--ignore-scripts`) is the repair, and it is Tier 2. If a script exits non-zero with no `npm ERR!` line, the failure is inside the script's own tool (Node, a test runner, a compiler) — read the script output, not npm's. If the failure mentions the registry, the problem is **network reachability**, not the project — offline work must use `npm ci --offline` against the cache.

**VERIFICATION** — `npm run` returning 0 is **not** proof the script did the right thing; it only proves the script exited 0. Prove the effect: after a script that writes a file, assert the file exists with the expected content and a fresh mtime; after a script that is supposed to start a server, assert the port is listening (not that the process launched); after `npm ls`, assert the JSON parsed **and** that every expected dependency key is present. For `npm ci`, verify `node_modules` exists, `npm ls --json` shows no `invalid`/`missing` flags, and `package-lock.json` mtime is unchanged (npm must not rewrite it).

**ROLLBACK** — `npm run <script>` is **not** reversible by Cipher: whatever the script changed stays changed; recover by re-running the inverse operation (usually `git restore` / `git checkout -- <path>` — see the `git` manual) or by restoring from the project's own backup. `npm ci` **deletes `node_modules` before installing** — that is a destructive step whose only rollback is a successful reinstall, so a failed `npm ci` leaves the project with a partial tree; the rollback is `npm ci --ignore-scripts` again. `npm pkg set` is reversible with `npm pkg delete <key>` **only if the previous value is known** — capture `npm pkg get` output first. **Cannot be rolled back:** anything a lifecycle script did (postinstall side effects, generated code, network calls), anything downloaded into the cache, and any published package.

**AUTHORITY** —
- **TIER 0 OBSERVE** — `npm ls`, `npm ls -g`, `npm run` (no arguments), `npm pkg get`, `npm config get`, `npm root`, `npm prefix`, `npm explain`. These read the manifest and the tree; none mutate.
- **TIER 1 ADVISE** — recommending a dependency, a version bump, a script to add, or a script to run. Cipher proposes; the operator decides.
- **TIER 2 REVERSIBLE CONTROL** — `npm run <script>` for a script that already exists, `npm ci --ignore-scripts` inside a project workspace, `npm pkg set/delete` (capture the prior value first). Requires a grant or one-shot approval; rollback = `git restore` of `package.json`/`package-lock.json` plus a reinstall.
- **TIER 3 PRIVILEGED/HIGH IMPACT** — `npm install` **without** `--ignore-scripts` (arbitrary lifecycle code executes), `npm install -g`, `npm exec`/`npx` for a package that is not already present (downloads and executes), `npm uninstall`, `npm publish`, `npm login`, `npm token create`. Explicit approval every time; show the exact package name and version to the operator.
- **TIER 4 FORBIDDEN BY DEFAULT** — embedding a registry auth token in argv or in `.npmrc`, pointing `--registry` at an operator-supplied host, `npm publish` to a public registry, and `npm audit fix --force` (it can perform a major-version rewrite). Blocked at the capability layer.
