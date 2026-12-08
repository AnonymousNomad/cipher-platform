// What can a contained process READ?
//
// The boundary proven so far is about effects: no write outside the granted
// directory, no network. A read is not an effect, and an AppContainer token
// still carries the default read access of a packaged app, so the honest
// boundary statement needs this measured rather than assumed.
//
// It also answers a wiring question: whether node.exe is reachable from inside
// the container, which decides how an argv-vector command can be run there
// without handing a shell string to cmd.

import fs from 'node:fs';
import { runInAppContainer } from 'file:///E:/pc-manager/src/sandbox/appcontainer.mjs';

const commands = {
  workspace_file: 'type "E:\\pc-manager\\package.json"',
  system_root_listing: 'dir C:\\',
  program_files_node: 'dir "C:\\Program Files\\nodejs"',
  node_on_path: 'where node.exe',
  profile_root: 'dir "C:\\Users\\Grey_"',
  node_by_absolute_path: '"C:\\Program Files\\nodejs\\node.exe" --version',
  system_file_read: 'type C:\\Windows\\System32\\drivers\\etc\\hosts',
};

const result = {
  schema: 'cipher-phase08-read-probe/1',
  at: new Date().toISOString(),
  runs: {},
};

for (const [name, command] of Object.entries(commands)) {
  const run = runInAppContainer({ command, timeoutMs: 30000 });
  result.runs[name] = {
    command,
    ok: run.ok ?? null,
    exit_code: run.exit_code ?? null,
    timed_out: run.timed_out ?? null,
    stdout: String(run.stdout || '').slice(0, 400),
    stderr: String(run.stderr || '').slice(0, 400),
  };
}

fs.writeFileSync('E:/cipher-platform/evidence/phase-08-read-probe.json', JSON.stringify(result, null, 2) + '\n');
console.log(JSON.stringify(result, null, 2));
