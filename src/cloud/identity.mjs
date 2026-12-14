// THE CLOUD MODEL IDENTITY.
//
// A hosted model has no artifact to hash, so its identity is provider + model
// identifier + endpoint + date. The endpoint is the RESOLVED one, not the slot's
// default: a gateway repointed by the environment is a different endpoint, and a
// measurement taken at one endpoint says nothing about another.

import { buildModelIdentity } from '../harness/model-identity.mjs';

export const CLOUD_IDENTITY_KIND = 'cloud';

export function cloudModelIdentity({ provider, model, endpoint, at = null } = {}) {
  return buildModelIdentity({ kind: CLOUD_IDENTITY_KIND, parts: { provider, model, endpoint }, at });
}
