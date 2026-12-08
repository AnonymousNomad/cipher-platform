---
name: mcp-tool-mounting
description: Mount operator tools through MCP so their tools appear in the command centre with an honest health state. Use when adding a tool server or a tool registry entry.
---

# MCP tool mounting

Covers gap **G4** (tools, severity high). Phase 5.

## What to do

1. Every tool is a registry entry with a schema, a capability class and an approval requirement.
2. An MCP server's tools appear in the command centre **with an honest health state** — reachable,
   unreachable, or not yet probed. Not "checking".
3. No plugin may reach the network or the filesystem except through a registry entry. That single
   rule is what makes the sovereign claim auditable rather than rhetorical.
4. Route every tool call through the approval matrix. A tool does not carry its own authority.

## Why

Cline, Continue and OpenCode all ship MCP server configuration. We have no MCP module anywhere in
the tree. The register's acceptance is that a configured server's tools appear in the command centre
with an honest health state.

## What not to do

- Do not paint a healthy lamp on an unprobed server. The prior slice caught exactly this defect: a
  pre-read placeholder wearing the live green.
- Do not let a tool bypass the approval matrix because it came from a "trusted" server.
- Do not hide an unreachable server. Unreachable is a state, and a useful one.

## Issues

- An MCP server is third-party code. Provenance and review are part of mounting it.
- A server that dies mid-mission must surface as a failure state, not a hung call.

## Dependencies

The tool registry and the approval matrix (Phase 5).

## Threat matrix

| threat | consequence | mitigation |
|---|---|---|
| a malicious server exposes a tool | the model gains an undeclared capability | registry entry, capability class, approval requirement |
| a health lamp lies | the operator trusts a dead server | honest states; unknown is its own colour |
| a tool call escapes the approval matrix | the approval matrix is decorative | every call is routed, without exception |
| a hung server blocks a mission | the mission never finishes | a timeout is a typed failure, and the mission records it |
