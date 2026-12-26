import { spawn } from 'node:child_process';
import fs from 'node:fs';
const SIGNAL = 'E:/CipherHome/state/computer-use-overlay.signal';
const PIDFILE = 'E:/CipherHome/state/computer-use-overlay.pid';
fs.writeFileSync(SIGNAL, String(Date.now()));
try { fs.unlinkSync(PIDFILE); } catch {}
const child = spawn('powershell.exe', ['-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-WindowStyle','Hidden','-File','E:/pc-manager/src/capabilities/ps/computer-overlay.ps1','-Signal',SIGNAL,'-PidFile',PIDFILE], { stdio: 'ignore', windowsHide: true });
child.unref();
await new Promise(r => setTimeout(r, 1200));
let alive = false;
try { const pid = Number(fs.readFileSync(PIDFILE,'utf8').trim()); alive = process.kill(pid, 0) === true; } catch {}
console.log(JSON.stringify({ daemon_spawn_pid: child.pid, pidfile_alive: alive }));