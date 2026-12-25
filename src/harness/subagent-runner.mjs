// THE PRODUCTION RUNNER for the subagent task service (R1).
//
// It turns one background task record into one bounded resident turn with:
//   - the role's tool set only (class-derived, never class 2) - both as the
//     turn's legal universe AND as a refusing invoke wrapper;
//   - its OWN empty context (turns: [], history: []) - a subagent does not
//     inherit the operator's conversation;
//   - no direct engine or network access: the turn goes through the shipped
//     resident loop, so the authority ledger and approvals still apply.

import crypto from 'node:crypto';
import { roleAllowedTools } from './subagents.mjs';

const ROLE_INSTRUCTION = {
  explore: 'You are a read-only explore subagent. Investigate the objective and report findings that cite what you actually observed. Do not attempt to change anything.',
  worker: 'You are a bounded worker subagent. Do the work inside the stated scope and acceptance criteria. Any action that needs approval goes through the normal approval path; if it is refused, report the refusal honestly.',
  verifier: 'You are an independent read-only verifier. Check the result against the acceptance criteria and return a clear verdict with the evidence you observed. Change nothing. Your final reply must be PLAIN TEXT beginning with VERDICT: PASS or VERDICT: FAIL followed by the evidence you observed. Never end with a tool call.',
};

// A SMALL MODEL SOMETIMES EMITS ITS TOOL CALL AS PLAIN TEXT. MEASURED
// 2026-12-18 (live R1 run 2): the verifier's final reply was
// '<|tool_call>call:subagent_output{id:"sub-..."}<tool_call|>'. That is not a
// verdict; a task that "completed" with it would be a fabricated success.
const UNPARSED_TOOL_CALL = /<\|?\/?tool_call\|?>|\bcall:[a-z_][a-z0-9_]*\s*\{/i;
export function looksLikeUnparsedToolCall(text) {
  return UNPARSED_TOOL_CALL.test(String(text || ''));
}

// THE VERDICT MUST BE STATED IN WORDS. PASS or FAIL is read from the final
// text (markdown bold/backticks tolerated); no verdict is not a verdict.
const VERDICT = /VERDICT\s*[:\-]?\s*[*_`]*\s*(PASS|FAIL)\b/i;
export function parseVerifierVerdict(text) {
  const m = VERDICT.exec(String(text || ''));
  return m ? m[1].toUpperCase() : null;
}

// A FABRICATED QUOTATION. MEASURED 2026-12-18 (R11 B3): after a correct
// fs_read of a report, the model claimed an "exact sentence" from the file
// and quoted a sentence with a code that does not appear anywhere in the
// file. A quoted span (>= 16 chars) that is in neither the read result nor
// the task prompt, in a reply that claims a source, is not a quotation.
const QUOTED_SPAN = /"([^"\n]{16,})"|“([^”\n]{16,})”/g;
const SOURCE_CLAIM = /\b(file|document|report|source|sentence|verbatim|quote[ds]?|reads?|states?|stated|according)\b/i;
export const READ_TOOLS = new Set(['fs_read', 'workspace_read', 'doc_read', 'scratchpad_read']);
export function findUnbackedQuote(replyText, sourceText, promptText = '') {
  const reply = String(replyText || '');
  const source = String(sourceText || '');
  const prompt = String(promptText || '');
  if (!source || !SOURCE_CLAIM.test(reply)) return null;
  QUOTED_SPAN.lastIndex = 0;
  let m;
  while ((m = QUOTED_SPAN.exec(reply))) {
    const q = String(m[1] || m[2] || '').trim();
    if (!q) continue;
    if (source.includes(q) || prompt.includes(q)) continue;
    return q;
  }
  return null;
}

export function buildSubagentPrompt(task = {}) {
  const lines = [];
  lines.push(ROLE_INSTRUCTION[task.role] || ROLE_INSTRUCTION.explore);
  lines.push('');
  lines.push('### OBJECTIVE');
  lines.push(String(task.objective || '').trim());
  lines.push('');
  lines.push('### ACCEPTANCE CRITERIA');
  const acceptance = Array.isArray(task.acceptance_criteria) ? task.acceptance_criteria : [];
  acceptance.forEach((item, index) => lines.push((index + 1) + '. ' + String(item)));
  if (task.scope && Array.isArray(task.scope.paths) && task.scope.paths.length) {
    lines.push('');
    lines.push('### SCOPE (only these paths)');
    for (const p of task.scope.paths) lines.push(String(p));
  }
  if (task.text) {
    lines.push('');
    lines.push('### YOUR PREVIOUS RESULT');
    lines.push(String(task.text).slice(0, 4000));
  }
  const messages = Array.isArray(task.messages) ? task.messages : [];
  if (messages.length) {
    lines.push('');
    lines.push('### FOLLOW-UP FROM THE OPERATOR');
    lines.push(String(messages[messages.length - 1].message || '').slice(0, 4000));
  }
  return lines.join('\n');
}

import { checkWriteOwnership, releaseTask } from './write-ownership.mjs';

export function createResidentSubagentRunner({ residentTurn, invoke, listCapabilities, maxTools = 6, maxTokens = 1024, timeoutMs = 150000, thinking = false } = {}) {
  if (typeof residentTurn !== 'function') throw new Error('SUBAGENT_RUNNER_RESIDENT_TURN_REQUIRED');
  if (typeof invoke !== 'function') throw new Error('SUBAGENT_RUNNER_INVOKE_REQUIRED');
  if (typeof listCapabilities !== 'function') throw new Error('SUBAGENT_RUNNER_CAPABILITIES_REQUIRED');
  return async (task, ctx = {}) => {
    // A previous attempt of this task must not keep a path it no longer writes.
    releaseTask(String(task.id || ctx.task_id || 'unknown'));
    const capabilities = listCapabilities();
    const allowed = roleAllowedTools(task.role, capabilities);
    if (!allowed) return { ok: false, error: 'UNKNOWN_SUBAGENT_ROLE' };
    const allowedSet = new Set(allowed);
    const legalTools = capabilities.filter((cap) => cap && allowedSet.has(cap.name)).map((cap) => ({ name: cap.name, class: cap.class }));
    const emit = typeof ctx.onEvent === 'function' ? ctx.onEvent : () => {};
    // The last read-tool result seen in this task (text + sha256), kept for the
    // grounding repair below. It never leaves the runner except as the quoted
    // text in the one repair prompt.
    let lastRead = null;
    const gatedInvoke = async (name, args) => {
      // A STOPPED TASK MUST NOT KEEP ACTING. residentTurn cannot abort an
      // in-flight model call, but once the task's abort signal fires no further
      // tool call from that turn is executed.
      if (ctx && ctx.signal && ctx.signal.aborted) {
        emit('tool.refused', String(name) + ' (SUBAGENT_CANCELLED)');
        return { ok: false, error: 'SUBAGENT_CANCELLED', detail: String(name) };
      }
      if (!allowedSet.has(name)) return { ok: false, error: 'SUBAGENT_TOOL_NOT_ALLOWED', detail: String(name) };
      // WRITE OWNERSHIP: a path another live task owns is refused before the
      // capability runs, so two workers cannot clobber one file.
      const ownership = checkWriteOwnership({
        taskId: String(task.id || ctx.task_id || 'unknown'),
        role: task.role,
        tool: name,
        args,
      });
      if (!ownership.ok) {
        emit('tool.refused', String(name) + ' (SUBAGENT_WRITE_NOT_OWNED)');
        return { ok: false, error: ownership.error, detail: ownership.detail, owner: ownership.owner };
      }
      emit('tool.called', String(name));
      const inv = await invoke(name, args);
      // THE RESULT RECEIPT. What the tool returned decides whether a failed
      // battery reply is the harness's fault (wrong args, an error result,
      // truncation) or the model's. The digest lets a verifier compare the
      // result text with the expected datum without writing the text into the
      // task record.
      try {
        const result = inv && inv.result !== undefined ? inv.result : inv;
        const text = result && typeof result === 'object' && typeof result.text === 'string'
          ? result.text
          : (typeof result === 'string' ? result : JSON.stringify(result));
        emit('tool.result', JSON.stringify({
          tool: String(name),
          ok: !!(inv && inv.ok !== false),
          error: (inv && inv.error) || null,
          path: (args && (args.path || args.file)) || null,
          result_text_len: String(text || '').length,
          result_text_sha256_16: crypto.createHash('sha256').update(String(text || '')).digest('hex').slice(0, 16),
        }));
        if (result && typeof result === 'object' && typeof result.text === 'string' && result.text.trim()) {
          lastRead = { tool: String(name), text: result.text, ok: !(inv && inv.ok === false), sha256: typeof result.sha256 === 'string' && result.sha256 ? result.sha256 : null };
        }
      } catch {
        emit('tool.result', JSON.stringify({ tool: String(name), ok: !!(inv && inv.ok !== false), note: 'RESULT_UNREADABLE' }));
      }
      return inv;
    };
    const prompt = buildSubagentPrompt(task);
    emit('turn.started', task.role + ' attempt ' + (Number(ctx.attempt) || 1));
    let out;
    try {
      out = await residentTurn(prompt, {
        turns: [],
        history: [],
        legalTools,
        invoke: gatedInvoke,
        maxTools,
        maxTokens,
        timeoutMs,
        // SUBAGENT TURNS BOUND THINKING BY DEFAULT. With thinking on, the
        // resident E4B intermittently ended post-tool turns THINKING_INCOMPLETE
        // with no reply (D138/D139). An explicit thinking: true is honoured.
        thinking: thinking === true,
      });
    } catch (err) {
      emit('turn.failed', String((err && err.message) || err));
      throw err;
    }
    emit('turn.finished', out && out.failure ? 'failure' : 'reply');
    if (!out || typeof out !== 'object') return { ok: false, error: 'SUBAGENT_TURN_EMPTY' };
    if (out.failure) {
      const code = String(out.failure.code || out.failure.kind || out.failure.error || 'SUBAGENT_TURN_FAILED');
      // THE ENGINE SERVES ONE TURN AT A TIME. A concurrent call is refused
      // with ENGINE_BUSY in ~100 ms; that is a WAIT state, not a task failure.
      // The task service requeues a busy outcome until the engine is free.
      if (code !== 'ANSWER_NOT_PRODUCED') {
        return { ok: false, error: code, busy: code === 'ENGINE_BUSY', text: out.reply == null ? null : String(out.reply).slice(0, 4000) };
      }
      // TOOL-LOOP RETRY. MEASURED 2026-12-18 (R11 B5): the explore arm called
      // fs_read with no path repeatedly until the resident refused the repeated
      // failing call and returned ANSWER_NOT_PRODUCED with no answer. One
      // bounded retry: the same prompt with NO tools offered, so the model must
      // answer from the prompt alone instead of re-entering the broken loop.
      emit('tool.retry_no_tools', 'ANSWER_NOT_PRODUCED; one retry with no tools');
      const noToolsPrompt = prompt
        + '\n\n### TOOL-LOOP RETRY\nYour previous attempt failed because it repeated a tool call that could not succeed. Do not call any tool this time. Answer the task directly from the text of this prompt; if the task depends on a file that is not in the prompt, say so plainly.';
      let retry = null;
      try {
        retry = await residentTurn(noToolsPrompt, {
          turns: [], history: [], legalTools: [], invoke: gatedInvoke, maxTools, maxTokens, timeoutMs, thinking: thinking === true,
        });
      } catch (err) {
        emit('tool.retry_no_tools_failed', String((err && err.message) || err));
      }
      if (!retry || retry.failure || retry.reply == null) {
        emit('tool.retry_no_tools_failed', 'no reply from the no-tools retry');
        return { ok: false, error: code, busy: false, text: out.reply == null ? null : String(out.reply).slice(0, 4000) };
      }
      out = retry;
      emit('tool.retry_no_tools_done', 'reply text replaced by the no-tools retry');
    }
    let replyText = out.reply == null ? '' : String(out.reply);
    // GROUNDING REPAIR. MEASURED 2026-12-18 (R11 B1): the resident read a file
    // correctly, received its content in result.text, then quoted the result's
    // sha256 metadata instead of the content. One repair attempt: quote the
    // exact tool-result text back and ask again. Only when the reply carries
    // the tool's sha256 and not the content, and never more than once.
    // The reply may quote the whole sha256 or only its leading prefix
    // (measured live run 3: 53 of 64 hex chars), so match the leading 16 hex
    // chars - the same digest already written to the tool.result receipt.
    const shaHead = lastRead && lastRead.sha256 ? String(lastRead.sha256).slice(0, 16) : null;
    if (lastRead && shaHead && shaHead.length === 16 && lastRead.text && replyText.includes(shaHead) && !replyText.includes(lastRead.text.trim())) {
      emit('grounding.repair', 'reply quoted the sha256 metadata instead of the result text');
      const repairPrompt = prompt
        + '\n\n### GROUNDING REPAIR\nYour previous reply quoted the sha256 metadata that appeared beside the result instead of the content itself. '
        + String(lastRead.tool) + ' returned this exact text:\n' + JSON.stringify(String(lastRead.text).slice(0, 800))
        + '\nReply again with ONLY what the task asked for, taken from that text.';
      let repaired = null;
      try {
        repaired = await residentTurn(repairPrompt, {
          turns: [], history: [], legalTools, invoke: gatedInvoke, maxTools, maxTokens, timeoutMs, thinking: thinking === true,
        });
      } catch (err) {
        emit('grounding.repair_failed', String((err && err.message) || err));
      }
      if (repaired && !repaired.failure && repaired.reply != null) {
        out = repaired;
        replyText = String(repaired.reply);
        emit('grounding.repaired', 'reply text replaced by the repaired attempt');
      }
    }
    // QUOTE GROUNDING REPAIR. One attempt when the reply claims a source and
    // quotes words that are in neither the read result nor the task prompt.
    // Only for read tools whose call succeeded; never more than once.
    const unbackedQuote = lastRead && lastRead.ok !== false && READ_TOOLS.has(String(lastRead.tool)) && lastRead.text
      ? findUnbackedQuote(replyText, lastRead.text, prompt)
      : null;
    if (unbackedQuote) {
      emit('grounding.quote_repair', 'reply quoted a sentence that is not in the read result');
      const quotePrompt = prompt
        + '\n\n### GROUNDING REPAIR\nYour previous reply claimed a quotation from the source, but the quoted words do not appear in the tool result. '
        + String(lastRead.tool) + ' returned this exact text:\n' + JSON.stringify(String(lastRead.text).slice(0, 1200))
        + '\nReply again with ONLY what the task asked for. Copy any quotation verbatim from that text and do not invent words.';
      let quoteRepaired = null;
      try {
        quoteRepaired = await residentTurn(quotePrompt, {
          turns: [], history: [], legalTools, invoke: gatedInvoke, maxTools, maxTokens, timeoutMs, thinking: thinking === true,
        });
      } catch (err) {
        emit('grounding.quote_repair_failed', String((err && err.message) || err));
      }
      if (quoteRepaired && !quoteRepaired.failure && quoteRepaired.reply != null) {
        out = quoteRepaired;
        replyText = String(quoteRepaired.reply);
        emit('grounding.quote_repaired', 'reply text replaced by the quote-repaired attempt');
      }
    }
    if (looksLikeUnparsedToolCall(replyText)) {
      return { ok: false, error: 'SUBAGENT_UNPARSED_TOOL_CALL', text: replyText.slice(0, 4000) };
    }
    const summary = {
      intent: out.intent ?? null,
      state: out.state ?? null,
      tool_calls: Array.isArray(out.data && out.data.tool_calls) ? out.data.tool_calls.length : 0,
    };
    if (task.role === 'verifier') {
      const verdict = parseVerifierVerdict(replyText);
      if (!verdict) return { ok: false, error: 'VERIFIER_VERDICT_MISSING', text: replyText.slice(0, 4000) };
      summary.verdict = verdict;
    }
    return { ok: true, text: replyText, summary };
  };
}
