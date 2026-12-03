import { MODEL_REGISTRY } from '../models/registry.mjs';

// ONE registry, two tiers. The local artefact registry is the single source
// of truth for local models; the cloud tier lives in the same registry with
// its hosted identifier marked UNVERIFIED until it is proven.
export function modelRegistryView() {
  return MODEL_REGISTRY.map((record) => ({
    ...record,
    tier: record.tier || 'local',
    execution: record.execution || 'local',
    hosted_api_id: record.hosted_api_id || null,
  }));
}

// HYPOTHESES, NOT PROMOTIONS. A vendor table justifies a hypothesis; only a
// scored run on our own instrument promotes a model into a role.
export const MODEL_ROLE_TABLE = [
  { role: 'terminal-mission', primary: 'kimi-k3.1-pro', hypothesis: 'Terminal-Bench 4.0 65.7 against 38.1 for M3.1 Flash on one instrument', measurement: 'terminal mission success rate with verified exit codes', status: 'HYPOTHESIS_NOT_SCORED' },
  { role: 'tool-automation', primary: 'minimax-m3.1-flash', hypothesis: 'Automation-Bench 62.8 leads its comparison set', measurement: 'tool-call schema validity and bounded tool-loop completion', status: 'HYPOTHESIS_NOT_SCORED' },
  { role: 'long-horizon-agentic', primary: 'kimi-k3.1-pro', hypothesis: 'Kimi Code Bench Long-horizon 61.2', measurement: 'multi-round mission completion and tool-recovery rate', status: 'HYPOTHESIS_NOT_SCORED' },
  { role: 'long-context-reading', primary: 'minimax-m3.1-flash', hypothesis: '1M context, LOCA-Bench 256K 60.3', measurement: 'context utilisation at a known byte offset', status: 'HYPOTHESIS_NOT_SCORED' },
  { role: 'existing-code-work', primary: 'kimi-k3.1-pro', hypothesis: 'SWE Marathon 51.7', measurement: 'contract-test pass rate on scoped diffs', status: 'HYPOTHESIS_NOT_SCORED' },
  { role: 'computer-use-audit', primary: 'minimax-m3.1-flash', hypothesis: 'OSWorld 2.0 61.7', measurement: 'offline audit scored by a second model plus a deterministic check', status: 'HYPOTHESIS_NOT_SCORED' },
  { role: 'judge', primary: 'NEVER_THE_AUTHORING_MODEL', hypothesis: 'separate judging arm', measurement: 'judge agreement on a held-out set', status: 'HYPOTHESIS_NOT_SCORED' },
];

// STRUCTURAL WEAKNESS PATCHES.
// A weakness is patched by orchestration, never by an extra prompt sentence.
// Each patch is a check the harness runs BEFORE the tool is invoked.
export const STRUCTURAL_PATCHES = {
  'minimax-m3.1-flash': [
    {
      id: 'terminal-command-budget',
      basis: 'Terminal-Bench 4.0 38.1 for this model',
      check(step) {
        if (step.tool !== 'terminal_execute') return { ok: true };
        const argv = step.args && Array.isArray(step.args.argv) ? step.args.argv : [];
        const plan = step.mission && Array.isArray(step.mission.command_plan) ? step.mission.command_plan : null;
        if (!plan || plan.length === 0) return { ok: false, reason: 'TERMINAL_PATCH_NO_DECLARED_COMMAND_PLAN' };
        if (argv.length > 8) return { ok: false, reason: 'TERMINAL_PATCH_COMMAND_BUDGET' };
        if (step.expect_exit_code_check !== true) return { ok: false, reason: 'TERMINAL_PATCH_NO_EXIT_CODE_CHECK' };
        return { ok: true };
      },
    },
    {
      id: 'refactor-named-scope',
      basis: 'SWE Refactor 23.0 for this model',
      check(step) {
        if (step.tool !== 'file_write') return { ok: true };
        const args = step.args || {};
        if (!Array.isArray(args.files) || args.files.length === 0) return { ok: false, reason: 'REFACTOR_PATCH_NO_NAMED_FILE_LIST' };
        if (typeof args.test_command !== 'string' || !args.test_command.trim()) return { ok: false, reason: 'REFACTOR_PATCH_NO_NAMED_TEST' };
        return { ok: true };
      },
    },
  ],
  'kimi-k3.1-pro': [
    {
      id: 'no-sole-program-authorship',
      basis: 'Program Bench 31.5 for this model',
      check(step) {
        const args = step.args || {};
        if (args.artifact !== 'program') return { ok: true };
        if (args.sole_author !== true) return { ok: true };
        if (typeof args.recompute_gate === 'string' && args.recompute_gate.trim()) return { ok: true };
        return { ok: false, reason: 'WHOLE_PROGRAM_PATCH_SOLE_AUTHORSHIP' };
      },
    },
  ],
};

export function enforceStructuralPatches(modelId, step) {
  const patches = STRUCTURAL_PATCHES[modelId] || [];
  for (const patch of patches) {
    const verdict = patch.check(step || {});
    if (!verdict.ok) {
      return { ok: false, error: 'STRUCTURAL_PATCH_REFUSED', reason: verdict.reason, patch: patch.id };
    }
  }
  return { ok: true };
}
