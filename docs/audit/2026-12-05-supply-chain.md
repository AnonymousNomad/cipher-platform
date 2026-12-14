# Supply-chain audit - what Cipher Platform actually ships

Date: 2026-12-05. Scope: the Cipher Platform repository (E:/pc-manager). Covert Coder is a
separate product and is reported separately below.

## 1. Third-party code in the shipped product

- **VERIFIED: Cipher ships no third-party npm code.** package.json declares no dependencies
  and no devDependencies; there is no package-lock.json and no node_modules in the repository.
  The product runs on the Node runtime alone.
- **VERIFIED: no vendored library in src/.** A search of src/ for copyright notices, licence
  headers and common library markers returns only two metadata strings: a licence NAME in
  src/models/catalog.mjs and a licence-matching regular expression in
  src/integrations/cyber-sop.mjs. Neither is third-party code.

## 2. Code that depends on something outside the repository

- **FIXED (commit 47f9164): the boot path depended on a module outside the repository.**
  src/delegation/dsh-adapter.mjs statically imported resolveCredentialEnv from
  file:///C:/NomadicLabs/crew-mesh/src/dsh-headless-runner.mjs, and src/server.mjs imports that
  adapter at boot. On a machine without that checkout the whole product failed to start, so one
  optional specialist took the daemon down and an install could not be reproduced. The import
  also duplicated the CIPHER_DSH_RUNNER default the spawn already used. It is now a guarded
  dynamic import from that one path: the product boots, the DSH route fails closed with
  DSH_RUNNER_UNAVAILABLE, and runnerState() reports the load honestly.
  Evidence: tests/dsh-external-runner-isolation.test.mjs, proven RED (5 tests, 1 pass, 4 fail,
  harness control passing) and GREEN 5/5 after the change; full suite 1003 tests, 998 pass,
  0 fail, 5 skipped.
- **OPEN: the opencode adapter names an npx-cache executable with a hash in its path**
  (E:/nodejs/node-v26.4.0-win-x64/node_modules/.opencode-ai-3SSEl1GE/bin/opencode.exe). It
  fails closed - executable() returns null when the file is absent - and CIPHER_OPENCODE_EXE
  overrides it, so this is a fragility, not a boot dependency.

## 3. Destinations that appear in the code

Every absolute URL in src/ was enumerated. They fall into five kinds:

- **Operator-initiated capabilities:** the browser capability (duckduckgo.com, google.com,
  bing.com search endpoints) and the Discord capability (discord.com/api/v10).
- **Delegation gateways:** api.gmi-serving.com/v1 (the opencode gmi-cloud provider) and
  api.tokenlab.amd.com/v1 (the DSH specialist). Each adapter declares its own egress statement,
  and a route is only published when its executable, its published route and its credential are
  all present.
- **Loopback defaults:** 127.0.0.1 on 8741, 8788, 4777 and 4173.
- **Documentation and licence references:** model registry evidence refs, model catalogue
  licence URLs and game acquisition sources. The game manifests state that the operator
  installs and nothing is automatic.
- **XML namespaces:** http://www.w3.org/2000/svg, which is an identifier and never a request.

## 4. Measured egress

- **VERIFIED:** the security boundary battery records external origins 0 and a
  no_external_egress PASS (docs/audit/2026-12-05-security-boundary.md).
- **VERIFIED:** the fault-injection walkthrough records the origins it observed; the run of
  2026-12-05T10:23:27Z recorded EXTERNAL_ORIGINS=0 NODE_ORIGINS=1 PROBES=51.
- **NOT VERIFIED:** what the browser and Discord capabilities do when the operator deliberately
  invokes them. They are operator-initiated egress by design, and no run in this audit drove
  them.
- The cloud tier stays OFF: no provider, no model ids and no spend ceiling are configured.

## 5. Covert Coder (separate product) - NOT AUDITED

Its manifest declares 8 runtime dependencies (monaco-editor, typescript,
typescript-language-server, ws, zod, node-pty, @xterm/xterm, @xterm/addon-fit) and 8
devDependencies, carries an override pinning dompurify to 3.4.13, and has both a lockfile and
an installed tree. node-pty is a NATIVE module, so its build is part of the supply chain.
No advisory scan of that tree was run: a registry-backed check needs outbound registry
access, and none was authorised for this audit.

## 6. What this audit does not cover

- No registry advisory scan of either product.
- No audit of the certified engine artifacts; they are read-only evidence and were not read,
  hashed or rebuilt here.
- No audit of the operator's model weights.
