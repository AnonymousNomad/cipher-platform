// TEMPORARY DIAGNOSTIC (Phase A.1): why did the contract test's WinForms
// window never enumerate? Spawns the same window with and without
// windowsHide and reports enumeration + activate-by-pid for each.
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';
process.env.CIPHER_COMPUTER_OVERLAY = 'off';
const computer = await import(pathToFileURL('E:/pc-manager/src/capabilities/computer.mjs').href);

async function trial(label, opts) {
  const title = 'Cipher CU Probe ' + label + ' ' + Date.now();
  const script = "Add-Type -AssemblyName System.Windows.Forms; $f = New-Object System.Windows.Forms.Form; $f.Text = '" + title + "'; $f.Show(); $t = New-Object System.Windows.Forms.Timer; $t.Interval = 12000; $t.Add_Tick({ $f.Close(); $t.Stop() }); $t.Start(); [System.Windows.Forms.Application]::Run()";
  const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script], { stdio: ['ignore', 'inherit', 'inherit'], ...opts });
  let exited = null;
  child.on('exit', (code, sig) => { exited = code; console.log(label + ': child exit', code, sig); });
  await new Promise((r) => setTimeout(r, 5000));
  const wl = await computer.windowList();
  const hit = (wl.windows || []).filter((w) => String(w.title).includes(title));
  console.log(label + ': child.pid=' + child.pid + ' exitedEarly=' + (exited !== null) + ' windowListCount=' + wl.count + ' probeWindowFound=' + hit.length + (hit.length ? ' ' + JSON.stringify(hit[0]) : ''));
  const act = await computer.appActivate({ pid: child.pid });
  console.log(label + ': activate-by-pid ->', JSON.stringify(act).slice(0, 260));
  try { child.kill(); } catch { /* gone */ }
  await new Promise((r) => setTimeout(r, 500));
}

await trial('windowsHide', { windowsHide: true });
await trial('noHide', { windowsHide: false });
computer.endComputerUse();
console.log('probe done');
