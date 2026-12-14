// provider-device.test.mjs - the loud device report.
//
// The platform asks for the GPU. If the engine resolves to CPU anyway, the
// projection must REFUSE rather than report a slower machine. The engine is
// faked here on purpose: the real engine cannot be asked to resolve to CPU on
// demand, and a refusal that has never been exercised is a claim, not a check.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-provider-device-'));
process.env.CIPHER_HOME = home;
const tokenFile = path.join(home, 'engine.token');
fs.writeFileSync(tokenFile, 'fake-engine-token-for-test', 'utf8');

const { providerHealth } = await import('../src/engine/provider.mjs');

function fakeEngine(deviceBlock) {
  const server = http.createServer((req, res) => {
    if (!req.url.startsWith('/v1/system')) {
      res.writeHead(404, { 'Content-Type': 'application/json' });
      res.end('{}');
      return;
    }
    const system = {
      service: 'covert-engine',
      config: {},
      engine: { model_loaded: true, session_phase: 'READY' },
      execution: deviceBlock ? { device: deviceBlock } : {},
    };
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(system));
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }));
  });
}

async function healthFor(deviceBlock) {
  const { server, port } = await fakeEngine(deviceBlock);
  try {
    return await providerHealth({ endpoint: { host: '127.0.0.1', port, token_file: tokenFile } });
  } finally {
    await new Promise((r) => server.close(r));
  }
}

test('a GPU resolution is reported, labelled claimed, and not refused', async () => {
  const h = await healthFor({
    selected_device: 'vulkan',
    canonicality: 'GPU_VULKAN',
    fallback_status: 'NONE',
    allow_cpu_fallback: false,
    n_gpu_layers: 99,
    device_name: 'NVIDIA GeForce GTX 1060 (requested via llama.cpp Vulkan)',
  });
  assert.equal(h.ready, true);
  assert.equal(h.reason, null);
  assert.equal(h.device.refused, false);
  assert.equal(h.device.gpu_requested, true);
  assert.equal(h.device.selected_device, 'vulkan');
  assert.equal(h.device.canonicality, 'GPU_VULKAN');
  assert.equal(h.device.evidence, 'claimed by the engine, not measured by the platform');
});

test('a CPU resolution while the GPU was requested is REFUSED', async () => {
  const h = await healthFor({
    selected_device: 'cpu',
    canonicality: 'CPU',
    fallback_status: 'FALLBACK',
    allow_cpu_fallback: true,
    n_gpu_layers: 0,
  });
  assert.equal(h.ready, false, 'a CPU resolution must never read as ready');
  assert.equal(h.reason, 'DEVICE_CPU_WHILE_GPU_REQUESTED');
  assert.equal(h.device.refused, true);
  assert.equal(h.certified, false);
});

test('no device block is not a CPU resolution', async () => {
  const h = await healthFor(null);
  assert.equal(h.ready, true, 'absence is never read as a CPU resolution');
  assert.equal(h.device.refused, false);
  assert.equal(h.device.selected_device, null);
  assert.equal(h.device.gpu_requested, true);
});
