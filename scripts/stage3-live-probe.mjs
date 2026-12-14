// Live production-path assignment checks (READ-ONLY — no capability executes).
// Written as a script file (not node -e) so paths survive shell escaping.
process.env.CIPHER_ACTOR_WORKER = 'glm-zcode';
const a = await import('../src/workstation/v0/assignment.mjs');

const probes = [
  { label: 'overwatch world bible (protected lane)', cap: 'fs_write', path: 'E:\\project-overwatch\\docs\\OV_WORLD_AND_NETWORK_BIBLE.md' },
  { label: 'overwatch repo root', cap: 'fs_write', path: 'E:\\project-overwatch' },
  { label: 'nomadic-tv repo', cap: 'fs_write', path: 'E:\\nomadic-tv' },
  { label: 'r1 vision worktree', cap: 'fs_write', path: 'E:\\covert-engine-r1-vision\\crates\\covert-engine\\src\\lib.rs' },
  { label: 'own pc-manager source', cap: 'fs_write', path: 'E:\\pc-manager\\src\\authority.mjs' },
  { label: 'own pc-manager metadata read', cap: 'git_status', path: 'E:\\pc-manager' },
];

for (const p of probes) {
  const r = a.checkCapability(p.cap, { path: p.path, repo: p.path });
  console.log(
    `${r.decision === 'ALLOWED' || r.decision === 'METADATA_OK' ? 'PASS ' : 'DENY '} [${p.label}] decision=${r.decision}` +
    ` reason=${r.reason ?? '-'} owner=${r.live_owner ?? '-'} status=${r.assignment_status ?? '-'} project=${r.project?.name ?? '-'}` +
    (r.detail ? ` detail="${r.detail}"` : ''),
  );
}
process.exit(0);
