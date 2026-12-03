// Canonical Worker Mesh MODEL lease client. No SDK download or credential I/O.
// Usage:
//   node scripts/plan-mode-lease.mjs request <lease.json> [missionId]
//   node scripts/plan-mode-lease.mjs release <lease.json>

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const SERVER = 'C:/NomadicLabs/WorkerHarness/worker-mesh/server.mjs';
const [action, file, missionId = `plan-mode-live-${Date.now()}`] = process.argv.slice(2);
if (!['request', 'release'].includes(action) || !file) throw new Error('request|release and a lease JSON path are required');

const require = createRequire(SERVER);
async function sdkModule(relative) {
  const resolved = require.resolve(relative);
  return import(pathToFileURL(resolved).href);
}
const { Client } = await sdkModule('@modelcontextprotocol/sdk/client/index.js');
const { StdioClientTransport } = await sdkModule('@modelcontextprotocol/sdk/client/stdio.js');

function pick(result) {
  const text = result?.content?.find?.((item) => item.type === 'text')?.text;
  try { return JSON.parse(text); } catch { return text; }
}

async function connect() {
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [SERVER, '--worker', 'minimax'],
    stderr: 'pipe',
  });
  const client = new Client({ name: 'plan-mode-live-lease', version: '1.0.0' });
  await client.connect(transport);
  return client;
}

const client = await connect();
try {
  if (action === 'request') {
    const assignment = pick(await client.callTool({
      name: 'assignment.check',
      arguments: { project: 'pc-manager', mode: 'mutate', requestedAction: `isolated MODEL verification: ${missionId}` },
    }));
    if (assignment?.decision !== 'ALLOWED') throw new Error(`pc-manager mutation authority denied: ${assignment?.reason || 'unknown'}`);
    const raw = pick(await client.callTool({
      name: 'resource.lease.request',
      arguments: {
        project: 'pc-manager', missionId, resourceClass: 'MODEL', ttlMinutes: 60,
        expectedRamGb: 6, minFreeRamGb: 3.5,
        note: `${missionId}: bounded local MODEL verification; no production restart, model swap, provider change, or endpoint change.`,
      },
    }));
    const normalized = {
      granted: raw?.granted === true,
      lease_id: raw?.lease?.lease_id ?? null,
      project: raw?.lease?.project ?? 'pc-manager',
      resource_class: raw?.lease?.resource_class ?? 'MODEL',
      mission_id: raw?.lease?.mission_id ?? missionId,
      raw,
    };
    fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(normalized, null, 2), 'utf8');
    console.log(JSON.stringify({ action, granted: normalized.granted, lease_id: normalized.lease_id, file }, null, 2));
    if (!normalized.granted) process.exitCode = 1;
  } else {
    const lease = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (!lease.lease_id) throw new Error('lease_id is missing');
    const raw = pick(await client.callTool({
      name: 'resource.lease.release', arguments: { leaseId: lease.lease_id },
    }));
    const out = `${file}.release.json`;
    fs.writeFileSync(out, JSON.stringify({ lease_id: lease.lease_id, release: raw }, null, 2), 'utf8');
    console.log(JSON.stringify({ action, lease_id: lease.lease_id, released: raw?.released === true, file: out }, null, 2));
    if (raw?.released !== true) process.exitCode = 1;
  }
} finally {
  await client.close();
}
