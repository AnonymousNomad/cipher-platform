// Hugging Face catalogue slice - public surface.
//
// searchModels: anonymous GGUF search.
// modelFiles:   anonymous repository info + recursive file tree.
// installModel: download to E: or L:, verify the publisher LFS oid, then
//               register through the ModelScope installer as UNCERTIFIED.

export {
  searchModels,
  HF_BASE_URL,
  HF_API_BASE_URL,
  HF_SEARCH_SCHEMA,
} from './search.js';
export { modelFiles, HF_MODEL_SCHEMA } from './model.js';
export { installModel, resolveHfTarget, DEFAULT_HF_ROOTS, HF_INSTALL_SCHEMA } from './install.js';
