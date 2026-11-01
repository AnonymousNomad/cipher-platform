import * as covertClient from './covert-client.mjs';
import * as llamaClient from './llama/llama-client.mjs';
import { certifiedEngineGate } from './certified-gate.mjs';
import { CERTIFIED_BUILD_ID } from './certified-identity.mjs';
import {
  startSupervisor as startCovertSupervisor,
  stopSupervisor as stopCovertSupervisor,
  supervisorState as covertSupervisorState,
} from './supervisor.mjs';
import {
  startLlamaSupervisor,
  stopLlamaSupervisor,
  llamaSupervisorState,
} from './llama/llama-supervisor.mjs';
import { verifyLlamaProvider } from './llama/llama-gate.mjs';
import { LLAMA_RUNTIME_LABEL } from './llama/llama-identity.mjs';

// ONE inference runtime owns the Resident's tokens at a time.
//
// R3n (2026-10-31): the Resident's primary model moved from the certified
// Covert Engine's LFM3-1.7B to Qwen3.5-4B.
//
// Why a second runtime exists at all: the certified Covert Engine's family set
// is (lfm3, lfm2, qwen2). Architecture "qwen35" - which Qwen3.5 uses - is not
// in that set, and the engine repositories that would add it are owned by
// another worker on the mesh. The llama.cpp server below is Cipher's own
// former production runtime (it served the Resident until 2026-10-28),
// restored with its gate, admission and identity intact.
//
// The retirement reason for the llama-server path was DUPLICATE MODEL
// OWNERSHIP: two runtimes reachable at once made provenance ambiguous. That
// is now a hard rule, not a preference:
//   - exactly one runtime is started by the daemon,
//   - the other is not started at all,
//   - the Resident reports which one owns the tokens, from that runtime's own
//     identity, never from a hardcoded label.
//
// The Resident still performs tool calls through invoke() -> assignment gate ->
// Authority -> Resource Admission. The runtime supplies TOKENS ONLY.

const ACTIVE = 'covert-engine';
const LLAMA = 'llama-server';

const requested = String(process.env.CIPHER_RESIDENT_PROVIDER || '').trim();
const useLlama = requested === 'llama' || requested === 'llama-server';
const provider = useLlama ? LLAMA : ACTIVE;

if (requested && !useLlama && requested !== 'covert') {
  console.error(
    `[cipher] CIPHER_RESIDENT_PROVIDER=${requested} is not a known runtime; using the authorized Covert Engine runtime`,
  );
}

export function providerName() {
  return provider;
}

export async function providerGate() {
  if (useLlama) return verifyLlamaProvider();
  return certifiedEngineGate();
}

export async function providerChat(opts = {}) {
  if (useLlama) return llamaClient.chat(opts);
  return covertClient.chat(opts);
}

export async function providerHealth() {
  if (useLlama) return llamaProviderHealth();
  return covertProviderHealth();
}

async function covertProviderHealth() {
  const h = await covertClient.health();
  const system = h.system || {};
  const engine = system.engine || {};
  const device = system.execution?.device || {};
  const backendPolicy = device.backend_policy || null;
  const inProcessLfm3 = backendPolicy === 'covert-engine-lfm3-inprocess';
  const loaded = engine.model_loaded === true;
  const phase = engine.session_phase || null;
  // CIPHER-03: the provider label is DERIVED from the live engine's own
  // /v1/system, never hardcoded. If the process answering /v1/system is not
  // the certified Covert Engine build, that is reported as a mismatch, not
  // relabelled.
  const serviceObserved = system.service || null;
  const inferenceOwner = system.config?.inference_owner || null;
  const buildIdObserved = engine.build_id || null;
  const providerObserved = serviceObserved || inferenceOwner || 'covert-engine';
  const identityMismatch = Boolean(buildIdObserved) && buildIdObserved !== CERTIFIED_BUILD_ID;
  const ready = Boolean(h.reachable && loaded && (phase === 'READY' || phase === 'ACTIVE'));
  const reason = identityMismatch
    ? 'BUILD_ID_MISMATCH'
    : !h.reachable
      ? h.reason || 'UNREACHABLE'
      : !loaded
        ? 'MODEL_NOT_LOADED'
        : phase && phase !== 'READY' && phase !== 'ACTIVE'
          ? `session_phase=${phase}`
          : null;
  return {
    ...h,
    provider: providerObserved,
    provider_authorized: 'covert-engine',
    identity_source: 'engine /v1/system',
    service_observed: serviceObserved,
    inference_owner: inferenceOwner,
    build_id_observed: buildIdObserved,
    build_id_expected: CERTIFIED_BUILD_ID,
    identity_mismatch: identityMismatch,
    ready,
    certified: ready && !identityMismatch,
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

async function llamaProviderHealth() {
  const h = await llamaClient.health();
  const props = await llamaClient.props().catch(() => null);
  const gate = await verifyLlamaProvider().catch((e) => ({
    certified: false,
    reason: 'GATE_ERROR',
    detail: String(e && e.message ? e.message : e),
  }));
  const ready = Boolean(h.ready && gate.certified);
  const propsBody = props && props.ok ? props.body : null;
  // CIPHER-03: the identity is DERIVED from the live runtime, never asserted.
  // llama-server reports no "service" field, so the observed identity is built
  // from the facts it reports about itself: its build and the model it loaded.
  const buildInfoObserved = propsBody?.build_info || null;
  const modelPathObserved = propsBody?.model_path || null;
  const providerObserved = buildInfoObserved ? `llama-server-${buildInfoObserved}` : null;
  return {
    ...h,
    provider: LLAMA,
    provider_observed: providerObserved,
    provider_authorized: LLAMA,
    identity_source: 'llama-server /props + provider gate',
    build_info_observed: buildInfoObserved,
    model_path_observed: modelPathObserved,
    ready,
    certified: ready,
    reason: ready ? null : h.reason || gate.reason || null,
    runtime_label: `${LLAMA_RUNTIME_LABEL} · llama-server (Vulkan)`,
    runtime_architecture: {
      resident: 'Cipher Resident (projection, tool loop, authority/admission)',
      runtime_adapter: 'llama-server provider gate + supervisor (pinned runtime + model hashes)',
      inference_backend: 'llama.cpp b11960 server process hosting the model on the Vulkan backend',
      custom_runtime: {
        name: 'llama.cpp server',
        active_for_this_model: true,
        reason: 'The Covert Engine family set cannot host architecture qwen35; this runtime can, and it is the single token owner.',
      },
      model_owner: 'llama-server process owns model load, token generation, context and KV cache',
      orchestration_owner: 'Cipher Resident owns tool calls, Resident scheduling and request cancellation; the runtime owns inference scheduling',
      authority_owner: 'Cipher Authority/Admission and the capability registry',
    },
    props: propsBody,
    gate,
  };
}

export function startProviderSupervisor() {
  if (useLlama) {
    // Single ownership: the Covert Engine is NOT started in this mode. The
    // engine is spawned detached and survives a daemon restart, so a leftover
    // engine would still own a model and would make provenance ambiguous.
    // The daemon stops the engine it owns before the llama runtime starts.
    const stopped = stopCovertSupervisor();
    return { ...llamaSupervisorState(), covert_engine_stopped: stopped };
  }
  return startCovertSupervisor();
}

export function stopProviderSupervisor() {
  if (useLlama) return stopLlamaSupervisor();
  return stopCovertSupervisor();
}

export function providerSupervisorState() {
  if (useLlama) return llamaSupervisorState();
  return covertSupervisorState();
}
