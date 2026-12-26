const fs = require('node:fs');
const p = 'E:/pc-manager/src/models/roster.mjs';
let s = fs.readFileSync(p, 'utf8');
if (s.includes("id: 'nemotron-3.5-bolt-e4b'")) { console.log('already present'); process.exit(0); }
const anchor = '    role_note: \'the multimodal tier - certified text brain today; vision+audio once the runtime gains mmproj attachment\',\n  },\n].map((tier) => {';
const tier = `    role_note: 'the multimodal tier - certified text brain today; vision+audio once the runtime gains mmproj attachment',
  },
  {
    // Added 2026-12-22 after a measured r8 load test: READY in 65 s at ngl 40 /
    // ctx 4096, chat HTTP 200 in 410 ms (evidence/r8b-bolt-ngl40.json). gemma4
    // family, 42 layers, 2047 MB per-layer embedding table - at ngl 40 the top
    // two layers and the embedding stay on the host (~176 MB resident) and the
    // rest (4.88 GB) goes to the card. Nothing is pinned by name; the compact
    // per-layer table is small enough to leave as layer tensors.
    id: 'nemotron-3.5-bolt-e4b',
    label: 'NVIDIA Nemotron 3.5 Bolt E4B',
    tier: 'npc',
    best_for: 'The NPC and persona seat: NVIDIA post-train of Gemma 4 E4B built for NPCs, interactive characters and voice assistants. Loaded and answering on the r8 engine; mc-res context 4096.',
    job: 'The NPC and persona seat. Interactive characters, dialogue and voice-adjacent writing.',
    file: 'E:/models/nemotron-3.5-bolt-e4b/NVIDIA-Nemotron-3.5-Bolt-E4B-UD-Q4_K_XL.gguf',
    arch: 'gemma4',
    params_label: 'E4B (7.5B total, effective 4B; 42 layers, native ctx 131072)',
    quant: 'UD-Q4_K_XL',
    bytes: 5060482240,
    sha256: '84ff34f5834b929043f5ae74799e8d562d4056998f6a5923ceb44831e8ad84d6',
    licence: 'openmdw-1.1 (NVIDIA)',
    upstream: 'unsloth/NVIDIA-Nemotron-3.5-Bolt-E4B-GGUF',
    placement: {
      n_gpu_layers: 40,
      cpu_tensor: '',
      ctx: 4096,
      threads: 8,
      swa_full: false,
    },
    measured: {
      load_ms: 65088,
      warmup_ms: 7728,
      ask_ms: 410,
      measured_placement: 'n_gpu_layers 40, ctx 4096, batch 256/ubatch 128, --no-swa-full, no cpu-tensor pin',
      note: 'MEASURED on the certified r8 engine (build covert-engine-inprocess-b12969-allfam-r8-20261222), isolated probe, 2026-12-22: admission free_ram 6.73 GB, resident 175,886,272 B, gpu_bytes 4,884,595,968 B, state_estimate 154,140,672 B (hybrid:attention-kv+sliding-window); /v1/chat HTTP 200 in 410 ms (reply "pong"); config 5442ae0b... template_source model-api. Role battery NOT YET RUN.',
    },
    certified: false,
    verified_on: '2026-12-22',
    role_note: 'NVIDIA post-train of Gemma 4 E4B for NPCs; measured placement ngl 40 / ctx 4096; battery pending',
  },
].map((tier) => {`;
if (!s.includes(anchor)) { console.log('anchor missing'); process.exit(1); }
s = s.replace(anchor, tier);
fs.writeFileSync(p, s);
console.log('bolt tier inserted');
