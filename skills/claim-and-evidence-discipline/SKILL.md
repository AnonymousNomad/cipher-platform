---
name: claim-and-evidence-discipline
description: Label every claim with what was actually done, keep receipts, and never present a green gate as acceptance. Use in every phase, every report and every record.
---

# Claim and evidence discipline

Platform skill. Every phase.

## What to do

1. Label claims: **RESEARCHED / WRITTEN / IMPLEMENTED / TESTED / VERIFIED / OWNER-ACCEPTED /
   BLOCKED**, plus **NOT VERIFIED**, **NOT_TESTED**, **PRELIMINARY**, **MEASURED**.
2. A claim about this machine needs a tool result **from the same turn**.
3. Every meaningful action leaves a receipt. Every failure is recorded rather than buried.
4. Visual work needs **real rendered-image proof** against the approved reference. Acceptance is
   recorded **separately** from passing tests.
5. Report what succeeded, what failed, what was skipped and what remains unverified. Distinguish
   researched, written, implemented, tested, verified, blocked and accepted.
6. When a measurement comes out wrong, find the cause, fix it, and record the lesson.

## Why

A build that should work is not a working build. A test that was written is not a test that passed.
A feature that exists is not a feature that is integrated. A green-looking screen is not proof.

The prior Surface B slice is the worked example: the gate was green while a verdict was cut off at
the box edge, a chip said `CHECKING` beside a card that said `UNREACHABLE`, and a pre-read
placeholder wore the live lamp. All three were caught by reading the image, not the report.

## What not to do

- Do not weaken a check to manufacture success.
- Do not present a DOM string as a pixel. Measure the element, then crop exactly that rectangle
  from the matching image.
- Do not call an investigation installed-product proof.
- Do not present an unfinished slice as finished.
- Do not quote a third-party tracker as an official term, or a model card as a measurement.
- Do not hide an unresolved question inside a skill. Open issues stay in the research note.

## Issues

- Labels are only useful if they are applied when they are inconvenient.
- A receipt that records a number without the code that produced it cannot distinguish two versions
  of one directory — carry the content hash.

## Dependencies

The Developer's Way. Every other skill in this repository.

## Threat matrix

| threat | consequence | mitigation |
|---|---|---|
| a green gate is read as acceptance | three real defects shipped once already | acceptance is a separate record from the test report |
| a claim is made from an earlier session | the machine has moved since | a claim about this machine needs a tool result from this turn |
| a check is weakened to pass | the system gets worse and looks better | never weaken a check to manufacture success |
| a receipt omits the code identity | two versions of one directory look the same | carry the content hash |
| an unresolved question is buried | a phase starts on a guess | open issues are named, in the note and in the skill |
