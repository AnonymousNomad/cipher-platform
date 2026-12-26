// cloud-migrate-apply.mjs - operator-route verification of the MiniMax Code cloud
// configuration migration (owner directive 2026-12-18).
//
// Uses the product's own operator routes only (Bearer token read from the operator
// token file, never printed): reads /api/cloud/state, enables the three migrated
// slots with a token ceiling, runs the live discovery for each.
//
// Usage: node cloud-migrate-apply.mjs

import fs from 'node:fs';

const BASE = process.env.CIPHER_API || 'http://127.0.0.1:8741';
const TOKEN_FILE = 'E:/CipherHome/state/http-auth/operator.token';
const token = fs.readFileSync(TOKEN_FILE, 'utf8').trim();
const SLOTS = ['minimax', 'nvidia', 'amd-token-plan'];
const CEILING = { tokens: 200000, cost: null };

async function api(pathname, { method = 'GET', body, timeout = 240000 } = {}) {
  const res = await fetch(BASE + pathname, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(timeout),
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { json = { raw: text.slice(0, 300) }; }
  return { status: res.status, json };
}

function slotsView(state) {
  const list = state.providers || state.slots || [];
  return list.map((p) => ({
    id: p.id, enabled: p.enabled, credential: p.credential?.present ?? null,
    env: p.credential?.env_name ?? null, base_url: p.base_url ?? null,
    egress: p.egress?.state ?? null, ceiling: p.ceiling ?? null,
  }));
}

const out = { schema: 'cipher-cloud-migration-apply/1', at: new Date().toISOString(), slots: [] };

const before = await api('/api/cloud/state');
out.state_before = { status: before.status, slots: slotsView(before.json) };

for (const slot of SLOTS) {
  const entry = { slot, steps: {} };
  entry.steps.enable = await api('/api/cloud/provider', { method: 'POST', body: { slot, ceiling: CEILING, enabled: true } });
  entry.steps.enable = { status: entry.steps.enable.status, ok: entry.steps.enable.json?.ok ?? null, error: entry.steps.enable.json?.error ?? null };
  const disc = await api('/api/cloud/discover', { method: 'POST', body: { slot } });
  const receipt = disc.json?.receipt || null;
  entry.steps.discovery = {
    status: disc.status, ok: disc.json?.ok ?? null, error: disc.json?.error ?? null,
    at: receipt?.at ?? null, count: receipt?.count ?? null, state: receipt?.state ?? null,
    egress: receipt?.egress ?? null, models: receipt?.models ?? [],
  };
  out.slots.push(entry);
}

const after = await api('/api/cloud/state');
out.state_after = { status: after.status, slots: slotsView(after.json) };

fs.writeFileSync('E:/cipher-platform/evidence/cloud-migration-apply-20261218.json', JSON.stringify(out, null, 2) + '\n', 'utf8');
console.log(JSON.stringify(out, null, 1));
