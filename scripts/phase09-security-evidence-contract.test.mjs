import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const evidence = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'evidence');
const read = (name) => JSON.parse(fs.readFileSync(path.join(evidence, name), 'utf8').replace(/^\uFEFF/, ''));

test('the bounded Security run remains intact and distinct from the unresolved adaptive run', () => {
  const run = read('phase-09-requester-audit-wake.json');
  const analysis = read('phase-09-requester-audit-egress.json');
  const wrapper = read('phase-09-requester-audit-run.json');
  const adaptiveRun = read('phase-09-wake-listener-wake.json');
  const adaptiveAnalysis = read('phase-09-wake-listener-wake-egress.json');

  assert.equal(run.security_audit_requested, true);
  assert.equal(run.at, '2026-12-12T02:33:59.310Z');
  assert.equal(analysis.etl, run.etl);
  assert.equal(analysis.security_events_read, 637);
  assert.equal(analysis.security_watched_events, 58);
  assert.equal(analysis.security_control_detected, true);
  assert.deepEqual(analysis.security_tree_external, []);
  assert.equal(analysis.socket_coverage_gate.kws_children_covered, 3);
  assert.equal(analysis.socket_coverage_gate.passed, true);
  assert.match(analysis.verdict, /^ZERO_EXTERNAL_TCP_OR_UDP_CONNECTION_ATTEMPTS_OBSERVED_IN_DAEMON_TREE/);
  assert.match(analysis.verdict, /other protocols NOT VERIFIED/);
  assert.equal(wrapper.restore.no_auditing_confirmed, true);
  assert.equal(wrapper.run_output_superseded_by.receipt, 'phase-09-requester-audit-egress.json');
  assert.equal(wrapper.run_output_superseded_by.run_record, 'phase-09-requester-audit-wake.json');

  assert.equal(adaptiveRun.security_audit_requested, false);
  assert.notEqual(adaptiveRun.etl, run.etl);
  assert.equal(adaptiveAnalysis.etl, adaptiveRun.etl);
  assert.deepEqual(adaptiveAnalysis.unresolved_external_route_lookups_with_tree_pid_in_context, ['2603:1030:807:3::1f']);
});
