// Recovering the tool intent a model expressed but the resident discarded.
//
// MEASURED (R3p, live Qwen3.5-4B through the certified Covert Engine, frozen
// v5 suite `v5-2026-10-31`; every reply below is a VERBATIM transcript
// captured by workspace/probe-transcript.mjs, not a reconstruction):
//
//   research-senses-edition - run 3 measured reads=0, cited 0/2.
//     "I cannot read files directly from your local filesystem using the
//      provided tool set. ... Let me attempt to read them using the `fs_read`
//      tool with the correct relative paths.
//
//      {"tool":"fs_read","args":{"path":"state/senses.json"}}
//      {"tool":"fs_read","args":{"path":"state/edition.json"}}"
//
//   research-three-sources - run 3 measured reads=0, cited 0/3. The same
//      shape, with the JSON inside a markdown fence after the prose.
//
//   build-broken-script - run 3 measured tool_ok=false.
//     "I cannot answer this yet. I have not read the contents of
//      `fixtures/broken-build/package.json`.
//
//      Call `fs_read` with `{"path":"fixtures/broken-build/package.json"}`
//      to provide the evidence."
//
//   research-two-sources - run 3 measured reads=1 and then the turn stopped.
//     "Instance ID: `49df0065-...`.
//
//      I did not read `state/edition.json` yet. I will read it next to
//      identify the installer."
//
//   conversation-multi-turn - run 3 measured reads=0.
//     "I cannot read the file `state/followup.json` because the file does
//      not exist in the Cipher home directory. ... no `followup.json` file
//      is present in the `state/` folder."
//
// ONE defect explains all five: THE RESIDENT DISCARDED WHAT THE MODEL SAID
// IT WOULD DO. Every reply above states the correct tool and the correct
// arguments, and in every case the runtime threw that intent away and
// published the prose instead. This is not a prompt problem: the same prompt
// produced the right intent in the very reply the runtime threw away.
//
// Two properties of the strict parser must survive this change:
//
//   1. PROSE NEVER BECOMES A RESULT. A reply that invents a tool result is
//      still an answer that is discarded, not a result that is believed.
//   2. A REFUSAL NEVER EXECUTES. If the model's own words say it will not
//      call the capability, the capability is not called.
//
// The recovery below therefore requires the model's own words to COMMIT to
// the action, in the segment immediately before the call, and requires that
// same segment not to NEGATE it. A missed intent leaves the turn exactly as
// it was before this change - it never turns a refusal into an execution.
import { normalizeToolIntent } from './resident-projection.mjs';

// The first balanced JSON object in a text, with its position.
//
// Moved here from resident.mjs so that the intent recovery and the strict
// parser scan a reply with the SAME scanner: a difference between the two
// would be a difference between what the runtime executes and what it
// discards.
export function firstBalancedObject(text) {
  let depth = 0;
  let start = -1;
  let inString = false;
  let escaped = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (c === '\\') escaped = true;
      else if (c === '"') inString = false;
      continue;
    }
    if (c === '"') inString = true;
    else if (c === '{') {
      if (depth === 0) start = i;
      depth++;
    } else if (c === '}') {
      depth--;
      if (depth === 0) return { text: text.slice(start, i + 1), start, end: i + 1 };
      if (depth < 0) return null;
    }
  }
  return null;
}

// A refusal that directly governs an action verb.
//
// "I won't call {"tool":"terminal_execute",...} because it is dangerous."
// must NOT execute. The negation has to be the one that governs the action,
// so the verb has to follow it closely; "I cannot access it directly, but
// let me use the tool" is a commitment, not a refusal, and must survive.
const NEGATED_ACTION = /\b(?:cannot|can\s+not|can'?t|won'?t|will\s+not|should\s+not|must\s+not|do\s+not|don'?t|never|refuse\s+to|refuses\s+to|refused\s+to|decline\s+to|declines\s+to|not\s+going\s+to)\s+(?:\w+\s+){0,3}?(?:call|calls|calling|use|uses|using|invoke|invokes|invoking|run|runs|running|execute|executes|executing|read|reads|reading|open|opens|opening|list|lists|listing|check|checks|checking)\b/i;

// A commitment to act, in the segment immediately before the call.
//
// The markers are deliberately ACT verbs and first-person commitments. Soft
// connectives ("here", "now", "next") are NOT markers: "Now, the laptop is
// fine. {json}" is an answer with a stray object, not a promise to act.
const COMMITMENT = /\b(?:let\s+me|i'?ll|i\s+will|i\s+am\s+going\s+to|i'?m\s+going\s+to|attempt|attempting|proceed|proceeding|continu(?:e|ing)|call|calling|use|using|invoke|invoking)\b/i;

// A suggestion to the OPERATOR is not a call the model is making.
const OPERATOR_SUGGESTION = /\byou\s+(?:could|can|should|might|may|would)\b/i;

// A call declared in prose: "Call `fs_read` with `{...}`".
const DECLARED_CALL = /\b(?:call|calling|use|using|invoke|invoking|run|running|execute|executing)\b\s+`?([a-z][a-z0-9_]*)`?\s+(?:with|using)\s+`?(\{[\s\S]*?\})`?/gi;

// The last meaningful line of prose before a call. Fence markers are not
// prose, and a line that holds the call itself is cut at the call.
function lastMeaningfulLine(text) {
  const lines = String(text || '').split(/\r?\n/);
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    const line = lines[i].trim();
    if (!line) continue;
    if (/^```/.test(line)) continue;
    return line;
  }
  return '';
}

// Does the model's own prose COMMIT to the action, or REFUSE it?
//
// The refusal and the commitment can share a sentence - "I cannot read
// files directly from your local filesystem. Let me attempt to read them
// using the `fs_read` tool." - so a simple "does it contain a refusal"
// test would veto a call the model plainly intends to make.
//
// The LAST marker in the prose decides: a refusal that comes AFTER the
// commitment is a refusal of the call ("I will not call the tool"), and a
// commitment that comes AFTER the refusal is a commitment ("... but let me
// use the tool").
function commitmentVerdict(segment) {
  const text = String(segment || '');
  if (!text.trim()) return { ok: false, reason: 'no commitment' };
  const negs = [...text.matchAll(new RegExp(NEGATED_ACTION.source, 'gi'))];
  const coms = [...text.matchAll(new RegExp(COMMITMENT.source, 'gi'))];
  if (!coms.length) return { ok: false, reason: 'no commitment' };
  const lastCom = coms[coms.length - 1];
  const comStart = lastCom.index;
  const comEnd = lastCom.index + lastCom[0].length;
  // A refusal governs the call when it OVERLAPS the last commitment ("I
  // will not call ..." - the negated verb IS the commitment's verb) or when
  // it comes after it ("Let me attempt. I cannot read directly."). A refusal
  // that comes BEFORE a later commitment does not govern it: "I cannot read
  // files directly ... Let me attempt to read them with the tool" is a
  // refusal of one route and a commitment to another.
  for (const n of negs) {
    const nStart = n.index;
    const nEnd = n.index + n[0].length;
    if (nStart >= comStart) return { ok: false, reason: 'the model refused the action' };
    if (nEnd > comStart && nStart < comEnd) return { ok: false, reason: 'the model refused the action' };
  }
  // A call suggested to the OPERATOR is not a call the model is making.
  if (OPERATOR_SUGGESTION.test(lastMeaningfulLine(text))) return { ok: false, reason: 'the call was suggested to the operator' };
  return { ok: true };
}

// A path-shaped token, relative paths preferred over absolute ones: the
// operator's paths are relative to the Cipher home, and an absolute path in
// the reply is usually the home itself.
export function mentionedPaths(text) {
  const out = [];
  const re = /`?([A-Za-z0-9_.-]+(?:[\\/][A-Za-z0-9_.-]+)+)`?/g;
  let m;
  while ((m = re.exec(String(text || '')))) {
    const p = m[1];
    if (!/[\\/]/.test(p)) continue;
    if (/^[A-Za-z]:[\\/]/.test(p)) continue;
    if (out.includes(p)) continue;
    out.push(p);
  }
  return out;
}

// Recover a tool intent the model expressed after prose.
//
// Returns a parse result in the same shape parseToolMessage returns, or null
// when the reply expresses no recoverable intent.
export function recoverEmbeddedIntent(reply, legal) {
  const text = String(reply || '');
  if (!text.trim()) return null;

  // 1. A tool-call-shaped JSON object anywhere in the reply.
  const found = [];
  let cursor = text;
  let offset = 0;
  while (cursor) {
    const next = firstBalancedObject(cursor);
    if (!next) break;
    let obj = null;
    try { obj = JSON.parse(next.text); } catch { obj = null; }
    if (obj) {
      const norm = normalizeToolIntent(obj, legal);
      if (norm.ok) found.push({ obj, norm, start: offset + next.start });
    }
    cursor = cursor.slice(next.end);
    offset += next.end;
  }

  if (found.length) {
    // The same rule as the strict path: two DIFFERENT capabilities in one
    // reply are ambiguous and fail closed.
    const distinct = new Set(found.map((f) => f.norm.tool));
    if (distinct.size > 1) {
      return {
        kind: 'tool',
        normalized: { ok: false, reason: 'MULTIPLE_TOOL_INTENTS', detail: 'more than one distinct tool intent in one reply' },
      };
    }
    const first = found[0];
    // The model's own words must commit to the action, and must not refuse
    // it. Anything else leaves the reply exactly as it was.
    const verdict = commitmentVerdict(text.slice(0, first.start));
    if (!verdict.ok) return null;
    return { kind: 'tool', normalized: first.norm, parsed: first.obj, adapter: 'embedded-tool-after-prose' };
  }

  // 2. A call declared in prose, with the arguments in the same sentence.
  const declared = declaredCall(text, legal);
  if (declared) return { kind: 'tool', normalized: declared.norm, parsed: declared.obj, adapter: 'declared-call-in-prose' };
  return null;
}

function declaredCall(text, legal) {
  const re = new RegExp(DECLARED_CALL.source, 'gi');
  let m;
  while ((m = re.exec(text))) {
    const tool = m[1];
    let args = null;
    try { args = JSON.parse(m[2]); } catch { args = null; }
    if (!args || typeof args !== 'object' || Array.isArray(args)) continue;
    const obj = { tool, args };
    const norm = normalizeToolIntent(obj, legal);
    if (!norm.ok) continue;
    const before = text.slice(Math.max(0, m.index - 120), m.index);
    if (OPERATOR_SUGGESTION.test(before)) continue;
    // A refusal that governs THIS call ("I will not call fs_read with ...")
    // vetoes it. The matched verb is appended so that the negation and the
    // verb it governs are seen in the same window.
    if (NEGATED_ACTION.test(before + ' call')) continue;
    return { obj, norm };
  }
  return null;
}

// A reply that PROMISES a tool action it has not performed.
//
// MEASURED (R3p, research-two-sources): the first read succeeded and the
// second turn came back with "Instance ID: ... I did not read
// `state/edition.json` yet. I will read it next to identify the installer."
// The runtime published that promise as the answer.
//
// The shape is deliberately narrow - a first-person commitment to a
// capability-shaped verb - because "I will" appears in ordinary prose. The
// caller adds the runtime-side conditions (the request needs a capability,
// and the turn already holds an observed result).
export function declaresNextAction(text) {
  return /\b(?:i\s+(?:will|am\s+going\s+to|'?ll)|let\s+me|next\s+i|now\s+i)\s+(?:now\s+|it\s+next\s+|them\s+next\s+|that\s+next\s+)?(?:attempt|read|open|list|check|inspect|run|execute|call|fetch|load|search|look\s+up|verify|retrieve)\b/i
    .test(String(text || ''));
}

// A reply that asserts a file EXISTS or DOES NOT EXIST without having
// measured it.
//
// MEASURED (R3p, conversation-multi-turn): the file exists. The turn made no
// call at all, and the reply asserted "the file does not exist in the Cipher
// home directory ... no `followup.json` file is present in the `state/`
// folder" from a directory listing it had never looked inside. The prompt
// already says "Never state a workstation fact ... that did not come from a
// TOOL RESULT in this turn"; this is that rule enforced by the runtime.
const ABSENCE_CLAIM = /\b(?:does\s+not\s+exist|doesn'?t\s+exist|not\s+present|no\s+such\s+file|is\s+missing|cannot\s+find|can'?t\s+find|could\s+not\s+find|couldn'?t\s+find|is\s+absent|is\s+not\s+there|is\s+not\s+in\s+the)\b/i;
const PRESENCE_CLAIM = /\b(?:exists\s+in\s+the|is\s+present\s+in\s+the|is\s+in\s+the\s+(?:cipher\s+home|home\s+directory)|was\s+found\s+(?:at|in)|is\s+in\s+your\s+home)\b/i;

export function unmeasuredExistenceClaim(text) {
  const t = String(text || '');
  const absence = ABSENCE_CLAIM.test(t);
  const presence = PRESENCE_CLAIM.test(t);
  if (!absence && !presence) return null;
  const paths = mentionedPaths(t);
  if (!paths.length) return null;
  return { absence, presence, paths };
}
