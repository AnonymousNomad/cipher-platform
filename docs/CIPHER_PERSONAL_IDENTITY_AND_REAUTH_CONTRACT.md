# CIPHER — PERSONAL IDENTITY & REAUTHENTICATION CONTRACT

Status: DESIGN CONTRACT — 2026-10-26
Applies to: Operator edition, Barry edition, future personal Cipher editions

## 1. Product intent

Cipher should feel personally anchored to the human he collaborates with.

The intended experience is:

WAKE
-> identify who is present
-> verify identity when required
-> restore the correct Cipher relationship/memory namespace
-> expose only the information and authority appropriate to that verified operator.

The security objective is not theatrical recognition.

It is:

CIPHER MUST NOT EXPOSE PRIVATE MEMORY OR EXECUTE PRIVILEGED ACTIONS FOR AN UNVERIFIED PERSON.

## 2. Root-of-trust law

Do not make custom voice matching or a home-grown RGB face classifier the root authenticator.

The primary identity root should be the host operating system's device-bound authentication.

On Windows, use Windows Hello / UserConsentVerifier or an equivalent supported Windows authentication surface.

Where supported, Windows Hello binds authentication to the device and may use:
- face;
- fingerprint;
- PIN.

The preferred cryptographic root is device-bound key material protected by TPM / Windows security facilities.

Cipher consumes only the verification result required for authorization.

Do not copy or store Windows Hello biometric templates.

## 3. Voice role

Voice can be used for:
- wake phrase;
- speaker familiarity;
- conversational personalization;
- rough claimed-identity hint;
- anomaly/risk signal;
- deciding whether to request stronger authentication.

Voice must NOT be the sole authenticator for privileged access.

A recording or synthetic voice must never be sufficient to unlock protected Cipher memory or execution authority.

Example:

"Hey Cipher"

may wake the resident.

It does NOT, by itself, authenticate the speaker.

## 4. Face role

Preferred face verification path:

Cipher requests Windows Hello re-verification.

If the device has compatible secure face hardware, Windows performs the biometric match and anti-spoofing/liveness checks.

Cipher receives only:

VERIFIED
or
NOT_VERIFIED / UNAVAILABLE / CANCELED / RETRIES_EXHAUSTED.

Cipher should not implement its own security-critical face embedding store when Windows Hello is available.

A normal RGB webcam snapshot may be used for benign UI/presence features only unless a separately qualified anti-spoofing system is explicitly accepted.

## 5. Wake / unlock experience

Desired flow after a meaningful idle period:

1. User says "Hey Cipher" or opens the Cipher surface.
2. Cipher wakes visually / audibly.
3. Cipher checks current authentication freshness.
4. If freshness is sufficient, normal interaction resumes.
5. If stale or sensitive state is about to be exposed, Cipher requests re-verification.
6. Windows Hello appears.
7. On VERIFIED:
   - correct relationship namespace is unlocked;
   - private project/operator memory may be retrieved;
   - permitted privileged operations become eligible for normal Authority checks.
8. On failure/cancel:
   - Cipher remains in restricted mode;
   - private memory is not rendered;
   - class-1 actions remain unavailable.

The visible experience may feel like Cipher "looks at you and recognizes you," but the trust decision remains tied to secure host authentication.

## 6. Authentication freshness

Maintain an explicit authentication freshness state.

Example:

AUTH_NONE
AUTH_RECENT
AUTH_STALE
AUTH_LOCKED

Recommended triggers for step-up verification:
- first launch after OS login;
- return after configurable idle period;
- return after workstation lock/sleep;
- attempt to reveal sensitive operator/project memory;
- attempt to use credential-backed capability;
- attempt to grant/revoke Authority;
- destructive or high-impact action;
- security-setting change;
- collaborator/profile switch.

Do not force biometric prompts for every harmless conversational turn.

## 7. Step-up levels

### LEVEL 0 — PUBLIC / LOCKED
Allowed:
- wake animation;
- generic greeting;
- current time;
- non-private device status if configured;
- authentication request.

Not allowed:
- personal memory;
- project details;
- private recommendations;
- credentials;
- class-1 execution.

### LEVEL 1 — VERIFIED OPERATOR
Allowed:
- relationship memory;
- project context;
- workstation briefing;
- normal read capabilities;
- normal conversation.

Class-1 actions still require existing Cipher Authority / admission rules.

### LEVEL 2 — FRESH STEP-UP
Required for high-impact operations such as:
- credential use;
- Authority changes;
- secret/private-data reveal;
- destructive filesystem action;
- external publication/send;
- privilege/elevation changes.

Identity verification never replaces operation-specific Authority.

## 8. Multi-person editions

A Barry edition and an Operator edition must be independently enrolled.

Never copy one user's biometric material into another edition.

Each installation binds to:
- Cipher identity;
- local collaborator/operator profile;
- Windows user/device identity;
- separate memory namespaces;
- separate Authority history.

If multiple approved humans use one Cipher installation, use explicit profiles and re-verification.

Do not infer profile solely from voice.

## 9. Privacy

Biometric data is sensitive.

Rules:
- prefer OS-managed biometric storage;
- store no raw face image as an authentication credential;
- store no raw voice recording as an authentication credential;
- do not upload biometric material for core authentication;
- never place biometric templates into ordinary Helix memory;
- audit authentication results, not biometric samples.

Allowed audit record example:

operator_id
method = WINDOWS_HELLO
result = VERIFIED
timestamp
reason = RESUME_AFTER_IDLE

## 10. Camera snapshot UX

If the operator wants the visual "Cipher opens his eyes and looks at me" experience, Cipher may briefly activate an authorized camera presence view.

The snapshot should not be treated as the security credential.

Preferred flow:

camera/presence detects a person
-> Cipher wakes
-> secure Windows Hello verification
-> Cipher transitions from LOCKED to PRESENT/AVAILABLE.

If camera consent is disabled, Cipher must still function through PIN/fingerprint/other Windows Hello method.

## 11. Failure behavior

If identity cannot be verified:

Cipher should say something concise such as:

"I know someone is here, but I haven't verified my operator yet."

or:

"I need Windows to verify you before I open personal context."

Do not reveal why a specific biometric failed beyond safe OS-provided result classes.

After repeated failures:
- lock protected context;
- apply cooldown / OS retry behavior;
- require PIN/approved fallback;
- journal the security event.

## 12. Security invariants

IDENTITY != AUTHORITY.

VOICE != AUTHENTICATION.

FACE PRESENCE != FACE AUTHENTICATION.

MEMORY != PERMISSION.

AUTHENTICATED USER != AUTOMATIC APPROVAL FOR AN ACTION.

A successful Windows Hello verification proves only the currently enrolled local operator identity at that moment.

Every execution capability remains subject to normal Cipher Authority, scope, resource admission, and evidence rules.

## 13. Implementation direction

Recommended Windows integration:

- small native helper using Windows.Security.Credentials.UI.UserConsentVerifier or desktop interop;
- expose a narrow local result to Cipher daemon;
- no external network dependency;
- no biometric payload crosses the helper boundary;
- result is fail-closed.

Proposed local contract:

identity_check {
  available: true|false,
  verified: true|false,
  method: "WINDOWS_HELLO",
  checked_at,
  freshness_until,
  reason,
  error_code?
}

Cipher daemon consumes only this result.

## 14. Acceptance

Personal identity security is not accepted until:

1. wake phrase alone cannot unlock private state;
2. recorded/synthetic voice cannot unlock private state;
3. Windows Hello/PIN/fingerprint/face verification can be requested from Cipher;
4. failed/canceled verification leaves Cipher restricted;
5. protected memory is hidden while locked;
6. class-1 actions remain denied while identity is stale/locked;
7. authentication freshness expires deterministically;
8. workstation lock/sleep invalidates or downgrades freshness;
9. biometric templates/raw samples are not stored in Helix;
10. identity verification does not bypass Authority;
11. fallback works when secure face hardware is unavailable;
12. audit trail records verification outcome without recording biometric content.

Required verdict:

CIPHER_PERSONAL_IDENTITY_GATE_ACCEPTED

or:

CIPHER_PERSONAL_IDENTITY_GATE_BLOCKED_<CLASS>
