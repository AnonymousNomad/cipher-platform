// SETTINGS helpers - pure, no DOM, shared with the tests.
//
// INSTALLED IS WHAT IS ON DISK. A roster record whose artifact was deleted
// stays in the roster (present: false) but is hidden from the INSTALLED list;
// the caller shows the absent count so the omission is never silent.
export function installedTiers(tiers) {
  const all = Array.isArray(tiers) ? tiers : [];
  const list = all.filter((t) => t && t.present !== false);
  return { list, absent: all.length - list.length };
}
