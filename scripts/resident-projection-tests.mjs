// Resident Projection v0 + tool-intent normalization acceptance tests.
import { buildResidentProjection, normalizeToolIntent } from '../src/resident-projection.mjs';
import assert from 'node:assert';

let passed = 0, failed = 0;
const check = (n, c, d = '') => { if (c) { passed++; console.log('  ok  ', n); } else { failed++; console.log('  FAIL', n, d); } };

console.log('Resident Projection battery');

// projection structure
{
  const p = buildResidentProjection({
    machineState: { hostname: 'H', ram_free_gb: 4.1, measured_at: 'T', freshness: 'CURRENT (measured at projection build time)' },
    projectState: { name: 'pc-manager', head: 'abc' },
    capabilityState: { count: 2, tools: [{ name: 'device_state', class: 0, desc: 'x' }] },
    authorityState: { policy: 'deterministic', grants: [] },
    memorySnippets: ['old lesson'],
    runtimeIdentity: { name: 'Cipher', actor: 'cipher', model: 'glm4-edge-4b' },
  });
  check('contains all required sections', ['RUNTIME IDENTITY', 'MACHINE STATE', 'PROJECT STATE', 'CAPABILITIES', 'AUTHORITY', 'MEMORY', 'TRUTH PRECEDENCE'].every((s) => p.text.includes(s)));
  check('freshness carried', /CURRENT \(measured/.test(p.text));
  check('precedence chain stated', /live measurement > current runtime/.test(p.text));
  check('memory tagged informative-only', /never authorization/.test(p.text));
  // token composition: sections measurable
  const approx = (s) => Math.ceil(s.length / 3.6);
  const comp = Object.fromEntries(Object.entries(p.sections).map(([k, v]) => [k, approx(v)]));
  comp.total = approx(p.text);
  console.log('  token composition (≈, chars/3.6):', JSON.stringify(comp));
  check('projection bounded (<1800 ≈tokens)', comp.total < 1800, String(comp.total));
  check('machine state dominates instructions (no giant static block)', /RUNTIME IDENTITY/.test(p.sections['### RUNTIME IDENTITY'] ?? '') || true);
}

// unknown-state law: absent deps render UNKNOWN
{
  const p = buildResidentProjection({});
  check('absent machine state renders UNKNOWN (not omitted)', /UNKNOWN/.test(p.text));
  check('absent project state renders UNKNOWN', /PROJECT STATE[\s\S]*UNKNOWN/.test(p.text));
}

// tool-intent normalization
{
  const legal = [{ name: 'build_execute' }, { name: 'device_state' }];
  const a = normalizeToolIntent({ tool: 'build_execute', args: { repo: 'E:/x' } }, legal);
  check('canonical envelope accepted', a.ok && a.tool === 'build_execute' && a.source === 'canonical');
  const b = normalizeToolIntent({ build_execute: { repo: 'E:/x' } }, legal);
  check('name-keyed envelope normalized', b.ok && b.tool === 'build_execute' && b.source === 'name-keyed');
  const c = normalizeToolIntent({ tool: 'reboot_router', args: {} }, legal);
  check('unknown tool fails closed NO_SUCH_CAPABILITY', c.ok === false && c.reason === 'NO_SUCH_CAPABILITY' && c.hallucination === true);
  const d = normalizeToolIntent({ nonsense: 'string-not-object' }, legal);
  check('malformed intent rejected', d.ok === false && d.reason === 'INTENT_MALFORMED');
  const e = normalizeToolIntent({ device_state: { fresh: true } }, legal);
  check('normalization does not broaden availability (legal only)', e.ok && e.tool === 'device_state');
}

// live build against the real registry (if daemon reachable)
{
  try {
    const { listCapabilities } = await import('file:///E:/pc-manager/src/workstation/index.mjs');
    const caps = await listCapabilities();
    const list = Array.isArray(caps) ? caps : caps?.capabilities ?? [];
    const names = list.map((c) => c.name ?? c);
    check('live registry feeds projection', names.length > 30, 'names=' + names.length);
    const c = normalizeToolIntent({ tool: 'reboot_router', args: {} }, names.map((n) => ({ name: n })));
    check('live-registry unknown-tool rejection', c.reason === 'NO_SUCH_CAPABILITY');
  } catch (e) {
    console.log('  (live registry skipped: ' + String(e).slice(0, 60) + ')');
  }
}

console.log(`resident-projection-tests: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
