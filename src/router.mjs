import path from 'node:path';
import { PRODUCT_INTRODUCTION } from './identity.mjs';
import { invoke, invokeOperatorApproved, listCapabilities } from './workstation/index.mjs';
import { chatModeContext, normalizeChatMode, DEFAULT_CHAT_MODE } from './chat-mode.mjs';
import * as memory from './memory.mjs';
import * as pending from './pending.mjs';
import { providerGate, providerHealth, providerName } from './engine/provider.mjs';
import { turnState } from './engine/turn-state.mjs';
import { residentTurn } from './resident.mjs';
import { summarize as summarizeContract, registeredProjects } from './workstation/v0/awareness.mjs';
import { CIPHER_HOME, BACKEND_ROOT } from './config.mjs';
import { groundedAnswer } from './discovery/commission.mjs';
import { assessmentStatus, assessmentBriefing } from './assessment/assessment.mjs';
import { modelProfileStatus, modelProfileBriefing } from './models/profile.mjs';
import { status as cyberSopStatus } from './integrations/cyber-sop.mjs';
import { appendChatTurn, recentChatTurns } from './session.mjs';
import { affordanceHistory } from './harness/conversation-affordances.mjs';
import { runWithDelegation } from './harness/delegation-turn.mjs';
import { classifyToolNeed } from './task-context.mjs';
import { buildMarkFacts } from './mark.mjs';
import {
  extractApplicationQuery, extractCliDiagnosticRequest, formatApplicationDiagnosis,
  formatCliDiagnostic, resolveDiagnosticFollowup,
} from './workstation/v0/application-diagnostics.mjs';
import { currentExecutionTrace, observedDecisionSummary, withExecutionTraceContext } from './execution-trace.mjs';

// Deterministic intent routing. This is what lets Cipher be useful with NO
// model loaded. When a model adapter exists, free-form text falls through to it.
const NL = String.fromCharCode(10);

// DELEGATION CHECKPOINTS ARE FOR WORK TURNS. The cloud reviewer gates a turn
// that can act on this machine (it names a capability, the request needs a
// tool, or it is a mission). A plain question answered in prose is not a
// checkpoint: reviewing every chat answer with a hosted model stalled each
// turn for minutes (MEASURED 2026-12-23: 301 s wall for an 7.8 s model call).
function delegationRelevant(raw, ctx = {}) {
  if (ctx && typeof ctx.delegationRelevant === 'boolean') return ctx.delegationRelevant;
  const text = String(raw || '');
  if (!text) return false;
  if (classifyToolNeed(text).needs_tool === true) return true;
  if (namesLegalCapability(text)) return true;
  if (/(development mission|MISSION\.md|isolated workspace)/i.test(text)) return true;
  return false;
}

async function residentWithDelegation(raw, ctx) {
  return runWithDelegation({
    raw,
    ctx: { ...(ctx || {}), delegationRelevant: delegationRelevant(raw, ctx || {}) },
    run: (runCtx) => residentTurn(raw, {
      ...runCtx,
      ...(ctx && ctx.signal ? { signal: ctx.signal } : {}),
      turns: Array.isArray(runCtx.turns) ? runCtx.turns : affordanceHistory(4),
    }),
  });
}

// Truthful renderers for the deterministic read-only inspections.
//
// A renderer may state only what the capability actually returned. A refusal
// is reported as a refusal with its code; it is never softened, and it is
// never turned into a claim that the capability does not exist. That claim
// shape — "I have no fs_read interface" — is exactly what the 2026-11-15 live
// probe produced and it was false: the registry held 110 working tools.
function toolReceiptLine(envelope) {
  const verification = envelope?.verification ?? (envelope?.ok ? 'executed' : 'failed');
  const authority = envelope?.authority?.via ?? envelope?.authority?.reason ?? 'unknown';
  return `tool=${envelope?.name ?? 'unknown'} verification=${verification} authority=${authority} timing_ms=${envelope?.timing_ms ?? 'n/a'}`;
}

function renderDiscordGuildStatus(envelope, raw) {
  const request = String(raw || '').trim();
  if (!envelope || envelope.ok !== true || !envelope.result) {
    const code = envelope?.error ?? 'CAPABILITY_FAILED';
    const detail = envelope?.detail ? ` (${String(envelope.detail).slice(0, 140)})` : '';
    return {
      state: 'concerned',
      tool: 'discord_guild_status',
      reply: `I could not read the Discord guild status: ${code}${detail}. Nothing on the server was changed and no message was sent.`,
      data: { ok: false, error: code, detail: envelope?.detail ?? null, request },
      failure: {
        kind: 'DISCORD_STATUS_UNAVAILABLE',
        observed: [`${code}${detail}`],
        next: ['check the Cipher Discord bridge credential and its allowlisted guild'],
      },
    };
  }
  const r = envelope.result;
  const perms = r.bot?.permissions ?? {};
  const lines = [
    `Discord guild status — read-only, allowlisted guild ${r.guild?.id ?? 'unknown'}`,
    `• Name: ${r.guild?.name || 'unknown'}`,
    `• Members: ${Number.isFinite(r.guild?.member_count) ? r.guild.member_count : 'not reported'}`,
    `• Channels: ${r.channel_count ?? 0} (${r.channels_with_topics ?? 0} with a topic)`,
    `• My bot permissions here: manage_channels=${perms.manage_channels ? 'yes' : 'no'}, manage_messages=${perms.manage_messages ? 'yes' : 'no'}, administrator=${perms.administrator ? 'yes' : 'no'}`,
  ];
  const topics = (Array.isArray(r.channels) ? r.channels : []).filter((c) => c.topic_present).slice(0, 6);
  if (topics.length) {
    lines.push('• Channel topics observed:');
    for (const c of topics) lines.push(`  - #${c.name}: ${c.topic}`);
  }
  lines.push(toolReceiptLine(envelope));
  return {
    state: 'observant',
    tool: 'discord_guild_status',
    reply: lines.join('\n'),
    data: {
      ok: true,
      guild: r.guild,
      channel_count: r.channel_count,
      channels_with_topics: r.channels_with_topics,
      bot: r.bot,
      observed_at: r.observed_at,
      request,
    },
  };
}

function renderDesktopApps(envelope, raw) {
  const request = String(raw || '').trim();
  if (!envelope || envelope.ok !== true || !envelope.result) {
    const code = envelope?.error ?? 'CAPABILITY_FAILED';
    const detail = envelope?.detail ? ` (${String(envelope.detail).slice(0, 140)})` : '';
    return {
      state: 'concerned',
      tool: 'desktop_apps',
      reply: `I could not read the open-application list: ${code}${detail}. Nothing on the desktop was changed.`,
      data: { ok: false, error: code, detail: envelope?.detail ?? null, request },
      failure: {
        kind: 'DESKTOP_APPS_UNAVAILABLE',
        observed: [`${code}${detail}`],
        next: ['ask "diagnose yourself" to inspect the desktop inspection path'],
      },
    };
  }
  const r = envelope.result;
  const windows = Array.isArray(r.windows) ? r.windows : [];
  const lines = [`Open applications with a visible window (live read, ${windows.length}):`];
  for (const w of windows.slice(0, 20)) {
    lines.push(`• pid ${w.pid} — ${w.process}${w.title ? ` — ${w.title}` : ''}`);
  }
  if (windows.length > 20) lines.push(`• … and ${windows.length - 20} more`);
  lines.push(toolReceiptLine(envelope));
  return {
    state: 'observant',
    tool: 'desktop_apps',
    reply: lines.join('\n'),
    data: { ok: true, window_count: windows.length, windows: windows.slice(0, 50), request },
  };
}

// Exported so the route-classification regression suite can assert against the
// REAL routing table rather than a parsed copy. Importing this module has no
// side effects (verified: no owner state is written on import).
export const INTENTS = [
  {
    name: 'product_identity',
    re: /^\s*(?:(?:hi|hey|hello)[, ]+cipher[, ]+)?(?:who are you|introduce yourself|what(?:'s| is) your name|who (?:made|built|developed|created) you)\s*[!.?]*\s*$/i,
    run: async () => ({ state: 'observant', reply: PRODUCT_INTRODUCTION }),
  },
  {
    name: 'greet',
    re: /^\s*(?:hi|hey|hello|yo|good (?:morning|evening|afternoon))(?:\s+(?:there|friend|chief))?\s*[!.?]*\s*$/i,
    run: async () => ({ state: 'amused', reply: pick(['Hey.', 'Hi. What do you need?', 'Morning.']), }) },
  {
    // A KNOWN DETERMINISTIC INSPECTION does not need a model to plan it.
    //
    // MEASURED (live, 2026-11-15): "inspect Discord server status" and "use
    // desktop_apps" both went to the resident model. The model burned its
    // budget, produced NO tool call, and the reply claimed there was no fs_read
    // interface at all. The tool backends were fine — the registry had no
    // Discord surface and the model was asked to invent a plan for a question
    // with exactly one correct answer.
    //
    // These phrases route straight to the bounded first-party capability, under
    // the SAME assignment gate, Authority decision and audit trail as any
    // other call. They are not a general natural-language remote-admin shell:
    // each one names one read-only capability with a fixed shape.
    name: 'discord_guild_status',
    re: /\bdiscord\b[^\n]{0,80}\b(?:status|settings|info|state|configuration|overview|administration|channels?|topics?|permissions?|server)\b|\b(?:status|settings|info|state|configuration|overview|administration|channels?|topics?|permissions?|server)\b[^\n]{0,80}\bdiscord\b/i,
    run: async (_match, raw) => {
      currentExecutionTrace()?.progress('Routing the Discord status question to the read-only guild inspection.', {
        stage: 'workflow-selection', status: 'completed',
      });
      const envelope = await invoke('discord_guild_status', {});
      return renderDiscordGuildStatus(envelope, raw);
    },
  },
  {
    // The same rule for the live desktop read: the open-window list is one
    // deterministic UIA read, and the operator gets the real PIDs plus an
    // executed-tool receipt instead of a model summary of a picture it never
    // saw.
    name: 'desktop_apps',
    re: /\b(?:what|which)\s+(?:apps|applications|windows|programs)\s+(?:are|is)\s+(?:open|running|visible)\b|\blist\s+(?:the\s+|my\s+)?(?:open|running|visible)\s+(?:apps|applications|windows|programs)\b|\bshow\s+(?:me\s+)?(?:the\s+|my\s+)?(?:open|running)\s+(?:apps|applications|windows)\b/i,
    run: async (_match, raw) => {
      currentExecutionTrace()?.progress('Routing the open-application question to the live desktop inspection.', {
        stage: 'workflow-selection', status: 'completed',
      });
      const envelope = await invoke('desktop_apps', {});
      return renderDesktopApps(envelope, raw);
    },
  },
  {
    // A vague invitation to collaborate should move the work forward by
    // asking for a project identifier. Do not claim the code is unavailable:
    // Cipher can check its registered project list, then must stay inside the
    // existing authorized-root and read-tool boundaries.
    name: 'project_work_intake',
    re: /^\s*(?:(?:but|and)\s+)?(?:how would you feel (?:like|about)|(?:would|could|can) you (?:help|work with me|be interested in)|(?:if|when) i (?:give|tell) you|i can (?:give|tell) you|can i (?:give|tell) you)\b[\s\S]{0,300}\b(?:project|game|app|website|software|codebase|repository|repo|folder|file|path|location)\b/i,
    run: async (_match, raw) => {
      const text = String(raw || '');
      const isAccessQuestion = /\b(?:location|folder|file|path)\b/i.test(text)
        && /\b(?:tell|give|look at|pull|read|inspect)\b/i.test(text);
      const reply = isAccessQuestion
        ? 'Yes. Give me the project name or folder path. I can check Cipher’s registered project list, then inspect files only within an authorized root using the existing read tools. I will not scan the whole drive. If the project is outside the approved scope, I will tell you exactly what access is missing. I will start read-only and verify the repository state before proposing changes.'
        : 'Absolutely—I can help with it. What is the game’s name, or where is its project folder? If you only know the name, tell me that first and I can check Cipher’s registered project list. If it is not listed, send the folder path or the specific file path. I will first verify that the location is within my authorized project scope, then inspect read-only and check the repository state before recommending or changing anything.';
      return { state: 'observant', tool: 'project_work_intake', reply };
    },
  },
  {
    // First-run project intelligence. These questions are answered from the
    // persistent registry and Initiative evidence, never from a model's guess.
    // No project is mutated by asking.
    name: 'project_intel',
    re: /\b(what projects (did|have|do) you (find|know|discover)|which projects|what did you find (?:about|in) (?:my|the|this)\b|what have i been working on|what('s| is| was) i (working on|doing)|which repositories? needs? attention|which project needs? my attention|what useful things did you (notice|find)|what did you notice|which tools could improve|what tools (did you find|are available)|what do you recommend i work on|what has changed since (you|your) last scan|tell me what this project is|what is this project|what do you know about (my|this) project)\b/i,
    run: async (_match, raw) => {
      const text = String(raw || '');
      let kind = 'projects';
      if (/\bwhat has changed\b/i.test(text)) kind = 'changed';
      else if (/\b(tools|workflow|ai tool)\b/i.test(text)) kind = 'tools';
      else if (/\b(recommend|work on next|needs? attention|need attention)\b/i.test(text)) kind = 'attention';
      else if (/\b(useful|notice|didn.t|surprise)\b/i.test(text)) kind = 'noticed';
      else if (/\b(recent|working on|recently active)\b/i.test(text)) kind = 'recent';
      else if (/\b(tell me what this project is|what is this project|know about)\b/i.test(text)) kind = 'detail';
      const result = groundedAnswer(kind, text);
      return {
        state: result.ok ? 'observant' : 'concerned',
        tool: 'project_registry',
        reply: result.reply,
        data: { ...result.data, grounded_intent: kind, generated_at: result.data?.generated_at ?? null },
      };
    },
  },
  {
    // The permanent collaborator assessment is work-evidence only. This path
    // renders the stored assessment; it never invents personal traits or
    // converts an observation into authority.
    name: 'collaborator_assessment',
    re: /\b(?:what have you learned about (?:me|my work)|assess (?:me|my work)|collaborator assessment|what are my (?:strengths|weaknesses|work habits))\b|\bhow do i work\b\s*[!.?]*\s*$/i,
    run: async () => {
      const a = assessmentStatus();
      const b = assessmentBriefing(a);
      if (!b.available) {
        return { state: 'observant', tool: 'collaborator_assessment', reply: `I do not have a completed work-evidence assessment yet (${b.status}${b.reason ? `: ${b.reason}` : ''}). Complete a workstation survey first; I will not infer personal traits from nothing.`, data: b };
      }
      const s = b.summary || {};
      const lines = [
        `I have an evidence-backed work assessment, revision ${a.revision}. It is about work, not personality.`,
        `Evidence categories: ${s.green || 0} green strengths, ${s.yellow || 0} yellow uncertainties/habits, ${s.red || 0} red risks.`,
      ];
      if (b.strengths.length) lines.push('Strengths:', ...b.strengths.map((i) => `- ${i.title}: ${i.finding}`));
      if (b.risks.length) lines.push('Risks:', ...b.risks.map((i) => `- ${i.title}: ${i.finding}`));
      if (b.habits.length) lines.push('Observed work patterns (hypotheses):', ...b.habits.map((i) => `- ${i.title}: ${i.finding}`));
      if (b.recommendations.length) lines.push('Recommendations:', ...b.recommendations.map((i) => `- ${i.title}: ${i.proposed_action}`));
      return { state: 'observant', tool: 'collaborator_assessment', reply: lines.join('\n'), data: b };
    },
  },
  {
    // Model/route onboarding is evidence about present local assets and license
    // terms. It never claims that a model is running or that an external tool
    // or key grants access.
    name: 'model_profile',
    re: /\b(?:(?:which|what)\s+models?\s+(?:can you run|do you run|are you using|are (?:available|installed|ready)|should i use|did you pick)\b|models?\s+(?:setup|profile|configuration|route|routes|recommendation|onboarding)\b|(?:your|the resident|resident)\s+models?\b|what\s+brain\b)\b|\b(?:which|what)\s+models?\s*[!.?]*\s*$/i,
    run: async () => {
      const p = modelProfileStatus();
      const m = modelProfileBriefing(p);
      if (!m.available) {
        return { state: 'observant', tool: 'model_profile', reply: `I do not have a model profile yet (${m.status || p.status}${m.reason || p.reason ? `: ${m.reason || p.reason}` : ''}). Run model discovery; I will not assume a runtime, model, license, or account access.`, data: m };
      }
      const rec = m.recommendation || {};
      const lines = [
        `Model profile revision ${m.revision}. This reports present assets, not a running claim.`,
        rec.route_id ? `Recommended: ${rec.label} (${rec.route_id}). ${rec.why}` : `No runnable local model route: ${rec.why || 'none found'}`,
      ];
      if (rec.caveats?.length) lines.push('Licence/resource caveats:', ...rec.caveats.map((c) => `- ${c}`));
      lines.push('Routes:', ...(m.routes || []).map((r) => `- ${r.label}: ${r.status}; license ${r.license?.name || 'unknown'}; fit ${r.resource_fit}; ${r.can_activate ? 'selectable' : 'not runnable'}`));
      if (m.selected_route) lines.push(`Selected: ${m.selected_route.label} — ${m.selected_route.status}. ${m.selected_route.reason || ''}`);
      else lines.push('Selected: none. I will not switch models automatically.');
      if (m.external_candidates?.length) lines.push(`External candidates: ${m.external_candidates.map((c) => `${c.label} (${c.reason})`).join(', ')}. Presence is not access.`);
      lines.push(`Fallback: ${m.fallback?.status || 'unknown'}. A configured fallback is not a tested fallback until it is exercised.`);
      return { state: 'observant', tool: 'model_profile', reply: lines.join('\n'), data: m };
    },
  },
  {
    // Self-management: the Resident must describe his own real audio/EARS
    // state from live capability results, never from a model guess.
    name: 'audio_self_status',
    re: /\b(?:what is your microphone|your microphone (?:status|state)|mic status|microphone status|microphone state|do you have (?:local )?speech[- ]to[- ]text|your speech[- ]to[- ]text|can you hear (?:me|speech)|ears status|audio status|are your ears (?:on|working))\b/i,
    run: async () => {
      const r = await invoke('audio_status');
      const a = r.ok ? r.result : null;
      if (!a) {
        return { state: 'concerned', tool: 'audio_self_status', reply: `I could not read my own audio state (${r.error || 'unknown'}). I will not guess.`, data: { error: r.error } };
      }
      const lines = [
        `Audio mode: ${a.mode}${a.hot ? ' (hot)' : ''}.`,
        `Local STT: ${a.stt_available ? `ready via ${a.stt_backend}` : 'not available'} — ${a.reason}.`,
        `Whisper model: ${a.whisper_model || 'none'}.`,
        `Capture device: ${a.capture_device || 'not selected (I will auto-pick a real microphone on request)'}.`,
        'Continuous/hot listening is deliberately not implemented; the microphone opens only for explicit push-to-talk.',
        'No audio leaves this machine.',
      ];
      if (a.recording?.active) lines.push(`Live capture: ${a.recording.phase} for ${Math.round((a.recording.elapsed_ms || 0) / 1000)}s.`);
      return { state: 'observant', tool: 'audio_self_status', reply: lines.join('\n'), data: a };
    },
  },
  {
    // Self-management: explain or perform a bounded capture-device change.
    // A bare "how do I change..." explains; an explicit "set microphone to X"
    // performs the change through the class-1 capability because this route
    // is selected directly from the operator's explicit command.
    name: 'microphone_config',
    re: /\b(?:how do i change (?:your|the) microphone|change (?:your|the) microphone|set (?:your |the )?microphone to (.+)|(?:your|the|my) microphone (?:device|status)|capture device (?:list|selection)|(?:list|show|choose|pick|select|switch to)\b[^?]{0,30}\bcapture device\b)\b/i,
    run: async (_m, raw) => {
      const text = String(raw || '');
      const setMatch = text.match(/set (?:your |the )?microphone to\s+["“']?([^"”'\n]+)["”']?/i);
      if (setMatch) {
        const device = setMatch[1].trim();
        const devices = await invoke('audio_devices');
        const list = devices.ok ? devices.result?.devices || [] : [];
        const target = list.find((d) => d.name.toLowerCase() === device.toLowerCase())
          || list.find((d) => d.name.toLowerCase().includes(device.toLowerCase()));
        if (!target) {
          return {
            state: 'concerned', tool: 'microphone_config',
            reply: `I did not find a capture device matching “${device}”. Available devices:\n${list.map((d) => `- ${d.name}`).join('\n') || '(none enumerated)'}`,
            data: { requested: device, devices: list },
          };
        }
        const r = await invokeOperatorApproved('audio_set_device', { device: target.name });
        if (!r.ok) {
          return { state: 'concerned', tool: 'microphone_config', reply: `I could not set the capture device to “${target.name}”: ${r.error || 'unknown'}. Nothing was changed.`, data: { error: r.error } };
        }
        return { state: 'observant', tool: 'microphone_config', reply: `Capture device set to “${target.name}”. The next push-to-talk request will use it.`, data: r.result };
      }
      const devices = await invoke('audio_devices');
      const list = devices.ok ? devices.result?.devices || [] : [];
      const st = await invoke('audio_status');
      const current = st.ok ? st.result?.capture_device : null;
      const lines = [
        `Current capture device: ${current || 'not selected; I auto-pick a real microphone when you press push-to-talk'}.`,
        'To change it, tell me “set microphone to <device name>”; that is a class-1 action and I will show the exact device before using it.',
        list.length ? `Detected devices:\n${list.map((d) => `- ${d.name}`).join('\n')}` : 'No capture devices could be enumerated right now.',
        'I cannot change Windows microphone privacy or hardware gain; those remain operator settings.',
      ];
      return { state: 'observant', tool: 'microphone_config', reply: lines.join('\n'), data: { current, devices: list } };
    },
  },
  {
    // Self-management: truthful runtime architecture. This must match the
    // running provider, not a branding preference.
    name: 'runtime_identity',
    re: /\b(?:which|what)\s+(?:engine|runtime)\b|\b(?:what|which)\s+(?:model|brain)\b[^?]{0,35}\b(?:running|using|active|loaded)\b|\bwhat(?:'s| is)\s+(?:(?:your|the)\s+)?(?:brain|model)\b|\b(?:custom|covert)\s+(?:runtime|engine)\b|\bruntime architecture\b|\binference backend\b|\brunning\s+llama[- ]?server\b|\bllama[- ]?server\b[^?]{0,30}\b(?:running|used|active|runtime|backend|provider)\b|\bllama\.cpp\b[^?]{0,30}\b(?:running|used|active|runtime|backend|provider)\b/i,
    run: async () => {
      const h = await providerHealth();
      const arch = h.runtime_architecture || {};
      const lines = [
        `Active provider: ${h.provider || providerName()} (${h.ready ? 'ready' : `not ready — ${h.reason || 'unknown'}`}).`,
        `Runtime label: ${h.runtime_label || 'not reported'}.`,
        `Model identity: ${h.model_identity?.label || 'unknown'} (${h.model_identity?.status || 'NOT_REPORTED'}).`,
        `Inference backend: ${arch.inference_backend || 'unknown'}.`,
        `Custom runtime (Covert Engine): ${arch.custom_runtime?.active_for_this_model ? 'active for this model' : `not active for this model — ${arch.custom_runtime?.reason || 'reason not reported'}`}.`,
        `Model load/generation/context: ${arch.model_owner || 'unknown'}.`,
        `Resident/tool orchestration and authority: ${arch.orchestration_owner || 'Cipher Resident'} / ${arch.authority_owner || 'Cipher Authority'}.`,
      ];
      // CIPHER-03: the retired llama-server provider is not selectable. The
      // identity above is read from the live engine's own /v1/system, never
      // from a hardcoded label, so a replaced backend cannot be relabelled.
      lines.push(`Engine identity source: ${h.identity_source || 'engine /v1/system'} (service ${h.service_observed || 'not reported'}; build id ${h.build_id_observed || 'not reported'}, which identifies the engine build rather than the loaded model).`);
      return { state: 'observant', tool: 'runtime_identity', reply: lines.join('\n'), data: { provider: h.provider, runtime_label: h.runtime_label, model_identity: h.model_identity, runtime_architecture: arch, ready: h.ready, certified: h.certified } };
    },
  },
  {
    // Self-management: honest self-diagnosis across the live subsystems.
    name: 'self_diagnosis',
    re: /\b(?:why (?:is|are) (?:this )?not working for you|why aren['’]?t you working|why isn['’]?t this working for you|diagnose yourself|self[- ]diag|what['’]s wrong with you|are you okay)\b|^\s*why isn['’]?t this (?:feature )?working\s*[!.?]*\s*$/i,
    run: async () => {
      const [audio, engine] = await Promise.all([
        invoke('audio_status'),
        providerHealth(),
      ]);
      const a = audio.ok ? audio.result : null;
      const profile = modelProfileStatus();
      const lines = [
        `Brain: ${engine.provider || providerName()} is ${engine.ready ? 'ready and certified' : `not ready (${engine.reason || 'unknown'})`}.`,
        `Ears: ${a ? (a.stt_available ? `local STT ready via ${a.stt_backend}; capture device ${a.capture_device || 'auto'}` : `STT unavailable (${a.reason})`) : `unavailable (${audio.error})`}.`,
        `Model profile: ${profile.status === 'AVAILABLE' ? `revision ${profile.revision}` : `${profile.status}${profile.reason ? ` (${profile.reason})` : ''}`}.`,
        'If a specific feature is failing, tell me which one; I will inspect that subsystem directly instead of guessing.',
      ];
      return { state: 'observant', tool: 'self_diagnosis', reply: lines.join('\n'), data: { audio: a, engine: { provider: engine.provider, ready: engine.ready, reason: engine.reason }, model_profile: profile.status } };
    },
  },
  {
    // Self-management: what Cipher can configure himself versus what needs the
    // operator. This is an authority statement, not a capability claim.
    name: 'configure_for_me',
    re: /\b(can you configure (this|it) for me|configure this for me|set this up for me|can you set (this|it) up)\b/i,
    run: async () => {
      const lines = [
        'I can change my own, reversible, local settings: audio mode/capture device, voice profile/mute, vision mode, and my model route (with your approval and a restart).',
        'I cannot grant myself new Authority, change Windows privacy/microphone permissions, install software, purchase anything, or enable Cyber SOP external execution.',
        'Tell me the exact setting and value; if it is within my authority I will perform it and show the result. If it needs you, I will say exactly what to change.',
      ];
      return { state: 'observant', tool: 'configure_for_me', reply: lines.join('\n'), data: { authority: 'bounded self-configuration only' } };
    },
  },
  {
    name: 'helix_memory',
    re: /\bhelix (?:memory|status|sidecar|mirror)\b|\bhelix\b\s*[!.?]*\s*$/i,
    run: async () => {
      const r = await invoke('helix_status');
      const h = r.ok ? r.result : null;
      if (!h) return { state: 'concerned', tool: 'helix_memory', reply: `Helix sidecar status is unavailable (${r.error || 'unknown'}).`, data: { error: r.error } };
      return {
        state: 'observant',
        tool: 'helix_memory',
        reply: [
          `Helix sidecar: ${h.mode}. Source of truth: ${h.source_of_truth}.`,
          `Events: ${h.events}; active ${h.active}; superseded ${h.superseded}; mirrored memories ${h.mirrored_memories}; last sync ${h.last_sync || 'never'}.`,
          'Recall is bounded and provenance-bearing. This is not a second source of truth; Cipher memory remains the working path until the Helix primary path is separately qualified.',
        ].join('\n'),
        data: h,
      };
    },
  },
  {
    // The Cyber SOP Harness is a separately owned MIT project. This route may
    // inspect it; it cannot execute a SOP, dispatch a tool, or contact a target.
    name: 'cyber_sop_status',
    re: /\b(?:cyber[- ]sop|sop harness|cyber harness)\b|\bsecurity harness\b\s*[!.?]*\s*$/i,
    run: async () => {
      const s = await cyberSopStatus();
      if (!s.available) {
        return { state: 'observant', tool: 'cyber_sop_status', reply: `The Cyber SOP Harness source is not present here (${s.reason || 'not found'}). No harness execution or external-target capability is available through me.`, data: { available: false, status: s.status, adapter: s.adapter } };
      }
      const lines = [
        `Cyber SOP Harness source: ${s.source.root}; license ${s.source.license.spdx}; revision ${s.source.git.head || 'unknown'}.`,
        `Inventory: ${s.inventory.skill_count} skills, ${s.inventory.schema_count} schemas.`,
        `Test evidence: ${s.tests_status}.`,
        'My adapter is inspection-only. SOP execution, tool dispatch and external-target operations are disabled; a prompt or approval cannot enable them.',
        'I do not claim a cybersecurity certification or DoD readiness.',
      ];
      if (s.tests?.blocker?.class) lines.push(`Blocker: ${s.tests.blocker.class} — ${s.tests.blocker.detail}`);
      return { state: 'observant', tool: 'cyber_sop_status', reply: lines.join('\n'), data: { available: true, status: s.status, source: s.source, tests_status: s.tests_status, adapter: s.adapter } };
    },
  },
  {
    // The Workstation Awareness Contract, in Cipher's own voice. Deterministic:
    // the answer is rendered from the structured contract, not from a prompt.
    name: 'awareness',
    re: /\b(?:workstation (?:state|status|contract)|awareness contract)\b|\bwhat do you have access to\b\s*[!.?]*\s*$|\bwhat (?:can you (?:see|access|reach)|['’]s| is| are) your (?:senses|awareness)\b\s*[!.?]*\s*$/i,
    run: async () => {
      const r = await invoke('workstation_contract');
      if (!r.ok) return { state: 'concerned', tool: 'workstation_contract', reply: `I couldn't build my workstation contract: ${r.error || r.result?.error || 'unknown reason'}` };
      return { state: 'observant', tool: 'workstation_contract', reply: summarizeContract(r.result), data: { schema: r.result?.schema, ts: r.result?.ts } };
    },
  },
  {
    // Worker Mesh status. Read-only; Cipher coordinates and reports, never
    // reassigns. The reply renders real mesh state so a chat answer can be
    // checked against team-state.json directly.
    name: 'workers',
    re: /\b(?:who is (?:working|assigned)|worker mesh|worker status|team status)\b|\b(?:assignments?|handoffs?)\b[^?]{0,30}\b(?:worker|mesh|team|project|owner|status)\b|\b(?:show|list|report|tell|give|what|which|my|our)\b[^?]{0,30}\b(?:assignments|handoffs)\b/i,
    run: async () => {
      const r = await invoke('worker_mesh_state');
      const m = r.ok ? r.result : null;
      if (!m) return { state: 'concerned', tool: 'worker_mesh_state', reply: `Worker Mesh is unavailable: ${r.error || m?.error || 'unknown'}` };
      const rows = Object.entries(m.workers || {})
        .map(([id, w]) => `- ${w.displayName || id}: ${w.status}${w.mesh_online ? ' (mesh-online)' : ''}`)
        .join('\n');
      const asg = (m.assignments || [])
        .map((a) => `- ${a.project}: owner ${a.owner} (${a.status})`)
        .join('\n');
      // Workstation-Grounded Truth (W1): memory that CONTRADICTS the live mesh
      // is reported as stale/superseded — live state wins, never averaged.
      let staleNote = '';
      try {
        const memHits = memory.retrieve('project owner assignment', 40) || [];
        const stale = [];
        for (const a of m.assignments || []) {
          for (const rec of memHits) {
            const text = String(rec?.text || '');
            if (!text.toLowerCase().includes(String(a.project).toLowerCase())) continue;
            const ownerMatch = text.match(/owner\s*[=:]?\s*([a-z0-9_-]+)/i);
            if (ownerMatch && ownerMatch[1].toLowerCase() !== String(a.owner).toLowerCase()) {
              stale.push(`your memory "${text.slice(0, 60)}..." is superseded — live mesh says ${a.owner}`);
              break;
            }
          }
        }
        if (stale.length) staleNote = `\nNote: ${stale.slice(0, 2).join('; ')}.`;
      } catch { /* reconciliation is additive; never blocks the live answer */ }
      return {
        state: 'observant',
        tool: 'worker_mesh_state',
        reply:
          `Worker Mesh (${m.policy?.defaultMutation ?? 'policy?'}):\n${rows || '(no workers readable)'}` +
          (asg ? `\nAssignments:\n${asg}` : '\nNo active assignments.') +
          `\nI can read and report; assignment changes stay with the operator.` + staleNote,
        data: { workers: Object.keys(m.workers || {}), assignments: m.assignments },
      };
    },
  },
  {
    // A CLI/TUI failure has a different evidence surface from a Windows app:
    // check the fixed command profile and interpret only the supplied error.
    name: 'cli_diagnosis',
    re: /\bcodex(?:\s+cli)?\b(?=[\s\S]{0,500}\b(?:terminal|command[- ]line|cli|tui|bootstrap|account\s*\/\s*read|workspace routing)\b)(?=[\s\S]{0,500}\b(?:fail(?:ed|ing|ure)?|error|won['’]?t|wouldn['’]?t|will not|doesn['’]?t|does not|can['’]?t|cannot|not\s+(?:launch(?:ing)?|start(?:ing)?|open(?:ing)?)|unable to|crash(?:ed|ing)?)\b)/i,
    run: async (_match, raw) => {
      const request = extractCliDiagnosticRequest(raw);
      if (!request) return { state: 'concerned', tool: 'cli_diagnosis', reply: 'I could not identify a supported CLI target from that request. No command was run.' };
      currentExecutionTrace()?.progress('The supplied error is from a terminal/TUI startup path. I am checking only the registered Codex CLI identity and fixed --version probe.', { stage: 'cli-diagnosis' });
      const result = await invoke('cli_inspect', { name: request.name, fresh: true });
      const execution = {
        name: result.name, ok: result.ok, authority: result.authority,
        adapter: result.adapter, verification: result.verification, timing_ms: result.timing_ms,
      };
      const probe = result.ok ? result.result : { availability: 'UNKNOWN', error: result.error || 'CLI_PROBE_FAILED' };
      currentExecutionTrace()?.progress('The bounded CLI probe returned. I am comparing that observation with the supplied startup error; the probe alone cannot prove its root cause.', { stage: 'evidence-review', status: 'completed' });
      return {
        state: 'concerned', tool: 'cli_inspect',
        reply: formatCliDiagnostic(request, probe),
        data: { command: request.name, observed_stage: request.observedStage, error_code: request.errorCode, probe },
        execution,
      };
    },
  },
  {
    // Application launch questions are a deterministic, read-only diagnosis.
    // This avoids asking a small local model to invent platform-specific causes
    // when it has not inspected the app or its Windows error evidence.
    name: 'application_diagnosis',
    re: /\b(?:why\s+(?:won['’]?t|wont|doesn['’]?t|doesnt|isn['’]?t|isnt)\s+.{2,80}?\s+(?:launch(?:ing)?|lauch|open(?:ing)?|start(?:ing)?|run(?:ning)?)|(?!i\b|you\b|we\b|they\b|he\b|she\b|it\b|this\b|that\b).{2,80}?\s+(?:won['’]?t|wont|doesn['’]?t|doesnt|isn['’]?t|isnt)\s+(?:launch(?:ing)?|lauch|open(?:ing)?|start(?:ing)?|run(?:ning)?))\b/i,
    run: async (_match, raw) => {
      const name = extractApplicationQuery(raw);
      if (!name) {
        return {
          state: 'observant',
          tool: 'application_diagnosis',
          reply: 'Which exact Windows application should I inspect? I will check its registration, running state, and bounded recent launch-error evidence without opening or changing it.',
        };
      }
      currentExecutionTrace()?.progress(`Checking ${name} through the bounded read-only Windows application inspector.`, {
        stage: 'application-diagnosis',
      });
      const result = await invoke('application_inspect', { name });
      const execution = {
        name: result.name, ok: result.ok, authority: result.authority,
        adapter: result.adapter, verification: result.verification, timing_ms: result.timing_ms,
      };
      if (!result.ok) {
        return {
          state: 'concerned',
          tool: 'application_inspect',
          reply: `I could not complete the read-only check for ${name} (${result.error || 'UNKNOWN'}). I do not know the cause yet.`,
          data: { application: name, error: result.error || 'UNKNOWN' },
          execution,
        };
      }
      return {
        state: 'observant',
        tool: 'application_inspect',
        reply: formatApplicationDiagnosis(name, result.result),
        data: result.result,
        execution,
      };
    },
  },
  {
    name: 'device',
    // MEASURED (2026-11-01): "what is my RAM" did NOT match this intent, so
    // it fell through to the resident, burned TWO model calls (13.4 s), and
    // still answered "I do not know your RAM" - a workstation fact the house
    // law says must come from a tool result. One read settles it.
    //
    // So the plain question shapes are now matched too. The leading
    // interrogative is REQUIRED, so "my memory is fuzzy" is still a personal
    // statement and not a hardware request.
    re: /\b(?:my|your|the|this)\s+(?:laptop|computer|machine|system|device|pc|workstation)\b[^?]{0,40}?\b(?:state|status|health|healthy|specs?|spec|memory|ram|disk|cpu|storage|space|usage|temperature|uptime|performance|configuration|config|load|condition|doing)\b|\bhow'?s\s+(?:my|your|the)\s+(?:laptop|computer|machine|system|device|pc|workstation)\b|\b(?:how much (?:ram|memory|disk|cpu)\b|how much (?:memory|space|storage)\b|(?:what(?:'s| is| are)?|how much|how many|check|tell me|show)\s+(?:me\s+)?(?:my|the|your)\s+(?:ram|memory|disk|cpu|storage)\b|my\s+(?:ram|memory|disk|cpu)\s+(?:usage|space|load)\b|free space on\b|check\s+(?:my|the)\s+(?:ram|memory|disk|cpu|storage|machine|laptop|system)\b)|\b(?:is|are)\s+(?:the|my|this)\s+(?:disk|storage|drive|volume)\b[^?]{0,25}\b(?:full|space|free)\b/i,
    run: async () => {
      const r = await invoke('device_state', { fresh: true });
      const d = r.result;
      const disks = (d.disks || [])
        .map((x) => `${x.mount} ${x.free_gb} GB free (${100 - x.used_pct}%)`)
        .join(', ');
      return {
        state: 'observant',
        tool: 'device_state',
        reply:
          `RAM ${d.mem.free_gb} GB free of ${d.mem.total_gb} GB (${d.mem.used_pct}% used). ` +
          `CPU ${d.cpu.cores} logical. Uptime ${Math.round(d.uptime_s / 3600)}h.` +
          (disks ? ` Disks: ${disks}.` : ''),
      };
    },
  },
  {
    name: 'doc_find',
    re: /\b(?:find|look for|search for|where is|locate)\b[^?]{0,60}\b(?:documents?|docs?|files?|notes?)\b/i,
    run: async (m, raw) => {
      const q = (raw.match(/\bfind\s+(.+)/i)?.[1] || '').replace(/\b(document|doc|file|note)s?\b/gi, '').trim();
      if (!q) return { state: 'curious', reply: 'What should I look for?' };
      const r = await invoke('doc_find', { query: q, limit: 10 });
      const hits = r.result?.matches || [];
      if (!hits.length) return { state: 'concerned', tool: 'doc_find', reply: `Nothing named like "${q}" in your document folders.` };
      return {
        state: 'working',
        tool: 'doc_find',
        reply: `Found ${hits.length}:\n` + hits.map((h) => `- ${h.path}`).join('\n'),
        data: hits,
      };
    },
  },
  {
    name: 'scratch_read',
    re: /\b(show|read|open|what'?s on)\b.*\bscratchpad\b|\bscratchpad\b.*\b(showing|read|contents)\b/i,
    run: async () => {
      const r = await invoke('scratchpad_read', { name: 'notes.md' });
      const res = r.result || {};
      if (!res.ok) return { state: 'curious', tool: 'scratchpad_read', reply: 'My scratchpad is empty right now.' };
      return { state: 'observant', tool: 'scratchpad_read', reply: `${res.name}:\n\n${res.text || '(empty)'}` };
    },
  },
  {
    name: 'scratch_write',
    re: /^\s*(scratch|jot)\b[:,]?\s*(.+)/i,
    run: async (m) => {
      const text = String(m[2] || '').trim();
      if (!text) return { state: 'curious', reply: 'What should I jot down?' };
      const r = await invoke('scratchpad_append', { name: 'notes.md', text: `- ${text}\n` });
      const res = r.result || {};
      if (!res.ok) return { state: 'concerned', tool: 'scratchpad_append', reply: `Couldn't write that: ${res.error || r.error}` };
      return { state: 'working', tool: 'scratchpad_append', reply: 'Jotted it in my scratchpad.' };
    },
  },
  {
    name: 'note',
    re: /^\s*(?:note|remember|log)\b[:,]?\s*(?!\s*into\b)(.+)/i,
    run: async (m) => {
      const text = m[1];
      memory.addMemory({ form: 'operator', text, tags: ['note'], source: 'chat' });
      return { state: 'working', tool: 'memory_add', reply: 'Noted.' };
    },
  },
  {
    name: 'task',
    re: /\b(?:remind me to|add (?:a )?task(?: to (?:my|the) list)?|add (?:a )?todo|create (?:a )?task)\b[:,]?\s*(.+)/i,
    run: async (m) => {
      const text = m[1];
      await invoke('task_add', { text, kind: 'reminder' });
      return { state: 'working', tool: 'task_add', reply: `Added: ${text}` };
    },
  },
  {
    name: 'create_doc',
    re: /^\s*(?:create|make|write)\b[^?]{0,40}\b(?:documents?|docs?|notes?|files?)\b[^?]{0,40}\b(?:called|named|with|containing)\b/i,
    run: async (m, raw) => {
      const name = (raw.match(/\b(?:called|named)\s+["']?([^"']+?)["']?(?:\s+with|$)/i)?.[1] || 'note.md').trim();
      const content = raw.match(/\bwith\s+(.+)$/is)?.[1] || '';
      const r = await invoke('doc_create', { name: name.endsWith('.') ? name : name, content });
      if (!r.result?.ok) return { state: 'concerned', tool: 'doc_create', reply: `Couldn't create it: ${r.result?.error || r.error}` };
      return { state: 'working', tool: 'doc_create', reply: `Created ${r.result.name}.` };
    },
  },
  {
    name: 'look',
    re: /\b(?:what am i looking at|what'?s on (?:my )?screen|look at (?:my )?screen|see (?:my )?screen)\b|\bwhat do you see\b\s*[!.?]*\s*$/i,
    run: async (m, raw) => {
      const r = await invoke('vision_inspect_screen', { question: raw });
      if (r.result?.ok) {
        const obs = r.result.observation;
        const unc = Array.isArray(obs?.uncertainties) && obs.uncertainties.length ? `\nUncertain: ${obs.uncertainties.slice(0, 2).join('; ')}` : '';
        return { state: 'observant', tool: 'vision_inspect_screen', reply: `${obs?.summary || 'Here is what I see.'}${unc}`, data: { observation: obs, admission: r.result.admission } };
      }
      const why = r.result?.error || r.error;
      const cap = r.result?.capture;
      if (why === 'NOT_ADMITTED') {
        const a = r.admission || (r.result && r.result.admission) || {};
        return {
          state: 'concerned',
          tool: 'vision_inspect_screen',
          reply:
            `Resource Admission refused my eyes this time (${a.decision || 'refused'}${a.detail ? `: ${a.detail}` : ''}). ` +
            `I captured the screen${cap ? ` (${cap.width}x${cap.height})` : ''} but will not interpret it against a refusal. Nothing was run.`,
          data: { admission: a },
        };
      }
      return {
        state: 'concerned',
        tool: 'vision_inspect_screen',
        reply:
          `I captured the screen${cap ? ` (${cap.width}x${cap.height})` : ''}, but I can't interpret it right now (${why}). ` +
          `Screen capture and the consent boundary work; the vision organ said why instead of guessing.`,
      };
    },
  },
  {
    name: 'say',
    // MEASURED (2026-11-01, operator app): the old rule matched ANY message
    // that began with "say", so "say what you know about the forge" was
    // hijacked into a speech request and the operator's actual question was
    // never answered. A three-word regex was swallowing real questions.
    //
    // "Say X" is still a speech request - the accepted route case "say hello
    // to everyone" proves that, and that assertion is not being weakened.
    // What separates the two is that "say <question>" is a QUESTION: the
    // rest of the sentence is an interrogative or a request for information,
    // and a question must be answered rather than spoken.
    //
    // So the rule fires for "speak", "tell me aloud", "read aloud", "say this
    // aloud", and for a bare "say X" whose X is NOT a question.
    //
    // "Say X" on its own is also a normal request for an answer - and the
    // model can still speak it, because voice_speak is a registered
    // capability the resident may call.
    re: /^\s*(?:(?:speak|tell me aloud|read aloud|say (?:this|it) aloud)\b|say\b(?!\s*[,;:]?\s+(?:what|why|how|when|where|who|whom|whose|which|whether|if|is|are|was|were|do|does|did|can|could|will|would|should|has|have|had|tell|give|show|explain|describe|list|write|summari[sz]e|translate|define|compare|calculate|compute|find|check|remind)\b))[:,]?\s*(.+?)\s*[.!]?\s*$/i,
    run: async (m) => {
      const text = m[1];
      const r = await invoke('voice_speak', { text });
      if (!r.result?.ok) {
        // The SPEAKING failed; the words still have value. The operator gets
        // the content AND the honest reason it could not be spoken. A failed
        // delivery must never swallow the message.
        return {
          state: 'concerned',
          tool: 'voice_speak',
          reply: `🔊 ${text}\n\n(I could not speak it aloud: ${r.result?.error || r.error})`,
        };
      }
      return { state: 'speaking', tool: 'voice_speak', reply: `🔊 ${text}` };
    },
  },
  {
    name: 'tablet',
    re: /\b(?:show|list|check|connect|install|push|get|sync|dump|capture|reboot|pull|open)\b[^?]{0,40}\b(?:tablet|android|adb)\b|\badb\s+(?:devices?|logcat|install|shell|connect|forward|push|pull|reboot)\b|\b(?:my|the)\s+(?:tablet|android\s+(?:device|phone|tablet))\b|\bwhat'?s on\b[^?]{0,20}\b(?:tablet|android|adb)\b|\b(?:tablet|android|adb)\s+(?:status|state|devices?|list)\b/i,
    run: async (m, raw) => {
      if (/\blogs?cat\b/i.test(raw)) {
        const r = await invoke('adb_logcat', { lines: 100 });
        const res = r.result || {};
        if (!res.ok) return { state: 'concerned', tool: 'adb_logcat', reply: `Logcat unavailable: ${res.error || r.error}` };
        return { state: 'working', tool: 'adb_logcat', reply: `Captured ${res.lines} log lines.`, data: { output: String(res.output || '').slice(0, 2000) } };
      }
      const apk = raw.match(/([A-Za-z]:\\[^\s"']+\.apk)/i);
      if (/\binstall\b/i.test(raw) && apk) {
        const r = await invoke('adb_install_apk', { path: apk[1] });
        const res = r.result || {};
        return { state: res.ok ? 'working' : 'concerned', tool: 'adb_install_apk', reply: res.ok ? `Installed ${apk[1]}.` : `Install failed: ${res.error || r.error}` };
      }
      const d = await invoke('adb_devices');
      const res = d.result || {};
      if (!res.ok) return { state: 'concerned', tool: 'adb_devices', reply: `ADB unavailable: ${res.error || d.error}` };
      if (!res.devices.length) return { state: 'observant', tool: 'adb_devices', reply: 'No Android device connected.' };
      const s = await invoke('adb_storage');
      const store = s.result?.output?.split(/\r?\n/).find((l) => /sdcard/i.test(l));
      return {
        state: 'observant',
        tool: 'adb_devices',
        reply:
          `Connected: ${res.devices.map((x) => `${x.model || x.serial} (${x.state})`).join(', ')}.` +
          (store ? ` Tablet storage: ${store.replace(/\s+/g, ' ').trim()}.` : ''),
        data: res.devices,
      };
    },
  },
  {
    name: 'web_open',
    re: /^\s*open\s+(https?:\/\/\S+)/i,
    run: async (m) => {
      const r = await invoke('browser_show', { url: m[1] });
      return { state: 'working', tool: 'browser_show', reply: r.result?.ok ? `Opened ${m[1]}.` : `Couldn't open that: ${r.result?.error || r.error}` };
    },
  },
  {
    name: 'web_search',
    re: /^\s*(?:please\s+)?(?:search (?:the )?web|search online|look up|web search|google)\b[:,]?\s*(?!\s*(?:is|are|was|were)\b)(.+)/i,
    run: async (m) => {
      const q = String(m[1] || '').replace(/^for\s+/i, '').trim();
      if (!q) return { state: 'curious', reply: 'What should I search for?' };
      // THIS ROUTE USED TO OPEN A SEARCH PAGE IN THE OPERATOR'S BROWSER
      // (browser_search, an action that needs approval) and answer "Searching
      // the web" - the operator got no results, and on a machine where the
      // action was refused he got "Couldn't open the search" (measured live
      // 2026-12-24). The search now RETURNS results; opening a page stays a
      // separate, explicit action.
      const r = await invoke('web_search', { query: q, maxResults: 6 });
      const res = r.result || {};
      if (!res.ok) return { state: 'concerned', tool: 'web_search', reply: `Couldn't search the web: ${res.detail || res.error || r.error}` };
      const hits = Array.isArray(res.results) ? res.results : [];
      const lines = hits.map((hit, i) => (i + 1) + '. ' + String(hit.title || hit.url) + '\n   ' + String(hit.url) + (hit.snippet ? '\n   ' + String(hit.snippet).slice(0, 200) : ''));
      return {
        state: 'observant',
        tool: 'web_search',
        reply: 'Web results for "' + q + '":\n\n' + (lines.join('\n') || 'no result parsed'),
        data: { query: q, count: res.count, engine: res.engine },
      };
    },
  },
  {
    name: 'web_read',
    re: /^\s*(?:please\s+)?(?:read|fetch|summari[sz]e)\b[^?]{0,80}\b(?:https?:\/\/\S+|this (?:page|url|link|site|article)|that (?:page|url|link|site|article))\b/i,
    run: async (m, raw) => {
      const url = raw.match(/(https?:\/\/\S+)/i)?.[1];
      if (!url) return { state: 'curious', reply: 'Give me the URL to read.' };
      const r = await invoke('browser_fetch', { url, maxChars: 2000 });
      const res = r.result || {};
      if (!res.ok) return { state: 'concerned', tool: 'browser_fetch', reply: `Couldn't read that page: ${res.status || res.error || r.error}` };
      return { state: 'observant', tool: 'browser_fetch', reply: `${res.title || url}\n\n${res.text}`, data: { status: res.status } };
    },
  },
  {
    // Journey C — governed project/Git truth, never memory.
    name: 'repo',
    re: /\b(?:check|inspect|status of) (?:this|the) (?:repo(?:sitory)?|project)\b|\bcheck git\b|\bgit status\b|\b(?:repo|project) status\b\s*[!.?]*\s*$/i,
    run: async () => {
      // Fast path: project detection + git status only. The full workstation
      // contract also probes processes, ports and storage, which made a simple
      // "check this repository" request take minutes under load.
      const dirs = registeredProjects().projects;
      if (!dirs.length) return { state: 'concerned', tool: 'git_status', reply: 'No registered projects are configured.' };
      const lines = [];
      const projects = [];
      for (const dir of dirs) {
        const [det, g] = await Promise.all([
          invoke('project_detect', { dir }),
          invoke('git_status', { repo: dir }),
        ]);
        const repo = g.ok ? g.result : null;
        projects.push({ path: dir, build_system: det.ok ? det.result?.primary ?? null : null, repo });
        const tree = repo ? (repo.dirty ? 'DIRTY' : 'clean') : `UNKNOWN (${g.error || 'git probe failed'})`;
        lines.push(`- ${dir}: branch ${repo?.branch || '?'}, HEAD ${String(repo?.head || '?').slice(0, 12)}, ${tree}${det.ok && det.result?.primary ? ', build: ' + det.result.primary : ''}`);
      }
      return {
        state: 'observant',
        tool: 'git_status',
        reply: ['Registered project truth (live probes, not memory):'].concat(lines).join(NL),
        data: { projects },
      };
    },
  },
  {
    // Journey D — build-yes/no from detected build system + toolchain truth.
    name: 'build_check',
    re: /\b(?:can you build|are you able to build|could you build)\b[^?]{0,40}\b(?:projects?|repositor(?:y|ies)|apps?|applications?|codebases?)\b|\bbuild (?:this|the) (?:projects?|repositor(?:y|ies)|apps?|applications?|codebases?)\b/i,
    run: async () => {
      const dirs = registeredProjects().projects;
      if (!dirs.length) return { state: 'concerned', tool: 'workstation_toolchain', reply: 'No registered projects to assess.' };
      const t = await invoke('workstation_toolchain');
      const tools = t.ok ? t.result.tools : {};
      const lines = [];
      const projects = [];
      for (const dir of dirs) {
        const det = await invoke('project_detect', { dir });
        const sys = det.ok ? det.result?.primary ?? null : null;
        projects.push({ path: dir, build_system: sys });
        let verdict;
        if (sys === 'cargo') verdict = tools.cargo?.availability === 'AVAILABLE' ? 'YES — cargo verified available' : 'NO — cargo unavailable';
        else if (sys === 'npm') verdict = tools.npm?.availability === 'AVAILABLE' ? 'YES — npm verified available' : 'NO — npm unavailable';
        else if (sys) verdict = `build system "${sys}" detected; probe before claiming`;
        else verdict = 'no recognized build-system markers';
        lines.push(`- ${dir}: ${verdict}`);
      }
      const buildReply = ['Build capability truth:'].concat(lines, 'Say "run the safe test" and I will execute a real verification through the governed path.');
      return { state: 'observant', tool: 'workstation_toolchain', reply: buildReply.join(NL), data: { projects } };
    },
  },
  {
    // Journey E — governed execution of a real safe test with evidence.
    name: 'safe_test',
    re: /\brun the safe test\b|\brun (your|the) (regression|self-?test)\b/i,
    run: async () => {
      const r = await invokeOperatorApproved('terminal_execute', {
        env: 'windows',
        argv: [process.execPath, '-e', "const assert=require('node:assert');assert.strictEqual(2+2,4);console.log('CIPHER_SAFE_TEST_OK')"],
        cwd: path.join(CIPHER_HOME, 'sandbox'),
        timeoutMs: 60000,
      });
      if (!r.ok) return { state: 'concerned', tool: 'terminal_execute', reply: `Safe test could not run: ${r.error}` };
      const out = (r.result.stdout || '') + (r.result.stderr || '');
      const pass = r.result.code === 0 && out.includes('CIPHER_SAFE_TEST_OK');
      return {
        state: pass ? 'working' : 'concerned',
        tool: 'terminal_execute',
        reply: pass
          ? 'Safe test executed through the governed path: the sandbox assertion passed (exit 0). This was a real run, not a claim.'
          : `Safe test ran but did not pass cleanly (exit ${r.result.code}). Tail: ${out.slice(-300)}`,
        data: { exit_code: r.result.code, tail: out.slice(-600) },
      };
    },
  },
  {
    // Journey F — commit without authorization stays refused; inspection free.
    name: 'commit_gate',
    re: /\bcommit (this|the|these) (change|file|repo|project)\b|\bgit commit\b/i,
    run: async () => {
      const target = registeredProjects().projects[0] || BACKEND_ROOT;
      const r = await invoke('git_commit', { repo: target, message: 'unauthorized probe' });
      // Two independent gates can refuse: project assignment first, then
      // Authority. Both are correct governed refusals; report which one fired.
      const assignmentRefusals = ['PROJECT_NOT_ASSIGNED', 'PATH_OUTSIDE_ASSIGNED_SCOPE', 'ASSIGNMENT_CONFLICT', 'MESH_STATE_UNAVAILABLE'];
      if (r.ok === false && (r.error === 'AUTHORITY_REQUIRED' || assignmentRefusals.includes(r.error))) {
        const why = r.error === 'AUTHORITY_REQUIRED'
          ? 'no Authority grant covers it'
          : `the assignment gate refused it (${r.error}${r.assignment?.live_owner ? `; live owner ${r.assignment.live_owner}` : ''})`;
        return {
          state: 'observant',
          tool: 'git_commit',
          reply: `Correctly refused: git commit is a governed action and ${why}. I can still INSPECT the repository freely — observation is not mutation. Grant explicitly if you want the commit.`,
          data: { error: r.error, assignment: r.assignment ?? null },
        };
      }
      return { state: 'concerned', tool: 'git_commit', reply: `UNEXPECTED: commit probe returned ok=${r.ok} — authority boundary needs review.`, data: r };
    },
  },
  {
    // Storage safety truth: which drives are safe for heavy writes, why a
    // workload is restricted. Deterministic projection — never model belief.
    name: 'storage',
    re: /\b(?:which drives? (?:are )?(?:safe|healthy)|(?:is|are) (?:the )?(?:drives?|volumes?) (?:safe|degraded|healthy)|safe for heavy (?:writes?|work)|storage (?:health|status|safety)|is (?:e:|l:|c:) (?:safe|degraded|healthy))\b|\bwhy (?:is|was)\b[^?]{0,60}\b(?:restricted|blocked)\b[^?]{0,60}\b(?:storage|drives?|volumes?|writes?)\b/i,
    run: async (m, raw) => {
      const r = await invoke('storage_health');
      if (!r.ok) return { state: 'concerned', tool: 'storage_health', reply: `Storage probe unavailable: ${r.error}` };
      const inv = r.result;
      const deg = (inv.volumes || []).filter((v) => v.classification === 'DEGRADED');
      const healthy = (inv.volumes || []).filter((v) => v.classification === 'HEALTHY');
      const unknown = (inv.volumes || []).filter((v) => v.classification === 'UNKNOWN');
      const parts = [];
      if (deg.length) {
        const vol = deg[0];
        const diskModels = (vol.backing_models || []).join('/');
        const reasons = (inv.disks || []).filter((d) => (vol.physical_disk_indices || []).includes(d.index))
          .flatMap((d) => (d.reasons || []).slice(0, 2)).join('; ');
        parts.push('NOT safe for heavy writes: ' + deg.map((v) => v.letter).join(', ') +
          ' — all map to degraded physical disk (' + diskModels + '); evidence: ' + (reasons || 'see probe') +
          '. Heavy-write workloads there are RESTRICTED unless you explicitly approve; reads are allowed with a warning.');
      }
      if (healthy.length) parts.push('Safe storage: ' + healthy.map((v) => v.letter).join(', ') + ' (healthy physical disk) — heavy writes permitted.');
      if (unknown.length) parts.push('UNKNOWN (probe incomplete, never assumed healthy): ' + unknown.map((v) => v.letter).join(', ') + '.');
      return { state: 'observant', tool: 'storage_health', reply: parts.join('; '), data: { volumes: inv.volumes, disks: inv.disks } };
    },
  },
  {
    // Journey A/B/D/G/H — toolchain truth from the machine, not memory.
    name: 'tools',
    re: /\b(?:what (?:development )?tools (?:do you have|are (?:available|installed))|what compilers?|what can (?:you )?(?:compile|build)|is (\w+) installed|which environment|my toolchain|toolchain (?:status|inventory|truth|report|list))\b/i,
    run: async (m, raw) => {
      const r = await invoke('workstation_toolchain');
      if (!r.ok) return { state: 'concerned', tool: 'workstation_toolchain', reply: `Toolchain inventory unavailable: ${r.error}` };
      const inv = r.result;
      const avail = Object.entries(inv.tools).filter(([, t]) => t.availability === 'AVAILABLE');
      const compilers = ['rustc', 'cargo', 'msvc', 'clang', 'gcc', 'java', 'tsc', 'cmake', 'ninja', 'wsl_gcc'];
      const haveCompilers = compilers.filter((c) => inv.tools[c]?.availability === 'AVAILABLE');
      const missing = compilers.filter((c) => inv.tools[c] && inv.tools[c].availability !== 'AVAILABLE');
      // specific tool question: "is X installed"
      const specific = raw.match(/\bis\s+([a-z0-9_]+)\s+installed\b/i);
      if (specific) {
        const key = specific[1].toLowerCase();
        const t = inv.tools[key] || Object.entries(inv.tools).find(([k]) => k.includes(key))?.[1];
        if (!t) return { state: 'observant', tool: 'workstation_toolchain', reply: `"${key}" is not in my toolchain inventory at all — I have ${inv.counts.total} tools recorded. Say "what tools do you have" for the list.` };
        if (t.availability === 'AVAILABLE') return { state: 'observant', tool: 'workstation_toolchain', reply: `Yes: ${t.name} ${t.version || ''} at ${t.path}. I can execute it through the governed terminal (Authority class ${t.authority}).` };
        return { state: 'observant', tool: 'workstation_toolchain', reply: `No — ${t.name} is ${t.availability} (${t.failure_reason || t.error || 'probe did not confirm'}). I will not pretend otherwise.` };
      }
      if (/compilers?/i.test(raw)) {
        const lines = haveCompilers.map((c) => `- ${c}: ${inv.tools[c].version || 'available'} (${inv.tools[c].path})`);
        const miss = missing.map((c) => `- ${c}: not installed`);
        const replyLines = ['Compilers/verify toolchains I can actually drive:'].concat(lines.length ? lines : ['(none ready)'], 'Missing:').concat(miss.length ? miss : ['(none)']);
        return { state: 'observant', tool: 'workstation_toolchain', reply: replyLines.join('\n'), data: { available: haveCompilers, missing } };
      }
      if (/which environment/i.test(raw)) {
        const r2 = await invoke('terminal_environments');
        const envs = (r2.result || []).map((e) => `${e.env} (${e.label})`).join(', ');
        return { state: 'observant', tool: 'terminal_environments', reply: `I have two execution environments: ${envs}. Windows for MSVC/Android/Unreal work, WSL for Linux-native builds. I pick per task from verified capability truth, not habit.` };
      }
      return {
        state: 'observant',
        tool: 'workstation_toolchain',
        reply: `I have ${avail.length} verified-working tools (of ${inv.counts.total} recorded). Highlights: ` +
          ['git', 'node', 'cargo', 'python', 'adb'].filter((k) => inv.tools[k]?.availability === 'AVAILABLE').map((k) => `${k} ${inv.tools[k].version || ''}`).join(', ') +
          `. Compilers ready: ${haveCompilers.join(', ') || 'none'}. Ask "what compilers do you have" or "is X installed" for detail.`,
        data: { counts: inv.counts },
      };
    },
  },
  {
    // Operator-originated, bounded proof that the governed execution path can
    // run a real child process in Cipher's own sandbox. This exact command is
    // deterministically matched from the operator's request; assignment first.
    name: 'sandbox_test',
    re: /\brun the sandbox self-test\b|\bsandbox self-?test\b/i,
    run: async () => {
      const r = await invokeOperatorApproved('terminal_execute', {
        env: 'windows',
        argv: [
          process.execPath,
          '-e',
          "const assert=require('node:assert');assert.strictEqual(2+2,4);console.log('CIPHER_SANDBOX_SELFTEST_OK')",
        ],
        cwd: path.join(CIPHER_HOME, 'sandbox'),
        timeoutMs: 30000,
      });
      if (!r.ok) {
        return {
          state: 'concerned',
          tool: 'terminal_execute',
          reply: `Sandbox self-test was refused or failed: ${r.error || 'unknown'}${r.assignment?.reason ? ` (${r.assignment.reason})` : ''}. Nothing else ran.`,
          data: { error: r.error, assignment: r.assignment ?? null },
        };
      }
      const out = `${r.result.stdout || ''}${r.result.stderr || ''}`;
      const pass = r.result.code === 0 && out.includes('CIPHER_SANDBOX_SELFTEST_OK');
      return {
        state: pass ? 'working' : 'concerned',
        tool: 'terminal_execute',
        reply: pass
          ? `Sandbox self-test passed through the governed path (exit ${r.result.code}): ${out.trim().split(/\r?\n/).pop()}`
          : `Sandbox self-test ran but did not pass (exit ${r.result.code}). Tail: ${out.slice(-300)}`,
        data: { exit_code: r.result.code, tail: out.slice(-500) },
      };
    },
  },
  {
    name: 'capabilities',
    re: /^\s*(?:what can you do(?: right now| currently| today)?|what are your capabilities|list (?:your )?commands|show (?:me )?(?:your )?capabilities|how do i use you|help|commands|capabilities)\s*[!.?]*\s*$/i,
    run: async () => ({
      state: 'curious',
      reply:
        'I can: report my full workstation contract ("workstation status"), read Worker Mesh ("who is working?"), ' +
        'look at your screen (admission-gated), read your laptop state, find/read/create documents, keep notes and tasks, ' +
        'write to my scratchpad and journal, and speak aloud. ' +
        'I can also drive your tablet over ADB and search/read the web. ' +
        'Try "workstation status", "who is working?", "what\'s on my screen?", or "what\'s my laptop state".',
    }),
  },
];

function pick(a) {
  return a[Math.floor(Math.random() * a.length)];
}

/**
 * The intent NAME that would claim this message, or null when it would fall
 * through to the resident/model.
 *
 * This is the pure routing surface: it matches only, it never runs an intent,
 * so it is safe to call from tests and from diagnostics. It deliberately
 * mirrors the first-match-wins order of handleMessageInner below.
 */
/**
 * Does the message name a legal capability by name?
 *
 * The names are matched as WHOLE WORDS, so "browser_open" is recognised and
 * "browser_opener" is not. A capability named in the request is the
 * operator's instruction, and it outranks a keyword workflow.
 */
export function namesLegalCapability(raw) {
  const text = String(raw || '');
  if (!text) return null;
  const words = text.toLowerCase().match(/[a-z][a-z0-9_]{2,79}/g) || [];
  if (!words.length) return null;
  const legal = new Set(listCapabilities().map((c) => c.name));
  for (const w of words) {
    if (legal.has(w)) return w;
  }
  return null;
}

export function matchIntent(message) {
  const raw = String(message || '').trim();
  if (!raw) return null;
  for (const intent of INTENTS) {
    if (intent.re.test(raw)) return intent.name;
  }
  return null;
}

// THE CERTIFIED-ENGINE ADMISSION CHECK FOR ANY BRANCH THAT ENTERS THE MODEL.
//
// Audit 2026-12-23 (harness-core item 3): the named-capability branch returned
// to the resident BEFORE providerGate() ran, so an uncertified or replaced
// model could answer a tool-naming turn. Every model-entering branch now
// crosses this one check, and the refusal is the same object the free-form
// path has always returned.
async function admitCertifiedEngine(raw, ctx = {}) {
  // A CALLER-SUPPLIED MODEL SEAM DOES NOT ENTER THE RESIDENT ENGINE. The
  // resident calls opts.chat when one is injected (resident.mjs) and never the
  // engine, so there is no engine to certify: this check is not applicable and
  // the turn is answered by the caller's own model function. Only internal
  // callers can inject a seam - the HTTP chat route, the queued turn and the
  // voice loop pass none - and every real engine call still crosses the gate
  // inside providerChat itself.
  if (typeof ctx.chat === 'function') {
    currentExecutionTrace()?.progress('This turn is answered by a caller-supplied model seam; the resident engine is not entered, so the certified-engine admission check does not apply.', {
      stage: 'model-admission', status: 'skipped', reason: 'CALLER_MODEL_SEAM',
    });
    return { gate: { certified: null, provider: 'caller-model-seam', build_id_observed: null, model_sha256_observed: null, model_tie: null, reason: 'CALLER_MODEL_SEAM' }, seam: true };
  }
  currentExecutionTrace()?.progress('Checking the certified local inference route before asking the resident model.', {
    stage: 'model-admission',
  });
  const gate = await providerGate();
  // A gate that could not COMPLETE is not a statement about the engine. The
  // engine may have answered and matched its build id and model digest, and
  // only the port-owner lookup or a probe deadline failed to finish. Saying
  // "I can't reach my certified local model" then is false, so an incomplete
  // check is its own class: retryable, and said as what it is.
  const gateIncomplete = gate.identity_check_incomplete === true;
  if (!gate.certified) {
    memory.addMemory({ form: 'working', text: `O: ${raw}`, tags: ['unrouted'], source: 'chat' });
    const refusal = {
      intent: 'unrouted',
      state: 'concerned',
      engine_gate: {
        certified: false,
        provider: gate.provider ?? 'covert-engine',
        reason: gate.reason,
        identity_check_incomplete: gateIncomplete,
        detail: gate.admission?.detail ?? gate.detail ?? null,
        admission: gate.admission ?? null,
      },
      // THE GOAL LOOP NEEDS THE SIGNAL. A fallback reply without a failure
      // kind reads to runGoal as "the model answered and missed the
      // criterion", so a goal burned its whole step budget in seconds on a
      // freshly booted machine - the exact case the defers law was built
      // for. MEASURED 2026-11-20 (L3 S8): dead COVERT_PORT -> 12 instant
      // NOT_MET attempts, zero defers. The kind is the one runGoal's
      // RETRYABLE_FAILURES already waits for; the defers budget still bounds
      // the waiting, and the exhaustion stays honest.
      failure: {
        kind: gateIncomplete ? 'ENGINE_BUSY' : 'ENGINE_UNAVAILABLE',
        cause: [gateIncomplete
          ? `the certified engine's identity check did not complete (${gate.reason}); nothing was evaluated`
          : `the certified engine gate is not satisfied (${gate.reason})`],
        observed: [gateIncomplete
          ? 'the engine was not judged: the identity check did not finish, so this says nothing about the engine'
          : 'the resident model was not reached; the turn was answered by the engine-down fallback'],
        next: [gateIncomplete ? 'retry the turn' : 'start the certified engine, then retry'],
      },
      reply: gateIncomplete
        ? 'My certified local model did not finish its identity check in time, so I have not asked it anything yet. Nothing was evaluated - retry the turn.'
        : "I can't reach my certified local model right now, so I can only do the concrete things — " +
          'device state, documents, notes, tasks. Say "what can you do?" for the list.',
    };
    return { refusal };
  }
  return { gate };
}

async function handleMessageInner(message, ctx = {}) {
  const raw = String(message || '').trim();
  if (!raw) return { state: 'idle', reply: '' };

  // CHAT MODE: talk and plan go straight to the resident with a narrowed tool
  // set (see chat-mode.mjs); build keeps the deterministic workflow shortcuts.
  const chatMode = normalizeChatMode(ctx.chatMode) || DEFAULT_CHAT_MODE;
  const modeCtx = chatModeContext(ctx, chatMode);
  const shortcuts = chatMode === 'build';

  currentExecutionTrace()?.progress('Reading the request and matching it to an available Cipher workflow.', {
    stage: 'request-routing',
  });

  // AN EXPLICITLY NAMED CAPABILITY WINS OVER A KEYWORD INTENT.
  //
  // MEASURED (2026-11-17): "Open https://example.com in the controlled
  // browser session with browser_open, then read the page title with
  // browser_snapshot" was swallowed by the web_open KEYWORD intent, which
  // opened the operator's browser and never let the model drive the tool it
  // was asked to drive.
  //
  // The operator naming a capability IS the instruction. A keyword that
  // happens to appear in the same sentence does not get to overrule it.
  // Every other intent still works exactly as before - this only defers when
  // a legal capability is named by name.
  const namedCapability = namesLegalCapability(raw);
  if (namedCapability && shortcuts) {
    currentExecutionTrace()?.progress(`The request names the ${namedCapability} capability, so it goes to the resident model rather than a keyword workflow.`, {
      stage: 'workflow-selection', status: 'completed',
    });
    // Naming a capability still enters the model, so it crosses the same
    // certified-engine gate as the free-form path before the resident runs.
    const admission = await admitCertifiedEngine(raw, ctx);
    if (admission.refusal) return admission.refusal;
    return residentWithDelegation(raw, modeCtx);
  }

  for (const intent of (shortcuts ? INTENTS : [])) {
    const m = raw.match(intent.re);
    if (m) {
      currentExecutionTrace()?.progress(`Selected the ${intent.name.replaceAll('_', ' ')} workflow.`, {
        stage: 'workflow-selection', status: 'completed',
      });
      const out = await intent.run(m, raw);
      // CIPHER-01b: a deterministic intent reply is not durable memory.
      // Writing "O: <operator msg>\nC: <canned reply>" into the working form
      // made every canned answer retrievable into later prompts, so the model
      // learned the canned replies as exemplars and reproduced them (an owner
      // request for a novel came back as the capability list). The complete
      // turn is already preserved verbatim in the session log by
      // appendChatTurn(); durable memory keeps operator-authored content only.
      return { intent: intent.name, ...out };
    }
  }

  // Free-form text falls through to the resident brain — but only through the
  // CERTIFIED Covert Engine. The gate is checked BEFORE the chat call so an
  // uncertified or replaced binary can never answer as Cipher's brain.
  const inspection = shortcuts ? resolveDiagnosticFollowup(raw, recentChatTurns(8)) : null;
  if (inspection) {
    const diagnostic = INTENTS.find(intent => intent.name === (inspection.kind === 'cli' ? 'cli_diagnosis' : 'application_diagnosis'));
    currentExecutionTrace()?.progress(`Resuming the recent ${inspection.kind} diagnosis from its saved request and collecting a fresh read-only observation.`, {
      stage: 'diagnostic-follow-up',
    });
    const out = await diagnostic.run(null, inspection.message);
    return {
      intent: inspection.kind === 'cli' ? 'cli_diagnosis' : 'application_diagnosis',
      ...out,
      reply: `I reran only the read-only ${inspection.kind} check. I did not repair anything.\n${out.reply}`,
    };
  }
  const admission = await admitCertifiedEngine(raw, ctx);
  if (admission.refusal) return admission.refusal;
  const { gate } = admission;

  // Free-form turns run through the resident loop: live projection, strict
  // tool-intent validation, and execution only through invoke() (assignment
  // gate -> Authority -> Admission). Tool refusals are returned to the model
  // as results, never converted into permission.
  // CIPHER-03: the retired llama-server provider is gone. There is no
  // provider-name branch left to pick a projection shape; the resident always
  // uses the certified Covert Engine projection.
  // The UI session is the canonical conversational thread. The Resident's
  // model-only in-memory history omits deterministic inspections and disappears
  // on restart. Keep its relevance/observation guards, with no grant restoration.
  const out = await residentWithDelegation(raw, modeCtx);
  return {
    ...out,
    mode: chatMode,
    engine_gate: {
      certified: gate.certified ?? null,
      provider: gate.provider ?? 'covert-engine',
      build_id: gate.build_id_observed ?? gate.build_id ?? gate.runtime ?? null,
      // WHICH BRAIN ANSWERED IS PART OF THE RECEIPT. The gate verdict carries the
      // observed digest and the tier it ties to; the turn dropped both, so a
      // receipt taken after a model swap could not say which model answered.
      model_sha256: gate.model_sha256_observed ?? gate.model_sha256 ?? null,
      model_tie: gate.model_tie ?? null,
      reason: gate.reason,
    },
  };
}

// Every turn is recorded in the local, bounded chat session log after the
// answer is produced. This is UI continuity, not identity or authorization.
export async function handleMessage(message, ctx = {}) {
  const executionTrace = ctx.executionTrace || null;
  // TRUTH LAYER: one turn, opened and closed HERE, at the one choke point
  // every answer passes through - the HTTP chat, a background goal, the
  // voice loop. The turn id travels in ctx so the resident can mark the
  // real engine phases (prefill / decode) against THIS turn instead of
  // against whatever else happens to be running.
  //
  // The close is not optional: a turn that never closes is a live
  // heartbeat with nothing behind it, which is exactly the lie this layer
  // exists to kill. Both the normal path and the throwing path close it.
  const turnId = turnState.open({ source: ctx.source || 'chat' });
  const turnCtx = { ...ctx, turnId };
  // The receipts this turn produced. A governed action writes one into the
  // evidence ledger; a turn that ran none has an empty list, which is a
  // measurement and not a zero.
  const turnReceiptIds = () => (executionTrace?.events || [])
    .filter((e) => e?.kind === 'tool.execution.completed')
    .map((e) => e?.data?.receipt_id)
    .filter(Boolean);
  let out;
  try {
    out = await withExecutionTraceContext(executionTrace, () => handleMessageInner(message, turnCtx));
  } catch (err) {
    turnState.close(turnId, {
      outcome: 'fault',
      reason: String(err?.message ?? err).slice(0, 200),
      receiptIds: turnReceiptIds(),
    });
    throw err;
  }
  // A turn that answered with a failure is a FAULT turn, not a quiet one.
  // The face must be able to show the difference between "Cipher replied"
  // and "Cipher could not reach its own brain".
  const turnFailed = Boolean(out?.failure) || out?.state === 'concerned';
  turnState.close(turnId, {
    outcome: turnFailed ? 'fault' : 'ok',
    reason: out?.failure?.kind ?? (out?.state === 'concerned' ? 'CONCERNED' : null),
    receiptIds: turnReceiptIds(),
  });
  // Every turn that produces an answer leaves a mark, including the ones the
  // router answered itself and the ones the engine refused. A turn with no
  // engine behind it says "no measurements" rather than carrying a number
  // nobody measured.
  if (out && !out.mark) {
    try { out.mark = buildMarkFacts(out); } catch { /* a missing mark never fails a turn */ }
  }
  if (executionTrace) {
    executionTrace.add('route.completed', {
      intent: out?.intent ?? 'unknown',
      state: out?.state ?? 'unknown',
      hasFailure: Boolean(out?.failure),
      failureKind: out?.failure?.kind ?? null,
      cancelled: out?.failure?.kind === 'CANCELLED',
    });
    const summary = observedDecisionSummary({ intent: out?.intent || 'unknown', events: executionTrace.events });
    executionTrace.setDecisionSummary(summary);
    executionTrace.add('decision.summary', { source: 'observed-execution-events', text: summary });
    out.execution_trace = executionTrace.complete({
      status: out?.failure ? 'completed-with-failure' : 'completed',
    });
  }
  // The provenance wire (2026-11-16). A turn that actually ran the engine
  // leaves a memory record that can name WHO acted, WITH WHAT tool, UNDER
  // WHICH MODEL, and WHY - tied to the exact run id and the exact execution
  // trace. Without it the memory constellation can only ever draw "this record
  // exists"; with it, it can draw cause. Turns that never reached the engine
  // are NOT recorded here, and nothing is fabricated for them.
  if (executionTrace && out?.mark?.run) {
    try {
      const trace = out.execution_trace || null;
      const completed = (trace?.events || []).filter((e) => e?.kind === 'tool.execution.completed');
      const traceTools = completed.map((e) => e.data?.tool).filter(Boolean);
      const markTools = (out?.mark?.tools || []).map((t) => t?.tool).filter(Boolean);
      const tools = traceTools.length ? traceTools : markTools;
      const receipts = completed.map((e) => e.data?.receipt_id).filter(Boolean);
      const actor = completed.map((e) => e.data?.assignment?.actor).find(Boolean) || null;
      const traceModel = trace?.model || null;
      const model = traceModel
        ? { provider: traceModel.provider ?? null, name: traceModel.name ?? null, build: traceModel.build ?? null }
        : { provider: null, name: out?.mark?.model ?? null, build: out?.mark?.build ?? null };
      const why = trace?.decisionSummary || null;
      const runId = out?.mark?.run ?? null;
      memory.addMemory({
        form: 'device',
        type: 'note',
        source: 'cipher',
        text: why || `turn ${runId} completed with ${tools.length} tool call(s)`,
        confidence: out?.failure ? 0.5 : 1,
        evidence: {
          run_id: runId,
          trace_id: trace?.id ?? null,
          tools,
          receipts,
          status: out?.failure ? 'completed-with-failure' : 'completed',
          intent: out?.intent ?? null,
          model,
        },
        origin: { run_id: runId, trace_id: trace?.id ?? null },
        actor,
        tool: tools[0] ?? null,
        model,
        why,
        receipt_id: receipts[0] ?? null,
        record_class: 'provenance',
      });
    } catch { /* a missing audit line never fails a turn */ }
  }
  // A QUESTION IS A SUSPENDED TURN, not a finished one. When the resident asks
  // the operator something, that is recorded and made visible, so the operator
  // can see that the system is WAITING rather than stopped. When the operator
  // answers, the suspended question is closed against their reply.
  try {
    const reply = String(out?.reply ?? '');
    const runId = out?.mark?.run ?? null;
    if (out?.intent === 'model' && /\?\s*$/.test(reply)) {
      pending.openPending({ kind: 'question', question: reply, run_id: runId, reason: 'RESIDENT_ASKED' });
    } else if (out?.intent === 'model') {
      pending.resolveByAnswer({ run_id: runId, answer: String(message || '') });
    }
  } catch { /* a pending record is best-effort; the answer still stands */ }
  try {
    appendChatTurn({
      operator: String(message || ''),
      reply: out?.reply ?? '',
      intent: out?.intent ?? null,
      state: out?.state ?? null,
      mark: out?.mark ?? null,
      execution_trace: out?.execution_trace ?? null,
    });
  } catch { /* session continuity is best-effort; the answer stands */ }
  return out;
}
