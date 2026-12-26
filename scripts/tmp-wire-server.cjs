
const fs = require('fs');
const p = 'E:/pc-manager/src/server.mjs';
let s = fs.readFileSync(p, 'utf8');
const impAnchor = "import { matchLocalRoute, localRouteHandlers, localService } from './harness/local-routes.mjs';";
if (!s.includes(impAnchor)) { console.log('IMP ANCHOR MISSING'); process.exit(1); }
if (!s.includes('matchAssets3DRoute')) {
  s = s.replace(impAnchor, impAnchor + "\r\nimport { matchAssets3DRoute, assets3dRouteHandlers } from './assets3d/routes.mjs';");
}
const dispAnchor = "  // SUBAGENTS - background task agents (R1). Operator-authenticated routes over";
if (!s.includes(dispAnchor)) { console.log('DISP ANCHOR MISSING'); process.exit(1); }
if (!s.includes("matchAssets3DRoute(p, req.method)")) {
  const block = [
    "  // ASSET 3D - the local image-to-3D bridge, on its own table: it is a",
    "  // separate Python/PyTorch runtime, NOT the Covert Engine text engine, and",
    "  // every call records an asset3d.generate receipt in the evidence ledger.",
    "  const assets3dRoute = matchAssets3DRoute(p, req.method);",
    "  if (assets3dRoute) {",
    "    const handler = assets3dRouteHandlers[assets3dRoute.id];",
    "    if (!handler) throw new HttpError(404, 'ASSETS3D_ROUTE_UNBOUND');",
    "    const payload = req.method === 'GET'",
    "      ? await handler({ req, q })",
    "      : await handler({ req, q, body: await opBody(req) });",
    "    return sendJson(res, 200, payload);",
    "  }",
    "",
    dispAnchor,
  ].join('\r\n');
  s = s.replace(dispAnchor, block);
}
fs.writeFileSync(p, s);
console.log('server wired:', s.includes('matchAssets3DRoute(p, req.method)'), s.includes("from './assets3d/routes.mjs'"));
