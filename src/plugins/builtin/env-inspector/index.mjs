// PLUGIN: env-inspector
//
// Reports the LOCAL toolchain - which tools are installed, which version
// each reports - so the operator can see what the machine can actually do.
// It runs version probes and nothing else: no network, no writes, no
// package manager, no install.
//
// Input  (stdin): { workspace, tools? }
// Output (stdout): one JSON object.

import { spawn } from 'node:child_process';

const TOOLS = [
  { name: 'git', args: ['--version'] },
  { name: 'node', args: ['--version'] },
  { name: 'python', args: ['--version'] },
  { name: 'dotnet', args: ['--version'] },
  { name: 'godot', args: ['--version'] },
  { name: 'cmake', args: ['--version'] },
  { name: 'cargo', args: ['--version'] },
  { name: 'go', args: ['version'] },
  { name: 'java', args: ['-version'] },
];

function probe(tool, timeoutMs = 8000) {
  return new Promise((resolve) => {
    const child = spawn(tool.name, tool.args, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    let err = '';
    const timer = setTimeout(() => {
      child.kill();
      resolve({ name: tool.name, installed: true, version: null, note: 'the probe timed out' });
    }, timeoutMs);
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { err += d; });
    child.once('error', (e) => {
      clearTimeout(timer);
      resolve({ name: tool.name, installed: false, version: null, note: 'not installed' });
    });
    child.once('close', () => {
      clearTimeout(timer);
      const text = (out + err).trim();
      const first = text.split(/\r?\n/).find((l) => l.trim()) || '';
      // The Microsoft Store execution alias answers with an INSTALL PROMPT
      // rather than a version. Reporting that as "python is installed" would
      // be false - the interpreter is not there.
      if (/Microsoft Store|was not found; run without arguments/i.test(text)) {
        resolve({ name: tool.name, installed: false, version: null, note: 'the PATH entry is a Microsoft Store alias, not an interpreter' });
        return;
      }
      resolve({
        name: tool.name,
        installed: true,
        version: first.trim().slice(0, 160) || null,
      });
    });
  });
}

const input = await new Promise((resolve) => {
  let buf = '';
  process.stdin.on('data', (d) => { buf += d; });
  process.stdin.on('end', () => {
    try { resolve(JSON.parse(buf || '{}')); } catch { resolve({}); }
  });
});

const wanted = Array.isArray(input.tools) && input.tools.length
  ? TOOLS.filter((t) => input.tools.includes(t.name))
  : TOOLS;

const results = [];
for (const tool of wanted) {
  results.push(await probe(tool));
}

const installed = results.filter((r) => r.installed).map((r) => r.name);
const missing = results.filter((r) => !r.installed).map((r) => r.name);

process.stdout.write(JSON.stringify({
  plugin: 'env-inspector',
  ok: true,
  checked_at: new Date().toISOString(),
  workspace: input.workspace ?? null,
  tools: results,
  installed,
  missing,
  summary: `${installed.length} of ${results.length} tool(s) present`,
}));
