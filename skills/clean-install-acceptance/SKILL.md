---
name: clean-install-acceptance
description: Prove the product is usable with a clean-install run, zero unexplained skips and an evidence file. Use before calling anything installable, installed or usable.
---

# Clean-install acceptance

Covers gap **G11** (installability, severity high) in the **ide-landscape** register, where G11 means
installability. Phase 10.

## What to do

1. Run a clean install on a machine state that has not been prepared for it.
2. Every skip is **named and explained**. An unexplained skip is a failure, not a nuance.
3. Produce an evidence file: what was installed, what ran, what was skipped and why.
4. Do not call anything usable until it has been fully tested after installation.

## Why

Every product in the landscape ships an installer and a working first run. Our installation readiness
is unproven: the register records three persistent Cipher suite failures and six `NOT_TESTED` skips.
The acceptance is a clean-install run with zero unexplained skips and an evidence file.

## What not to do

- Do not accept "it installed" as "it works".
- Do not hide a skip to make the run look clean.
- Do not present a design or an investigation as installed-product proof. No installation or
  acceptance run has occurred, so nothing in this project is installed-product proof yet.
- Do not install until acceptance-ready, and do not install twice for the same claim.

## Issues

- A clean install on this box is constrained by C: having about 3.16 GB free.
- An install that needs a reboot (WSL2) is a system change and needs the operator's word.

## Dependencies

Phase 10. `claim-and-evidence-discipline`.

## Threat matrix

| threat | consequence | mitigation |
|---|---|---|
| a skip is hidden | the product looks ready and is not | every skip is named in the evidence file |
| acceptance is inferred from passing tests | the exact error the visual gate exists to prevent | acceptance is a separate record |
| an install is run on a prepared machine | the run proves nothing about a clean one | clean state, stated in the evidence |
| a design is presented as a shipped product | the record stops being trustworthy | labels: IMPLEMENTED / TESTED / VERIFIED / NOT VERIFIED |
