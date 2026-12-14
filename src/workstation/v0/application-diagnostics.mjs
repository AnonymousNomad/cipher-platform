import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { exec } from './proc.mjs';
import { classifyToolNeed } from '../../task-context.mjs';

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'ps', 'application-diagnostics.ps1');
const NAME_RE = /^[\p{L}\p{N}][\p{L}\p{N} ._+&'()\-]{1,79}$/u;
const GENERIC_NAMES = new Set(['app', 'application', 'program', 'software', 'it', 'this', 'that']);

export function normalizeApplicationQuery(value) {
  if (typeof value !== 'string') return null;
  let name = value.trim().replace(/^(?:my|the)\s+/i, '').trim();
  name = name.replace(/\s+(?:(?:windows|desktop)\s+)?(?:app|application|program)$/i, '').trim();
  if (name.length < 2 || name.length > 80 || !NAME_RE.test(name) || GENERIC_NAMES.has(name.toLowerCase())) return null;
  return name;
}

export function extractCliDiagnosticRequest(message) {
  const raw = String(message || '');
  if (!/\bcodex(?:\s+cli)?\b/i.test(raw)) return null;
  if (!/\b(?:terminal|command[- ]line|cli|tui|bootstrap|account\s*\/\s*read|workspace routing)\b/i.test(raw)) return null;
  if (!/\b(?:fail(?:ed|ing|ure)?|error|won['’]?t|wouldn['’]?t|will not|doesn['’]?t|does not|can['’]?t|cannot|not\s+(?:launch(?:ing)?|start(?:ing)?|open(?:ing)?)|unable to|crash(?:ed|ing)?)\b/i.test(raw)) return null;
  const errorCode = raw.match(/\bcode\s*[:=]?\s*(-\d{3,8})\b/i)?.[1] || null;
  const accountRead = /account\s*\/\s*read/i.test(raw);
  const routing = /workspace routing discovery/i.test(raw);
  const tui = /tui bootstrap/i.test(raw);
  return {
    name: 'codex',
    label: 'Codex CLI',
    errorCode,
    observedStage: tui && accountRead && routing
      ? 'TUI bootstrap → account/read → workspace routing discovery'
      : (tui ? 'TUI bootstrap' : (accountRead ? 'account/read' : 'CLI startup')),
  };
}

export function formatCliDiagnostic(request, probe) {
  const lines = [
    `This is a ${request?.label || 'command-line'} startup failure, not a Windows Start-menu/app-registration diagnosis.`,
    `Observed in the error you supplied: ${request?.observedStage || 'CLI startup'}.`,
  ];
  if (request?.errorCode) lines.push(`Reported error code: ${request.errorCode}.`);
  lines.push('That identifies the failing boundary from the supplied text; it does not establish the root cause.');
  if (probe?.availability === 'AVAILABLE') {
    lines.push(`Read-only CLI probe: ${probe.version || 'version not reported'} at ${probe.path || 'path not reported'}.`);
  } else if (probe?.availability === 'UNAVAILABLE') {
    lines.push(`Read-only CLI probe: no executable was found on PATH (${probe.error || 'NOT_FOUND'}).`);
  } else if (probe?.availability === 'UNKNOWN') {
    const exit = Number.isInteger(probe.probe_exit_code) ? `; exit code ${probe.probe_exit_code}` : '';
    const output = typeof probe.probe_output_present === 'boolean'
      ? `; ${probe.probe_output_present ? 'output was returned but not recognized' : 'no output was returned'}`
      : '';
    lines.push(`Read-only CLI probe: an executable was found, but its version could not be verified (${probe.error || probe.probe_error || 'UNKNOWN'}${exit}${output}).`);
  } else {
    lines.push(`Read-only CLI probe did not complete (${probe?.error || probe?.availability || 'UNKNOWN'}).`);
  }
  lines.push('The probe did not open the TUI, read credentials, or change files. Cause remains UNKNOWN; no repair has been made.');
  return lines.join('\n');
}

function isDiagnosticContinuation(text) {
  const value = String(text || '').trim().replace(/[?!.]+$/, '').trim();
  return /^(?:(?:can|could|would) you\s+)?(?:diagnose|check|inspect|figure out|find out|continue|try again|fix)\s+(?:it|that|this)?(?:\s+(?:and\s+)?(?:find out why|figure out why|what happened|what you found))?(?:\s+and\s+fix\s+(?:it|that|this))?$/i.test(value)
    || /^(?:well|status|any update|what did you find|did you actually check|have you checked)$/i.test(value);
}

export function extractApplicationQuery(message) {
  const original = String(message || '');
  if (extractCliDiagnosticRequest(original)) return null;
  const raw = original
    .split(/\b(?:here(?:'s| is)\s+(?:the\s+)?(?:code|error|output)|unsent\s+draft|error\s*:)/i, 1)[0]
    .replace(/^\s*(?:please\s+)?(?:(?:can|could|would)\s+you\s+)?(?:please\s+)?(?:help me\s+)?(?:diagnose|inspect|check|figure out|find out)\s+/i, '')
    .replace(/\s+/g, ' ');
  const verbs = '(?:launch(?:ing)?|lauch|open(?:ing)?|start(?:ing)?|run(?:ning)?)';
  const failures = "(?:won['’]?t|wont|doesn['’]?t|doesnt|isn['’]?t|isnt|not)";
  const whyFirst = new RegExp(`\\bwhy\\s+${failures}\\s+(.{2,80}?)\\s+${verbs}\\b`, 'i');
  const appFirst = new RegExp(`\\b(?!(?:i|you|we|they|he|she|it|this|that)\\b)(.{2,80}?)\\s+${failures}\\s+${verbs}\\b`, 'i');
  let match = raw.match(whyFirst) || raw.match(appFirst);
  if (!match) return null;

  let candidate = (match[1] || match[2] || '').trim();
  candidate = candidate.replace(/^(?:please\s+)?(?:(?:can|could|would)\s+you\s+)?(?:(?:help me|check|figure out|find out)\s+)?why\s+/i, '');
  candidate = candidate.replace(/^.*\bwhy\s+/i, '').trim();
  candidate = candidate.replace(/\s+(?:will|can|could|should|might|may|be|keep|continue)$/i, '').trim();
  return normalizeApplicationQuery(candidate);
}

// Resolve an explicit evidence challenge only against the immediately preceding
// diagnostic thread. History supplies a validated subject, never proof or a grant:
// the router must obtain a fresh result through the existing Authority broker.
export function resolveDiagnosticFollowup(message, turns) {
  if (!Array.isArray(turns)) return null;
  const verification = classifyToolNeed(message).signals.verification_followup;
  if (!verification && !isDiagnosticContinuation(message)) return null;
  for (const turn of turns.slice(-8).reverse()) {
    if (turn?.intent === 'cli_diagnosis') {
      const request = extractCliDiagnosticRequest(turn.operator);
      return request ? { kind: 'cli', request, message: turn.operator } : null;
    }
    if (turn?.intent === 'application_diagnosis' || turn?.intent === 'application_verification') {
      const cli = extractCliDiagnosticRequest(turn.operator);
      if (cli) return { kind: 'cli', request: cli, message: turn.operator };
      const name = extractApplicationQuery(turn.operator);
      return name ? { kind: 'application', name, message: turn.operator } : null;
    }
    // Walk past only an interrupted continuation from the same diagnostic
    // thread. Any unrelated conversation ends recovery of the old subject.
    if (turn?.intent === 'model' && isDiagnosticContinuation(turn.operator)
        && /thinking ended|did not complete|could not complete|incomplete/i.test(String(turn.reply || ''))) continue;
    return null;
  }
  return null;
}

export function resolveInspectionFollowup(message, turns) {
  const resolved = resolveDiagnosticFollowup(message, turns);
  return resolved?.kind === 'application' ? { name: resolved.name, message: resolved.message } : null;
}

export async function inspectApplication(value) {
  const name = normalizeApplicationQuery(value);
  if (!name) return { availability: 'INVALID_QUERY', application: null };

  const result = await exec('powershell.exe', [
    '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass',
    '-File', SCRIPT, '-ApplicationName', name,
  ], { timeoutMs: 20000, maxBuffer: 256 * 1024 });

  if (result.code !== 0) {
    return { availability: 'UNKNOWN', application: name, reason: result.error || 'DIAGNOSTIC_FAILED' };
  }
  try {
    const report = JSON.parse(result.stdout);
    if (report?.application !== name || !Array.isArray(report?.start_menu) || !Array.isArray(report?.installations)
        || !Array.isArray(report?.running_processes) || !Array.isArray(report?.recent_events)) {
      return { availability: 'UNKNOWN', application: name, reason: 'INVALID_DIAGNOSTIC_RESPONSE' };
    }
    return report;
  } catch {
    return { availability: 'UNKNOWN', application: name, reason: 'INVALID_DIAGNOSTIC_RESPONSE' };
  }
}

export function formatApplicationDiagnosis(name, report) {
  if (report?.availability !== 'AVAILABLE') {
    return `I could not complete the read-only Windows check for ${name} (${report?.reason || report?.availability || 'UNKNOWN'}). I do not know the cause yet.`;
  }

  const lines = [`Read-only Windows check for ${name} (observed ${report.observed_at || 'time not reported'}).`];
  lines.push(report.start_menu.length
    ? `Start menu: registered as ${report.start_menu.map((entry) => entry.name).join(', ')}.`
    : 'Start menu: no matching registration found.');
  lines.push(report.installations.length
    ? `Installed registration: ${report.installations.map((entry) => `${entry.name}${entry.version && !entry.name.endsWith(entry.version) ? ` ${entry.version}` : ''}`).join(', ')}.`
    : 'Installed registration: no matching uninstall record found.');
  lines.push(report.running_processes.length
    ? `Process: ${report.running_processes.length} matching process(es) were present at inspection.`
    : 'Process: no matching process was running at inspection.');

  if (report.recent_events.length) {
    const events = report.recent_events.map((event) => `${event.event_name || `Windows event ${event.id}`} at ${event.time}`).join('; ');
    lines.push(`Recent Windows application events: ${events}.`);
  } else {
    lines.push('Recent Windows application events: no matching crash/hang records were returned for the lookback window.');
  }

  const signatures = report.app_log?.signatures || [];
  if (signatures.length) {
    lines.push(`Application log signatures: ${signatures.map((entry) => `${entry.code} (${entry.count} occurrence${entry.count === 1 ? '' : 's'})`).join(', ')}.`);
  } else if (report.app_log?.status === 'NOT_FOUND') {
    lines.push('Application log: no bounded diagnostic log was found beside the registered application.');
  } else if (report.app_log?.status === 'UNREADABLE') {
    lines.push('Application log: a diagnostic log was found but could not be read.');
  }

  const codes = new Set(signatures.map((entry) => entry.code));
  if (codes.has('ICU_DATA_FORMAT_INVALID')) {
    lines.push('Evidence places this startup failure at Chromium/Electron ICU-data initialization (U_INVALID_FORMAT_ERROR). It does not establish whether the data file is damaged or mismatched with the application package.');
  } else if (report.recent_events.some((event) => event.event_name === 'AppHangTransient')) {
    lines.push('Windows recorded an application hang, not a proven crash cause. The hang record alone does not identify why startup stalled.');
  } else if (!signatures.length && !report.recent_events.length) {
    lines.push('Cause: UNKNOWN. The registration and process snapshot do not explain why the application failed to open.');
  } else {
    lines.push('The available records identify symptoms, not a confirmed root cause.');
  }
  lines.push('This inspection did not launch or modify the application.');
  return lines.join('\n');
}
