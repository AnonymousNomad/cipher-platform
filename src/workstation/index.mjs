import path from 'node:path';
import fs from 'node:fs';
import * as device from './caps/device-state.mjs';import * as documents from './caps/documents.mjs';
import * as workspace from './caps/workspace.mjs';
import * as scratchpad from './caps/scratchpad.mjs';
import * as memory from '../memory.mjs';
import * as helix from '../memory/helix-adapter.mjs';
import * as tasks from '../tasks.mjs';
import * as journal from '../journal.mjs';
import * as delegation from '../delegation/broker.mjs';
import { LOCAL_HELPER_PROJECT_FILE_BYTES, localHelperAuditArgs } from '../delegation/local-helper.mjs';
import * as vision from '../capabilities/vision.mjs';
import * as voice from '../capabilities/voice.mjs';
import * as audio from '../capabilities/audio.mjs';
import * as camera from '../capabilities/camera.mjs';
import * as desktop from '../capabilities/desktop.mjs';
import * as computer from '../capabilities/computer.mjs';
import * as discord from '../capabilities/discord.mjs';
import * as adb from '../capabilities/adb.mjs';
import * as godot from './caps/godot.mjs';
import { currentExecutionTrace, executeTracedTool, withExecutionTraceContext } from '../execution-trace.mjs';
import { CIPHER_HOME, CIPHER_MISSION_ROOT } from '../config.mjs';
import * as browser from '../capabilities/browser.mjs';
import * as browserdev from '../capabilities/browser-dev.mjs';
import * as whyRunning from '../capabilities/why-running.mjs';
import * as plugins from '../plugins/manager.mjs';
import { organs, tts } from '../engine/admission.mjs';
import * as authority from '../authority.mjs';
import * as assignmentGate from './v0/assignment.mjs';
// V0 Workstation tool bus — OS-level awareness + execution (the "physical laptop").
import * as v0env from './v0/env.mjs';
import * as v0term from './v0/terminal.mjs';
import * as live from '../voice/live.mjs';
import * as voiceTurn from '../voice/turn.mjs';
import * as conversationAffordances from '../harness/conversation-affordances.mjs';
import * as v0fs from './v0/fs.mjs';
import * as v0fsops from './v0/fs-ops.mjs';
import * as v0patch from './v0/patch.mjs';
import * as v0search from './v0/search.mjs';
import * as v0git from './v0/git.mjs';
import * as v0gitw from './v0/git-write.mjs';
import * as v0build from './v0/build.mjs';
import * as v0runtime from './v0/runtime.mjs';
import { inspectApplication } from './v0/application-diagnostics.mjs';
import * as v0mesh from './v0/mesh.mjs';
import * as awareness from './v0/awareness.mjs';
import { attachCovertVeritas } from '../covert/veritas-bridge.mjs';
import * as toolchain from './v0/toolchain.mjs';
import * as storage from './v0/storage.mjs';
import * as receipt from './v0/receipt.mjs';
import { snapshot } from './v0/snapshot.mjs';
import * as v0pty from '../terminal/pty-sessions.mjs';
import * as v0jobs from '../terminal/jobs.mjs';

// THE MODEL'S PERSISTENT TERMINAL (slice 3). Every call passes owner:'model':
// operator sessions live behind an owner wall in the same registry and answer
// SESSION_NOT_FOUND here. The model's own shells persist across tool calls
// until it closes them, and terminal_list only ever shows its own sessions.
async function modelTerminalRead(sessionId, { after = 0, maxChars, waitMs = 0 } = {}) {
  const wait = Math.max(0, Math.min(3000, Number(waitMs) || 0));
  const deadline = Date.now() + wait;
  for (;;) {
    const r = v0pty.readSession(sessionId, { owner: 'model', after, maxChars });
    if (!r.ok) return { ...r, session_id: sessionId ?? null };
    if (r.chunks.length > 0 || Date.now() >= deadline || !r.alive) {
      return {
        ok: true,
        session_id: sessionId,
        text: r.chunks.map((c) => c.text).join(''),
        cursor: r.cursor,
        alive: r.alive,
        exit_code: r.exit_code,
      };
    }
    await new Promise((resolve) => setTimeout(resolve, 80));
  }
}

async function modelTerminalOpen(a = {}) {
  const shell = a.shell || 'pwsh';
  if (!v0pty.SHELLS.includes(shell)) return { ok: false, error: 'UNKNOWN_SHELL', shells: [...v0pty.SHELLS] };
  const exe = shell === 'cmd' ? 'cmd.exe' : shell === 'powershell' ? 'powershell.exe' : 'pwsh.exe';
  const dir = a.cwd === undefined || a.cwd === null ? process.cwd() : String(a.cwd);
  try { if (!fs.statSync(dir).isDirectory()) return { ok: false, error: 'INVALID_CWD', cwd: dir }; } catch { return { ok: false, error: 'INVALID_CWD', cwd: dir }; }
  // The same storage-admission matrix that gates terminal_execute gates the
  // model's PTY: an interactive shell is not a way around a degraded volume's
  // restrictions. Operator approval arrives as args.approval (invokeOperatorApproved).
  const admission = await storage.terminalPreflight({ cwd: dir, argv: [exe], env: 'windows', approval: !!a.approval });
  if (!admission.allowed) return { ok: false, error: 'STORAGE_RESTRICTED', storage_preflight: admission };
  const r = v0pty.openSession({ owner: 'model', shell, cwd: dir, cols: a.cols, rows: a.rows });
  return r.ok ? { ...r, session_id: r.id } : r;
}

async function modelTerminalSend(a = {}) {
  const id = a.session_id;
  const data = String(a.text ?? '') + (a.enter === false ? '' : '\r');
  const wrote = v0pty.writeSession(id, { owner: 'model', data });
  if (!wrote.ok) return { ...wrote, session_id: id ?? null };
  return modelTerminalRead(id, { after: a.after, maxChars: a.maxChars, waitMs: a.wait_ms === undefined ? 350 : a.wait_ms });
}

// A registry maps capability names to deterministic functions. The model does
// not need to know how Windows works: it asks the workstation for a capability
// and the workstation performs the work.
const REGISTRY = {
  device_state: { fn: (a) => device.deviceState(a), desc: 'Read-only laptop state (cpu/ram/disk/uptime)', class: 0 },
  doc_find: { fn: (a) => documents.find(a), desc: 'Find documents by name across allowed roots', class: 0 },
  doc_read: { fn: (a) => documents.read(a), desc: 'Read a text document from your documents area', class: 0 },
  doc_create: { fn: (a) => documents.create(a), desc: 'Create a document in CipherHome/documents', class: 1 },
  workspace_list: { fn: (a) => workspace.list(a), desc: 'List a folder inside the Cipher home', class: 0 },
  workspace_write: { fn: (a) => workspace.writeFile({ ...a, content: a?.content ?? a?.text }), desc: 'Write a file inside CipherHome', class: 1 },
  workspace_read: {
    fn: (a) => workspace.readFile({
      relPath: a?.relPath ?? a?.rel_path ?? (a?.subdir ? `${a.subdir}/${a.name || ''}` : a?.name),
    }),
    desc: 'Read a file inside the Cipher home',
    class: 0,
  },
  memory_add: { fn: (a) => memory.addMemory(a), desc: 'Store a memory', class: 1 },
  memory_retrieve: { fn: (a) => memory.retrieve(a?.query || '', a?.k || 6), desc: 'Retrieve relevant memories', class: 0 },
  helix_status: { fn: () => helix.status(), desc: 'Tier-A ↔ Helix sidecar status', class: 0 },
  helix_recall: { fn: (a) => helix.recall(a?.query || a?.q || '', { k: a?.k || 6, budgetTokens: a?.budget_tokens || a?.budgetTokens || 600, scope: a?.scope || null }), desc: 'Bounded Helix-event recall with provenance and supersession', class: 0 },
  helix_sync: { fn: (a) => helix.sync({ full: a?.full === true }), desc: 'Mirror Cipher memory into the local Helix event sidecar', class: 1 },
  task_add: { fn: (a) => tasks.addTask(a), desc: 'Add a task / reminder', class: 1 },
  task_list: { fn: () => tasks.openTasks(), desc: 'List open tasks', class: 0 },
  cloud_ask: {
    fn: async (a) => {
      const question = typeof a?.question === 'string' ? a.question.trim()
        : (typeof a?.q === 'string' ? a.q.trim() : '');
      if (!question) return { ok: false, error: 'QUESTION_REQUIRED' };
      if (question.length > 8000) return { ok: false, error: 'QUESTION_TOO_LONG', detail: '8000' };
      const reviewer = await import('../harness/cloud-delegation-reviewer.mjs');
      const mode = reviewer.delegationMode();
      if (mode !== 'ASK') return { ok: false, error: 'DELEGATION_MODE_OFF', detail: 'CIPHER_DELEGATION_MODE=' + mode };
      const options = reviewer.listCloudModelOptions();
      if (!options.length) return { ok: false, error: 'NO_CLOUD_MODEL_AVAILABLE' };
      const { allChatTurns } = await import('../session.mjs');
      const conversation = [];
      for (const turn of allChatTurns()) {
        const id = String(turn.id || turn.ts || 'legacy-' + conversation.length);
        if (turn.operator) conversation.push({ id: id + '-user', kind: 'user', text: String(turn.operator) });
        if (turn.reply) conversation.push({ id: id + '-assistant', kind: 'assistant', text: String(turn.reply) });
      }
      // THE OPERATOR PICKS THE MODEL. The model asked; the question window lists
      // every cloud model available and the operator answers with one choice
      // (<slot>|<model>). The turn waits for that answer, bounded.
      const pendingMod = await import('../pending.mjs');
      const rec = pendingMod.openPending({
        kind: 'question',
        question: 'Cloud delegation requested: ' + question,
        capability: 'cloud_ask',
        options: {
          type: 'cloud_model_choice',
          models: options,
          recommended: reviewer.recommendedCloudOptionKey(options),
        },
        context: { capability: 'cloud_ask' },
      });
      const envTimeout = Number(process.env.CIPHER_CLOUD_ASK_TIMEOUT_MS);
      const timeoutMs = Number.isFinite(envTimeout) && envTimeout > 0 ? envTimeout : 600000;
      const deadline = Date.now() + timeoutMs;
      let current = pendingMod.getPending(rec.id);
      while (current && current.status === 'open' && Date.now() < deadline) {
        await new Promise((resolve) => setTimeout(resolve, 300));
        current = pendingMod.getPending(rec.id);
      }
      if (!current || current.status === 'open') {
        try { pendingMod.decidePending(rec.id, { decision: 'expired', by: assignmentGate.actorWorker(), reason: 'OPERATOR_DID_NOT_ANSWER' }); } catch { /* already decided */ }
        return { ok: false, error: 'DELEGATION_ASK_TIMEOUT', pending_id: rec.id };
      }
      if (current.status !== 'answered' && current.status !== 'approved') {
        return { ok: false, error: 'DELEGATION_DENIED', pending_id: rec.id };
      }
      const choiceKey = typeof current.answer === 'string' ? current.answer.trim() : '';
      const chosen = options.find((option) => option.key === choiceKey);
      if (!chosen) return { ok: false, error: 'DELEGATION_CHOICE_INVALID', detail: choiceKey || null, pending_id: rec.id };
      const result = await reviewer.askCloudDelegation({ question, conversation, slotId: chosen.slot, model: chosen.model });
      try {
        pendingMod.recordResult(rec.id, { ok: result.ok === true, answer: result.ok ? result.answer : null, error: result.error ?? null, provider: result.provider ?? null, model: result.model ?? null });
      } catch { /* the ledger already holds the decision */ }
      return result;
    },
    desc: 'Ask the cloud delegate (Delegation Mode D1 ASK) one bounded question; the operator picks the cloud model from the question window; sends the whole conversation and returns the answer with its receipt; requires a grant',
    class: 1,
  },
  delegate_create: {
    fn: async (a) => {
      const input = a?.args && typeof a.args === 'object' && !Array.isArray(a.args)
        ? { ...a, ...a.args }
        : { ...(a || {}) };
      delete input.args;
      const pick = (...names) => {
        for (const n of names) if (typeof input[n] === 'string' && input[n].trim()) return input[n].trim();
        return null;
      };
      const projectRoot = pick('project_root', 'workspace', 'cwd', 'path');
      const objective = pick('objective', 'delegate_summary', 'task', 'mission')
        || (projectRoot ? 'Read MISSION.md in your isolated workspace and execute it. Return the result, artifact list, and verification evidence.' : null);
      const acceptanceRaw = input.acceptance_criteria;
      const acceptance = Array.isArray(acceptanceRaw)
        ? acceptanceRaw.map(String)
        : (acceptanceRaw && typeof acceptanceRaw === 'object'
          ? Object.values(acceptanceRaw).map(String)
          : (acceptanceRaw ? [String(acceptanceRaw)] : []));
      if (!acceptance.length && projectRoot) acceptance.push('mission completed with evidence and artifact list');
      const constraintsRaw = input.constraints;
      const constraints = Array.isArray(constraintsRaw)
        ? constraintsRaw.map(String)
        : (constraintsRaw && typeof constraintsRaw === 'object'
          ? Object.values(constraintsRaw).map(String)
          : (constraintsRaw ? [String(constraintsRaw)] : []));
      const created = await delegation.create({
        ...input,
        objective,
        specialist: pick('specialist', 'delegate_name', 'worker', 'specialist_id'),
        project_root: projectRoot,
        acceptance_criteria: acceptance,
        constraints,
      });
      const task = created?.task;
      if (task?.id && ['QUEUED', 'DISPATCHING', 'RUNNING'].includes(task.status)) {
        const waited = await delegation.wait(task.id, { timeoutMs: 180000 });
        const finalTask = waited?.task ?? waited;
        if (!finalTask || !['COMPLETE', 'FAILED', 'CANCELLED'].includes(finalTask.status)) {
          const cancelled = await delegation.cancel(task.id, 'DELEGATE_WAIT_TIMEOUT');
          return { ok: false, error: 'DELEGATION_TIMEOUT', detail: 'child did not reach a terminal state within 180s; cancelled to avoid an orphan', task: cancelled?.task ?? finalTask };
        }
        return { ...created, ...waited, task: finalTask };
      }
      return created;
    },
    desc: 'Create an explicitly selected external specialist task; local advisory roles use local_helper_create',
    class: 1,
  },
  local_helper_create: {
    fn: (a) => delegation.createLocalHelper({
        role: a?.role,
        objective: a?.objective,
        context: a?.context ?? '',
        project_root: a?.project_root ?? null,
        evidence_paths: a?.evidence_paths,
        acceptance_criteria: a?.acceptance_criteria,
        constraints: a?.constraints,
        seat: a?.seat ?? null,
        job: a?.job ?? null,
      }, {
        readEvidence: async ({ projectRoot, paths, signal } = {}) => withExecutionTraceContext(null, async () => {
          if (signal?.aborted) return { ok: false, error: 'CANCELLED' };
          const before = await invoke('git_status', { repo: projectRoot });
          if (before?.ok !== true) return { ok: false, error: before?.error || 'PROJECT_STATUS_READ_FAILED' };
          const files = [];
          for (const filePath of paths || []) {
            if (signal?.aborted) return { ok: false, error: 'CANCELLED' };
            const response = await invoke('fs_read', {
              roots: [projectRoot],
              path: filePath,
              maxBytes: LOCAL_HELPER_PROJECT_FILE_BYTES,
              rejectSymlinks: true,
            });
            if (response?.ok !== true) return { ok: false, error: response?.error || 'PROJECT_FILE_READ_FAILED', path: filePath };
            files.push({ path: filePath, response });
          }
          const after = await invoke('git_status', { repo: projectRoot });
          if (after?.ok !== true) return { ok: false, error: after?.error || 'PROJECT_STATUS_READ_FAILED' };
          return { ok: true, before, files, after };
        }),
      }),
    desc: 'Queue one bounded same-model advisory helper. Optional source sharing reads only up to three operator-selected files through existing assignment and read-only Authority gates; the helper itself has no tools, filesystem, network, external-provider access, or memory',
    class: 1,
  },
  delegate_status: { fn: (a) => delegation.status(a?.id), desc: 'Read one child mission record', class: 0 },
  delegate_wait: { fn: (a) => delegation.wait(a?.id, { timeoutMs: a?.timeoutMs }), desc: 'Wait for a child mission to reach a terminal state', class: 0 },
  delegate_list: { fn: () => delegation.list(), desc: 'List child mission records', class: 0 },
  delegate_summary: { fn: () => delegation.summary(), desc: 'Delegation broker counts, adapter state and recent child missions', class: 0 },
  delegate_cancel: { fn: (a) => delegation.cancel(a?.id, a?.reason), desc: 'Cancel a pending child mission', class: 1 },
  journal_write: { fn: (a) => journal.writeJournal(a?.text || '', a || {}), desc: "Write to Cipher's journal", class: 1 },

  // Scratchpad — Cipher's working memory. Reads=0; writes/resets=1.
  scratchpad_list: { fn: () => scratchpad.list(), desc: 'List scratchpad notes', class: 0 },
  scratchpad_read: { fn: (a) => scratchpad.read(a || {}), desc: 'Read a scratchpad note', class: 0 },
  scratchpad_write: { fn: (a) => scratchpad.write(a || {}), desc: 'Write/replace a scratchpad note', class: 1 },
  scratchpad_append: { fn: (a) => scratchpad.append(a || {}), desc: 'Append to a scratchpad note', class: 1 },
  scratchpad_clear: { fn: (a) => scratchpad.clear(a || {}), desc: 'Reset a scratchpad note (truncate)', class: 1 },

  // Senses — one Cipher, replaceable organs. Authorities: reads=0, real actions=1.
  senses: { fn: () => ({ organs: organs(), tts: tts() }), desc: 'Which sensory/reasoning organs are runnable', class: 0 },

  vision_mode: { fn: (a) => (a?.mode ? vision.setMode(a.mode) : vision.mode()), desc: 'Get/set vision mode (OFF|ON_DEMAND|ACTIVE_ASSISTANCE)', class: 1 },
  vision_capture_screen: { fn: () => vision.capture_screen(), desc: 'Capture the screen to a transient PNG', class: 1 },
  vision_capture_window: { fn: () => vision.capture_window(), desc: 'Capture screen + foreground window metadata', class: 1 },
  vision_inspect_screen: { fn: (a) => vision.inspect_screen(a || {}), desc: 'Look at the screen and describe it (needs VL runtime)', class: 0 },
  vision_inspect_image: { fn: (a) => vision.inspect_image(a || {}), desc: 'Inspect an image file (needs VL runtime)', class: 0 },
  vision_compare_frames: { fn: (a) => vision.compare_frames(a || {}), desc: 'Compare two frames (needs VL runtime)', class: 0 },
  vision_remember_observation: { fn: (a) => vision.remember_observation(a || {}), desc: 'Store a screen observation with confidence', class: 1 },

  voice_speak: { fn: (a) => voice.speak(a?.text, a || {}), desc: 'Speak text aloud with the local voice', class: 1 },
  voice_stop: { fn: () => voice.stop(), desc: 'Interrupt / stop speaking', class: 0 },
  voice_live_status: { fn: () => live.liveStatus(), desc: 'LIVE status: on or off, microphone state, and the measured runtime qualification', class: 0 },
  voice_live_set: { fn: (a) => live.setLive(a?.on === true), desc: 'Turn LIVE (always-ready voice) on or off; refuses while the wake-word runtime is missing', class: 1 },
  voice_spoken_turn: {
    fn: async (a) => {
      // THE TURN MUST REACH THE GOVERNED PIPELINE. Without a handler the THINK
      // stage resolved vocabulary and intent and produced no answer, so the
      // receipt could never carry a spoken reply. router.mjs imports this bus,
      // so the handler is imported at call time: a static import would be a cycle.
      const { handleMessage } = await import('../router.mjs');
      return voiceTurn.spokenTurn({ ...(a || {}), handleMessage });
    },
    desc: 'Run one voice turn and return a receipt with every stage timed',
    class: 1,
  },
  // THE CONVERSATION AFFORDANCES. A read is class 0; the three that act on the
  // conversation are class 1, so the operator approves each one.
  conversation_affordances: { fn: () => conversationAffordances.affordanceState(), desc: 'Read the conversation affordance state: live turn, queued messages, pending steers, checkpoint', class: 0 },
  conversation_side_chat: { fn: (a) => conversationAffordances.sideChatFor({ text: a?.text }), desc: 'Start a side chat beside the main conversation; the main transcript does not move', class: 1 },
  conversation_compact: { fn: (a) => conversationAffordances.compactFor({ requestedBy: a?.requestedBy }), desc: 'Compact the conversation on request; refused while a turn is live', class: 1 },
  conversation_fork: { fn: (a) => conversationAffordances.forkFor({ at: a?.at, id: a?.id }), desc: 'Fork the conversation into a child session; the parent does not change', class: 1 },
  voice_profile: { fn: (a) => (a && Object.keys(a).length ? voice.setProfile(a) : voice.profile()), desc: 'Get/set voice profile', class: 1 },

  audio_status: { fn: () => audio.status(), desc: 'Microphone / EARS status (real local STT backend truth)', class: 0 },
  audio_mode: { fn: (a) => (a?.mode ? audio.setMode(a.mode) : audio.status()), desc: 'Get/set audio mode (OFF|PUSH_TO_TALK|CONVERSATION)', class: 1 },
  audio_devices: { fn: () => audio.listCaptureDevices(), desc: 'Enumerate local capture devices', class: 0 },
  audio_set_device: { fn: (a) => audio.setCaptureDevice(a?.device || a?.name), desc: 'Select the local push-to-talk capture device', class: 1 },
  audio_listen_once: { fn: (a) => audio.listen_once(a || {}), desc: 'Push-to-talk: capture one utterance and transcribe locally', class: 1 },
  audio_cancel: { fn: () => audio.cancelListening(), desc: 'Cancel the live push-to-talk capture/transcription', class: 0 },
  audio_conversation_start: { fn: () => audio.conversation_start(), desc: 'Start continuous conversation (not implemented; truthful refusal)', class: 1 },
  audio_conversation_stop: { fn: () => audio.conversation_stop(), desc: 'Stop continuous conversation', class: 0 },

  camera_status: { fn: () => camera.status(), desc: 'Camera status / consent state', class: 0 },

  // Desktop (structured Windows UIA). Reads/status=0; invoke/set_value=1;
  // raw input=2 (highest gate; only when structured mechanisms cannot act).
  // COMPUTER USE - the real desktop: windows, mouse, keyboard, screen. The same
  // verbs as MiniMax Code's computer use; every call raises the purplish-pink
  // operator overlay ('Cipher is using your computer'). Reads are class 0; the
  // things that move the mouse or keyboard are class 1 (operator grant).
  computer_desktop_state: { fn: (a) => computer.desktopState(a), desc: 'Capture the whole desktop (screenshot) - computer use', class: 0 },
  computer_display_list: { fn: () => computer.displayList(), desc: 'List displays (bounds, primary, virtual screen)', class: 0 },
  computer_window_list: { fn: () => computer.windowList(), desc: 'List visible top-level windows with hwnd and bounds', class: 0 },
  computer_app_list: { fn: () => computer.appList(), desc: 'List apps with a visible main window', class: 0 },
  computer_app_state: { fn: (a) => computer.appState(a), desc: 'Read a window structure: bounds + interactive controls with screen rectangles (pid or title)', class: 0 },
  computer_verify_state: { fn: (a) => computer.verifyState(a), desc: 'Poll until a window title appears (title, timeoutMs)', class: 0 },
  computer_window_set_frame: { fn: (a) => computer.windowSetFrame(a), desc: 'Move/resize a window by hwnd (x, y, width, height)', class: 1 },
  computer_app_launch: { fn: (a) => computer.appLaunch(a), desc: 'Launch an app (path, args)', class: 1 },
  computer_app_activate: { fn: (a) => computer.appActivate(a), desc: 'Bring a window to the foreground (hwnd or title)', class: 1 },
  computer_click: { fn: (a) => computer.click(a), desc: 'Click at screen x,y (button left|right|middle, count)', class: 1 },
  computer_drag: { fn: (a) => computer.drag(a), desc: 'Drag from x1,y1 to x2,y2', class: 1 },
  computer_scroll: { fn: (a) => computer.scroll(a), desc: 'Scroll the wheel at x,y (delta, default -120)', class: 1 },
  computer_type: { fn: (a) => computer.type(a), desc: 'Type text into the focused control (Unicode input)', class: 1 },
  computer_key: { fn: (a) => computer.key(a), desc: 'Press a key or chord, e.g. ctrl+c, enter, alt+f4', class: 1 },
  computer_batch: { fn: (a) => computer.batch(a), desc: 'Run a sequence of computer steps in order (steps: [{op, args}])', class: 1 },
  desktop_status: { fn: () => desktop.desktop_status(), desc: 'Desktop/UIA capability status (truthful availability)', class: 0 },
  desktop_apps: { fn: () => desktop.desktop_apps(), desc: 'Enumerate visible top-level windows', class: 0 },
  desktop_inspect: { fn: (a) => desktop.desktop_inspect(a || {}), desc: 'Bounded UIA tree of a window', class: 0 },
  desktop_find: { fn: (a) => desktop.desktop_find(a || {}), desc: 'Find a control by stable attributes', class: 0 },
  desktop_read: { fn: (a) => desktop.desktop_read(a || {}), desc: 'Read a control name/value/state', class: 0 },
  desktop_wait: { fn: (a) => desktop.desktop_wait(a || {}), desc: 'Bounded wait for a window to appear', class: 0 },
  desktop_invoke: { fn: (a) => desktop.desktop_invoke(a || {}), desc: 'Invoke a control via UIA patterns (mutation, Authority-gated)', class: 1 },
  desktop_set_value: { fn: (a) => desktop.desktop_set_value(a || {}), desc: 'Set a supported control value (mutation, Authority-gated)', class: 1 },
  desktop_capture: { fn: () => desktop.desktop_capture(), desc: 'Capture screen via the vision backend (class 1)', class: 1 },
  camera_enable: { fn: () => camera.enable(), desc: 'Explicitly enable camera (shows privacy indicator)', class: 1 },
  camera_disable: { fn: () => camera.disable(), desc: 'Disable camera', class: 0 },
  camera_snapshot: { fn: () => camera.camera_snapshot(), desc: 'Take a camera snapshot (needs runtime)', class: 1 },

  // Tablet bridge (ADB). Reads=0; installs/push/reboot=1 (approval).
  adb_status: { fn: () => adb.status(), desc: 'ADB availability', class: 0 },
  adb_devices: { fn: () => adb.devices(), desc: 'List connected Android devices', class: 0 },
  godot_version: { fn: () => godot.version(), desc: 'Probe the installed Godot executable and version', class: 0 },
  godot_run: { fn: (a) => godot.run(a || {}), desc: 'Run a Godot project headless in an authorized workspace (bounded frames)', class: 1 },
  // A project that can be RUN but not BUILT is not shippable. The export
  // returns EVIDENCE about the artifact - its path, its size, its digest -
  // not a claim that an export happened.
  godot_export: {
    fn: (a) => godot.exportBuild(a || {}),
    desc: 'Export a shippable Godot build from a named export preset, and report the artifact size and digest',
    class: 1,
  },
  godot_presets: {
    fn: (a) => {
      try {
        return { ok: true, result: { presets: godot.listPresets(a?.project) } };
      } catch (error) {
        return { ok: false, error: error?.code || 'PATH_REFUSED' };
      }
    },
    desc: 'List the export presets a Godot project declares',
    class: 0,
  },
  adb_shell: { fn: (a) => adb.shell(a || {}), desc: 'Run a bounded adb shell command', class: 0 },
  adb_package_info: { fn: (a) => adb.packageInfo(a || {}), desc: 'Inspect an installed package', class: 0 },
  adb_logcat: { fn: (a) => adb.logcat(a || {}), desc: 'Capture recent logcat lines', class: 0 },
  adb_storage: { fn: (a) => adb.storage(a || {}), desc: 'Tablet storage usage', class: 0 },
  adb_screenshot: { fn: (a) => adb.screenshot(a || {}), desc: 'Screenshot the tablet', class: 1 },
  adb_install_apk: { fn: (a) => adb.installApk(a || {}), desc: 'Install an APK on the tablet', class: 1 },
  adb_uninstall: { fn: (a) => adb.uninstall(a || {}), desc: 'Uninstall a package from the tablet', class: 1 },
  adb_pull: { fn: (a) => adb.pull(a || {}), desc: 'Pull a file from the tablet', class: 1 },
  adb_push: { fn: (a) => adb.push(a || {}), desc: 'Push a file to the tablet', class: 1 },
  adb_open_activity: { fn: (a) => adb.openActivity(a || {}), desc: 'Launch an activity on the tablet', class: 1 },
  adb_reboot: { fn: (a) => adb.reboot(a || {}), desc: 'Reboot the tablet', class: 1 },

  // Browser / research. Open+search are visible actions (1); reads are 0.
  browser_status: { fn: () => browser.status(), desc: 'Browser capability status', class: 0 },
  // browser_show opens a URL in the OPERATOR'S OWN visible browser - what a
  // person means by "open this for me". The controlled, scriptable session
  // is browser_open below, and it is the one the model uses for work.
  browser_show: { fn: (a) => browser.open(a || {}), desc: 'Open a URL in the operator\'s visible browser', class: 1 },
  browser_search: { fn: (a) => browser.search(a || {}), desc: 'Open a web search', class: 1 },
  browser_fetch: { fn: (a) => browser.fetchPage(a || {}), desc: 'Fetch and read a web page as text', class: 0 },
  browser_links: { fn: (a) => browser.links(a || {}), desc: 'Extract links from a page', class: 0 },
  browser_summarize_current: { fn: () => browser.summarizeCurrent(), desc: 'Summarize the current live tab (needs CDP)', class: 0 },
  web_search: { fn: async (a) => (await import('../capabilities/web-search.mjs')).search(a || {}), desc: 'Search the web; returns titles, URLs and snippets', class: 0 },

  // ---- REAL BROWSER CONTROL ------------------------------------------------
  //
  // The browser_* capabilities above open and read URLs. These drive a REAL
  // browser: the Edge driver already on disk (playwright-core is present, so
  // nothing is installed). They open pages, click, type, read the rendered
  // DOM, collect console and network evidence, and take screenshots.
  //
  // This is the capability that can PROVE a build works rather than merely
  // that it compiles: click the button, watch the DOM change, keep the
  // screenshot, keep the console log.
  //
  // THE NAMES MATTER. The resident's argument hints already told the model
  // to call browser_click, browser_type, browser_keys, browser_eval,
  // browser_snapshot, browser_evidence, browser_screenshot and
  // browser_close - and none of them EXISTED. The model was instructed to
  // call tools that were not in the registry, which is why an operator
  // grant for them was refused with INVALID_GRANT. The registry now matches
  // what the model is told, exactly.
  //
  // browser_open is the CONTROLLED session - the one the model uses for
  // work. The operator's visible browser is browser_show (above), so there
  // is only ONE obvious way for the model to open a page, and it is the one
  // that can then be clicked, read and photographed.
  //
  // THE NAMES MATTER. The resident's argument hints already told the model
  // to call browser_click, browser_type, browser_keys, browser_eval,
  // browser_snapshot, browser_evidence, browser_screenshot and
  // browser_close - and none of them EXISTED. The model was instructed to
  // call tools that were not in the registry, which is why an operator
  // grant for them was refused with INVALID_GRANT. The registry now matches
  // what the model is told, exactly.
  //
  // Reads are class 0. Actions that are visible to the operator (a window
  // opening, a click, a keystroke, a file written) are class 1 and need a
  // grant. Nothing here is class 2 - none of it destroys anything.
  browser_open: {
    fn: (a) => browserdev.open(a || {}),
    desc: 'Open a URL in a controlled real browser session and report the response',
    class: 1,
  },
  browser_click: {
    fn: (a) => browserdev.click(a || {}),
    desc: 'Click an element in the controlled browser session',
    class: 1,
  },
  browser_type: {
    fn: (a) => browserdev.type(a || {}),
    desc: 'Type text into an element in the controlled browser session',
    class: 1,
  },
  browser_keys: {
    fn: (a) => browserdev.keys(a || {}),
    desc: 'Press keys in the controlled browser session',
    class: 1,
  },
  browser_eval: {
    fn: (a) => browserdev.evaluate(a || {}),
    desc: 'Evaluate JavaScript in the controlled browser page and read the result',
    class: 1,
  },
  browser_snapshot: {
    fn: (a) => browserdev.snapshot(a || {}),
    desc: 'Read the rendered DOM of the controlled browser page',
    class: 0,
  },
  browser_evidence: {
    fn: (a) => browserdev.evidence(a || {}),
    desc: 'Read console and network evidence from the controlled browser session',
    class: 0,
  },
  browser_screenshot: {
    fn: (a) => browserdev.screenshot({
      ...(a || {}),
      // Screenshots are rooted in the platform's own evidence area. The
      // driver refuses a path outside its roots; this is where that root is.
      roots: [path.join(CIPHER_HOME, 'state', 'screenshots')],
      path: a?.path || a?.target || 'screenshot.png',
    }),
    desc: 'Capture a screenshot of the controlled browser into the evidence area',
    class: 1,
  },
  browser_close: {
    fn: () => browserdev.closeSession(),
    desc: 'Close the controlled browser session',
    class: 1,
  },

  // ---- PLUGINS --------------------------------------------------------------
  //
  // The free local extension surface. A plugin is not trusted because it
  // exists: it is trusted because the OPERATOR said so, and even then it
  // runs inside Node's permission-model sandbox with exactly the grants its
  // manifest declared.
  //
  // plugin_trust is class 2 on purpose: a trust decision must be made by the
  // operator, one at a time. It cannot carry a standing grant, so the model
  // can never grant a plugin permission.
  plugin_list: {
    fn: () => plugins.pluginManager().list().then((list) => ({ ok: true, result: { plugins: list, policy: plugins.PLUGIN_CAPABILITY_POLICY } })),
    desc: 'List the installed plugins and whether each is trusted',
    class: 0,
  },
  plugin_presets: {
    fn: () => plugins.pluginManager().presets().then((presets) => ({ ok: true, result: { presets, policy: plugins.PLUGIN_CAPABILITY_POLICY } })),
    desc: 'List the plugin presets available to install',
    class: 0,
  },
  plugin_install: {
    fn: (a) => plugins.pluginManager().installBuiltIn(a?.id).then((list) => ({ ok: true, result: { plugins: list } })),
    desc: 'Install a built-in plugin into the local plugin folder. It still needs the operator\'s trust before it can run.',
    class: 1,
  },
  plugin_scaffold: {
    fn: (a) => plugins.pluginManager().scaffold(a?.id).then((list) => ({ ok: true, result: { plugins: list } })),
    desc: 'Create a plugin folder from a preset template. It still needs the operator\'s trust before it can run.',
    class: 1,
  },
  plugin_trust: {
    fn: (a) => plugins.pluginManager().setTrust(a?.id, a?.trusted === true).then((list) => ({ ok: true, result: { plugins: list } })),
    desc: 'Trust or untrust a plugin. The operator decides this one at a time.',
    class: 2,
  },
  plugin_execute: {
    fn: (a) => plugins.pluginManager().execute(a?.id, a?.payload || {}, { workspace: a?.workspace ?? null }),
    desc: 'Run a trusted plugin inside its sandbox and return its JSON answer',
    class: 1,
  },

  // ---- V0 Workstation tool bus (awareness + OS execution) ----------------
  // Awareness reads are class 0. OS execution that changes state is class 1.
  workstation_snapshot: { fn: (a) => snapshot(a || {}), desc: 'Fixed-shape workstation snapshot (machine/dev/projects/runtime/governance)', class: 0 },
  workstation_toolchain: { fn: (a) => toolchain.toolchainInventory(a || {}), desc: 'CipherToolchainInventory — real installed-tool record (path/version/health/authority per tool)', class: 0 },
  cli_inspect: { fn: (a) => v0env.inspectDevTool(a?.name, { fresh: a?.fresh !== false }), desc: 'Read-only path and fixed version probe for a registered CLI; no arbitrary command or arguments', class: 0 },
  storage_health: { fn: (a) => storage.storageHealth(a || {}), desc: 'Live storage-health projection (disks/volumes/mapping/classification/evidence)', class: 0 },
  storage_admission: {
    fn: (a) => {
      const letter = String(a?.letter || '').toUpperCase();
      const workload = String(a?.workload || 'WRITE_HEAVY').toUpperCase();
      return storage.storageHealth({ fresh: a?.fresh === true }).then((inv) => {
        const r = storage.admissionForLetter(inv, letter, workload, { approval: a?.approval === true });
        return { ok: true, result: r, verification: 'executed' };
      });
    },
    desc: 'Deterministic storage-admission verdict for a drive letter + workload class (READ_LIGHT/WRITE_LIGHT/WRITE_HEAVY/VERIFY_HEAVY/BUILD_HEAVY)',
    class: 0,
  },
  workstation_toolbus_reconcile: {
    fn: (a) => toolchain.reconcileToolBus(a?.inventory ?? null, Object.keys(REGISTRY)),
    desc: 'Capability-family wiring reconciliation; registration is not workflow qualification',
    class: 0,
  },
  workstation_contract: { fn: (a) => awareness.contract(a || {}), desc: 'Full Workstation Awareness Contract (machine/tools/projects/senses/mesh/persistence/governance with explicit availability)', class: 0 },
  worker_mesh_state: { fn: (a) => v0mesh.meshState(a || {}), desc: 'Read-only Worker Mesh state (workers/assignments/policy/activity/handoffs)', class: 0 },
  // An outside-CipherHome write (the shared activity ledger) — action class.
  // It reports Cipher's own status; it can never assign, grant, or reassign.
  worker_mesh_report: { fn: (a) => v0mesh.selfReport(a || {}), desc: "Report Cipher's own status to the mesh activity ledger (STATUS/VERIFIED/BLOCKED/...; no reassignment)", class: 1 },
  workstation_capabilities: { fn: () => listCapabilities(), desc: 'Live capability discovery (all registered capabilities)', class: 0 },
  workstation_env: { fn: (a) => v0env.devEnvironment(a || {}), desc: 'Development environment probe (git/ps/cmd/wsl/python/node/cargo/... )', class: 0 },
  workstation_hardware: { fn: (a) => v0env.hardware(a || {}), desc: 'GPU + network probe (honest UNKNOWN when a probe fails)', class: 0 },

  fs_read: {
    fn: (a) => {
      // Cipher owns TWO areas: its durable home and its mission workspace.
// A run scope lives in the mission root, so a capability rooted at the
// home alone cannot write into it - which is where the acceptance
// battery builds. Both are Cipher's own, so both are allowed.
const roots = Array.isArray(a?.roots) && a.roots.length ? a.roots : [CIPHER_HOME, CIPHER_MISSION_ROOT];
      return v0fs.read({ roots, path: a?.path, maxBytes: a?.maxBytes, rejectSymlinks: a?.rejectSymlinks === true });
    },
    desc: 'Read a file or list a folder inside the Cipher home',
    class: 0,
  },
  fs_hash: { fn: (a) => v0fs.hash({ roots: a?.roots, path: a?.path }), desc: 'Hash a file (proves rollback) inside allowed roots', class: 0 },
  fs_write: {
    fn: (a) => {
      const text = a?.text ?? a?.content;
      if (typeof text !== 'string') throw new Error('TEXT_REQUIRED');
      return v0fs.write({ roots: a?.roots, path: a?.path, text, append: a?.append });
    },
    desc: 'Governed file write inside allowed roots (atomic)',
    class: 1,
  },

    // --- EXACT-CONTEXT EDITING. fs_write replaces a whole file; this changes
    //     only the bytes it names, refuses to guess, and returns a diff. ---
    fs_patch: {
      fn: (a) => {
        // Cipher owns TWO areas: its durable home and its mission workspace.
// A run scope lives in the mission root, so a capability rooted at the
// home alone cannot write into it - which is where the acceptance
// battery builds. Both are Cipher's own, so both are allowed.
const roots = Array.isArray(a?.roots) && a.roots.length ? a.roots : [CIPHER_HOME, CIPHER_MISSION_ROOT];
        return v0patch.applyEdits({ roots, path: a?.path, edits: a?.edits, expected_sha256: a?.expected_sha256, dryRun: a?.dryRun === true });
      },
      desc: 'Apply EXACT-CONTEXT edits to a file (atomic, all-or-nothing, refuses ambiguity, returns a diff)',
      class: 1,
    },
    fs_create: {
      fn: (a) => {
        // Cipher owns TWO areas: its durable home and its mission workspace.
// A run scope lives in the mission root, so a capability rooted at the
// home alone cannot write into it - which is where the acceptance
// battery builds. Both are Cipher's own, so both are allowed.
const roots = Array.isArray(a?.roots) && a.roots.length ? a.roots : [CIPHER_HOME, CIPHER_MISSION_ROOT];
        return v0patch.createFile({ roots, path: a?.path, text: a?.text ?? a?.content ?? '' });
      },
      desc: 'Create a NEW file inside allowed roots (never overwrites an existing one)',
      class: 1,
    },
    fs_search: {
      fn: (a) => {
        // Cipher owns TWO areas: its durable home and its mission workspace.
// A run scope lives in the mission root, so a capability rooted at the
// home alone cannot write into it - which is where the acceptance
// battery builds. Both are Cipher's own, so both are allowed.
const roots = Array.isArray(a?.roots) && a.roots.length ? a.roots : [CIPHER_HOME, CIPHER_MISSION_ROOT];
        return v0search.search({ roots, root: a?.root, pattern: a?.pattern, regex: a?.regex === true, caseSensitive: a?.caseSensitive === true, maxResults: a?.maxResults, glob: a?.glob, include_generated: a?.include_generated === true });
      },
      desc: 'Search file CONTENTS inside allowed roots (literal or regex, bounded)',
      class: 0,
    },
    // ---- ORGANISING: move, quarantine, restore, purge. Quarantine NEVER unlinks;
    //      only purge is irreversible, and it is class 2. ----
    fs_move: {
      fn: (a) => {
        // Cipher owns TWO areas: its durable home and its mission workspace.
// A run scope lives in the mission root, so a capability rooted at the
// home alone cannot write into it - which is where the acceptance
// battery builds. Both are Cipher's own, so both are allowed.
const roots = Array.isArray(a?.roots) && a.roots.length ? a.roots : [CIPHER_HOME, CIPHER_MISSION_ROOT];
        return v0fsops.move({ roots, from: a?.from ?? a?.path, to: a?.to, overwrite: a?.overwrite === true });
      },
      desc: 'Move a file inside allowed roots (reports sha256 before and after)',
      class: 1,
    },
    fs_quarantine: {
      fn: (a) => {
        // Cipher owns TWO areas: its durable home and its mission workspace.
// A run scope lives in the mission root, so a capability rooted at the
// home alone cannot write into it - which is where the acceptance
// battery builds. Both are Cipher's own, so both are allowed.
const roots = Array.isArray(a?.roots) && a.roots.length ? a.roots : [CIPHER_HOME, CIPHER_MISSION_ROOT];
        return v0fsops.quarantine({ roots, path: a?.path, reason: a?.reason ?? null, label: a?.label ?? null });
      },
      desc: 'Move a file to quarantine - NEVER deletes it, and returns how to restore it',
      class: 1,
    },
    fs_restore: {
      fn: (a) => {
        // Cipher owns TWO areas: its durable home and its mission workspace.
// A run scope lives in the mission root, so a capability rooted at the
// home alone cannot write into it - which is where the acceptance
// battery builds. Both are Cipher's own, so both are allowed.
const roots = Array.isArray(a?.roots) && a.roots.length ? a.roots : [CIPHER_HOME, CIPHER_MISSION_ROOT];
        return v0fsops.restore({ roots, id: a?.id ?? null, quarantinePath: a?.quarantine_path ?? null, to: a?.to ?? null });
      },
      desc: 'Restore a quarantined file to where it came from',
      class: 1,
    },
    fs_quarantine_list: {
      fn: (a) => {
        // Cipher owns TWO areas: its durable home and its mission workspace.
// A run scope lives in the mission root, so a capability rooted at the
// home alone cannot write into it - which is where the acceptance
// battery builds. Both are Cipher's own, so both are allowed.
const roots = Array.isArray(a?.roots) && a.roots.length ? a.roots : [CIPHER_HOME, CIPHER_MISSION_ROOT];
        return v0fsops.listQuarantine({ roots });
      },
      desc: 'List every quarantined file and how to restore it',
      class: 0,
    },
    fs_purge: {
      fn: (a) => {
        // Cipher owns TWO areas: its durable home and its mission workspace.
// A run scope lives in the mission root, so a capability rooted at the
// home alone cannot write into it - which is where the acceptance
// battery builds. Both are Cipher's own, so both are allowed.
const roots = Array.isArray(a?.roots) && a.roots.length ? a.roots : [CIPHER_HOME, CIPHER_MISSION_ROOT];
        return v0fsops.purge({ roots, id: a?.id ?? null, quarantinePath: a?.quarantine_path ?? null });
      },
      desc: 'IRREVERSIBLY delete a quarantined file (explicit approval required)',
      class: 2,
    },

    fs_find: {
      fn: (a) => {
        // Cipher owns TWO areas: its durable home and its mission workspace.
// A run scope lives in the mission root, so a capability rooted at the
// home alone cannot write into it - which is where the acceptance
// battery builds. Both are Cipher's own, so both are allowed.
const roots = Array.isArray(a?.roots) && a.roots.length ? a.roots : [CIPHER_HOME, CIPHER_MISSION_ROOT];
        return v0search.findFiles({ roots, root: a?.root, pattern: a?.pattern, maxResults: a?.maxResults, include_generated: a?.include_generated === true });
      },
      desc: 'Find files by NAME inside allowed roots (glob)',
      class: 0,
    },

  terminal_execute: { fn: (a) => v0term.execute(a || {}), desc: 'Run an argv vector in Windows / PowerShell / WSL (never a shell string)', class: 1 },
  terminal_environments: { fn: () => v0term.environments(), desc: 'Which terminal environments are recognized (windows + WSL)', class: 0 },
  // THE MODEL'S PERSISTENT TERMINAL (slice 3): a real ConPTY shell the model can
  // drive across tool calls. Owner is always 'model' inside the session manager,
  // so the operator's YOURS sessions answer SESSION_NOT_FOUND here.
  terminal_open: { fn: (a) => modelTerminalOpen(a || {}), desc: 'Open a persistent terminal session you can drive across tool calls', class: 1 },
  terminal_send: { fn: (a) => modelTerminalSend(a || {}), desc: 'Type text into your terminal session and read the output that followed', class: 1 },
  terminal_read: { fn: (a) => modelTerminalRead(a?.session_id, { after: a?.after, maxChars: a?.maxChars, waitMs: a?.wait_ms }), desc: 'Read new output from your terminal session after a cursor', class: 0 },
  terminal_signal: { fn: (a) => v0pty.signalSession(a?.session_id, { owner: 'model', name: a?.name || 'ctrl-c' }), desc: 'Send a console signal (ctrl-c / ctrl-d / ctrl-z) to your terminal session', class: 1 },
  terminal_close: { fn: (a) => v0pty.closeSession(a?.session_id, { owner: 'model' }), desc: 'Close your terminal session and end its shell', class: 1 },
  terminal_list: { fn: () => ({ ok: true, sessions: v0pty.listSessions('model') }), desc: "List your open terminal sessions (never the operator's)", class: 0 },
  // BACKGROUND JOBS (slice 3): long-running commands started with job_start and
  // polled with job_read / job_status, stopped with job_stop. Output is bounded
  // in memory (tail + log path when cut) and recorded as a terminal run on exit.
  job_start: { fn: (a) => v0jobs.startJob({ argv: a?.argv, cwd: a?.cwd, env: a?.env || 'windows', timeoutMs: a?.timeoutMs, approval: !!a?.approval }), desc: 'Start a long-running command in the background; returns a job_id at once', class: 1 },
  job_status: { fn: (a) => v0jobs.statusJob(a?.job_id), desc: 'Status, exit code and log path of a background job', class: 0 },
  job_read: { fn: (a) => v0jobs.readJobText(a?.job_id, { after: a?.after, maxChars: a?.maxChars }), desc: 'Read new output from a background job after a cursor; says missed + log when cut', class: 0 },
  job_stop: { fn: (a) => v0jobs.stopJob(a?.job_id), desc: 'Stop a background job and its child processes', class: 1 },
  job_list: { fn: () => v0jobs.listJobs(), desc: 'List background jobs, running and finished', class: 0 },

  project_detect: { fn: (a) => v0git.detectProject(a || {}), desc: 'Infer build/test system from marker files', class: 0 },
  git_status: { fn: (a) => v0git.status(a || {}), desc: 'Real repo HEAD/branch/status/remote', class: 0 },
  git_diff: { fn: (a) => v0git.diff(a || {}), desc: 'Repo diff (optionally staged / a single path)', class: 0 },
  git_log: { fn: (a) => v0git.log(a || {}), desc: 'Recent commit history', class: 0 },
    // ---- the git WRITE surface: branch, switch, push, pull, stash, cherry-pick,
    //      revert, worktrees, and a reviewable one-path diff. ----
    git_branch: { fn: (a) => (a?.create ? v0gitw.createBranch(a) : v0gitw.branch(a)), desc: 'List branches, or create one', class: 1 },
    git_checkout: { fn: (a) => v0gitw.checkout(a), desc: 'Switch branch or commit (git refuses a dirty tree unless forced)', class: 2 },
    git_push: { fn: (a) => v0gitw.push(a), desc: 'Push to the remote (never force unless asked)', class: 2 },
    git_pull: { fn: (a) => v0gitw.pull(a), desc: 'Pull (fast-forward only unless merge is asked for)', class: 2 },
    git_fetch: { fn: (a) => v0gitw.fetch(a), desc: 'Fetch remote refs (prune optional)', class: 1 },
    git_stash: { fn: (a) => v0gitw.stash(a), desc: 'Stash list/push/pop/drop', class: 1 },
    git_cherry_pick: { fn: (a) => v0gitw.cherryPick(a), desc: 'Cherry-pick commits', class: 2 },
    git_revert: { fn: (a) => v0gitw.revert(a), desc: 'Revert a commit (no editor)', class: 2 },
    git_worktree: { fn: (a) => v0gitw.worktree(a), desc: 'List / add / remove a git worktree', class: 1 },
    git_diff_path: { fn: (a) => v0gitw.diffPath(a), desc: 'Reviewable unified diff for ONE path', class: 0 },
    // ---- implemented but previously UNREGISTERED: these four existed and were
    //      never reachable from the model. ----
    git_worktree_list: { fn: (a) => v0git.worktrees(a || {}), desc: 'List this repo\'s worktrees', class: 0 },
    git_upstream: { fn: (a) => v0git.upstream(a || {}), desc: 'The configured upstream for a branch', class: 0 },
    git_secret_scan: { fn: (a) => v0git.trackedSecretFiles(a || {}), desc: 'Scan TRACKED files for secret-shaped content', class: 0 },
    git_status_fast: { fn: (a) => v0git.statusFast(a || {}), desc: 'Fast repo status (bounded)', class: 0 },

  git_commit: { fn: (a) => v0git.commit(a || {}), desc: 'Stage paths and commit', class: 2 },

  build_execute: { fn: (a) => v0build.build(a || {}), desc: 'Run the project build (cargo/npm/gradle/cmake) with parsed exit code', class: 1 },
  test_execute: { fn: (a) => v0build.test(a || {}), desc: 'Run the project tests with parsed pass/fail summary', class: 1 },

  process_inspect: { fn: () => v0runtime.processes(), desc: 'Top processes by working set (real list)', class: 0 },
  application_inspect: { fn: (a) => inspectApplication(a?.name), desc: 'Read-only Windows application registration, process state, and bounded recent launch-error signatures; never launches or changes the app', class: 0 },
  port_inspect: { fn: () => v0runtime.ports(), desc: 'Listening TCP ports', class: 0 },
  why_is_this_running: { fn: (a) => whyRunning.whyIsThisRunning(a || {}), desc: 'Why a process or port is running, and whether Cipher started it (give pid, port or name)', class: 0 },
  // THE SKILL MOUNT, read-only. A skill body reaches a model only for bytes the
  // operator reviewed (src/skills/mount.mjs). The module is imported on demand
  // so a mount that is never used costs nothing at startup.
  skill_search: { fn: async (a) => (await import('../skills/mount.mjs')).searchSkills(a || {}), desc: 'Find installed skills by keyword; returns reviewed skills only', class: 0 },
  skill_read: { fn: async (a) => (await import('../skills/mount.mjs')).readMountedSkill(a || {}), desc: 'Read one reviewed skill by name (from skill_search)', class: 0 },
  // LOCAL IMAGE GENERATION. The runtime is a child process beside the text
  // engine (src/capabilities/image-generate.mjs). The status is a fact (0); the
  // generation writes a file under the Cipher home and spends the shared card,
  // so it is an action (1) that needs the operator's approval or a standing grant.
  image_status: { fn: async (a) => (await import('../capabilities/image-generate.mjs')).status(a || {}), desc: 'Whether local image generation is configured, and which model files it uses', class: 0 },
  image_generate: { fn: async (a) => (await import('../capabilities/image-generate.mjs')).generate(a || {}), desc: 'Generate an image locally from a text prompt; returns the file path and the settings used', class: 1 },
  engine_inspect: { fn: () => v0runtime.engine(), desc: 'Covert Engine runtime truth from /v1/system only', class: 0 },
  authority_state: { fn: () => snapshotAuthority(), desc: 'Authority/Admission projection (grants/denials/pending)', class: 0 },

  mission_receipt: { fn: (a) => receipt.missionReceipt(a || {}), desc: 'Write a Mission Receipt to the evidence ledger', class: 1 },

  // The Cipher Field Unit had NO Discord surface at all: an operator asking
  // for Discord state could only reach the model, and the model could only
  // invent an answer. This is the read-only, allowlisted, first-party
  // inspection of the ONE guild the bridge is allowed to act in. It cannot
  // post, edit, moderate, invite or grant roles.
  discord_guild_status: {
    fn: (a) => discord.guildStatus(a || {}),
    desc: 'Read-only public-safe status of the allowlisted Discord guild (settings, channel topics, own bot permissions)',
    class: 0,
  },
  // SUBAGENTS - background task agents (R1). Durable service in
  // src/harness/subagents.mjs; src/subagents-runtime.mjs binds the resident-turn
  // runner with the role's tools. Dynamic import keeps the module graph acyclic.
  subagent_spawn: {
    // The operator's Settings are enforced in spawnSubagent: a disabled switch
    // or a role outside the allow-list is refused by name, and a spawn that
    // names no role gets the configured default.
    fn: async (a) => (await import('../subagents-runtime.mjs')).spawnSubagent(a || {}),
    desc: 'Spawn a background subagent task (role?: explore|worker|verifier - the operator default when omitted, objective, acceptance_criteria[], scope?:{paths})',
    class: 1,
  },
  subagent_list: { fn: async () => (await import('../subagents-runtime.mjs')).subagents().list(), desc: 'List background subagent tasks (newest first)', class: 0 },
  subagent_status: { fn: async (a) => (await import('../subagents-runtime.mjs')).subagents().status(a && a.id), desc: 'Status of one subagent task (id)', class: 0 },
  subagent_output: { fn: async (a) => (await import('../subagents-runtime.mjs')).subagents().output(a && a.id), desc: 'Output and receipt of one subagent task (id)', class: 0 },
  subagent_wait: { fn: async (a) => (await import('../subagents-runtime.mjs')).subagents().wait(a && a.id, { timeoutMs: Math.max(1, Math.min(120000, Number(a && a.timeout_ms) || 30000)) }), desc: 'Wait for a subagent task to reach a terminal state (id, timeout_ms <= 120000)', class: 0 },
  subagent_send: { fn: async (a) => (await import('../subagents-runtime.mjs')).subagents().send(a && a.id, { message: a && a.message }), desc: 'Send a follow-up message to a finished subagent task (id, message)', class: 1 },
  subagent_stop: { fn: async (a) => (await import('../subagents-runtime.mjs')).subagents().stop(a && a.id), desc: 'Stop (cancel) a queued or running subagent task (id)', class: 1 },
};

// DYNAMIC CAPABILITIES - the extension point for tools that are discovered at
// runtime (MCP servers). An entry is only a NAME, a description and an
// authority class: the assignment gate, Authority, the execution trace and the
// receipt decide every call exactly as they do for a built-in capability.
const DYNAMIC = new Map();

export function registerDynamicCapability(name, cap) {
  if (typeof name !== 'string' || !/^mcp__[A-Za-z0-9_.-]{1,80}__[A-Za-z0-9_-]{1,80}$/.test(name)) return false;
  if (!cap || typeof cap.fn !== 'function' || ![0, 1, 2].includes(cap.class)) return false;
  DYNAMIC.set(name, { fn: cap.fn, desc: String(cap.desc || ''), class: cap.class });
  return true;
}

export function unregisterDynamicCapabilities(prefix) {
  let removed = 0;
  for (const key of [...DYNAMIC.keys()]) {
    if (key.startsWith(String(prefix))) { DYNAMIC.delete(key); removed += 1; }
  }
  return removed;
}

export function listCapabilities() {
  return [...Object.entries(REGISTRY), ...DYNAMIC.entries()].map(([name, c]) => ({ name, desc: c.desc, class: c.class }));
}

// Authority/Admission projection (read-only; never mutates the ledger).
function snapshotAuthority() {
  return v0runtime.authorityState();
}

async function invokeCapability(name, args = {}, { operatorApproved = false } = {}) {
  const cap = REGISTRY[name] || DYNAMIC.get(name);
  if (!cap) return { ok: false, error: 'UNKNOWN_CAPABILITY', name };

  // The OPERATOR entry point may authorise a storage-risky run.
  //
  // There are TWO gates here and they are deliberately separate:
  //   * AUTHORITY decides whether the capability may act at all.
  //   * the STORAGE-ADMISSION gate decides whether this machine can afford
  //     the run on THIS volume. On a DEGRADED volume it refuses heavy writes
  //     unless the operator says so.
  //
  // Model-supplied arguments are NEVER approval: `invoke` strips the
  // `approval` key before it reaches here, so only this trusted operator path
  // can set it. Without this, an operator-approved `test_execute` against the
  // operator's own (degraded) project volume was still refused by the storage
  // gate even though Authority had approved it - the approval could not reach
  // the gate that needed it.
  const STORAGE_APPROVED_CAPABILITIES = new Set(['build_execute', 'test_execute', 'terminal_execute', 'terminal_open', 'job_start']);
  const effectiveArgs = (
    operatorApproved
    && STORAGE_APPROVED_CAPABILITIES.has(name)
    && args && typeof args === 'object'
    && args.approval === undefined
  ) ? { ...args, approval: {} } : args;

  // ---- Assignment gate (Stage 3) -----------------------------------------
  // Project ownership is an EXECUTION boundary, evaluated live against the
  // Worker Mesh before Authority: a worker may mutate a project only while it
  // is that project's single ACTIVE owner. Denial here prevents execution no
  // matter what Authority would later say, and no prompt, memory, or model
  // statement can change it. Not gated: capabilities with no project scope.
  const assignment = assignmentGate.checkCapability(name, args);
  if (assignment.gated && assignment.decision === 'DENIED') {
    return {
      ok: false,
      error: assignment.reason || 'PROJECT_NOT_ASSIGNED',
      name,
      assignment,
      authority: { class: cap.class, via: 'assignment-gate', assignment: 'DENIED' },
    };
  }

  // Authority is the gate between intent and effect. Model-supplied arguments
  // are never approval. Only trusted operator entry points (authenticated
  // operator routes or exact deterministic commands from an operator chat)
  // may call invokeOperatorApproved; standing grants remain owned by
  // Authority itself.
  const decision = authority.decide(name, {
    registryClass: cap.class,
    approval: operatorApproved ? true : null,
  });
  if (!decision.allowed) {
    return {
      ok: false,
      error: 'AUTHORITY_REQUIRED',
      name,
      assignment,
      authority: { class: decision.level, reason: decision.reason, need: decision.need },
    };
  }

  const started = Date.now();
  let result;
  let ok = true;
  let error = null;
  try {
    result = await cap.fn(effectiveArgs);
    // Covert Veritas is read-only evidence about the observed result. It never
    // changes ok, grants authority, or replaces the Authority/Admission gate.
    result = await attachCovertVeritas(name, result);
    // A capability may return its own { ok:false } (honest failure) — surface it.
    if (result && typeof result === 'object' && 'ok' in result && result.ok === false) {
      ok = false;
      error = result.error || 'CAPABILITY_FAILED';
    }
  } catch (err) {
    ok = false;
    error = String(err?.message || err);
  }
  const timing_ms = Date.now() - started;

  // Extended V0 envelope. Existing callers read { ok, name, result, authority };
  // those fields are preserved. New fields are additive so the UI unwrap path
  // and all S2 suites keep working unchanged.
  //
  // SHAPE LAW (do not violate): `result` is present ONLY on success. On failure
  // the envelope carries `error` and NO `result` key — this is what the router,
  // the UI unwrap() helper, and the spin5 acceptance suite depend on.
  const envelope = {
    ok,
    name,
    authority: { class: decision.level, via: decision.reason },
    adapter: cap.adapter || 'inline',
    verification: ok ? 'executed' : 'failed',
    timing_ms,
  };
  // Assignment verdict travels on every gated call (success or failure) so
  // receipts can always answer: who acted, on which project, owned by whom,
  // with what assignment state, and what the gate decided.
  if (assignment.gated) {
    envelope.assignment = {
      actor: assignment.actor,
      project: assignment.project,
      live_owner: assignment.live_owner ?? null,
      assignment_status: assignment.assignment_status ?? null,
      tier: assignment.tier,
      decision: assignment.decision,
      reason: assignment.reason ?? null,
    };
  }
  const activeTrace = currentExecutionTrace();
  if (activeTrace) {
    envelope.plan = activeTrace.planStep
      ? { ...activeTrace.planStep }
      : { step_id: 'UNPLANNED' };
  }
  if (ok) envelope.result = result ?? null;
  else {
    envelope.error = error;
    // Shape law: no `result` key on failure. Explicit refusal evidence is not
    // a result, though — an Admission decision must reach the caller with its
    // reason intact, or the refusal is not reportable truthfully.
    if (result && typeof result === 'object') {
      if (result.detail != null) envelope.detail = result.detail;
      if (result.admission != null) envelope.admission = result.admission;
    }
  }

  // Class-1/2 actions produce an evidence receipt automatically (the "no claim
  // without a receipt" law). Reads stay quiet to avoid ledger noise.
  if (cap.class >= 1) {
    try {
      envelope.receipt_id = receipt.writeReceipt({
        name,
        args: name === 'local_helper_create' ? localHelperAuditArgs(args) : args,
        envelope,
      });
    } catch {
      /* receipt is best-effort; never blocks the action result */
    }
  }
  return envelope;
}

// The chat trace follows every workstation capability call made by a
// deterministic route or the Resident. It observes the existing Authority
// result; it does not grant, alter, retry, or suppress execution.
export async function invoke(name, args = {}) {
  const trace = currentExecutionTrace();
  const safeArgs = args && typeof args === 'object' && !Array.isArray(args)
    ? Object.fromEntries(Object.entries(args).filter(([key]) => key !== 'approval'))
    : args;
  const traceArgs = name === 'local_helper_create' ? localHelperAuditArgs(safeArgs) : safeArgs;
  return executeTracedTool(trace, name, traceArgs, () => invokeCapability(name, safeArgs));
}

// Trusted entry for a separately established explicit operator action. Do not
// pass approval in tool arguments: the approval decision is carried out of
// band and cannot be manufactured by the Resident model or a request payload.
export async function invokeOperatorApproved(name, args = {}) {
  const trace = currentExecutionTrace();
  const safeArgs = args && typeof args === 'object' && !Array.isArray(args)
    ? Object.fromEntries(Object.entries(args).filter(([key]) => key !== 'approval'))
    : args;
  const traceArgs = name === 'local_helper_create' ? localHelperAuditArgs(safeArgs) : safeArgs;
  return executeTracedTool(trace, name, traceArgs, () => invokeCapability(name, safeArgs, { operatorApproved: true }));
}
