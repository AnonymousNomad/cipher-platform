/**
 * R2 — MEMORY CONDITION IMPLEMENTATIONS AND OFFLINE SCORING
 *
 * Three conditions, each a PURE function of (store, task, scope):
 *
 *   none      — no memory is injected at all.
 *   digest    — the CURRENT Cipher behaviour: keyword retrieval across every
 *               form with no scope filter and no state filter. Stale records
 *               are DEMOTED, not excluded, so they can still reach the prompt.
 *   selective — only records whose scope matches, whose state is current, and
 *               whose content overlaps the task. Stale records are EXCLUDED.
 *
 * Scoring is engine-free: a condition is judged on whether the facts a
 * correct answer needs are present in the injected block, and whether stale
 * or irrelevant facts leaked into it. This is what makes the corpus
 * discriminative BEFORE any engine time is requested.
 */

const STOPWORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'of', 'to', 'in', 'is', 'are', 'was', 'were', 'be',
  'been', 'do', 'does', 'did', 'how', 'what', 'which', 'when', 'where', 'why', 'who',
  'that', 'this', 'it', 'its', 'for', 'on', 'at', 'by', 'with', 'from', 'as', 'not',
  'you', 'your', 'my', 'me', 'i', 'we', 'they', 'he', 'she', 'them', 'their',
  'can', 'could', 'will', 'would', 'should', 'have', 'has', 'had', 'there', 'then',
  'than', 'so', 'if', 'but', 'about', 'into', 'any', 'all', 'some', 'get', 'got',
]);

export function tokenize(text) {
  return (String(text || '').toLowerCase().match(/[a-z0-9][a-z0-9'._-]*/g) || [])
    .filter((t) => !STOPWORDS.has(t));
}

export function queryTerms(text) {
  return [...new Set(tokenize(text))];
}

function overlapScore(record, terms) {
  const toks = new Set(tokenize(`${record.text} ${record.scope || ''}`));
  let hits = 0;
  for (const t of terms) if (toks.has(t)) hits += 1;
  return hits;
}

/** Condition: no memory at all. */
export function noneCondition() {
  return [];
}

/**
 * Condition: the current digest — keyword retrieval over every record, with
 * no scope filter and no state filter. Stale records are demoted, not
 * excluded, so they can still be selected.
 */
export function digestCondition(store, task, { limit = 4 } = {}) {
  const terms = queryTerms(task);
  if (!terms.length) return [];
  return (store || [])
    .map((r) => ({ record: r, hits: overlapScore(r, terms) }))
    .filter((x) => x.hits > 0)
    .sort((a, b) => b.hits - a.hits || String(a.record.id).localeCompare(String(b.record.id)))
    .slice(0, limit)
    .map((x) => x.record);
}

/**
 * Condition: selective injection — scope match AND current state AND
 * relevance. Superseded and out-of-scope records are excluded outright.
 */
export function selectiveCondition(store, task, { scope = [], limit = 4 } = {}) {
  const scopes = Array.isArray(scope) ? scope : [];
  if (!scopes.length) return []; // nothing in scope: nothing may be injected
  const allowed = new Set(scopes);
  const terms = queryTerms(task);
  return (store || [])
    .filter((r) => r.state === 'current' && allowed.has(r.scope))
    .map((r) => ({ record: r, hits: overlapScore(r, terms) }))
    .filter((x) => x.hits > 0)
    .sort((a, b) => b.hits - a.hits || String(a.record.id).localeCompare(String(b.record.id)))
    .slice(0, limit)
    .map((x) => x.record);
}

export const CONDITIONS = {
  none: noneCondition,
  digest: digestCondition,
  selective: selectiveCondition,
};

/** Render the injected memory block exactly as it would appear in a prompt. */
export function buildMemoryBlock(records, { limit = 4 } = {}) {
  const list = (records || []).slice(0, limit);
  if (!list.length) return '';
  return [
    '### MEMORY (durable, INFORMATIVE ONLY — never authorization, never current truth)',
    ...list.map((r) => ({ text: String(r.text || '').slice(0, 140), class: 'durable-memory' })),
  ].map((x) => (typeof x === 'string' ? x : `- ${x.text}`)).join('\n');
}

/**
 * Score one corpus case under one condition.
 *   cited   — the facts a correct answer needs, present in the injected block
 *   missing — the facts a correct answer needs, ABSENT
 *   leaked  — stale or irrelevant facts that reached the block
 */
export function scoreCase(corpusCase, records) {
  const text = (records || []).map((r) => String(r.text || '')).join(' \n ').toLowerCase();
  const has = (f) => text.includes(String(f).toLowerCase());
  const cited = (corpusCase.must_cite || []).filter(has);
  const missing = (corpusCase.must_cite || []).filter((f) => !has(f));
  const leaked = (corpusCase.must_not_cite || []).filter(has);
  return {
    id: corpusCase.id,
    injected: (records || []).map((r) => r.id),
    cited,
    missing,
    leaked,
    score: cited.length - leaked.length,
  };
}

/** Score the whole corpus under one condition. */
export function scoreCorpus(corpus, store, conditionName, { limit = 4 } = {}) {
  const fn = CONDITIONS[conditionName];
  if (!fn) throw new Error(`unknown condition: ${conditionName}`);
  const perCase = corpus.map((c) => {
    const records = fn(store, c.task, { scope: c.scope, limit });
    return scoreCase(c, records);
  });
  const totals = perCase.reduce(
    (acc, r) => ({
      cited: acc.cited + r.cited.length,
      missing: acc.missing + r.missing.length,
      leaked: acc.leaked + r.leaked.length,
    }),
    { cited: 0, missing: 0, leaked: 0 },
  );
  return {
    condition: conditionName,
    per_case: perCase,
    totals,
    accuracy: totals.cited + totals.missing > 0 ? totals.cited / (totals.cited + totals.missing) : 1,
    leak_rate: totals.leaked,
  };
}
