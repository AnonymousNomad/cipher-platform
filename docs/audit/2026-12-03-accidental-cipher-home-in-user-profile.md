# 2026-12-03 - Accidental Cipher home started in the operator profile root

Status: OPEN. No destructive action has been taken. Cleanup needs operator authorisation.

## What happened

Intended: start a second scratch Cipher daemon on 127.0.0.1:8792 with
CIPHER_LEAN_PROJECTION=1 and CIPHER_HOME=C:\CipherMissions\stage1-lean-home.

Actual: the launch command assigned that path to the PowerShell variable $home,
which is a read-only automatic variable. The assignment failed with
"Cannot overwrite variable HOME because it is read-only or constant", the
variable kept its automatic value C:\Users\Grey_, and the daemon booted with
CIPHER_HOME=C:\Users\Grey_.

The daemon reported the wrong home twice - boot output "home : C:\Users\Grey_"
and /api/status home=C:\Users\Grey_ - and the reading was not checked before the
run continued. It should have been.

Only GET /api/status was called. No chat turn, no model call, no project mutation,
and no capability other than the read capabilities that route itself uses.

## What was stopped

The cmd.exe wrapper (PID 840) was stopped first; the node child (PID 22708) survived
and kept listening on 8792. It was stopped in a second action. Verified afterwards:
no process with 8792 in its command line, and no listener on 8792.

## What it CREATED in C:\Users\Grey_ (all 2026-12-03 11:22:20-11:22:30 local)

New directories: calendar, inbox, journal, outbox, research, sandbox, scratchpad,
tasks, memory, memory\archive, memory\helix, state\http-auth

New files: journal\2026-12-03.jsonl (71 B), memory\self.jsonl (638 B),
memory\helix\events.jsonl (340 B), memory\helix\state.json (166 B),
state\http-auth\operator.token (64 B, a bearer credential for the stopped daemon;
its value was never read), state\cipher.lock (5 B), state\cipher.pid (5 B)

## What it MODIFIED (pre-existing, dated 2026-10-31)

state\evidence\ledger.jsonl: 1 pre-existing record (ts 2026-10-31T14:31:56.399Z,
kind resident_tool, tool device_state) plus 1 appended (ts 2026-12-03T17:22:21.953Z,
kind boot, engine_reachable true).

state\evidence\authority.jsonl: 1 pre-existing record (ts 2026-10-31T14:31:56.396Z,
kind decide, name device_state, actor operator) plus 13 appended
(ts 2026-12-03T17:22:30.4xx, all kind decide, policy read, allowed true,
actor operator), written by the single /api/status request.

Both pre-existing records are intact and still parse. The directory state\evidence
itself dates from 2026-10-31, so a Cipher home has existed at the profile root
before this incident. C:\Users\Grey_\state must therefore NOT be deleted; only the
three items this daemon added inside it.

## Not touched

- Nothing under E:\pc-manager except the two gitignored log files of the stopped daemon.
- The production daemon on 8741 was never started, stopped or contacted.
- The certified engine on 8788 was not stopped or restarted.

## Open decision (operator)

Whether to remove the created artifacts and whether to remove the 14 appended ledger
lines. Deleting inside the operator profile is a destructive operation and the project
laws require separate authorisation, so nothing has been deleted.

## Defect this exposes

src/main.mjs boots with any CIPHER_HOME, including the operator profile root, and
creates its home layout there. A guard that refuses a CIPHER_HOME which resolves to
the profile root, a drive root or a system directory - unless explicitly allowed -
would have stopped this at boot.
