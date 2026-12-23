import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { CIPHER_HOME, CIPHER_EDITION, CIPHER_COLLABORATOR_ID } from '../config.mjs';
import { which } from '../workstation/v0/proc.mjs';
import { hardware as probeHardware } from '../workstation/v0/env.mjs';
import { CATALOG, CATALOG_CHECKED_AT, catalogForPath, catalogById, LICENSE } from './catalog.mjs';
import { registryEntry } from './registry.mjs';
import { verifyArtifactIdentity } from './artifact-identity.mjs';

// Per-collaborator model onboarding profile.
//
// The profile describes what is actually present on THIS machine and what
// license/resource requirements apply. It never downloads a model, reads a
// credential value, calls a provider, or treats an installed CLI as proof of
// API access. Selection is an explicit collaborator decision stored locally;
// the provider gate still verifies the model at load time.

export const MODEL_PROFILE_SCHEMA = 'cipher-model-profile/1';
export const MODEL_PROFILE_PATH = path.join(CIPHER_HOME, 'state', 'model-profile.json');

const STATE_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_DISCOVERED_MODELS = 40;

function now() { return new Date().toISOString(); }
function edition() { return CIPHER_EDITION; }
function collaboratorId() { return CIPHER_COLLABORATOR_ID; }
function subject() {
  return { kind: 'collaborator', id: collaboratorId(), edition: edition() };
}
function sameSubject(a, b) {
  return a?.kind === b?.kind && a?.id === b?.id && a?.edition === b?.edition;
}

function readRaw() {
  try {
    const parsed = JSON.parse(fs.readFileSync(MODEL_PROFILE_PATH, 'utf8'));
    if (parsed?.schema !== MODEL_PROFILE_SCHEMA) return null;
    return parsed;
  } catch {
    return null;
  }
}

function save(profile) {
  fs.mkdirSync(path.dirname(MODEL_PROFILE_PATH), { recursive: true });
  const tmp = `${MODEL_PROFILE_PATH}.tmp-${process.pid}-${Date.now()}`;
  fs.writeFileSync(tmp, JSON.stringify(profile, null, 2), 'utf8');
  fs.renameSync(tmp, MODEL_PROFILE_PATH);
}

function statFile(p) {
  if (!p) return { path: null, exists: false, bytes: null, name: null, error: 'NOT_CONFIGURED' };
  let name = null;
  try { name = path.basename(String(p)); } catch { /* non-path candidate */ }
  try {
    const st = fs.statSync(p);
    return { path: p, exists: st.isFile(), bytes: st.size, name, error: st.isFile() ? null : 'NOT_A_FILE' };
  } catch (e) {
    return { path: p, exists: false, bytes: null, name, error: e?.code || String(e?.message || e) };
  }
}

function localAppData() {
  return process.env.LOCALAPPDATA || '';
}

function firstFile(candidates) {
  const attempted = [];
  for (const p of candidates.filter(Boolean)) {
    const s = statFile(p);
    attempted.push({ path: p, exists: s.exists });
    if (s.exists) return { file: s, attempted };
  }
  return { file: null, attempted };
}

function localRoots() {
  const roots = [];
  if (process.env.CIPHER_MODEL_DIRS) {
    roots.push(...String(process.env.CIPHER_MODEL_DIRS).split(';').map((x) => x.trim()).filter(Boolean));
  }
  roots.push(path.join(CIPHER_HOME, 'models'));
  if (localAppData()) {
    roots.push(path.join(localAppData(), 'Cipher', 'models'));
    roots.push(path.join(localAppData(), 'Programs', 'Cipher', 'models'));
  }
  if (process.env.CIPHER_BACKEND_ROOT) roots.push(path.join(process.env.CIPHER_BACKEND_ROOT, 'models'));
  // Operator legacy stores are candidates, never assumptions. Barry's edition
  // must not depend on the operator's volumes or paths.
  if (edition() === 'operator') {
    roots.push('E:\\models', 'L:\\models');
  }
  return [...new Set(roots.filter(Boolean).map((p) => path.resolve(p)))];
}

function runtimeCandidatesLfm3() {
  const roots = [process.env.COVERT_ENGINE_EXE];
  roots.push(path.join(CIPHER_HOME, 'runtime', 'covert-engine.exe'));
  if (localAppData()) {
    roots.push(path.join(localAppData(), 'Cipher', 'runtime', 'covert-engine.exe'));
    roots.push(path.join(localAppData(), 'Programs', 'Cipher', 'runtime', 'covert-engine.exe'));
  }
  if (edition() === 'operator') {
    roots.push('E:/covert-engine-r8/covert-engine.exe');
    roots.push('E:/covert-engine-r7/covert-engine.exe');
  }
  return roots;
}

function engineCandidatesLfm3() {
  return runtimeCandidatesLfm3();
}

function modelCandidatesLfm3() {
  // R3o: the CIPHER_LLAMA_MODEL_PATH entry is gone with the retired
  // llama-server provider. The Covert Engine's own model variable names the
  // artifact the engine serves.
  const roots = [process.env.COVERT_ENGINE_MODEL, process.env.CIPHER_MODEL];
  roots.push(path.join(CIPHER_HOME, 'models', 'LFM3-1.7B-Q4_K_M.gguf'));
  if (localAppData()) {
    roots.push(path.join(localAppData(), 'Cipher', 'models', 'LFM3-1.7B-Q4_K_M.gguf'));
    roots.push(path.join(localAppData(), 'Programs', 'Cipher', 'models', 'LFM3-1.7B-Q4_K_M.gguf'));
  }
  if (edition() === 'operator') roots.push('E:\\models\\lfm3-1.7b\\LFM3-1.7B-Q4_K_M.gguf');
  return roots;
}

function templateCandidates(modelPath) {
  // R3o: the CIPHER_LLAMA_TEMPLATE_PATH entry is gone with the retired
  // llama-server provider. Models that embed their own chat template (Qwen3.5)
  // declare no template artifact at all.
  const roots = [process.env.COVERT_ENGINE_TEMPLATE];
  if (modelPath) roots.push(path.join(path.dirname(modelPath), 'chat_template.jinja'));
  roots.push(path.join(CIPHER_HOME, 'models', 'chat_template.jinja'));
  if (localAppData()) {
    roots.push(path.join(localAppData(), 'Cipher', 'models', 'chat_template.jinja'));
    roots.push(path.join(localAppData(), 'Programs', 'Cipher', 'models', 'chat_template.jinja'));
  }
  if (edition() === 'operator') roots.push('E:\\models\\lfm3-1.7b\\chat_template.jinja');
  return roots;
}

function engineCandidates() {
  const roots = [process.env.COVERT_ENGINE_EXE];
  if (edition() === 'operator') roots.push('E:\\covert-engine-first-inference\\certified\\covert-engine-afc9898d86ce.exe');
  return roots;
}

// R3o (2026-10-31): Qwen3.5-4B Q4_K_M was the LOCKED Resident model and the
// Covert Engine stayed the ONE authorized inference runtime. The R3n standalone
// llama.cpp cutover is reverted - there is no second token source.
//
// MEASURED 2026-12-03, superseding the R3o note that used to stand here: the
// live certified R7 engine advertises (lfm3, lfm2, qwen2, qwen35, gemma4), so
// "architecture qwen35 is not in the engine's family set" is no longer true.
// The route is also no longer the production primary - R5 (2026-11-16) moved
// the resident to Gemma-4 E4B - so it is kept as a hand-selectable candidate
// with its assets intact.
function modelCandidatesQwen35() {
  // R3o: NOT process.env.COVERT_ENGINE_MODEL - that variable names whatever
  // model the engine is currently serving, so a route that read it could pair
  // its pinned digest with a different artifact.
  const roots = [process.env.CIPHER_QWEN_MODEL_PATH];
  if (edition() === 'operator') roots.push('E:\\models\\qwen3.5-4b\\Qwen_Qwen3.5-4B-Q4_K_M.gguf');
  roots.push(path.join(CIPHER_HOME, 'models', 'Qwen_Qwen3.5-4B-Q4_K_M.gguf'));
  return roots;
}

// The production resident (R5, 2026-11-16). The operator path is not written
// out here: it is read from the canonical registry record 'cipher', so the
// profile cannot name a different artifact than the evidence record does.
function modelCandidatesGemma4() {
  const roots = [process.env.CIPHER_GEMMA_MODEL_PATH];
  const resident = registryEntry('cipher')?.file || null;
  if (edition() === 'operator' && resident) roots.push(resident);
  roots.push(path.join(CIPHER_HOME, 'models', 'gemma-4-E4B-it-ultra-uncensored-heretic-Q4_K_M.gguf'));
  return roots;
}

function covertModelCandidates(kind) {
  if (kind === 'qwen') {
    const roots = [process.env.COVERT_ENGINE_MODEL];
    roots.push(path.join(CIPHER_HOME, 'models', 'Qwen2.5-Coder-3B-Instruct-Q4_K_M.gguf'));
    if (localAppData()) roots.push(path.join(localAppData(), 'Cipher', 'models', 'Qwen2.5-Coder-3B-Instruct-Q4_K_M.gguf'));
    if (edition() === 'operator') {
      roots.push('C:\\CipherModels\\qwen25-coder-3b\\Qwen2.5-Coder-3B-Instruct-Q4_K_M.gguf');
      roots.push('E:\\models\\qwen25-coder-3b\\Qwen2.5-Coder-3B-Instruct-Q4_K_M.gguf');
    }
    return roots;
  }
  const roots = [process.env.COVERT_ENGINE_MODEL];
  roots.push(path.join(CIPHER_HOME, 'models', 'LFM2.5-1.2B-Instruct-Q8_0.gguf'));
  if (localAppData()) roots.push(path.join(localAppData(), 'Cipher', 'models', 'LFM2.5-1.2B-Instruct-Q8_0.gguf'));
  if (edition() === 'operator') roots.push('E:\\models\\lfm2.5-1.2b-instruct\\LFM2.5-1.2B-Instruct-Q8_0.gguf');
  return roots;
}

function covertTokenizerCandidates(kind, modelPath) {
  const roots = [process.env.COVERT_ENGINE_TOKENIZER];
  if (modelPath) roots.push(path.join(path.dirname(modelPath), 'tokenizer.json'));
  if (kind === 'qwen') {
    roots.push(path.join(CIPHER_HOME, 'models', 'tokenizer.json'));
    if (edition() === 'operator') roots.push('E:\\models\\qwen2.5-coder-3b\\tokenizer.json');
  } else if (edition() === 'operator') {
    roots.push('E:\\covert-engine\\out\\lfm2_1.2b\\tokenizer.json');
  }
  return roots;
}

function localLicenseEvidence(modelPath, catalog) {
  const dir = modelPath ? path.dirname(modelPath) : null;
  const local = [];
  if (dir) {
    try {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (!entry.isFile()) continue;
        if (!/^(LICENSE|LICENCE|COPYING|NOTICE)(\..*)?$/i.test(entry.name)) continue;
        const p = path.join(dir, entry.name);
        try { local.push({ name: entry.name, path: p, bytes: fs.statSync(p).size }); } catch { /* unreadable */ }
        if (local.length >= 3) break;
      }
    } catch { /* no directory */ }
  }
  const base = catalog?.license || LICENSE.UNKNOWN;
  // A catalog entry whose licence is UNKNOWN carries NO terms, so it must not
  // report CATALOG_ONLY - that status says the catalog holds licence evidence.
  const catalogTerms = !!catalog?.license && catalog.license !== LICENSE.UNKNOWN;
  const status = catalogTerms && local.length ? 'CATALOG_AND_LOCAL_FILE'
    : catalogTerms ? 'CATALOG_ONLY'
      : local.length ? 'LOCAL_FILE_ONLY'
        : 'UNKNOWN';
  return {
    ...base,
    catalog_id: catalog?.id || null,
    status,
    local_files: local,
    note: base.commercial_note,
    not_legal_advice: true,
  };
}

function gpuVramBytes(gpu) {
  let max = 0;
  for (const d of gpu?.devices || []) {
    const m = String(d.vram || '').match(/([\d.]+)\s*(MiB|MB|GiB|GB)/i);
    if (!m) continue;
    const n = Number(m[1]);
    const mult = /gi?b/i.test(m[2]) ? 1024 ** 3 : 1024 ** 2;
    if (n > 0) max = Math.max(max, Math.round(n * mult));
  }
  return max;
}

function normalizeHardware(stageHardware) {
  const cpus = os.cpus();
  return {
    cpu_model: cpus[0]?.model || null,
    logical_processors: cpus.length,
    ram_bytes: os.totalmem(),
    free_ram_bytes: os.freemem(),
    gpus: (stageHardware?.gpu?.devices || []).map((d) => ({
      name: d.name || 'GPU',
      vram_bytes: (() => {
        const m = String(d.vram || '').match(/([\d.]+)\s*(MiB|MB|GiB|GB)/i);
        if (!m) return null;
        return Math.round(Number(m[1]) * (/gi?b/i.test(m[2]) ? 1024 ** 3 : 1024 ** 2));
      })(),
      driver: d.driver || null,
      source: d.source || null,
    })),
    gpu_probe: stageHardware?.gpu?.availability || (stageHardware ? 'UNKNOWN' : 'NOT_PROBED'),
    source: stageHardware ? 'stage-a/hardware' : 'os+hardware-probe',
  };
}

function resourceFit(catalog, hardware) {
  const r = catalog?.resource || {};
  const need = Number(r.model_bytes || 0) + Number(r.kv_bytes || 0) + Number(r.reserve_bytes || 0);
  const total = hardware?.ram_bytes || 0;
  const free = hardware?.free_ram_bytes || 0;
  const vram = Math.max(0, ...(hardware?.gpus || []).map((g) => g.vram_bytes || 0));
  let fit = 'UNKNOWN';
  if (total) {
    if (free >= need) fit = 'FITS';
    else if (total >= need) fit = 'TIGHT';
    else fit = 'INSUFFICIENT';
  }
  return {
    fit,
    need_bytes: need || null,
    need_mb: need ? Math.ceil(need / 1024 ** 2) : null,
    available_ram_bytes: total || null,
    free_ram_bytes: free || null,
    gpu_vram_bytes: vram || null,
    gpu_can_offload: !!(vram && vram >= (need || Infinity) * 0.55),
    based_on: total ? 'TOTAL_AND_FREE_RAM' : 'UNKNOWN_HARDWARE',
  };
}

function verificationPins(env, catalog) {
  // R3o: the CIPHER_LLAMA_* pin variables belonged to the retired
  // llama-server provider and are gone. The pins that remain are the Covert
  // Engine's own, so a hash can never be compared against the wrong runtime.
  return {
    runtime_sha256_expected: env.COVERT_ENGINE_SHA256 || catalog?.expected?.runtime_sha256 || null,
    model_sha256_expected: env.CIPHER_MODEL_SHA256 || catalog?.expected?.model_sha256 || null,
    template_sha256_expected: catalog?.expected?.template_sha256 || null,
    build_info_expected: env.COVERT_ENGINE_BUILD_INFO || catalog?.expected?.build_info || null,
  };
}

function verificationState(pins) {
  const any = Object.values(pins).some(Boolean);
  return {
    status: any ? 'PINS_PRESENT_NOT_RECOMPUTED' : 'NO_PINS',
    computed_at: null,
    files: [],
    ...pins,
    note: any
      ? 'Expected values are pinned; the provided hash verification action or the provider gate must confirm them at load.'
      : 'No expected hash is pinned. Verification can record actual hashes but cannot prove provenance without a source manifest.',
  };
}

function buildLfm3Route(hardware, pathRuntime) {
  const catalog = catalogById('lfm3-1.7b-q4_k_m');
  const runtime = firstFile([...engineCandidatesLfm3(), pathRuntime]);
  const model = firstFile(modelCandidatesLfm3());
  const modelPath = model.file?.path || null;
  const template = firstFile(templateCandidates(modelPath));
  const license = localLicenseEvidence(modelPath, catalog);
  const pins = verificationPins(process.env, catalog);
  const missing = [];
  if (!runtime.file) missing.push('ENGINE_RUNTIME');
  if (!model.file) missing.push('MODEL');
  if (!template.file) missing.push('TEMPLATE');
  const sizeMatch = model.file && catalog.expected_bytes ? model.file.bytes === catalog.expected_bytes : null;
  let status = missing.length ? `MISSING_${missing.join('_')}` : 'ASSETS_PRESENT';
  if (!missing.length && sizeMatch === false) status = 'SIZE_MISMATCH';
  const canActivate = status === 'ASSETS_PRESENT';
  return {
    route_id: 'lfm3-certified',
    // R3o: the certified LFM3 route is a RECOVERY ARTIFACT, not a primary.
    // Its assets are intact and it stays explicitly selectable by hand, but
    // automatic model fallback to it is disabled (see fallbackFor).
    kind: 'local_recovery',
    label: 'LFM3 on Covert Engine (in-process) — explicit recovery artifact',
    provider: 'covert',
    runtime: runtime.file || { path: null, exists: false, attempted: runtime.attempted },
    model: model.file ? { ...model.file, attempted: model.attempted } : { path: null, exists: false, attempted: model.attempted },
    template: template.file ? { ...template.file, attempted: template.attempted } : { path: null, exists: false, attempted: template.attempted },
    status,
    can_activate: canActivate,
    certification: 'CERTIFIED_ENGINE_RUNTIME; MODEL/TEMPLATE GATE AT LOAD',
    license,
    resource_fit: resourceFit(catalog, hardware),
    verification: verificationState(pins),
    size_matches_expected: sizeMatch,
    activation_env: canActivate ? {
      CIPHER_RESIDENT_PROVIDER: 'covert',
      COVERT_ENGINE_EXE: runtime.file.path,
      COVERT_ENGINE_MODEL: model.file.path,
      COVERT_ENGINE_TEMPLATE: template.file.path,
      ...(pins.model_sha256_expected ? { CIPHER_MODEL_SHA256: pins.model_sha256_expected } : {}),
    } : null,
    evidence: [
      { source: 'filesystem', detail: `runtime=${runtime.file?.path || 'missing'} model=${modelPath || 'missing'} template=${template.file?.path || 'missing'}` },
      { source: 'license', detail: `${license.name} (${license.status})` },
      { source: 'resource', detail: `model ${model.file?.bytes || 'unknown'} bytes; ${catalog.resource.recommended_ram_mb} MB recommended` },
    ],
    requires: canActivate ? ['explicit selection', 'provider gate at load', 'license acknowledgement when restricted'] : ['missing assets'],
    notes: 'The provider gate, not this profile, proves the live runtime/model/template hashes at load.',
  };
}

// R3o: the architecture gate is a property of the ENGINE BUILD. Ask the live
// engine first - it is the authority on what it can serve - and fall back to
// the documented default set only when it cannot be reached. The source is
// recorded either way.
//
// The default is the family set the CERTIFIED R7 build advertises, read from
// the live listener's GET /v1/system on 2026-12-03. Until then it was the
// R3o-era set (lfm3, lfm2, qwen2), which the engine had overtaken twice: it
// gained qwen35 (R3o adaptation) and then gemma4 (R5 resident change). A
// default that lags the certified build makes every architecture-gated route
// report a blocker that no longer exists.
//
// An unreachable engine is still NOT an open gate: this default is a statement
// about the certified build, not evidence about whatever binary may be holding
// the port. The load-time certified-identity gate decides which engine
// actually serves a turn.
export const ENGINE_ADMITTED_FAMILIES_DEFAULT = ['lfm3', 'lfm2', 'qwen2', 'qwen35', 'gemma4'];

async function engineAdmission() {
  try {
    const { health } = await import('../engine/covert-client.mjs');
    const h = await health();
    const families = h?.system?.supported_families;
    if (Array.isArray(families) && families.length) {
      return { families: families.slice(), source: 'engine /v1/system supported_families', live: true };
    }
  } catch {
    // Fall through to the documented default.
  }
  return {
    families: [...ENGINE_ADMITTED_FAMILIES_DEFAULT],
    source: 'certified R7 default (engine not reachable at profile refresh)',
    live: false,
  };
}

function resourceDetail(catalog) {
  const r = catalog?.resource || {};
  const kv = r.kv_bytes ?? 'unknown';
  if (r.kv_bytes_source) return `kv ${kv} bytes - ${r.kv_bytes_source}`;
  if (r.state_bytes_total) return `kv ${kv} bytes attention-only; measured hybrid state total ${r.state_bytes_total} bytes (${r.state_measurement_source})`;
  return `kv ${kv} bytes (attention KV only; hybrid recurrent state not yet sized)`;
}

// One route gated by the ENGINE's architecture admission. The gate is a
// property of the engine build, so it is asked live and reported either way.
// `blockerCode` names the refusal the route would report; it is a parameter
// because the code must name the architecture the engine actually refused.
function buildEngineGatedRoute({ id, label, kind, catalogId, hardware, modelCandidates, admission, blockerCode }) {
  const catalog = catalogById(catalogId);
  // The adapted engine is a COVERT ENGINE build, so it is discovered from the
  // same places as the certified one. COVERT_ENGINE_EXE is first in that list,
  // so pointing it at the adapted build is all that changes when it lands.
  const engine = firstFile(runtimeCandidatesLfm3());
  const model = firstFile(modelCandidates);
  const modelPath = model.file?.path || null;
  const license = localLicenseEvidence(modelPath, catalog);
  const pins = verificationPins(process.env, catalog);
  const missing = [];
  if (!engine.file) missing.push('ENGINE_RUNTIME');
  if (!model.file) missing.push('MODEL');
  const sizeMatch = model.file && catalog.expected_bytes ? model.file.bytes === catalog.expected_bytes : null;
  let status = missing.length ? `MISSING_${missing.join('_')}` : 'ASSETS_PRESENT';
  if (!missing.length && sizeMatch === false) status = 'SIZE_MISMATCH';
  const requiredFamily = catalog.architecture || null;
  const admitted = requiredFamily ? admission.families.includes(requiredFamily) : null;
  const assetsPresent = status === 'ASSETS_PRESENT';
  const canActivate = assetsPresent && admitted !== false;
  if (assetsPresent && admitted === false) status = 'ASSETS_PRESENT_ENGINE_ARCH_NOT_ADMITTED';
  return {
    route_id: id,
    kind,
    label,
    provider: 'covert',
    runtime: engine.file || { path: null, exists: false, attempted: engine.attempted },
    model: model.file ? { ...model.file, attempted: model.attempted } : { path: null, exists: false, attempted: model.attempted },
    template: {
      path: null,
      exists: false,
      embedded: true,
      note: 'chat template is embedded in the GGUF and is pinned by the model SHA-256',
    },
    tokenizer: {
      path: null,
      exists: false,
      embedded: true,
      note: 'tokenizer is embedded in the GGUF and is pinned by the model SHA-256',
    },
    status,
    can_activate: canActivate,
    certification: 'CERTIFIED_ENGINE_RUNTIME; MODEL_LICENSE_AND_HASH_REQUIRE_VERIFICATION',
    license,
    resource_fit: resourceFit(catalog, hardware),
    verification: verificationState(pins),
    size_matches_expected: sizeMatch,
    engine_support: {
      required_arch_family: requiredFamily,
      admitted,
      admitted_families: [...admission.families],
      source: admission.source,
      blocker: admitted === false ? blockerCode : null,
    },
    activation_env: canActivate ? {
      CIPHER_RESIDENT_PROVIDER: 'covert',
      COVERT_ENGINE_EXE: engine.file.path,
      COVERT_ENGINE_MODEL: model.file.path,
      ...(pins.model_sha256_expected ? { CIPHER_MODEL_SHA256: pins.model_sha256_expected } : {}),
    } : null,
    evidence: [
      { source: 'filesystem', detail: `engine=${engine.file?.path || 'missing'} model=${modelPath || 'missing'}` },
      { source: 'license', detail: `${license.name} (${license.status})` },
      { source: 'resource', detail: `model ${model.file?.bytes || 'unknown'} bytes; ${resourceDetail(catalog)}` },
      { source: 'engine_gate', detail: `architecture "${requiredFamily}" admitted=${admitted} by ${admission.source}` },
    ],
    requires: canActivate
      ? ['explicit selection', 'engine health and identity gate at load', `engine admits architecture ${requiredFamily}`]
      : [`Covert Engine ${requiredFamily} architecture admission (engine adaptation)`, 'engine health and identity gate at load'],
    notes: 'The Covert Engine is the only authorized inference runtime; this route changes which MODEL it serves, never who serves it. Selecting it grants no Authority and no capability: tool calls still pass through invoke() -> assignment gate -> Authority -> Resource Admission.',
  };
}

function buildCovertRoute({ id, label, kind, modelCandidates, tokenizerCandidates: tokenizerPaths, catalogId, hardware }) {
  const catalog = catalogById(catalogId);
  const engine = firstFile(engineCandidates());
  const model = firstFile(modelCandidates);
  const modelPath = model.file?.path || null;
  const tokenizer = firstFile(tokenizerPaths(modelPath));
  const license = localLicenseEvidence(modelPath, catalog);
  const pins = verificationPins(process.env, catalog);
  const missing = [];
  if (!engine.file) missing.push('ENGINE_RUNTIME');
  if (!model.file) missing.push('MODEL');
  if (!tokenizer.file) missing.push('TOKENIZER');
  const sizeMatch = model.file && catalog.expected_bytes ? model.file.bytes === catalog.expected_bytes : null;
  let status = missing.length ? `MISSING_${missing.join('_')}` : 'ASSETS_PRESENT';
  if (!missing.length && sizeMatch === false) status = 'SIZE_MISMATCH';
  const canActivate = status === 'ASSETS_PRESENT';
  return {
    route_id: id,
    kind,
    label,
    provider: 'covert',
    runtime: engine.file || { path: null, exists: false, attempted: engine.attempted },
    model: model.file ? { ...model.file, attempted: model.attempted } : { path: null, exists: false, attempted: model.attempted },
    tokenizer: tokenizer.file ? { ...tokenizer.file, attempted: tokenizer.attempted } : { path: null, exists: false, attempted: tokenizer.attempted },
    status,
    can_activate: canActivate,
    certification: 'CERTIFIED_ENGINE_RUNTIME; MODEL_LICENSE_AND_HASH_REQUIRE_VERIFICATION',
    license,
    resource_fit: resourceFit(catalog, hardware),
    verification: verificationState(pins),
    size_matches_expected: sizeMatch,
    activation_env: canActivate ? {
      CIPHER_RESIDENT_PROVIDER: 'covert',
      COVERT_ENGINE_EXE: engine.file.path,
      COVERT_ENGINE_MODEL: model.file.path,
      COVERT_ENGINE_TOKENIZER: tokenizer.file.path,
      ...(pins.model_sha256_expected ? { CIPHER_MODEL_SHA256: pins.model_sha256_expected } : {}),
    } : null,
    evidence: [
      { source: 'filesystem', detail: `engine=${engine.file?.path || 'missing'} model=${modelPath || 'missing'} tokenizer=${tokenizer.file?.path || 'missing'}` },
      { source: 'license', detail: `${license.name} (${license.status})` },
    ],
    requires: canActivate ? ['explicit selection', 'license acknowledgement', 'engine health and identity gate at load'] : ['missing assets'],
    notes: 'Fallback route. It does not claim commercial rights from the model license.',
  };
}

async function pathWhich(command) {
  try { return await which(command); } catch { return null; }
}

async function externalCandidates(aiTools) {
  const stage = new Map((aiTools || []).map((t) => [String(t.tool), t]));
  const specs = [
    { id: 'codex-cli', label: 'Codex CLI', command: 'codex', tool: 'codex' },
    { id: 'grok-cli', label: 'Grok CLI', command: 'grok', tool: 'grok' },
    { id: 'freebuff-cli', label: 'Freebuff', command: 'freebuff', tool: 'freebuff' },
    { id: 'opencode-cli', label: 'OpenCode CLI', command: 'opencode', tool: 'opencode' },
  ];
  const out = [];
  for (const spec of specs) {
    const s = stage.get(spec.tool);
    const found = s?.available ? { path: s.path, version: s.version || null, source: 'stage-a' } : await pathWhich(spec.command).then((p) => (p ? { path: p, version: null, source: 'where' } : null));
    if (!found) continue;
    out.push({
      route_id: spec.id,
      kind: 'external_candidate',
      label: spec.label,
      provider: 'external',
      status: 'CANDIDATE_NOT_VERIFIED',
      can_activate: false,
      reason: 'TOOL_PRESENT_ACCESS_UNVERIFIED',
      evidence: [{ source: found.source, detail: `tool found at ${found.path}${found.version ? ` (${found.version})` : ''}; no access test was performed` }],
      authentication_present: 'UNKNOWN',
      next_step: 'Verify authorization/access and add an approved adapter before any use.',
    });
  }
  const envSpecs = [
    { id: 'openai-route', label: 'OpenAI / GPT route', names: ['OPENAI_API_KEY', 'AZURE_OPENAI_API_KEY', 'CIPHER_OPENAI_BASE_URL'] },
    { id: 'grok-api-route', label: 'xAI / Grok API route', names: ['XAI_API_KEY', 'GROK_API_KEY'] },
    { id: 'freebuff-route', label: 'Freebuff route', names: ['FREEBUFF_API_KEY', 'FREEBUFF_HOME'] },
    { id: 'custom-openai-route', label: 'Custom OpenAI-compatible route', names: ['CIPHER_EXTERNAL_PROVIDER_URL', 'CIPHER_EXTERNAL_PROVIDER_TOKEN'] },
  ];
  for (const spec of envSpecs) {
    const present = spec.names.filter((n) => process.env[n] && String(process.env[n]).length > 0);
    if (!present.length) continue;
    out.push({
      route_id: spec.id,
      kind: 'external_candidate',
      label: spec.label,
      provider: 'external',
      status: 'CANDIDATE_NOT_VERIFIED',
      can_activate: false,
      reason: 'CONFIGURATION_PRESENT_ACCESS_UNVERIFIED',
      evidence: [{ source: 'environment', detail: `${present.join(', ')} present (values not read); no network or access test was performed` }],
      authentication_present: 'CONFIGURED_NOT_TESTED',
      next_step: 'Confirm authorization and adapter support; never treat a key name as proof of access.',
    });
  }
  return out;
}

async function discoverModelFiles(routes) {
  const used = new Set();
  for (const r of routes) {
    for (const p of [r.model?.path, r.template?.path, r.tokenizer?.path]) if (p) used.add(path.resolve(p).toLowerCase());
  }
  const found = [];
  const seen = new Set();
  for (const root of localRoots()) {
    if (found.length >= MAX_DISCOVERED_MODELS) break;
    let entries = [];
    try { entries = fs.readdirSync(root, { withFileTypes: true }); } catch { continue; }
    const files = [];
    for (const entry of entries) {
      const full = path.join(root, entry.name);
      if (entry.isFile() && /\.gguf$/i.test(entry.name)) files.push(full);
      else if (entry.isDirectory() && files.length < 20) {
        try {
          for (const child of fs.readdirSync(full, { withFileTypes: true })) {
            if (child.isFile() && /\.gguf$/i.test(child.name)) files.push(path.join(full, child.name));
          }
        } catch { /* unreadable subdirectory */ }
      }
    }
    for (const file of files) {
      if (found.length >= MAX_DISCOVERED_MODELS) break;
      const key = path.resolve(file).toLowerCase();
      if (seen.has(key) || used.has(key)) continue;
      seen.add(key);
      const s = statFile(file);
      if (!s.exists) continue;
      const cat = catalogForPath(file);
      found.push({
        path: file,
        bytes: s.bytes,
        catalog_id: cat?.id || null,
        family: cat?.family || 'UNKNOWN',
        license: cat ? { ...cat.license, status: cat.license === LICENSE.UNKNOWN ? 'UNKNOWN' : 'CATALOG_ONLY' } : { ...LICENSE.UNKNOWN, status: 'UNKNOWN' },
        status: 'DISCOVERED_NOT_WIRED',
        can_activate: false,
        reason: cat ? 'MODEL_NOT_SELECTED_OR_RUNTIME_NOT_CONFIGURED' : 'UNKNOWN_MODEL_FAMILY_AND_LICENSE',
        note: 'Discovery only. Cipher did not load, download, hash, or modify this model.',
      });
    }
  }
  return found;
}

function recommend(routes, hardware) {
  const runnable = routes.filter((r) => r.can_activate);
  // The production resident is the primary: R5 (2026-11-16) moved the resident
  // to Gemma-4 E4B, and on 2026-12-03 the catalog and this profile were
  // corrected to follow the production binding instead of the R3o-era Qwen
  // lock. The rule the R3o directive set still governs: the recommendation
  // names the primary whenever its ASSETS are present, even when the engine's
  // architecture gate blocks serving it, and the blocker is reported in the
  // caveats instead of being hidden by nominating a different model.
  const assetComplete = (r) => r && !String(r.status || '').startsWith('MISSING') && r.size_matches_expected !== false;
  const locked = routes.find((r) => r.route_id === 'gemma4-e4b-primary');
  const primary = (assetComplete(locked) ? locked : null)
    || runnable.find((r) => r.route_id === 'qwen35-4b-primary')
    || runnable.find((r) => r.route_id === 'lfm3-certified')
    || runnable.find((r) => r.route_id === 'qwen-covert-certified')
    || runnable.find((r) => r.route_id === 'lfm25-recovery')
    || null;
  if (!primary) {
    return {
      route_id: null,
      label: null,
      why: 'No runnable local brain route was found on this machine. Deterministic routing, project discovery and the other tools still work; no model was downloaded or assumed.',
      confidence: 0.95,
      license_ack_required: false,
      caveats: [
        'No local model is present at the checked paths, or the runtime/model/template set is incomplete.',
        'External tools/keys are candidates only; presence is not access and no adapter is verified.',
      ],
      next_actions: [
        'Provide an approved local model/runtime and re-run discovery, or configure an approved external provider separately.',
        'Do not download or purchase anything automatically.',
      ],
    };
  }
  const caveats = [];
  if (primary.license?.requires_acknowledgement) caveats.push(`${primary.license.name}: ${primary.license.commercial_note}`);
  if (primary.resource_fit?.fit === 'TIGHT') caveats.push('Memory fit is tight; expect slower or failed loads under pressure.');
  if (primary.resource_fit?.fit === 'INSUFFICIENT') caveats.push('Measured memory is below the estimated requirement.');
  if (!primary.can_activate) {
    caveats.push(
      `The locked primary is present but not runnable: ${primary.status}`
      + `${primary.engine_support?.blocker ? ` (${primary.engine_support.blocker})` : ''}.`
      + ' The defect is in the runtime, not the model; it is reported, not substituted.',
    );
  }
  return {
    route_id: primary.route_id,
    label: primary.label,
    why: primary.can_activate
      ? `This route has present runtime/model assets (${primary.status}) and is the strongest currently available local option.`
      : `The locked primary has present runtime/model assets (${primary.status}) but the engine cannot serve it yet; it is still the target and the blocker is reported below.`,
    confidence: (primary.route_id === 'lfm3-certified' || primary.route_id === 'qwen35-4b-primary' || primary.route_id === 'gemma4-e4b-primary') ? 0.9 : 0.75,
    activation_state: primary.can_activate ? 'RUNNABLE' : 'BLOCKED',
    license_ack_required: !!primary.license?.requires_acknowledgement,
    caveats,
    next_actions: primary.can_activate
      ? [
        'Review the license and resource evidence; selection does not install or download anything.',
        `Select the route explicitly. A restart is required before it can be used.`,
      ]
      : [
        'Do not substitute another model: correct the engine-side blocker and re-run discovery.',
        'The recovery route stays selectable BY HAND; automatic substitution is disabled.',
      ],
  };
}

function fallbackFor(routes) {
  // R3o (operator directive 2026-10-31): AUTOMATIC MODEL FALLBACK IS DISABLED.
  //
  // The production resident (Gemma-4 E4B) is the primary. If the engine cannot
  // serve it, the failure is reported and the defect is corrected - the
  // Resident never silently reverts to another model. The retained Qwen3.5
  // candidate, the certified LFM3 route and the other Covert routes stay in
  // the route list with their assets intact and remain explicitly selectable
  // BY HAND as recovery artifacts.
  const recovery = routes
    .filter((r) => r.kind === 'local_recovery' || r.kind === 'local_fallback')
    .map((r) => r.route_id);
  return {
    chain: [],
    status: 'DISABLED_BY_POLICY',
    live_test_required: false,
    automatic_model_substitution: false,
    manual_recovery_routes: recovery,
    note: 'Automatic model fallback is disabled by operator directive (2026-10-31). A model failure is REPORTED, not substituted. The recovery routes keep their assets intact and can still be chosen explicitly by hand.',
  };
}

function attachSelected(profile, previous) {
  const selected = previous?.selected_route;
  if (!selected?.route_id) return null;
  const route = (profile.routes || []).find((r) => r.route_id === selected.route_id);
  if (!route) {
    return { ...selected, status: 'ROUTE_NO_LONGER_PRESENT', reason: 'SELECTED_ROUTE_NOT_FOUND_IN_CURRENT_PROFILE' };
  }
  const status = route.can_activate ? 'RESTART_REQUIRED' : 'ROUTE_NO_LONGER_RUNNABLE';
  return {
    ...selected,
    label: route.label,
    provider: route.provider,
    status,
    activation_env: route.activation_env,
    route_status: route.status,
    reason: route.can_activate ? 'Provider settings are applied at the next backend launch.' : 'The selected route is no longer runnable.',
  };
}

export async function refreshModelProfile({ hardware: stageHardware = null, aiTools = null } = {}) {
  const previousRaw = readRaw();
  const previous = previousRaw && sameSubject(previousRaw.subject, subject()) ? previousRaw : null;
  let hwSource = stageHardware;
  if (!hwSource) {
    try { hwSource = await probeHardware({ fresh: false }); } catch { hwSource = null; }
  }
  const hardware = normalizeHardware(hwSource);
  const pathRuntime = await pathWhich('covert-engine.exe');
  const admission = await engineAdmission();
  const routes = [
    buildEngineGatedRoute({
      id: 'gemma4-e4b-primary',
      label: 'Gemma-4 E4B Q4_K_M on the Covert Engine — production resident primary (licence UNKNOWN)',
      kind: 'local_primary',
      catalogId: 'gemma4-e4b-uncensored-heretic-q4_k_m',
      modelCandidates: modelCandidatesGemma4(),
      admission,
      blockerCode: 'ENGINE_FAMILY_SET_EXCLUDES_GEMMA4',
      hardware,
    }),
    // The route id keeps its R3o name: saved selections, receipts, the
    // decision record and the escalation tier all name it. Only its role
    // changed - it is a retained candidate, not the production primary.
    buildEngineGatedRoute({
      id: 'qwen35-4b-primary',
      label: 'Qwen3.5 4B Q4_K_M on the Covert Engine (Apache-2.0) — retained candidate',
      kind: 'local_candidate',
      catalogId: 'qwen3.5-4b-q4_k_m',
      modelCandidates: modelCandidatesQwen35(),
      admission,
      blockerCode: 'ENGINE_FAMILY_SET_EXCLUDES_QWEN35',
      hardware,
    }),
    buildLfm3Route(hardware, pathRuntime),
    buildCovertRoute({
      id: 'qwen-covert-certified',
      label: 'Covert Engine fallback: Qwen2.5-Coder-3B (research license)',
      kind: 'local_fallback',
      modelCandidates: covertModelCandidates('qwen'),
      tokenizerCandidates: (mp) => covertTokenizerCandidates('qwen', mp),
      catalogId: 'qwen2.5-coder-3b-instruct',
      hardware,
    }),
    buildCovertRoute({
      id: 'lfm25-recovery',
      label: 'Covert Engine recovery: LFM2.5 1.2B',
      kind: 'local_recovery',
      modelCandidates: covertModelCandidates('lfm25'),
      tokenizerCandidates: (mp) => covertTokenizerCandidates('lfm25', mp),
      catalogId: 'lfm2.5-1.2b-instruct-q8_0',
      hardware,
    }),
  ];
  const candidates = await discoverModelFiles(routes);
  const external = await externalCandidates(aiTools);
  const recommendation = recommend(routes, hardware);
  const profile = {
    schema: MODEL_PROFILE_SCHEMA,
    manifest_version: 1,
    generated_at: now(),
    updated_at: now(),
    revision: previous ? (previous.revision || 1) + 1 : 1,
    subject: subject(),
    hardware,
    routes,
    candidate_models: candidates,
    external_candidates: external,
    recommendation,
    fallback: fallbackFor(routes),
    selected_route: null,
    policy: {
      discovery: 'read-only, bounded known roots',
      no_automatic_download: true,
      no_account_purchases: true,
      no_network_access_test_without_selection: true,
      credentials_never_read: true,
      external_candidates_are_not_access: true,
      selection_requires_explicit_confirmation: true,
      license_acknowledgement_required_when_restricted: true,
      hashing: 'EXPLICIT_ACTION_ONLY',
      grants_authority: false,
      mutates_projects: false,
    },
    limitations: [
      'A present file is not proof that the server can load it; the provider gate verifies at load.',
      'A configured fallback is not a tested fallback until it is exercised.',
      'License summaries are evidence pointers, not legal advice.',
    ],
    catalog_checked_at: CATALOG_CHECKED_AT,
  };
  profile.selected_route = attachSelected(profile, previous);
  save(profile);
  return profile;
}

export function modelProfileStatus() {
  const profile = readRaw();
  if (!profile) return { schema: MODEL_PROFILE_SCHEMA, status: 'NOT_READY', reason: 'NOT_GENERATED' };
  if (!sameSubject(profile.subject, subject())) {
    return {
      schema: MODEL_PROFILE_SCHEMA,
      status: 'SUBJECT_CHANGED',
      reason: 'PROFILE_BELONGS_TO_ANOTHER_COLLABORATOR_OR_EDITION',
      subject: profile.subject,
      current_subject: subject(),
    };
  }
  const age = Date.now() - Date.parse(profile.generated_at || 0);
  let selected = profile.selected_route;
  if (selected?.status === 'RESTART_REQUIRED' && selected.activation_env && typeof selected.activation_env === 'object') {
    const applied = Object.entries(selected.activation_env).every(([k, v]) => process.env[k] === v);
    if (applied) {
      selected = {
        ...selected,
        status: 'APPLIED_THIS_PROCESS',
        reason: 'The saved provider environment is present in this backend process; provider health separately reports readiness.',
      };
    }
  }
  return { ...profile, selected_route: selected, status: 'AVAILABLE', age_ms: age, stale: age > STATE_TTL_MS };
}

export function modelProfileBriefing(profile = modelProfileStatus()) {
  if (!profile || profile.status === 'NOT_READY') {
    return { available: false, status: profile?.status || 'NOT_READY', reason: profile?.reason || 'NOT_GENERATED' };
  }
  if (profile.status === 'SUBJECT_CHANGED') {
    return { available: false, status: 'SUBJECT_CHANGED', reason: profile.reason };
  }
  return {
    available: true,
    status: 'AVAILABLE',
    generated_at: profile.generated_at,
    revision: profile.revision,
    stale: !!profile.stale,
    hardware: {
      cpu_model: profile.hardware?.cpu_model || null,
      logical_processors: profile.hardware?.logical_processors || null,
      ram_gb: profile.hardware?.ram_bytes ? Math.round(profile.hardware.ram_bytes / 1024 ** 3 * 10) / 10 : null,
      gpus: (profile.hardware?.gpus || []).map((g) => g.name),
    },
    recommendation: profile.recommendation,
    selected_route: profile.selected_route,
    fallback: profile.fallback,
    routes: (profile.routes || []).map((r) => ({
      route_id: r.route_id,
      label: r.label,
      kind: r.kind,
      provider: r.provider,
      status: r.status,
      can_activate: r.can_activate,
      certification: r.certification,
      license: { name: r.license?.name, commercial_use: r.license?.commercial_use, requires_acknowledgement: r.license?.requires_acknowledgement, status: r.license?.status },
      resource_fit: r.resource_fit?.fit || 'UNKNOWN',
      verification: r.verification?.status || 'UNKNOWN',
    })),
    candidate_models: (profile.candidate_models || []).slice(0, 10).map((m) => ({ path: m.path, bytes: m.bytes, family: m.family, license: m.license?.name, status: m.status })),
    external_candidates: profile.external_candidates || [],
    policy: profile.policy,
    limitations: profile.limitations,
  };
}

export async function selectModelRoute({ route_id, confirm = false, acknowledge_license = false, actor = 'collaborator' } = {}) {
  if (!confirm) { const e = new Error('SELECTION_CONFIRMATION_REQUIRED'); e.code = 'SELECTION_CONFIRMATION_REQUIRED'; throw e; }
  const initial = readRaw();
  if (!initial) { const e = new Error('MODEL_PROFILE_NOT_READY'); e.code = 'MODEL_PROFILE_NOT_READY'; throw e; }
  if (!sameSubject(initial.subject, subject())) { const e = new Error('PROFILE_SUBJECT_CHANGED'); e.code = 'PROFILE_SUBJECT_CHANGED'; throw e; }
  if (!(initial.routes || []).some((r) => r.route_id === route_id)) {
    const e = new Error('ROUTE_NOT_FOUND'); e.code = 'ROUTE_NOT_FOUND'; throw e;
  }

  // Presence and byte size are only a preflight. A route is not selectable
  // until its expected identity has actually been recomputed and accepted.
  await verifyModelRoute({ route_id, confirm: true });
  const profile = readRaw();
  const route = (profile.routes || []).find((r) => r.route_id === route_id);
  if (!route?.can_activate || route.verification?.status !== 'VERIFIED') {
    const verificationStatus = route?.verification?.status;
    const e = new Error('ROUTE_NOT_RUNNABLE');
    e.code = verificationStatus === 'MISMATCH'
      ? 'HASH_MISMATCH'
      : verificationStatus === 'IDENTITY_UNVERIFIED_TIMEOUT'
        ? 'IDENTITY_UNVERIFIED_TIMEOUT'
        : 'ROUTE_NOT_RUNNABLE';
    e.status = route?.status;
    e.verification_status = verificationStatus ?? null;
    throw e;
  }
  if (route.license?.requires_acknowledgement && !acknowledge_license) {
    const e = new Error('LICENSE_ACKNOWLEDGEMENT_REQUIRED');
    e.code = 'LICENSE_ACKNOWLEDGEMENT_REQUIRED';
    throw e;
  }
  profile.selected_route = {
    route_id: route.route_id,
    label: route.label,
    provider: route.provider,
    selected_at: now(),
    selected_by: String(actor).slice(0, 80),
    status: 'RESTART_REQUIRED',
    reason: 'Provider settings are applied at the next backend launch; no live process was changed.',
    license_acknowledged: !!acknowledge_license,
    license: { name: route.license?.name, commercial_use: route.license?.commercial_use, source: route.license?.source },
    activation_env: route.activation_env,
    activation_mode: 'NEXT_BACKEND_LAUNCH',
  };
  profile.revision = (profile.revision || 1) + 1;
  profile.updated_at = now();
  save(profile);
  return modelProfileStatus();
}

async function hashFile(file) {
  return new Promise((resolve) => {
    try {
      const st = fs.statSync(file);
      if (!st.isFile()) return resolve({ ok: false, error: 'NOT_A_FILE' });
      const h = crypto.createHash('sha256');
      const stream = fs.createReadStream(file);
      stream.on('data', (c) => h.update(c));
      stream.on('error', (e) => resolve({ ok: false, error: e?.code || String(e?.message || e) }));
      stream.on('end', () => resolve({ ok: true, sha256: h.digest('hex'), bytes: st.size }));
    } catch (e) {
      resolve({ ok: false, error: e?.code || String(e?.message || e) });
    }
  });
}

// The decision table for one verification pass. Exported so the state machine
// can be tested directly, without adding an injectable hash implementation to
// the gate itself.
//
// A deadline expiry is INCONCLUSIVE: the expected digest was neither computed
// nor contradicted, so the route keeps its activation data and reports its own
// state. Only a computed digest that contradicts the pin is a MISMATCH, and a
// pass is still only ever a computed digest that matches.
export function verificationOutcome(computed = []) {
  const expectedChecks = computed.filter((c) => c.expected_sha256);
  const mismatch = expectedChecks.some((c) => c.match === false);
  // Keyed on the transient flag itself, not inferred from the match value, so
  // an unpinned artifact that could not be hashed is never reported as
  // HASH_RECORDED when nothing was recorded.
  const inconclusive = computed.some((c) => c.transient === true);
  return {
    mismatch,
    inconclusive,
    expected: expectedChecks.length,
    status: mismatch
      ? 'MISMATCH'
      : inconclusive
        ? 'IDENTITY_UNVERIFIED_TIMEOUT'
        : expectedChecks.length
          ? 'VERIFIED'
          : 'HASH_RECORDED',
  };
}

export async function verifyModelRoute({ route_id, confirm = false } = {}) {
  if (!confirm) { const e = new Error('VERIFICATION_CONFIRMATION_REQUIRED'); e.code = 'VERIFICATION_CONFIRMATION_REQUIRED'; throw e; }
  const profile = readRaw();
  if (!profile) { const e = new Error('MODEL_PROFILE_NOT_READY'); e.code = 'MODEL_PROFILE_NOT_READY'; throw e; }
  if (!sameSubject(profile.subject, subject())) { const e = new Error('PROFILE_SUBJECT_CHANGED'); e.code = 'PROFILE_SUBJECT_CHANGED'; throw e; }
  const route = (profile.routes || []).find((r) => r.route_id === route_id);
  if (!route) { const e = new Error('ROUTE_NOT_FOUND'); e.code = 'ROUTE_NOT_FOUND'; throw e; }
  const files = [
    { role: 'runtime', path: route.runtime?.path, expected: route.verification?.runtime_sha256_expected || null },
    { role: 'model', path: route.model?.path, expected: route.verification?.model_sha256_expected || null },
    { role: 'template', path: route.template?.path, expected: route.verification?.template_sha256_expected || null },
    { role: 'tokenizer', path: route.tokenizer?.path, expected: null },
  ].filter((f) => f.path);
  const computed = [];
  for (const f of files) {
    let h;
    if (f.role === 'model') {
      const identity = await verifyArtifactIdentity({
        file: f.path,
        bytes: route.model?.bytes ?? null,
        sha256: f.expected,
      }, { persist: true });
      h = {
        ok: identity.ok,
        sha256: identity.sha256 ?? identity.actual_sha256 ?? null,
        bytes: identity.bytes ?? identity.bytes_on_disk ?? null,
        error: identity.ok ? null : identity.error,
        transient: identity.transient === true,
      };
    } else {
      h = await hashFile(f.path);
    }
    computed.push({
      role: f.role,
      path: f.path,
      expected_sha256: f.expected,
      actual_sha256: h.ok ? h.sha256 : null,
      bytes: h.ok ? h.bytes : null,
      match: f.expected ? (h.ok ? h.sha256 === f.expected : (h.transient ? null : false)) : null,
      error: h.ok ? null : h.error,
      transient: h.transient === true,
    });
  }
  const outcome = verificationOutcome(computed);
  route.verification = {
    ...route.verification,
    status: outcome.status,
    computed_at: now(),
    files: computed,
  };
  if (outcome.mismatch) {
    route.verification.disabled_activation_env = route.activation_env;
    route.can_activate = false;
    route.status = 'HASH_MISMATCH';
    route.activation_env = null;
    if (profile.selected_route?.route_id === route.route_id) {
      profile.selected_route.status = 'ROUTE_FAILED_VERIFICATION';
      profile.selected_route.reason = 'A pinned hash did not match; the route is disabled until resolved.';
    }
  } else if (outcome.inconclusive) {
    // Nothing was proven and nothing was disproven. The route keeps its own
    // status and its activation data, and this attempt grants nothing:
    // selection still requires verification.status === 'VERIFIED'.
    route.verification.note = 'The identity could not be recomputed within the deadline, so this attempt is inconclusive. The route is neither verified nor disabled, and a selection is still refused until a digest completes.';
  } else if (outcome.status === 'VERIFIED') {
    // A later pass must be able to repair an earlier rejection. Restore only
    // the activation data that the current valid identity just proved.
    route.can_activate = route.engine_support?.admitted !== false;
    route.status = route.can_activate ? 'ASSETS_PRESENT' : route.status;
    route.activation_env = route.verification.disabled_activation_env || route.activation_env;
    delete route.verification.disabled_activation_env;
  }
  profile.revision = (profile.revision || 1) + 1;
  profile.updated_at = now();
  save(profile);
  return modelProfileStatus();
}
