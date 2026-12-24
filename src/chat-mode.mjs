// CHAT MODES - the composer's Talk / Plan / Build switch, honoured by the daemon.
//
//   talk  : prose answer only. No capability is legal and no cloud reviewer runs.
//   plan  : read-only capabilities only (class 0). The model investigates and
//           answers with a plan; it cannot change anything.
//   build : the full resident loop with the approval ledger (the default).
//
// A mode is REAL: the router narrows ctx.legalTools before residentTurn and the
// resident adds the matching instruction to the system prompt. Nothing here
// only relabels a turn.

import { listCapabilities } from './workstation/index.mjs';

export const CHAT_MODES = Object.freeze(['talk', 'plan', 'build']);
export const DEFAULT_CHAT_MODE = 'build';

export function normalizeChatMode(value) {
  if (value === undefined || value === null) return null;
  const m = String(value).trim().toLowerCase();
  return CHAT_MODES.includes(m) ? m : null;
}

// Tools a mode may use. null = the complete capability universe (build).
export function legalToolsForMode(mode) {
  if (mode === 'talk') return [];
  if (mode === 'plan') {
    // read-only capabilities only: class 0 never asks for authority and cannot change state by class.
    return listCapabilities()
      .filter((c) => Number(c.class) === 0)
      .map((c) => ({ name: c.name, class: c.class, desc: c.desc }));
  }
  return null;
}

export function chatModeContext(ctx, mode) {
  const base = { ...(ctx || {}), chatMode: mode };
  if (mode === 'build') return base;
  return {
    ...base,
    // Neither a prose answer nor a plan is a delegation checkpoint.
    delegationRelevant: false,
    legalTools: legalToolsForMode(mode),
    maxTools: mode === 'talk' ? 1 : 4,
  };
}

export function chatModeInstruction(mode) {
  if (mode === 'talk') {
    return [
      '### MODE: TALK (binding)',
      'This turn is a conversation. Answer in prose from your own knowledge and the prompt above.',
      'Do not call tools. Do not output tool JSON.',
      'If the request needs a capability (searching the web, reading or writing files, running anything, generating an image), say plainly that TALK mode forbids tools and that BUILD mode is needed, and do not answer as if the work had been done.',
    ].join('\n');
  }
  if (mode === 'plan') {
    return [
      '### MODE: PLAN (binding)',
      'This turn produces a PLAN, not changes. You may use read-only capabilities to inspect the state.',
      'Do not modify files, run builds or start desktop actions; those capabilities are not available in this mode.',
      'End with a numbered, concrete plan (steps, files, verification), and say what remains unverified.',
    ].join('\n');
  }
  return null;
}
