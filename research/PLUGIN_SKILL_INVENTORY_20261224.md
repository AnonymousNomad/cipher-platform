# Plugin, skill and MCP inventory across four applications

Date: 2026-12-24. Read-only sweep; no process started, nothing under `E:\pc-manager` modified.
"Model-invocable today" means exposed to a model in the host application named in that section, not in Cipher.
Credential values were never opened; only variable NAMES are recorded. Every row cites a path.

## Counts at a glance

| Application | Plugins | Skills | MCP servers | Agents |
|---|---|---|---|---|
| MiniMax Code | 6 installed | 134 catalog + 38 builtin + 48 global `.agents` + 983 moved library + 10 inside plugins | 5 global + 3 plugin-declared (8 names) | 8 user + 5 builtin + 4 in plugins |
| DSH (DeepSeek Harness) | 2 Cordis bundles (1 local, 1 linked) | 0 SKILL.md found under `.dsh` | 1 explicit (`cipher`) | 0 user files |
| Z Code | 30 installed, 18 enabled | 25 dirs (3 symlinks to `.claude`) | 5 | 1 (`nomad-verifier`) |
| OpenCode | 3 in plugins dir, 1 referenced in config, 2 disabled | 5 | 2 | 0 files (3 inline model profiles) |
| Cipher Platform | 4 builtin + 5 installed in `E:\CipherHome\plugins` | 7 workshop + 22 repo skills (neither advertised) | 0 configured | role-driven code, no agent files |

## MiniMax Code

| name | kind | what it does | where it lives | model-invocable today | what Cipher would need to expose it |
|---|---|---|---|---|---|
| bunny-chief | plugin | Answer-first + procedure-capture working rules; 2 skills | `C:\MiniMaxData\plugins\bunny-chief` | Yes | Copy 2 SKILL.md dirs to a Cipher skill root, digest-review via `harness/skills.mjs`; no MCP needed |
| cipher-lane-harness | plugin | Cipher lane continuation: 1 skill, scripts, SessionStart hook | `C:\MiniMaxData\plugins\cipher-lane-harness` (hook: `hooks\hooks.json`) | Yes (plugin installed; its skill not in this session's catalog) | Skill is portable; hook has no Cipher equivalent (plugin manager offers only `command.register`/`ui.view`) |
| nomadic-creed-studio | plugin | Unity/Blender studio doctrine; 3 skills, 2 reviewer agents, `nomadic-research` MCP | `C:\MiniMaxData\plugins\nomadic-creed-studio` | Yes | 3 skills via skill root; `nomadic-research` MCP via Cipher mcp.json (rewrite relative args to absolute); reviewer agents as Cipher subagent roles |
| nomadic-game-studio | plugin | 2 studio handbooks, 2 reviewer agents, `studio-mcp` | `C:\MiniMaxData\plugins\nomadic-game-studio` | Yes | Same: skills reviewed, `studio-mcp` stdio entry in mcp.json, agents mapped to subagents |
| nvidia-meeting-room | plugin | Multi-model meeting room over NVIDIA endpoint; 1 skill + MCP `nvidia-meeting-room` | `C:\MiniMaxData\plugins\nvidia-meeting-room` | Yes | Skill + stdio MCP; operator must supply env names `NVIDIA_API_KEY`, `NVIDIA_BASE_URL`, `NVIDIA_MEETING_ROOM_*` (read in `server.mjs`) |
| qwen-throughput-harness | plugin | qwen4-35b-a3b working discipline; 1 skill | `C:\MiniMaxData\plugins\qwen-throughput-harness` | Yes | Copy 1 SKILL.md dir + review |
| Skills catalog (134) | skill x134 | Installed MiniMax Code skills (agent-browser, developer-way, covert-*, ...) | `C:\MiniMaxData\skills` | Yes | Copy selected dirs or point a Cipher skill root at them; reviewState required before usable |
| Builtin skills (38) | skill x38 | MiniMax-app skills (sidebar, cron-manage, mcp-manage, ...) | `C:\MiniMaxData\.builtin-skills` | Yes | Mostly MiniMax-app-specific; only generic ones worth copying |
| Global agent skills (48) | skill x48 | User-global open-format skills (agent-notes, developer-way, one-heavy-job, ...) | `C:\Users\Grey_\.agents\skills` | Yes | Already open SKILL.md format; point Cipher's skill root at it (read-only) or copy |
| Skills library (983) | skill x983 | Moved out of live catalog 2026-12-07; 20 families (failure 670, aide 121, unrelated 41, model-training 35, web 15, ...) | `C:\Users\Grey_\.agents\skills-library\INDEX.md` + `MOVED_20261207.txt` | No: on disk, read on demand via index | Cipher needs an index/search tool over INDEX.md rather than advertising 983 skills per turn |
| desktop-commander, tinyfish, nomad-node, worker-mesh, tripo-studio | MCP server x5 | Tool servers configured for MiniMax Code | `C:\MiniMaxData\mcp.json` | Yes | Copy stdio entries into `E:\CipherHome\mcp.json` (absent today). `tinyfish` is a URL/http entry and is REFUSED by Cipher (`SUPPORTED_TRANSPORTS = ['stdio']`). `tripo-studio` env names are paths (`TRIPO_*`), not secrets |
| nomadic-research, studio-mcp, nvidia-meeting-room | MCP server x3 | Servers declared by the studio/nvidia plugins | `servers.mcp.json` inside each plugin dir | Yes (through host app) | Same mcp.json copy; args are relative (`./...`) so rewrite to absolute paths |
| User agents (8) | agent x8 | cipher-design-reviewer, cipher-implementer, cipher-measurement-auditor, cipher-verifier, mavis, nomad-game-builder, nomadic-game-studio, nomadic-production-worker | `C:\MiniMaxData\agents\<name>\agent.md` | Yes | Cipher subagents are code role tables (`harness/subagents.mjs`); needs prompt import or a role-registry file |
| Builtin agents (5) | agent x5 | bunny, explore, mavis, verifier, worker | `C:\MiniMaxData\agents\.builtin\<name>\agent.md` | Yes | Not portable; Cipher has its own roles |

## DSH (DeepSeek Harness)

| name | kind | what it does | where it lives | model-invocable today | what Cipher would need to expose it |
|---|---|---|---|---|---|
| dsh-nomadic-collaboration-suite | plugin (Cordis bundle) | Context injector + 4 tools: `nomadic_memory_search`, `nomadic_memory_save`, `nomadic_metacognition_review`, `nomadic_challenge_idea`; data in `C:\Users\Grey_\.dsh\nomadic-collaboration\.jsonl` | `C:\Users\Grey_\.dsh\plugins\dsh-nomadic-collaboration-suite` | Yes (registered in `profiles\desktop\package.json` bundles) | Rewrite tools as Cipher capabilities or wrap as a stdio MCP server; port the JSONL store |
| @nomadic-labs/dsh-nomadic-creed-studio | plugin (linked Cordis bundle) | Studio bundle linked into the desktop profile | `C:\Users\Grey_\OneDrive\Documents\deepseek-harness\default-workspace\NOMADIC_CREED_HANDOFF_20261125\06_continuation_20261125\dsh-nomadic-creed-studio` | Yes | Same content class as the MiniMax studio plugin; relocate out of OneDrive handoff path and map config |
| cipher | MCP server | Cipher-as-MCP bridge (DSH calls Cipher, reverse of the usual direction) | `C:\Users\Grey_\.dsh\profiles\desktop\cordis.patch.yml` | Yes | Nothing to expose to Cipher; records env names `CIPHER_DAEMON_URL`, `CIPHER_TOKEN_FILE` (a token path, value not read) |
| @deepseek-ai bundles (13) | builtin bundles | Base, web-app, desktop-host, voice, market, auto-review, forge, inspector, titles, cot-translation, connectors, terminal | `...\.dsh\profiles\desktop\package.json` | Yes | Not user artifacts; N/A |
| `E:\dsh 2` / `E:\DEEPSEEK HARNESS` | location check | `E:\dsh 2` exists but is EMPTY (0 entries with -Force). `E:\DEEPSEEK HARNESS` is the installed Electron app only | `E:\dsh 2`, `E:\DEEPSEEK HARNESS` | n/a | No user plugins/skills/MCP there; live state is `C:\Users\Grey_\.dsh` |

No `SKILL.md` was found under `C:\Users\Grey_\.dsh` (searched to depth 4).

## Z Code

| name | kind | what it does | where it lives | model-invocable today | what Cipher would need to expose it |
|---|---|---|---|---|---|
| Enabled plugins (18 of 30) | plugin x18 | hyper3d-rodin, tripo-3d, github, godot, blender, browser-use, documents, node-repl-host, android-emulator, zcode-mcp-app-dev, cloudbase-skills, gitlab, libtv-cli, computer-use, design, image-search, obsidian, visualize | `C:\Users\Grey_\.zcode\cli\plugins\installed_plugins.json` + cache under `...\plugins\cache\zcode-plugins-official\<name>\<ver>` | Yes (enabled in `cli\config.json`) | Marketplace bundles; not Cipher-loadable. Select useful tool plugins (blender, godot, tripo-3d, computer-use) and port as Cipher plugins/MCP; most need their own API keys |
| Disabled / unreferenced plugins (12) | plugin x12 | alibaba-cloud-cli, video2code, tencent-meeting-cli, dingtalk-cli, video-agent-kit, lark-cli, unity, unreal-engine, mimosa, anet, jev-decisions, wecom-cli; `designcraft`, `vectorcraft`, `autoresearch` are installed but absent from enabledPlugins | same `installed_plugins.json` / `cli\config.json` | No (disabled) | Decide keep/remove; do not port |
| Skills (25 dirs) | skill x25 | covert-* (7), nc-* (9), nomad-node-collaboration, nomadic-labs-operations, nomadic-outpost-web3d-art, nomadic-project-repair, nomadic-worker-mesh, upstream-first-app-repair; 3 symlinks (`felon-master`, `skill-creator`, `training-from-scratch` → `C:\Users\Grey_\.claude\skills`) | `C:\Users\Grey_\.zcode\skills` | Yes (configured) | Copy dirs (resolve symlinks) to a Cipher skill root + review; note overlap with MiniMax catalog |
| desktop-commander, tinyfish, worker-mesh, nomadic-scene-forge, nomadic-liveworld-forge | MCP server x5 | Configured Z Code tool servers | `C:\Users\Grey_\.zcode\cli\config.json` (`mcp.servers`) | Yes | Reuse the same canonical stdio entries in CipherHome mcp.json (3 overlap with MiniMax); `tinyfish` is http and refused; `nomadic-scene-forge` command path rendered without separators here — not opened, verify before reuse |
| nomad-verifier | agent | Independent acceptance reviewer (tools: Read, Bash) | `C:\Users\Grey_\.zcode\agents\nomad-verifier.md` | Yes | Prompt import into a Cipher verifier role |
| plugin-workspace / preinstalled-tools | location check | `plugin-workspace` empty; `preinstalled-tools\production` holds pandoc, poppler, qpdf, libreoffice, python binaries (tools, not plugins) | `C:\Users\Grey_\.zcode\plugin-workspace`, `...\preinstalled-tools` | n/a | N/A |
| `E:\ZCode.rollback-20261023` | location check | Old Electron install rollback, no user data; live profile is `C:\Users\Grey_\.zcode`; AppData\Roaming\ZCode has only electron store/session | `E:\ZCode.rollback-20261023` | n/a | N/A |

## OpenCode

| name | kind | what it does | where it lives | model-invocable today | what Cipher would need to expose it |
|---|---|---|---|---|---|
| nomadic-harness | plugin | `@nomadic/opencode-harness` evidence harness, role picker (builder/advisor/reviewer) | `C:\Users\Grey_\.config\opencode\plugins\nomadic-harness`; referenced in `opencode.jsonc` | Yes (only plugin referenced in config) | OpenCode JS hook plugin; rewrite as Cipher capability/subagent policy; not loadable as Cipher plugin |
| dynamic-context-pruning | plugin | `@tarquinen/opencode-dcp`: prunes obsolete tool output from context | `C:\Users\Grey_\.config\opencode\plugins\dynamic-context-pruning` | Installed, NOT referenced in `opencode.jsonc` (not loaded) | Pruning already exists in Cipher (`harness\compaction.mjs`); no port needed |
| reverse-engineer-anything | plugin | REA host plugin (index.js) + matching skill | `C:\Users\Grey_\.config\opencode\plugins\reverse-engineer-anything` | Installed, not referenced in config | Skill is portable; plugin host logic is OpenCode-specific |
| harness-memory, lemma.disabled | plugin x2 (disabled) | Operator-disabled plugins | `C:\Users\Grey_\.config\opencode\plugins-disabled` | No | Do not port without operator decision |
| memory, rea | MCP server x2 | `server-memory` (env name `MEMORY_FILE_PATH`) and `rea` (`opencode-rea-host`; env names `REA_JADX_MCP_JAR`, `JAVA_HOME`) | `C:\Users\Grey_\.config\opencode\opencode.jsonc` (`mcp.servers`) + `mcp\server-memory`, `mcp\rea` | Yes | Copy stdio entries into CipherHome mcp.json with absolute paths |
| Skills x5 | skill x5 | crew-sync, daily-handoff, daily-memory, daily-research, reverse-engineer-anything | `C:\Users\Grey_\.config\opencode\skills` | Yes | Copy + review |
| Commands x4 | command | book, capture, handoff, research | `C:\Users\Grey_\.config\opencode\commands` | Yes (slash commands) | Map to Cipher SOPs/commands |
| `E:\opencode-data\share\opencode` | location check | Runtime data only: `opencode.db`, `auth.json` (credential store, not opened), logs, repos, snapshots; no plugin/skill/config dirs | `E:\opencode-data\share\opencode` | n/a | N/A |
| `E:\OpenCode-Archive` | location check | Exported conversation archive per project only (`archive-manifest.csv`) | `E:\OpenCode-Archive` | n/a | N/A |

`C:\Users\Grey_\.opencode\opencode.json` declares a `plugins` key with no entries.

## Cipher Platform (its own surfaces)

| name | kind | what it does | where it lives | model-invocable today | what Cipher would need to expose it |
|---|---|---|---|---|---|
| computer-use, covert-bridge, env-inspector, git-review, markdown-preview | plugin x5 installed | Cipher sandboxed plugins (Node `--permission` child, stdin/stdout JSON); 4 come from builtin presets, covert-bridge is local | `E:\CipherHome\plugins`; builtins `E:\pc-manager\src\plugins\builtin`; trust `E:\CipherHome\state\plugins-trust.json` | Not model tools: executed via `/api/plugins/execute` | Already Cipher-native. NOTE: `plugins-trust.json` also lists `sandbox-escape-probe: false`, but no folder exists in `E:\CipherHome\plugins` |
| Plugin contract | plugin | `cipher-plugin.json` / `aide-plugin.json`, api_version `1`; capabilities ONLY `workspace.read`, `workspace.write`, `terminal.run`, `ui.view`, `command.register`; no network, no credentials | `E:\pc-manager\src\plugins\manager.mjs` | n/a | Incompatible with every other app's plugin format; skills and MCP can be reused, plugin logic must be rewritten |
| cipher-workshop (7) | skill x7 | adb, ffmpeg, git, npm, playwright, powershell, telemetry tool manuals | `E:\pc-manager\skills\cipher-workshop` (resolved in `src\workshop\resolver.mjs`) | No skill route: used as workshop manual paths, not advertised skills | Wire through `harness/skills.mjs` and expose to model context |
| Cipher platform skills (22) | skill x22 | Gap-register skills (installability, mcp-tool-mounting, reversible-writes, egress-proof, prefix-cache-discipline, ...) | `E:\cipher-platform\skills` (`README.md`) | No: repository docs, not loaded at runtime | Same: mount via a skill root + review state |
| harness/skills.mjs | skill loader | `readSkill`, `listSkills`, `reviewState`, `reviewSkill`; digest-bound review; never executes skill text | `E:\pc-manager\src\harness\skills.mjs`, exported `harness\index.mjs` | No caller in `src` outside exports; no `/api/skills` route in `server.mjs` | Mount: configured skill root, startup list, reviewed registry, advertise name+description to model |
| mcp (config/runtime/client) | MCP server runtime | Reads `CIPHER_HOME/mcp.json` (`CIPHER_HOME = E:\CipherHome`); stdio only; registers `mcp__<server>__<tool>` capabilities | `E:\pc-manager\src\mcp\config.mjs`, `runtime.mjs`, `client.mjs`; routes `/api/mcp*` in `server.mjs` | Working runtime, but `E:\CipherHome\mcp.json` does NOT exist and `state\mcp-state.json` does not exist: 0 servers | Write one canonical `E:\CipherHome\mcp.json` with deduped stdio servers; operator fills env values |
| subagents | agent runtime | Role-driven background agents, operator-set in `state\subagents-settings.json` | `E:\pc-manager\src\harness\subagents.mjs`, `subagent-settings.mjs` | Yes (native roles) | Import agent prompts from MiniMax/Z Code as Cipher roles |

## Gaps between "installed" and "available to Cipher's models"

1. **Skills are not mounted in Cipher.** `harness/skills.mjs` exists and is exported, but `E:\CipherHome` has no skills root, no `/api/skills` route exists, and nothing in `src` calls `listSkills` outside its own module. About 1,400 skill directories across the four apps are outside Cipher's read path. Needed: a configured skill root, startup scan, digest-bound review registry, and name+description advertised to the model (with the 983-skill library behind an index/search tool, not per-turn listing).
2. **MCP is built but empty in Cipher.** `E:\CipherHome\mcp.json` is absent, so 0 `mcp__*` capabilities register. ~16 server definitions exist across the apps with duplicates (`desktop-commander`, `tinyfish`, `worker-mesh` in 2-3 apps). Needed: one canonical `CIPHER_HOME\mcp.json` with deduped stdio entries and absolute paths; `tinyfish` (http/url) is refused by design — needs a stdio bridge; credentials (`NVIDIA_API_KEY` etc.) are supplied by the operator in env, never stored by Cipher.
3. **Plugin formats are mutually incompatible.** Cipher loads only its own sandboxed manifest (5 capabilities, no network/credentials); MiniMax = JSON+markdown skills+MCP+agents+hooks, Z Code = marketplace bundles, OpenCode = JS host hooks, DSH = Cordis bundles. Only markdown skills and stdio MCP definitions convert directly; hooks, agents and tool plugins need rewriting or MCP wrapping.
4. **Duplication and drift across apps.** The same skills exist as copies in multiple apps (covert-* in MiniMax and Z Code; nc-* in Z Code and `C:\MiniMaxData\agents\nomadic-game-studio\skills`); the library already holds a `duplicate` family of 9. Needed: one canonical source with sync, not four catalogs.
5. **Stale or untracked state.** `sandbox-escape-probe` trusted=false in Cipher's trust file with no folder; OpenCode has 2 installed-unreferenced plugins and 2 disabled; `E:\dsh 2` is empty; MiniMax keeps disabled `computer-use.DISABLED*` dirs. Housekeeping, not blocking.
