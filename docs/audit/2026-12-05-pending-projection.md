# Pending projection - Phase 4 batch

Date: 2026-12-05. Scope: the pending ledger, the three routes that read it, and
the one shipped consumer that read the arguments from a response.

## The law

The arguments a blocked tool call will run with may exist in the LEDGER - the
record the executor reads - and nowhere else. Not in a response body, not in the
browser. And no text the ledger stores may carry a credential, except the
arguments themselves, which must stay byte-exact: an approved action that runs
something other than what was approved is worse than a leaked string.

## What the first draft of the secrets record got wrong

docs/audit/2026-12-05-secret-handling.md recorded this finding as "no surface
reads p.args" and called the browser projection a free change. Measurement found
that scripts/approval-chain-proof.mjs prints rec.args from the HTTP response.
That record was corrected before it was committed, and this lane is the fix.

## The contract

tests/pending-projection-contract.test.mjs, 8 cases, measured against a REAL
server answering REAL HTTP and against the real ledger file on disk.

    before the fix   8 cases, 3 pass, 5 fail
    after the fix    8 cases, 8 pass, 0 fail

The three that passed before the fix are controls, so the five failures cannot
be a broken fixture:

- the projection still carries everything an approval panel reads;
- the ledger still holds the arguments the action runs with, byte-exact;
- a bare content digest in the ledger text survives.

Each of the five failures named the defect, not a symptom: a record carrying
args, the decide response carrying args, a question keeping a credential, a
result keeping a credential, and the proof script reading rec.args.

## What was fixed

- **The projection.** src/pending.mjs exports projectPending: the record without
  args, plus args_withheld, so an absent field can never be read as "there were
  no arguments".
- **All three routes** return it: GET /api/pending, POST /api/pending/decide and
  POST /api/pending/execute. Execute still reads rec.args from the LEDGER and
  never from the request, so what runs is unchanged.
- **The ledger's own text.** openPending scrubs question, args_summary, reason,
  options, envelope and context through the same scrubSecretText the rest of the
  codebase uses, and decidePending scrubs the operator's reason and answer. args
  is NOT scrubbed.
- **Stored results.** jsonSafe scrubs every string it stores, so a result
  persisted on the ledger cannot carry a credential. A bare digest survives,
  because the discriminator is the credential word and never the hex.
- **The proof script** reads the arguments from the ledger, and says it did not
  read them when the daemon it is talking to is not this machine's, instead of
  printing something it never read.

## What this proves, and what it does not

- VERIFIED: no response body of the three routes carries the arguments, and the
  approved action still ran with them byte for byte - the scratchpad file on
  disk holds the canary and the synthetic credential exactly as recorded.
- VERIFIED: the ledger's text fields and stored results carry no credential, and
  a bare digest survives.
- VERIFIED: the ten neighbouring contracts that touch pending stay green
  (pending 8/8, route honesty 48/48, method guard 3/3, secret handling 15/15,
  desktop-work honesty 9/9, surface B 22/22, execution trace 12/12, deck pane
  12/12, and the two real-HTTP route tests 5/5 and 1/1).
- NOT VERIFIED: the two UI panels were not rendered in a browser for this
  change. Neither reads args; both read args_summary, which was already
  scrubbed. The command centre prints a field-name list in one fallback branch
  that a real record never reaches, because every record has a capability or a
  kind.
- NOT VERIFIED: the proof script was not run against a live daemon. Its change
  is checked structurally - it must read the ledger and must not read rec.args -
  because the script needs a live daemon and the operator's own token.
- NOT VERIFIED: a pending record opened by the RESIDENT inside a live turn. The
  contract opens records through the module the resident calls; the resident's
  own turn was not driven.

## The open item is closed

The finding recorded as NOT fixed in docs/audit/2026-12-05-secret-handling.md is
closed by this record.
