# Phase 4 - browser egress: the premise was wrong, and one directive was missing

Date: 2026-12-05. Branch feature/plum-circuit-r5-hands. No commit made.

## The premise was replaced by a measurement

The plan said: "the egress guard wired into browser fetch and links, with
operator approval". Measured first, that premise was wrong in three places.

1. **Browser fetch egress is already closed.** The daemon serves every page
   under `connect-src 'self'`, which governs fetch, XHR, WebSocket and
   sendBeacon. The ~25 direct fetch() calls in the UI are all same-origin, so
   they are governed, not dangerous. Wiring a second guard into browser fetch
   would have duplicated the CSP and added nothing.
2. **The one `target="_blank"` link is loopback-gated by construction.**
   `src/ui/desktop/covert-panel.mjs` refuses anything that is not http/https on
   127.0.0.1 / localhost / [::1], with no credentials, no query, no fragment and
   pathname exactly '/', and renders `rel="noreferrer"`. It was recorded as an
   external link. It is not.
3. **No UI file constructs an outbound URL.** Every `http(s)://` literal under
   `src/ui` is the SVG namespace `http://www.w3.org/2000/svg` (an identifier, not
   a request) or sits in a markdown document. There is no `window.open` anywhere.

## The real hole: form-action

`form-action` has NO fallback to `default-src`. A page served by the daemon could
therefore submit a form to ANY origin, carrying whatever the form held. The UI
carries three forms: `src/ui/deck.js` (local-helper), `src/ui/index.html`
(#compose) and `src/ui/desktop/plan-ui.mjs` (plan-modify).

## What changed

One directive, in `src/http-server.mjs`:

    connect-src 'self'; form-action 'self'; frame-src 'none';

`'self'` rather than `'none'`: it closes every external form target, which is the
actual risk, without breaking a future native same-origin submission. `'none'`
would add no protection against external egress.

The three `nextgen` surfaces carry their own `<meta>` CSP with `script-src 'none'`.
A header policy and a meta policy are BOTH enforced, so the header covers them.

## The law this slice now holds

Nothing a Cipher page renders can carry data off this machine:

- forms are restricted to the daemon's own origin
- every other fetch-shaped directive stays closed (default-src, script-src,
  img-src, connect-src, frame-src, object-src, base-uri, frame-ancestors)
- no UI file may construct an outbound URL
- no UI file may open a browsing context by script
- the one link that exists may only ever point at loopback

## Evidence

- tests/browser-egress-contract.test.mjs: 7 laws.
- Watched RED first: 7 tests, 4 pass, 3 fail, runner exit 1. TWO of the three
  failures were defects in my own contract, not the product: the CSP parser did
  not trim the separator's own space, so every directive after `default-src`
  parsed under an empty name and looked absent; and the off-origin law asserted
  on DISPLAYED TEXT, which the panel legitimately renders, instead of on an
  anchor target. Both fixed before the product was touched.
- TRUE RED after that fix: 7 tests, 5 pass, 2 fail - and both failures were the
  same single defect, `form-action` missing.
- GREEN: 7 of 7.
- Contract plus seven HTTP/pairing neighbours: 108 tests, 108 pass, 0 fail,
  0 skipped, runner exit 0.

## The harness half is a real defect, measured

`src/harness/egress-guard.mjs` exports `withEgressGuard`, and its own header
claims it is what makes the sovereignty claim measurable: "a mission that
completes with zero recorded attempts has proved zero external connections".

MEASURED: nothing in `src/` calls it. Its only references are its own definition,
`tests/phase4-own-computer-contract.test.mjs` (which tests the function in
isolation) and a design document. `createKernel().runMission()` calls
`provider.next(...)` directly, with no guard around it. So for a real mission the
claim is currently UNMEASURED.

And it cannot be wired as written: the guard blocks every `net.connect`,
`http.request`, `https.request`, `dns.lookup` and `fetch` - INCLUDING loopback.
The local provider must reach the certified Covert Engine on 127.0.0.1, so
wrapping `runMission` as-is would break every local mission.

THE DESIGN I HAVE DECIDED for that slice, for correction:

- a loopback-permitted variant: 127.0.0.1, localhost and ::1 are allowed and
  RECORDED; everything else is refused and recorded. Local-first means the
  machine's own engine is not egress.
- wrap the provider call and the in-process tool invocation inside `runMission`,
  so a mission's own sockets are observed.
- put `attempts_count` and the attempt list in the run evidence, so a receipt
  states what the mission reached rather than implying zero.
- child processes stay outside the guard's reach, which the module already says
  plainly; a mission that spawns a command is audited by capability class instead.

## Not covered, stated plainly

- The harness guard is NOT wired. That is the next slice, not this one.
- `form-action` governs form submission. It does not govern top-level
  navigation; no shipping CSP directive does. The law for navigation is therefore
  the source law above - no UI file may construct an outbound URL - not a header.
- No browser was driven. The header was read from a real response on a scratch
  daemon; the CSP's effect in a live browser was not observed.
