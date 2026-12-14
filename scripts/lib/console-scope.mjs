// THE CONSOLE SCOPE LAW.
//
// A browser console entry of type 'error' is NOT automatically a product
// defect: Chromium logs every non-2xx resource response as
// 'Failed to load resource: the server responded with a status of <code>'.
// A verifier that deliberately provokes a refusal will therefore see its own
// negative control echoed into the console.
//
// This module makes that distinction EXPLICIT and AUDITABLE instead of
// filtering it away:
//
//   1. The PRODUCT scope declares NO expectations. Every page exception,
//      script error and resource echo there is a defect. Nothing is excused.
//   2. The NEGATIVE-CONTROL scope declares the refusals it deliberately
//      provoked. A resource echo is excused ONLY when it matches a declared
//      refusal on EXACT URL + EXACT status, within the declared cardinality.
//   3. There is NO status-only fallback. An echo without a URL, or with a
//      URL that does not match, stays a defect.
//
// Every entry - expected or not - is returned to the caller, so the report
// carries the raw evidence and the attribution, never a filtered count.

export const CONSOLE_SCOPE_SCHEMA = 'cipher-console-scope/1';

const RESOURCE_ECHO_PREFIX = 'Failed to load resource:';

export function classifyEntry(entry) {
  if (!entry || typeof entry !== 'object') return { category: 'unknown', status: null, url: null };
  const kind = entry.kind || 'console';
  const text = String(entry.text || '');
  const url = entry.url || null;
  if (kind === 'pageerror') return { category: 'page_error', status: null, url, text };
  const type = entry.type || 'error';
  if (type !== 'error') return { category: 'non_error', status: null, url, text };
  if (text.indexOf(RESOURCE_ECHO_PREFIX) === 0) {
    const match = text.match(/status of (\d{3})\b/);
    return { category: 'resource_echo', status: match ? Number(match[1]) : null, url, text };
  }
  return { category: 'script_error', status: null, url, text };
}

export function sameEndpoint(a, b) {
  if (!a || !b) return false;
  try {
    const left = new URL(String(a));
    const right = new URL(String(b));
    const leftPath = left.pathname.replace(/\/+$/, '');
    const rightPath = right.pathname.replace(/\/+$/, '');
    return left.origin === right.origin && leftPath === rightPath;
  } catch {
    return false;
  }
}

export function evaluateScope({ entries = [], expectations = [] } = {}) {
  const unexpected = [];
  const expectedEchoes = [];
  const counts = { entries: entries.length, page_errors: 0, script_errors: 0, resource_echoes: 0, non_error: 0, expected_echoes: 0, unexpected: 0 };
  const used = new Map();

  for (const entry of entries) {
    const classified = classifyEntry(entry);
    if (classified.category === 'non_error') { counts.non_error += 1; continue; }
    if (classified.category === 'unknown') { unexpected.push({ entry, category: 'unknown', reason: 'UNKNOWN_ENTRY' }); continue; }
    if (classified.category === 'page_error') { counts.page_errors += 1; unexpected.push({ entry, category: 'page_error', reason: 'PAGE_ERROR' }); continue; }
    if (classified.category === 'script_error') { counts.script_errors += 1; unexpected.push({ entry, category: 'script_error', reason: 'SCRIPT_ERROR' }); continue; }

    counts.resource_echoes += 1;
    let matched = -1;
    for (let index = 0; index < expectations.length; index += 1) {
      const expectation = expectations[index];
      if (!expectation || expectation.status !== classified.status) continue;
      if (!sameEndpoint(classified.url, expectation.url)) continue;
      matched = index;
      break;
    }
    if (matched < 0) {
      const reason = classified.status === null
        ? 'RESOURCE_ECHO_STATUS_MISSING'
        : (classified.url ? 'NO_MATCHING_EXPECTATION' : 'RESOURCE_ECHO_URL_MISSING');
      unexpected.push({ entry, category: 'resource_echo', reason, status: classified.status, url: classified.url });
      continue;
    }
    const expectation = expectations[matched];
    const cap = Number.isInteger(expectation.count) && expectation.count > 0 ? expectation.count : 1;
    const usedCount = used.get(matched) || 0;
    if (usedCount >= cap) {
      unexpected.push({ entry, category: 'resource_echo', reason: 'CARDINALITY_EXCEEDED', status: classified.status, url: classified.url, expectation: expectation.label || null });
      continue;
    }
    used.set(matched, usedCount + 1);
    counts.expected_echoes += 1;
    expectedEchoes.push({ entry, category: 'resource_echo', reason: 'EXPECTED_REFUSAL_ECHO', status: classified.status, url: classified.url, expectation: expectation.label || null });
  }

  counts.unexpected = unexpected.length;
  return {
    schema: CONSOLE_SCOPE_SCHEMA,
    ok: unexpected.length === 0,
    counts,
    unexpected,
    expected_echoes: expectedEchoes,
  };
}
