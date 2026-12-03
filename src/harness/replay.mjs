import { sha256Json } from './evidence.mjs';

export const REPLAY_SCHEMA = 'cipher-harness-replay/1';

// REPLAY RE-EXECUTES THE RECORDED TOOL CALLS AND NEVER THE MODEL.
// It is a determinism check on the harness, not a model evaluation.
export async function replayRun(run, { invoke } = {}) {
  if (!run || !Array.isArray(run.calls)) {
    return { ok: false, schema: REPLAY_SCHEMA, error: 'REPLAY_INPUT_INVALID', model_calls: 0, calls: [], mismatches: [], sequence: [] };
  }
  const calls = [];
  const mismatches = [];
  for (const recorded of run.calls) {
    let outcome;
    try {
      outcome = await invoke({ tool_id: recorded.tool_id, args: recorded.args, replay: true, recorded });
    } catch (err) {
      outcome = { ok: false, error: String(err && err.message ? err.message : err) };
  }
    const ok = !!(outcome && outcome.ok !== false);
    const result = ok ? (outcome.result !== undefined ? outcome.result : outcome) : null;
    const resultSha = result === null ? null : sha256Json(result);
    const matched = ok === recorded.ok && (recorded.result_sha256 === null || resultSha === null || recorded.result_sha256 === resultSha);
    if (!matched) {
      mismatches.push({
        seq: recorded.seq,
        tool_id: recorded.tool_id,
        recorded_ok: recorded.ok,
        replay_ok: ok,
        recorded_result_sha256: recorded.result_sha256 || null,
        replay_result_sha256: resultSha,
      });
    }
    calls.push({ seq: recorded.seq, tool_id: recorded.tool_id, args: recorded.args, ok, result_sha256: resultSha, matched });
  }
  const recordedSequence = run.calls.map((c) => c.tool_id);
  const sequence = calls.map((c) => c.tool_id);
  const sequenceReproduced = recordedSequence.length === sequence.length && recordedSequence.every((id, i) => id === sequence[i]);
  const resultStable = mismatches.length === 0;
  return {
    ok: sequenceReproduced && resultStable,
    sequence_reproduced: sequenceReproduced,
    result_stable: resultStable,
    schema: REPLAY_SCHEMA,
    run_id: run.run_id || null,
    mission_id: run.mission_id || null,
    model_calls: 0,
    calls,
    mismatches,
    sequence: calls.map((c) => c.tool_id),
  };
}
