import { record } from '../src/evidence.mjs';
import { writeJournal } from '../src/journal.mjs';

const docs = [
  'docs/CIPHER_WORKSTATION_ARCHITECTURE.md',
  'docs/CIPHER_WORKSTATION_AWARENESS_CONTRACT.md',
  'docs/CIPHER_CAPABILITY_REGISTRY.md',
  'docs/CIPHER_TOOL_BUS_CONTRACT.md',
  'docs/CIPHER_WORKSTATION_AUTHORITY_MATRIX.md',
  'docs/CIPHER_WORKSTATION_ACCEPTANCE.md',
];

const entry = record('milestone', {
  milestone: 'CIPHER_WORKSTATION_CONTRACT_LOCKED',
  concept: 'Cipher Workstation ("Cipher\'s Computer") = governed, machine-readable representation of the operator\'s actual Windows laptop. No VM, no duplicate workstation.',
  canonical_architecture:
    'Cipher -> Covert Engine (inference) || Cipher -> Workstation Awareness -> Capability Registry/Tool Bus -> Authority -> Admission -> Execution Adapter (Windows/WSL/Browser/ADB/Worker) -> Verification -> Mission Receipt',
  two_boundaries: {
    inference: 'Cipher -> Covert Engine -> backend -> model (Covert owns runtime identity/load/health; Cipher never probes llama-server).',
    effects: 'Cipher request -> Authority -> Admission -> Execution -> Verification -> Receipt. Inference success grants NO effect permission.',
  },
  recon_verdict:
    'E:\\covert-engine contains INFERENCE + EVIDENCE machinery only (covert-engine, covert-daemon loopback HTTP, covert-probe device manifest, covert-dossier receipts, covert-jni). It has NO filesystem API, shell/terminal exec, WSL, Git, process mgmt, build/test runners, browser control, ADB automation, network provider, or vault. E:\\pc-manager already owns most hands (53-cap registry, ADB 13 caps, browser 6 caps, PowerShell vision/voice, six-form memory, class 0/1/2 Authority, event bus, evidence). Therefore: Cipher owns the tool bus; Covert owns inference. Where a tool exists -> adapter, not reimplementation.',
  host_identity: 'CIPHER_HOST_IDENTITY to be born into E:\\CipherHome\\state\\host-identity.json (stable id, hardware change = explicit WORKSTATION_CHANGED event).',
  exec_environments: 'Windows (PowerShell/cmd/native) + WSL Ubuntu-24.04 (WSL2, verified present, cold-stopped on first use) as first-class peers under one tool-bus envelope.',
  resident_states: ['STARTING','AVAILABLE','WORKING','WAITING','OBSERVING','SLEEPING','ATTENTION_REQUIRED','DEGRADED','OFFLINE'],
  memory_classes: ['WORKING','EPISODIC','PROJECT','OPERATOR','MACHINE','PROCEDURAL'],
  authority_mapping: 'Directive tiers mapped onto existing verified Authority: LOW FRICTION=class 0 (read), GOVERNED EXECUTION=class 1 (grant), HIGH AUTHORITY=class 2 (explicit, non-standing; cannot be bypassed by a standing grant). No parallel permission engine.',
  v0_interfaces: 12,
  documents: docs,
  deferred: ['Eyes (VL)','Ears (STT)','avatar','proactive autonomous execution','plugin marketplace','MCP sprawl','new Authority/memory/runtime','second desktop shell','Continuity Node server'],
  next: 'Build bounded V0 in E:\\pc-manager (awareness snapshot -> capability registry live -> tool-bus adapters incl. WSL -> resident presence/continuity -> delegation -> Authority projection), prove 12 interfaces + harmless first mission + one Authority-gated benign mutation. Then resume Covert Engine governed-chat/B5, then Cipher S3 brain.',
});

writeJournal(
  'Cipher Workstation contract locked: ' + docs.length + ' documents written. Recon verdict: Covert Engine is inference+evidence only (no tool bus); pc-manager already owns the hands. Design: Cipher owns the workstation tool bus, Covert owns inference; Windows + WSL Ubuntu-24.04 are first-class execution environments under one envelope; Authority maps to existing verified class 0/1/2 with no parallel engine. Resident presence, event-bus awareness, memory classes, and the collaborator contract are specified. V0 = 12 verified interfaces + harmless first mission + one Authority-gated benign mutation. Next: build V0, then resume S3/B5.',
  { event: 'milestone', milestone: 'CIPHER_WORKSTATION_CONTRACT_LOCKED' },
);

console.log(JSON.stringify(entry, null, 2));
