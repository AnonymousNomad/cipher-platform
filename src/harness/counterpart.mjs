// THE COUNTERPART PROVIDER FACTORIES.
//
// WHY THIS FILE EXISTS
// --------------------
// A delegation resolves a route and then has to RUN something on the other
// side. Before this module the seam ran the deterministic fixture for every
// delegated subtask, in both directions, so a receipt could name a real
// route while a fixture answered. The factory is what turns a route into the
// provider that route actually publishes.
//
// THE ONE LAW: a factory answers for ITS OWN TIER and refuses every other. A
// local factory that answered for a cloud tier would be a silent tier swap,
// and the receipt would name a model that never ran.

import { SERVICE_TOOLS } from './service.mjs';

export const COUNTERPART_SCHEMA = 'cipher-harness-counterpart/1';

// THE LOCAL COUNTERPART. It builds the local model provider, which drives the
// CERTIFIED Covert Engine and refuses anything that is not the certified
// build with the requested model loaded.
//
// BUILDING IT TOUCHES NOTHING. The engine client, the certified gate and the
// parser are resolved lazily on the first turn, so a provider that is never
// used never contacts an engine and never reads a token.
export function createLocalCounterpart({ createProvider = null, tools = SERVICE_TOOLS } = {}) {
  return async function localCounterpart({ route = null, tier = null } = {}) {
    if (!route) return { ok: false, error: 'COUNTERPART_ROUTE_REQUIRED' };
    if (tier !== 'local') {
      return { ok: false, error: 'COUNTERPART_TIER_MISMATCH', detail: { tier: tier || null, wanted: 'local' } };
    }
    const build = createProvider || (async (options) => {
      const { createLocalModelProvider } = await import('./local-provider.mjs');
      return createLocalModelProvider(options);
    });
    const provider = await build({ model: route.model || null, tools });
    return { ok: true, provider };
  };
}
