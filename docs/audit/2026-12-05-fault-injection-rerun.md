# Cipher fault-injection walkthrough - the re-run after the five fixes, judged

Date: 2026-12-05
Run: `artifacts/fault-injection-2026-12-05T19-02-42-363Z/report.json` (1,844,024 bytes)
Instrument: `scripts/fault-injection-walkthrough.mjs` (v9, D1-D4 corrected in place)
Instance: isolated daemon on 8799, resident guard 8800, scratch home `L:\CipherScratch\fault-injection-2026-12-05T19-02-42-363Z`
Exit code 0. Started 13:02:42, record written 13:19:36, process exited 13:19:52 local (17 min 10 s).
Previous run: `artifacts/fault-injection-2026-12-05T17-22-10-713Z/report.json`, judged in `docs/audit/2026-12-05-fault-injection-full-run.md`.

## 0. What this run is

The re-run the previous record said was owed. Same ten surfaces, same instrument, on a tree that now
carries the five silent-failure fixes (F1-F5) plus four harness changes made after them: the write
binding, the tier exclusion, the pending panel's decide-then-execute, and the kernel's
no-self-approval and policy_overridden laws.

It is the FIRST measurement of F1-F5. Before this run they were contract-proven only.

Verdict PASS_WITH_REVIEWS. 0 defects. 112 reviews. 238 probes. 126 OK.

It is not a visual acceptance, not a real-model run and not an installed-product acceptance. No model
was behind any surface: `real_model_gate` is still NOT_RUN and the rate table is still empty.

## 1. Measured

| measure | this run | previous run |
|---|---|---|
| verdict | PASS_WITH_REVIEWS | PASS_WITH_REVIEWS |
| defects | 0 | 0 |
| reviews | 112 | 120 |
| probes | 238 | 238 |
| OK | 126 | 118 |
| views | 39 (38 reachable, 1 unreachable) | 39 (38 reachable, 1 unreachable) |
| probes with a region bound to the route | 26 | 26 |
| region reader errors | 0 | 0 |
| probes established | 126 | 119 |
| established honoured | 126 | 118 |
| established overridden | 0 | 1 |
| same-text defects | 0 | 0 |
| views with no request of their own | 13 | 13 |
| views unsettled at load | 0 | 0 |
| views showing READING placeholders | 0 | 0 |
| streams exempted by content type | 1 (`/api/events`) | 1 (`/api/events`) |

Reviews per view, this run: circuit six lenses 11/11/11/10/11/11, constellation default 1, deck
default 1, deck section:games 19, desktop-work record 9, desktop-work resources 9, desktop-work run
8. That is 112.

## 2. The count reconciles exactly, and it is not eight fixes

120 - 112 = 8 rows cleared. No row appeared that the previous run did not have, and neither run
recorded a defect. But only SEVEN of the eight are the product.

| row | previous reason | this run |
|---|---|---|
| deck default `/api/chat/history` | nothing in the render names it and no failure word was added | OK - the broken render names /api/chat/history and the clean render did not (F1) |
| deck default `/api/commission` | same | OK - names it (F3) |
| deck default `/api/senses` | same | OK - names it (F2) |
| deck default `/api/vision/mode` | same | OK - names it (F2) |
| deck default `/api/voice/profile` | same | OK - names it (F2) |
| deck default `/api/thinking` | same | OK - names it (F4) |
| nextgen-pair default `/api/session` | a failure word appeared but nothing ties it to /api/session | OK - names it (F5) |
| desktop-work resources `/api/workshop/processes` | the boot phase had not settled | OK - the region bound to it changed and names a failure |

F1-F5 are therefore INSTRUMENT-MEASURED, not only contract-proven: on every one of those seven rows
the attribution is now established and the reason is that the broken render names the dead route and
the clean render did not.

## 3. The eighth row is the instrument, not the product

`desktop-work` `resources` `/api/workshop/processes` was REVIEW in the previous run and is OK in this
one, and the product did not change for it. The previous run's own attribution record already held
the OK reading:

    attribution_reason = the region bound to /api/workshop/processes changed and names a failure
                         (added: UNREACHABLE, UNAVAILABLE, COULD NOT, DID NOT)

The row's verdict had been overwritten by the boot guard, and the previous run's control counted it:
`probes_established_overridden` was 1 and is 0 now. Nothing about the surface was fixed; the guard
simply stopped firing on that probe.

In THIS run the same guard fired one probe later, on `/api/thinking`, and erased that row's true
reading:

    row_reason         = the boot phase had not settled when this view was opened (still asking:
                         /api/events, /api/events), so its own routes cannot be told apart from the boot
    attribution_reason = the panel bound to /api/thinking (/api/thinking) is not displayed in this
                         view, so this probe cannot discriminate

So the review count of this view is timing-dependent: 10 in one run, 9 in the next, on identical
product code, and in each run one row's recorded reason is not the reason the instrument measured.

## 4. The instrument defect this exposed - D5, the boot guard

`scripts/fault-injection-walkthrough.mjs:1161`:

    if (view.click && (!cleanLoaded.boot_settled || !loaded.boot_settled)) {
      verdict = { verdict: 'REVIEW', reason: '... (still asking: ' + cleanLoaded.boot_open.join(', ') + ') ...' };
    }

Three faults in one guard:

1. IT ERASES THE VERDICT IT REPLACED. `classify()` returns DEFECT for a load failure, an uncaught
   page error, an empty render, or a same-text silent failure. The guard replaces that object
   wholesale, so a DEFECT can become a REVIEW with nothing left on the row to show it happened.
2. IT CITES THE WRONG LOAD. The reason prints `cleanLoaded.boot_open` even when the unsettled side is
   the probe load, and the previous run proves the mismatch: the clean boot of this view was settled
   (`boot_settled` true, 2059 ms) while the message still said it was "still asking".
3. IT CITES EXEMPT STREAMS AS BLOCKING. `settleBoot()` decides with `blockingOpen(stillOpen())`, which
   excludes an event stream by response content type, but returns `open: stillOpen()` - the raw list.
   The message therefore names `/api/events, /api/events`, a stream the instrument's own settle
   policy exempts and which never prevented the clean boot from settling.

MEASURED, NOT ASSUMED: no defect was suppressed in either run. Over all 238 rows of both reports, 0
rows carry a page error without being DEFECT, 0 carry a body under 40 characters without being
DEFECT, and 0 carry a same-text DEFECT hint without being DEFECT. The risk is real and unproven for
future runs, which is why the guard must record what it replaced rather than overwrite it.

## 5. What did not change

- `/api/edition/letter`, deck default and deck section:games, 2 rows, unchanged and still REVIEW:
  "nothing in the render names /api/edition/letter and no failure word was added". The judgement in
  `docs/audit/2026-12-05-fault-injection-full-run.md` section 5.1 stands - the letter panel's control
  is hidden in this build, so no visible text can change. NEW OBSERVATION, not a fix and not a defect
  claim: the deck still issues two GETs (`src/ui/app.js:1212` and `:1735`) and one POST (`:1370`) for
  a panel the operator cannot open, so the failure of that route is still swallowed for a surface that
  is off. Whether the letter surface belongs in this build is a product decision, not an instrument
  question, and it is left open.
- deck `section:games`, 19 rows, unchanged in count. Six of them changed reason: the fixes made the
  page name those routes, so the record now says the page names the route outside the view scope and
  adds a failure word beside it, instead of claiming nothing names it. They stay REVIEW because the
  view's own scope does not display them - the scope decision of 2026-12-05 is kept.
- `deck panel:letter` is still unreachable: the control is hidden in this build. The letter panel
  remains UNMEASURED.

## 6. Egress

MEASURED. `node_origins` holds exactly one origin, `http://127.0.0.1:4777/api/pairing/offer`, and
`external_origins` is empty. The production daemon on 8741 was never contacted.

## 7. What this run does not establish

- No model was behind any surface. `real_model_gate` is NOT_RUN, the rate table is empty, no key was
  read, no call was made and no credit was spent.
- The letter panel was not walked.
- The boot guard defect in section 4 was present during this run. The 112 is a count produced by an
  instrument that can overwrite a verdict, and one row in `desktop-work resources` already shows it.
- Nothing is installed, nothing was acceptance-run on an installed product, and no commit was made.

## 8. The fix, and what it cost

IMPLEMENTED 2026-12-05, RED first. Both rules are now named functions the contract can evaluate,
and neither can erase the verdict it replaces.

| law | before | after |
|---|---|---|
| the boot rule is a named function the contract can evaluate | fail | pass |
| a settled boot returns the verdict classify() measured, untouched | fail | pass |
| an unsettled boot records the verdict it replaced | fail | pass |
| the reason names the load that was unsettled | fail | pass |
| the reason names a blocking request and never an exempt stream | fail | pass |
| a view with no control of its own is never touched | fail | pass |
| the row and every review entry carry the suppressed verdict | fail | pass |
| the controls count every override and every suppressed defect | fail | pass |
| the activation rule records the verdict it replaced too | fail | pass |
| when both rules fire the row still carries the product verdict | fail | pass |

38 tests, RED 28 pass / 10 fail, then GREEN 38 of 38, exit 0. The four walkthrough-adjacent honesty
contracts stayed green: surface-route 48, desktop-work 9, circuit 6, stream-loss 7 - 70 tests,
70 pass, 0 fail.

What changed in the instrument:

- `blockingPaths(open)` is the one rule; `blockingOpen` counts what it returns.
- `settleBoot()` now returns BOTH lists, so the raw open set and the blocking set can never be
  confused for the same claim.
- `load()` carries `boot_blocking`.
- `bootGuard(verdict, view, cleanLoaded, loaded)` returns the verdict UNTOUCHED when the view has no
  control of its own or both boots settled; otherwise it returns a REVIEW that names the load that
  was unsettled, lists only the requests that were actually blocking, and carries
  `suppressed_verdict` and `suppressed_reason`.
- `activationGuard(verdict, loaded)` does the same, and keeps the PRODUCT verdict when the boot rule
  has already recorded one.
- Every probe row and every review entry carries `suppressed_verdict`, always present, null when
  nothing was replaced.
- `buildControls` exposes `probes_boot_overridden` and `probes_boot_overridden_defect`, and the
  markdown report gains a section for any review that replaced a defect.

THE TRIGGER WAS NOT NARROWED. A boot that hits the cap still produces a REVIEW, because changing
when the rule fires would change verdicts this run cannot re-measure. The difference is that the
row now says what it replaced and what was actually blocking.

NOT YET MEASURED: no walkthrough has run on the corrected instrument. The 112 reviews of this run
were produced by the instrument as it was at 13:02.
