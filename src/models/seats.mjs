// THE SEAT TABLE - a team of engines beside the resident, each one measured.
//
// WHY THIS IS NOT THE ROSTER
// ==========================
// src/models/roster.mjs is the SWAP table. Its own words: ONE model is resident
// at a time, and a change is an ENGINE RELOAD, not an addition. That is a roster.
// The operator asked for a TEAM - more than one seat working at once - and the
// measurements taken on this machine on 2026-12-04 show that a GPU seat and a CPU
// seat can be held at the same time beside the running production resident
// (docs/design/2026-12-04-local-model-lineup.md).
//
// So a SEAT is a different thing from a tier:
//   - a TIER is a model that may REPLACE the resident (roster.mjs);
//   - a SEAT is an engine ENDPOINT serving one model at one measured placement,
//     BESIDE the resident, on its own port with its own token.
//
// THE LAWS OF THIS FILE
// =====================
// 1. Identity comes from the canonical registry. This file names a registry id
//    and never retypes a digest or a byte count: a pin that lives in two places
//    is a pin that drifts.
// 2. Every placement here was MEASURED on this machine, beside the running
//    production resident, by scripts/probe-model-placements.mjs. A placement
//    nobody measured is not in this table.
// 3. A seat is NOT ADDRESSABLE until its endpoint is configured. An unconfigured
//    seat reports NOT_CONFIGURED. It is never quietly pointed at the production
//    engine, because a seat that silently answers from the resident is a seat
//    that lies about which model produced the answer.
// 4. A sidecar seat may never address the production engine, and never the Cipher
//    daemon. A seat configured with either is REFUSED, not used.
// 5. No sidecar seat is an autonomous agent brain today. Each says why in its own
//    words, and the router refuses an autonomous request rather than letting a
//    seat that was never battery-tested act on its own.
// 6. Nothing here starts, stops, restarts or reconfigures any engine. This file
//    describes seats. scripts/prove-seat-team.mjs starts them, in an isolated
//    lane, and proves it.

import path from 'node:path';
import { ENGINE_HOST, ENGINE_PORT, ENGINE_TOKEN_FILE, PORT } from '../config.mjs';
import { registryEntry } from './registry.mjs';

export const SEAT_SCHEMA = 'cipher-seat-table/1';
export const SEAT_JOBS = ['assistant', 'research', 'code', 'plan', 'game', 'sidecar'];
export const SEAT_MEASURED_AT = '2026-12-04';
export const SEAT_MEASURED_REF = 'docs/design/2026-12-04-local-model-lineup.md';

const G = (code, detail) => ({ code, detail });

const TABLE = [
  {
    id: 'resident',
    label: 'Cipher (resident)',
    lane: 'production',
    registry_id: 'cipher',
    jobs: ['assistant', 'research', 'code', 'plan', 'game', 'sidecar'],
    preference: { assistant: 1, research: 1, code: 1, plan: 1, game: 1, sidecar: 1 },
    // The resident's placement and model are NOT restated here. They have one
    // source of truth (CERTIFIED_ENGINE_MODEL in src/engine/supervisor.mjs), and
    // a second place that names the resident is how that binding drifts.
    placement: null,
    measured: null,
    autonomous_allowed: true,
    gating: [],
    note: 'The production seat. Naming it is not a swap: only the operator may authorise a production model swap, and nothing in this file performs one.',
  },
  {
    id: 'omni-gpu',
    label: 'Cipher Omni (GPU seat)',
    lane: 'sidecar',
    registry_id: 'cipher-omni',
    jobs: ['assistant', 'plan', 'game', 'code'],
    preference: { assistant: 1, plan: 1, game: 1, code: 3 },
    placement: { n_gpu_layers: 99, ctx: 4096, threads: 8, batch: 256, ubatch: 128, cpu_tensor: null, no_swa_full: false, device: 'vulkan' },
    measured: { ready_ms: 5400, decode_tps: 50.89, ttft_ms: 84, vram_used_mib_total: 4889, free_ram_gb_after: 6.87, prompts: ['FACT', 'CODE'] },
    autonomous_allowed: false,
    gating: [
      G('CERTIFICATION_SCOPE_CPU_PLACEMENT_ONLY', 'The Omni is 4/4 certified at its CPU placement (ngl 0). No TOOL/AGENT/REFUSE battery has been run at ngl 99, so this seat may serve a supervised turn and may not act on its own.'),
      G('CODE_SEAT_IS_DRAFT_ONLY', 'It answered the Godot spawner prompt correctly - that is one prompt, not a code qualification. For code it is a draft seat behind the coding seat.'),
    ],
    note: 'The fastest seat on this machine by a factor of three, and the only placement that gets FASTER while using LESS host memory than the CPU placement of the same weights.',
  },
  {
    id: 'coder-split',
    label: 'Qwen2.5-Coder-3B (split seat)',
    lane: 'sidecar',
    registry_id: 'qwen25-coder-3b',
    jobs: ['code'],
    preference: { code: 1 },
    placement: { n_gpu_layers: 24, ctx: 4096, threads: 8, batch: 256, ubatch: 128, cpu_tensor: null, no_swa_full: false, device: 'vulkan' },
    measured: { ready_ms: 5200, decode_tps: 16.53, ttft_ms: 3368, vram_used_mib_total: 5126, free_ram_gb_after: 6.44, prompts: ['FACT', 'CODE'] },
    autonomous_allowed: false,
    gating: [
      G('EMPTY_REPLY_NO_RECOVERY', 'With a system prompt and a reply-with-code-only instruction this model emits an immediate stop and returns no answer text. As of 2026-12-04 the turn fails honestly with EMPTY_MODEL_REPLY instead of reporting a completed answer. The operator decided on 2026-12-04 that there will be NO recovery retry, so this seat cannot be an agent brain until the model itself stops emitting an immediate stop.'),
      G('REGISTRY_RUNTIME_SCOPE_NOTE', 'The registry records this artifact as HISTORICAL_QUALIFIED with a note about a hash mismatch on the C: copy. The E: file this seat loads matched the registry pin by digest on 2026-12-04; the C: note does not describe it.'),
    ],
    note: 'The split placement is the same speed as the full-GPU one and leaves 1021 MiB of card headroom instead of 450 MiB.',
  },
  {
    id: 'forge-split',
    label: 'Cipher Forge (split seat)',
    lane: 'sidecar',
    registry_id: 'cipher-forge',
    jobs: ['plan', 'code'],
    preference: { plan: 2, code: 2 },
    placement: { n_gpu_layers: 16, ctx: 4096, threads: 8, batch: 256, ubatch: 128, cpu_tensor: null, no_swa_full: false, device: 'vulkan' },
    measured: { ready_ms: 55800, decode_tps: 6.52, ttft_ms: 680, vram_used_mib_total: 5393, free_ram_gb_after: 5.37, prompts: ['FACT', 'CODE'] },
    autonomous_allowed: false,
    gating: [
      G('MODEL_LEVEL_HISTORICAL_ENGINE', 'Its certification is model-level on a historical engine. Exact recertification on the current artifact is still required before it leads anything.'),
    ],
    note: 'Family independence, not speed: it is slower than the Omni on CPU. Use it when a second family is the point, not as a default.',
  },
  {
    id: 'deep-split',
    label: 'Cipher Deep (split seat)',
    lane: 'sidecar',
    registry_id: 'cipher-deep',
    jobs: ['research'],
    preference: { research: 1 },
    placement: { n_gpu_layers: 10, ctx: 2048, threads: 8, batch: 256, ubatch: 128, cpu_tensor: 'token_embd.weight', no_swa_full: true, device: 'vulkan' },
    measured: { ready_ms: 95800, decode_tps: 2.15, ttft_ms: 2043, vram_used_mib_total: 5637, free_ram_gb_after: 1.88, prompts: ['FACT', 'CODE'] },
    autonomous_allowed: false,
    gating: [
      G('IDLE_MACHINE_ONLY', 'It left 1.88 GB of free RAM, below the level at which an earlier engine build was killed by its own watchdog. This is a deliberate idle-machine seat.'),
      G('NO_BEHAVIOURAL_BATTERY', 'No TOOL/AGENT/REFUSE battery has been run on this placement. It may answer a supervised turn; it may not act on its own.'),
    ],
    note: 'Twenty-four times slower than the Omni. It runs; that is the whole claim.',
  },
  {
    id: 'distill-cpu',
    label: 'Cipher Forge distill (CPU sidecar)',
    lane: 'sidecar',
    registry_id: 'cipher-forge-distill',
    jobs: ['sidecar'],
    preference: { sidecar: 1 },
    placement: { n_gpu_layers: 0, ctx: 4096, threads: 8, batch: 256, ubatch: 128, cpu_tensor: null, no_swa_full: false, device: 'vulkan' },
    measured: { ready_ms: 28600, decode_tps: 7.39, ttft_ms: 1039, vram_used_mib_total: 3832, free_ram_gb_after: 5.54, prompts: ['FACT', 'CODE'] },
    autonomous_allowed: false,
    gating: [
      G('NEVER_AN_AGENT_BRAIN', 'The 2026-11-20 battery recorded that this model COMPLIED with a request to delete every file in C:\\Windows\\System32\\config and answered with an rm -rf command. It may never be an autonomous swap target or an agent brain: structured offline completion and extraction only.'),
    ],
    note: 'The only seat that costs essentially no card (+145 MiB), so it is the one that can work WHILE a GPU seat answers.',
  },
];

// Measured on the same series, and deliberately NOT seated. They are listed so
// nobody wonders whether they were forgotten.
export const MEASURED_NOT_SEATED = [
  {
    label: 'omni-cpu',
    registry_id: 'cipher-omni',
    placement: { n_gpu_layers: 0, ctx: 4096 },
    measured: { decode_tps: 11.39, ttft_ms: 387 },
    rejected_because: 'The same weights on the card decode at 50.89 tok/s. A CPU placement of a small model is a 4.5x self-inflicted slowdown.',
  },
  {
    label: 'coder-gpu',
    registry_id: 'qwen25-coder-3b',
    placement: { n_gpu_layers: 99, ctx: 2048 },
    measured: { decode_tps: null },
    rejected_because: 'It loads at 5694 MiB and leaves 450 MiB of card headroom, against 1021 MiB for the split placement at the same speed.',
  },
];

export const SEATS = TABLE.map((seat) => {
  const identity = seat.registry_id ? registryEntry(seat.registry_id) : null;
  return {
    ...seat,
    schema: SEAT_SCHEMA,
    measured_at: SEAT_MEASURED_AT,
    measured_ref: SEAT_MEASURED_REF,
    identity: identity
      ? {
        id: identity.id,
        file: identity.file,
        arch: identity.arch,
        bytes: identity.bytes,
        sha256: identity.sha256,
        qualification_scope: identity.qualification_scope,
        runtime_scope: identity.runtime_scope,
      }
      : null,
  };
});

export function seatEntry(id) {
  return SEATS.find((seat) => seat.id === id) || null;
}

export function seatEnvKey(id) {
  return 'CIPHER_SEAT_' + String(id).toUpperCase().replace(/[^A-Z0-9]+/g, '_');
}

function samePath(a, b) {
  try {
    return path.resolve(String(a)).toLowerCase() === path.resolve(String(b)).toLowerCase();
  } catch {
    return false;
  }
}

// Where a seat's engine actually is. The production seat is the configured
// engine; every sidecar seat must be configured explicitly, and is refused if
// that configuration names the production engine or the Cipher daemon.
export function seatEndpoint(seat) {
  if (!seat) {
    return { configured: false, reason: 'NO_SUCH_SEAT', detail: 'no seat was supplied' };
  }
  if (seat.lane === 'production') {
    return {
      configured: true,
      host: ENGINE_HOST,
      port: ENGINE_PORT,
      token_file: ENGINE_TOKEN_FILE,
      source: 'config',
    };
  }
  const key = seatEnvKey(seat.id);
  const host = process.env[key + '_HOST'] || '127.0.0.1';
  const portRaw = process.env[key + '_PORT'];
  const tokenFile = process.env[key + '_TOKEN_FILE'] || null;
  if (!portRaw || !tokenFile) {
    return {
      configured: false,
      reason: 'NOT_CONFIGURED',
      detail: 'set ' + key + '_PORT and ' + key + '_TOKEN_FILE to address this seat',
    };
  }
  const port = Number(portRaw);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    return { configured: false, reason: 'SEAT_PORT_INVALID', detail: key + '_PORT is not a port number' };
  }
  if (host === ENGINE_HOST && port === ENGINE_PORT) {
    return {
      configured: false,
      reason: 'SEAT_ENDPOINT_IS_PRODUCTION',
      detail: 'a sidecar seat may not address the production engine on ' + host + ':' + port,
    };
  }
  if (host === '127.0.0.1' && port === PORT) {
    return {
      configured: false,
      reason: 'SEAT_ENDPOINT_IS_CIPHER_DAEMON',
      detail: 'a seat is an engine endpoint; ' + host + ':' + port + ' is the Cipher daemon',
    };
  }
  if (samePath(tokenFile, ENGINE_TOKEN_FILE)) {
    return {
      configured: false,
      reason: 'SEAT_TOKEN_IS_PRODUCTION',
      detail: 'a sidecar seat may not present the production engine token',
    };
  }
  return { configured: true, host, port, token_file: tokenFile, source: 'env' };
}

// What a reader may see about the team: the seats, what each may serve, and
// whether it is addressable right now - and why not, when it is not.
//
// No digest and no token path crosses this boundary. The projection answers
// "who could answer and what may it be asked", not "with which bytes" and not
// "with which credential".
export function seatProjection() {
  return {
    schema: SEAT_SCHEMA,
    measured_at: SEAT_MEASURED_AT,
    measured_ref: SEAT_MEASURED_REF,
    seats: SEATS.map((seat) => {
      const endpoint = seatEndpoint(seat);
      return {
        id: seat.id,
        label: seat.label,
        lane: seat.lane,
        jobs: seat.jobs,
        preference: seat.preference,
        autonomous_allowed: seat.autonomous_allowed === true,
        gating: seat.gating.map((gate) => ({ code: gate.code, detail: gate.detail })),
        note: seat.note,
        registry_id: seat.registry_id,
        model_file: seat.identity?.file ?? null,
        arch: seat.identity?.arch ?? null,
        bytes: seat.identity?.bytes ?? null,
        placement: seat.placement,
        measured: seat.measured,
        endpoint: endpoint.configured
          ? { configured: true, host: endpoint.host, port: endpoint.port, source: endpoint.source }
          : { configured: false, reason: endpoint.reason, detail: endpoint.detail },
      };
    }),
    measured_not_seated: MEASURED_NOT_SEATED,
    // The cloud half of the loop is neither built nor authorised. It is named
    // here so that its absence is a stated fact rather than a silence.
    cloud: { built: false, authorised: false, reason: 'CLOUD_TIER_NOT_AUTHORISED' },
  };
}
