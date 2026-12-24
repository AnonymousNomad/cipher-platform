# Security policy

## Reporting a vulnerability

Do not open a public issue for a security problem.

Report it privately through this repository's GitHub private vulnerability reporting: open
the repository's **Security** tab and choose **Report a vulnerability**
(<https://github.com/AnonymousNomad/cipher-platform/security/advisories/new>). That channel
is visible only to you and the maintainers.

Please include the version or commit you tested, your Windows and Node.js versions, the steps
to reproduce, and what you observed. Redact credentials, tokens and private data before
posting; never paste a real credential value into a report.

## What counts as a vulnerability here

Cipher makes specific promises; a way to break one of them is a security report:

- **Loopback only.** The daemon binds loopback (`127.0.0.1`) only. A way to reach it from
  another machine, or to make it listen on a non-loopback address, is in scope.
- **At-most-once approvals.** An approved action executes at most once per durable approval
  record. A replay, race or bypass that executes an approved action twice, or executes one
  without an approval, is in scope.
- **Credentials by name only.** Credentials are read from environment variables by name and
  are never stored or logged. A path that writes a credential value to disk, a receipt, a
  log, an error message or the UI is in scope.

This list is examples, not an exhaustive boundary. If you are unsure whether something
qualifies, report it privately and let the maintainers assess it.

## Out of scope

- Vulnerabilities in models you download, in third-party engines or in software outside this
  repository; report those to their own maintainers (see `THIRD_PARTY_NOTICES.md`).
- Missing features, hardening ideas and configuration choices you disagree with; open a
  normal issue or a feature request instead.
- Findings that only apply to a machine an attacker already fully controls.

## After a report

The maintainers will acknowledge the report through the private advisory, assess it, and
coordinate disclosure with you there. Fixes land on `main`. No response time is promised;
this is a small project.
