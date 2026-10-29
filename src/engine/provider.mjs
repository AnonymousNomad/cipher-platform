import path from 'node:path';
import * as covertClient from './covert-client.mjs';
import { certifiedEngineGate } from './certified-gate.mjs';
import {
  startSupervisor as startCovertSupervisor,
  stopSupervisor as stopCovertSupervisor,
  supervisorState as covertSupervisorState,
} from './supervisor.mjs';
import * as llamaClient from './llama-client.mjs';
import { certifiedLlamaGate } from './llama-gate.mjs';
import {
  startLlamaSupervisor,
  stopLlamaSupervisor,
  llamaSupervisorState,
} from './llama-supervisor.mjs';
import {
  LLAMA_MODEL_PATH,
  LLAMA_CTX,
  LLAMA_NGL,
  LLAMA_RUNTIME_LABEL,
} from './llama-identity.mjs';

// Resident inference provider selection.
//
// Default is the certified Covert Engine (currently Qwen). The llama.cpp
// provider is opt-in via CIPHER_RESIDENT_PROVIDER=llama and is only promoted
// after its separate gate and production battery pass. The rest of Cipher sees
// one logical chat/gate/health contract; Authority and tool execution remain
// outside the provider.

const ACTIVE = process.env.CIPHER_RESIDENT_PROVIDER === 'llama' ? 'llama-server' : 'covert-engine';

export function providerName() {
  return ACTIVE;
}

export async function providerGate() {
  return ACTIVE === 'llama-server' ? certifiedLlamaGate() : certifiedEngineGate();
}

export async function providerChat(opts = {}) {
  return ACTIVE === 'llama-server' ? llamaClient.chat(opts) : covertClient.chat(opts);
}

export async function providerHealth() {
  if (ACTIVE !== 'llama-server') {
    const h = await covertClient.health();
    return {
      ...h,
      provider: 'covert-engine',
      runtime_label: 'Covert Engine · custom ggml planner (certified)',
      runtime_architecture: {
        resident: 'Cipher Resident (projection, tool loop, authority/admission)',
        runtime_adapter: 'certified Covert Engine gate + supervisor',
        inference_backend: 'Covert Engine custom execution plans over ggml kernels (no llama.cpp runtime)',
        custom_runtime: {
          name: 'Covert Engine',
          active_for_this_model: true,
          reason: 'The loaded model has a qualified Covert execution plan (Qwen2/LFM2.5 family).',
        },
        model_owner: 'Covert Engine process owns model load, token generation, context and KV cache',
        orchestration_owner: 'Cipher Resident owns tool calls and Resident scheduling; the engine owns inference scheduling',
        authority_owner: 'Cipher Authority/Admission and the capability registry',
      },
    };
  }

  const h = await llamaClient.health();
  const p = await llamaClient.props();
  const loaded = p.ok && p.body
    ? {
        model_path: p.body.model_path,
        model_alias: p.body.model_alias,
        n_ctx: p.body.n_ctx ?? p.body.default_generation_settings?.n_ctx ?? null,
        build_info: p.body.build_info,
        total_slots: p.body.total_slots,
      }
    : null;
  const loadedPath = loaded?.model_path || loaded?.model_alias || null;
  const expectedPath = LLAMA_MODEL_PATH;
  const modelMatch = Boolean(loadedPath) && path.resolve(String(loadedPath)).toLowerCase() === path.resolve(String(expectedPath)).toLowerCase();
  const gate = await certifiedLlamaGate().catch((e) => ({
    certified: false,
    reason: `GATE_ERROR:${String(e?.message || e)}`,
  }));
  // A stale gate cache must never outlive a dead/unreachable server. Certified
  // is a present-tense claim about the running provider.
  const certified = Boolean(h.reachable && h.ready && modelMatch && gate.certified);
  const ready = certified;
  const reason = !h.reachable
    ? 'UNREACHABLE'
    : !h.ready
      ? (h.reason || 'NOT_READY')
      : !modelMatch
        ? `MODEL_PATH_MISMATCH:${loadedPath || 'unknown'}`
        : !gate.certified
          ? (gate.reason || 'CERTIFIED_GATE_REFUSED')
          : null;
  const gateReason = certified ? 'CERTIFIED' : reason;

  return {
    reachable: h.reachable,
    ready,
    certified,
    gate_reason: gateReason,
    provider: 'llama-server',
    runtime_label: 'LFM3 · llama.cpp runtime (certified)',
    runtime_architecture: {
      resident: 'Cipher Resident (projection, tool loop, authority/admission)',
      runtime_adapter: 'certified llama provider gate + supervisor',
      inference_backend: 'llama.cpp b11946 (llama-server, loopback OpenAI-compatible)',
      custom_runtime: {
        name: 'Covert Engine',
        active_for_this_model: false,
        reason: 'Covert Engine has qualified custom ggml execution plans for Qwen2 and LFM2.5; it has no LFM3 execution plan, so LFM3 runs on the certified llama.cpp runtime',
      },
      model_owner: 'llama-server process owns model load, token generation, context and KV cache',
      orchestration_owner: 'Cipher Resident owns tool calls, Resident scheduling and request cancellation; llama-server owns inference-internal scheduling',
      authority_owner: 'Cipher Authority/Admission and the capability registry',
    },
    reason,
    system: {
      service: 'llama-server',
      mode: 'loopback OpenAI-compatible resident provider',
      loopback_only: true,
      engine: {
        build_id: LLAMA_RUNTIME_LABEL,
        // Report what is actually loaded, never a configured path by itself.
        model: loadedPath || expectedPath,
        expected_model: expectedPath,
        model_loaded: ready,
        model_match: modelMatch,
        session_phase: ready ? 'READY' : 'NOT_READY',
        certified,
        gate_reason: gateReason,
      },
      config: { ctx_len: LLAMA_CTX },
      execution: {
        device: {
          canonicality: LLAMA_NGL > 0 ? 'GPU_VULKAN' : 'CPU',
          device_name: LLAMA_NGL > 0 ? 'vulkan' : 'cpu',
          requested_device: LLAMA_NGL > 0 ? 'vulkan' : 'cpu',
          backend_policy: 'llama.cpp',
        },
      },
      models: loaded ? { loaded } : null,
    },
  };
}

export function startProviderSupervisor() {
  return ACTIVE === 'llama-server' ? startLlamaSupervisor() : startCovertSupervisor();
}

export function stopProviderSupervisor() {
  return ACTIVE === 'llama-server' ? stopLlamaSupervisor() : stopCovertSupervisor();
}

export function providerSupervisorState() {
  return ACTIVE === 'llama-server' ? llamaSupervisorState() : covertSupervisorState();
}
