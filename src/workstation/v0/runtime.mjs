import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { exec } from './proc.mjs';
import { recentDecisions, grants } from '../../authority.mjs';
import { health as covertHealth, system as covertSystem, models as covertModels } from '../../engine/covert-client.mjs';

const PS_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'ps');

async function psJson(script, timeoutMs = 25000) {
  const r = await exec('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', path.join(PS_DIR, script)], { timeoutMs });
  try {
    return JSON.parse(r.stdout);
  } catch {
    return { availability: 'UNKNOWN', error: r.error || 'PROBE_FAILED' };
  }
}

// Process inspection (interface #8).
export async function processes() {
  return psJson('processes.ps1');
}

// Listening ports (awareness §1.4 relevant_ports).
export async function ports() {
  return psJson('ports.ps1');
}

// Covert Engine/runtime inspection (interface #10). Truth reflects /v1/system
// ONLY — never a llama-server probe (AWARENESS_CONTRACT §1.4).
export async function engine() {
  const h = await covertHealth();
  if (!h || !h.reachable) {
    return { availability: 'UNAVAILABLE', reachable: false, reason: h?.reason || 'UNREACHABLE' };
  }
  const [system, models] = await Promise.all([
    covertSystem().catch((e) => ({ ok: false, error: String(e.message || e) })),
    covertModels().catch((e) => ({ ok: false, error: String(e.message || e) })),
  ]);
  return {
    availability: 'AVAILABLE',
    reachable: true,
    system: system?.ok === false ? { error: system.error } : system.body ?? system,
    models: models?.ok === false ? { error: models.error } : models.body ?? models,
  };
}

// Authority/Admission projection (interface #11). Grants + recent decisions,
// projected read-only. Never mutates the ledger.
export function authorityState() {
  const g = grants() || [];
  const recent = recentDecisions(25) || [];
  const granted = g.map((x) => ({ capability: x.name, via: x.scope || 'grant', at: x.granted_at || null }));
  const denied = [];
  for (const d of recent) {
    if (d.kind === 'decide' && d.allowed === false) {
      denied.push({ capability: d.name, reason: d.reason, need: d.need || null, at: d.ts });
    }
  }
  return {
    availability: 'AVAILABLE',
    granted_capabilities: granted,
    denied_capabilities: denied.slice(0, 25),
    pending_authority_requests: [],
    recent_decisions: recent.length,
  };
}
