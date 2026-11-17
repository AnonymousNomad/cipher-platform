import test from 'node:test';
import assert from 'node:assert/strict';
import { describeEngineRuntime, loadedModelIdentity } from '../src/engine/runtime-description.mjs';

test('the engine build lineage is not reported as the loaded model family', () => {
  const system = {
    engine: { model_loaded: true, model: 'Qwen_Qwen3.5-4B-Q4_K_M.gguf', build_id: 'covert-engine-lfm3-inprocess-b11946-qwen35' },
    config: { model_path: 'E:/models/qwen3.5-4b/Qwen_Qwen3.5-4B-Q4_K_M.gguf' },
    execution: { device: { backend_policy: 'covert-engine-lfm3-inprocess' } },
  };
  const model = loadedModelIdentity(system);
  const runtime = describeEngineRuntime(system);

  assert.equal(model.label, 'Qwen_Qwen3.5-4B-Q4_K_M.gguf');
  assert.equal(model.status, 'REPORTED_BY_ENGINE');
  assert.doesNotMatch(runtime.label, /LFM3/i);
  assert.doesNotMatch(runtime.inferenceBackend, /hosting LFM3/i);
  assert.doesNotMatch(JSON.stringify(model), /E:\\|E:\//i, 'local model paths must not be surfaced');
});

test('model identity remains UNKNOWN when the engine reports only configuration or is not loaded', () => {
  assert.deepEqual(loadedModelIdentity({ engine: { model_loaded: true }, config: { model_path: 'qwen-configured.gguf' } }), {
    status: 'UNKNOWN',
    label: null,
    source: 'engine /v1/system did not report engine.model for a loaded model',
  });
  assert.equal(loadedModelIdentity({ engine: { model_loaded: false, model: 'qwen.gguf' } }).status, 'UNKNOWN');
  assert.equal(loadedModelIdentity({
    engine: { model_loaded: true, model: 'qwen-a.gguf' },
    config: { model_path: 'E:/models/qwen-b.gguf' },
  }).status, 'IDENTITY_CONFLICT');
});
