# PUBLISH BRIDGE — Cipher → nomadic-labs.dev (spec, awaiting operator GO)
**Date:** 2026-11-22 · **Author:** glm-zcode · **Status:** SPEC ONLY — nothing built, nothing deployed · **Backlog item ④**

## Purpose (operator's words)
The website is where he hosts research papers and posts his builds. The bridge makes publishing a FIRST-CLASS crew capability: any finished, verified artifact can be pushed to nomadic-labs.dev with receipts — no manual zip/copy/upload dance.

## Deployment reality (verified from the repo, not assumed)
- Canonical domain: **https://nomadic-labs.dev/** · Cloudflare **Pages project `nomadic-labs-hub`** · config in source-controlled `wrangler.toml` (`pages_build_output_dir = ./dist`, Workers AI binding).
- **Preview-first workflow already mandated by DEPLOY.md:** deploy to a NON-PRODUCTION branch for integration work; production publish is a separate, explicit step.
- `npm run build` creates the **curated `dist/`** — Cloudflare publishes that artifact, never the repo root. Legacy/internal/screenshots stay out of the public deployment.
- **Credentials law (already in DEPLOY.md, bridge inherits):** never place Cloudflare credentials or OAuth tokens in the repository — the bridge shells the operator's own logged-in `wrangler` CLI; it NEVER handles tokens itself.

## Bridge design (v1)
1. **`publish-bridge.mjs`** (crew-mesh product, my lane): `plan()` → `preview()` → `publish()`.
   - **plan(source)**: maps a source to its site destination from an operator-registered allow-list (`publish-registry.json` in crew-mesh data: one entry per publishable source — e.g. `research/<paper>/ → /research/<paper>/`, `desktop dist zip → /workshop/builds/…`). Anything NOT in the registry is structurally refused (the witr broker pattern). Each registry entry pinned by source path + expected artifact kind.
   - **preview(source)**: copies registry-approved sources into a STAGED dist tree (never the live checkout's dist), runs the site build, serves the staged tree on a loopback port, and reports per-route HTTP status against DEPLOY.md's minimum preview checks (root 200, About/Status/Privacy/TV/Nexus/Covert/Workshop 200, representative children, `/api/site-registry` schema). **Zero network calls to Cloudflare in this phase.**
   - **publish(source, {branch})**: `wrangler pages deploy --project-name nomadic-labs-hub --branch <branch>` — DEFAULT branch = non-production preview branch. **Production branch deploy = hard operator gate** (interactive confirm in the operator's presence, never scheduled, never batched). Receipt: sha256 of every staged file + wrangler output + deployed preview URL → mesh activity + receipt record.
2. **Capability model:** new capability `publish.request` — NOT in any tier preset (witr broker pattern); workers request, the operator approves the deploy. Registry edits are operator-only.
3. **Tool surface:** v1 = CLI (`node publish-bridge.mjs plan|preview|publish <source>`); v2 = dispatcher `crew_publish` tool (build-13, after directive #9's consult relay) so workers can REQUEST a publish that lands in the operator's approval queue.
4. **What it is NOT:** no auto-publishing, no cron deploys, no production deploys without the operator present, no credential handling, no repository-root deploys.

## Acceptance gates
1. `plan()` refuses an unregistered source with an audit line (structural refusal proven).
2. `preview()` on a real paper source: staged dist builds, loopback serve passes the DEPLOY.md minimum checks, zero Cloudflare calls (verifiable in wrangler/auth logs absence).
3. `publish()` to a NON-PRODUCTION branch succeeds once end-to-end with a full receipt (sha256s + preview URL); production deploy attempted ZERO times in v1 testing.
4. Registry tamper test: editing a registry entry to point outside the site map → refused.
5. pc-manager suite green; crew-mesh tests green; receipt lands in the mesh.

## Open items for the operator (vetoable defaults, not blockers)
- Default preview branch name: recommend `preview-<yyyymmdd>-<slug>`.
- First registered source: recommend one research paper (small, non-code) to prove the loop before builds.
- Where builds land on the site: `/workshop/builds/<name>/` looks natural from the existing routes — confirm or rename.
