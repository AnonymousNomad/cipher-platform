# Phase 8 — Client

**Status: PLANNED. Not authorised to build.**

## Purpose

The approved two-tab face, with the terminal-line chat inside it.

## Entry gate

The harness can produce a turn with receipts (Phase 5). A UI over nothing is decoration.

## The references — these are the acceptance target

- `references/ui-benchmark-face.png` — "CIPHER FIELD UNIT", near-black with blue/purple/cyan, EKG
  engine pulse, model identity, live metrics, approval, memory substrate. **Owner decision: the three
  tabs collapse to exactly `01 LOCAL` and `02 CLOUD`.**
- `references/ui-terminal-chat.png` — terminal-line chat with box-drawing prompt glyphs, a
  reasoning block, sessions rail, memory/skills/tools rail. **Owner decision: take this line and
  terminal structure for the chat, inside the benchmark face.**

The platform's approved face is the command-centre layout: MISSION / CURRENT / ACTIVITY / AUTHORITY
on the left; objective, step cards and THINKING AND EXECUTION in the centre; ENGINE PULSE / MODEL
IDENTITY / LIVE METRICS / APPROVAL / MEMORY SUBSTRATE on the right. The 35-model roster shell is
**not** the direction.

## Work items

1. Two tabs, exactly. No third surface, no roster shell.
2. The retro terminal skin on the transcript, inside the benchmark face.
3. **"Not measured" is its own visible state.** Never a zero, never an empty cell that reads as a
   score of nothing.
4. Live metrics that are **bound to a reading**, not a static label. The prior Surface B slice caught
   three real defects exactly here: a truncated verdict, a chip that contradicted the card beside it,
   and a pre-read placeholder wearing the live lamp.
5. No pairing ritual on the owner's own device. Silent, automatic same-device authentication; if
   secure automatic authentication fails, report the real failure rather than showing pairing UI.

## Exit gate

**Rendered images compared against both references by eye.** A green gate is not acceptance, and the
acceptance must be recorded separately from the passing tests. The prior slice's history is the
proof: the gate was green while a verdict was cut off at the box edge and a chip said `CHECKING`
beside a card that said `UNREACHABLE`.

## What not to do

- Do not present a DOM string as a pixel. Measure the element, then crop exactly that rectangle from
  the matching image.
- Do not ship a static label where a reading belongs.
- Do not add a third tab.
- Do not install until acceptance-ready, and do not call it usable until it has been fully tested.

## Risks

| risk | why it matters |
|---|---|
| a green gate is mistaken for acceptance | it has already hidden three real defects once |
| a reading-bearing element is never measured | a note can hold a string and never be on screen |
| the platform depends on another app's runtime or data directory | the platform must be standalone |

## Skills used

`per-turn-instrumentation`, `claim-and-evidence-discipline`
