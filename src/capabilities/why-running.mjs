// WHY IS THIS RUNNING - one read-only answer about a process or a port.
//
// The operator asked for a tool the models can use to answer "why is this
// running". The honest answer has two halves: what the process IS (image,
// command line, start time, parent, what it listens on) and whether CIPHER
// started it (the platform's own ownership receipts). The second half is the
// one a process list cannot give, and it is the one that matters.
//
// READ-ONLY. It never starts, stops or signals anything. It never reads a
// token file: the records it reads are ownership receipts, and anything that
// looks like a secret in a command line or a record is redacted first.

import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { CIPHER_HOME } from '../config.mjs';

const HEX_RUN = new RegExp('[0-9a-fA-F]{32,}', 'g');
const SECRET_FLAG = new RegExp('(--?(?:token|api-key|apikey|key|password|secret|authorization)(?:=|[ ]+))([^ ]+)', 'gi');

export function redact(text) {
  return String(text == null ? '' : text)
    .replace(SECRET_FLAG, '$1<redacted>')
    .replace(HEX_RUN, '<redacted>');
}

function psJson(script, timeout = 15000) {
  return new Promise((resolve) => {
    execFile('powershell.exe', ['-NoProfile', '-Command', script], { windowsHide: true, timeout, maxBuffer: 1048576 }, (err, stdout) => {
      if (err) return resolve(null);
      try { resolve(JSON.parse(String(stdout || '').trim())); } catch { resolve(null); }
    });
  });
}

function wmiDate(value) {
  const t = String(value || '');
  if (t.length < 14) return null;
  return t.slice(0, 4) + '-' + t.slice(4, 6) + '-' + t.slice(6, 8) + 'T' + t.slice(8, 10) + ':' + t.slice(10, 12) + ':' + t.slice(12, 14);
}

export async function processDetail(pid, deps = {}) {
  if (typeof deps.processDetail === 'function') return deps.processDetail(pid);
  const id = Number(pid);
  if (!Number.isInteger(id) || id <= 0) return null;
  const script = '$p = Get-CimInstance Win32_Process -Filter "ProcessId=' + id + '"; '
    + 'if (-not $p) { [ordered]@{ found = $false } | ConvertTo-Json -Compress } else { '
    + '$par = Get-CimInstance Win32_Process -Filter "ProcessId=$($p.ParentProcessId)"; '
    + '[ordered]@{ found = $true; pid = $p.ProcessId; name = $p.Name; command_line = $p.CommandLine; created = $p.CreationDate; '
    + 'parent_pid = $p.ParentProcessId; parent_name = if ($par) { $par.Name } else { $null }; ws_mb = [math]::Round($p.WorkingSetSize / 1MB, 1) } | ConvertTo-Json -Compress }';
  const j = await psJson(script);
  if (!j || j.found !== true) return null;
  return {
    pid: Number(j.pid) || id,
    name: j.name || null,
    command_line: j.command_line ? redact(j.command_line) : null,
    created: wmiDate(j.created),
    parent_pid: Number(j.parent_pid) || null,
    parent_name: j.parent_name || null,
    ws_mb: Number(j.ws_mb) || null,
  };
}

export function readOwnerRecords(home = CIPHER_HOME) {
  const out = [];
  const add = (file, role, seat) => {
    try {
      const j = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (!j || typeof j !== 'object' || !j.pid) return;
      out.push({
        pid: Number(j.pid),
        role,
        seat,
        source: file,
        exe: j.exe ? path.basename(String(j.exe)) : (j.image ? path.basename(String(j.image)) : null),
        model: j.model ? path.basename(String(j.model)) : null,
        started_at: j.started_at || null,
      });
    } catch { /* no record is an honest answer */ }
  };
  add(path.join(home, 'state', 'engine-owner.json'), 'the resident engine (production)', null);
  const seats = path.join(home, 'state', 'seats');
  try {
    for (const id of fs.readdirSync(seats)) {
      const file = path.join(seats, id, 'owner.json');
      if (fs.existsSync(file)) add(file, 'a sidecar seat engine', id);
    }
  } catch { /* no seats yet */ }
  return out;
}

export async function whyIsThisRunning({ pid, port, name } = {}, deps = {}) {
  const runtime = deps.runtime || await import('../workstation/v0/runtime.mjs');
  const procList = deps.processes ? await deps.processes() : await runtime.processes();
  const portList = deps.ports ? await deps.ports() : await runtime.ports();
  const top = Array.isArray(procList && procList.top) ? procList.top : [];
  const ports = Array.isArray(portList && portList.ports) ? portList.ports : [];
  const records = deps.ownerRecords ? await deps.ownerRecords() : readOwnerRecords(deps.home);

  let targetPid = Number.isInteger(Number(pid)) && Number(pid) > 0 ? Number(pid) : null;
  let resolvedBy = targetPid ? 'pid' : null;
  if (!targetPid && port != null && Number.isFinite(Number(port))) {
    const hit = ports.find((p) => Number(p.port) === Number(port));
    if (hit) { targetPid = Number(hit.pid); resolvedBy = 'port ' + Number(port); }
  }
  if (!targetPid && name) {
    const hit = top.find((p) => String(p.name || '').toLowerCase().includes(String(name).toLowerCase()));
    if (hit) { targetPid = Number(hit.pid); resolvedBy = 'name ' + String(name); }
  }
  if (!targetPid) {
    return {
      ok: false,
      error: 'TARGET_NOT_FOUND',
      detail: 'give a pid, a listening port, or the name of a running process',
      available: { processes: (procList && procList.availability) || null, ports: (portList && portList.availability) || null },
    };
  }

  const listed = top.find((p) => Number(p.pid) === targetPid) || null;
  const detail = await processDetail(targetPid, deps);
  if (!detail && !listed) {
    return { ok: false, error: 'PROCESS_NOT_RUNNING', pid: targetPid, detail: 'no process with that pid is running now' };
  }
  const listening = ports.filter((p) => Number(p.pid) === targetPid).map((p) => ({ port: Number(p.port), address: p.address == null ? null : p.address }));
  const record = records.find((r) => Number(r.pid) === targetPid) || null;
  const liveImage = detail && detail.name ? String(detail.name).toLowerCase() : null;
  const recordImage = record && record.exe ? String(record.exe).toLowerCase() : null;
  const imageMatches = record && liveImage && recordImage ? liveImage === recordImage : null;
  const startedByCipher = Boolean(record) && imageMatches !== false;

  let why;
  if (startedByCipher) {
    why = 'Cipher started it: ' + record.role + (record.seat ? ' (seat ' + record.seat + ')' : '')
      + (record.model ? ', model ' + record.model : '') + '.'
      + (imageMatches === null ? ' The record names this pid; the image could not be compared.' : '');
  } else if (record) {
    why = 'Cipher did not start this process: a stale ownership record names pid ' + targetPid
      + ' but the running image is ' + (detail && detail.name ? detail.name : 'different') + ' (pid reuse).';
  } else {
    why = 'Cipher did not start it: no ownership record names pid ' + targetPid + '. It was started outside the platform'
      + (detail && detail.parent_name ? ' by ' + detail.parent_name + ' (pid ' + detail.parent_pid + ')' : '')
      + (detail && detail.created ? ' at ' + detail.created : '') + '.';
  }

  return {
    ok: true,
    pid: targetPid,
    resolved_by: resolvedBy,
    name: (detail && detail.name) || (listed && listed.name) || null,
    command_line: (detail && detail.command_line) || null,
    started: (detail && detail.created) || null,
    parent_pid: (detail && detail.parent_pid) || null,
    parent_name: (detail && detail.parent_name) || null,
    working_set_mb: (detail && detail.ws_mb) || (listed && listed.ws_mb) || null,
    listening_ports: listening,
    started_by_cipher: startedByCipher,
    cipher_record: startedByCipher
      ? { role: record.role, seat: record.seat, exe: record.exe, model: record.model, started_at: record.started_at, record: record.source }
      : null,
    why,
  };
}
