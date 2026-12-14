// DESKTOP — structured Windows UI Automation (Capability A of the pre-RC
// desktop-intelligence slice).
//
// Hierarchy (per directive §5): NATIVE/UIA first; raw input is a separate
// high-authority operation, never the primary interface. Every operation
// reports which capability was used, the target, and truthful failure
// reasons. All mutating operations are class 1/2 and cross the normal
// Authority + assignment gates inside invoke() — nothing here bypasses them.
//
// Implementation: PowerShell + .NET UIAutomationClient (no new binary deps,
// present in Windows PowerShell 5.1 by default). UIA_UNAVAILABLE is reported
// truthfully when the assembly is missing (no silent fallback).

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { exec } from '../workstation/v0/proc.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PS_SCRIPT = path.join(HERE, 'ps', 'desktop-uia.ps1');

async function uia(args, timeoutMs = 30000) {
  const argv = ['powershell.exe', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass',
    '-File', PS_SCRIPT];
  for (const [k, v] of Object.entries(args)) {
    if (v === undefined || v === null) continue;
    argv.push(`-${k}`, String(v));
  }
  const r = await exec(argv[0], argv.slice(1), { timeoutMs });
  // PowerShell stdout is the JSON line (last non-empty line).
  const line = String(r.stdout || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean).pop();
  if (!line) {
    return { ok: false, capability: 'uia', error: 'UIA_NO_OUTPUT', detail: (r.stderr || '').slice(-300), exit: r.code };
  }
  try { return JSON.parse(line); } catch (e) {
    return { ok: false, capability: 'uia', error: 'UIA_PARSE_FAILED', detail: line.slice(0, 300) };
  }
}

let _uiaAvailable = null;
export async function desktop_status() {
  if (_uiaAvailable === null) {
    const r = await uia({ Mode: 'apps' }, 20000);
    _uiaAvailable = r.ok === true;
  }
  return {
    ok: true, op: 'desktop_status',
    uia_available: _uiaAvailable,
    backend: 'powershell-uiautomation (.NET UIAutomationClient)',
    raw_input_available: true, // requires class 2 authority; never used by default
    note: _uiaAvailable ? 'structured UIA is the primary desktop interface' : 'UIA_UNAVAILABLE — desktop structured operations will fail truthfully',
  };
}

// Read-only: enumerate visible top-level windows.
export async function desktop_apps() {
  return { op: 'desktop_apps', ...(await uia({ Mode: 'apps' })) };
}

// Read-only: bounded UIA tree of a window.
export async function desktop_inspect({ pid, title, depth } = {}) {
  return { op: 'desktop_inspect', ...(await uia({ Mode: 'inspect', Pid2: pid, Title: title, Depth: depth ?? 4 })) };
}

// Read-only: find an element by stable attributes.
export async function desktop_find({ pid, title, name, automation_id, depth } = {}) {
  return { op: 'desktop_find', ...(await uia({ Mode: 'find', Pid2: pid, Title: title, Name: name, AutomationId: automation_id, Depth: depth ?? 8 })) };
}

// Read-only: read name/value/state of a control.
export async function desktop_read({ pid, title, name, automation_id, depth } = {}) {
  return { op: 'desktop_read', ...(await uia({ Mode: 'read', Pid2: pid, Title: title, Name: name, AutomationId: automation_id, Depth: depth ?? 8 })) };
}

// MUTATING (class 1): invoke a control through UIA patterns.
export async function desktop_invoke({ pid, title, name, automation_id, depth } = {}) {
  return { op: 'desktop_invoke', ...(await uia({ Mode: 'invoke', Pid2: pid, Title: title, Name: name, AutomationId: automation_id, Depth: depth ?? 8 })) };
}

// MUTATING (class 1): set a supported value.
export async function desktop_set_value({ pid, title, name, automation_id, value, depth } = {}) {
  return { op: 'desktop_set_value', ...(await uia({ Mode: 'setvalue', Pid2: pid, Title: title, Name: name, AutomationId: automation_id, Value: value, Depth: depth ?? 8 })) };
}

// Read-only: bounded wait for a window of a process to appear.
export async function desktop_wait({ pid, timeout_ms } = {}) {
  const t = timeout_ms ?? 5000;
  return { op: 'desktop_wait', ...(await uia({ Mode: 'wait', Pid2: pid, TimeoutMs: t }, 20000 + t)) };
}

// Screen capture for a desktop context — delegates to the existing vision
// capture; reported truthfully as the vision backend, not a second capture
// stack.
export async function desktop_capture() {
  const vision = await import('./vision.mjs');
  const r = await vision.capture_screen();
  return { op: 'desktop_capture', capability: 'vision-capture', ...(r.ok === false ? { ok: false, error: r.error || 'CAPTURE_FAILED' } : { ok: true, vision: r }) };
}
