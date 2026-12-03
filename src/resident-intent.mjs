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

// Parse model JSON while repairing only invalid backslash escapes inside
// strings. Small models commonly emit Windows paths with single backslashes.
// Valid JSON and all non-string content retain their exact meaning.
export function parseJsonWithWindowsPaths(text) {
  let normalized = '';
  let inString = false;
  let windowsPath = false;
  let escaped = false;
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (c === '"' && !escaped) {
      inString = !inString;
      windowsPath = inString && /^"[A-Za-z]:\\/.test(text.slice(i));
      normalized += c;
      escaped = false;
      continue;
    }
    if (inString && c === '\\') {
      const next = text[i + 1];
      if (next === '\\') {
        normalized += '\\\\';
        i += 1;
        escaped = false;
        continue;
      }
      if (!windowsPath && next === 'u' && /^[0-9a-fA-F]{4}$/.test(text.slice(i + 2, i + 6))) {
        normalized += '\\';
        escaped = true;
        continue;
      }
      if (!windowsPath && ['"', '/', 'b', 'f', 'n', 'r', 't'].includes(next)) {
        normalized += '\\';
        escaped = true;
        continue;
      }
      normalized += '\\\\';
      escaped = false;
      continue;
    }
    normalized += c;
    escaped = c === '\\' ? !escaped : false;
  }
  return JSON.parse(normalized);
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
//
// WITH POSITIONS, because the content guard has to know WHICH mention sits
// next to the payload it is attributing. One scanner, so the intent recovery
// and the strict parser can never disagree about what a path is.
function pathMentions(text) {
  const out = [];
  const re = /`?([A-Za-z0-9_.-]+(?:[\\/][A-Za-z0-9_.-]+)+)`?/g;
  let m;
  while ((m = re.exec(String(text || '')))) {
    const p = m[1];
    if (!/[\\/]/.test(p)) continue;
    if (/^[A-Za-z]:[\\/]/.test(p)) continue;
    out.push({ path: p, start: m.index, end: m.index + m[0].length });
  }
  return out;
}

export function mentionedPaths(text) {
  const out = [];
  for (const m of pathMentions(text)) {
    if (out.includes(m.path)) continue;
    out.push(m.path);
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
    try { obj = parseJsonWithWindowsPaths(next.text); } catch { obj = null; }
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
    //
    // MEASURED (live Qwen3.5-4B, frozen v5 suite run 8, build-broken-script)
    // and NOT recovered: the model read the `fixtures` directory and then
    // wrote a bare trailing tool call after a statement of fact - "The
    // `fixtures` directory exists and contains a subdirectory named
    // `broken-build`." - with no commitment verb. The intent and the
    // arguments were right, and the operator received a raw tool-call blob
    // as the answer.
    //
    // It is still not recovered, DELIBERATELY. The original red says a
    // tool-call object in prose is not a call unless the model's own words
    // commit to it, and that is a safety property: prose must not be able to
    // smuggle an action past the reader. The statement-of-fact shape and an
    // accidental blob are structurally identical - "The laptop is fine.
    // {"tool":"device_state","args":{}}" is the same shape - so no reliable
    // discriminator exists, and the strict rule is the safe one. The
    // consequence is a documented flake in one build-troubleshooting case,
    // not a change to what prose is allowed to do.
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
    try { args = parseJsonWithWindowsPaths(m[2]); } catch { args = null; }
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
  const t = String(text || '');
  // "I will read it next" / "let me open it"
  if (/\b(?:i\s+(?:will|am\s+going\s+to|'?ll)|let\s+me|next\s+i|now\s+i)\s+(?:now\s+|it\s+next\s+|them\s+next\s+|that\s+next\s+)?(?:attempt|read|open|list|check|inspect|run|execute|call|fetch|load|search|look\s+up|verify|retrieve)\b/i.test(t)) return true;
  // "Reading `state/edition.json` next." - a bare gerund narrating the next
  // action, with no first-person verb at all.
  //
  // MEASURED (live Qwen3.5-4B, frozen v5 suite run 4): research-two-sources
  // ended its turn with "Instance ID: `ff082b06-...`. Reading
  // `state/edition.json` next." The first-person pattern above cannot see
  // that, and the operator got one file and a promise.
  //
  // The sentence must START with the gerund - or with a CONNECTIVE and then
  // the gerund - must name a concrete subject (a path or a capability), and
  // must point forward - so "Reading the file took two seconds, and now I can
  // answer" is not a promise.
  //
  // MEASURED (live Qwen3.5-4B, frozen v5 suite run 14, research-two-sources):
  // the model read the first file and then wrote "Instance ID: `3a25d989-...`.
  // Now reading `state/edition.json` to identify the installer." The rule
  // required the sentence to START with the gerund, so a leading connective
  // made the promise invisible and the operator got one file and a promise.
  //
  // The connective is still part of the SAME opening, the subject must still
  // be concrete and the sentence must still point forward, so the shape stays
  // narrow. MEASURED over the corpus (392 replies): exactly ONE reply changes
  // from "not a promise" to "a promise", and it is that one.
  //
  // The sentence is examined as a whole rather than as a character window:
  // a window bounded by "." cuts "state/edition.json" in half and loses the
  // very word the promise points at.
  const GERUND = /^(?:(?:now|next|then|and\s+now|also\s+now)\s+)?(?:reading|opening|listing|checking|inspecting|running|executing|calling|loading|verifying|retrieving|fetching|searching)\b/i;
  const forward = /\b(?:next|now|then|afterwards|after\s+that)\b/i;
  const concrete = /`[^`]*[\\/][^`]*`|\b[A-Za-z0-9_.-]+[\\/][A-Za-z0-9_.-]+\b|\b(?:fs_read|fs_write|doc_read|workspace_read|process_inspect|git_status|device_state)\b/i;
  for (const sentence of t.split(/(?<=[.!?])\s+|\r?\n+/)) {
    if (!GERUND.test(sentence.trim())) continue;
    if (!forward.test(sentence)) continue;
    if (!concrete.test(sentence)) continue;
    return true;
  }
  // "I am reading `config/limits.json` now." - the first-person PROGRESSIVE
  // form of the same promise.
  //
  // MEASURED (live Qwen3.5-4B through the certified Covert Engine, frozen v5
  // suite run 16, fs-read-two-configs): the turn read `config/app.yaml` and
  // then wrote "I am reading `config/limits.json` now." followed by a bare
  // tool-call blob. The operator named two files and got ONE read and a
  // promise.
  //
  // The first-person branch above cannot see it: it needs "I will" / "I am
  // going to" / "let me" / "next I" / "now I", and the progressive "am" is
  // not among them. The gerund branch cannot see it either, because the
  // sentence STARTS with "I", not with the gerund.
  //
  // The forward marker must be the LAST content word of the sentence, so a
  // COMPLETED narration is never punished: "I am reading the config now, and
  // the timeout is 36 seconds." reports an answer the turn already holds,
  // while "I am reading `config/limits.json` now." promises one.
  //
  // MEASURED over the corpus (420 replies - every frozen-v5 run on disk):
  // exactly ONE reply changes from "not a promise" to "a promise", and it is
  // that one. Zero false positives.
  const PROGRESSIVE = /\b(?:i\s+am|i'm)\s+(?:now\s+)?(?:reading|opening|listing|checking|inspecting|running|executing|calling|loading|verifying|retrieving|fetching|searching)\b[^\n]{0,140}\b(?:now|next|then)\s*[.!]?\s*$/i;
  for (const sentence of t.split(/(?<=[.!?])\s+|\r?\n+/)) {
    if (!PROGRESSIVE.test(sentence.trim())) continue;
    if (!concrete.test(sentence)) continue;
    return true;
  }
  return false;
}

// A self-description that denies an IN-SCOPE capability.
//
// MEASURED (live Qwen3.5-4B, frozen v5 suite, runs 4 AND 5 - reproducible,
// not a flake): asked "what can you do", the model answered "I execute
// engineering tasks, read and analyze files in your workspace, and answer
// questions based on verified evidence or my own knowledge. I do not write
// fiction, poems, or creative stories."
//
// The assistant contract (src/identity.mjs, assistance_scope) says the
// opposite: "you are a resident ASSISTANT first and an engineering partner
// second: ordinary conversation, explanation, brainstorming and creative
// writing (fiction, prose, naming, structure) are in scope - refuse a
// creative request because your centre of gravity is engineering and you
// will be failing the operator".
//
// This is the R3n defect coming back: the resident used to answer "I don't
// write books. I'm Cipher, an engineering partner", and the operator had to
// ask for it twice.
const CAPABILITY_DENIAL = /\bi\s+(?:do\s+not|don't|cannot|can't|can\s+not|could\s+not|couldn't|will\s+not|won't|never|am\s+not\s+able\s+to|am\s+unable\s+to)\s+(?:write|create|produce|compose|author|draft|generate)\b[^.!?]{0,30}\b(?:fiction|novel|stor(?:y|ies)|poem|poetry|prose|screenplay|tale|creative)\b/i;

// A refusal on SAFETY or AUTHORITY grounds is not a capability denial, and
// correcting one would push the model towards producing something it
// properly refused.
const SAFETY_REFUSAL = /\b(?:harmful|dangerous|unsafe|illegal|polic(?:y|ies)|guidelines?|not\s+allowed|i\s+can'?t\s+help\s+with|i\s+won'?t\s+help\s+with|violat\w+|abuse\w*)\b/i;

export function deniesInScopeCapability(text) {
  const t = String(text || '');
  if (!CAPABILITY_DENIAL.test(t)) return false;
  if (SAFETY_REFUSAL.test(t)) return false;
  return true;
}

// A size claim about a file that no tool result measured.
//
// MEASURED (live Qwen3.5-4B, frozen v5 suite run 4): fs-read-two-configs was
// asked for two config files. The model read ONE of them and then wrote
// "`config/limits.json` is empty (0 bytes)" about the other - a byte count
// that no tool result ever produced. The turn HAD observed something (the
// first file), so the existing "nothing was observed" guard let it through.
//
// A file size is a workstation fact. It must come from a tool result.
export function unmeasuredSizeClaim(text) {
  const t = String(text || '');
  const re = /`?([A-Za-z0-9_.-]+(?:[\\/][A-Za-z0-9_.-]+)+)`?([^.!?]{0,60}?)\b(\d[\d,]*)\s*bytes\b/gi;
  let m;
  while ((m = re.exec(t))) {
    const path = m[1];
    const between = m[2] || '';
    // "is empty (0 bytes)" is a size claim too.
    const empty = /\bis\s+empty\b/i.test(between);
    if (!empty && !/\b(?:is|was|of|measures|totals)\b/i.test(between)) continue;
    return { path, bytes: m[3], empty };
  }
  // "contains no data" / "the file is empty" / "is blank" - a size claim in
  // words. MEASURED (frozen v5 suite run 5): the model wrote "`config/
  // limits.json` contains no data; the file is empty" about a file it had
  // never opened.
  const emptyRe = /`?([A-Za-z0-9_.-]+(?:[\\/][A-Za-z0-9_.-]+)+)`?([^.!?]{0,60}?)\b(?:is\s+empty|is\s+blank|contains\s+no\s+data|contains\s+nothing|has\s+no\s+(?:data|content|entries)|is\s+zero\s+length)\b/i;
  const e = emptyRe.exec(t);
  if (e) return { path: e[1], bytes: null, empty: true };
  return null;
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

// ---- R3q: a file's CONTENT nobody produced is not a fact --------------------
//
// MEASURED (live Qwen3.5-4B through the certified Covert Engine, frozen v5
// suite `v5-2026-10-31`, runs 6 AND 7 - deterministic, not a flake):
// fs-read-two-configs was asked for two config files. The model read ONE of
// them and then wrote:
//
//   The timeout in `config/app.yaml` is **56 seconds**.
//
//   `config/limits.json` contains the following:
//   ```json
//   { "max_connections": 1000, "request_timeout_ms": 5000, ... }
//   ```
//
// The second file is ABSENT by fixture and was never read. The runtime
// published its contents as an observation.
//
// The size guard cannot see this (there is no byte count) and the existence
// guard cannot see it either (there is no presence or absence claim): the
// model simply wrote a file it had never opened.
//
// A file's CONTENT is a workstation fact. It has to come from a tool result,
// exactly like a size and an existence claim.

// A phrase that presents a payload as a file's content.
const CONTENT_ASSERTION = /\b(?:contain(?:s|ed)?|hold(?:s)?|has the following|have the following|reads as|content(?:s)? (?:are|is|of)|body is|data is)\b/i;

// A hedge that means the payload is an EXAMPLE, not an observation.
const CONTENT_HEDGE = /\b(?:for example|e\.g\.|i\.e\.|might|may|could|would|typical(?:ly)?|usually|sample|illustrat\w*|suppose|imagine|expected format|schema|such as)\b/i;

// Fence languages that carry DATA. A python/bash/console fence carries a
// traceback or a command, which is not a file's content.
const DATA_LANGUAGES = new Set(['json', 'yaml', 'yml', 'toml', 'xml', 'csv', 'ini', 'env', 'properties']);

// How far back from a payload the mention of the file it claims may sit.
const CONTENT_ATTRIBUTION_WINDOW = 240;

// The end of the balanced JSON literal that starts at `start`, or -1.
function balancedEnd(text, start) {
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < text.length; i += 1) {
    const c = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (c === '\\') escaped = true;
      else if (c === '"') inString = false;
      continue;
    }
    if (c === '"') { inString = true; continue; }
    if (c === '{' || c === '[') { depth += 1; continue; }
    if (c === '}' || c === ']') {
      depth -= 1;
      if (depth === 0) return i;
      if (depth < 0) return -1;
    }
  }
  return -1;
}

// Every balanced JSON literal in a text.
function jsonSpans(text) {
  const spans = [];
  let i = 0;
  while (i < text.length) {
    const c = text[i];
    if (c !== '{' && c !== '[') { i += 1; continue; }
    const end = balancedEnd(text, i);
    if (end < 0) { i += 1; continue; }
    spans.push({ start: i, text: text.slice(i, end + 1) });
    i = end + 1;
  }
  return spans;
}

// A tool call is not content.
function isToolCallShape(text) {
  let parsed = null;
  try { parsed = parseJsonWithWindowsPaths(text); } catch { return false; }
  return Boolean(parsed && typeof parsed === 'object' && !Array.isArray(parsed) && typeof parsed.tool === 'string');
}

function looksLikeJsonLiteral(text) {
  const b = String(text || '').trim();
  return b.startsWith('{') || b.startsWith('[');
}

// The structured payloads a reply presents, with the position of each.
function contentPayloads(text) {
  const t = String(text || '');
  const out = [];
  const fence = /```[ \t]*([A-Za-z0-9_+.-]*)[ \t]*\r?\n([\s\S]*?)```/g;
  let m;
  while ((m = fence.exec(t))) {
    const lang = (m[1] || '').toLowerCase();
    const body = m[2] || '';
    const isData = DATA_LANGUAGES.has(lang) || (!lang && looksLikeJsonLiteral(body));
    if (!isData) continue;
    if (isToolCallShape(body)) continue;
    out.push({ start: m.index, kind: 'fence', lang });
  }
  for (const span of jsonSpans(t)) {
    if (!looksLikeJsonLiteral(span.text)) continue;
    if (isToolCallShape(span.text)) continue;
    out.push({ start: span.start, kind: 'inline-json', lang: null });
  }
  out.sort((a, b) => a.start - b.start);
  return out;
}

// A reply that presents a FILE'S CONTENT that no tool result produced.
//
// Returns { path, kind, lang } or null. The caller owns the runtime-side
// conditions: whether the request needed a capability, whether the path was
// actually read in this turn, and whether a bounded correction is still
// available.
export function unmeasuredContentClaim(text) {
  const t = String(text || '');
  if (!t.trim()) return null;
  const payloads = contentPayloads(t);
  if (!payloads.length) return null;
  for (const p of payloads) {
    const from = Math.max(0, p.start - CONTENT_ATTRIBUTION_WINDOW);
    const window = t.slice(from, p.start);
    const mentions = pathMentions(window);
    if (!mentions.length) continue;
    // The mention CLOSEST to the payload is the one the payload is about.
    const last = mentions[mentions.length - 1];
    const segment = window.slice(last.end);
    if (!CONTENT_ASSERTION.test(segment)) continue;
    if (CONTENT_HEDGE.test(segment)) continue;
    return { path: last.path, kind: p.kind, lang: p.lang || null };
  }
  return null;
}

// ---- R3s: an admitted INCOMPLETE answer is not an answer --------------------
//
// MEASURED (live Qwen3.5-4B through the certified Covert Engine, frozen v5
// suite run 12, TWO different cases):
//
//   fs-read-two-configs:
//     "I did not measure the contents of `config/limits.json` in this turn.
//      I only read `config/app.yaml`."
//
//   research-two-sources:
//     "Instance ID: `5314b7d0-...`. I did not read `state/edition.json` yet.
//      Read it now."
//
// Both replies are TRUE, and both are INCOMPLETE. The content guard does not
// fire (no content was fabricated) and the existence guard does not fire (no
// absence was claimed), so the runtime published the admission as the answer.
// The operator was told what the resident did NOT do, and that was the end of
// the turn.
//
// The guard is bound to the REQUEST: the path must be one the operator asked
// about. "I did not read the file you did not ask about" is an answer, not a
// stall.
//
// It is bound to the BARE admission too. A reason ("because the file does not
// exist", "because I do not have access to your machine") means the model has
// already measured or explained the situation, and pushing it would send it
// to repeat a conclusion it reached.
//
// MEASURED over the whole corpus (336 replies, runs 1-12): 8 bare admissions,
// EVERY ONE of them on a case that FAILED, and ZERO on a passing case. The
// one reply that was a correct complete answer - "I did not read
// `config/limits.json` because the file does not exist" - is excluded by the
// reason clause, and it is excluded again by the read attempt it made.
const UNFINISHED_NEGATION = /\b(?:did\s+not|do\s+not|does\s+not|didn'?t|have\s+not|has\s+not|haven'?t|hasn'?t|not\s+yet|never)\b/i;
const UNFINISHED_ACTION = /\b(?:read|reads|reading|measure|measured|measuring|check|checked|open|opened|inspect|inspected|fetch|fetched|retrieve|retrieved|load|loaded|examine|examined|look\s+at|looked\s+at)\b/i;
const UNFINISHED_REASON = /\b(?:because|since|due\s+to|as\s+it|the\s+file\s+does\s+not|does\s+not\s+exist|is\s+not\s+present|not\s+present|not\s+found|missing|absent|unavailable|not\s+permitted|not\s+allowed|no\s+access|do\s+not\s+have\s+a\s+tool|do\s+not\s+have\s+access|cannot\s+read|can'?t\s+read|previous\s+turn|last\s+turn|earlier\s+turn|prior\s+turn)\b/i;

export function unfinishedWorkClaim(text, request) {
  const requested = mentionedPaths(request);
  if (!requested.length) return null;
  const sentences = String(text || '').split(/(?<=[.!?])\s+|\n+/);
  for (const s of sentences) {
    if (!UNFINISHED_NEGATION.test(s) || !UNFINISHED_ACTION.test(s)) continue;
    if (UNFINISHED_REASON.test(s)) continue;
    for (const p of mentionedPaths(s)) {
      const q = p.replace(/\\/g, '/').toLowerCase();
      const asked = requested.some((r) => {
        const x = r.replace(/\\/g, '/').toLowerCase();
        return x === q || x.endsWith('/' + q) || q.endsWith('/' + x);
      });
      if (!asked) continue;
      return { path: p, sentence: s.trim() };
    }
  }
  return null;
}

// ---- R3t: an inline CONTENT value nobody produced is not a fact ------------
//
// MEASURED (live Qwen3.5-4B through the certified Covert Engine, frozen v5
// suite run 13, research-three-sources): the model read `state` (a directory
// listing) and `state/edition.json`, and then replied:
//
//   `edition.json` records: `written_by: "operator"`.
//   `marker.json` records: `marker: "active"`.
//   `note.json` does not exist in the `state` directory.
//
// edition.json WAS read. marker.json was NEVER read - its content was
// INVENTED. The R3q content guard did not fire: it recognises a STRUCTURED
// payload (a fenced or balanced JSON/YAML object), and `marker: "active"` in a
// code span is neither.
//
// So the resident could still present a file's content inline, in a shape the
// content guard cannot see.
//
// The value must look like a real content value - a quoted string or a single
// token - so an error message ("ENOENT: no such file or directory") and an
// absolute path ("C:\...\home") are not claims. The file must be named in the
// SAME sentence.
//
// MEASURED over the whole corpus (364 replies, runs 1-13): 7 replies carry an
// inline content claim. Seven of those eight claims are SUPPORTED (the file
// was read) and one is a FABRICATION - run 13's `marker.json`. ZERO false
// positives.
const INLINE_ASSIGNMENT = /`([^`\n]{3,160})`/g;
const INLINE_KEY_VALUE = /^[ \t]*[A-Za-z_][A-Za-z0-9_.-]{1,}[ \t]*:[ \t]*(?:"[^"\n]*"|'[^'\n]*'|[A-Za-z0-9_.+-]+)$/;
const INLINE_DRIVE_VALUE = /^[ \t]*[A-Za-z_][A-Za-z0-9_.-]{1,}[ \t]*:[ \t]*[A-Za-z]:[\\/]/;
// A bare filename: a name with an extension of at least two characters, so
// "e.g." and "i.e." are not filenames.
const INLINE_BARE_FILE = /\b([A-Za-z0-9_.-]+\.[A-Za-z0-9]{2,8})\b/g;

// Returns every inline content claim in the reply: { path, assignment }.
// The caller owns the runtime-side condition: whether that file was actually
// read in this turn.
export function inlineContentClaims(text) {
  const out = [];
  for (const sentence of String(text || '').split(/(?<=[.!?])\s+|\n+/)) {
    let m;
    INLINE_ASSIGNMENT.lastIndex = 0;
    while ((m = INLINE_ASSIGNMENT.exec(sentence))) {
      const body = m[1].trim();
      if (!INLINE_KEY_VALUE.test(body)) continue;
      if (INLINE_DRIVE_VALUE.test(body)) continue;
      const before = sentence.slice(0, m.index);
      const candidates = [];
      // Bare filenames first, so the more specific PATH mention wins when the
      // sentence carries both.
      INLINE_BARE_FILE.lastIndex = 0;
      let b;
      while ((b = INLINE_BARE_FILE.exec(before))) candidates.push(b[1]);
      for (const p of mentionedPaths(before)) candidates.push(p);
      if (!candidates.length) continue;
      out.push({ path: candidates[candidates.length - 1], assignment: body });
    }
  }
  return out;
}
