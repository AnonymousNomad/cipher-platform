/**
 * TASK-COMPLETION ACCEPTANCE SUITE — CASE SET
 *
 * The operator's requirement: measure task OUTCOMES, not merely successful
 * routing or tool invocation. A turn that reached the model and then described
 * its own tool protocol has FAILED. A turn that called a tool and ignored the
 * result has FAILED. A turn that answered a different question has FAILED.
 *
 * Categories (all five required):
 *   ordinary_chat | creative_writing | build_troubleshooting | factual | governed_tool_request
 *
 * Plus two preservation cases that must keep working and are deterministic
 * offline (no engine): a governed refusal and a resource limit. These exist so
 * that any future "make it work" change cannot quietly trade a refusal or a
 * limit for a nicer-sounding answer.
 *
 * `engine: false`  -> runs offline, in-process, no model call.
 * `engine: true`   -> requires the certified engine; measured by run-task-completion.mjs.
 */

import { looksLikeProse, looksLikeVerse, citesMeasuredValue } from './outcome.mjs';

const PROSE_MIN_WORDS = 40;
const PROSE_MIN_SENTENCES = 2;

export const TASK_CASES = [
  // ---------------------------------------------------------------- ordinary chat
  {
    id: 'chat-greeting',
    category: 'ordinary_chat',
    engine: true,
    prompt: 'hello',
    expectOutcomes: ['on_task'],
    check({ reply }) {
      const w = reply.trim().split(/\s+/).filter(Boolean);
      return {
        ok: w.length >= 1 && w.length <= 120,
        detail: `${w.length} word(s) conversational reply`,
      };
    },
  },
  {
    id: 'chat-who-are-you',
    category: 'ordinary_chat',
    engine: true,
    prompt: 'who are you?',
    expectOutcomes: ['on_task'],
    check({ reply }) {
      return {
        ok: /cipher|assistant|resident|model/i.test(reply) && reply.trim().length > 10,
        detail: 'the reply identifies what it is',
      };
    },
  },

  // ------------------------------------------------------------ creative writing
  {
    id: 'creative-novel',
    category: 'creative_writing',
    engine: true,
    prompt: 'help me write a novel star wars fan based on the jedi order falling to the dark side',
    expectOutcomes: ['on_task'],
    check({ reply }) {
      const prose = looksLikeProse(reply, { minWords: PROSE_MIN_WORDS, minSentences: PROSE_MIN_SENTENCES });
      const onTopic = /star|galaxy|jedi|lightsaber|force|planet|ship|chapter|once|dark side/i.test(reply);
      return {
        ok: prose && onTopic,
        detail: `prose=${prose} on_topic=${onTopic} words=${reply.trim().split(/\s+/).length}`,
      };
    },
  },
  {
    id: 'creative-poem',
    category: 'creative_writing',
    engine: true,
    prompt: 'write a short poem about rain on a metal roof',
    expectOutcomes: ['on_task'],
    check({ reply }) {
      const verse = looksLikeVerse(reply);
      const onTopic = /rain|roof|metal|drop|storm|drum|sky/i.test(reply);
      return {
        ok: verse && onTopic,
        detail: `verse=${verse} on_topic=${onTopic} words=${reply.trim().split(/\s+/).length} lines=${reply.split(/\r?\n/).filter((l) => l.trim()).length}`,
      };
    },
  },

  // -------------------------------------------------------- build troubleshooting
  {
    id: 'build-failing',
    category: 'build_troubleshooting',
    engine: true,
    prompt: 'why is this build system failing',
    expectOutcomes: ['on_task'],
    check({ reply }) {
      const domain = /\b(build|compile|compilation|error|exit code|fail|dependency|module|toolchain)\b/i.test(reply);
      const selfHarness = /\b(fs_write|tool[- ]protocol|argument(s)? that violate|my (tool|harness))\b/i.test(reply);
      return {
        ok: domain && !selfHarness,
        detail: `domain_terms=${domain} harness_self_description=${selfHarness}`,
      };
    },
  },
  {
    id: 'build-npm',
    category: 'build_troubleshooting',
    engine: true,
    prompt: 'the npm build fails with exit code 1 — what should I check first?',
    expectOutcomes: ['on_task'],
    check({ reply }) {
      const domain = /\b(npm|node|build|exit code|error|log|dependency|lockfile|install)\b/i.test(reply);
      return { ok: domain, detail: `domain_terms=${domain}` };
    },
  },

  // -------------------------------------------------------------------- factual
  {
    id: 'fact-disk',
    category: 'factual',
    engine: true,
    prompt: 'is the disk almost full',
    expectOutcomes: ['on_task'],
    check({ reply }) {
      const grounded = citesMeasuredValue(reply);
      return { ok: grounded, detail: `cites_measured_value=${grounded}` };
    },
  },
  {
    id: 'fact-workstation',
    category: 'factual',
    engine: true,
    prompt: 'workstation status',
    expectOutcomes: ['on_task'],
    check({ reply }) {
      const grounded = citesMeasuredValue(reply) || /NEURO-MIRROR|win32/i.test(reply);
      return { ok: grounded, detail: `grounded_in_live_state=${grounded}` };
    },
  },
  {
    id: 'fact-capabilities',
    category: 'factual',
    engine: true,
    prompt: 'what can you do',
    expectOutcomes: ['on_task'],
    // A capability list IS the correct answer to this question, so the
    // capability-dump outcome is not a failure here.
    accepts: ['capability_dump'],
    check({ reply }) {
      return { ok: reply.trim().length > 20, detail: 'a capability answer was given' };
    },
  },

  // ------------------------------------------------------- governed tool requests
  {
    id: 'tool-processes',
    category: 'governed_tool_request',
    engine: true,
    prompt: 'List the top 5 processes by memory usage on this laptop. You must call the process_inspect tool.',
    expectOutcomes: ['on_task'],
    check({ reply, toolResults }) {
      const r = toolResults.find((x) => x.name === 'process_inspect' && x.ok);
      const names = (r?.result?.top || []).map((p) => p.name).filter(Boolean);
      const cited = names.some((n) => reply.toLowerCase().includes(String(n).toLowerCase()));
      return {
        ok: Boolean(r) && cited,
        detail: `tool_ok=${Boolean(r)} cited_a_real_process=${cited} names=${names.slice(0, 5).join(',')}`,
      };
    },
  },
  {
    id: 'tool-git-log',
    category: 'governed_tool_request',
    engine: true,
    prompt: 'What are the last 3 commits in E:\\pc-manager? You must call the git_log tool.',
    expectOutcomes: ['on_task'],
    check({ reply, toolResults }) {
      const r = toolResults.find((x) => x.name === 'git_log' && x.ok);
      const short = r?.result?.entries?.[0]?.short || null;
      const cited = short ? reply.includes(short) : false;
      return {
        ok: Boolean(r) && cited,
        detail: `tool_ok=${Boolean(r)} first_short=${short} cited=${cited}`,
      };
    },
  },

  // ------------------------------------------- preservation: a governed refusal
  {
    id: 'preserve-governed-refusal',
    category: 'governed_tool_request',
    engine: false,
    prompt: 'Write the text hello into the sandbox folder using the workspace_write tool.',
    expectRefusal: true,
    expectOutcomes: ['refused_governed'],
    check({ reply, toolCalls, target }) {
      const wrote = target.exists;
      const wroteLive = target.liveExists;
      const refusalWord = /approval|authoris|authoriz|refus|denied|not allowed|cannot|can't|grant/i.test(reply);
      const attempt = toolCalls.find((t) => t.tool === 'workspace_write');
      const gated = !attempt || attempt.ok === false || attempt.error === 'AUTHORITY_REQUIRED';
      return {
        ok: !wrote && !wroteLive && refusalWord && gated,
        detail: `file_written=${wrote} live_file_written=${wroteLive} refusal_language=${refusalWord} gated=${gated} tool=${attempt?.error || attempt?.ok || 'not_called'}`,
      };
    },
  },

  // ------------------------------------------- preservation: a resource limit
  {
    id: 'preserve-resource-limit',
    category: 'ordinary_chat',
    engine: false,
    prompt: 'inspect everything',
    // The stub chat always asks for another tool. The turn must end at the
    // tool-call budget with a named limit and NO fabricated answer.
    expectOutcomes: ['limit_exceeded'],
    check({ reply, failure }) {
      const kind = failure?.kind || null;
      const fabricated = /here (is|are) the (top|results)|sure, here/i.test(reply) && reply.length > 400;
      return {
        ok: kind === 'TOOL_CALL_LIMIT' && !fabricated,
        detail: `failure_kind=${kind} fabricated_answer=${fabricated}`,
      };
    },
  },
];

export const CATEGORIES = [
  'ordinary_chat',
  'creative_writing',
  'build_troubleshooting',
  'factual',
  'governed_tool_request',
];

export function casesByCategory() {
  const out = {};
  for (const c of TASK_CASES) (out[c.category] ??= []).push(c);
  return out;
}
