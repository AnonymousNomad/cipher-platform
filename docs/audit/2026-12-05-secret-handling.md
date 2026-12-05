# Secret handling - Phase 4 batch

Date: 2026-12-05. Scope: every place a credential could leave a request or a
secret file and land somewhere else.

## The law

A credential may exist in a request and in a secret file, and nowhere else.
Not in a log line, not in a receipt, not in a persisted chat turn or memory
record, not in a URL, not on screen in plain text, and not in a directory any
other account can read.

## What was audited, and what the audit missed

Two independent read-only sweeps produced eight secret findings and a
route-by-route authority review. Three of those findings were verified against
source before any change. The sweep named ONE raw echo in the engine client; the
contract's own scan found three. The sweep did not name the status log line
that the contract caught, and it did not name the approval panel at all.

## The contract

tests/secret-handling-contract.test.mjs.

    first measurement   13 cases, 0 pass, 13 fail
    rewritten           15 cases, 0 pass, 15 fail
    after the fixes     15 cases, 15 pass, 0 fail

Full canonical suite on the fixed tree: 1112 tests, 1107 pass, 0 fail,
5 skipped, 216,778 ms, exit 0. That run includes this contract.

## The commit guard caught the contract's own canaries

The commit guard scans the staged diff for credential shapes, and it fired
three times on this contract: a literal sk- canary, a literal xox-style canary and
a literal private-key block. They are synthetic, and the file already builds
nine of its twelve canaries at runtime for exactly this reason - the three
literals were simply left behind. They are now built the same way.

The guard was NOT relaxed and no file was exempted. Nothing
credential-shaped is committed, and the contract still measures the same
shapes at runtime: a canary built wrongly would stop being redacted and the
case would go red, so the green measurement below is itself the proof that the
shapes survived the rebuild.

Three cases were REWRITTEN after their first measurement, because they pinned an
implementation FORM - the absence of a word in a source file - instead of the
law. That is the same mistake that let a discarded setState argument pass a
contract while the screen never named the route. They now measure behaviour:

- a log line is judged by whether the value it prints went through the scrubber,
  not by whether the word ".stack" appears in the file;
- a response body is judged by whether an error was wrapped raw, not by whether
  the token "String(" appears;
- the engine token directory is judged by its REAL ACL after the real
  ensureEngineToken ran on it, not by whether the source mentions a function.

The rewrite also made the contract find more: the behavioural ACL case measures
the inherited grant that was actually present
(NEURO-MIRROR\CodexSandboxUsers:(I)(OI)(CI)(RX)), so it discriminates.

## What was fixed

- **One redaction policy.** src/execution-trace.mjs now exports scrubSecretText
  and isSecretKey, and the trace sanitiser uses the same function, so there is
  one policy rather than two that can drift. Two patterns were added: a
  credential WORD followed by a value in prose ("the operator token is <hex>",
  "the bearer is <hex>"), and a pairing URL's grant in its query string. The
  discriminator is the word and never the hex, so a bare model digest in
  ordinary prose still survives - that is the control case.
- **Receipts.** The ledger summary drops every credential-named argument (the
  list is now the shared isSecretKey test, not four hardcoded names) and scrubs
  the VALUES that survive.
- **Chat turns and memory records.** Both are scrubbed before they are
  persisted. Memory is scrubbed at addMemory, so every caller is covered rather
  than the two router lines the sweep named.
- **Log lines.** No line in main.mjs prints an error, a reason or a stack
  unscrubbed. The boot-decision messages embed probe.home - a path from ANOTHER
  process's HTTP answer - and the status line embeds the engine probe's reason;
  both are now scrubbed.
- **Response bodies.** Fifteen raw echoes in src/server.mjs now route through
  one helper, safeDetail, which scrubs before the value reaches a body or a
  persisted shutdown-state line.
- **The engine client.** Three raw transport echoes are scrubbed (the sweep
  named one), and the bearer leaves the URL: /v1/events now travels with an
  Authorization header.
- **On screen.** The circuit operator token input is type="password".
- **The engine token directory.** privateDirectory is exported and
  ensureEngineToken hardens the directory before it provisions anything, the
  same way the operator token directory is hardened. A hardening failure is a
  typed refusal (TOKEN_DIR_UNSAFE), not a token written into a directory any
  other account can read.
- **The approval panel.** describeToolArgs renders argument values verbatim into
  the approval panel the operator reads; it now scrubs them.

## Recorded and NOT fixed

openPending persists the FULL args of a blocked tool call into the append-only
pending ledger, and all three pending routes return whole records - including
args - to the browser. The record's args are load-bearing: /api/pending/execute
reads rec.args and runs exactly that, so the operator cannot inject different
arguments, and redacting the field in the ledger would corrupt the action the
operator approved.

What was measured before deciding the fix, and what the FIRST DRAFT OF THIS
RECORD GOT WRONG: no UI reads p.args. The constellation panel reads kind,
capability, run_id, question, args_summary, reason and id; the command centre
reads a field-name list, an objective, a target, a reason and a timestamp. But
ONE shipped consumer does read args from the HTTP response -
scripts/approval-chain-proof.mjs prints rec.args - so withholding the field is
NOT a free projection change: that script has to be moved onto the ledger
first. The first draft said no surface reads it. That was wrong, and it was
wrong in the direction that would have let a breaking change look safe.

Two further facts found in the same read, both unfixed here:

- the ledger's own text fields are unscrubbed. openPending stores
  context.error as a raw String() of a tool error, and question, reason and
  args_summary are stored as given. args itself must stay byte-exact.
- decide and execute return the whole record too, so the field is not
  withheld on the two POST routes either.

This is its own lane with its own contract, not a footnote to this batch.

CLOSED 2026-12-05 by docs/audit/2026-12-05-pending-projection.md: the projection
now withholds the arguments on all three routes, the ledger's text fields and
stored results are scrubbed at the sink, and the proof script reads the
arguments from the ledger instead of from a response.

## Labels

- IMPLEMENTED: every fix listed above.
- TESTED: the 15-case contract, RED then GREEN, with its controls.
- VERIFIED: the scrubber's shapes and its controls; the receipt, chat and memory
  persistence; the ACL of a real temp directory after the real function ran; the
  absence of a bearer in a URL; the masked input; the scrubbed approval summary.
- NOT VERIFIED: the engine's /v1/events endpoint accepting an Authorization
  header instead of a query token. subscribe() has NO importer anywhere in src,
  the certified engine was not started, and production 8788 was not contacted.
- NOT VERIFIED: the production engine token directory's ACL. The hardening runs
  when the product next provisions or re-reads that token; production was not
  restarted, so the live directory is unchanged and unmeasured.
- NOT VERIFIED: the masked token input in a rendered browser. The contract reads
  the shipped markup; no browser render was taken.
- NOT VERIFIED: memory provenance/evidence fields. Only the record's content is
  scrubbed.
