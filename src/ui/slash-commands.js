const WORKFLOWS = Object.freeze({
  plan: {
    description: 'Create or revise a project plan',
    prompt: (input) => `Help me turn this goal into a practical, phased plan. Preserve approved decisions, identify dependencies and verification gates, and ask only questions that materially affect the plan. Do not claim implementation has happened.\n\nGoal: ${input || '(use the current conversation and project context)'}`,
  },
  review: {
    description: 'Review a project or change without modifying it',
    prompt: (input) => `Review the requested scope using available project evidence. Inspect before making claims. Report prioritized findings with file/evidence references; do not modify files.\n\nScope: ${input || '(the active project or current change)'}`,
  },
  test: {
    description: 'Select and run relevant tests through existing authority',
    prompt: (input) => `Inspect the project instructions and current change, select the relevant test command, and run it only through the existing authorized workflow. Report the exact command, exit code, totals, and failures. Do not say it passed unless the run proves that.\n\nTarget: ${input || '(the active project or current change)'}`,
  },
  explain: {
    description: 'Explain code, an error, or a technical concept',
    prompt: (input) => `Explain this clearly and technically. Inspect available evidence when the question refers to local code or a local error; separate facts from hypotheses.\n\nQuestion: ${input}`,
  },
});

export const SLASH_HELP = [
  'Cipher commands:',
  '/mode developer — emphasize software engineering and project work',
  '/mode personal — emphasize everyday assistant work',
  '/delegate <planner|reviewer|debug> <task> — stage a bounded local helper task for your review',
  '/plan <goal> — build a phased, evidence-aware plan',
  '/review [scope] — inspect and report without editing',
  '/test [change] — select and run tests through normal Authority',
  '/explain <question> — explain code, errors, or concepts',
  '',
  'Workflow commands still use Cipher’s normal model, tools, Authority, and approvals; they do not guarantee an action runs.',
].join('\n');

export function parseSlashCommand(value) {
  const raw = String(value || '').trim();
  if (!raw.startsWith('/')) return { kind: 'message', message: raw };

  const match = raw.match(/^\/([a-z][a-z0-9-]*)(?:\s+([\s\S]*))?$/i);
  if (!match) return { kind: 'invalid', message: 'Use /help to see available commands.' };
  const name = match[1].toLowerCase();
  const argument = String(match[2] || '').trim();

  if (name === 'help') return argument
    ? { kind: 'invalid', message: 'Use /help without arguments.' }
    : { kind: 'help', message: SLASH_HELP };

  if (name === 'mode') {
    if (!['developer', 'personal'].includes(argument.toLowerCase())) {
      return { kind: 'invalid', message: 'Use /mode developer or /mode personal.' };
    }
    return { kind: 'mode', mode: argument.toLowerCase() };
  }

  if (name === 'delegate') {
    const match = argument.match(/^(planner|plan|reviewer|review|debug|diagnose)\s+([\s\S]+)$/i);
    if (!match) {
      return { kind: 'invalid', message: 'Use /delegate planner <task>, /delegate reviewer <task>, or /delegate debug <task>.' };
    }
    const role = ({
      planner: 'cipher-local-planner',
      plan: 'cipher-local-planner',
      reviewer: 'cipher-local-reviewer',
      review: 'cipher-local-reviewer',
      debug: 'cipher-local-debug-analyst',
      diagnose: 'cipher-local-debug-analyst',
    })[match[1].toLowerCase()];
    return { kind: 'delegate', role, objective: match[2].trim() };
  }

  const workflow = WORKFLOWS[name];
  if (!workflow) return { kind: 'invalid', message: `Unknown command /${name}. Use /help.` };
  if (name === 'explain' && !argument) {
    return { kind: 'invalid', message: 'Add a question after /explain.' };
  }
  return {
    kind: 'workflow',
    name,
    message: workflow.prompt(argument),
    developerModeRequired: true,
  };
}
