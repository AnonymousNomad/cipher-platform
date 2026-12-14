import { execFile, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Workshop — read-only workstation telemetry.
//
// This is Cipher's BODY. It answers: what is this machine actually doing?
//
// THE TRUTH LAW
// --------------
// Every reading is a tri-state, never a bare number:
//
//   { state: 'VALUE',        value: 42, unit: '%', source: 'typeperf' }
//   { state: 'UNAVAILABLE',  reason: 'probe failed: ...' }
//   { state: 'UNSUPPORTED',  reason: 'NVML refused to initialise (WDDM)' }
//   { state: 'STALE',        value: 42, age_ms: 91000, reason: 'older than the poll window' }
//
// A sensor that is ABSENT and a sensor reading ZERO are different facts.
// Windows makes this easy to get wrong, so it is made explicit here:
//   - `os.loadavg()` always returns [0,0,0] on Windows and is never used.
//   - `MSAcpi_ThermalZoneTemperature` is a MOTHERBOARD zone, not CPU package.
//   - nvidia-smi's NVML failure means UNSUPPORTED, not 0% GPU.
//   - `Win32_Processor.LoadPercentage` is unreliable; the PDH counter is used.
//
// COST LAW
// --------
// A cold `typeperf` is ~10 s and a powershell.exe spawn is 400-600 ms before
// any query runs. So the counters are read through ONE long-lived typeperf
// process, refreshed on a slow cadence, and everything else is sampled
// cheaply (os module, statfs, /proc-free pure Node).

const POLL_INTERVAL_MS = 5000;

// --- tri-state helpers -----------------------------------------------------
const VALUE = (value, unit, source, extra = {}) => ({ state: 'VALUE', value, unit, source, ...extra });
const UNAVAILABLE = (reason, source) => ({ state: 'UNAVAILABLE', reason, source });
const UNSUPPORTED = (reason, source) => ({ state: 'UNSUPPORTED', reason, source });
const STALE = (value, age_ms, reason, source) => ({ state: 'STALE', value, age_ms, reason, source });

// --- long-lived counter reader --------------------------------------------
// typeperf in report mode streams one line per sample. One process, polled.
// typeperf writes PDH-CSV 4.0:
//
//   (PDH-CSV 4.0)
//   "\\HOST\Processor Information(_Total)\% Processor Time","\HOST\Memory\Available MBytes"
//   "10/22/2026 08:46:04.940","18.118898","4207.000000"
//
// The header names the columns, and a wildcard counter (Network Interface(*))
// expands to ONE COLUMN PER INSTANCE. So values must be read BY COLUMN INDEX
// from the header — scanning the line for a counter name would be wrong the
// moment a wildcard counter is present.
function splitCsvLine(line) {
  const cells = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') { cur += '"'; i++; } else { inQuotes = false; }
      } else cur += ch;
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      cells.push(cur);
      cur = '';
    } else cur += ch;
  }
  cells.push(cur);
  return cells;
}

class CounterReader {
  constructor() {
    this.proc = null;
    this.buffer = '';
    this.samples = [];
    this.columns = [];
    this.startedAt = 0;
    this.error = null;
  }

  start(counters) {
    this.stop();
    this.samples = [];
    this.columns = [];
    this.error = null;
    const args = [...counters, '-si', '1', '-sc', '1000000'];
    try {
      this.proc = spawn('typeperf.exe', args, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    } catch (err) {
      this.error = String(err?.message || err);
      return;
    }
    this.startedAt = Date.now();
    this.proc.stdout.on('data', (chunk) => {
      this.buffer += chunk.toString();
      const lines = this.buffer.split(/\r?\n/);
      this.buffer = lines.pop() || '';
      for (const raw of lines) {
        const line = raw.trim();
        if (!line) continue;
        if (line.startsWith('(PDH-CSV')) continue;
        if (/^\(Exiting|^The command completed/i.test(line)) continue;
        const cells = splitCsvLine(line);
        if (cells.length < 2) continue;
        // The header row names the columns.
        if (!this.columns.length) {
          this.columns = cells.slice(1).map((c) => c.replace(/^\\[^\\]+\\?/, '').trim());
          continue;
        }
        // A data row: first cell is the timestamp, the rest are values.
        const values = cells.slice(1).map((c) => {
          const n = Number(c);
          return Number.isFinite(n) ? n : null;
        });
        if (!values.some((v) => v !== null)) continue;
        this.samples.push({ at: Date.now(), values });
        if (this.samples.length > 40) this.samples.shift();
      }
    });
    this.proc.stderr.on('data', (c) => {
      const t = c.toString();
      if (t.trim()) this.error = t.trim().slice(0, 200);
    });
    this.proc.on('error', (err) => { this.error = String(err?.message || err); });
    this.proc.on('exit', () => { this.proc = null; });
  }

  stop() {
    if (this.proc) {
      try { this.proc.kill(); } catch { /* already gone */ }
      this.proc = null;
    }
  }

  // The LAST complete sample. The first sample of a rate counter is
  // meaningless, so it is discarded.
  latest() {
    if (!this.samples.length) return null;
    if (this.samples.length === 1) return null;
    return this.samples[this.samples.length - 1];
  }

  age() {
    const s = this.latest();
    return s ? Date.now() - s.at : null;
  }
}

const COUNTERS = [
  '\\Processor Information(_Total)\\% Processor Time',
  '\\Memory\\Available MBytes',
  '\\Memory\\Pages/sec',
  '\\Network Interface(*)\\Bytes Total/sec',
  '\\PhysicalDisk(_Total)\\Disk Bytes/sec',
];

const counter = new CounterReader();
let counterStarted = false;

// --- one-shot probes -------------------------------------------------------
function run(file, args, timeoutMs = 12000) {
  return new Promise((resolve) => {
    const started = Date.now();
    let child;
    try {
      child = execFile(file, args, { timeout: timeoutMs, windowsHide: true, maxBuffer: 4 * 1024 * 1024, encoding: 'utf8' }, (err, stdout, stderr) => {
        resolve({
          ok: !(err && (err.killed || err.signal)),
          code: typeof err?.code === 'number' ? err.code : err ? -1 : 0,
          stdout: String(stdout || ''),
          stderr: String(stderr || ''),
          ms: Date.now() - started,
          error: err ? String(err.message || err).slice(0, 200) : null,
        });
      });
    } catch (err) {
      resolve({ ok: false, code: -1, stdout: '', stderr: '', ms: Date.now() - started, error: String(err?.message || err) });
      return;
    }
    child.on('error', (e) => resolve({ ok: false, code: -1, stdout: '', stderr: '', ms: Date.now() - started, error: String(e?.message || e) }));
  });
}

function parseTypeperfLine(line) {
  const cleaned = line.replace(/^"|"$/g, '').replace(/,/g, '');
  const m = cleaned.match(/(\S+)\s+([\d.]+)\s*$/);
  if (!m) return null;
  return { name: m[1], value: Number(m[2]) };
}

// Read a counter by name from the current sample, using the HEADER to map
// names to column indexes. A wildcard counter contributes many columns; the
// first match wins, and for a rate the SUM across instances is the honest
// total (network bytes/sec is per-interface and must be summed).
function counterValue(counterName, { sum = false } = {}) {
  const s = counter.latest();
  if (!s || !counter.columns.length) return null;
  const needle = counterName.toLowerCase();
  const hits = [];
  for (let i = 0; i < counter.columns.length; i++) {
    if (counter.columns[i].toLowerCase().includes(needle)) {
      const v = s.values[i];
      if (typeof v === 'number') hits.push(v);
    }
  }
  if (!hits.length) return null;
  return sum ? hits.reduce((a, b) => a + b, 0) : hits[0];
}

// --- signals ----------------------------------------------------------------
// Wait for the counter to produce its first USABLE sample. The first sample
// of a rate counter is meaningless, so we need at least two.
async function waitForSample(timeoutMs = 4000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (counter.latest()) return true;
    await new Promise((r) => setTimeout(r, 120));
  }
  return false;
}

export async function readSignals({ force = false } = {}) {
  const now = Date.now();

  if (!counterStarted || force) {
    counter.start(COUNTERS);
    counterStarted = true;
  }
  if (!counter.latest()) await waitForSample();

  const out = {};

  // CPU load — from the PDH counter, never from Win32_Processor.LoadPercentage.
  const cpu = counterValue('% Processor Time');
  const cpuAge = counter.age();
  out.cpu_load_pct = cpu === null
    ? UNAVAILABLE(counter.error || 'no counter sample yet', 'typeperf')
    : cpuAge !== null && cpuAge > POLL_INTERVAL_MS * 4
      ? STALE(cpu, cpuAge, 'older than the poll window', 'typeperf')
      : VALUE(Math.round(cpu), '%', 'typeperf: \\Processor Information(_Total)\\% Processor Time');

  // Memory — pure Node, no probe cost.
  const totalMem = os.totalmem();
  const freeMem = os.freemem();
  out.ram_total_gb = VALUE(Number((totalMem / 1073741824).toFixed(1)), 'GB', 'os.totalmem');
  out.ram_free_gb = VALUE(Number((freeMem / 1073741824).toFixed(1)), 'GB', 'os.freemem');
  out.ram_used_pct = VALUE(Math.round(((totalMem - freeMem) / totalMem) * 100), '%', 'os');
  const pagesSec = counterValue('Pages/sec');
  out.memory_pressure_pages_sec = pagesSec === null
    ? UNAVAILABLE('no counter sample yet', 'typeperf')
    : VALUE(Math.round(pagesSec), 'pages/s', 'typeperf: \\Memory\\Pages/sec');

  // Disk — pure Node, async statfs. `bavail`, not `bfree` (the latter counts
  // space reserved for the superuser and understates what a user can write).
  try {
    const st = await fs.promises.statfs('E:\\');
    const free = st.bavail * st.bsize;
    const total = st.blocks * st.bsize;
    out.disk_free_gb = VALUE(Number((free / 1073741824).toFixed(1)), 'GB', 'fs.statfs(E:\\)');
    out.disk_total_gb = VALUE(Number((total / 1073741824).toFixed(1)), 'GB', 'fs.statfs(E:\\)');
    out.disk_used_pct = VALUE(Math.round(((total - free) / total) * 100), '%', 'fs.statfs');
  } catch (err) {
    out.disk_free_gb = UNAVAILABLE(String(err?.message || err), 'fs.statfs');
  }

  // Network — per-interface rates from the counter, summed across instances.
  const net = counterValue('Bytes Total/sec', { sum: true });
  out.network_bytes_per_sec = net === null
    ? UNAVAILABLE('no counter sample yet', 'typeperf')
    : VALUE(Math.round(net), 'B/s', 'typeperf: \\Network Interface(*)\\Bytes Total/sec');

  // GPU — nvidia-smi. On this machine NVML refuses to initialise under WDDM,
  // which is UNSUPPORTED, not zero.
  const nv = await run('nvidia-smi.exe', ['--query-gpu=utilization.gpu,temperature.gpu,memory.used,memory.total,power.draw', '--format=csv,noheader,nounits'], 10000);
  if (/Failed to initialize NVML/i.test(nv.stdout + nv.stderr)) {
    out.gpu = UNSUPPORTED('NVML refused to initialise (WDDM) — GPU telemetry is not available on this host', 'nvidia-smi');
  } else if (!nv.ok) {
    out.gpu = UNAVAILABLE(nv.error || `exit ${nv.code}`, 'nvidia-smi');
  } else {
    const row = nv.stdout.trim().split(/\r?\n/)[0];
    const [util, temp, used, total, power] = (row || '').split(',').map((s) => Number(s.trim()));
    out.gpu = Number.isFinite(util)
      ? {
          state: 'VALUE',
          source: 'nvidia-smi',
          unit: 'mixed',
          value: {
            utilization_pct: util,
            temperature_c: Number.isFinite(temp) ? temp : null,
            vram_used_mb: Number.isFinite(used) ? used : null,
            vram_total_mb: Number.isFinite(total) ? total : null,
            power_w: Number.isFinite(power) ? power : null,
          },
        }
      : UNAVAILABLE('could not parse nvidia-smi output', 'nvidia-smi');
  }

  // CPU package temperature — genuinely NOT available read-only here. The
  // motherboard thermal zone is a different sensor and is labelled as such.
  out.cpu_package_temp_c = UNSUPPORTED(
    'no read-only CPU package sensor on this host (the ACPI thermal zone is a motherboard zone, not the package)',
    'none',
  );

  // Power plan — real, cheap, authoritative.
  const pc = await run('powercfg.exe', ['/getactivescheme'], 8000);
  if (!pc.ok) {
    out.power_plan = UNAVAILABLE(pc.error || 'powercfg failed', 'powercfg');
  } else {
    const m = pc.stdout.match(/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i);
    out.power_plan = VALUE(m ? m[1] : 'unknown', 'guid', 'powercfg /getactivescheme', { name: pc.stdout.trim().split(/\r?\n/).pop() || null });
  }

  // Battery / AC.
  const bat = await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', 'Get-CimInstance Win32_Battery | Select-Object -ExpandProperty EstimatedChargeRemaining'], 15000);
  if (!bat.ok || !bat.stdout.trim()) {
    out.battery_pct = UNAVAILABLE(bat.error || 'no Win32_Battery instance (desktop or no battery)', 'WMI Win32_Battery');
  } else {
    out.battery_pct = VALUE(Number(bat.stdout.trim()), '%', 'WMI Win32_Battery.EstimatedChargeRemaining');
  }

  // AC / charging state. The root\wmi BatteryStatus class is the one that
  // says whether the machine is on mains, which matters more than the raw
  // percentage (a machine on AC can sit at a low percentage legitimately).
  const ac = await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', "$b = Get-CimInstance -Namespace root/wmi -ClassName BatteryStatus | Select-Object -First 1; if ($b) { \"$($b.PowerOnline)|$($b.Charging)|$($b.Discharging)\" }"], 15000);
  if (!ac.ok || !ac.stdout.trim()) {
    out.ac_state = UNAVAILABLE(ac.error || 'no BatteryStatus instance', 'WMI root/wmi BatteryStatus');
  } else {
    const [online, charging, discharging] = ac.stdout.trim().split('|');
    out.ac_state = VALUE(
      {
        on_ac: online === 'True',
        charging: charging === 'True',
        discharging: discharging === 'True',
      },
      'flags',
      'WMI root/wmi BatteryStatus',
    );
  }

  // Top processes by working set — real, via the existing workstation probe.
  const sampledAt = new Date(now).toISOString();

  return {
    schema: 'cipher-workshop-telemetry/1',
    sampled_at: sampledAt,
    signals: out,
  };
}

// Top processes by CPU, read from the WMI performance class (Process V2 is
// PID-safe). Expensive (~1-2 s), so it is NOT on the fast path.
export async function topProcesses(limit = 5) {
  const script = `Get-CimInstance Win32_PerfFormattedData_PerfProc_Process | Where-Object { $_.IDProcess -gt 0 -and $_.Name -ne '_Total' } | Sort-Object -Property PercentProcessorTime -Descending | Select-Object -First ${limit} IDProcess,Name,PercentProcessorTime,WorkingSet | ConvertTo-Json -Compress`;
  const r = await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], 25000);
  if (!r.ok || !r.stdout.trim()) {
    return { state: 'UNAVAILABLE', reason: r.error || 'no output', source: 'WMI Win32_PerfFormattedData_PerfProc_Process' };
  }
  let parsed;
  try {
    parsed = JSON.parse(r.stdout.trim());
  } catch (err) {
    return { state: 'UNAVAILABLE', reason: 'could not parse WMI output', source: 'WMI Win32_PerfFormattedData_PerfProc_Process' };
  }
  const list = Array.isArray(parsed) ? parsed : [parsed];
  const cores = os.cpus().length || 1;
  return {
    state: 'VALUE',
    source: 'WMI Win32_PerfFormattedData_PerfProc_Process',
    unit: 'mixed',
    value: list.map((p) => ({
      pid: p.IDProcess,
      name: p.Name,
      // WMI's PercentProcessorTime is per-CPU, so a busy process can exceed
      // 100. It is normalised to whole-machine percent so it can be compared
      // with the load counter.
      cpu_pct: Math.round((Number(p.PercentProcessorTime || 0) / cores) * 10) / 10,
      cpu_pct_raw: Number(p.PercentProcessorTime || 0),
      working_set_mb: Number((Number(p.WorkingSet || 0) / 1048576).toFixed(1)),
    })),
  };
}

export function stopTelemetry() {
  counter.stop();
  counterStarted = false;
}
