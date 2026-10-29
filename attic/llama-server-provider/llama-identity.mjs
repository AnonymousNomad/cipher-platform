// Pinned identity for the separately certified llama.cpp Resident provider.
//
// The certified Covert Engine remains the default inference path. This provider
// is evaluated as an additional, independently gated runtime for LFM3 because
// the frozen engine does not implement architecture `lfm3`. Nothing here grants
// execution authority: tool calls still pass through invoke() (assignment gate
// -> Authority -> Admission).

import path from 'node:path';
import { CIPHER_HOME } from '../config.mjs';

export const LLAMA_PORT = Number(process.env.CIPHER_LLAMA_PORT || 8800);
export const LLAMA_HOST = process.env.CIPHER_LLAMA_HOST || '127.0.0.1';

export const LLAMA_SERVER_EXE =
  process.env.CIPHER_LLAMA_SERVER_EXE ||
  'L:\\llama-cpp-lfm3\\b11946\\llama-server.exe';

// SHA-256 of the exact llama-server.exe used for qualification.
export const LLAMA_SERVER_SHA256 =
  process.env.CIPHER_LLAMA_SERVER_SHA256 ||
  '054b6b3589b8d006a3feb99e399a6790f589d9f65c74a3a72ab71a3c99100db0';

export const LLAMA_BUILD_INFO =
  process.env.CIPHER_LLAMA_BUILD_INFO || 'b11946-8ca4060b7';

export const LLAMA_MODEL_PATH =
  process.env.CIPHER_LLAMA_MODEL_PATH ||
  'E:\\models\\lfm3-1.7b\\LFM3-1.7B-Q4_K_M.gguf';

export const LLAMA_MODEL_SHA256 =
  process.env.CIPHER_LLAMA_MODEL_SHA256 ||
  '3793e1e6e2266919d6e015287221b41100175a98eddaba92e111aed3b05c93c4';

export const LLAMA_MODEL_BYTES = 1099627808;

export const LLAMA_TEMPLATE_PATH =
  process.env.CIPHER_LLAMA_TEMPLATE_PATH ||
  'E:\\models\\lfm3-1.7b\\chat_template.jinja';

export const LLAMA_TEMPLATE_SHA256 =
  process.env.CIPHER_LLAMA_TEMPLATE_SHA256 ||
  'f45005c50cd2a97329722bf3a2dee9f16c04cdf825a589b280fb7e99e6827818';

export const LLAMA_CTX = Number(process.env.CIPHER_LLAMA_CTX || 8192);
export const LLAMA_NGL = Number(process.env.CIPHER_LLAMA_NGL || 99);
export const LLAMA_THREADS = Number(process.env.CIPHER_LLAMA_THREADS || 8);

export const LLAMA_API_KEY_FILE =
  process.env.CIPHER_LLAMA_API_KEY_FILE ||
  path.join(CIPHER_HOME, 'state', 'llama-api-key');

// 8192 tokens * 24,576 bytes/token for the LFM3 tri-hybrid KV geometry
// (24 layers, 4 KV heads, head_dim 128, f16 K/V).
export const LLAMA_KV_BYTES = Number(process.env.CIPHER_LLAMA_KV_BYTES || 201326592);

export const LLAMA_RESERVE_RAM = 1024 * 1024 * 1024;
export const LLAMA_RESERVE_VRAM = 512 * 1024 * 1024;

export const LLAMA_RUNTIME_LABEL = 'llama.cpp-b11946';

export function llamaModelName() {
  return path.basename(LLAMA_MODEL_PATH);
}

export function llamaEndpoint() {
  return `http://${LLAMA_HOST}:${LLAMA_PORT}`;
}
