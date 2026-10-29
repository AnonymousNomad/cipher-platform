import * as covertClient from './covert-client.mjs';
import { certifiedEngineGate } from './certified-gate.mjs';
import {
  startSupervisor as startCovertSupervisor,
  stopSupervisor as stopCovertSupervisor,
  supervisorState as covertSupervisorState,
} from './supervisor.mjs';

// Covert Engine is Cipher's one authorized inference runtime.
//
// The retired llama-server provider is intentionally not selectable. Keeping a
// second runtime reachable created duplicate model ownership and made runtime
// provenance ambiguous. The Resident still performs tool calls through the
// authority/admission path; the Engine supplies tokens only.

const ACTIVE = 'covert-engine';
const requested = process.env.CIPHER_RESIDENT_PROVIDER;
if (requested && requested !== 'covert') {
  console.error(
    `[cipher] CIPHER_RESIDENT_PROVIDER=${requested} is retired; using the authorized Covert Engine runtime`,
  );
}

export function providerName() {
  return ACTIVE;
}

export async function providerGate() {
  return certifiedEngineGate();
}

export async function providerChat(opts = {}) {
  return covertClient.chat(opts);
}

export async function providerHealth() {
  const h = await covertClient.health();
  const system = h.system || {};
  const engine = system.engine || {};
  const device = system.execution?.device || {};
  const backendPolicy = device.backend_policy || null;
  const inProcessLfm3 = backendPolicy === 'covert-engine-lfm3-inprocess';
  const loaded = engine.model_loaded === true;
  const phase = engine.session_phase || null;
  const ready = Boolean(h.reachable && loaded && (phase === 'READY' || phase === 'ACTIVE'));
  const reason = !h.reachable
    ? h.reason || 'UNREACHABLE'
    : !loaded
      ? 'MODEL_NOT_LOADED'
      : phase && phase !== 'READY' && phase !== 'ACTIVE'
        ? `session_phase=${phase}`
        : null;
  return {
    ...h,
    provider: 'covert-engine',
    ready,
    certified: ready,
    reason,
    runtime_label: inProcessLfm3
      ? 'LFM3 · Covert Engine (in-process runtime)'
      : 'Covert Engine · certified local runtime',
    runtime_architecture: {
      resident: 'Cipher Resident (projection, tool loop, authority/admission)',
      runtime_adapter: 'certified Covert Engine gate + supervisor',
      inference_backend: inProcessLfm3
        ? 'Covert Engine process hosting LFM3 through an in-process llama.cpp compute library (llama.dll); no llama-server and no external inference server'
        : 'Covert Engine execution plans over its linked ggml backend',
      custom_runtime: {
        name: 'Covert Engine',
        active_for_this_model: true,
        reason: inProcessLfm3
          ? 'Covert Engine owns model load, context, sampling, lifecycle and the API; llama.cpp is an in-process compute library dependency'
          : 'The loaded model has a qualified Covert execution plan',
      },
      model_owner: 'Covert Engine process owns model load, token generation, context and KV cache',
      orchestration_owner: 'Cipher Resident owns tool calls, Resident scheduling and request cancellation; the Engine owns inference scheduling',
      authority_owner: 'Cipher Authority/Admission and the capability registry',
    },
    system: {
      ...system,
      service: system.service || 'covert-engine',
      engine: {
        ...engine,
        certified: ready,
        gate_reason: ready ? 'CERTIFIED' : reason,
      },
    },
  };
}

export function startProviderSupervisor() {
  return startCovertSupervisor();
}

export function stopProviderSupervisor() {
  return stopCovertSupervisor();
}

export function providerSupervisorState() {
  return covertSupervisorState();
}
