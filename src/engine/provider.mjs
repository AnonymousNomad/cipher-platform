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
  if (ACTIVE !== 'llama-server') return covertClient.health();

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

  return {
    reachable: h.reachable,
    ready: h.ready,
    provider: 'llama-server',
    reason: h.reason,
    system: {
      service: 'llama-server',
      mode: 'loopback OpenAI-compatible resident provider',
      loopback_only: true,
      engine: {
        build_id: LLAMA_RUNTIME_LABEL,
        model: LLAMA_MODEL_PATH,
        model_loaded: h.ready,
        session_phase: h.ready ? 'READY' : 'LOADING',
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
