import { treeManifest } from './phase10-artifact.mjs';

export function certificationSource(env = {}) {
  return env.CIPHER_ACCEPTANCE_MODEL_CERTIFICATIONS || 'E:/CipherHome/state/model-certifications.json';
}

// Resolve the product under test before the acceptance runner starts anything.
// An unkeyed source-tree run retains the original behavior. An installed run
// must name the artifact it claims to execute and match that exact tree hash.
export function inspectAcceptanceProduct(productRoot, expectedSha256 = null) {
  const fields = {
    product_root: productRoot,
    expected_artifact_sha256: expectedSha256,
    product_tree_sha256: null,
    product_matches_artifact: null,
  };
  if (!expectedSha256) return fields;
  fields.product_tree_sha256 = treeManifest(productRoot).tree_sha256;
  fields.product_matches_artifact = fields.product_tree_sha256 === expectedSha256;
  if (!fields.product_matches_artifact) {
    const error = new Error('ACCEPTANCE_PRODUCT_HASH_MISMATCH');
    error.fields = fields;
    throw error;
  }
  return fields;
}
