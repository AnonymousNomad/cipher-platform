import fs from 'node:fs';
import path from 'node:path';
import { CIPHER_HOME } from '../config.mjs';
import { exec } from '../workstation/v0/proc.mjs';

// Cyber SOP Harness adapter — OFFLINE INSPECTION ONLY.
//
// The harness is a separately owned MIT project. Cipher may read its source
// inventory, license, revision and locally recorded test evidence. Cipher does
// not dispatch tools, execute SOPs, contact targets, or import harness runtime
// secrets. External/target execution is hard-disabled here even with an
// Authority approval; enabling it requires a separate integration decision and
// explicit written engagement authorization.

export const CYBER_SOP_SCHEMA = 'cipher-cyber-sop-adapter/1';
export const TEST_EVIDENCE_PATH = process.env.CIPHER_CYBER_SOP_EVIDENCE
  || path.join(CIPHER_HOME, 'state', 'cyber-sop-verification.json');

function now() { return new Date().toISOString(); }
function edition() { return process.env.CIPHER_EDITION || 'operator'; }

function roots() {
  const list = [process.env.CIPHER_CYBER_SOP_HOME];
  list.push(path.join(CIPHER_HOME, 'tools', 'cyber-sop-harness'));
  if (edition() === 'operator') list.push('E:\\cyber-sop-harness');
  return [...new Set(list.filter(Boolean).map((p) => path.resolve(p)))];
}

function readSmall(file, max = 64 * 1024) {
  try {
    const st = fs.statSync(file);
    if (!st.isFile()) return null;
    return fs.readFileSync(file, 'utf8').slice(0, max);
  } catch {
    return null;
  }
}

function listDir(dir, predicate = () => true, limit = 100) {
  try {
    return fs.readdirSync(dir, { withFileTypes: true })
      .filter((e) => e.isFile() && predicate(e.name))
      .slice(0, limit)
      .map((e) => e.name);
  } catch {
    return [];
  }
}

function skillTitle(file) {
  const text = readSmall(file, 4096) || '';
  const heading = text.match(/^#\s+(.+)$/m);
  return heading ? heading[1].trim() : path.basename(path.dirname(file));
}

function inventory(root) {
  const skillsDir = path.join(root, 'skills');
  const skillFiles = [];
  try {
    for (const entry of fs.readdirSync(skillsDir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const skillFile = path.join(skillsDir, entry.name, 'SKILL.md');
      if (fs.existsSync(skillFile)) skillFiles.push({ id: entry.name, title: skillTitle(skillFile) });
    }
  } catch { /* no skills directory */ }
  const schemas = listDir(path.join(root, 'schemas'), (n) => n.endsWith('.schema.json'), 40);
  const fixtureFiles = [];
  for (const sub of ['fixtures', 'samples']) {
    const dir = path.join(root, sub);
    try {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (entry.isFile()) fixtureFiles.push(`${sub}/${entry.name}`);
      }
    } catch { /* absent */ }
  }
  return {
    skills: skillFiles.sort((a, b) => a.id.localeCompare(b.id)),
    schemas,
    fixtures: fixtureFiles.slice(0, 40),
    policy: 'Inventory only. No SOP was executed and no tool was dispatched.',
  };
}

async function sourceState(root) {
  const license = readSmall(path.join(root, 'LICENSE'), 4096);
  const readme = readSmall(path.join(root, 'README.md'), 4096);
  const mit = !!license && /MIT License/i.test(license);
  let head = null;
  let branch = null;
  let dirty = null;
  let gitError = null;
  const h = await exec('git.exe', ['-C', root, 'rev-parse', 'HEAD'], { timeoutMs: 12000 });
  if (h.code === 0) {
    head = String(h.stdout || '').trim() || null;
    const b = await exec('git.exe', ['-C', root, 'rev-parse', '--abbrev-ref', 'HEAD'], { timeoutMs: 12000 });
    if (b.code === 0) branch = String(b.stdout || '').trim() || null;
    const s = await exec('git.exe', ['-C', root, 'status', '--porcelain'], { timeoutMs: 12000 });
    if (s.code === 0) dirty = String(s.stdout || '').trim().length > 0;
    else gitError = s.error || 'GIT_STATUS_FAILED';
  } else {
    gitError = h.error || 'GIT_UNAVAILABLE';
  }
  return {
    root,
    present: true,
    license: { spdx: mit ? 'MIT' : 'UNKNOWN', verified: mit, source: 'LICENSE' },
    readme_present: !!readme,
    readme_first_line: (readme || '').split(/\r?\n/).find(Boolean) || null,
    git: { head, branch, dirty, error: gitError },
  };
}

export function readTestEvidence() {
  try {
    const parsed = JSON.parse(fs.readFileSync(TEST_EVIDENCE_PATH, 'utf8'));
    if (parsed?.schema !== 'cipher-cyber-sop-verification/1') return null;
    return parsed;
  } catch {
    return null;
  }
}

export function recordTestEvidence(evidence) {
  const record = {
    schema: 'cipher-cyber-sop-verification/1',
    recorded_at: now(),
    source_root: evidence?.source_root || null,
    phase2: evidence?.phase2 || null,
    phase3: evidence?.phase3 || null,
    verdict: evidence?.verdict || 'PARTIAL',
    blocker: evidence?.blocker || null,
    note: evidence?.note || 'Recorded by local operator verification; not a claim of full harness runtime acceptance.',
  };
  fs.mkdirSync(path.dirname(TEST_EVIDENCE_PATH), { recursive: true });
  const tmp = `${TEST_EVIDENCE_PATH}.tmp-${process.pid}-${Date.now()}`;
  fs.writeFileSync(tmp, JSON.stringify(record, null, 2), 'utf8');
  fs.renameSync(tmp, TEST_EVIDENCE_PATH);
  return record;
}

let cache = null;
let cacheAt = 0;
const CACHE_MS = 30_000;

export async function status({ fresh = false } = {}) {  if (!fresh && cache && Date.now() - cacheAt < CACHE_MS) return cache;
  let root = null;
  for (const candidate of roots()) {
    try {
      if (fs.existsSync(candidate) && fs.statSync(candidate).isDirectory()) { root = candidate; break; }
    } catch { /* unreadable candidate */ }
  }
  if (!root) {
    cache = {
      schema: CYBER_SOP_SCHEMA,
      available: false,
      status: 'NOT_PRESENT',
      edition: edition(),
      adapter: adapterState(),
      reason: 'NO_HARNESS_SOURCE_FOUND',
      policy: policy(),
    };
    cacheAt = Date.now();
    return cache;
  }
  const source = await sourceState(root);
  const inv = inventory(root);
  const tests = readTestEvidence();
  const testStatus = tests?.verdict || 'NOT_RUN_IN_THIS_HOME';
  cache = {
    schema: CYBER_SOP_SCHEMA,
    available: true,
    status: 'AVAILABLE_INSPECTION_ONLY',
    generated_at: now(),
    edition: edition(),
    source,
    inventory: { skill_count: inv.skills.length, schema_count: inv.schemas.length, fixture_count: inv.fixtures.length, skills: inv.skills, schemas: inv.schemas, fixtures: inv.fixtures },
    tests: tests || { status: 'NOT_RUN_IN_THIS_HOME', note: 'No local harness test evidence was recorded for this Cipher home.' },
    tests_status: testStatus,
    adapter: adapterState(),
    policy: policy(),
    no_claims: [
      'No cybersecurity certification or DoD readiness is claimed.',
      'The harness test suite was not fully executed in this environment when evidence says PARTIAL.',
      'Cipher cannot execute a SOP or contact a target through this adapter.',
    ],
  };
  cacheAt = Date.now();
  return cache;
}

export function cachedStatus() {
  return cache;
}

function adapterState() {
  return {
    mode: 'OFFLINE_INSPECTION_ONLY',
    execution_enabled: false,
    external_target_execution: 'DISABLED',
    tool_dispatch: 'NOT_IMPLEMENTED',
    sop_execution: 'NOT_IMPLEMENTED',
    network: 'NONE',
    live_requires: [
      'separate written authorization and engagement scope',
      'approved methods, rate limits and containment',
      'evidence handling and independent verification',
      'a new integration decision; this adapter cannot be widened by prompt',
    ],
  };
}

function policy() {
  return {
    source_read_only: true,
    does_not_modify_harness: true,
    does_not_read_runtime_secrets: true,
    does_not_read_harness_data: true,
    does_not_execute_tools: true,
    does_not_contact_targets: true,
    grants_authority: false,
  };
}

// There is deliberately no execute path. A caller cannot enable target work by
// passing approval, scope, a token, or a harness command through this adapter.
export function execute() {
  return {
    schema: CYBER_SOP_SCHEMA,
    ok: false,
    error: 'EXTERNAL_TARGET_EXECUTION_DISABLED',
    status: 'DISABLED',
    note: 'This adapter is inspection-only. SOP/tool execution and external target work require a separate authorized integration; no prompt or approval can enable it here.',
    adapter: adapterState(),
  };
}
