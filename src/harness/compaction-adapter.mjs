// THE ADAPTER BETWEEN THE RESIDENT'S MESSAGES AND THE COMPACTION UNIT.
//
// The unit protects four things by KIND: the prefix, the latest tool rounds,
// every error result and control states. The resident's messages carry no kinds,
// so this adapter derives them - conservatively.
//
// CONSERVATIVE MEANS: anything this cannot classify with certainty becomes a
// plain message, and a plain message is never archived. A wrong guess here
// evicts the round the model is reasoning about, so the adapter refuses to guess.
//
// The shapes it reads are the resident's own, measured in src/resident.mjs:
//   - message 0 is the system prompt                       -> prefix
//   - a user message starting with "TOOL RESULT (tool): "  -> tool output, or an
//     error result when its payload parses and says ok:false
//   - an injected state block (PROJECT STATE, MEMORY, CAPABILITIES, LIVE STATE,
//     WORKSPACE, MACHINE)                                  -> control
//   - everything else                                      -> message

import fs from 'node:fs';
import path from 'node:path';
import { compactStage1, isProtectedItem, protectedRounds, PROTECTED_TOOL_ROUNDS } from './compaction.mjs';

export const ADAPTER_SCHEMA = 'cipher-harness-compaction-adapter/1';

const TOOL_RESULT_PREFIX = 'TOOL RESULT (';
const CONTROL_PATTERN = /PROJECT STATE|MEMORY|CAPABILITIES|LIVE STATE|WORKSPACE|MACHINE/;

/** Derive the compaction items from the resident's messages. */
export function toItems(messages = []) {
  const items = [];
  let toolRound = 0;
  for (let index = 0; index < messages.length; index += 1) {
    const message = messages[index];
    const text = String(message?.content ?? '');
    const id = 'message-' + index;
    if (index === 0 && message?.role === 'system') {
      items.push({ id, kind: 'prefix', text, round: null, index });
      continue;
    }
    if (message?.role === 'user' && text.startsWith(TOOL_RESULT_PREFIX)) {
      toolRound += 1;
      const separator = text.indexOf('): ');
      const payload = separator === -1 ? '' : text.slice(separator + 3);
      let isError = false;
      try {
        const parsed = JSON.parse(payload);
        isError = parsed && parsed.ok === false;
      } catch { isError = false; }
      items.push({
        id: 'tool-result-' + toolRound,
        kind: isError ? 'error' : 'tool_output',
        text,
        round: toolRound,
        index,
      });
      continue;
    }
    if (CONTROL_PATTERN.test(text)) {
      items.push({ id, kind: 'control', text, round: null, index });
      continue;
    }
    items.push({ id, kind: 'message', text, round: null, index });
  }
  return items;
}

/**
 * The compaction protection predicate, in the resident's message indexes.
 * The fit loop uses this same set so it never trims or drops what compaction
 * protects: the prefix, every error result, control states and the latest five
 * tool rounds.
 */
export function protectedMessageIndexes(messages = [], protectedRoundCount = PROTECTED_TOOL_ROUNDS) {
  const items = toItems(messages);
  const protectedRoundSet = protectedRounds(items, protectedRoundCount);
  const indexes = new Set();
  for (const item of items) {
    if (Number.isInteger(item?.index) && isProtectedItem(item, protectedRoundSet)) indexes.add(item.index);
  }
  return indexes;
}

/**
 * Run stage 1 over the resident's messages and return the rewritten messages.
 * The caller decides whether to apply them; this function never mutates.
 */
export function compactResidentMessages({ messages = [], archiveDir, thresholdBytes, protectedRoundCount } = {}) {
  if (!archiveDir) return { schema: ADAPTER_SCHEMA, changed: false, messages, archived: [], items: toItems(messages) };
  fs.mkdirSync(archiveDir, { recursive: true });
  const items = toItems(messages);
  const result = compactStage1({ items, archiveDir, ...(thresholdBytes ? { thresholdBytes } : {}), ...(protectedRoundCount ? { protectedRoundCount } : {}) });
  const rewritten = messages.map((message) => ({ ...message }));
  for (const item of result.items) {
    if (item.archived === true && Number.isInteger(item.index)) {
      rewritten[item.index] = { ...rewritten[item.index], content: item.text };
    }
  }
  const changed = result.archived.length > 0;
  return {
    schema: ADAPTER_SCHEMA,
    changed,
    messages: rewritten,
    archived: result.archived,
    archived_bytes: result.archived_bytes,
    prefix_unchanged: result.prefix_unchanged,
    model_calls: result.model_calls,
    items,
  };
}
