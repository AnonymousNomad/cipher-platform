// MODEL LINEUP - the reading that the MODEL LINEUP card paints.
//
// The card reads /api/models (modelSwap.modelRosterStatus). A tier is
// selectable only when it is ready (the file is on disk at the pinned size
// and the architecture is admitted); everything else in the registry is
// listed as CONSIDERED with its own reason and is never offered as a swap.

export function lineupModel(answer) {
  const ok = !!(answer && answer.ok && answer.body && Array.isArray(answer.body.tiers));
  if (!ok) {
    return {
      readable: false,
      active: 'NOT READ',
      rows: [],
      onDisk: [],
      considered: 0,
      note: 'UNREADABLE: /api/models did not return a model lineup.',
    };
  }
  const body = answer.body;
  const tiers = Array.isArray(body.tiers) ? body.tiers : [];
  const considered = Array.isArray(body.considered) ? body.considered : [];
  const rows = tiers.map((t) => {
    const active = t && t.active === true;
    const ready = t && t.ready === true;
    const state = active
      ? 'ACTIVE'
      : ready
        ? 'READY - ' + String(t.verification || 'UNVERIFIED')
        : 'NOT READY - ' + String(t.identity_state || 'MODEL_FILE_MISSING');
    return {
      id: String((t && t.id) || ''),
      label: String((t && (t.label || t.id)) || 'tier'),
      best_for: String((t && t.best_for) || ''),
      params_label: String((t && t.params_label) || ''),
      quant: String((t && t.quant) || ''),
      active,
      ready,
      state,
      can_swap: !active && ready,
    };
  });
  const readyCount = rows.filter((r) => r.ready).length;
  // ON DISK, NOT IN THE ROSTER YET: considered records the daemon reports as
  // present on disk (the server sets `present`; a browser module cannot stat
  // files). Read-only rows for the menu - shown with their synopsis, never
  // offered as a swap target (only roster tiers can be swapped).
  const onDisk = considered
    .filter((c) => c && c.present === true)
    .map((c) => ({
      id: String(c.id || ''),
      label: String(c.label || c.id || 'model'),
      best_for: String(c.best_for || ''),
      arch: String(c.arch || ''),
      bytes: Number(c.bytes) || 0,
    }));
  return {
    readable: true,
    active: String(body.active_tier || 'NOT READ'),
    rows,
    onDisk,
    considered: considered.length,
    note: 'ACTIVE ' + String(body.active_tier || 'NOT READ') + ' - ' + readyCount + ' of ' + rows.length
      + ' tier(s) ready; ' + considered.length + ' considered model(s) are on record and not selectable.',
  };
}
