import os from 'node:os';
import { exec } from '../../workstation/v0/proc.mjs';
import {
  LLAMA_MODEL_BYTES,
  LLAMA_KV_BYTES,
  LLAMA_NGL,
  LLAMA_RESERVE_RAM,
  LLAMA_RESERVE_VRAM,
} from './llama-identity.mjs';

// Resource Admission for the separately certified llama.cpp provider.
//
// The certified Covert Engine owns its internal admission. This provider must
// not be weaker: before starting the server it requires the model + KV + a
// reserve, and while running it refuses inference if the workstation no longer
// has a minimum safety headroom. Refusal is a truthful state, never a retry
// that silently oversubscribes the laptop.

let lastVram = null;

async function freeVramProbe() {
  if (LLAMA_NGL <= 0) return { bytes: 0, source: 'not_applicable', age_ms: 0, error: null };
  const r = await exec('nvidia-smi.exe', [
    '--query-gpu=memory.free',
    '--format=csv,noheader,nounits',
  ], { timeoutMs: 10000 });
  if (r.code === 0) {
    const first = String(r.stdout || '').split(/\r?\n/).map((s) => s.trim()).find(Boolean);
    const mb = Number(first);
    if (Number.isFinite(mb)) {
      lastVram = { bytes: mb * 1024 * 1024, at: Date.now() };
      return { bytes: lastVram.bytes, source: 'fresh', age_ms: 0, error: null };
    }
  }
  // A transient probe timeout must not masquerade as exhausted VRAM. A recent
  // successful measurement is reused for at most 60 s and labelled STALE; with
  // no recent value the state is UNKNOWN and admission fails closed.
  if (lastVram && Date.now() - lastVram.at <= 60_000) {
    return { bytes: lastVram.bytes, source: 'cached', age_ms: Date.now() - lastVram.at, error: r.error || 'PROBE_FAILED' };
  }
  return { bytes: null, source: 'unknown', age_ms: null, error: r.error || 'PROBE_FAILED' };
}

export async function llamaAdmission({ forStart = false, overrides = {} } = {}) {
  const modelBytes = Number(overrides.modelBytes ?? LLAMA_MODEL_BYTES);
  const kvBytes = Number(overrides.kvBytes ?? LLAMA_KV_BYTES);
  const ngl = Number(overrides.ngl ?? LLAMA_NGL);
  const reserveRam = Number(overrides.reserveRam ?? LLAMA_RESERVE_RAM);
  const reserveVram = Number(overrides.reserveVram ?? LLAMA_RESERVE_VRAM);

  const freeRam = os.freemem();
  const vram = await freeVramProbe();
  const freeVram = vram.bytes;

  const requiredRam = forStart
    ? (ngl > 0 ? reserveRam : modelBytes + kvBytes + reserveRam)
    : 512 * 1024 * 1024;
  const requiredVram = ngl > 0
    ? (forStart ? modelBytes + kvBytes + reserveVram : 256 * 1024 * 1024)
    : 0;

  const ramOk = freeRam >= requiredRam;
  const vramOk = ngl === 0 || (freeVram !== null && freeVram >= requiredVram);
  const allowed = ramOk && vramOk;

  let reason = null;
  if (!allowed) {
    if (!ramOk) reason = `INSUFFICIENT_RAM: need ${requiredRam} B, available ${freeRam} B`;
    else if (freeVram === null) reason = `VRAM_UNKNOWN: ${vram.error || 'probe failed'}`;
    else reason = `INSUFFICIENT_VRAM: need ${requiredVram} B, available ${freeVram} B`;
  }

  return {
    allowed,
    reason: allowed ? null : 'RESOURCE_ADMISSION_REFUSED',
    detail: reason,
    mode: forStart ? 'START' : 'RUNTIME',
    policy: {
      one_provider: true,
      start_requires_model_kv_reserve: true,
      runtime_min_headroom_ram_bytes: 512 * 1024 * 1024,
      runtime_min_headroom_vram_bytes: 256 * 1024 * 1024,
    },
    device: ngl > 0 ? 'GPU_VULKAN' : 'CPU',
    measurements: {
      free_ram_bytes: freeRam,
      free_vram_bytes: freeVram,
      free_vram_source: vram.source,
      free_vram_age_ms: vram.age_ms,
      free_vram_error: vram.error,
      model_bytes: modelBytes,
      kv_bytes: kvBytes,
      ngl,
    },
    required: {
      ram_bytes: requiredRam,
      vram_bytes: requiredVram,
    },
    checked_at: new Date().toISOString(),
  };
}
