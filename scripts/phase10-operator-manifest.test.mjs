import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { inspectDependency, manifestEnvironment } from './phase10-operator-manifest.mjs';

test('a pinned dependency digest mismatch refuses local installation', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-operator-manifest-'));
  const file = path.join(dir, 'engine.exe');
  fs.writeFileSync(file, 'deliberate fixture bytes\n', 'utf8');
  const result = await inspectDependency({
    id: 'engine_exe', path: file, kind: 'file', expected_sha256: '0'.repeat(64),
  });
  assert.equal(result.ok, false);
  assert.equal(result.reason, 'DIGEST_MISMATCH');
  assert.equal(result.local_install_ready, false);
});

test('environment binds external runtimes and the installed dossier store without credentials or home', () => {
  const ids = [
    'engine_exe', 'engine_llama_dll', 'engine_certification', 'resident_model',
    'model_certifications', 'dossier_bin', 'ffmpeg', 'whisper_cli', 'whisper_model',
    'piper_dir', 'piper_model', 'kws_root',
  ];
  const dependencies = ids.map((id) => ({
    id, path: id === 'piper_model' ? 'C:/voice/en_US-amy-medium.onnx' : 'E:/runtime/' + id,
    kind: ['piper_dir', 'kws_root'].includes(id) ? 'directory' : 'file',
    ok: true, observed_sha256: id === 'resident_model' ? 'a'.repeat(64) : null,
  }));
  const env = manifestEnvironment({ dependencies }, 'E:/installed-copy');
  assert.equal(env.COVERT_ENGINE_EXE, 'E:/runtime/engine_exe');
  assert.equal(env.COVERT_ENGINE_LLAMA_DLL, 'E:/runtime/engine_llama_dll');
  assert.equal(env.COVERT_CERTIFICATION_RECORD, 'E:/runtime/engine_certification');
  assert.equal(env.COVERT_ENGINE_MODEL, 'E:/runtime/resident_model');
  assert.equal(env.CIPHER_MODEL_SHA256, 'a'.repeat(64));
  assert.equal(env.CIPHER_DOSSIER_BIN, 'E:/runtime/dossier_bin');
  assert.equal(env.CIPHER_DOSSIER_STORE, 'E:/installed-copy/artifacts/dossier-resident-20261213/store');
  assert.equal(env.CIPHER_ACCEPTANCE_MODEL_CERTIFICATIONS, 'E:/runtime/model_certifications');
  assert.equal(env.CIPHER_FFMPEG, 'E:/runtime/ffmpeg');
  assert.equal(env.CIPHER_WHISPER_CLI, 'E:/runtime/whisper_cli');
  assert.equal(env.CIPHER_WHISPER_MODEL, 'E:/runtime/whisper_model');
  assert.equal(env.CIPHER_TTS_PIPER, 'E:/runtime/piper_dir');
  assert.equal(env.CIPHER_TTS_PIPER_MODEL, 'en_US-amy-medium.onnx');
  assert.equal(env.CIPHER_KWS_ROOT, 'E:/runtime/kws_root');
  assert.equal(env.COVERT_ENGINE_TEMPLATE, 'embedded');
  assert.equal(env.COVERT_ENGINE_BATCH, '256');
  assert.equal(env.COVERT_ENGINE_UBATCH, '128');
  assert.equal(env.COVERT_ENGINE_SWA_FULL, 'false');
  assert.equal('CIPHER_HOME' in env, false);
  assert.equal(Object.keys(env).some((key) => key.startsWith('CIPHER_CLOUD_')), false);
});
