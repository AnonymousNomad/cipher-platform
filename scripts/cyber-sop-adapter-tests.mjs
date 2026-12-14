// Cyber SOP Harness adapter acceptance: read-only source/license/inventory,
// recorded test evidence, subject isolation, and hard-disabled execution.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-cyber-sop-'));
process.env.CIPHER_HOME = home;
process.env.CIPHER_EDITION = 'operator';
process.env.CIPHER_CYBER_SOP_EVIDENCE = 'C:\\NomadicLabs\\control-plane\\private\\barry\\evidence\\cyber-sop-verification.json';

const mod = await import('../src/integrations/cyber-sop.mjs');
const checks = [];
function check(name, ok, detail = '') {
  checks.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
}

const source = fs.readFileSync(new URL('../src/integrations/cyber-sop.mjs', import.meta.url), 'utf8');
check('adapter has no network client', !/\bfetch\s*\(|https?:\/\/|axios|Invoke-WebRequest/i.test(source));
check('adapter has no tool/SOP execution primitive', !/spawn\s*\(|child_process|ProcessStartInfo|\.Start\s*\(/i.test(source));

const st = await mod.status({ fresh: true });
check('harness source is available', st.available === true && st.status === 'AVAILABLE_INSPECTION_ONLY');
check('license is verified MIT', st.source?.license?.verified === true && st.source?.license?.spdx === 'MIT');
check('revision is the observed harness HEAD', String(st.source?.git?.head || '').startsWith('e92e2ea'), st.source?.git?.head || 'none');
check('harness worktree is clean', st.source?.git?.dirty === false);
check('inventory exposes skills and schemas', st.inventory?.skill_count >= 16 && st.inventory?.schema_count >= 4, `${st.inventory?.skill_count} skills, ${st.inventory?.schema_count} schemas`);
check('recorded tests are reported truthfully as partial', st.tests_status === 'PARTIAL_ENVIRONMENT_BLOCKED_DPAPI' && st.tests?.blocker?.class === 'ENVIRONMENT_DPAPI_ACCESS_DENIED');
check('tests evidence is not misreported as full pass', st.tests?.phase3?.passed === 14 && st.tests?.phase3?.not_executed === 9);
check('adapter execution is hard-disabled', st.adapter?.execution_enabled === false && st.adapter?.external_target_execution === 'DISABLED' && st.adapter?.sop_execution === 'NOT_IMPLEMENTED');
check('no harness data or secret paths are exposed', !JSON.stringify(st).includes('runtimeevidence.key') && !JSON.stringify(st).includes('evidence.journal'));
check('no cybersecurity certification or DoD claim', st.no_claims?.some((c) => c.includes('No cybersecurity certification or DoD readiness is claimed')));

const ex = mod.execute({ approval: true, target: 'example.invalid', command: 'run' });
check('execute refuses even with approval/scope-like arguments', ex.ok === false && ex.error === 'EXTERNAL_TARGET_EXECUTION_DISABLED');
check('execute returns no target or tool result', !('result' in ex) && !('target' in ex));

// Synthetic source proves the adapter does not rely on the operator path.
const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-cyber-fixture-'));
fs.writeFileSync(path.join(fixture, 'LICENSE'), 'MIT License\n\nCopyright (c) 2026 Test\n', 'utf8');
fs.writeFileSync(path.join(fixture, 'README.md'), '# Synthetic Harness\n', 'utf8');
fs.mkdirSync(path.join(fixture, 'skills', 'fixture-skill'), { recursive: true });
fs.writeFileSync(path.join(fixture, 'skills', 'fixture-skill', 'SKILL.md'), '# Fixture Skill\n', 'utf8');
fs.mkdirSync(path.join(fixture, 'schemas'), { recursive: true });
fs.writeFileSync(path.join(fixture, 'schemas', 'fixture.schema.json'), '{}', 'utf8');
process.env.CIPHER_CYBER_SOP_HOME = fixture;
const synthetic = await mod.status({ fresh: true });
check('synthetic source is inspectable without the operator path', synthetic.available === true && synthetic.source?.license?.verified === true);
check('synthetic git absence is reported, not invented', synthetic.source?.git?.head === null && !!synthetic.source?.git?.error);
check('synthetic inventory is bounded to declared files', synthetic.inventory?.skill_count === 1 && synthetic.inventory?.schema_count === 1);
fs.rmSync(fixture, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });

const failed = checks.filter((c) => !c.ok);
fs.rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
console.log(`\n${failed.length ? 'CYBER_SOP_ADAPTER_PARTIAL' : 'CYBER_SOP_ADAPTER_ACCEPTED'} — ${checks.length - failed.length}/${checks.length}`);
if (failed.length) process.exitCode = 1;
