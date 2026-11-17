// Keep model identity separate from the inference engine's build lineage.
// /v1/system reports the loaded model as engine.model; config.model_path is
// only a consistency check and must never identify an unloaded model by itself.
export function loadedModelIdentity(system) {
  const engine = system?.engine || {};
  const loadedModel = engine.model;
  if (engine.model_loaded !== true || typeof loadedModel !== 'string' || !loadedModel.trim()) {
    return {
      status: 'UNKNOWN',
      label: null,
      source: 'engine /v1/system did not report engine.model for a loaded model',
    };
  }

  const label = loadedModel.trim().split(/[\\/]/).filter(Boolean).at(-1);
  if (!label || label.length > 180 || /[\r\n\0]/.test(label)) {
    return {
      status: 'UNKNOWN',
      label: null,
      source: 'engine /v1/system reported an invalid model identity',
    };
  }

  const configuredPath = system?.config?.model_path;
  const configuredLabel = typeof configuredPath === 'string'
    ? configuredPath.trim().split(/[\\/]/).filter(Boolean).at(-1)
    : null;
  if (configuredLabel && configuredLabel.toLocaleLowerCase() !== label.toLocaleLowerCase()) {
    return {
      status: 'IDENTITY_CONFLICT',
      label: null,
      source: 'engine /v1/system engine.model conflicts with config.model_path',
    };
  }

  return {
    status: 'REPORTED_BY_ENGINE',
    label,
    source: 'engine /v1/system engine.model',
  };
}

export function describeEngineRuntime(system) {
  const policy = system?.execution?.device?.backend_policy;
  const inProcess = policy === 'covert-engine-lfm3-inprocess';
  return {
    label: inProcess
      ? 'Covert Engine · in-process runtime'
      : 'Covert Engine · certified local runtime',
    inferenceBackend: inProcess
      ? 'Covert Engine in-process inference with its linked llama.cpp compute library; model identity is reported separately'
      : 'Covert Engine execution plans over its linked ggml backend; model identity is reported separately',
  };
}
