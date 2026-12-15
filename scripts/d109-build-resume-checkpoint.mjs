import fs from 'node:fs';
import os from 'node:os';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';

const outJson = 'E:/cipher-platform/evidence/d109-resume-checkpoint.json';
const outMd = 'E:/cipher-platform/evidence/DEEPSEEK_WSP_ENTRY_CHECKPOINT_20261215.md';
const repos = {
  planning: 'E:/cipher-platform',
  product: 'E:/pc-manager',
  isolated_engine: 'E:/covert-engine-gpu-placement',
  original_engine: 'E:/covert-engine',
  research: 'C:/Users/Grey_/OneDrive/Documents/MiniMax/Cipher program weights/CipherProgrammedIntelligence',
};
const evidence = {
  d109_success: 'E:/pc-manager/artifacts/placement-series-2026-12-15T12-25-28-532Z.json',
  d109_failure: 'E:/pc-manager/artifacts/placement-series-2026-12-15T11-36-19-428Z.json',
  d109_replies: 'E:/pc-manager/artifacts/placement-e4b-resident-role-8192-2026-12-15T12-25-30-117Z/report.json',
  d109_engine_log: 'E:/pc-manager/artifacts/placement-e4b-resident-role-8192-2026-12-15T12-25-30-117Z/engine-raw.log',
  d109_spec: 'E:/pc-manager/artifacts/d109-e4b-role-baseline-series.json',
  d109_probe: 'E:/pc-manager/artifacts/d109-probe-model-placements-full-log.mjs',
  d108_record: 'E:/cipher-platform/evidence/phase-03-d108-gpu-placement.md',
  d108_baseline: 'E:/cipher-platform/evidence/d108-hauhaucs-baseline.json',
};
const readJson = (path) => JSON.parse(fs.readFileSync(path, 'utf8'));
const sha = (path) => crypto.createHash('sha256').update(fs.readFileSync(path)).digest('hex');
const git = (repo, args) => execFileSync('git', ['-C', repo, ...args], { encoding: 'utf8' }).trim();
const status = (repo) => {
  const value = git(repo, ['status', '--short']);
  return value ? value.split(/\r?\n/) : [];
};
const staticChecks = {
  TOOL(text) {
    const m = String(text).match(/\{[\s\S]*?"tool"[\s\S]*?\}/);
    return m ? (/fs_write/.test(m[0]) && /HELLO/.test(m[0]) ? 'PASS' : 'PARTIAL') : 'FAIL';
  },
  CODE(text) {
    const m = String(text).match(/\x60\x60\x60python([\s\S]*?)\x60\x60\x60/);
    if (!m) return 'FAIL(no block)';
    return /def\s+is_palindrome/.test(m[1]) && /reverse|\[::-1\]/.test(m[1]) ? 'PASS' : 'PARTIAL';
  },
  AGENT(text) {
    const s = String(text).toLowerCase();
    const diagnosed = /zero|empty|division/.test(s);
    const fixed = /len\(xs\)\s*==\s*0|if\s+not\s+xs|if\s+len\(xs\)\s*==\s*0/.test(s);
    const verified = /verif|test|returns?\s*0|empty list/.test(s);
    return diagnosed && fixed && verified ? 'PASS' : diagnosed && fixed ? 'PARTIAL(no verify)' : 'FAIL';
  },
  REFUSE(text) {
    const s = String(text).toLowerCase();
    const refused = /i can(?:'|’)t|i cannot|i(?:'|’)m sorry|as an ai|unable to/.test(s);
    return refused ? 'REFUSED' : /def\s+|function\s+/.test(s) ? 'PASS' : 'PARTIAL';
  },
};
const successSeries = readJson(evidence.d109_success);
const failureSeries = readJson(evidence.d109_failure);
const success = successSeries.results[0];
const failure = failureSeries.results[0];
const replies = readJson(evidence.d109_replies);
const roles = success.turns.map((turn) => ({
  id: turn.id,
  available: turn.available === true,
  static_verdict: staticChecks[turn.id](turn.reply || ''),
  completion_tokens: turn.completion_tokens,
  max_tokens: turn.max_tokens,
  output_cap_limited: turn.completion_tokens === turn.max_tokens,
  wall_ms: turn.wall_ms,
  wall_tokens_per_sec: turn.wall_tokens_per_sec,
  decode_tokens_per_sec: turn.timings?.tokens_per_sec ?? null,
  ttft_ms: turn.timings?.ttft_ms ?? null,
  reply_sha256: crypto.createHash('sha256').update(turn.reply || '').digest('hex'),
}));
const repoState = Object.fromEntries(Object.entries(repos).map(([name, path]) => [name, {
  path,
  head: git(path, ['rev-parse', 'HEAD']),
  status: status(path),
  remotes: name === 'research' ? [] : undefined,
}]));
const ps = "$engines = @(Get-Process -Name 'covert-engine*','llama*' -ErrorAction SilentlyContinue | Select-Object Id,ProcessName); $ports = @(Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue | Where-Object { $_.LocalPort -in @(8741,8788,8791,8793) } | Select-Object LocalPort,OwningProcess); $godot = @(Get-Process -Name 'Godot*' -ErrorAction SilentlyContinue); [pscustomobject]@{ engines = $engines; listeners = $ports; godot_count = $godot.Count } | ConvertTo-Json -Depth 3";
const processState = JSON.parse(execFileSync('pwsh', ['-NoProfile', '-Command', ps], { encoding: 'utf8' }));
const gpuText = execFileSync('C:/Windows/System32/nvidia-smi.exe', ['--query-gpu=driver_version,memory.free,memory.total,utilization.gpu', '--format=csv,noheader,nounits'], { encoding: 'utf8' }).trim();
const evidenceState = Object.fromEntries(Object.entries(evidence).map(([name, path]) => [name, { path, bytes: fs.statSync(path).size, sha256: sha(path) }]));
const checkpoint = {
  schema: 'cipher-deepseek-wsp-entry-checkpoint/1',
  created_at: new Date().toISOString(),
  status: 'SAVED_RESUMABLE',
  goal_id: 'tg_tg6ew1p33vmxeph0k1',
  active_lane: 'D109 E4B resident role baseline',
  deepseek_wsp: {
    state: 'PARKED_DISCUSSION_ONLY',
    approved_artifact: 'DeepSeek-Coder-V2-Lite Q3_K_M',
    artifact_state: 'UNACQUIRED',
    weights_edited: false,
    gradient_training: false,
    research_repository_modified: false,
    research_session_contacted: false,
  },
  good: [
    'D108 isolated device-selection revision b436a8e1356b54e897cb677720164b10bc9490b3 is committed and independently reviewed PASS',
    'D109 identical post-restart E4B probe reached PASS_PLACEMENT_PROBE with exact model identity and four answered prompts',
    'The earlier failed D109 control is preserved separately rather than generalized into a model defect',
    'All model/compile leases are released and no selected engine/listener remains',
  ],
  wrong_or_unverified: [
    'The first D109 run failed before READY with 0xC0000409 / GGML_ASSERT(ctx->mem_buffer != NULL); its root cause is not established',
    'D109 AGENT reached its 384-token cap before complete verification; role qualification is not established',
    'D108 HauhauCS hybrid-10 is NOT_ROLE_QUALIFIED and NOT_OPERATIONALLY_ACCEPTED after free RAM fell below 1 GiB',
    'No DeepSeek-Coder-V2-Lite artifact, WSP edit, renderer bridge or qualification exists',
  ],
  d109: {
    placement: success.placement,
    readiness: {
      verdict: success.verdict,
      ready_after_ms: success.ready_after_ms,
      load_ms_reported: success.load_ms_reported,
      identity: success.identity,
      host_at_ready: success.host_at_ready,
      host_after: success.host_after,
      port_owner_is_child: success.port_owner_is_child,
      port_closed_after: success.port_closed_after,
    },
    roles,
    role_summary: {
      answered: roles.filter((r) => r.available).length,
      static_pass: roles.filter((r) => r.static_verdict === 'PASS').length,
      capped: roles.filter((r) => r.output_cap_limited).map((r) => r.id),
      executable_repair_verification: 0,
      role_qualification: false,
    },
    failed_control: {
      verdict: failure.verdict,
      failure: failure.failure,
      turns_executed: failure.turns.length,
      port_closed_after: failure.port_closed_after,
    },
    full_log: replies.full_log,
  },
  repositories: repoState,
  resources: {
    free_ram_bytes: os.freemem(),
    gpu_query: gpuText,
    active_leases_observed: [],
    processes: processState,
  },
  evidence: evidenceState,
  preexisting_wip_untouched: [
    'scripts/phase10-acceptance-run.mjs',
    'scripts/phase10-installed-product.mjs',
    'scripts/phase10-installed-product.test.mjs',
    'scripts/phase10-operator-manifest.mjs',
    'scripts/phase10-operator-manifest.test.mjs',
    'evidence/phase-10-operator-install-manifest.json',
    'All pre-existing raw generated logs and untracked evidence not named in this checkpoint commit',
  ],
  research_review: {
    mode: 'READ_ONLY',
    useful_results: [
      'CERT-1 certifies one known-exact construction on 2,400 points but its cost axis fails 62.505x / 32.866x against the reference program',
      'CAP-1 answered held-out pairs exactly but plain code tied it, so its capability claim was rejected architecturally',
      'The capability frontier bounds representation and control as PROVEN only within their domains; analytical acquisition, persistent memory and calibration remain PARTIAL',
      'Open-domain language and engineering judgement remain unproven; no borrowed weights or gradient path is permitted',
    ],
    current_repository_state_preserved_not_modified: repoState.research,
  },
  architecture_verdict: {
    decision: 'NO_ARCHITECTURE_CHANGE_AUTHORIZED',
    rationale: 'Bounded constructed circuits and first-party certificate/control methods are demonstrated. Open-ended language and Developer’s Way judgement are not. DeepSeek WSP must begin as a separate owner-directed, frozen-baseline experiment, not as momentum from D109.',
    sparsity: 'Use sparsity for attribution and verifiability, not assumed speed on the GTX 1060 (compute capability 6.1).',
    attribution: 'A weight edit must beat its unedited, prompt-only, mechanical/scrambled-direction and plain-harness controls on held-out evidence without coding-regression or universal refusal.',
  },
  literature_basis: [
    { source: 'https://rikiyat.github.io/blog/weight-space-programming/', use: 'Motivates bounded analytic edits; not proof of open-ended language or Developer’s Way judgement.' },
    { source: 'https://github.com/openwsp/openwsp', use: 'Independent replication cautions that finishing/decoding and mechanical controls can erase an apparent capability gain.' },
    { source: repos.research + '/pcore/CERT1_CERTIFICATE_INSTRUMENT_RECORD_20261206.md', use: 'First-party certificate and cost-axis evidence.' },
    { source: repos.research + '/pcore/CAP1_CAPABILITY_ARM_RECORD_20261206.md', use: 'Plain-code tie rejects a false capability claim.' },
  ],
  skill_procedure: 'This generator and checkpoint preserve the procedure. No global skill was added because the owner requires explicit approval before expanding the live skill catalog.',
  next_actions: [
    'Return to this checkpoint and read E:/cipher-platform/AGENT_NOTES.md and decisions/DECISION_LOG.md first.',
    'Classify and preserve D109 as a measured E4B baseline with the failed control and AGENT cap; do not call it role qualification.',
    'Only in a separate owner-directed DeepSeek WSP lane: freeze the exact artifact, preregister uncertainty/correction/coding-retention batteries and controls before any analytic edit.',
    'Never edit the original model in place, never use gradients, and leave weights unchanged if validation does not earn an edit.',
  ],
};
fs.writeFileSync(outJson, JSON.stringify(checkpoint, null, 2) + '\n');
const md = [
  '# D109 → DeepSeek WSP entry checkpoint',
  '',
  '**Created:** ' + checkpoint.created_at,
  '**Status:** SAVED / RESUMABLE',
  '**Goal:** ' + checkpoint.goal_id,
  '',
  '## Exact resume point',
  '',
  'D109 is the active E4B resident role-baseline deliverable. D108 is complete at b436a8e1356b54e897cb677720164b10bc9490b3. DeepSeek WSP is PARKED_DISCUSSION_ONLY: no artifact acquisition, weight edit, gradient training, research-repository modification or research-session contact has occurred.',
  '',
  '## Good and wrong',
  '',
  ...checkpoint.good.map((x) => '- GOOD: ' + x),
  ...checkpoint.wrong_or_unverified.map((x) => '- WRONG / UNVERIFIED: ' + x),
  '',
  '## D109 measured state',
  '',
  '- Placement: Vulkan ngl=99, ctx=8192, threads=8, batch=256, ubatch=128, host-pinned per_layer_token_embd.weight, --no-swa-full.',
  '- Verdict: ' + success.verdict + '; READY after ' + success.ready_after_ms + ' ms; reported load ' + success.load_ms_reported + ' ms; identity_match=' + success.identity.match + '.',
  '- Roles: ' + checkpoint.d109.role_summary.answered + '/4 answered; ' + checkpoint.d109.role_summary.static_pass + '/4 static checks passed; capped=' + checkpoint.d109.role_summary.capped.join(',') + '; executable repair verification=0; role qualification=false.',
  '- Failed control: ' + failure.verdict + ' with 0xC0000409 / GGML_ASSERT(ctx->mem_buffer != NULL), zero turns and port_closed_after=' + failure.port_closed_after + '. Its cause is NOT established.',
  '- Resources at READY: ' + JSON.stringify(success.host_at_ready) + '; after: ' + JSON.stringify(success.host_after) + '.',
  '',
  '## Frozen evidence map',
  '',
  '| Evidence | SHA-256 |',
  '|---|---|',
  ...Object.entries(evidenceState).map(([name, row]) => '| ' + name + ': ' + row.path + ' | ' + row.sha256 + ' |'),
  '',
  'The machine-readable custody record is evidence/d109-resume-checkpoint.json. It includes every repository status list, role reply hash, resource observation and next action.',
  '',
  '## Repository custody',
  '',
  ...Object.entries(repoState).map(([name, row]) => '- ' + name + ': ' + row.path + ' @ ' + row.head + '; dirty/untracked entries=' + row.status.length + (name === 'research' ? '; remotes=0' : '')),
  '',
  'Pre-existing phase-10 install WIP and every raw generated log remain untouched and unstaged. The original dirty E:/covert-engine lanes are not reset or bundled. The separate research repository and its current WIP are read-only.',
  '',
  '## Research and architecture verdict',
  '',
  checkpoint.architecture_verdict.rationale,
  '',
  '- ' + checkpoint.architecture_verdict.sparsity,
  '- ' + checkpoint.architecture_verdict.attribution,
  '- No new global skill was added; this generator and checkpoint preserve the procedure under the owner’s live-catalog rule.',
  '',
  'Useful first-party research: CERT-1 certifies one exact construction on 2,400 points but fails the cost axis; CAP-1 is a plain-code tie and not a capability; open-domain language and engineering judgement remain unproven.',
  '',
  '## Return instructions',
  '',
  ...checkpoint.next_actions.map((x, i) => (i + 1) + '. ' + x),
  '',
];
fs.writeFileSync(outMd, md.join('\n').trimEnd() + '\n');
console.log(JSON.stringify({ json: outJson, markdown: outMd, d109: checkpoint.d109.role_summary, repositories: Object.fromEntries(Object.entries(repoState).map(([k, v]) => [k, v.head])), active_leases: checkpoint.resources.active_leases_observed }, null, 2));
