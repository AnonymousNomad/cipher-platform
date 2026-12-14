# Phase 4 - pairing: a code is a photograph, so it must be cheap

Date: 2026-12-05. Branch feature/plum-circuit-r5-hands. No commit made.

## What was wrong, measured

GET /api/pairing/offer (src/server.mjs) read the operator's standing credential
from state/http-auth/operator.token and drew it into a QR code:

    const payload = 'cipher-pair://v1?a=' + Buffer.from(address).toString('base64url') + '&t=' + token;

src/http-access.mjs accepts ^Bearer ([a-f0-9]{64})$ matching that same value as a
native-bearer operator. So the picture on the screen was the permanent operator
credential: no expiry, no single use, no rotation.

The route WAS operator-gated, and SameSite=Strict plus validateOrigin stop a
cross-site page reading it, so this was never a CSRF hole. The defect is the
credential in the picture. A QR is a photographable artefact - a screen in a
room, a screenshot, a camera roll - and anything that could see it held the
operator's standing credential for good.

A second, smaller defect: the route validated the token with ^[A-Za-z0-9]{40,}$
while the auth module required ^[a-f0-9]{64}$. One product held two definitions
of a valid operator token.

## The design

A pairing code now carries a GRANT, never a standing credential. src/pairing.mjs
owns it:

- single use  - redeeming destroys it
- short lived - 5 minutes by default (PAIRING_GRANT_TTL_MS)
- digest only - the table stores a SHA-256 of the value, never the value
- same shape  - 64 lowercase hex, so the tablet's request is unchanged
- bounded     - 8 live grants (PAIRING_GRANT_CAPACITY), so a reload loop cannot
  grow the table without limit

Wire compatibility is a decision, not an accident. The tablet app cannot be
changed or tested from here. Its deep link keeps
cipher-pair://v1?a=<base64url address>&t=<value> and it keeps POSTing that value
as a Bearer to /api/session/start. Only the VALUE changed. Renaming t to g would
have broken the tablet to close a leak - trading one defect for another.

No oracle. Unknown, expired, spent and malformed all answer one code,
PAIRING_GRANT_INVALID. A caller that could distinguish them would hold an
oracle over the grant table.

One route, once. http-server.mjs redeems a grant only on POST /api/session/start,
then issues the operator session through the existing trusted
access.issueOperatorSession(). A grant is not a session: it opens no other route,
and probing with it does not spend it.

Minting is never a safe method. The offer is now a CSRF-protected POST; a GET is
refused with 405 PAIRING_OFFER_REQUIRES_POST rather than 404-ing, so the surface
says what it means.

The route reads no file. It no longer names operator.token and no longer calls
readFileSync at all. src/pairing.mjs has no reference to the operator credential
and must never gain one - that is what makes a captured picture cheap.

## The harness defect this exposed

The first GREEN attempt was 16 pass / 3 fail, all three actual 500. The product
was correct; the contract was not. The test imported
../src/http-access.mjs?pairing-grant-test and ../src/pairing.mjs?pairing-grant-test.
A query string makes Node evaluate the module TWICE, so the HttpAccess the test
constructed threw HttpError from copy A while http-server.mjs tested instanceof
against copy B. A correct 403 CSRF_REQUIRED became a 500.

Fixed in the contract (query strings removed) and hardened in the product: both
catches now recognise the module's own declared codes instead of a class
identity, and still re-throw anything unrecognised so a genuine internal fault
stays a 500. Lesson saved as the skill
failure-node-duplicate-module-instance.

## Evidence

- tests/pairing-grant-contract.test.mjs: 19 laws.
- Watched RED first: 19 tests, 0 pass, 19 fail, runner exit 1. Three distinct
  causes - 17 laws because src/pairing.mjs did not exist, one because the module
  file itself was absent, and one on its own evidence: "the route still names
  the credential file".
- GREEN: 19 of 19.
- Contract plus six pairing/HTTP neighbours (pairing-port, ui-pairing-state-visible,
  surface-route-honesty, http-same-device-bootstrap, http-silent-origins,
  http-refusal-contract): 101 tests, 101 pass, 0 fail, 0 skipped, runner exit 0.
- FULL CANONICAL SUITE after the change: 1286 tests / 1281 pass / 0 fail /
  5 skipped, runner exit 0, duration 213235.8 ms. The baseline before this slice
  was 1267 / 1262 / 0 / 5 - exactly +19, the contract's own laws, and no
  regression anywhere.

## Not covered, stated plainly

- The tablet app was NOT run. Its request shape is preserved by construction and
  by contract, but no real tablet scanned a real code. That is the one thing this
  slice cannot prove from here.
- The QR itself was NOT rendered in a test: the route needs a live adb forward
  before it will produce a code, and stubbing adb on Windows is not honest. The
  payload is therefore tested through the exported pairingPayload(), and the route
  is proven not to read the credential file by a region law.
- No grant is persisted. A daemon restart kills every live grant; the operator
  reloads the page. That is deliberate.
- pair.html still offers the paste-the-token path for the operator on his own PC.
  That path is unchanged and still uses the native bearer; it is not a photograph
  and never was.
