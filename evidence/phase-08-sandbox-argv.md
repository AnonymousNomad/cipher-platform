# Phase 8 — argv mode and real stdio handles: the launcher no longer appends a shell redirection

**Date:** 2026-12-08 · **Status: IMPLEMENTED and TESTED — `tests/appcontainer-sandbox.test.mjs` is 7 of 7.**
**Evidence:** this file, `evidence/phase-08-sandbox-tests.tap`
**Product, uncommitted:** `E:\pc-manager\src\sandbox\appcontainer-launcher.ps1`, `src\sandbox\appcontainer.mjs`,
`tests\appcontainer-sandbox.test.mjs`

## What changed

1. **Two ways to name the command.** `-Command` is a string handed to `cmd.exe`, for a caller that wants a
   shell. `-ArgvB64` is a base64 JSON array run through `CreateProcess` directly, for a caller whose law is an
   argv vector and no shell string — which is the product's own terminal law.
2. **The child's stdout and stderr are real handles**, created inheritable, and
   `PROC_THREAD_ATTRIBUTE_HANDLE_LIST` makes them the only handles the child inherits.
3. **No redirections are appended to the command.** The chain-capture problem is gone at its root: every
   command in a chain writes to the same inherited handles, so nothing is bound to the last command.

## The attribute value, read from source rather than recalled

The SDK headers are not installed on this host, so the value was read from a copy of the SDK header text
(`WinBase.h`, SDK 10.0.16299.0, fetched and read) and cross-checked against Microsoft's own page for
`UpdateProcThreadAttribute` (fetched and read):

```
#define PROC_THREAD_ATTRIBUTE_NUMBER    0x0000FFFF
#define PROC_THREAD_ATTRIBUTE_THREAD    0x00010000
#define PROC_THREAD_ATTRIBUTE_INPUT     0x00020000
#define PROC_THREAD_ATTRIBUTE_ADDITIVE  0x00040000

typedef enum _PROC_THREAD_ATTRIBUTE_NUM {
    ProcThreadAttributeParentProcess                = 0,
    ProcThreadAttributeHandleList                   = 2,
    ...
    ProcThreadAttributeSecurityCapabilities         = 9,
};

#define PROC_THREAD_ATTRIBUTE_HANDLE_LIST \
    ProcThreadAttributeValue (ProcThreadAttributeHandleList, FALSE, TRUE, FALSE)
```

So `HANDLE_LIST` = 2 | 0x00020000 = **0x00020002**, and the same macro gives `SECURITY_CAPABILITIES` =
9 | 0x00020000 = 0x00020009 — the value this launcher already used, which is the cross-check that the reading
is right. Microsoft's rules for the attribute: the handles must be created inheritable, must not include
pseudo handles, and `bInheritHandles` must be TRUE.

## Three defects found while building it, each measured

1. **`[uint32]0x80000000` throws.** PowerShell parses the literal as a negative Int32 and the cast fails, so
   every run died on one line before creating anything. The constants are now decimal, and they are declared
   before the profile is created so a bad constant cannot leak one.
2. **A null application name does not marshal as NULL.** Passing `$null` for `CreateProcess`'s application
   parameter produced an empty path and win32 = 3 on both argv runs. The launcher now resolves the binary to an
   absolute path in its own context, and refuses a `.cmd`/`.bat` by name — running one needs a shell, and the
   argv mode exists so no shell parses the caller's arguments.
3. **`ConvertFrom-Json` nests a JSON array.** Windows PowerShell writes a JSON array into the pipeline as one
   object, so wrapping it in `@()` produced an array-of-array and the vector became a single argument. Measured
   before the fix: `argv_decoded` was `["curl.exe","--version"]` while `argv_count` was 1 and the name was
   `curl.exe --version`. The parse now flattens explicitly.

## What the handle list buys

The stream this module parses as the receipt is the launcher's own stdout. Without the handle list, a
`bInheritHandles` of TRUE would hand that stream to the container, and a sandboxed process could print a line
the wrapper would read as the result. Test 7 is that property: a marker printed inside the container appears in
the captured output and **not** on the launcher's stream, and the parsed result is still the launcher's own
receipt with the AppContainer SID.

## The tests

`tests/appcontainer-sandbox.test.mjs` — **7 tests, 7 pass**, TAP in `evidence/phase-08-sandbox-tests.tap`:

1. A command runs inside the container, writes where it was granted, and reports its token.
2. A write outside the granted directory has no effect, and the control creates the file.
3. Nothing from inside the container reaches a listener that is answering a live request while it runs.
4. A read grant reads, cannot write, and is gone when the run ends.
5. A write grant writes inside the named directory, and is gone when the run ends.
6. **An argv vector runs inside the container with no shell, and its output is captured.**
7. **A sandboxed process cannot write to the stream the receipt is parsed from.**

## What is NOT done

- **The product's terminal path is still not wired.** `src/workstation/v0/terminal.mjs` runs as the daemon's
  own user; nothing in the product calls this launcher, and no test covers the product's own terminal through
  it.
- **The wiring has a design question that is not mechanical.** A sandboxed command has no network and sees
  nothing of the workspace unless a directory is granted, so whether the layer is opt-in per call with an
  explicit grant set, or the default for workspace-code execution, changes what a terminal command can reach.
  That is a product decision and it is carried, not guessed.
