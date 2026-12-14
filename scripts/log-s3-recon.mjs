import { record } from '../src/evidence.mjs';
import { writeJournal } from '../src/journal.mjs';

const entry = record('recon', {
  milestone: 'S3-covert-engine-chat-surface-recon',
  covert_engine_rev: '3020b7f (branch r0-android-jni)',
  finding: 'Covert Engine has NO chat/inference HTTP surface yet. The only HTTP daemon (crates/covert-daemon -> binary "covert-engine") is a read-only v0 (S1) control plane: GET /v1/system, /v1/models, /v1/memory, /v1/sessions, /v1/telemetry/history, /v1/events (SSE), POST /v1/admin/shutdown. It explicitly reports "chat_streaming": false and limitation "read-only control surface; no load/unload/chat in S1".',
  canonical_inference_seam: {
    crate: 'covert-engine',
    type: 'covert_engine::engine::Engine (Rust library)',
    load: 'Engine::load(model_path, tokenizer_path, EngineConfig) -> Result<Engine, String>',
    chat_primitive: 'run_conversation_turn(&Conversation, &GenOptions, on_token: &mut dyn FnMut(u32,&str)) -> Result<(String, GenReport), String>',
    other_inference: ['generate(prompt) single-shot', 'run_turn(&TurnSpec) prefix-KV-reuse', 'continue_tokens(&[u32]) continuation contract'],
    lifecycle: 'session_phase() -> SessionPhase EMPTY|READY|ACTIVE|RESET|CLOSED|Invalid; reset_session(); close_session(); committed',
    identity_from_report: ['model_sha256', 'tokenizer_sha256', 'arch_family', 'quantization', 'template_identity', 'engine_version', 'device_name', 'backend_policy', 'phase_before', 'phase_after', 'cache_mode', 'ttft_ms'],
    note: 'Engine is in-process only. The daemon embeds it via an EngineHost thread (covert-daemon/src/state.rs) which loads the model but exposes no chat command. CLI binaries (covert-run, covert-resident) are one-shot, not a resident service.',
  },
  boundary_confirmation: 'Cipher reaching inference through a llama-server.exe/llama.cpp HTTP API would VIOLATE the runtime-boundary directive. Covert Engine owns the model runtime; the governed chat surface must BOTH live in Covert Engine AND be reached through Covert Engine.',
  blocked_on: 'Operator decision: S3 requires a governed chat surface inside Covert Engine that does not exist yet. Three options presented; no code written pending the decision.',
});

writeJournal(
  'S3 recon: read the canonical Covert Engine inference surface. There is no chat route - the HTTP daemon is a read-only v0 (S1) control plane (chat_streaming:false). The real inference seam is the covert-engine Rust library Engine (Engine::load + run_conversation_turn), which the daemon embeds via an EngineHost thread but never exposes for chat. This means S3 cannot be satisfied by pointing Cipher at llama-server (that would violate the boundary). S3 now requires a governed chat surface inside Covert Engine. Stopped and asked the operator to choose the path before writing code.',
  { event: 'recon', milestone: 'S3-covert-engine-chat-surface-recon' },
);

console.log(JSON.stringify(entry, null, 2));
