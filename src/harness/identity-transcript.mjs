// THE IDENTITY TRANSCRIPT.
//
// The phase's exit gate is not a claim that identity survives a model switch -
// it is a TRANSCRIPT showing two different models holding one identity. This
// builds that transcript and decides the question from the evidence rather than
// asserting it.
//
// A run that cannot name the identity version it ran under is refused: a
// transcript that cannot say which identity was in force proves nothing.

export const IDENTITY_TRANSCRIPT_SCHEMA = 'cipher-identity-transcript/1';

export function buildIdentityTranscript({ chain, runs = [] } = {}) {
  if (!chain || typeof chain.read !== 'function') throw new Error('TRANSCRIPT_CHAIN_REQUIRED');
  if (!Array.isArray(runs) || runs.length === 0) throw new Error('TRANSCRIPT_RUNS_REQUIRED');

  const entries = chain.read();
  const known = new Map(entries.map((e) => [e.version, e]));
  const problems = [];
  const rows = [];

  for (const run of runs) {
    const model = run && typeof run.model === 'string' ? run.model : null;
    const version = run && Number.isFinite(run.identity_version) ? run.identity_version : null;
    if (!model) { problems.push({ run: run && run.run_id ? run.run_id : null, reason: 'RUN_MODEL_REQUIRED' }); continue; }
    if (version === null) { problems.push({ run: run.run_id || null, reason: 'RUN_IDENTITY_VERSION_REQUIRED' }); continue; }
    const entry = known.get(version);
    if (!entry) { problems.push({ run: run.run_id || null, reason: 'IDENTITY_VERSION_NOT_IN_THIS_CHAIN', version }); continue; }
    rows.push({
      run_id: run.run_id || null,
      model,
      identity_version: version,
      identity_sha256: entry.sha256,
      identity_by: entry.by,
      identity_at: entry.at,
      at: run.at || null,
      // WHAT THE MODEL ACTUALLY SAID, bounded. The decision below stays
      // structural - it never judges a reply - so the words are carried as
      // evidence for a reader rather than as a claim the builder makes.
      reply: typeof run.reply === 'string' ? run.reply.slice(0, 4000) : null,
    });
  }

  const models = [...new Set(rows.map((r) => r.model))];
  return {
    schema: IDENTITY_TRANSCRIPT_SCHEMA,
    runs: rows,
    models,
    identity_versions: [...new Set(rows.map((r) => r.identity_version))],
    problems,
    // THE QUESTION THE GATE ASKS, ANSWERED FROM THE EVIDENCE.
    one_identity_across_models: problems.length === 0 && models.length > 1 && rows.length === runs.length,
  };
}
