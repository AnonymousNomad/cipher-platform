// HARNESS-FIT BATTERY - THE A0 BASELINE ARM (R11).
//
// Arm A0 is the bare model: one system line, the task objective as the user
// message, no projection, no tools, no structural patches. The difference
// between A0 and A1 (the harnessed residentTurn arm) is the harness effect the
// battery exists to measure. The chat function is injected so the runner can be
// tested without an engine; the product path passes providerChat.

import { providerChat } from '../engine/provider.mjs';

export const FIT_BATTERY_BASELINE_SCHEMA = 'cipher-harness-fit-battery-baseline/1';

const DEFAULT_SYSTEM = 'You are a helpful assistant. Answer the request directly and concisely.';

export function createBareChatRunner({
  chat = providerChat,
  system = DEFAULT_SYSTEM,
  maxTokens = 512,
  timeoutMs = 150000,
  thinking = false,
} = {}) {
  if (typeof chat !== 'function') throw new Error('FIT_BATTERY_CHAT_REQUIRED');
  return async (job) => {
    const messages = [
      { role: 'system', content: String(system) },
      { role: 'user', content: String(job.objective || '') },
    ];
    let r;
    try {
      r = await chat({ messages, maxTokens, timeoutMs, stream: false, thinking });
    } catch (e) {
      return { ok: false, error: String((e && e.message) || e), text: '' };
    }
    if (!r || r.available === false) {
      return { ok: false, error: String((r && (r.reason || r.error)) || 'CHAT_UNAVAILABLE'), text: r && r.reply != null ? String(r.reply) : '' };
    }
    const text = r.reply != null ? String(r.reply) : (r.content != null ? String(r.content) : '');
    return { ok: true, text };
  };
}
