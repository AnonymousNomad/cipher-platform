// Commissioning — governed-path compiler/toolchain fixtures + evidence.
// Every fixture runs through invoke() (Authority gate) → terminal_execute →
// real executable → captured result. Nothing is faked; failures are evidence.
//
// Run: node scripts/commission-fixtures.mjs

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { assertSafeCipherHome } from '../src/home-guard.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
process.env.CIPHER_HOME = process.env.CIPHER_HOME || 'E:\\CipherHome';
// The sandbox directory below is created BEFORE the first Cipher import, so
// the guard in src/config.mjs cannot protect this script. Check it here.
assertSafeCipherHome(process.env.CIPHER_HOME, 'commissioning fixtures');

const EV = path.join(ROOT, 'artifacts', 'commissioning');
fs.mkdirSync(EV, { recursive: true });

// sandbox fixtures under CipherHome (Cipher's own scope)
const FIX = path.join(process.env.CIPHER_HOME, 'sandbox', 'commissioning-fixtures');
fs.mkdirSync(FIX, { recursive: true });

const { invoke } = await import('../src/workstation/index.mjs');
const { toolchainInventory, reconcileToolBus } = await import('../src/workstation/v0/toolchain.mjs');
const { writeReceipt } = await import('../src/workstation/v0/receipt.mjs');

const results = { ts: new Date().toISOString(), fixtures: {}, inventory: null, reconcile: null };

// ---- 1. inventory + reconcile ---------------------------------------------
results.inventory = await toolchainInventory({ fresh: true });
const caps = (await import('../src/workstation/index.mjs')).listCapabilities().map((c) => c.name);
results.reconcile = reconcileToolBus(results.inventory, caps);
console.log(`inventory: ${results.inventory.counts.available}/${results.inventory.counts.total} available`);

// helper: governed terminal execution with approval
async function governed(argv, cwd) {
  const r = await invoke('terminal_execute', { env: 'windows', argv, cwd, approval: true });
  return r;
}

async function fixture(name, fn) {
  console.log(`[fixture] ${name} ...`);
  try {
    const r = await fn();
    results.fixtures[name] = r;
    console.log(`  -> ${r.pass ? 'PASS' : 'FAIL'} ${r.summary || ''}`);
  } catch (e) {
    results.fixtures[name] = { pass: false, error: String(e?.message || e) };
    console.log(`  -> ERROR ${e.message}`);
  }
}

// ---- 2. Node fixture: real script executed by real node --------------------
await fixture('node_execute', async () => {
  const dir = path.join(FIX, 'node');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, 'hello.js');
  fs.writeFileSync(file, "console.log('NODE_FIXTURE_OK', 6 * 7);\n");
  const r = await governed(['node.exe', file]);
  const out = r.ok ? r.result.stdout : '';
  return {
    pass: r.ok === true && out.includes('NODE_FIXTURE_OK 42'),
    summary: `exit=${r.ok ? r.result.code : r.error}`,
    argv: ['node.exe', file], out: out.slice(0, 200),
    evidence: r.ok ? { exit_code: r.result.code, timing_ms: r.timing_ms } : r.error,
  };
});

// ---- 3. Python fixture (only if python is available) ------------------------
const pyTool = results.inventory.tools.python;
if (pyTool?.availability === 'AVAILABLE') {
  await fixture('python_execute', async () => {
    const dir = path.join(FIX, 'py');
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, 'hello.py');
    fs.writeFileSync(file, "print('PYTHON_FIXTURE_OK', 2 ** 8)\n");
    const r = await governed(['py.exe', '-3', file]);
    const out = r.ok ? r.result.stdout : '';
    return {
      pass: r.ok === true && out.includes('PYTHON_FIXTURE_OK 256'),
      summary: `exit=${r.ok ? r.result.code : r.error}`,
      out: out.slice(0, 200),
      evidence: r.ok ? { exit_code: r.result.code } : r.error,
    };
  });
} else {
  results.fixtures.python_execute = { pass: false, skipped: 'python UNAVAILABLE in inventory' };
}

// ---- 4. Rust fixture: real cargo check on a minimal crate -------------------
const cargoTool = results.inventory.tools.cargo;
if (cargoTool?.availability === 'AVAILABLE') {
  await fixture('rust_check', async () => {
    const crate = path.join(FIX, 'hello_crate');
    const src = path.join(crate, 'src');
    fs.mkdirSync(src, { recursive: true });
    fs.writeFileSync(path.join(crate, 'Cargo.toml'), '[package]\nname = "hello_crate"\nversion = "0.1.0"\nedition = "2021"\n');
    fs.writeFileSync(path.join(src, 'main.rs'), 'fn main() { println!("RUST_FIXTURE_OK"); }\n');
    const r = await governed(['cargo.exe', 'check', '--offline'], crate);
    const out = r.ok ? r.result.stdout + r.result.stderr : '';
    return {
      pass: r.ok === true && /Finished|warning: unused/.test(out) && !/error\[E/.test(out),
      summary: `exit=${r.ok ? r.result.code : r.error}`,
      out: out.slice(-400),
      evidence: r.ok ? { exit_code: r.result.code } : r.error,
    };
  });
} else {
  results.fixtures.rust_check = { pass: false, skipped: 'cargo UNAVAILABLE' };
}

// ---- 5. C/C++ fixture: MSVC if present, else record MISSING_DEPENDENCY -----
const msvc = results.inventory.tools.msvc;
if (msvc?.availability === 'AVAILABLE' && msvc.path) {
  await fixture('msvc_compile', async () => {
    const dir = path.join(FIX, 'c');
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, 'hello.c');
    fs.writeFileSync(file, '#include <stdio.h>\nint main(void){ printf("C_FIXTURE_OK\\n"); return 0; }\n');
    const vcvars = path.join(msvc.health.vc_root, 'VC', 'Auxiliary', 'Build', 'vcvars64.bat');
    // cmd batch: vcvars then cl — still one argv vector to cmd /c via the bus
    const r = await governed(['cmd.exe', '/c', `"${vcvars}" >nul 2>&1 && cl /nologo /EHsc "${file}" /Fe:"${dir}\\hello.exe" >nul 2>&1 && "${dir}\\hello.exe"`]);
    const out = r.ok ? r.result.stdout : '';
    return {
      pass: r.ok === true && out.includes('C_FIXTURE_OK'),
      summary: `exit=${r.ok ? r.result.code : r.error}`,
      out: out.slice(0, 200),
    };
  });
} else {
  results.fixtures.msvc_compile = {
    pass: false,
    missing_dependency: 'MISSING_DEPENDENCY: MSVC VC.Tools (cl.exe) not installed — vswhere found no VC.Tools.x86.x64 component',
    recommendation: 'install via Visual Studio Build Tools if native Windows compilation becomes a Cipher workload; operator decides',
  };
}

// ---- 6. WSL fixture: gcc if the distro has it ------------------------------
const wslGcc = results.inventory.tools.wsl_gcc;
if (wslGcc?.availability === 'AVAILABLE') {
  await fixture('wsl_gcc_compile', async () => {
    const r = await invoke('terminal_execute', {
      env: 'wsl',
      argv: ['sh', '-c', 'printf "#include <stdio.h>\\nint main(){printf(\\"WSL_C_OK\\\\n\\");return 0;}" > /tmp/h.c && gcc /tmp/h.c -o /tmp/h && /tmp/h'],
      approval: true,
    });
    const out = r.ok ? r.result.stdout : '';
    return { pass: r.ok === true && out.includes('WSL_C_OK'), out: out.slice(0, 200) };
  });
} else {
  results.fixtures.wsl_gcc_compile = {
    pass: false,
    missing_dependency: 'MISSING_DEPENDENCY: gcc not found in WSL distro ' + (results.inventory.tools.wsl_distros?.version || '(none)'),
    recommendation: 'apt install build-essential inside the distro if Linux-native compilation becomes a Cipher workload; operator decides',
  };
}

// ---- 7. TypeScript: honest state (tsc not installed) ------------------------
const tsc = results.inventory.tools.tsc;
results.fixtures.typescript = tsc?.availability === 'AVAILABLE'
  ? { pass: null, note: 'available; fixture deferred' }
  : { pass: false, missing_dependency: 'MISSING_DEPENDENCY: TypeScript compiler not installed (npx --no-install tsc found nothing)' };

// ---- 8. Governed-refusal evidence: same fixture WITHOUT approval ------------
const refusal = await invoke('terminal_execute', { env: 'windows', argv: ['cmd.exe', '/c', 'echo should-not-run'], cwd: 'E:\pc-manager' });
results.fixtures.authority_refusal = {
  pass: refusal.ok === false && refusal.error === 'AUTHORITY_REQUIRED',
  summary: `model-originated execution refused: ${refusal.error}, need=${refusal.authority?.need}`,
};

// ---- save -------------------------------------------------------------------
const file = path.join(EV, 'commissioning-evidence.json');
fs.writeFileSync(file, JSON.stringify(results, null, 2));
console.log(`\nevidence -> ${file}`);
const passed = Object.values(results.fixtures).filter((f) => f.pass === true).length;
const failed = Object.values(results.fixtures).filter((f) => f.pass === false).length;
console.log(`fixtures: ${passed} passed, ${failed} failed/skipped`);
