# PHASE B PRE-REGISTRATION — ADDENDUM 2 (attempt #3, NIGHT SHIFT)

**Date:** 2026-12-19 ~20:15 local · **Original:** plans/phaseb_preregistration_20261219.md sha256 BAE5F0AD208D5F5BEC96461F7A05DF50318B0E7A8FD555EC77213D19102376B4 (hash-cited, NOT edited) · **Prior:** addendum1 (attempt #2, path-argument clarification — still in force)
**Owner directive (verbatim, 2026-12-19 ~19:30 local):** "I just want to make sure that it actually works to have the, you know, send a task to the model inside cipher platform, tell it to say use the computer use, and the four edges on my screen, all four edges light up neon pink, and have a banner on it that says cipher is using your computer, with his own little purple neon purple mouse." The owner named this agent operations manager for the night and is going to bed.

## What this addendum changes (attempt #3 only)

- THE GO: the owner's directive above is the run approval. The mission fires tonight.
- Evidence names: mission-result-nightshift.json; approver snapshots nightshift_snap_*; continuous frames nightshift-frames/ at 1 fps (Count 1200); pre-flight snapshot step00_nightshift_preflight.png.
- Acceptance additions from the owner's words: during the sequence the FOUR EDGES show the neon-pink pulse (overlay spec: RGB(255,46,168), core 4 px + 30 px glow, all four screen edges), the "Cipher is using your computer" banner renders, and the neon-purple cursor (RGB(197,122,255)) is visible on click actions. The banner text itself is judged by the owner's eye on the saved frames (viewable crops saved beside them); automated pixel scans of edges + cursor are SUPPLEMENTARY and labelled as such, per the frozen image-is-truth rule.
- The owner is NOT at the keyboard during the run; his acceptance happens on the recorded frames in the morning. STOP discipline unchanged: two consecutive step failures or any overrun -> stop, record, no retry.
- Executor: mavis (night shift). Same mission objective fixed text + the addendum-1 path line. Same allowlist policy extended by exactly the five caps the sequence needs (app_launch Edge, app_activate, click, type, key); everything else denied and logged.
