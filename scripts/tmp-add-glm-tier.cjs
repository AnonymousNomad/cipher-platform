const fs = require('node:fs');
const p = 'E:/pc-manager/src/models/roster.mjs';
let s = fs.readFileSync(p, 'utf8');
if (s.includes("id: 'glm-4.7-flash-reap-23b-a3b'")) { console.log('already present'); process.exit(0); }
const anchor = "    role_note: 'NVIDIA post-train of Gemma 4 E4B for NPCs; measured placement ngl 40 / ctx 4096; battery pending',\n  },\n].map((tier) => {";
if (!s.includes(anchor)) { console.log('anchor missing'); process.exit(1); }
const tier = `    role_note: 'NVIDIA post-train of Gemma 4 E4B for NPCs; measured placement ngl 40 / ctx 4096; battery pending',
  },
  {
    // Added 2026-12-23 after a measured r8 load test: READY in 141.5 s at
    // ngl 23 / ctx 2048, chat HTTP 200 'pong' in 22.8 s (evidence/r8b-glm-ngl23-ctx2048.json).
    // deepseek2 MLA 47 layers, 23/47 on the card (5.48 GB) and the rest on the host
    // (5.98 GB resident); admission requires ~6.53 GB free RAM + 512 MiB reserve.
    id: 'glm-4.7-flash-reap-23b-a3b',
    label: 'GLM 4.7 Flash REAP 23B A3B',
    tier: 'planner',
    best_for: 'The planning and debugging alternate: Cerebras-pruned GLM 4.7 Flash 23B MoE (3B active), MIT licence, with a grounded reasoning mode for architecture, diagnosis and multi-step planning.',
    job: 'The planner and debugger. Hard reasoning, diagnosis and multi-step plans beside the resident coder.',
    file: 'E:/models/glm-4.7-flash-reap/GLM-4.7-Flash-REAP-23B-A3B-UD-Q3_K_XL.gguf',
    arch: 'deepseek2',
    params_label: '23B MoE (3B active, 47 layers, deepseek2 MLA)',
    quant: 'UD-Q3_K_XL',
    bytes: 11459708640,
    sha256: 'ad1cc366e8f32b307fd161f101ae5f25bc246dccaa1f6fd79033132848d2d6bb',
    licence: 'MIT (Z.ai GLM-4.7-Flash derivative, Cerebras REAP prune)',
    upstream: 'unsloth/GLM-4.7-Flash-REAP-23B-A3B-GGUF (Cerebras REAP)',
    placement: {
      n_gpu_layers: 23,
      cpu_tensor: '',
      ctx: 2048,
      threads: 8,
      swa_full: false,
    },
    measured: {
      load_ms: 141504,
      warmup_ms: 56922,
      ask_ms: 22780,
      measured_placement: 'n_gpu_layers 23, ctx 2048, batch 256/ubatch 128, --no-swa-full, no cpu-tensor pin',
      note: 'MEASURED on the certified r8 engine (build covert-engine-inprocess-b12969-allfam-r8-20261222), isolated probe, 2026-12-23: admission free_ram 7.88 GB, resident 5,976,281,696 B, gpu_bytes 5,483,426,944 B, state_estimate 16,777,216 B (uniform:attention-kv; deepseek2 MLA KV is under-estimated by the ctx*8192 fallback - known limit); /v1/chat HTTP 200 in 22.8 s (reply "pong"); template_source model-api. ctx 2048 keeps prompt + battery tokens inside the window.',
    },
    certified: false,
    verified_on: '2026-12-23',
    role_note: 'deepseek2 MLA 23B MoE planner; measured placement ngl 23 / ctx 2048; battery pending',
  },
].map((tier) => {`;
s = s.replace(anchor, tier);
fs.writeFileSync(p, s);
console.log('glm tier inserted');
