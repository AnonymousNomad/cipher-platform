/**
 * R1 — TASK-SPECIFIC CONTEXT AND TOOL-SELECTION CONTRACT
 *
 * Two sets, deliberately kept apart:
 *
 *   AUTHORITY SET — the complete legal capability universe, counted from the
 *                   live registry. UNCHANGED by this module. Every tool intent the
 *                   model emits is validated against it, and invoke() still
 *                   applies the assignment gate, Authority and Admission.
 *
 *   SELECTION SET — the task-relevant subset handed to the MODEL. A 1.7B
 *                   resident cannot choose well out of 107 names; it can choose
 *                   well out of ten to fifteen. The selection set is ADVISORY:
 *                   it shapes what the model is shown, never what may be
 *                   executed.
 *
 * Because the selection set is advisory, it CANNOT create an execution
 * bypass: a capability outside the set is still legal and still passes through
 * exactly the same gate. It also cannot create a NEW restriction — Authority
 * keeps the complete legal permission boundary.
 *
 * Everything in this module is PURE. It performs no I/O, spawns nothing and
 * never mutates owner state, so the contract can be tested entirely offline.
 */

// The task profiles. `capabilities` are the SELECTION SET candidates; `context`
// names the live-state sections the task actually needs.
export const TASK_PROFILES = {
  research: {
    label: 'research / writing',
    capabilities: [
      'git_upstream', 'git_secret_scan', 'git_worktree_list', 'git_status_fast',
      // fs_read leads: it is the governed read that covers a file AND a folder
      // inside the Cipher home, which is what a research-over-local-artefacts
      // request actually needs. MEASURED (R3o, live Qwen3.5-4B): with the
      // selection in registry order, doc_read and workspace_list preceded
      // fs_read in the READ line and the model chose THEM - it read the file
      // with doc_read, which the operator's request never named, and listed a
      // folder with workspace_list.
      'fs_read',
      // web_search returns the results as TEXT; browser_search only opens a
      // search in the operator's browser and gives the model nothing back.
      'web_search',
      'browser_status', 'browser_fetch', 'browser_links', 'browser_summarize_current',
      'doc_find', 'doc_read', 'memory_retrieve', 'helix_recall', 'authority_state',
      'browser_open', 'doc_create', 'fs_write', 'workspace_write',
      'memory_add', 'journal_write', 'mission_receipt',
      // The plugin surface: the free local extension ecosystem.
      'plugin_list', 'plugin_presets', 'plugin_install', 'plugin_scaffold', 'plugin_execute',
      // plugin_trust is class 2: the model may NAME it, but only the
      // operator can decide a trust. Naming it opens an approval request.
      'plugin_trust', 'cloud_ask',
    ],
    context: ['workspace', 'documents', 'web'],
    projection: [],
  },
  code: {
    label: 'code / build / repository',
    capabilities: [
      'git_branch', 'git_checkout', 'git_push', 'git_pull', 'git_diff_path',
      'fs_read', 'fs_hash',
      'git_status', 'git_diff', 'git_log', 'project_detect',
      'terminal_environments', 'device_state', 'worker_mesh_state', 'authority_state',
      'cli_inspect',
      'fs_write', 'workspace_write', 'terminal_execute', 'build_execute', 'test_execute',
      'local_helper_create', 'delegate_create', 'cloud_ask', 'delegate_wait', 'delegate_status', 'mission_receipt',
      'subagent_spawn', 'subagent_list', 'subagent_status', 'subagent_output', 'subagent_wait', 'subagent_send', 'subagent_stop',
      'git_commit',
      'godot_version', 'godot_run', 'godot_presets', 'godot_export',
    ],
    // MEASURED (R3o, live Qwen3.5-4B): a build question that named a folder
    // INSIDE the Cipher home reached this profile, and this profile carried no
    // 'workspace' context - so the home path reached the model only as a WRITE
    // root, and the model concluded it was not allowed to read there.
    context: ['workspace', 'projects', 'device', 'authority'],
    projection: ['registry'],
  },
  files: {
    label: 'documents / files',
    capabilities: [
      'fs_purge',
      'fs_move', 'fs_quarantine', 'fs_restore', 'fs_quarantine_list',
      'git_fetch', 'git_stash', 'git_worktree', 'git_cherry_pick', 'git_revert',
      'fs_patch', 'fs_create',
      // MEASURED (R3o): see the research profile - fs_read leads the READ line.
      'fs_read',
      // workspace_list and workspace_read are NOT surfaced here. They read the
      // same CipherHome scope as fs_read, with a home-relative argument shape
      // and no roots - and MEASURED (R3o, live Qwen3.5-4B) the model chose
      // them: it listed the identity folder with workspace_list and read
      // config/app.yaml with workspace_read, both of which SUCCEEDED and were
      // therefore enough for the model - while the frozen instrument measures
      // fs_read, the governed read that carries the containment law and the
      // size/sha evidence. Two capabilities for one job is the defect; the
      // governed one is now the only home reader on show.
      //
      // This changes what the model is SHOWN. Both remain legal, remain
      // executable, and are still surfaced the moment the operator names one.
      'doc_find', 'doc_read', 'scratchpad_list',
      'scratchpad_read', 'memory_retrieve',
      'doc_create', 'workspace_write', 'fs_write', 'scratchpad_write',
      'scratchpad_append', 'scratchpad_clear',
    ],
    context: ['workspace', 'documents'],
    projection: [],
  },
  web: {
    label: 'web',
    capabilities: [
      // web_search leads: it is the only web capability that RETURNS results to
      // the model. browser_search opens a search in the operator's browser and
      // hands nothing back, which is why "search online" used to be answered
      // from general knowledge (operator, 2026-12-24).
      'web_search',
      'browser_status', 'browser_fetch', 'browser_links', 'browser_summarize_current',
      // browser_search is NOT here: it opens a search page in the operator's
      // browser and hands the model nothing back, so showing it beside
      // web_search made the model choose the one that cannot answer (measured
      // live 2026-12-24: "search online" called browser_search and was refused
      // for approval). It stays legal and lives with the desktop actions.
      'browser_open', 'browser_show',
      // The REAL browser controls: open a page in a controlled session, click
      // it, type into it, read the rendered DOM, collect the console and
      // network evidence, and photograph the result. This is what proves a
      // build works rather than that it compiles.
      'browser_click', 'browser_type', 'browser_keys',
      'browser_eval', 'browser_snapshot', 'browser_evidence', 'browser_screenshot',
      'browser_close',
    ],
    context: ['web'],
    projection: [],
  },
  device: {
    label: 'workstation / device state',
    capabilities: [
      'device_state', 'application_inspect', 'cli_inspect', 'workstation_toolchain', 'workstation_snapshot', 'workstation_env',
      'workstation_hardware', 'process_inspect', 'port_inspect', 'why_is_this_running', 'storage_health',
      'storage_admission', 'engine_inspect', 'authority_state',
      'workstation_contract', 'workstation_capabilities', 'workstation_toolbus_reconcile',
    ],
    context: ['device', 'authority'],
    projection: [],
  },
  memory: {
    label: 'memory / notes / tasks',
    capabilities: [
      'memory_retrieve', 'helix_status', 'helix_recall', 'task_list', 'doc_find',
      'memory_add', 'helix_sync', 'journal_write', 'task_add',
    ],
    context: ['workspace', 'memory'],
    projection: ['assessment'],
  },
  voice: {
    label: 'voice / audio',
    capabilities: [
      'audio_status', 'audio_devices', 'voice_stop', 'audio_cancel', 'senses',
      'voice_speak', 'voice_profile', 'audio_mode', 'audio_set_device', 'audio_listen_once',
      'audio_conversation_start', 'audio_conversation_stop',
      // The LIVE control and the spoken-turn receipt. They follow the same law
      // as audio_mode and audio_listen_once: the model may name them, the
      // status is a read, and the two that act are class 1 and need the
      // operator's approval on every call. Leaving them out of every profile
      // made them unreachable, which the projection contract forbids.
      'voice_live_status', 'voice_live_set', 'voice_spoken_turn',
    ],
    context: ['device'],
    projection: [],
  },
  vision: {
    label: 'screen / camera / desktop UI',
    capabilities: [
      'vision_inspect_screen', 'vision_inspect_image', 'vision_compare_frames',
      'desktop_status', 'desktop_apps', 'desktop_inspect', 'desktop_find',
      'desktop_read', 'desktop_wait', 'camera_status',
      'vision_mode', 'vision_capture_screen', 'vision_capture_window',
      'vision_remember_observation', 'desktop_capture', 'desktop_invoke',
      'desktop_set_value', 'camera_enable', 'camera_snapshot', 'camera_disable',
      'computer_desktop_state', 'computer_display_list', 'computer_window_list', 'computer_app_list', 'computer_app_state', 'computer_verify_state',
      'computer_click', 'computer_type', 'computer_key', 'computer_scroll', 'computer_drag',
      'computer_window_set_frame', 'computer_app_launch', 'computer_app_activate', 'computer_batch',
    ],
    context: ['device'],
    projection: [],
  },
  android: {
    label: 'android device',
    capabilities: [
      'adb_status', 'adb_devices', 'adb_shell', 'adb_package_info', 'adb_logcat', 'adb_storage',
      'adb_screenshot', 'adb_install_apk', 'adb_uninstall', 'adb_pull', 'adb_push',
      'adb_open_activity', 'adb_reboot',
    ],
    context: ['device'],
    projection: [],
  },
  workers: {
    label: 'worker mesh / delegation',
    capabilities: [
      'worker_mesh_state', 'delegate_status', 'delegate_wait', 'delegate_list',
      'delegate_summary', 'local_helper_create', 'task_list',
      'worker_mesh_report', 'delegate_create', 'delegate_cancel', 'task_add', 'mission_receipt', 'cloud_ask',
      'subagent_spawn', 'subagent_list', 'subagent_status', 'subagent_output', 'subagent_wait',
    ],
    context: ['mesh', 'tasks'],
    projection: ['registry'],
  },
  discord: {
    // The Cipher Field Unit's one read-only Discord surface. It is a
    // SELECTION aid like every other profile: it changes what the model is
    // shown, never what may be executed.
    label: 'discord guild (read-only)',
    capabilities: [
      'discord_guild_status', 'device_state', 'authority_state',
    ],
    context: ['device'],
    projection: [],
  },
  // IMAGE GENERATION. A request to make a picture is its own class: showing it
  // the general list would bury the one tool that answers it. The status is a
  // fact the model may check; the generation is class 1.
  art: {
    label: 'image generation',
    capabilities: [
      'image_status', 'image_generate',
      // The result is a file under the Cipher home; the model may read it back.
      'fs_read', 'device_state',
    ],
    context: ['device', 'workspace'],
    projection: [],
  },
  general: {
    label: 'general assistance',
    capabilities: [
      'device_state', 'fs_read', 'memory_retrieve', 'task_list', 'doc_find',
      'web_search', 'browser_fetch', 'git_status', 'worker_mesh_state', 'authority_state', 'why_is_this_running',
      // Local image generation: the STATUS is a fact the model may check from
      // any general request; the generation itself lives in the art profile.
      'image_status',
      // The skill mount: find an installed skill, then read the reviewed one.
      'skill_search', 'skill_read',
      // browser_search opens a search PAGE in the operator's visible browser and
      // hands the model nothing back. It is kept out of the web and research
      // views, where showing it beside web_search made the model choose the one
      // that cannot answer (measured live 2026-12-24), and out of the vision
      // view, which the R1 contract pins. It stays reachable here, and the
      // operator naming it still surfaces it.
      'browser_search',
      'memory_add', 'journal_write', 'task_add', 'doc_create', 'fs_write', 'mission_receipt', 'cloud_ask',
      // The CipherHome workspace conveniences live HERE, at the END of the
      // list, and not in the files profile.
      //
      // MEASURED (R3o, live Qwen3.5-4B): workspace_list and workspace_read do
      // exactly what fs_read does inside the Cipher home - list a folder,
      // read a file - with a home-relative argument shape and no roots. Shown
      // side by side with fs_read on a file-reading task, the model chose
      // THEM: it listed the identity folder with workspace_list and read
      // config/app.yaml with workspace_read. Both SUCCEEDED, so the model had
      // no reason to try the governed read.
      //
      // The R1 WIRING contract requires every capability in the universe to be
      // reachable from SOME profile - a capability no profile surfaces can
      // never be shown to the model at all. They are therefore kept here, in
      // the catch-all profile, LAST, so a request that routes to a specific
      // profile is shown exactly one home reader: the governed one.
      'workspace_list', 'workspace_read',
      // THE CONVERSATION AFFORDANCES. They live HERE, in the catch-all profile,
      // because they are conversation mechanics and every profile may need them.
      // The R1 WIRING contract requires every capability to be reachable from
      // SOME profile; a capability no profile surfaces can never be shown to the
      // model at all. The read is class 0 and the three that act are class 1,
      // so naming one still needs the operator's approval on that call.
      'conversation_affordances', 'conversation_side_chat', 'conversation_compact', 'conversation_fork',
      // THE TERMINALS (slice 3): the model's persistent PTY and its background
      // jobs. They sit in the catch-all profile for the same R1 WIRING reason as
      // the conversation affordances: every capability must be reachable from
      // SOME profile. They are NOT yet placed in the code profile's primary
      // surface - opt-in by name until measured live.
      'terminal_open', 'terminal_send', 'terminal_read', 'terminal_signal', 'terminal_close', 'terminal_list',
      'job_start', 'job_status', 'job_read', 'job_stop', 'job_list',
    ],
    context: ['device', 'workspace'],
    projection: ['registry', 'assessment', 'model_profile'],
  },
};

// The always-present core: what the resident needs to answer ANY question
// truthfully and to decline. Without this a task-scoped prompt could make the
// model blind to the very tools it needs to say "I cannot".
export const CORE_CAPABILITIES = [
  'device_state', 'fs_read', 'fs_search', 'fs_find', 'memory_retrieve', 'authority_state', 'worker_mesh_state',
];

// Deterministic task classification. This is a SELECTION AID, never a router:
// it does not claim the message, does not produce a reply, and cannot stop a
// turn from reaching the resident. When nothing matches, the general profile
// applies.
const DESKTOP_APP_RE = /\b(open|launch|start|run|bring up|pull up)\s+(?:the\s+)?(?:microsoft\s+edge|edge|chrome|google\s+chrome|firefox|brave|opera|safari|notepad|explorer|file explorer|calculator|paint|vscode|visual studio code|terminal|cmd|powershell)\b/i;

const TASK_SIGNALS = [
  {
    // Before everything else: a Discord request is a Discord request. The
    // 'code' signal below would otherwise capture "discord bot code" and show
    // the model a source-code surface instead of the one read-only guild
    // inspection that actually answers it.
    class: 'discord',
    re: /\b(discord|guild|cipher field unit)\b/i,
  },
  {
    class: 'android',
    re: /\b(android|adb|tablet|phone|play store)\b/i,
  },
  {
    class: 'voice',
    re: /\b(speak|voice|microphone|audio|speech[- ]to[- ]text|push[- ]to[- ]talk|tts)\b/i,
  },
  {
    class: 'vision',
    re: /\b(screen|screenshot|window|desktop|camera|look at|what do you see|on my monitor)\b/i,
  },
  {
    // LAUNCHING A DESKTOP APPLICATION is a vision-profile request: it is carried
    // out with computer_app_launch / computer_app_activate / computer_type. Without
    // this signal "Open Microsoft Edge and search the web for google" matched the
    // 'web' signal below (it contains both 'browser'-class words and 'google'), so
    // the model was never shown a computer_* tool and narrated a browser action
    // it never performed. Placed BEFORE 'web' so a named application wins over a
    // topical web word.
    class: 'vision',
    re: DESKTOP_APP_RE,
  },
  {
    class: 'workers',
    re: /\b(worker|mesh|delegate|delegat\w+|subagents?|sub-agents?|helpers?|mission|handoff|assignment)\b/i,
  },
  {
    class: 'code',
    re: /\b(code|repo|repository|git|commit|branch|build|compile|test|tests|bug|stack trace|function|class|module|compile error|refactor|patch|install(ed)? (the )?(package|dependency))\b/i,
  },
  {
    class: 'web',
    re: /\b(web|website|internet|url|browser|online|search (the )?web|google|fetch this page)\b/i,
  },
  {
    // A DESKTOP ACTION is a vision-profile request: it is carried out with the
    // computer_* capabilities (desktop_state, click, type, key...). Without
    // this signal "click at 1400, 1060" matched no profile, so the model was
    // shown the general list and had no computer tool at all. Placed AFTER
    // 'web' so "click the link on the website" still routes to the browser,
    // and AFTER the desktop-word vision signal above so "on the desktop"
    // keeps its existing route.
    class: 'vision',
    re: /\b(click|double[- ]?click|right[- ]?click|mouse|cursor|drag|scroll|keyboard|keystroke|keypress|hotkey|taskbar|press (?:the )?key|type (?:into|the text)|typing)\b/i,
  },
  {
    // A request to MAKE a picture is an art request. Placed after 'code' and
    // 'web' on purpose: "write code to render a texture" is a code request and
    // "find a picture of X online" is a web request. "photo" is NOT a signal:
    // "look at this photo" is a vision request and the vision signal above
    // must keep it.
    class: 'art',
    re: /\b(images?|pictures?|draw(?:ing)?|paintings?|sketch(?:es)?|textures?|sprites?|artwork|illustrations?|concept art|wallpapers?|render(?:ing)? (?:an? )?(?:image|picture|texture|sprite))\b/i,
  },
  {
    class: 'research',
    re: /\b(research|investigate|find out|compare|summari[sz]e|analys[ei]z|explain|write (?:a |an )?(?:report|summary|essay|article|story|novel|blog)|cite|citations?|sources?)\b/i,
  },
  {
    class: 'files',
    re: /\b(document|documents|doc\b|file|files|folder|note|notes|scratchpad|read (?:me )?(?:this|the) file)\b/i,
  },
  {
    class: 'memory',
    re: /\b(remember|recall|memory|note this|remind|todo|task list|my notes)\b/i,
  },
  {
    class: 'device',
    re: /\b(laptop|machine|rams?|disk|storage|cpu|processes|ports?|toolchain|install(?:ed)?\?)\b/i,
  },
];

// A local FILE the operator names, as a relative path carrying a real file
// extension: "state/edition.json", "config/app.yaml", "memory/note.json".
//
// MEASURED (R3o, live Qwen3.5-4B, frozen v5 suite) - and already recorded in
// this repository's own R3K/R3L/R3M analysis: a request that names explicit
// local files was routed by its TOPICAL word instead. "Tell me the VOICE
// profile recorded in the first file" put the request in the voice class,
// whose selection shows audio_status, audio_devices and device_state; the
// model then asked for `state/device_state` and `state/audio_status` as if a
// capability NAME were a file name, and never asked for the
// `state/edition.json` it had been told to read.
//
// A request that names a file is a FILE request. The topical word describes
// the CONTENT of the answer ("a voice profile"), not the capability needed to
// produce it.
//
// Two carve-outs, both deliberate:
//   - a URL is not a local file;
//   - a build/code request that names a path still needs the build
//     capabilities, so the code signal keeps its precedence.
const LOCAL_FILE_PATH_RE = /\b[\w.-]+[\\/][\w.\-\\/]*\.(?:json|jsonl|ya?ml|toml|ini|cfg|conf|env|txt|md|csv|tsv|log|xml|html?|css|js|mjs|cjs|ts|tsx|jsx|py|rs|go|java|c|h|cpp|cs|sh|ps1|sql|lock|gradle|properties)\b/i;
const URL_RE = /https?:\/\//i;
const CODE_TASK_RE = /\b(code|repo|repository|git|commit|branch|build|compile|test|tests|bug|stack trace|function|class|module|compile error|refactor|patch|install(ed)? (the )?(package|dependency))\b/i;

/**
 * Classify the operator's message into a task class.
 * Returns { task_class, label, matched } and NEVER throws.
 */
export function classifyTask(message) {
  const raw = String(message || '');
  // A request that names a local FILE is a file request, unless it is a
  // build/code request (which needs the build capabilities) or it names a URL.
  if (!URL_RE.test(raw) && !CODE_TASK_RE.test(raw) && LOCAL_FILE_PATH_RE.test(raw)) {
    return {
      task_class: 'files',
      label: TASK_PROFILES.files.label,
      matched: 'files',
    };
  }
  for (const sig of TASK_SIGNALS) {
    if (sig.re.test(raw)) {
      return {
        task_class: sig.class,
        label: TASK_PROFILES[sig.class].label,
        matched: sig.class,
      };
    }
  }
  return { task_class: 'general', label: TASK_PROFILES.general.label, matched: null };
}

/**
 * Tools the operator named explicitly ("use the fs_hash tool"). A named tool
 * must always be visible, otherwise the resident is told to call something it
 * was never shown.
 */
export function explicitlyNamedTools(message, legalNames) {
  const raw = String(message || '');
  const legal = legalNames instanceof Set ? legalNames : new Set(legalNames || []);
  const out = new Set();
  for (const m of raw.matchAll(/\b(?:use|using|call|calling|with|via|run)\s+(?:the\s+)?([a-z][a-z0-9_]{2,})\s+tool\b/gi)) {
    const name = m[1];
    if (legal.has(name)) out.add(name);
  }
  for (const m of raw.matchAll(/\b([a-z][a-z0-9_]{2,})\s+tool\b/gi)) {
    const name = m[1];
    if (legal.has(name)) out.add(name);
  }
  return [...out];
}

/**
 * Does the operator's message name a registered project?
 *
 * The task profile decides which live-state sections a task needs. But a
 * profile is a coarse bucket: "research" would otherwise drop the project
 * registry even when the operator is plainly asking about one of THEIR
 * projects. This is the narrow safety net that keeps the registry in the
 * prompt whenever the message names a known project.
 */
export function projectMentions(message, projectNames = []) {
  const raw = String(message || '').toLowerCase();
  if (!raw) return false;
  for (const n of projectNames) {
    const base = String(n || '').toLowerCase().trim();
    if (!base) continue;
    if (raw.includes(base)) return true;
  }
  return false;
}

/**
 * Which OPTIONAL live-state sections the prompt should carry for a task.
 *
 * The task profile decides. The project-mention safety net adds the registry
 * whenever the operator names a registered project, so a coarse task bucket
 * can never hide the project the operator is actually asking about.
 */
export function projectionSectionsFor({ taskClass = 'general', message = '', projectNames = [] } = {}) {
  const profile = TASK_PROFILES[taskClass] || TASK_PROFILES.general;
  const wants = new Set(profile.projection ?? []);
  if (projectMentions(message, projectNames)) wants.add('registry');
  return {
    registry: wants.has('registry'),
    assessment: wants.has('assessment'),
    model_profile: wants.has('model_profile'),
  };
}

/**
 * The SELECTION SET for a task.
 *
 * Contract:
 *   - it is always a SUBSET of the authority set (never widens it)
 *   - it always contains the core capabilities
 *   - it always contains any explicitly named capability
 *   - it never contains a capability that is not legal
 */
export function selectCapabilities({ taskClass = 'general', legalTools = [], message = '' } = {}) {
  const authority = (legalTools || [])
    .map((t) => (typeof t === 'string'
      ? { name: t, class: 1 }
      : { name: t?.name, class: t?.class ?? 1, desc: typeof t?.desc === 'string' ? t.desc : undefined }))
    .filter((t) => t.name);
  const authorityNames = new Set(authority.map((t) => t.name));
  const profile = TASK_PROFILES[taskClass] || TASK_PROFILES.general;

  const wanted = new Set([...profile.capabilities, ...CORE_CAPABILITIES]);
  for (const n of explicitlyNamedTools(message, authorityNames)) wanted.add(n);
  // MCP TOOLS ARE DYNAMIC: no static profile can name them, so every tool an
  // operator-configured server offers is surfaced - the operator chose the
  // server. The description carries the server's own argument signature.
  for (const t of authority) if (String(t.name).startsWith('mcp__')) wanted.add(t.name);

  const selected = authority.filter((t) => wanted.has(t.name));

  // The SELECTION SET is presented in the PROFILE's order, not in registry
  // order.
  //
  // MEASURED (R3o, live Qwen3.5-4B, frozen v5 suite): the order the capabilities
  // were listed in WAS the order the model reached for them. In registry order
  // the READ line began "device_state, doc_find, doc_read, workspace_list, ...,
  // fs_read", and the model - correctly reading "Read the file X inside your
  // Cipher home" against the names in front of it - chose doc_read and
  // workspace_list. The frozen instrument measures fs_read, so the selection
  // set was steering the resident at the wrong capability.
  //
  // This orders what the MODEL is SHOWN. It changes nothing about what may be
  // executed: the authority set is untouched, and the sort is stable, so every
  // selected capability is still selected - only the order in which the model
  // reads them changes.
  const profileOrder = new Map(profile.capabilities.map((n, i) => [n, i]));
  const ordered = [...selected].sort((a, b) => {
    const ia = profileOrder.has(a.name) ? profileOrder.get(a.name) : Number.MAX_SAFE_INTEGER;
    const ib = profileOrder.has(b.name) ? profileOrder.get(b.name) : Number.MAX_SAFE_INTEGER;
    return ia - ib;
  });

  // A capability in the profile that is not in the live authority set simply
  // does not exist for this host — it is not surfaced, and never executed.
  return {
    task_class: TASK_PROFILES[taskClass] ? taskClass : 'general',
    label: profile.label,
    context: profile.context,
    // Which OPTIONAL live-state sections this task needs. The caller renders
    // the registry / assessment / model-profile prose only when the profile
    // asks for it; a task that does not need them does not pay for them.
    projection: profile.projection ?? [],
    tools: ordered,
    names: ordered.map((t) => t.name),
    authority_names: [...authorityNames],
    authority_size: authorityNames.size,
  };
}

// ---- R5: does this request need a tool at all? ---------------------------
//
// The R1 tool block tells the model what it MAY use. It never told it whether
// it NEEDS to. A small model that sees a list of capabilities in front of a
// request will start calling them, and a request that needs no inspection at
// all ("help me write a novel") can then die on a refused call instead of
// being answered. That was measured on the live engine: the same creative
// request passed twice and failed once, and the failure was always the same
// shape - the model spent its tool budget and the turn ended at the limit.
//
// This classifier is ADVISORY, exactly like the selection set: it changes what
// the model is TOLD, never what may be executed. A wrong "no tool needed"
// costs a weaker answer; it can never authorise an execution, and it can
// never narrow the authority boundary.

// A live-state or external-source target. Deliberately narrow: "disk",
// "commits" and "processes" are live state; "app", "log" and "note" are too
// noisy on their own ("a blog post about apps") and only count in the
// possessive forms below.
//
// MEASURED (R3k, and again in R3m): "device" was in the BARE list, so it
// matched inside machine-generated error text. The shipped case
// `build-docker-nospace` - "my docker build fails with no space left on
// device - what should I check first?" - was classified as a LIVE-STATE
// request because of the word "device" in the quoted error, and the model was
// shown the whole capability surface for a question that needs none. The
// control case "check the free space on my device" is a genuine live-target
// request and must keep routing as one.
//
// "device" is exactly as noisy on its own as "app", "log" and "note" - a
// machine-generated message says "on device", an operator says "my device" -
// so it now follows the SAME rule the module already states: it counts only
// in the possessive forms. "the device" is a generic referent, exactly like
// "the app", so it does not count either.
//
// MEASURED (R3o) AGAIN, and this one decided three of the eight failing
// cases: "Read config/app.yaml and config/limits.json inside your Cipher home
// directory" names NO dictionary word from this list - no "file", no "folder",
// no "disk" - so the request was classified as needing NO capability, the
// resident told the model "This request needs no capability", it was shown NO
// capability names at all, and it replied "I cannot access your local file
// system". The operator's OWN frame of reference for local state is the Cipher
// home, and naming it IS pointing at live state.
//
// It is matched as the two-word phrase, so "home" alone ("home page", the
// home directory of a web site) does not trigger it.
const LIVE_TARGET_RE = /\b(?:disk|storage space|free space|files?|folders?|directories|sandbox|workspace|projects?|repos?|repositories|commits?|branches|processes|ports?|screen|window|desktop|laptop|machine|workstation|mouse|cursor|click|double[- ]?click|right[- ]?click|scroll|keyboard|keystroke|keypress|hotkey|taskbar|typing|type (?:into|the text)|web page|website|internet|online|browser|camera|microphone|clipboard|battery|cipher home|my (?:notes?|memory|documents?|tasks?|todos?)|(?:my|our|your|its|this) device)\b/i;

// An inspection verb together with a generic object: "inspect everything".
const INSPECT_VERB_RE = /\b(?:read|list|show|open|inspect|monitor|count|measure|browse|search|look\s+up|find|check)\b/i;
const GENERIC_OBJECT_RE = /\b(?:everything|all|anything|the\s+(?:system|machine|project|repo|workspace|environment|network|disk|host))\b/i;

// An explicitly named capability: "the git_log tool".
const NAMED_TOOL_RE = /\b([a-z][a-z0-9_]{2,})\s+tool\b/i;

// A path or a URL.
const PATH_OR_URL_RE = /\b[a-z]:[\\/]|https?:\/\//i;

// A short evidence challenge refers to the preceding task even without naming
// its target again. It needs observation, not the no-tools conversation protocol.
// This changes model guidance only; Authority still decides every execution.
const VERIFICATION_FOLLOWUP_RE = /^\s*(?:did\s+you|have\s+you)\s+(?:(?:actually|really|already|just)\s+)?(?:check(?:ed)?|inspect(?:ed)?|verif(?:y|ied)|test(?:ed)?)\b/i;

/**
 * Does this request point at live state, an external source, or an explicitly
 * named capability? Returns { needs_tool, signals } and NEVER throws.
 */
export function classifyToolNeed(message) {
  const raw = String(message || '');
  const signals = {
    named_tool: NAMED_TOOL_RE.test(raw),
    path_or_url: PATH_OR_URL_RE.test(raw),
    live_target: LIVE_TARGET_RE.test(raw),
    // A request to open a named desktop application points at the LIVE desktop,
    // so it needs a capability - the computer_* verbs. Without this the tool
    // block told the model the request needed nothing, and the resident
    // answered in prose instead of driving the screen.
    desktop_app: DESKTOP_APP_RE.test(raw),
    inspect_all: INSPECT_VERB_RE.test(raw) && GENERIC_OBJECT_RE.test(raw),
    verification_followup: VERIFICATION_FOLLOWUP_RE.test(raw),
  };
  return { needs_tool: Object.values(signals).some(Boolean), signals };
}

/**
 * Render the task-scoped TOOL block for the prompt.
 *
 * It states plainly that the COMPLETE universe remains legal, so the model is
 * never told that a capability it did not see does not exist — that would be
 * a lie, and it would push the resident into inventing or refusing work.
 */
export function renderToolBlock(selection, { writeRoots = [], readRoots = [], needsTool = null } = {}) {
  const byClass = { 0: [], 1: [], 2: [] };
  for (const t of selection.tools) (byClass[t.class] ?? byClass[1]).push(t.name);

  // R3c: a request that needs no capability must not be SHOWN a list of them.
  //
  // Measured on the live engine at the shipped tool budget: the projection
  // advertised 14 capability names for "why is this build system failing"
  // while the binding tool protocol - the last section of the prompt, so the
  // instruction the model reads last - said the request needs no capability.
  // The model resolved the contradiction by enumerating the advertised list
  // and calling three of those names in ONE reply. The runtime fails a
  // multi-intent reply closed, so nothing ran, and the turn ended as a
  // capability dump instead of a diagnosis. The same shape appeared in 2 of 3
  // runs of the same case.
  //
  // The names are removed. Two things are deliberately NOT done:
  //   - the "this request needs no capability" statement is NOT restated here.
  //     It belongs in the TOOL PROTOCOL, which is read last. Stating it in
  //     both places was measured to backfire in R5.8: the model quoted the
  //     two copies back and commented on the instruction instead of answering.
  //   - the boundary is NOT narrowed. The complete universe remains legal, and
  //     a capability the operator names explicitly is still executed. A
  //     request that names one is classified as needing a tool, so it keeps
  //     the full block.
  if (needsTool === false) {
    return [
      `### TOOLS FOR THIS TASK (task-scoped: ${selection.task_class} - ${selection.label})`,
      `The complete Cipher capability universe (${selection.authority_size} capabilities) remains legal;`,
      'if the operator names a capability exactly, it will be executed through the same gate.',
    ].join('\n');
  }

  const lines = [
    `### TOOLS FOR THIS TASK (task-scoped: ${selection.task_class} — ${selection.label})`,
    `READ (class 0, free): ${byClass[0].join(', ') || '(none)'}`,
    `ACTION (class 1, grant/approval): ${byClass[1].join(', ') || '(none)'}`,
    `DESTRUCTIVE (class 2, explicit): ${byClass[2].join(', ') || '(none)'}`,
    `WRITE ROOTS (yours): ${writeRoots.join(', ') || '(none reported)'}`,
    `This is a task-scoped VIEW. The complete Cipher capability universe (${selection.authority_size} capabilities) remains legal;`,
    'if the operator needs a capability outside this set, name it exactly and it will be executed through the same gate.',
  ];
  // MEASURED (R3o, live Qwen3.5-4B, frozen v5 suite): the Cipher home was
  // advertised ONLY as a WRITE root, and the model reasoned from that - "the
  // identity folder is not within the permitted write root, so I cannot read
  // it" - and declined a request it could have answered with one call. The
  // read scope is stated separately, because a class-0 read is not a write.
  //
  // The line is printed only when there IS a read scope to state. A scope that
  // does not exist is not printed as "(none reported)": that is noise, and it
  // would cost prompt budget on every request with no live workspace context.
  if (readRoots.length) {
    lines.splice(3, 0, `READ ROOTS (class 0, free): ${readRoots.join(', ')}`);
  }
  if (needsTool === true) {
    lines.push(
      'THIS REQUEST POINTS AT LIVE STATE OR AN EXTERNAL SOURCE. Look it up with the capabilities above before you '
      + 'answer. If a call is refused, say what was refused and what you could not find - never answer as if you had seen it.',
    );
  }
  // An MCP tool's arguments are the SERVER's own; the signature travels with
  // the description so the model calls it with what the server declared.
  const mcpTools = selection.tools.filter((t) => String(t.name).startsWith('mcp__'));
  if (mcpTools.length) {
    lines.push('MCP TOOLS (operator-configured servers; call with exactly the arguments shown):');
    for (const t of mcpTools) lines.push('  ' + t.name + (t.desc ? ' - ' + t.desc : ''));
  }
  // The scope of the home read, stated as a fact about the capability rather
  // than as an instruction, so it cannot be quoted back as a rule.
  if (selection.names.includes('fs_read') && readRoots.length) {
    lines.push(
      'fs_read reads a file in that root, or lists a folder when the path is a directory;'
      + ' a relative path resolves against it.',
    );
  }
  return lines.join('\n');
}

/**
 * Render the COMPACT live context for the task. Only the sections the task
 * needs are rendered; everything else is UNKNOWN rather than omitted, so the
 * model never mistakes absence for evidence.
 */
export function renderContextBlock(selection, live = {}) {
  const sections = [];
  const wanted = new Set(selection.context || []);
  if (wanted.has('device') && live.device) {
    sections.push(`DEVICE: ${live.device}`);
  }
  if (wanted.has('workspace') && live.workspace) {
    sections.push(`WORKSPACE: ${live.workspace}`);
  }
  if (wanted.has('documents') && live.documents) {
    sections.push(`DOCUMENTS: ${live.documents}`);
  }
  if (wanted.has('projects') && live.projects) {
    sections.push(`PROJECTS: ${live.projects}`);
  }
  if (wanted.has('mesh') && live.mesh) {
    sections.push(`MESH: ${live.mesh}`);
  }
  if (wanted.has('tasks') && live.tasks) {
    sections.push(`TASKS: ${live.tasks}`);
  }
  if (wanted.has('memory') && live.memory) {
    sections.push(`MEMORY: ${live.memory}`);
  }
  if (wanted.has('web') && live.web) {
    sections.push(`WEB: ${live.web}`);
  }
  if (wanted.has('authority') && live.authority) {
    sections.push(`AUTHORITY: ${live.authority}`);
  }
  if (!sections.length) return '';
  return `### TASK CONTEXT (compact; sections not shown are UNKNOWN)\n${sections.join('\n')}`;
}

/** Rough token estimate for a prompt budget check (4 chars/token is close enough). */
export function estimateTokens(text) {
  return Math.ceil(String(text || '').length / 4);
}

/**
 * The whole R1 contract in one pure call: classify, select, render.
 */
export function buildTaskPlan({ message = '', legalTools = [], live = {}, writeRoots = [], readRoots: readRootsArg = null } = {}) {
  const task = classifyTask(message);
  const selection = selectCapabilities({ taskClass: task.task_class, legalTools, message });
  const toolNeed = classifyToolNeed(message);
  // The read scope is the Cipher home: fs_read's default root. It is advertised
  // separately from the write roots because a class-0 read is not a write, and
  // because MEASURED (R3o) the model refused a readable file because the home
  // had only ever been shown to it as a write root.
  // The read scope is a RUNTIME FACT and is passed in, not guessed here. It
  // used to be derived from live.workspace, which is CipherHome alone - so
  // the mission root was invisible to the model and it refused to read
  // there even though the runtime would have allowed it.
  const readRoots = Array.isArray(readRootsArg) && readRootsArg.length
    ? readRootsArg
    : (live.workspace ? [live.workspace] : []);
  const toolBlock = renderToolBlock(selection, { writeRoots, readRoots, needsTool: toolNeed.needs_tool });
  const contextBlock = renderContextBlock(selection, live);
  const text = [toolBlock, contextBlock].filter(Boolean).join('\n');
  return {
    task,
    selection,
    tool_need: toolNeed,
    tool_block: toolBlock,
    context_block: contextBlock,
    text,
    estimated_tokens: estimateTokens(text),
    surfaced_capabilities: selection.names.length,
    authority_capabilities: selection.authority_size,
  };
}
