import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const home = `L:/CipherScratch/dsh-consult-${stamp}`;
const workspace = path.join(home, 'mission');
process.env.CIPHER_HOME = home;
fs.mkdirSync(workspace, { recursive: true });

const delegation = await import('../src/delegation/broker.mjs');
const dsh = await import('../src/delegation/dsh-adapter.mjs');
const REPO = fileURLToPath(new URL('../', import.meta.url));
const output = path.join(REPO, 'artifacts', `dsh-live-consult-${stamp}.json`);

function bounded(value, max = 1200) {
  return String(value ?? '').replace(/bearer\s+\S+/gi, 'bearer [redacted]').slice(0, max);
}

let created = null;
let after = null;
let failure = null;
try {
  const admission = dsh.admission({ activeSessions: 0 });
  if (!admission.allowed) throw new Error(`${admission.reason}: free_ram_bytes=${admission.free_ram_bytes}`);
  created = await delegation.create({
    objective: 'Return exactly DSH_LIVE_OK and no other text. Do not modify any files.',
    specialist: 'ds-41',
    project_root: workspace,
    acceptance_criteria: ['reply contains: DSH_LIVE_OK'],
    permissions: { auto_approve_tools: false },
  });
  if (!created?.ok || !created?.task?.id) throw new Error(`${created?.error || 'DELEGATION_CREATE_FAILED'}: ${created?.detail || ''}`);
  await delegation.wait(created.task.id, { timeoutMs: 240000, pollMs: 1500 });
  after = await delegation.status(created.task.id);
  if (after?.status !== 'COMPLETE') {
    await delegation.cancel(created.task.id, 'dsh_live_consult_incomplete');
  }
} catch (error) {
  failure = String(error?.stack || error?.message || error);
  if (created?.task?.id) {
    try { await delegation.cancel(created.task.id, 'dsh_live_consult_failure'); } catch { /* cleanup is best effort */ }
  }
}

const text = after?.result?.text ?? after?.result ?? '';
const missionFiles = fs.existsSync(workspace) ? fs.readdirSync(workspace) : [];
const ok = !failure
  && after?.status === 'COMPLETE'
  && String(text).includes('DSH_LIVE_OK')
  && missionFiles.length === 0;
const report = {
  schema: 'cipher-dsh-live-consult/1',
  at: new Date().toISOString(),
  verdict: ok ? 'PASS_DSH_LIVE_CONSULT' : 'FAIL_DSH_LIVE_CONSULT',
  failure,
  task_id: created?.task?.id ?? null,
  status: after?.status ?? null,
  dispatch_status: after?.dispatch_status ?? null,
  specialist: 'ds-41',
  model: 'DeepSeek-V4.1-Flash',
  provider: 'amd-token-plan2',
  gateway: 'https://api.tokenlab.amd.com/v1',
  inference_egress: 'DECLARED_EXTERNAL_PROVIDER',
  session_id: after?.session_id ?? null,
  result_text: bounded(text),
  usage: after?.usage ?? null,
  cost: after?.cost ?? null,
  error: after?.error ?? null,
  error_detail: bounded(after?.error_detail, 500) || null,
  scratch_home: home,
  no_file_changes_requested: true,
  mission_files: missionFiles,
};
fs.writeFileSync(output, JSON.stringify(report, null, 2), 'utf8');
console.log(JSON.stringify({ verdict: report.verdict, output, status: report.status, dispatch_status: report.dispatch_status, result_text: report.result_text }, null, 2));
if (!ok) process.exitCode = 1;
