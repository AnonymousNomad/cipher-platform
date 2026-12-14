# Cipher fault-injection walkthrough - the full ten-surface run, judged

Date: 2026-12-05
Run: `artifacts/fault-injection-2026-12-05T17-22-10-713Z/report.json`
Instrument record: `docs/audit/2026-12-05-fault-injection.md` (74,978 bytes, written by the instrument when the run completed)
Instrument: `scripts/fault-injection-walkthrough.mjs` (v9 with D1-D4 corrected in place)
Instance: isolated daemon on 8799, resident guard 8800, scratch home `L:\CipherScratch\fault-injection-2026-12-05T17-22-10-713Z`
Exit code 0. Started 11:22:10, record written 11:38:52 local (16 min 42 s).

## 0. What this run is

The FIRST COMPLETE ten-surface walkthrough on the current tree. The 121-review run that preceded it
was taken before three product batches and is stale for the product
(docs/audit/2026-12-05-phase2-review-judgement.md, section 0). The run after that was CANCELLED by
the runtime at 17 minutes with 0 defects and is recorded as NOT a measurement
(docs/audit/2026-12-05-fault-injection-cancelled-run.md).

Verdict PASS_WITH_REVIEWS. 0 defects. 120 reviews. 238 probes. 118 OK.

It is not a visual acceptance, not a real-model run, and not an installed-product acceptance. No
model was behind any surface: `real_model_gate` is still NOT_RUN and the rate table is still empty.

## 1. Measured

| measure | value |
|---|---|
| surfaces | 10 |
| views | 39 (38 reachable, 1 unreachable) |
| probes | 238 |
| OK | 118 |
| REVIEW | 120 |
| DEFECT | 0 |
| same-text defects | 0 |
| probes with a region bound to the route | 26 of 238 |
| region reader errors | 0 |
| instrument faults | 0 |
| run failure | none |
| views with no request of their own | 13 |
| views unsettled at load | 0 |
| views showing READING placeholders | 0 |
| streams exempted by content type | 1 (`/api/events`) |

Per surface:

| surface | views | probes | unreachable |
|---|---|---|---|
| deck | 21 | 81 | 1 |
| desktop-chat | 1 | 5 | 0 |
| desktop-work | 3 | 54 | 0 |
| desktop-cloud | 1 | 2 | 0 |
| constellation | 1 | 10 | 0 |
| circuit | 7 | 84 | 0 |
| nextgen-chat | 1 | 0 | 0 |
| nextgen-companion | 1 | 0 | 0 |
| nextgen-pair | 1 | 2 | 0 |
| nextgen-work | 2 | 0 | 0 |

The one unreachable view is `deck panel:letter` - the instrument records "the control is hidden in
this build". It was not walked, so the letter panel is UNMEASURED.

## 2. Egress - measured for the first time

`node_origins` and `external_origins` are written only when a run completes, so this is the first
run that can speak about them.

- `node_origins`: exactly one entry, `http://127.0.0.1:4777/api/pairing/offer` - the instrument's own
  pairing offer on loopback.
- `external_origins`: empty.

The instrument's own record states production 8741/8788 was never contacted. No key was read, no
call left this machine, nothing was downloaded, no credit was spent.

## 3. The instrument's own honesty

D1-D4 were corrected in place before this run. Measured over the 238 rows:

- the two body-level attribution keys are present on 238 of 238 rows (0 missing), which proves the
  corrected instrument is the one that ran.
- `route_named_in_body_broken_only` is true on 175 rows; `failure_near_route_in_body` on 198.
- D5 falsifier: 0 rows claim "nothing names this route" while their own recorded scope text names
  it, and 0 final-else rows name the route in any other recorded field.
- `probes_established` 119, honoured 118, overridden 1. The single override is
  `desktop-work resources /api/workshop/processes`: the fact was established, but the boot phase had
  not settled when the view opened, so the row is REVIEW. That is the instrument refusing to pass a
  row it could not separate from the surface boot.

## 4. The 120 reviews, classified

| class | rows | verdict | judgement |
|---|---|---|---|
| the broken render names the route and the clean one did not | 90 | OK | no action |
| the region bound to the route changed and gained a failure word | 24 | OK | no action |
| the render adds a failure word beside the route | 4 | OK | no action |
| nothing in the view scope names it, but the page names it outside that scope | 77 | REVIEW | instrument scope limit |
| the panel bound to the route is not displayed in this view | 25 | REVIEW | instrument scope limit |
| the clean render already named the source as failed | 1 | REVIEW | probe cannot discriminate |
| the boot phase had not settled | 1 | REVIEW | probe cannot discriminate |
| a failure word appeared but nothing ties it to the route | 1 | REVIEW | finding F5 |
| nothing in the render names it and no failure word was added | 15 | REVIEW | judged one by one in section 5 |

118 OK + 120 REVIEW = 238.

The 77 and the 25 are the same instrument limit the 121-review judgement recorded: the attribution
reads the view's declared scope container, so a failure rendered in a shared strip outside it is
recorded as unnamed even though the page names the route. The corrected instrument now RECORDS that
body-level fact on every row instead of denying it, which is why these rows are REVIEW rather than a
false claim of absence.

## 5. The 15 rows that still say nothing names the route

All 15 share one measured fact: the only difference between the clean render and the broken render
is the free-RAM figure the deck prints from host telemetry (5.9 to 5.8 GB, 5.6 to 4.8 GB, and so
on). Killing the route changed nothing else in the visible text. The instrument reads
`document.body.innerText` (scripts/fault-injection-walkthrough.mjs:530), so text written into a
hidden panel is invisible to it by design - the instrument says so itself at line 537.

### 5.1 `/api/edition/letter` - deck default and deck section:games (2 rows)

The loader `LOADERS.letter()` (src/ui/app.js:1212) has no local failure text; the rejection goes to
its caller. The letter panel's control is hidden in this build - the same run records
`deck panel:letter` as unreachable for exactly that reason - so nothing in the visible view can
change. Verdict: INSTRUMENT LIMIT for this build.

### 5.2 `/api/commission` - deck default and deck section:games (2 rows)

The commission block is hidden unless a survey is not commissioned, running, failed or interrupted.
While it is visible, `pollCommissionUi()` does show the failure: "I could not read survey status"
(src/ui/app.js:1844-1849). In the probed views the block was hidden, so no visible change is
correct. Verdict: INSTRUMENT LIMIT for these views, with one real gap in F3.

### 5.3 `/api/senses`, `/api/vision/mode`, `/api/voice/profile` - deck default and deck section:games (6 rows)

All three are read inside one boot block (src/ui/app.js:1957-1966) whose only failure handling is
`catch { /* ignore */ }`. `/api/senses` only ever sets a tooltip, so it has no visible text to
change. The other two DO have visible controls, and those controls showed the same value in both
renders because the block never ran past the failure. Verdict: the probes could not discriminate,
and the source shows a real defect - F2.

### 5.4 `/api/thinking` - deck default and deck section:games (2 rows)

`src/ui/thinking-control.js:19-21` reports the failure only in the button's `title` attribute, which
`innerText` never returns. The button stays disabled and keeps the label "Instant". Verdict: the
probe could not discriminate; the source shows a weak failure statement - F4.

### 5.5 `/api/chat/history` - deck default and deck section:games (2 rows)

`loadHistory()` ends in `catch { /* an empty history is not an error */ }` (src/ui/app.js:1570). In
this run the clean render also had no turns, so the two renders could not differ - the probe was
right to return REVIEW. Verdict: the probe could not discriminate; the source shows a real defect -
F1.

### 5.6 constellation `/api/tasks` (1 row) and nextgen-pair `/api/session` (1 row)

- constellation: `renderTask()` names the route in visible text - "Task ledger unavailable -
  /api/tasks could not be read" and "UNAVAILABLE - /api/tasks NOT READ"
  (src/ui/constellation/cipher-shell.js:499-500) - but it runs only when WORK mode is opened
  (line 475), and `#work-block` is hidden otherwise (line 471). On the default view the panel is
  not displayed, so silence is correct. Verdict: INSTRUMENT LIMIT.
- nextgen-pair `/api/session`: a failure word appeared but nothing in the render ties it to the
  route. The page names its own route, `/api/pairing/offer`, and that row is OK. Verdict: REAL
  FINDING, low severity - F5.

## 6. Findings from the source read

These are NOT instrument-proven. The instrument returned REVIEW on every one of them because the
probe could not discriminate. They come from reading the handlers the probes pointed at, and each
one contradicts a law the product states about itself in the same file.

F1 - the deck chat history swallows a dead route.
`src/ui/app.js:1570` - `catch { /* an empty history is not an error */ }`. A failed read is not an
empty history: with turns on disk the window shows an empty conversation and says nothing. The
product's own law in the same file is "A ROUTE THAT DID NOT ANSWER IS NOT A FEATURE THAT IS
UNAVAILABLE" (src/ui/app.js:836-838) and, in the deck section renderer, "An unreadable list is never
shown as an empty one" (src/ui/deck.js:110-115). Two other surfaces do name it: desktop-chat
(src/ui/desktop/app.js:687) and constellation (src/ui/constellation/cipher-chat.js:140). The
classic deck does not.
Correction: on failure, say in the log that `/api/chat/history` could not be read and that the empty
window is not evidence of an empty history.

F2 - the deck boot block swallows three routes, and one dead route silently skips the other two.
`src/ui/app.js:1957-1966` - `catch { /* ignore */ }` around `/api/senses`, `/api/vision/mode` and
`/api/voice/profile`.
(a) `/api/vision/mode` dead: the mode select keeps its HTML default, so the control shows a mode that
    was never read.
(b) `/api/voice/profile` dead: `#mute` keeps its default label, so the window can present the
    microphone as unmuted when the profile says muted. That is a privacy-relevant misstatement.
(c) `/api/senses` dead: it is read first inside the same try, so the other two are never attempted -
    one dead route silently degrades two unrelated controls.
The same file already has the right pattern: `askRoute` plus `unreadableLine` in `LOADERS.workbench`
(src/ui/app.js:927-935).
Correction: read the three independently, and on failure mark each control unreadable and name the
route in visible text.

F3 - the deck skips the survey block silently when its route is dead.
`src/ui/app.js:1855` - `try { s = await jget('/api/commission'); } catch { return; }`. The survey
block does not appear and nothing says why. `pollCommissionUi` already has the wording for the same
failure.
Correction: show that wording in `#commission-error` instead of returning.

F4 - the deck thinking toggle reports failure only in a tooltip.
`src/ui/thinking-control.js:19-21` sets `button.title` and leaves the visible label at "Instant".
The constellation states the same failure in visible text and names the route
(src/ui/constellation/cipher-chat.js:179-180: "THINKING UNAVAILABLE - /api/thinking" and "COULD NOT
READ /api/thinking").
Correction: state it in visible text, not only in the title.

F5 - the pairing page blames the wrong route.
`src/ui/nextgen/pair.js` reads `/api/session` first, inside the same try as the offer, so a dead
`/api/session` falls into a catch that says "the pairing offer at /api/pairing/offer could not be
read" - a route that was never requested. The instrument's own row proves it: with `/api/session`
dead the render reads "The daemon is unreachable - the pairing offer at /api/pairing/offer could
not be read (TypeError: Failed to fetch)." This is a misattribution, not only a missing name.
Correction: read the session in its own try and name the route that actually failed.

## 7. What this run does not establish

- No model was behind any surface. `real_model_gate` NOT_RUN; the rate table is still empty.
- The product was measured on an isolated instance with a fixture token. The instrument did not
  contact the production daemon.
- `deck panel:letter` was not walked, so the letter panel is unmeasured.
- 13 of 39 views make no request of their own; their rows judge the surface boot, not the view.
- A pass here is a measurement of degradation text. It is not visual acceptance and not proof that
  any surface is finished.
- F1-F5 are source-read findings. Each one needs a failing test before it is fixed, and each fix
  needs the walkthrough re-run to be measured rather than asserted.

## 8. What was done about F1-F5

FIXED 2026-12-05, each behind a law that measured RED first.
Contract: `tests/silent-failure-honesty-contract.test.mjs` - 13 laws. RED against the tree of this
run: 7 fail, 6 pass (the five controls and the extraction check). GREEN after the fixes: 13 of 13.

| finding | change | file |
|---|---|---|
| F1 | the catch now says which route could not be read, and that an empty window is not an empty record | src/ui/app.js `loadHistory()` |
| F2 | the three reads are independent; a control whose route failed is disabled and named, and `#privacy` carries the route list | src/ui/app.js boot block |
| F3 | the failure is stated in the window and the dialog stays closed | src/ui/app.js `initCommission()` |
| F4 | the failure is stated in the visible label, not only in the tooltip | src/ui/thinking-control.js |
| F5 | the session read has its own catch and names the route that failed | src/ui/nextgen/pair.js `loadOffer()` |

Neighbours: the six UI contracts that evaluate these files stayed green - 133 tests, 0 fail.
Full suite after the fixes: 1331 tests / 1326 pass / 0 fail / 5 skipped, exit 0, 222,414 ms.

One existing law was CORRECTED, not weakened: `tests/surface-route-honesty-contract.test.mjs`
pinned "the pairing page names the offer route when the daemon cannot be reached" with a stub that
failed EVERY fetch. After F5 the page names the route that actually failed, so that stub could no
longer tell which route died. The stub now fails the offer route only, the assertion is unchanged,
and the session case is a new law in the contract above.

NOT YET MEASURED: the walkthrough has not been re-run since these fixes. They are contract-proven
behaviour, not instrument-measured rows, and the probes that returned REVIEW on this run have not
been re-probed.
