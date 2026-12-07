// THE CLOUD ROUTE CONTRACT - declarative, method-exact, no optional bindings.
//
// A route that is not in this table does not exist. A route that is in this
// table but has no handler is UNBOUND and says so. Nothing here depends on
// an optional service being present, because a route that disappears when a
// service blinks is indistinguishable from a route that was never built.

export const CLOUD_ROUTE_SCHEMA = 'cipher-cloud-routes/1';

export const CLOUD_ROUTES = [
  {
    id: 'cloud-state',
    path: '/api/cloud/state',
    method: 'GET',
    auth: 'OPERATOR',
    description: 'The CIPHER / CLOUD projection: our one registry, our approval matrix, our routes and our receipts.',
  },
  {
    id: 'cloud-mission',
    path: '/api/cloud/mission',
    method: 'POST',
    auth: 'OPERATOR',
    description: 'Run one bounded mission on the cloud tier through the shared harness seam.',
  },
  {
    id: 'cloud-provider-set',
    path: '/api/cloud/provider',
    method: 'POST',
    auth: 'OPERATOR',
    description: 'Operator-only: set a provider spend ceiling and enable or disable the slot.',
  },
  {
    id: 'cloud-discover',
    path: '/api/cloud/discover',
    method: 'POST',
    auth: 'OPERATOR',
    description: 'Operator-only: read one enabled provider\'s live /v1/models catalogue and record a discovery receipt.',
  },
];

export function matchCloudRoute(pathname, method) {
  if (!pathname || !method) return null;
  const wanted = String(method).toUpperCase();
  return CLOUD_ROUTES.find((route) => route.path === pathname && route.method === wanted) || null;
}
