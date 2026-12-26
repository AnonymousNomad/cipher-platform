import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { kwsPaths } from 'file:///E:/pc-manager/src/voice/kws-runtime.mjs';

const DOSSIER_STORE_RELATIVE = 'artifacts/dossier-resident-20261213/store';

function digestFile(file, algorithm) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash(algorithm);
    const stream = fs.createReadStream(file, { highWaterMark: 1024 * 1024 });
    stream.on('error', reject);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('end', () => resolve(hash.digest('hex')));
  });
}

export async function inspectDependency(entry) {
  const base = { ...entry, ok: false, reason: null, local_install_ready: false };
  let stat;
  try {
    stat = fs.statSync(entry.path);
  } catch {
    return { ...base, reason: 'MISSING' };
  }
  if ((entry.kind || 'file') === 'directory') {
    if (!stat.isDirectory()) return { ...base, reason: 'NOT_A_DIRECTORY' };
    return { ...base, ok: true, local_install_ready: true, observed_bytes: null, observed_sha256: null };
  }
  if (!stat.isFile()) return { ...base, reason: 'NOT_A_FILE' };
  const observed_sha256 = await digestFile(entry.path, 'sha256');
  const observed_sha1 = entry.expected_sha1 ? await digestFile(entry.path, 'sha1') : null;
  const digestMismatch = (entry.expected_sha256 && entry.expected_sha256 !== observed_sha256)
    || (entry.expected_sha1 && entry.expected_sha1 !== observed_sha1);
  return {
    ...base,
    observed_bytes: stat.size,
    observed_sha256,
    ...(observed_sha1 ? { observed_sha1 } : {}),
    ok: !digestMismatch,
    reason: digestMismatch ? 'DIGEST_MISMATCH' : null,
    local_install_ready: !digestMismatch,
  };
}

export function manifestEnvironment(manifest, installDir) {
  const byId = new Map(manifest.dependencies.map((entry) => [entry.id, entry]));
  const required = [
    'engine_exe', 'engine_llama_dll', 'engine_certification', 'resident_model',
    'model_certifications', 'dossier_bin', 'ffmpeg', 'whisper_cli', 'whisper_model',
    'piper_dir', 'piper_model', 'kws_root',
  ];
  for (const id of required) {
    const entry = byId.get(id);
    if (!entry || entry.ok !== true) throw new Error('DEPENDENCY_NOT_VERIFIED: ' + id);
  }
  const root = installDir.replace(/[\\/]+$/, '');
  return {
    COVERT_ENGINE_EXE: byId.get('engine_exe').path,
    COVERT_ENGINE_LLAMA_DLL: byId.get('engine_llama_dll').path,
    COVERT_CERTIFICATION_RECORD: byId.get('engine_certification').path,
    COVERT_ENGINE_MODEL: byId.get('resident_model').path,
    CIPHER_MODEL_SHA256: byId.get('resident_model').observed_sha256 || byId.get('resident_model').expected_sha256,
    CIPHER_DOSSIER_BIN: byId.get('dossier_bin').path,
    CIPHER_DOSSIER_STORE: root + '/' + DOSSIER_STORE_RELATIVE,
    CIPHER_ACCEPTANCE_MODEL_CERTIFICATIONS: byId.get('model_certifications').path,
    CIPHER_FFMPEG: byId.get('ffmpeg').path,
    CIPHER_WHISPER_CLI: byId.get('whisper_cli').path,
    CIPHER_WHISPER_MODEL: byId.get('whisper_model').path,
    CIPHER_TTS_PIPER: byId.get('piper_dir').path,
    CIPHER_TTS_PIPER_MODEL: path.basename(byId.get('piper_model').path),
    CIPHER_KWS_ROOT: byId.get('kws_root').path,
    COVERT_ENGINE_TEMPLATE: 'embedded',
    COVERT_ENGINE_CTX: '8192',
    COVERT_ENGINE_BATCH: '256',
    COVERT_ENGINE_UBATCH: '128',
    COVERT_ENGINE_SWA_FULL: 'false',
    COVERT_ENGINE_CPU_TENSOR: 'per_layer_token_embd.weight',
    CIPHER_LEAN_PROJECTION: '1',
    CIPHER_RESIDENT_PROVIDER: 'covert',
  };
}

export function operatorDependencyDefinitions() {
  const kws = kwsPaths();
  const external = 'EXTERNAL_ARTIFACT__NOT_BUNDLED__LICENCE_NOT_EVALUATED';
  const file = (id, filePath, extra = {}) => ({
    id, kind: 'file', path: filePath, required_for_install: true,
    redistribution: 'NOT_CLEARED', licence_status: external, ...extra,
  });
  return [
    file('node_runtime', process.execPath, { required_for_install: true, role: 'node' }),
    file('engine_exe', 'E:/covert-engine-r7/covert-engine.exe', {
      expected_sha256: '171dc6b4cebbfc14ff79a54e2d2ccfe65e10b809e6bff29099cb85291a6c61fa', role: 'engine',
    }),
    file('engine_llama_dll', 'E:/covert-engine-r7/llama.dll', { role: 'engine' }),
    file('engine_certification', 'E:/covert-engine-r7/CERTIFICATION.json', {
      expected_sha256: 'cf1c796c907a866ed92e5f8f0620f179f7e588e9c251fb966ae85ff48dfcdb9c', role: 'evidence',
    }),
    file('resident_model', 'E:/models/gemma4-e4b/gemma-4-E4B-it-ultra-uncensored-heretic-Q4_K_M.gguf', {
      expected_sha256: 'f9dbbe3bdf396f65aec4e801516a1b868a510d96225417a8aa06763e3c5b97dc', role: 'model',
    }),
    file('model_certifications', 'E:/CipherHome/state/model-certifications.json', {
      expected_sha256: 'd922c9f1b9f89ef0bd5b648b13075214f54c276cd2797a2d886adf85e9184951', role: 'evidence',
    }),
    file('dossier_bin', 'E:/covert-engine/target/debug/covert-dossier.exe', { role: 'dossier' }),
    file('ffmpeg', 'C:/CipherModels/ffmpeg/ffmpeg-9.0.2-essentials_build/bin/ffmpeg.exe', {
      role: 'voice', licence_status: 'GPL_3_0_TEXT_READ__EXTERNAL_NOT_BUNDLED',
    }),
    file('ffmpeg_license', 'C:/CipherModels/ffmpeg/ffmpeg-9.0.2-essentials_build/LICENSE', {
      role: 'license_evidence', required_for_install: false, licence_status: 'GPL_3_0_TEXT_READ',
    }),
    file('whisper_cli', 'C:/CipherModels/whisper-cli/Release/whisper-cli.exe', { role: 'voice' }),
    file('whisper_model', 'C:/CipherModels/whisper/ggml-base.en.bin', {
      role: 'voice', expected_sha1: '137c40403d78fd54d454da0f9bd998f78703390c',
    }),
    file('piper_dir', 'C:/CipherModels/tts/piper', { kind: 'directory', role: 'voice' }),
    file('piper_model', 'C:/CipherModels/tts/piper/en_US-amy-medium.onnx', { role: 'voice' }),
    file('kws_root', kws.root, { kind: 'directory', role: 'wake', licence_status: 'PUBLISHER_APACHE_2_0_DECLARED__PROVENANCE_LIMITED' }),
    file('kws_bin', kws.bin, { role: 'wake' }),
    file('kws_version_bin', kws.versionBin, { role: 'wake', required_for_install: false }),
    file('kws_encoder', kws.encoder, { role: 'wake' }),
    file('kws_decoder', kws.decoder, { role: 'wake' }),
    file('kws_joiner', kws.joiner, { role: 'wake' }),
    file('kws_tokens', kws.tokens, { role: 'wake' }),
    file('kws_keywords', kws.keywords, { role: 'wake' }),
  ];
}

export async function buildOperatorManifest(artifactManifest) {
  const dependencies = [];
  for (const definition of operatorDependencyDefinitions()) {
    dependencies.push(await inspectDependency(definition));
  }
  const required = dependencies.filter((entry) => entry.required_for_install !== false);
  return {
    schema: 'cipher-operator-install-manifest/1',
    created_at: new Date().toISOString(),
    source_artifact: {
      manifest: artifactManifest.manifest_file ?? null,
      source: artifactManifest.source,
      file_count: artifactManifest.file_count,
      total_bytes: artifactManifest.total_bytes,
      tree_sha256: artifactManifest.tree_sha256,
    },
    package: {
      format: 'PRODUCT_TREE_PLUS_EXTERNAL_DEPENDENCY_MANIFEST',
      self_contained: false,
      models_bundled: false,
      runtimes_bundled: false,
      operator_home_bundled: false,
      dossier_store: 'COPIED_WITH_PRODUCT_TREE__EXTERNAL_EVIDENCE_REFS_REMAIN',
      redistribution_cleared: false,
    },
    dependencies,
    local_install_ready: required.every((entry) => entry.ok === true),
    required_dependency_count: required.length,
    failed_dependencies: required.filter((entry) => !entry.ok).map((entry) => ({ id: entry.id, reason: entry.reason })),
    boundaries: [
      'local install readiness is not redistribution clearance',
      'cloud credentials and CIPHER_HOME are intentionally absent',
      'external evidence refs remain outside the copied dossier store',
      'vision and live cloud are not evaluated by this manifest',
    ],
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const artifactFile = process.argv[2] || 'E:/cipher-platform/evidence/phase-10-artifact-manifest-20261214-d95.json';
  const outFile = process.argv[3] || 'E:/cipher-platform/evidence/phase-10-operator-install-manifest.json';
  const artifact = JSON.parse(fs.readFileSync(artifactFile, 'utf8'));
  artifact.manifest_file = artifactFile;
  const record = await buildOperatorManifest(artifact);
  fs.writeFileSync(outFile, JSON.stringify(record, null, 2) + '\n', 'utf8');
  console.log(JSON.stringify({
    outFile,
    local_install_ready: record.local_install_ready,
    required_dependency_count: record.required_dependency_count,
    failed_dependencies: record.failed_dependencies,
    redistribution_cleared: record.package.redistribution_cleared,
  }, null, 1));
  process.exit(record.local_install_ready ? 0 : 1);
}
