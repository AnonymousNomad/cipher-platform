# UI control surface smoke — profile re-entry failure

- Date: 2026-11-05
- Command: `node scripts/ui-control-surface-smoke.mjs`
- Scope: temporary local Cipher home and authenticated loopback browser session; no model inference.
- Result: `UI_CONTROL_SURFACE_PARTIAL` — the run did not reach its final summary.

The run printed 12 PASS checks before the failure:

1. BODY exposes live workstation readings or an explicit unavailable state.
2. BODY has a user-visible refresh action.
3. Settings states the browser extension is not installed.
4. Settings distinguishes built-in abilities from a plugin store.
5. Settings exposes both operating profiles.
6. Missions exposes all three bounded local helper roles.
7. Local helper UI requires explicit per-call operator confirmation.
8. Local helper can receive only operator-selected project evidence.
9. Helper disclosure states same-model advisory and no direct tool access.
10. Authenticated Missions reads local helper history without inference.
11. Unauthenticated clients cannot start a local helper.
12. Missions helper panel does not create mobile page overflow.

Failure after navigating back to Settings at `scripts/ui-control-surface-smoke.mjs:111`:

```text
locator.click: Timeout 30000ms exceeded
waiting for locator('[data-operating-profile="personal"]')
```

The Settings renderer contains this selector in source, and the initial Settings text check passed. The exact runtime cause of its absence on the second visit is not established. Treat profile-selector re-entry and the remaining smoke cases as unverified until diagnosed.
