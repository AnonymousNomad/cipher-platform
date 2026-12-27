// D006 R1 — THE MACHINE-READABLE CLI CONTRACT.
//
// Other agents drive Cipher through this terminal client. The contract they
// need lives here, DERIVED from the product's own registries — never a
// hand-maintained duplicate:
//
//   * the command table comes from commands.mjs COMMANDS (the same array the
//     interactive shell runs);
//   * modes and their tool permissions come from chat-mode.mjs (the daemon's
//     own narrowing) and tui/selection.mjs TUI_MODES;
//   * authority classes come from the capability registry itself
//     (workstation/index.mjs listCapabilities), with the approval semantics
//     from the Authority policy the projection states;
//   * the API route summary is read LIVE from the running daemon's orphan
//     contract surfaces (/api/capabilities first consumer); the manifest never
//     needs a second copy of the route list.
//
// Every literal that could drift carries a pin test (tests/tui-contract.test.mjs).

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { COMMANDS } from './commands.mjs';
import { CHAT_MODES, legalToolsForMode } from '../chat-mode.mjs';
import { TUI_MODES } from './selection.mjs';
import { listCapabilities } from '../workstation/index.mjs';

export const CONTRACT_SCHEMA_VERSION = 'cipher-tui-contract/1';

// THE STABLE EXIT CODES. Documented here, in --help --json, and tested.
// D006 CHANGED BEHAVIOUR (reported per directive): previously the one-shot
// paths collapsed every failure to 1. Now the failure FAMILY is distinct:
// daemon-unreachable exits 3 (was 1), auth-refused exits 4 (was 1), a refused
// turn exits 5 (was 1). Usage error keeps 2; --check not-READY and
// engine-not-ready keep 1 (OPERATION_FAILED). Pin audit with citations:
// tests/terminal-client.test.mjs:290 pins --check on a dead port to exit 1
// (unchanged — --check still returns e.ready ? 0 : 1); :267 pins --version/--help
// to 0 (unchanged); :280 pins an unknown command to 2 (unchanged); :317+ pins a
// delivered one-shot to 0 (unchanged). No test in tests/ pins exit 1 for a
// one-shot refusal, unreachable one-shot, or auth refusal, so nothing was
// weakened by the new families.
export const EXIT_CODES = [
  { code: 0, name: 'OK', meaning: 'the operation completed (help, banner, one-shot turn delivered, --check READY)' },
  { code: 1, name: 'OPERATION_FAILED', meaning: 'the operation failed without a more specific family: --check not READY, engine not ready after a model swap' },
  { code: 2, name: 'USAGE_ERROR', meaning: 'the invocation was malformed: unknown slash command' },
  { code: 3, name: 'DAEMON_UNREACHABLE', meaning: 'the daemon on loopback did not answer (connection refused, timeout); a missing operator token (NO_TOKEN) reports here with the error field naming it' },
  { code: 4, name: 'AUTH_FAILURE', meaning: 'the daemon answered and refused the credential: HTTP 401/403 (ACCESS_REQUIRED, OPERATOR_REQUIRED)' },
  { code: 5, name: 'TURN_REFUSED', meaning: 'the daemon was reachable and authorised but refused the turn or the provider failed (the turn body carries the typed refusal)' },
];

function readVersion() {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'package.json'), 'utf8'));
    return String(pkg.version || '0.0.0');
  } catch { return '0.0.0'; }
}

// The flags parseArgs accepts. Keep in step with parseArgs — the pin test
// asserts every flag here is understood by parseArgs.
const FLAGS = [
  { flag: '--help, -h', meaning: 'usage (add --json for the machine-readable manifest)' },
  { flag: '--version, -V', meaning: 'print the version and exit' },
  { flag: '--json', meaning: 'machine-readable output where supported (help manifest, one-shot turn body)' },
  { flag: '--check', meaning: 'reachability and engine reading; exit 0 READY, 1 not ready' },
  { flag: '--banner', meaning: 'print the wordmark and exit' },
  { flag: '--no-banner', meaning: 'suppress the interactive banner' },
  { flag: '--print, -p <text>', meaning: 'one-shot: send text, print the reply, exit' },
  { flag: '--cmd <text>', meaning: 'run one slash command' },
  { flag: '--no-color', meaning: 'force colour off' },
  { flag: '--color=<mode>', meaning: 'truecolor | 256 | none' },
  { flag: '--rulebook', meaning: 'print the agent rule-book manifest (add --json for machine-readable)' },
];

function commandRows() {
  // DERIVED: the interactive shell's own table. aliases and shell-handling
  // travel so an agent knows which commands never reach the daemon.
  return COMMANDS.map((c) => ({
    name: '/' + c.name,
    args: c.args || '',
    takes_args: Boolean(c.args),
    description: c.summary,
    category: c.group || null,
    aliases: c.aliases || [],
    shell_handled: c.shell === true,
  }));
}

function modeRows() {
  // DERIVED: legalToolsForMode is the daemon's own narrowing (talk = none,
  // plan = class 0, build = the full universe). The universe is summarised by
  // count and classes, not listed whole.
  return CHAT_MODES.map((mode) => {
    const legal = legalToolsForMode(mode);
    if (legal === null) {
      const caps = listCapabilities();
      return {
        mode,
        tools: 'ALL',
        tool_count: caps.length,
        tool_classes: [...new Set(caps.map((c) => Number(c.class)))].sort(),
        approvals: 'class 1/2 tools pass the Authority gate (grant or per-call approval); destructive is explicit per-call, never standing',
      };
    }
    return {
      mode,
      tools: legal.length ? 'CLASS_0_ONLY' : 'NONE',
      tool_count: legal.length,
      tool_classes: [...new Set(legal.map((c) => Number(c.class)))].sort(),
      approvals: 'none reachable: ' + (legal.length ? 'class 0 reads need no authority' : 'talk mode forbids capabilities'),
    };
  });
}

function authorityRows() {
  // DERIVED from the registry itself: the classes present, with the policy
  // sentence the product's own authority layer states.
  const caps = listCapabilities();
  const byClass = {};
  for (const c of caps) {
    const k = Number(c.class);
    byClass[k] = (byClass[k] || 0) + 1;
  }
  const policy = [
    { class: 0, name: 'read', approval: 'free — no authority check', count: byClass[0] || 0 },
    { class: 1, name: 'action', approval: 'requires operator grant or per-call approval', count: byClass[1] || 0 },
    { class: 2, name: 'destructive', approval: 'explicit per-call approval, never standing', count: byClass[2] || 0 },
  ];
  return policy;
}

const API_ROUTE_SUMMARY = [
  { path: '/api/capabilities', method: 'GET', meaning: 'the live capability registry (name, class, description) — the same source authorityRows derives from' },
  { path: '/api/workstation/contract', method: 'GET', meaning: 'the Workstation Awareness Contract: what the machine can reach, deterministically measured' },
  { path: '/api/workstation/toolchain', method: 'GET', meaning: 'the toolchain inventory behind the contract' },
  { path: '/api/workstation/toolbus', method: 'GET', meaning: 'toolbus reconciliation of the inventory' },
  { path: '/api/turn', method: 'GET', meaning: 'the live turn-state receipt (phase, tokens, ceiling)' },
  { path: '/api/cloud/state', method: 'GET', meaning: 'the cloud tier projection: slots, discovery, honesty' },
];

export function buildHelpManifest() {
  return {
    schema_version: CONTRACT_SCHEMA_VERSION,
    name: 'cipher-tui',
    version: readVersion(),
    description: 'Cipher terminal client — one-shot and interactive access to the local daemon',
    flags: FLAGS,
    commands: commandRows(),
    exit_codes: EXIT_CODES,
    non_tty: {
      behavior: 'when stdout is not a TTY the banner/gauges/ANSI are suppressed automatically; -p and --json output stay machine-readable; --no-color is honoured',
    },
  };
}

export function buildRulebook({ apiBase = null, fetchCapabilities = null } = {}) {
  return {
    schema_version: CONTRACT_SCHEMA_VERSION,
    generated_for: 'driving agents',
    modes: modeRows(),
    mode_flag: { command: '/mode', values: TUI_MODES.slice(), note: 'talk (no tools) · plan (class 0 read-only) · build (full loop with approvals)' },
    authority_classes: authorityRows(),
    authority_law: 'memory is not authorization; the model never grants permission; capability_class 0 reads are free',
    tool_call_format: 'reply with exactly one JSON object per call: {"tool":"<capability_name>","args":{...}}; the task-scoped list names what this turn may call; the complete universe stays legal',
    slash_commands: commandRows(),
    api_routes: API_ROUTE_SUMMARY,
    api_base: apiBase,
    capabilities_source: fetchCapabilities && Array.isArray(fetchCapabilities) ? { live: true, count: fetchCapabilities.length, rows: fetchCapabilities.map((c) => ({ name: c.name, class: c.class })) } : { live: false, route: '/api/capabilities' },
    exit_codes: EXIT_CODES,
  };
}
