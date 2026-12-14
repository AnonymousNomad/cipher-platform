# Kimi / MiniMax Code benchmark for Cipher

**Date:** 2026-11-28  
**Purpose:** turn the operator's requested benchmark into bounded local-first implementation decisions. This is not a feature-copy list and not a claim that these features are already implemented in Cipher.

## Verified primary sources

- [Kimi on Google Play](https://play.google.com/store/apps/details?id=com.moonshot.kimichat&hl=en_US): 3D game/model creation, multi-turn refinement, plugins, office workflows, remote control, and cross-device sync.
- [Kimi 3D Make feature guide](https://www.kimi.ai/help/3d-make/3d-make-overview): distinct 3D Web, 3D Modeling, and 3D Printing deliverables; conversational editing, reference images, featured templates/remix, plugin selection, preview, and export caveats.
- [Kimi downloads and product surfaces](https://www.kimi.com/en/products/download): Kimi Work local files, browser automation, Agent Swarm, plugins, scheduled tasks, mobile work, and browser extension.
- [MiniMax Code welcome](https://code.minimax.io/docs/code/welcome): local workspace, Coding/Work modes, Agent Team, scheduled tasks, remote approvals, built-in browser, Computer Use, file/change/terminal panels, Infinite Canvas, Mini Apps, plugins, memory, and model configuration.
- [MiniMax Code MiniApps community](https://github.com/MiniMax-AI/MiniMax-Code-MiniApps): concrete plugin patterns including a dynamic workflow console, media/editing tools, local workbenches, and MCP-based app surfaces.

## What to adopt now

### 1. Separate work surfaces by job, not by visual theme

Keep CHAT for conversation, WORK for governed execution, and DSH for advisor/delegation. Coding mode should expose files, diffs, terminal, tests, and receipts; Work mode should emphasize the approved plan, current step, evidence, and deliverables. DSH remains the larger-model advisor through the existing configured endpoints, not another generic chat tab.

### 2. Make the workflow console a first-class surface

The useful pattern is a live stage/dependency graph with per-node state, output, approval, and report export. Cipher already has the plan ledger, ordered steps, execution traces, and receipts. Render those directly; do not invent a second workflow model or mock graph. Each node should name its plan step, model/specialist, tool permissions, evidence, duration, and cleanup state.

### 3. Add an evidence canvas, not a cloud asset gallery

An Infinite Canvas equivalent should collect local screenshots, video, HTML previews, scene captures, reports, and build artifacts. Nodes link back to the exact plan step, source file, hash, and receipt. Users can compare versions, annotate defects, and send a selected artifact into a bounded correction loop. It must not upload assets or lose provenance.

### 4. Keep three different 3D deliverables separate

Kimi correctly distinguishes 3D Web, 3D Modeling, and 3D Printing. Cipher should use the same honesty boundary:

- **3D Web:** local Three.js/WebGL scene plus browser interaction and frame evidence.
- **Editable model/scene:** GLB/glTF, Blender, Unity, Unreal, or Godot source that must actually open in the target engine.
- **Print preparation:** mesh dimensions, manifold/structure checks, slicing and device parameters. A web preview is never proof of printability.

Start with the existing browser/game verification path and editable GLB workflow. Do not present primitive geometry as finished art or a rendered preview as a printable asset. Actual target-engine screenshots and visual acceptance are separate gates.

### 5. Turn templates/remix into governed local recipes

Kimi's featured templates and Remix are useful when converted into local, versioned recipes with explicit inputs, fixed rules, permissions, and acceptance tests. A remix creates a new recipe revision; it never edits the original or silently imports a cloud prompt/workflow. This belongs in Cipher Workshop with receipts.

### 6. Use one bounded delegation model, not a swarm headline

Kimi advertises very large agent swarms. On this laptop the correct invariant remains one engine and one heavy task, with ordered local specialists, DSH consults when explicitly allowed, and resource leases. Concurrency is a measured optimization decision, not a marketing target.

### 7. Remote work means continuation and approval, not new trust boundaries

Remote Control should show current goal state, artifacts, and approval requests. Same-device laptop sessions remain silent and automatic—no QR/token ritual. Phone approval must not weaken Authority, plan binding, or egress policy. Local files remain on the computer where they live.

### 8. Plugins, Mini Apps, MCP, and scheduled jobs share one contract

Plugins package skills, tools, and surfaces. MCP supplies typed tools. Mini Apps provide focused local dashboards. Scheduled jobs use the same plan/Authority/lease/receipt model as interactive work. Unknown states remain unavailable, and background jobs notify with evidence instead of silently claiming success.

## What not to copy

- Subscriptions, paid-provider dependency, credit quotas, or cloud-only execution.
- Unbounded parallel agents, hidden provider routing, or provider-side memory.
- A second chat application inside DSH, a second workflow engine, or a second mesh.
- Counting a visual preview as proof of editable geometry, gameplay, or print readiness.
- Adding broad plugin catalogs before signature, permission, health, and cleanup checks work.
- Copying remote sync semantics that move local project data off the operator's machine.

## Recommended sequence after the current repairs

1. Finish the isolated prefix-cache measurement and DSH Direction-B consult path.
2. Expose the real plan/step/dependency console and evidence canvas from existing receipts.
3. Add one governed 3D Web recipe with real browser frames and correction evidence.
4. Add an editable GLB/scene acceptance path with target-engine proof.
5. Add plugin/Mini App surfaces for model profiles, cache metrics, and job history.
6. Prove remote approval and a real plan → delegate → execute → verify → ship → remember run.

No feature in this document is marked implemented by research alone. Each requires its own test and acceptance evidence.
