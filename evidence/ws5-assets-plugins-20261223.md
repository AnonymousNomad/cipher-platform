# WS-5 items 7 and 8 — asset3d honesty and plugin surface truth (2026-12-23)

Working repo: E:/pc-manager. No git operations, no daemon start/stop, no model load, no download, no deletion.

## State on entry

Item 7 was partially present in the working tree from the earlier honesty slice
(E:/cipher-platform/evidence/ws5-honesty-20261223.md, 18:27): one `weightsPresent()`
predicate (config.yaml), a cached probe with `refresh`, and a VRAM refusal for
reported VRAM below 8192 MB. This pass closed the remaining gaps in item 7
(unverifiable VRAM still clamped to 256 and ran; refusal reported the clamped
value, not the request; cache-invalidation contract not stated) and implemented
item 8. Item 8 had no prior work.

## What changed (file:line)

### src/assets3d/routes.mjs
- `:115` ONE weights predicate `weightsPresent(cfg)` = `config.yaml` exists in the
  weights dir; used by both `assets3dState` and `generateAsset3D` (unchanged from
  the honesty slice; pinned again by tests).
- `:117-125` probe cache contract stated: cached per process, keyed by
  `python|repo`; invalidated ONLY by `resetAssets3dProbeCache()`, `refresh:true`
  (`?refresh=1` on the route), or a change to `CIPHER_ASSET3D_PYTHON` /
  `CIPHER_ASSET3D_REPO`. Weights presence is not cached.
- `:56` new named refusal `MC_RESOLUTION_VRAM_UNREPORTED`.
- `:185-230` `mc_resolution` handling: the caller's request is preserved
  (`requested_mc_resolution`), the effective value is clamped to 64..256, and
  anything above 128 requires a probe-reported `vram_mb >= 8192`. Reported below
  the measured need -> `MC_RESOLUTION_VRAM_INSUFFICIENT`; probe failed / CUDA
  unavailable / VRAM unreported -> `MC_RESOLUTION_VRAM_UNREPORTED`. No torch run
  is spawned in either refusal; nothing is silently clamped into an OOM failure.

### src/plugins/manager.mjs
- `:17-31` security-model header: states the Node floor (Node 22.5+, `--permission`
  checked at runtime), the absence of any network/egress or credential capability,
  why `network.localhost` is not offered (`--allow-net` is Node 26+ and not
  host-scoped), and that the child receives only `PATH`.
- `:51-57` `network.localhost` REMOVED from `PLUGIN_CAPABILITIES` (decision: drop
  the capability, because Node 26's `--allow-net` is a boolean all-or-nothing
  switch that cannot be scoped to loopback; a "loopback-only" guard would be a
  false claim).
- `:64` `PLUGIN_NODE_FLOOR = '22.5'`; `:68` `PLUGIN_CAPABILITY_POLICY` string
  stating no network/egress and no credential capability by design.
- `:126-131` `validate()` rejects an unsupported capability by name with the
  no-network/no-egress/no-credential reason.
- `:266` Node-floor error message uses `PLUGIN_NODE_FLOOR`.
- `:286-289` the `network.localhost` / `--allow-net` branch is removed.
- `:294` explicit comment: child env is only `PATH` (no Cipher home/settings/keys).

### src/plugins/builtin/computer-use/index.mjs
- `:1-11` header states it only ADVERTISES the platform capability surface, is not
  a driver, and takes no desktop action itself.
- `:23` `drives_desktop: false`; `:29-30` overlay/note text says the overlay is
  rendered by the platform and the plugin only advertises the surface.

### src/plugins/presets.json
- `:191` computer-use description no longer says "Drive the real desktop"; it says
  it advertises the platform capabilities and does not drive the desktop itself.

### src/plugins/builtin/computer-use/cipher-plugin.json
- description updated to the same truthful claim (metadata text; the file is
  unused by installBuiltIn, which writes the manifest from presets.json).

### README.md
- `:178-184` asset3d section: one weights predicate, probe cache invalidation, named
  refusals above 128 (`MC_RESOLUTION_VRAM_INSUFFICIENT` / `MC_RESOLUTION_VRAM_UNREPORTED`).
- `:186-201` new section "Plugins: local extension surface with no network or
  credential capability": states no network/egress and no credential capability by
  design, the only five capabilities, why network.localhost is refused, the Node
  22.5+ floor, per-plugin trust, flags per declaration, PATH-only env, and that the
  computer-use builtin only advertises the platform surface.

### Tests
- NEW `tests/ws5-assets-plugins.test.mjs` (9 tests):
  1. VRAM unverifiable above 128 -> `MC_RESOLUTION_VRAM_UNREPORTED`, request preserved, no run spawned.
  2. Below-need card refuses above 128 with request preserved (raw 512, effective 256), 128 still runs, verified 12 GB card runs 256.
  3. One weights predicate (config.yaml) for state and generate; probe cache invalidation by reset, repo config change and refresh.
  4. No network/egress/credential capability offered; `network.localhost` rejected by name; policy and Node floor exported.
  5. Trust required before execution; trust/list state and re-withdrawal.
  6. Sandbox flags exact per declared capability (read-only / write / terminal / ui-only), never `--allow-net`.
  7. Runtime-enforced refusals inside a real `--permission` child: write, child_process and net.connect all `ERR_ACCESS_DENIED`.
  8. Child environment carries no secret or Cipher setting (sentinel and CIPHER_HOME not forwarded).
  9. computer-use builtin only advertises; `drives_desktop:false`; preset description no longer claims desktop driving.
- CHANGED `tests/assets3d-bridge.test.mjs` "generate clamps the placement into the measured safe window":
  the old assertion required mc_resolution 9999 to be silently clamped to 256 and
  executed (the defect item 7 names). Replaced with the 64 floor clamp + 1024 chunk
  floor, and an assertion that 9999 with no usable VRAM is refused by name and never
  spawns the run. Strictly stronger; no check was weakened.
- Env assertion in the new test accounts for Windows OS-default variables measured
  with a bare `spawnSync(env:{PATH})` (HOMEDRIVE, HOMEPATH, LOGONSERVER,
  SYSTEMDRIVE, SYSTEMROOT, TEMP, USERDOMAIN, USERNAME, USERPROFILE, WINDIR); it
  still fails on any credential/Cipher/extra variable and on a forwarded parent env var.

## Validation

Command (from E:/pc-manager, node v26.4.0):
`node --test --import ./tests/isolation.mjs tests/<file>.test.mjs ...`

- Fail-before (new file against unmodified item-8/item-7-gap code): 9 tests, 4 pass, 5 fail
  (VRAM-unreported RUN_FAILED vs MC_RESOLUTION_VRAM_UNREPORTED; requested 256 vs 512;
  network.localhost still offered; env over-strict baseline for Windows OS vars;
  preset still said "Drive the real desktop").
- Pass-after (new file): 9/9 pass.
- Targeted regression set: tests/ws5-assets-plugins.test.mjs, tests/assets3d-honesty.test.mjs,
  tests/assets3d-bridge.test.mjs, tests/containment-policy.test.mjs,
  tests/route-refusal-status.test.mjs, tests/isolation-guard.test.mjs -> 61 tests, 61 pass, 0 fail.
- No full suite run (forbidden by the brief; parent runs the pre-push gate).
- No daemon touched; no model loaded; all plugin children ran against temp plugin dirs
  under a temp CIPHER_HOME.

## NOT verified
- Full suite green (not run here).
- Real TripoSR GPU generation / real probe against E:/asset3d python (tests use the
  existing injectable probe/run seams; no model load).
- Node versions older than v26.4.0: the 22.5 floor is stated from the Permission
  Model's `--permission` flag; execute() checks the running binary for the flag.
- Overlay/banner behaviour (platform-level, prior evidence cd41498); this pass only
  makes the plugin's claim match (advertise only).
- Plugin files were exercised only through PluginManager in temp directories, not
  through the live daemon HTTP routes.

## Blocked by ownership boundary (changes not made; exact patches)

1. `src/server.mjs` ~line 855 (`GET /api/plugins`): surface the policy beside the list.
   - import: add `PLUGIN_CAPABILITY_POLICY` to the existing `import { pluginManager } from './plugins/manager.mjs';`
   - return: `return sendJson(res, 200, { plugins: mgr.list(), presets: mgr.presets(), policy: PLUGIN_CAPABILITY_POLICY });`
2. `src/tui/commands.mjs` ~lines 541-546 (`plugins()`): add the caveat beside both render paths:
   - after `if (!list.length) return { lines: [noteLine(mode, 'no plugins are installed.')] };`
     change to include a second line `noteLine(mode, 'plugins have no network/egress or credential capability by design (workspace.read, workspace.write, terminal.run, ui.view, command.register)')`.
   - after the table box in the non-empty branch, append the same `noteLine(...)`.
3. `src/workstation/index.mjs` ~lines 459-465 (plugin_list / plugin_presets results): optionally add
   `policy: plugins.PLUGIN_CAPABILITY_POLICY` to the returned `result` object.
4. `src/ui/desktop/app.js`: no plugin list is rendered there (no `/api/plugins` reference), so no change needed.
