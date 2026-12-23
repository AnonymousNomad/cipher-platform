import * as covertClient from './covert-client.mjs';
import { certifiedEngineGate } from './certified-gate.mjs';
import { CERTIFIED_BUILD_ID } from './certified-identity.mjs';
import { describeEngineRuntime, loadedModelIdentity } from './runtime-description.mjs';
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
  // THE GATE LIVES ON THE CLIENT, NOT ONLY ON THE ROUTER. Reaching the engine
  // client is the last step before tokens are generated, so an uncertified or
  // replaced model is refused here even when a caller did not check the gate
  // itself (audit 2026-12-23: the named-capability branch in router.mjs
  // returned before providerGate() was called).
  const gate = await certifiedEngineGate();
  if (gate?.certified !== true) {
    const reason = gate?.reason || 'UNCERTIFIED';
    return {
      available: false,
      reason: 'ENGINE_GATE_REFUSED',
      retryable: false,
      error: `the certified engine gate is not satisfied (${reason})`,
      gate: {
        certified: false,
        provider: gate?.provider ?? 'covert-engine',
        reason,
        identity_check_incomplete: gate?.identity_check_incomplete === true,
        detail: gate?.admission?.detail ?? gate?.detail ?? null,
        admission: gate?.admission ?? null,
      },
    };
  }
  return covertClient.chat(opts);
}

// The last system body the engine actually returned. A probe that aborts while
// a turn is live must not ERASE what was observed a moment ago - it must report
// it as stale, with its age. Erasing it is how a card that had a model loaded
// came to say "no model loaded" while that model was answering a turn.
let lastObserved = null;

export async function providerHealth(options = {}) {
  const h = await covertClient.health({ endpoint: options.endpoint });
  const turnLive = options.turnLive === true;
  // A probe that aborts on a live turn is a BUSY engine, not an absent one.
  const busy = turnLive && h.reachable !== true && h.probe_timeout === true;
  const staleAgeMs = busy && lastObserved ? Date.now() - lastObserved.at_ms : null;
  const system = h.system || (busy && lastObserved ? lastObserved.system : {}) || {};
  if (h.reachable === true && h.system) {
    lastObserved = { at_ms: Date.now(), system: h.system };
  }
  const engine = system.engine || {};
  const device = system.execution?.device || {};
  const backendPolicy = device.backend_policy || null;
  const inProcess = backendPolicy === 'covert-engine-inprocess';
  const modelIdentity = loadedModelIdentity(system);
  const runtimeDescription = describeEngineRuntime(system);
  const loaded = engine.model_loaded === true;
  const phase = engine.session_phase || null;

  // THE DEVICE, LOUDLY. The platform asks for the GPU; if the engine resolved
  // to CPU anyway, that is a refusal and not a slower machine.
  //
  // The interim contract is explicit that `device_name` is a hard-coded label:
  // the engine CLAIMS its device and the platform does not measure placement.
  // So this projection says `claimed`, never `measured`.
  const selectedDevice = typeof device.selected_device === 'string' ? device.selected_device : null;
  const canonicality = typeof device.canonicality === 'string' ? device.canonicality : null;
  const deviceKnown = selectedDevice !== null || canonicality !== null;
  const cpuResolved = selectedDevice === 'cpu' || (canonicality !== null && /^CPU/i.test(canonicality));
  // What the platform asked for. A running supervisor's own binding wins when
  // it reports one; before it starts, the product's default request is the GPU.
  const requestedLayers = Number(covertSupervisorState()?.n_gpu_layers);
  const gpuRequested = Number.isFinite(requestedLayers) ? requestedLayers > 0 : true;
  // Absence is never read as a CPU resolution: with no device block there is
  // nothing to refuse.
  const deviceRefused = Boolean(h.reachable === true && loaded && gpuRequested && deviceKnown && cpuResolved);
  // CIPHER-03: the provider label is DERIVED from the live engine's own
  // /v1/system, never hardcoded. If the process answering /v1/system is not
  // the certified Covert Engine build, that is reported as a mismatch, not
  // relabelled. The retired llama-server provider is not selectable at all.
  const serviceObserved = system.service || null;
  const inferenceOwner = system.config?.inference_owner || null;
  const buildIdObserved = engine.build_id || null;
  const providerObserved = serviceObserved || inferenceOwner || 'covert-engine';
  const identityMismatch = Boolean(buildIdObserved) && buildIdObserved !== CERTIFIED_BUILD_ID;
  const ready = Boolean(h.reachable && loaded && (phase === 'READY' || phase === 'ACTIVE') && !deviceRefused);
  // A busy probe evaluates NOTHING, so it outranks every verdict - including a
  // mismatch read from the stale observation. Reporting a verdict that was
  // never evaluated is exactly the failure this projection exists to prevent.
  const reason = busy
    ? 'ENGINE_BUSY_PROBE_TIMEOUT'
    : identityMismatch
      ? 'BUILD_ID_MISMATCH'
      : !h.reachable
      ? h.reason || 'UNREACHABLE'
    : !loaded
      ? 'MODEL_NOT_LOADED'
      : deviceRefused
        ? 'DEVICE_CPU_WHILE_GPU_REQUESTED'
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
    // On a busy probe NOTHING was evaluated: ready/certified are false because
    // the engine did not answer in time, NOT because it failed. evaluated says
    // which, so a reader never has to guess.
    evaluated: !busy,
    busy,
    stale: staleAgeMs !== null,
    stale_age_ms: staleAgeMs,
    certified: ready && !identityMismatch,
    reason,
    // The device the engine says it resolved to, beside what the platform
    // asked for. `evidence` is the honest label: the engine reports a
    // hard-coded device name and the platform measures no placement.
    device: {
      selected_device: selectedDevice,
      canonicality,
      fallback_status: device.fallback_status ?? null,
      allow_cpu_fallback: device.allow_cpu_fallback ?? null,
      n_gpu_layers: device.n_gpu_layers ?? null,
      device_name: device.device_name ?? null,
      gpu_requested: gpuRequested,
      refused: deviceRefused,
      evidence: 'claimed by the engine, not measured by the platform',
    },
    // Backend/build lineage is not the model identity. Never label this as
    // LFM3 merely because the qualified executable descends from that lane.
    runtime_label: runtimeDescription.label,
    // The VERIFIED digest of the model bytes that are actually serving.
    //
    // The certified gate already compares the observed digest against the pin
    // and refuses a mismatch (MODEL_HASH_MISMATCH). But an identity projection
    // that states only the model's NAME cannot say WHICH bytes answered, so a
    // receipt built from it would be a claim about a label. The digest is
    // surfaced here, from the engine's own /v1/system.
    model_identity: modelIdentity && modelIdentity.status !== 'UNKNOWN'
      ? {
        ...modelIdentity,
        sha256_observed: system?.engine?.model_sha256
          || h?.model_sha256_observed
          || system?.engine?.model?.model_sha256
          || null,
        sha256_expected: h?.model_sha256_expected || null,
      }
      : modelIdentity,
    runtime_architecture: {
      resident: 'Cipher Resident (projection, tool loop, authority/admission)',
      runtime_adapter: 'certified Covert Engine gate + supervisor',
      inference_backend: inProcess
        ? `${runtimeDescription.inferenceBackend}; no llama-server or external inference server`
        : runtimeDescription.inferenceBackend,
      custom_runtime: {
        name: 'Covert Engine',
        active_for_this_model: true,
        reason: inProcess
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
