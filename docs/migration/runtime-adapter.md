# CERTIFIED LFM3 RUNTIME ADAPTER SPECIFICATION

## 1. Certified runtime identity

Source: `E:\covert-engine-lfm3-runtime\CERTIFICATION.json` (status FROZEN)

| Field | Value |
|---|---|
| Build ID | `covert-engine-lfm3-inprocess-b11946-20261028` |
| Artifact | `E:\covert-engine-lfm3-runtime\covert-engine-lfm3.exe` |
| Binary SHA-256 | `512740adb47320b7b99eb3d23d580309f4ecf240de40672fdffa624dfab12594` |
| Binary size | 567,808 bytes |
| Source head | `d6f60d3753e08bc62246beb2f681deaf14aee01f` |
| Model | `E:/models/lfm3-1.7b/LFM3-1.7B-Q4_K_M.gguf` |
| Model SHA-256 | `3793e1e6e2266919d6e015287221b41100175a98eddaba92e111aed3b05c93c4` |
| Architecture / quant | `lfm3` / `Q4_K - Medium` |
| Context | 8192 |
| Chat template | `E:/models/lfm3-1.7b/chat_template.jinja` SHA-256 `f45005c50cd2a97329722bf3a2dee9f16c04cdf825a589b280fb7e99e6827818` |
| Backend | llama.cpp b11946 in-process `llama.dll`; no llama-server process/listener |
| Auth | local bearer token file `C:\Users\Grey_\AppData\Local\covert-engine\token` |
| Endpoint | `http://127.0.0.1:8788` |

Certification gates: 3/3 unit tests; load, chat, system/models/memory, single listener, projection batch, version and run-id prefix all pass. `standalone_llama_server_required: false`.

## 2. Inference contract

Routes:
- `GET /health`
- `GET /v1/system` — build/model/session phase/device/context identity
- `GET /v1/models` — loaded model file/hash/context
- `GET /v1/sessions`, `GET /v1/memory`
- `POST /v1/chat`, `POST /v1/chat/completions`
- `POST /v1/admin/shutdown`

`POST /v1/chat` body: `{messages:[{role,content}], max_tokens, model?}`. Streaming is **not supported** (`UNSUPPORTED_PARAMETER`). One inference at a time; a concurrent request receives `ENGINE_BUSY` 503. The Engine prepends BOS and applies the model’s chat template; Cipher’s model identity pins are verified by its gate.

Cancellation: the request socket is probed; a client disconnect sets the atomic cancel flag and the Engine stops generation. `POST /v1/admin/shutdown` requests graceful shutdown. The supervisor owns one Engine process/listener and enforces Resource Admission before load.

## 3. Lifecycle/resource requirements

- Single process, loopback only, one model loaded for process lifetime.
- Load admission requires weights + KV/state + a fixed 1.02 GiB reserve; no silent bypass.
- Supervisor adopts a healthy listener, refuses duplicate Engine ownership, and stops the owned PID/Tree on shutdown.
- Cipher's current production service: `127.0.0.1:8741`; Engine `127.0.0.1:8788`; PID identities in the final report.
- Rollback artifact/model/template/config remain unchanged.

## 4. Covert destination gap

Canonical Covert `node/src/services/model-runtime.ts` currently:

- resolves and spawns `llama-server.exe` only;
- `ALLOWED_ARCHITECTURES = ['llama','qwen2']`;
- `ModelRegisterRequest` accepts only `filename,repo_id,quant_label,context_tokens`;
- `ModelStatusEntry` has no binary hash, model SHA, build ID, template identity, runtime kind, admission verdict or cancellation mode;
- `ChatRequest` identifies only `modelId`; there is no runtime adapter selection or external Engine registration.

Therefore **Cipher’s certified in-process LFM3 Engine cannot be registered through Covert Model Access today.** Do not work around this with a standalone llama-server or a second routing system.

## 5. Required Covert interface (missing)

MiniMax should add a typed runtime descriptor and adapter, for example:

```ts
ModelRuntimeRegistration = {
  id, name,
  runtime_kind: 'covert-engine-inprocess',
  executable: { path, sha256, size },
  model: { path, sha256, arch_family, quantization, ctx_len },
  tokenizer?: { path, sha256 },
  template?: { path, sha256 },
  endpoint: 'http://127.0.0.1:<port>',
  auth: 'local-token-file' | 'none',
  lifecycle: { start: 'supervised', shutdown: 'admin/shutdown', single_process: true },
  admission: { required: true, reserve_bytes: 1073741824 },
  cancellation: 'client-disconnect',
  capabilities: { streaming: false, tools: false, one_inflight: true },
  identity_gate: { build_id, binary_sha256, model_sha256 }
}
```

The adapter must verify the live listener binary hash and loaded model hash, refuse duplicate ownership, preserve Resource Admission, and expose `/v1/chat` behind Covert’s chat context. It must not spawn a llama-server or treat a reachable port as identity.

## 6. Acceptance requirements for runtime handoff

1. Covert starts/adopts exactly one certified LFM3 Engine.
2. `/v1/system` and `/v1/models` identities match the pins above.
3. Cipher `/api/engine` and Covert Model Access report the same build/model/PID.
4. A chat request through Covert reaches the Engine and returns coherent text.
5. A cancelled request stops generation; the next request succeeds.
6. Engine shutdown leaves no orphan and Cipher can restart it.
7. Resource Admission refuses under-budget loads; no bypass.
8. Rollback to Cipher’s standalone supervisor is proven.
