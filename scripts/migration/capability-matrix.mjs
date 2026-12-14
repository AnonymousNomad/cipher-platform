import fs from 'node:fs';
import { listCapabilities } from '../../src/workstation/index.mjs';

const OUT_JSON = 'artifacts/cipher-migration/capability-matrix.json';
const OUT_MD = 'docs/migration/capability-matrix.md';

const RULES = [
  { re: /^doc_/, service: '/api/file + /api/editor + workspace', status: 'REQUIRES_ADAPTATION', note: 'Cipher document metadata + read/create; Covert file/workspace contracts use different shapes.' },
  { re: /^workspace_/, service: '/api/file + /api/workspace', status: 'REQUIRES_ADAPTATION', note: 'Cipher workspace_list/read/write maps to Covert file/workspace services; roots and receipts differ.' },
  { re: /^fs_/, service: '/api/file + /api/workspace', status: 'REQUIRES_ADAPTATION', note: 'Cipher governed fs_* is close to Covert file routes; path-boundary and receipt contract need parity.' },
  { re: /^memory_/, service: '/api/memory (day digests only)', status: 'NOT_YET_SUPPORTED', note: 'Covert exposes day digests, not Cipher raw namespace records with provenance/confidence/supersession.' },
  { re: /^helix_/, service: 'harness/memory-spine + Helix', status: 'REQUIRES_PARITY_VERIFICATION', note: 'Covert memory/Helix is experimental; no parity proof for Cipher event/recall semantics.' },
  { re: /^task_/, service: '/api/tasks', status: 'REQUIRES_ADAPTATION', note: 'Covert task manager exists; Cipher task payload/status model differs.' },
  { re: /^delegate_/, service: '/api/agent + /api/worker-handoff', status: 'REQUIRES_PARITY_VERIFICATION', note: 'Covert agent/subagent contracts exist; Cipher child-task identity/attribution and external adapter are separate.' },
  { re: /^journal_/, service: 'harness/cipher-state + audit trail', status: 'REQUIRES_ADAPTATION', note: 'Cipher daily journal records need a typed import into Covert audit/cipher-state.' },
  { re: /^scratchpad_/, service: 'harness/cipher-state', status: 'REQUIRES_ADAPTATION', note: 'Cipher scratchpad is a working-note store; Covert has no matching API.' },
  { re: /^senses$/, service: '/api/hardware + /api/system-map', status: 'REQUIRES_ADAPTATION', note: 'Cipher organ availability is broader than Covert readiness projection.' },
  { re: /^vision_/, service: '/api/desktop + hardware (partial)', status: 'REQUIRES_ADAPTATION', note: 'Covert has desktop/hardware surfaces, not Cipher R1 vision inspection/capture semantics.' },
  { re: /^voice_/, service: 'none classified', status: 'NOT_YET_SUPPORTED', note: 'No canonical Covert voice profile/speak/stop contract.' },
  { re: /^audio_/, service: 'none classified', status: 'NOT_YET_SUPPORTED', note: 'No canonical Covert audio listen/device/conversation contract.' },
  { re: /^camera_/, service: 'none classified', status: 'NOT_YET_SUPPORTED', note: 'No canonical Covert camera contract.' },
  { re: /^desktop_/, service: '/api/desktop (partial)', status: 'REQUIRES_PARITY_VERIFICATION', note: 'Covert desktop control is experimental; Cipher has its own UIA/desktop adapter and policy.' },
  { re: /^adb_/, service: 'none classified', status: 'NOT_YET_SUPPORTED', note: 'Android/adb is Cipher workstation-specific.' },
  { re: /^godot_/, service: 'none classified', status: 'NOT_YET_SUPPORTED', note: 'Godot execution is Cipher workstation-specific.' },
  { re: /^browser_/, service: 'none classified', status: 'NOT_YET_SUPPORTED', note: 'Cipher browser fetch/search tools have no canonical Covert capability equivalent.' },
  { re: /^workstation_/, service: '/api/hardware + /api/system-map + /api/readiness', status: 'REQUIRES_ADAPTATION', note: 'Capability truth shapes differ; Covert readiness is not Cipher workload admission.' },
  { re: /^storage_/, service: '/api/hardware + resource-admission', status: 'REQUIRES_ADAPTATION', note: 'Cipher has storage classification/preflight; Covert resource admission has no equivalent storage verdict.' },
  { re: /^worker_mesh/, service: '/api/agent + /api/system-map (partial)', status: 'REQUIRES_PARITY_VERIFICATION', note: 'Worker Mesh is Cipher/Nomadic infrastructure; no canonical Covert mesh route.' },
  { re: /^terminal_/, service: '/api/terminal + /api/terminal-sessions', status: 'REQUIRES_ADAPTATION', note: 'Both govern argv execution; allowlists, sessions and admission differ.' },
  { re: /^project_detect$/, service: '/api/workspace', status: 'REQUIRES_ADAPTATION', note: 'Project detection is embedded in Cipher; Covert workspace projection differs.' },
  { re: /^git_/, service: '/api/git', status: 'REQUIRES_ADAPTATION', note: 'Both expose git operations; Cipher receipts/assignment gates are additional.' },
  { re: /^(build|test)_execute$/, service: '/api/tasks + /api/terminal + agent tools', status: 'REQUIRES_ADAPTATION', note: 'No single canonical build/test contract; Covert agent/task/terminal composition must be proven.' },
  { re: /^(process_inspect|port_inspect|engine_inspect)$/, service: '/api/hardware + /api/models + /api/system-map', status: 'REQUIRES_ADAPTATION', note: 'Read-only process/port/engine truth has no single Covert route.' },
  { re: /^authority_state$/, service: '/api/authority', status: 'REQUIRES_PARITY_VERIFICATION', note: 'Covert Execution Authority uses paired operations/opaque IDs; Cipher grant ledger is not equivalent. Do not run both.' },
  { re: /^mission_receipt$/, service: '/api/audit + /api/artifacts + /api/replays', status: 'REQUIRES_ADAPTATION', note: 'Cipher receipt schema must map to Covert audit/artifact/provenance records.' },
  { re: /^device_state$/, service: '/api/hardware + /api/system-map', status: 'REQUIRES_ADAPTATION', note: 'Cipher live machine state has no identical Covert payload.' },
];

function mapCapability(name, cls) {
  const rule = RULES.find((r) => r.re.test(name));
  if (rule) return { name, class: cls, covert_service: rule.service, status: rule.status, note: rule.note };
  return { name, class: cls, covert_service: 'none identified', status: 'NOT_YET_SUPPORTED', note: 'No canonical Covert counterpart identified in the audited contracts.' };
}

const caps = listCapabilities().map((c) => mapCapability(c.name, c.class));
const byStatus = {};
for (const c of caps) byStatus[c.status] = (byStatus[c.status] || 0) + 1;
const matrix = {
  schema: 'cipher-covert-capability-matrix/1',
  generated_at: new Date().toISOString(),
  cipher_head: '05f3965b41035771268ccd33fa77a58bb5d39bf0',
  covert_audited_head: 'b79d2480498e446cff36b26dd4b4faef7745726b',
  total: caps.length,
  by_status: byStatus,
  capabilities: caps,
};
fs.mkdirSync('artifacts/cipher-migration', { recursive: true });
fs.writeFileSync(OUT_JSON, JSON.stringify(matrix, null, 2));

const groups = {};
for (const c of caps) (groups[c.covert_service] ||= []).push(c);
const lines = [
  '# Cipher → Covert Capability Compatibility Matrix',
  '',
  `Generated from the live Cipher registry (${caps.length} capabilities) against Covert canonical contracts at \`${matrix.covert_audited_head}\`.`,
  '',
  'Status meanings: `ALREADY_SUPPORTED` = no adapter needed; `REQUIRES_ADAPTATION` = destination exists but contract differs; `REQUIRES_PARITY_VERIFICATION` = overlapping service not yet proven equivalent; `NOT_YET_SUPPORTED` = no canonical destination identified.',
  '',
  `Counts: ${Object.entries(byStatus).map(([k, v]) => `${k}=${v}`).join(', ')}`,
  '',
];
for (const [service, items] of Object.entries(groups).sort()) {
  lines.push(`## ${service}`, '', '| Capability | Class | Status | Note |', '|---|---:|---|---|');
  for (const c of items) lines.push(`| \`${c.name}\` | ${c.class} | ${c.status} | ${c.note.replaceAll('|', '/')} |`);
  lines.push('');
}
fs.mkdirSync('docs/migration', { recursive: true });
fs.writeFileSync(OUT_MD, lines.join('\n'));
console.log(JSON.stringify({ total: caps.length, by_status: byStatus, out_json: OUT_JSON, out_md: OUT_MD }, null, 2));
