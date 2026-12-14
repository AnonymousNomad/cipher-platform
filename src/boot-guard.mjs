/**
 * The boot guard: deciding whether THIS process may take the port.
 *
 * Pure and testable, because the rule it encodes is a rule about truth, not
 * about timing:
 *
 *   - The PORT is the mutex. Only one daemon can bind it, so the daemon that
 *     binds it is the daemon. The lock file is a recovery hint, never the
 *     arbiter.
 *   - A daemon that finds the port taken must NOT guess. It probes the
 *     incumbent and tells the states apart:
 *       'none'      - nothing is listening on the port
 *       'same-home' - a Cipher daemon for THIS home is serving
 *       'other'     - a different home, or not Cipher at all
 *       'unknown'   - it is listening, but it did not answer in time
 *   - 'same-home' means ATTACH: the service is already up, so this process is
 *     redundant and exits 0. 'none' means RETRY the bind. 'other' and
 *     'unknown' mean REFUSE, with a message that says which of them it was.
 *
 * MEASURED (R4a): the first guard asked the incumbent whether it was alive
 * before reclaiming the lock, but its probe was a template literal that
 * referenced HOST without importing it. Every call therefore threw a
 * ReferenceError, every answer was "nobody is there", and a HEALTHY backend
 * was judged dead: its lock was reclaimed, the bind collided with
 * EADDRINUSE, and the daemon exited 1. The desktop app reads that exit as
 * "Cipher is not working", and the operator loses the console to a daemon
 * that was in fact serving perfectly.
 *
 * The second defect was the budget: 1800 ms cannot survive a daemon in the
 * middle of a long turn, and "slow" was treated as "absent". A timeout is not
 * evidence of absence, so a timeout is reported as its own state.
 */

/** How many times the probe is retried before a slow occupant is called unknown. */
export const PROBE_ATTEMPTS = 3;

/** Per-attempt budget for the probe, in milliseconds. */
export const PROBE_TIMEOUT_MS = 6000;

/**
 * Classify the incumbent's answer.
 *
 * A body that names a home is compared with the home we serve. A body that
 * names NO home is not Cipher answering: it is some other program on the
 * port, and it is reported as such rather than as an identity conflict.
 */
export function classifyProbeBody(body, home) {
  const observed = String(body?.home ?? '').trim();
  const wanted = String(home ?? '').trim();
  const same = observed.toLowerCase() === wanted.toLowerCase() && observed !== '';
  return { kind: same ? 'same-home' : 'other', home: observed || null };
}

/**
 * Ask the incumbent who it is.
 *
 * The failure modes are told apart rather than collapsed:
 *   - a refused connection means nothing is listening ('none');
 *   - a timeout or a reset means SOMETHING is there and is busy ('unknown'),
 *     because a daemon mid-turn answers late;
 *   - an answer that is not Cipher's is 'other'.
 */
export async function probeBackend({
  host,
  port,
  home,
  timeoutMs = PROBE_TIMEOUT_MS,
  attempts = PROBE_ATTEMPTS,
  fetchImpl = globalThis.fetch,
  bearer = null,
  requireAuth = false,
  sleep = (ms) => new Promise((r) => setTimeout(r, ms)),
} = {}) {
  const url = `http://${host}:${port}/api/status`;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      const res = await fetchImpl(url, {
        signal: AbortSignal.timeout(timeoutMs),
        ...(bearer ? { headers: { Authorization: 'Bearer ' + bearer } } : {}),
      });
      if (!res.ok) return { kind: 'other', home: null };
      if (requireAuth && res.headers?.get('x-cipher-auth') !== 'session-v1') return { kind: 'other', home: null };
      let body = null;
      try {
        body = await res.json();
      } catch {
        // It answered, but not with Cipher's status document.
        return { kind: 'other', home: null };
      }
      return classifyProbeBody(body, home);
    } catch (err) {
      const code = err?.cause?.code || err?.code || '';
      if (['ECONNREFUSED', 'ENOTFOUND', 'EHOSTUNREACH', 'ENETUNREACH'].includes(code)) {
        return { kind: 'none', home: null };
      }
      if (attempt < attempts) await sleep(500);
    }
  }
  return { kind: 'unknown', home: null };
}

/**
 * The decision, as a pure function of the probe result.
 *
 * action:
 *   'attach' - the incumbent already serves this home; do not start a second
 *   'retry'  - the port is free now; try the bind again
 *   'refuse' - the port is held by something this process may not displace
 */
export function decideBoot({ probe, host, port, home, attempt = 1, maxAttempts = 3 } = {}) {
  const kind = probe?.kind || 'unknown';
  if (kind === 'same-home') {
    return {
      action: 'attach',
      reason: 'SAME_HOME_SERVING',
      message: `[cipher] another daemon already serves this home on ${host}:${port}; not starting a second.`,
    };
  }
  if (kind === 'none' && attempt < maxAttempts) {
    return {
      action: 'retry',
      reason: 'PORT_APPEARED_FREE',
      message: `[cipher] ${host}:${port} was busy and is now free; retrying the bind.`,
    };
  }
  if (kind === 'none') {
    return {
      action: 'refuse',
      reason: 'PORT_STILL_TAKEN',
      message: `[cipher] ${host}:${port} is in use and did not identify itself within ${PROBE_ATTEMPTS * PROBE_TIMEOUT_MS} ms. Refusing to reclaim a busy port.`,
    };
  }
  if (kind === 'other') {
    return {
      action: 'refuse',
      reason: probe?.home ? 'OTHER_HOME_SERVING' : 'PORT_HELD_BY_OTHER_PROGRAM',
      message: probe?.home
        ? `[cipher] ${host}:${port} is already serving home '${probe.home}', not this home '${home}'. Refusing to attach to another identity.`
        : `[cipher] ${host}:${port} is already in use by another program. Refusing to start a second service on it.`,
    };
  }
  return {
    action: 'refuse',
    reason: 'OCCUPANT_UNRESPONSIVE',
    message: `[cipher] ${host}:${port} is in use and did not identify itself within ${PROBE_ATTEMPTS * PROBE_TIMEOUT_MS} ms. Refusing to reclaim a busy port.`,
  };
}
