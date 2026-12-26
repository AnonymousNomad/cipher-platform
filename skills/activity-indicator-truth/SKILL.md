---
name: activity-indicator-truth
description: Build or judge Cipher's activity indicator (the EKG heartbeat in talk/plan, the orb in build) and the mode bar so colour and motion only ever reflect a measured event, never a clock. Use when touching pulse.js, the activity card, or the display of mode permissions.
---

# Activity indicator truth

Platform skill. Source: research/MODE_BARS_AND_ACTIVITY_ORB_20261225.md (2026-12-25). Governs the pulse contract of 2026-12-18, amended 2026-12-23 and 2026-12-24.

## What to do

1. **FLAT at idle.** No live turn -> the EKG is a flat line and the orb does not spin.
2. **A beat is an event, never a clock.** Beats come from output chunks, reasoning-summary chunks, and tool start/finish frames only. A live turn that is prefilling or waiting shows no motion.
3. **Rate is measured and clamped in one place.** Beat interval = 1000 / chunks_per_s, clamped [BEAT_MIN_MS 200, BEAT_MAX_MS 1600]. Orb spin period = clamp(6000 / chunks_per_s, 500, 4000) ms. Name both constants beside the pulse constants.
4. **Colour names the activity** from PULSE (idle, working, replying, tool, searching, debugging, error) on the three-neon palette: idle dim, working blue, replying pink, tool blue-soft, searching blue, debugging green, error red. The word is always printed next to it - colour is never the only channel.
5. **One truth layer.** pulse.js `activity()` and the measured rate feed both forms; the mode picks the form: TALK and PLAN -> flat EKG strip; BUILD -> orb. Never a second data path.
6. **prefers-reduced-motion**: no spin, static glow; the strip still moves on events.
7. **The mode bar restates, never widens, authority.** Its permission line must be derived from the product's own mode law (TALK no tools; PLAN class 0 only; BUILD tools with approval) and nothing else.

## Why

A readout that moves on its own is a decoration pretending to be an instrument (D226). The operator reads the indicator to know what the model is doing; it must be true at a glance.

## Checklist before calling it done

- [ ] idle -> flat, no spin
- [ ] one chunk -> one beat; a beat older than the window leaves the strip
- [ ] rate clamped by the named constants
- [ ] colour per PULSE state, palette tokens only (no literal hex)
- [ ] the activity word beside the colour
- [ ] reduced-motion path
- [ ] tests pin the event-only law and the mode-to-form choice
