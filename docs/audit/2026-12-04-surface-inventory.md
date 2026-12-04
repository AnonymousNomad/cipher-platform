# 2026-12-04 - The complete surface inventory, measured from the running product

Status: MEASURED on an isolated instance. No production contact. No element was
activated except navigation controls, and no control whose own label reads as
destructive was clicked.

Verdict: FAIL. Totals: {"surfaces":10,"loaded":10,"elements":319,"routes":149,"routes_probed":87,"routes_refused_4xx_unauthenticated":87,"console_errors":2,"page_errors":0}

- Isolated home: `L:\CipherScratch\surface-inventory-2026-12-04T22-54-30-845Z`
- Cipher daemon port: 8796; resident engine port 8795 held by this instrument
- Production 8741/8788 never contacted. Port table before: {"8741":11208,"8788":2336,"8795":21596} after: {"8741":11208,"8788":2336,"8795":21596,"8796":21596}
- Element selector: `button, input, select, textarea, a[href], summary, [role="button"], [role="tab"], [role="switch"], [role="menuitem"], [role="link"], [tabindex], [data-route], [data-section], [data-action], [onclick]`
- Report: `E:\pc-manager\artifacts\surface-inventory-2026-12-04T22-54-30-845Z\report.json`

## What "interactive element" means here

Every element the selector above matches in the LIVE DOM, visible or not, with its
own text, container and attributes. Visibility is recorded per view, so a hidden
control is never mistaken for a missing one.

## Surfaces

| Surface | Path | Role | Loaded | Title | Elements | Visible initially | Nav candidates | Nav clicked | Load failure |
|---|---|---|---|---|---|---|---|---|---|
| deck | `/index.html` | Cipher control deck (shipped) | yes | Cipher | 91 | 38 | 43 | 11 | none |
| desktop-chat | `/desktop/index.html` | Cipher desktop app - 01 CHAT (shipped) | yes | CIPHER / FIELD UNIT | 8 | 8 | 3 | 1 | none |
| desktop-work | `/desktop/work.html` | Cipher desktop app - WORK (shipped) | yes | CIPHER / WORK - COMMAND CENTRE | 37 | 22 | 26 | 1 | none |
| desktop-cloud | `/desktop/cloud.html` | Cipher desktop app - CLOUD (shipped) | yes | CIPHER / FIELD UNIT - CLOUD | 14 | 9 | 3 | 1 | none |
| constellation | `/constellation/index.html` | experiment surface | yes | Cipher · Cipher | 92 | 26 | 8 | 8 | none |
| circuit | `/circuit/index.html` | experiment surface | yes | CIPHER · PLUM CIRCUIT | 8 | 8 | 6 | 6 | none |
| nextgen-chat | `/nextgen/chat-ui.html` | experiment surface | yes | Cipher · Chat — Surface A | 44 | 25 | 0 | 0 | none |
| nextgen-companion | `/nextgen/companion-tablet.html` | experiment surface | yes | Cipher · Companion — Surface C | 9 | 9 | 0 | 0 | none |
| nextgen-pair | `/nextgen/pair.html` | experiment surface | yes | CIPHER / Pair a device | 3 | 0 | 0 | 0 | none |
| nextgen-work | `/nextgen/work-ui.html` | experiment surface | yes | Cipher · Work — Surface B | 13 | 12 | 0 | 0 | none |

## deck - `/index.html`

Cipher control deck (shipped). Title: Cipher. Ready state: complete. Iframes: 0.

Requests THIS surface made while it was open (unique): GET /api/adb/devices, GET /api/adb/status, GET /api/authority, GET /api/browser/status, GET /api/capabilities, GET /api/chat/history, GET /api/commission, GET /api/delegation/continuity, GET /api/delegation/local, GET /api/device, GET /api/droid/state, GET /api/droid/supervisor, GET /api/edition/letter, GET /api/engine, GET /api/events, GET /api/evidence, GET /api/initiative, GET /api/memory, GET /api/memory/helix, GET /api/mesh/state, GET /api/operating-profile, GET /api/seats, GET /api/senses, GET /api/session, GET /api/status, GET /api/tasks, GET /api/thinking, GET /api/vision/mode, GET /api/voice/profile, GET /api/workshop/processes, GET /api/workshop/project-status, GET /api/workshop/recipes, GET /api/workshop/registry, GET /api/workshop/telemetry, GET /app.js, GET /assets/icon-256.png, GET /context-intake.js, GET /daily-operations.js, GET /deck.js, GET /http-client.js, GET /index.html, GET /local-helper-routing.js, GET /ocean.js, GET /orb.js, GET /slash-commands.js, GET /style.css, GET /thinking-control.js

Responses of 400 or worse while this surface was open: none

Navigation controls: 43 candidates, 11 activated, 10 invoked through the product own handler while an overlay was closed, 1 vetoed as destructive-shaped.

Vetoed, never clicked: "◼ Stop speakstop"

Click errors: "BODY body" -> page.click: Timeout 4000ms exceeded.
Call log:
[2m  - waiting for locator('[dat...; "MIND mind" -> page.click: Timeout 4000ms exceeded.
Call log:
[2m  - waiting for locator('[dat...; "HANDS hands" -> page.click: Timeout 4000ms exceeded.
Call log:
[2m  - waiting for locator('[dat...; "MISSIONS missions" -> page.click: Timeout 4000ms exceeded.
Call log:
[2m  - waiting for locator('[dat...; "MEMORY memory" -> page.click: Timeout 4000ms exceeded.
Call log:
[2m  - waiting for locator('[dat...; "SHIELD shield" -> page.click: Timeout 4000ms exceeded.
Call log:
[2m  - waiting for locator('[dat...; "GAMES games" -> page.click: Timeout 4000ms exceeded.
Call log:
[2m  - waiting for locator('[dat...; "SETTINGS settings" -> page.click: Timeout 4000ms exceeded.
Call log:
[2m  - waiting for locator('[dat...; "Ask what I can do" -> page.click: Timeout 4000ms exceeded.
Call log:
[2m  - waiting for locator('[dat...; "Laptop state" -> page.click: Timeout 4000ms exceeded.
Call log:
[2m  - waiting for locator('[dat...; "Project status" -> page.click: Timeout 4000ms exceeded.
Call log:
[2m  - waiting for locator('[dat...; "Projects found" -> page.click: Timeout 4000ms exceeded.
Call log:
[2m  - waiting for locator('[dat...; "Assessment" -> page.click: Timeout 4000ms exceeded.
Call log:
[2m  - waiting for locator('[dat...; "Model setup" -> page.click: Timeout 4000ms exceeded.
Call log:
[2m  - waiting for locator('[dat...; "What did you notice?" -> page.click: Timeout 4000ms exceeded.
Call log:
[2m  - waiting for locator('[dat...; "Sandbox self-test" -> page.click: Timeout 4000ms exceeded.
Call log:
[2m  - waiting for locator('[dat...; "Tablet" -> page.click: Timeout 4000ms exceeded.
Call log:
[2m  - waiting for locator('[dat...; "Note something" -> page.click: Timeout 4000ms exceeded.
Call log:
[2m  - waiting for locator('[dat...; "◈ Voice mute" -> page.click: Timeout 4000ms exceeded.
Call log:
[2m  - waiting for locator('[dat...; "Off On demand Active vision-mode" -> page.click: Timeout 4000ms exceeded.
Call log:
[2m  - waiting for locator('[dat...; "◉ Off camera" -> page.click: Timeout 4000ms exceeded.
Call log:
[2m  - waiting for locator('[dat...; "Workbench" -> page.click: Timeout 4000ms exceeded.
Call log:
[2m  - waiting for locator('[dat...; "Projects" -> page.click: Timeout 4000ms exceeded.
Call log:
[2m  - waiting for locator('[dat...; "Suggestions" -> page.click: Timeout 4000ms exceeded.
Call log:
[2m  - waiting for locator('[dat...; "Assessment" -> page.click: Timeout 4000ms exceeded.
Call log:
[2m  - waiting for locator('[dat...; "Model" -> page.click: Timeout 4000ms exceeded.
Call log:
[2m  - waiting for locator('[dat...; "Cyber SOP" -> page.click: Timeout 4000ms exceeded.
Call log:
[2m  - waiting for locator('[dat...; "Journal" -> page.click: Timeout 4000ms exceeded.
Call log:
[2m  - waiting for locator('[dat...; "Scratchpad" -> page.click: Timeout 4000ms exceeded.
Call log:
[2m  - waiting for locator('[dat...; "Memories" -> page.click: Timeout 4000ms exceeded.
Call log:
[2m  - waiting for locator('[dat...; "Tasks" -> page.click: Timeout 4000ms exceeded.
Call log:
[2m  - waiting for locator('[dat...

| # | Element | Kind | Text | Container | Disabled | Visible initially | Size | Attributes |
|---|---|---|---|---|---|---|---|---|
| 1 | `button|HOME` | button | HOME | button | no | yes | 65x28 | data-section=home |
| 2 | `button|BODY` | button | BODY | button | no | yes | 62x28 | data-section=body |
| 3 | `button|MIND` | button | MIND | button | no | yes | 62x28 | data-section=mind |
| 4 | `button|HANDS` | button | HANDS | button | no | yes | 72x28 | data-section=hands |
| 5 | `button|MISSIONS` | button | MISSIONS | button | no | yes | 90x28 | data-section=missions |
| 6 | `button|MEMORY` | button | MEMORY | button | no | yes | 83x28 | data-section=memory |
| 7 | `button|SHIELD` | button | SHIELD | button | no | yes | 72x28 | data-section=shield |
| 8 | `button|GAMES` | button | GAMES | button | no | yes | 71x28 | data-section=games |
| 9 | `button|SETTINGS` | button | SETTINGS | button | no | yes | 88x28 | data-section=settings |
| 10 | `a#constellation-preview|NEW CIPHER UI` | a | NEW CIPHER UI | a#constellation-preview | no | yes | 105x34 | id=constellation-preview href=/constellation/index.html title=GLM Glacial Constellation interface - li... |
| 11 | `button#mic[type=button]|◍` | button[button] | ◍ | button#mic | no | yes | 42x42 | type=button id=mic title=Push to talk aria-label=Push to talk aria-pressed=false |
| 12 | `input#input[name=message]|` | input |  | input#input | no | yes | 314x42 | id=input name=message autocomplete=off placeholder=Say something to Cipher… aria-label=Message Cipher |
| 13 | `button#thinking-mode[type=button]|Instant` | button[button] | Instant | button#thinking-mode | yes | yes | 59x29 | type=button id=thinking-mode disabled= aria-pressed=false title=Thinking requires a qualified engine upd... |
| 14 | `button#thinktoggle[type=button]|◉ thinking` | button[button] | ◉ thinking | button#thinktoggle | no | yes | 78x30 | type=button id=thinktoggle aria-pressed=true aria-label=Hide Thinking trace title=Show or hide the Thinking trace: model-p... |
| 15 | `button#send[type=submit]|Send` | button[submit] | Send | button#send | no | yes | 82x38 | type=submit id=send aria-label=Send |
| 16 | `button|Ask what I can do` | button | Ask what I can do | nav#quick | no | yes | 129x27 | data-quick=what can you do |
| 17 | `button|Laptop state` | button | Laptop state | nav#quick | no | yes | 99x27 | data-quick=what's my laptop state |
| 18 | `button|Project status` | button | Project status | nav#quick | no | yes | 106x27 | data-quick=check this repository data-send=1 |
| 19 | `button|Projects found` | button | Projects found | nav#quick | no | yes | 111x27 | data-quick=what projects did you find data-send=1 |
| 20 | `button|Assessment` | button | Assessment | nav#quick | no | yes | 94x27 | data-quick=what have you learned about how I work? data-send=1 |
| 21 | `button|Model setup` | button | Model setup | nav#quick | no | yes | 99x27 | data-quick=which model should I use? data-send=1 |
| 22 | `button|What did you notice?` | button | What did you notice? | nav#quick | no | yes | 150x27 | data-quick=what did you notice that I probably don'... data-send=1 |
| 23 | `button|Sandbox self-test` | button | Sandbox self-test | nav#quick | no | yes | 127x27 | data-quick=run the sandbox self-test data-send=1 |
| 24 | `button|Tablet` | button | Tablet | nav#quick | no | yes | 62x27 | data-quick=tablet status |
| 25 | `button|Note something` | button | Note something | nav#quick | no | yes | 120x27 | data-quick=note  |
| 26 | `button#speakstop[type=button]|◼ Stop` | button[button] | ◼ Stop | button#speakstop | no | no | 0x0 | id=speakstop type=button title=Interrupt speech aria-label=Stop speaking hidden= |
| 27 | `button#mute[type=button]|◈ Voice` | button[button] | ◈ Voice | button#mute | no | yes | 77x30 | id=mute type=button title=Mute Cipher's voice aria-label=Mute voice |
| 28 | `select#vision-mode|Off On demand Active` | select | Off On demand Active | select#vision-mode | no | yes | 81x17 | id=vision-mode aria-label=Vision mode |
| 29 | `button#camera[type=button]|◉ Off` | button[button] | ◉ Off | button#camera | no | yes | 64x30 | id=camera type=button title=Camera (off) aria-label=Camera data-on=0 |
| 30 | `button|Workbench` | button | Workbench | nav#surfaces | no | yes | 94x29 | data-surface=workbench |
| 31 | `button|Projects` | button | Projects | nav#surfaces | no | yes | 75x29 | data-surface=projects |
| 32 | `button|Suggestions` | button | Suggestions | nav#surfaces | no | yes | 100x29 | data-surface=suggestions |
| 33 | `button|Assessment#2` | button | Assessment | nav#surfaces | no | yes | 96x29 | data-surface=assessment |
| 34 | `button|Model` | button | Model | nav#surfaces | no | yes | 65x29 | data-surface=model |
| 35 | `button|Cyber SOP` | button | Cyber SOP | nav#surfaces | no | yes | 90x29 | data-surface=cyber |
| 36 | `button#letter-surface|Letter` | button | Letter | button#letter-surface | no | no | 0x0 | data-surface=letter id=letter-surface hidden= |
| 37 | `button|Journal` | button | Journal | nav#surfaces | no | yes | 71x29 | data-surface=journal |
| 38 | `button|Scratchpad` | button | Scratchpad | nav#surfaces | no | yes | 94x29 | data-surface=scratchpad |
| 39 | `button|Memories` | button | Memories | nav#surfaces | no | yes | 86x29 | data-surface=memories |
| 40 | `button|Tasks` | button | Tasks | nav#surfaces | no | yes | 59x29 | data-surface=tasks |
| 41 | `input#commission-roots|` | input |  | input#commission-roots | no | no | 0x0 | id=commission-roots placeholder=D:\Projects; C:\Dev autocomplete=off |
| 42 | `button#commission-recommended|Recommended setup` | button | Recommended setup | button#commission-recommended | no | no | 0x0 | id=commission-recommended |
| 43 | `button#commission-customize|Customize` | button | Customize | button#commission-customize | no | no | 0x0 | id=commission-customize |
| 44 | `button#commission-start|Start with these roots` | button | Start with these roots | button#commission-start | no | no | 0x0 | id=commission-start hidden= |
| 45 | `button#commission-later|Not now` | button | Not now | button#commission-later | no | no | 0x0 | id=commission-later |
| 46 | `button#deck-close|×` | button | × | button#deck-close | no | no | 0x0 | id=deck-close aria-label=Close |
| 47 | `button|HOME#2` | button | HOME | nav#deck-tabs | no | no | 0x0 | data-tab=home |
| 48 | `button|BODY#2` | button | BODY | nav#deck-tabs | no | no | 0x0 | data-tab=body |
| 49 | `button|MIND#2` | button | MIND | nav#deck-tabs | no | no | 0x0 | data-tab=mind |
| 50 | `button|HANDS#2` | button | HANDS | nav#deck-tabs | no | no | 0x0 | data-tab=hands |
| 51 | `button|MISSIONS#2` | button | MISSIONS | nav#deck-tabs | no | no | 0x0 | data-tab=missions |
| 52 | `button|MEMORY#2` | button | MEMORY | nav#deck-tabs | no | no | 0x0 | data-tab=memory |
| 53 | `button|SHIELD#2` | button | SHIELD | nav#deck-tabs | no | no | 0x0 | data-tab=shield |
| 54 | `button|GAMES#2` | button | GAMES | nav#deck-tabs | no | no | 0x0 | data-tab=games |
| 55 | `button|SETTINGS#2` | button | SETTINGS | nav#deck-tabs | no | no | 0x0 | data-tab=settings |
| 56 | `button#panel-close|×` | button | × | button#panel-close | no | no | 0x0 | id=panel-close aria-label=Close |
| 57 | `textarea#context-preview|` | textarea |  | textarea#context-preview | no | no | 0x0 | id=context-preview aria-label=Incoming material readonly= |
| 58 | `button#context-add|Add to draft` | button | Add to draft | button#context-add | no | no | 0x0 | id=context-add |
| 59 | `button#context-discard|Discard` | button | Discard | button#context-discard | no | no | 0x0 | id=context-discard |
| 60 | `div#deck-body|loading…` | div | loading… | div#deck-body | no | yes | 1201x68 | id=deck-body data-section= |
| 61 | `div#deck-body|Is Cipher okay? Presenceresting Engineof` | div | Is Cipher okay? Presenceresting Engineoffline Microphonemute... | div#deck-body | no | yes | 1201x581 | id=deck-body data-section=home |
| 62 | `summary|Repository snapshots` | summary | Repository snapshots | section | no | yes | 566x23 |  |
| 63 | `button|What can you do right now?` | button | What can you do right now? | div#deck-body | no | yes | 180x32 | data-ask=what can you do right now |
| 64 | `button|What is my laptop doing?` | button | What is my laptop doing? | div#deck-body | no | yes | 166x32 | data-ask=what is my laptop doing |
| 65 | `button|Which model are you using?` | button | Which model are you using? | div#deck-body | no | yes | 180x32 | data-ask=which model are you using |
| 66 | `button|What is using the GPU?` | button | What is using the GPU? | div#deck-body | no | yes | 154x32 | data-ask=what is using the GPU |
| 67 | `button|Is the disk almost full?` | button | Is the disk almost full? | div#deck-body | no | yes | 147x32 | data-ask=is the disk almost full |
| 68 | `button|What permissions do you have?` | button | What permissions do you have? | div#deck-body | no | yes | 198x32 | data-ask=what permissions do you have |
| 69 | `div#deck-body|Active cognition Modelnot loaded Runtime` | div | Active cognition Modelnot loaded Runtimecovert-engine Provid... | div#deck-body | no | yes | 1201x581 | id=deck-body data-section=mind |
| 70 | `div#deck-body|Local helpers Each helper is a fresh adv` | div | Local helpers Each helper is a fresh advisory turn using Cip... | div#deck-body | no | yes | 1201x581 | id=deck-body data-section=missions |
| 71 | `select[name=role]|Local Project PlannerLocal Engineering R` | select | Local Project PlannerLocal Engineering ReviewerLocal Debug A... | form | no | yes | 553x38 | name=role |
| 72 | `select[name=routing]|Cipher — the resident model (default)Bes` | select | Cipher — the resident model (default)Best seat for everyday ... | form | no | yes | 553x38 | name=routing data-local-helper-routing= |
| 73 | `input[name=objective]|` | input |  | form | no | yes | 553x44 | name=objective maxlength=4000 required= placeholder=Review these supplied test results for t... |
| 74 | `textarea[name=context]|` | textarea |  | form | no | yes | 553x110 | name=context maxlength=20000 rows=5 placeholder=Paste only the excerpts or observations ... |
| 75 | `input[name=project_root]|` | input |  | form | no | yes | 553x74 | name=project_root maxlength=1000 placeholder=Exact registered project path, for examp... |
| 76 | `textarea[name=evidence_paths]|` | textarea |  | form | no | yes | 553x74 | name=evidence_paths rows=3 placeholder=README.md
src/module.mjs |
| 77 | `textarea[name=acceptance_criteria]|` | textarea |  | form | no | yes | 553x74 | name=acceptance_criteria rows=3 required= placeholder=One check per line |
| 78 | `textarea[name=constraints]|` | textarea |  | form | no | yes | 553x56 | name=constraints rows=2 placeholder=One constraint per line (optional) |
| 79 | `input[name=approved][type=checkbox]|` | input[checkbox] |  | form | no | yes | 13x13 | type=checkbox name=approved required= |
| 80 | `button[type=submit]|Ask local helper` | button[submit] | Ask local helper | form | no | yes | 104x35 | type=submit data-local-helper-submit= |
| 81 | `div#deck-body|Namespaces No memories yet. Helix sideca` | div | Namespaces No memories yet. Helix sidecar ModeSIDECAR_MIRROR... | div#deck-body | no | yes | 1201x409 | id=deck-body data-section=memory |
| 82 | `div#deck-body|Refresh hardware readings Sampled 4:56:4` | div | Refresh hardware readings Sampled 4:56:48 PM Thermals & cool... | div#deck-body | no | yes | 1201x581 | id=deck-body data-section=shield |
| 83 | `button|Refresh hardware readings` | button | Refresh hardware readings | div#deck-body | no | yes | 171x32 | data-body-refresh= |
| 84 | `div#deck-body|Companion mode — PLANNED Not built. The ` | div | Companion mode — PLANNED Not built. The research concluded t... | div#deck-body | no | yes | 1201x212 | id=deck-body data-section=games |
| 85 | `div#deck-body|Operating profile Choose Cipher's emphas` | div | Operating profile Choose Cipher's emphasis. Both profiles sh... | div#deck-body | no | yes | 1201x581 | id=deck-body data-section=settings |
| 86 | `button|Personal Assistant` | button | Personal Assistant | div#deck-body | no | yes | 125x32 | data-operating-profile=personal aria-pressed=false |
| 87 | `button|Developer` | button | Developer | div#deck-body | no | yes | 84x32 | data-operating-profile=developer aria-pressed=true |
| 88 | `button|Workstation setup` | button | Workstation setup | div#deck-body | no | yes | 127x32 | data-discovery-open= |
| 89 | `button|View workstation resources` | button | View workstation resources | div#deck-body | no | yes | 174x32 | data-section-open=body |
| 90 | `button|Start droid` | button | Start droid | div#deck-body | no | yes | 86x32 | data-droid=start |
| 91 | `button|Stop droid` | button | Stop droid | div#deck-body | no | yes | 86x32 | data-droid=stop |

Views reached by navigation, with the visible element count recorded per view:

- initial -> `/index.html`, 38 visible elements recorded
- nav:HOME home -> `/index.html`, 49 visible elements recorded
- nav:Letter letter-surface -> `/index.html`, 57 visible elements recorded
- nav:HOME home -> `/index.html`, 50 visible elements recorded
- nav:BODY body -> `/index.html`, 50 visible elements recorded
- nav:MIND mind -> `/index.html`, 50 visible elements recorded
- nav:HANDS hands -> `/index.html`, 57 visible elements recorded
- nav:MISSIONS missions -> `/index.html`, 60 visible elements recorded
- nav:MEMORY memory -> `/index.html`, 50 visible elements recorded
- nav:SHIELD shield -> `/index.html`, 51 visible elements recorded
- nav:GAMES games -> `/index.html`, 50 visible elements recorded
- nav:SETTINGS settings -> `/index.html`, 56 visible elements recorded

## desktop-chat - `/desktop/index.html`

Cipher desktop app - 01 CHAT (shipped). Title: CIPHER / FIELD UNIT. Ready state: complete. Iframes: 0.

Requests THIS surface made while it was open (unique): GET /api/chat/history, GET /api/engine, GET /api/events, GET /api/session, GET /api/turn, GET /assets/icon-256.png, GET /desktop/app.js, GET /desktop/design-chat-ui.css, GET /desktop/design-instrument-chat.css, GET /desktop/design-instrument.css, GET /desktop/index.html

Responses of 400 or worse while this surface was open: none

Navigation controls: 3 candidates, 1 activated, 0 invoked through the product own handler while an overlay was closed, 0 vetoed as destructive-shaped.

Click errors: "02WORK" -> page.click: Timeout 4000ms exceeded.
Call log:
[2m  - waiting for locator('[dat...; "03CLOUD" -> page.click: Timeout 4000ms exceeded.
Call log:
[2m  - waiting for locator('[dat...

| # | Element | Kind | Text | Container | Disabled | Visible initially | Size | Attributes |
|---|---|---|---|---|---|---|---|---|
| 1 | `a|01CHAT` | a | 01CHAT | nav | no | yes | 60x20 | href=/desktop/index.html aria-current=page |
| 2 | `a|02WORK` | a | 02WORK | nav | no | yes | 60x20 | href=/desktop/work.html |
| 3 | `a|03CLOUD` | a | 03CLOUD | nav | no | yes | 66x20 | href=/desktop/cloud.html |
| 4 | `button#mode-instant[type=button]|INSTANT` | button[button] | INSTANT | button#mode-instant | no | yes | 59x18 | type=button id=mode-instant |
| 5 | `button#mode-thinking[type=button]|THINKING` | button[button] | THINKING | button#mode-thinking | no | yes | 65x18 | type=button id=mode-thinking |
| 6 | `button#new-thread[type=button]|NEW THREAD+` | button[button] | NEW THREAD+ | button#new-thread | no | yes | 188x32 | type=button id=new-thread |
| 7 | `textarea#message|` | textarea |  | textarea#message | no | yes | 679x26 | id=message rows=1 placeholder=Ask Cipher anything... spellcheck=false |
| 8 | `button#send[type=submit]|SEND` | button[submit] | SEND | button#send | no | yes | 47x29 | type=submit id=send |

Views reached by navigation, with the visible element count recorded per view:

- initial -> `/desktop/index.html`, 8 visible elements recorded
- nav:01CHAT -> `/desktop/index.html`, 8 visible elements recorded

## desktop-work - `/desktop/work.html`

Cipher desktop app - WORK (shipped). Title: CIPHER / WORK - COMMAND CENTRE. Ready state: complete. Iframes: 0.

Requests THIS surface made while it was open (unique): GET /api/capabilities, GET /api/chat/history, GET /api/delegation, GET /api/delegation/continuity, GET /api/engine, GET /api/events, GET /api/goals, GET /api/memory, GET /api/models, GET /api/pending, GET /api/plan/current, GET /api/session, GET /api/status, GET /api/turn, GET /api/workshop/processes, GET /api/workshop/project-status, GET /api/workshop/telemetry, GET /api/workstation/toolbus, GET /assets/icon-256.png, GET /desktop/app.js, GET /desktop/chip.js, GET /desktop/command-centre.js, GET /desktop/covert-panel.mjs, GET /desktop/design-chat-ui.css, GET /desktop/design-command-centre.css, GET /desktop/design-instrument-chat.css, GET /desktop/design-instrument.css, GET /desktop/design-work-ui.css, GET /desktop/index.html, GET /desktop/plan-ui.mjs, GET /desktop/work.html, GET /desktop/work.js

Responses of 400 or worse while this surface was open: none

Navigation controls: 26 candidates, 1 activated, 0 invoked through the product own handler while an overlay was closed, 4 vetoed as destructive-shaped.

Vetoed, never clicked: "MISSION+ READING /api/goals ACTIVITY- READING /api/events CU...", "CURRENT STEP- -STEPS ELAPSED- STOPS- cc-current-sect /api/go...", "OBJECTIVE READING ELAPSED- READING THE PLAN OF RECORD GOAL- ...", "08EGRESSREADING -PERSISTED DELEGATION TASKS ●READ-ONLY CONTI..."

Click errors: "02WORK" -> page.click: Timeout 4000ms exceeded.
Call log:
[2m  - waiting for locator('[dat...; "03CLOUD" -> page.click: Timeout 4000ms exceeded.
Call log:
[2m  - waiting for locator('[dat...; "READING /api/status home-out /api/status" -> page.click: Timeout 4000ms exceeded.
Call log:
[2m  - waiting for locator('[dat...; "READING READING /api/turn TURN STATE NOT..." -> page.click: Timeout 4000ms exceeded.
Call log:
[2m  - waiting for locator('[dat...; "ACTIVITY- READING /api/events cc-activit..." -> page.click: Timeout 4000ms exceeded.
Call log:
[2m  - waiting for locator('[dat...; "AUTHORITY- WAITING- ASKED- cc-authority ..." -> page.click: Timeout 4000ms exceeded.
Call log:
[2m  - waiting for locator('[dat...; "READING /api/plan/current cc-gates /api/..." -> page.click: Timeout 4000ms exceeded.
Call log:
[2m  - waiting for locator('[dat...; "THINKING AND EXECUTION READING ALLTOOLGA..." -> page.click: Timeout 4000ms exceeded.
Call log:
[2m  - waiting for locator('[dat...; "01ENGINE PULSEREADING -ENGINE STATE -BUI..." -> page.click: Timeout 4000ms exceeded.
Call log:
[2m  - waiting for locator('[dat...; "02MODEL IDENTITYREADING MODEL- READING /..." -> page.click: Timeout 4000ms exceeded.
Call log:
[2m  - waiting for locator('[dat...; "03LIVE METRICSREADING CPU LOAD- RAM USED..." -> page.click: Timeout 4000ms exceeded.
Call log:
[2m  - waiting for locator('[dat...; "04APPROVALREADING READING /api/pending -..." -> page.click: Timeout 4000ms exceeded.
Call log:
[2m  - waiting for locator('[dat...; "05MEMORY SUBSTRATEREADING -LONG-TERM MEM..." -> page.click: Timeout 4000ms exceeded.
Call log:
[2m  - waiting for locator('[dat...

| # | Element | Kind | Text | Container | Disabled | Visible initially | Size | Attributes |
|---|---|---|---|---|---|---|---|---|
| 1 | `input#tab-run[name=cipher-work-state][type=radio]|` | input[radio] |  | input#tab-run | no | yes | 1x1 | type=radio name=cipher-work-state id=tab-run data-state=run checked= |
| 2 | `input#tab-res[name=cipher-work-state][type=radio]|` | input[radio] |  | input#tab-res | no | yes | 1x1 | type=radio name=cipher-work-state id=tab-res data-state=resources |
| 3 | `input#tab-record[name=cipher-work-state][type=radio]|` | input[radio] |  | input#tab-record | no | yes | 1x1 | type=radio name=cipher-work-state id=tab-record data-state=record |
| 4 | `a|01CHAT` | a | 01CHAT | nav | no | yes | 62x22 | href=/desktop/index.html |
| 5 | `a|02WORK` | a | 02WORK | nav | no | yes | 62x22 | href=/desktop/work.html aria-current=page |
| 6 | `a|03CLOUD` | a | 03CLOUD | nav | no | yes | 68x22 | href=/desktop/cloud.html |
| 7 | `span#home-out|READING /api/status` | span | READING /api/status | span#home-out | no | yes | 98x9 | id=home-out data-route=/api/status |
| 8 | `div#cc-status|READING READING /api/turn TURN STATE NOT` | div | READING READING /api/turn TURN STATE NOT READ | div#cc-status | no | yes | 1280x26 | id=cc-status data-route=/api/turn |
| 9 | `aside#cc-mission-rail|MISSION+ READING /api/goals ACTIVITY- RE` | aside | MISSION+ READING /api/goals ACTIVITY- READING /api/events CU... | aside#cc-mission-rail | no | yes | 212x584 | id=cc-mission-rail data-route=/api/goals aria-label=Missions |
| 10 | `div#cc-activity-sect|ACTIVITY- READING /api/events` | div | ACTIVITY- READING /api/events | div#cc-activity-sect | no | yes | 190x71 | id=cc-activity-sect data-route=/api/events |
| 11 | `div#cc-current-sect|CURRENT STEP- -STEPS ELAPSED- STOPS-` | div | CURRENT STEP- -STEPS ELAPSED- STOPS- | div#cc-current-sect | no | yes | 190x110 | id=cc-current-sect data-route=/api/goals |
| 12 | `div#cc-authority|AUTHORITY- WAITING- ASKED-` | div | AUTHORITY- WAITING- ASKED- | div#cc-authority | no | yes | 190x81 | id=cc-authority data-route=/api/pending |
| 13 | `div#cc-objective|OBJECTIVE READING ELAPSED- READING THE P` | div | OBJECTIVE READING ELAPSED- READING THE PLAN OF RECORD GOAL- ... | div#cc-objective | no | yes | 734x123 | id=cc-objective data-route=/api/plan/current |
| 14 | `button[type=button]|PAUSE` | button[button] | PAUSE | div#cc-objective | yes | yes | 42x18 | type=button disabled= title=No pause route is bound in this surface |
| 15 | `button[type=button]|STOP` | button[button] | STOP | div#cc-objective | yes | yes | 37x18 | type=button disabled= title=No stop control is bound in this surface |
| 16 | `div#cc-gates|READING /api/plan/current` | div | READING /api/plan/current | div#cc-gates | no | yes | 734x32 | id=cc-gates data-route=/api/plan/current aria-label=Gate ladder |
| 17 | `section#cc-timeline|THINKING AND EXECUTION READING ALLTOOLGA` | section | THINKING AND EXECUTION READING ALLTOOLGATE READING /api/even... | section#cc-timeline | no | yes | 734x358 | id=cc-timeline data-route=/api/events aria-label=Thinking and execution |
| 18 | `section#cc-engine-pulse|01ENGINE PULSEREADING -ENGINE STATE -BUI` | section | 01ENGINE PULSEREADING -ENGINE STATE -BUILD GATE | section#cc-engine-pulse | no | yes | 288x131 | id=cc-engine-pulse data-route=/api/engine |
| 19 | `section#cc-model-identity|02MODEL IDENTITYREADING MODEL- READING /` | section | 02MODEL IDENTITYREADING MODEL- READING /api/models ROSTER /a... | section#cc-model-identity | no | yes | 288x98 | id=cc-model-identity data-route=/api/models |
| 20 | `section#cc-live-metrics|03LIVE METRICSREADING CPU LOAD- RAM USED` | section | 03LIVE METRICSREADING CPU LOAD- RAM USED- DISK USED- NETWORK... | section#cc-live-metrics | no | yes | 288x146 | id=cc-live-metrics data-route=/api/workshop/telemetry |
| 21 | `section#cc-approval|04APPROVALREADING READING /api/pending -` | section | 04APPROVALREADING READING /api/pending - - OPEN IN RECORD | section#cc-approval | no | yes | 288x107 | id=cc-approval data-route=/api/pending |
| 22 | `section#cc-memory|05MEMORY SUBSTRATEREADING -LONG-TERM MEM` | section | 05MEMORY SUBSTRATEREADING -LONG-TERM MEMORY NODES | section#cc-memory | no | yes | 288x99 | id=cc-memory data-route=/api/memory |
| 23 | `button#cc-probe-now[type=button]|PROBE NOW` | button[button] | PROBE NOW | button#cc-probe-now | no | no | 0x0 | type=button id=cc-probe-now |
| 24 | `section#rc-engine|01ENGINEREADING -ENGINE STATEREADING UNA` | section | 01ENGINEREADING -ENGINE STATEREADING UNAVAILABLE-- SOURCE /a... | section#rc-engine | no | no | 0x0 | id=rc-engine data-route=/api/engine |
| 25 | `section#rc-roster|02MODEL ROSTERREADING -CONFIGURED TIERSR` | section | 02MODEL ROSTERREADING -CONFIGURED TIERSREADING SOURCE /api/m... | section#rc-roster | no | no | 0x0 | id=rc-roster data-route=/api/models |
| 26 | `section#rc-claw|03CIPHER CLAWREADING -BROKER AVAILABILIT` | section | 03CIPHER CLAWREADING -BROKER AVAILABILITYREADING SOURCE /api... | section#rc-claw | no | no | 0x0 | id=rc-claw data-route=/api/delegation |
| 27 | `section#rc-host|04HOSTREADING -TELEMETRY SAMPLEREADING S` | section | 04HOSTREADING -TELEMETRY SAMPLEREADING SOURCE /api/workshop/... | section#rc-host | no | no | 0x0 | id=rc-host data-route=/api/workshop/telemetry |
| 28 | `section#rc-storage|05STORAGEREADING -COMMISSIONED PROJECTSR` | section | 05STORAGEREADING -COMMISSIONED PROJECTSREADING SOURCE /api/w... | section#rc-storage | no | no | 0x0 | id=rc-storage data-route=/api/workshop/project-status |
| 29 | `section#rc-memory|06MEMORY SUBSTRATEREADING -LONG-TERM MEM` | section | 06MEMORY SUBSTRATEREADING -LONG-TERM MEMORY NODESREADING SOU... | section#rc-memory | no | no | 0x0 | id=rc-memory data-route=/api/memory |
| 30 | `section#rc-processes|07PROCESS OWNERSREADING -TOP BY CPUREADI` | section | 07PROCESS OWNERSREADING -TOP BY CPUREADING SOURCE /api/works... | section#rc-processes | no | no | 0x0 | id=rc-processes data-route=/api/workshop/processes?limit=6 |
| 31 | `section#rc-egress|08EGRESSREADING -PERSISTED DELEGATION TA` | section | 08EGRESSREADING -PERSISTED DELEGATION TASKS ●READ-ONLY CONTI... | section#rc-egress | no | no | 0x0 | id=rc-egress data-route=/api/delegation/continuity |
| 32 | `section#rc-eventlog|09EVENT LOGREADING SOURCE /api/events - ` | section | 09EVENT LOGREADING SOURCE /api/events - THE LIVE STREAM, PLU... | section#rc-eventlog | no | no | 0x0 | id=rc-eventlog data-route=/api/events |
| 33 | `button#mode-instant[type=button]|INSTANT` | button[button] | INSTANT | button#mode-instant | no | yes | 59x18 | type=button id=mode-instant |
| 34 | `button#mode-thinking[type=button]|THINKING` | button[button] | THINKING | button#mode-thinking | no | yes | 65x18 | type=button id=mode-thinking |
| 35 | `button#new-thread[type=button]|NEW THREAD+` | button[button] | NEW THREAD+ | button#new-thread | no | yes | 188x32 | type=button id=new-thread |
| 36 | `textarea#message|` | textarea |  | textarea#message | no | yes | 679x26 | id=message rows=1 placeholder=Ask Cipher anything... spellcheck=false |
| 37 | `button#send[type=submit]|SEND` | button[submit] | SEND | button#send | no | yes | 47x29 | type=submit id=send |

Views reached by navigation, with the visible element count recorded per view:

- initial -> `/desktop/work.html`, 22 visible elements recorded
- nav:01CHAT -> `/desktop/index.html`, 8 visible elements recorded

## desktop-cloud - `/desktop/cloud.html`

Cipher desktop app - CLOUD (shipped). Title: CIPHER / FIELD UNIT - CLOUD. Ready state: complete. Iframes: 0.

Requests THIS surface made while it was open (unique): GET /api/chat/history, GET /api/cloud/state, GET /api/engine, GET /api/events, GET /api/session, GET /api/turn, GET /assets/icon-256.png, GET /desktop/app.js, GET /desktop/cloud.html, GET /desktop/cloud.js, GET /desktop/design-chat-ui.css, GET /desktop/design-cloud-ui.css, GET /desktop/design-instrument-chat.css, GET /desktop/design-instrument.css, GET /desktop/index.html

Responses of 400 or worse while this surface was open: none

Navigation controls: 3 candidates, 1 activated, 0 invoked through the product own handler while an overlay was closed, 0 vetoed as destructive-shaped.

Click errors: "02WORK" -> page.click: Timeout 4000ms exceeded.
Call log:
[2m  - waiting for locator('[dat...; "03CLOUD" -> page.click: Timeout 4000ms exceeded.
Call log:
[2m  - waiting for locator('[dat...

| # | Element | Kind | Text | Container | Disabled | Visible initially | Size | Attributes |
|---|---|---|---|---|---|---|---|---|
| 1 | `a|01CHAT` | a | 01CHAT | nav | no | yes | 64x20 | href=/desktop/index.html |
| 2 | `a|02WORK` | a | 02WORK | nav | no | yes | 64x20 | href=/desktop/work.html |
| 3 | `a|03CLOUD` | a | 03CLOUD | nav | no | yes | 70x20 | href=/desktop/cloud.html aria-current=page |
| 4 | `button[type=button]|minimax-m3.1-flashCLOUD TIER REMOTEHOSTE` | button[button] | minimax-m3.1-flashCLOUD TIER REMOTEHOSTED ID UNVERIFIED CLOU... | div#tier-list | no | yes | 161x73 | type=button aria-pressed=false |
| 5 | `button[type=button]|kimi-k3.1-proCLOUD TIER REMOTEHOSTED ID ` | button[button] | kimi-k3.1-proCLOUD TIER REMOTEHOSTED ID UNVERIFIED CLOUD_TIE... | div#tier-list | no | yes | 161x73 | type=button aria-pressed=false |
| 6 | `textarea#objective|` | textarea |  | textarea#objective | no | yes | 249x115 | id=objective rows=5 placeholder=Give the cloud tier a bounded objective.... |
| 7 | `textarea#acceptance|` | textarea |  | textarea#acceptance | no | yes | 249x59 | id=acceptance rows=2 placeholder=optional - what a good result must conta... |
| 8 | `select#model-select|minimax-m3.1-flashkimi-k3.1-pro` | select | minimax-m3.1-flashkimi-k3.1-pro | select#model-select | no | yes | 249x37 | id=model-select |
| 9 | `button#run[type=button]|RUN MISSION` | button[button] | RUN MISSION | button#run | no | yes | 94x29 | type=button id=run |
| 10 | `button#mode-instant[type=button]|INSTANT` | button[button] | INSTANT | button#mode-instant | no | yes | 59x18 | type=button id=mode-instant |
| 11 | `button#mode-thinking[type=button]|THINKING` | button[button] | THINKING | button#mode-thinking | no | yes | 65x18 | type=button id=mode-thinking |
| 12 | `button#new-thread[type=button]|NEW THREAD+` | button[button] | NEW THREAD+ | button#new-thread | no | yes | 188x32 | type=button id=new-thread |
| 13 | `textarea#message|` | textarea |  | textarea#message | no | yes | 679x26 | id=message rows=1 placeholder=Ask Cipher anything... spellcheck=false |
| 14 | `button#send[type=submit]|SEND` | button[submit] | SEND | button#send | no | yes | 47x29 | type=submit id=send |

Views reached by navigation, with the visible element count recorded per view:

- initial -> `/desktop/cloud.html`, 9 visible elements recorded
- nav:01CHAT -> `/desktop/index.html`, 8 visible elements recorded

## constellation - `/constellation/index.html`

experiment surface. Title: Cipher · Cipher. Ready state: complete. Iframes: 0.

Requests THIS surface made while it was open (unique): GET /api/capabilities, GET /api/chat/history, GET /api/delegation/list, GET /api/device, GET /api/engine, GET /api/events, GET /api/memory, GET /api/mesh/state, GET /api/pending, GET /api/session, GET /api/status, GET /api/tasks, GET /api/thinking, GET /assets/icon-256.png, GET /constellation/cipher-chat.css, GET /constellation/cipher-chat.js, GET /constellation/cipher-models.js, GET /constellation/cipher-panel.css, GET /constellation/cipher-pending.js, GET /constellation/cipher-resources.js, GET /constellation/cipher-shell.js, GET /constellation/cipher-theme.css, GET /constellation/http-client.js, GET /constellation/index.html, GET /constellation/orb-lab.js

Responses of 400 or worse while this surface was open: none

Navigation controls: 8 candidates, 8 activated, 0 invoked through the product own handler while an overlay was closed, 0 vetoed as destructive-shaped.

| # | Element | Kind | Text | Container | Disabled | Visible initially | Size | Attributes |
|---|---|---|---|---|---|---|---|---|
| 1 | `button#mode-chat|CHAT` | button | CHAT | button#mode-chat | no | yes | 59x25 | id=mode-chat data-set-mode=chat aria-pressed=true |
| 2 | `button#mode-work|WORK` | button | WORK | button#mode-work | no | yes | 59x25 | id=mode-work data-set-mode=work aria-pressed=false |
| 3 | `a|CLASSIC CIPHER` | a | CLASSIC CIPHER | header | no | yes | 105x30 | href=/ title=Return to original full Cipher controls |
| 4 | `button#palette-trigger[type=button]|JUMP TO SYSTEMCtrl K` | button[button] | JUMP TO SYSTEMCtrl K | button#palette-trigger | no | yes | 158x34 | type=button id=palette-trigger aria-label=Open command palette (Ctrl K) |
| 5 | `button|` | button |  | nav | no | yes | 42x42 | data-view-target=chat data-shortcut=1 title=Chat — conversation aria-label=Chat — conversation aria-current=page |
| 6 | `button|#2` | button |  | nav | no | yes | 42x42 | data-view-target=work data-shortcut=2 title=Work — orbital core aria-label=Work — orbital core |
| 7 | `button|#3` | button |  | nav | no | yes | 42x42 | data-view-target=memory data-shortcut=3 title=Memory Constellation aria-label=Memory Constellation |
| 8 | `button|#4` | button |  | nav | no | yes | 42x42 | data-view-target=agents data-shortcut=4 title=Sub-agents aria-label=Sub-agents |
| 9 | `button|#5` | button |  | nav | no | yes | 42x42 | data-view-target=tools data-shortcut=5 title=Tools and plugins aria-label=Tools and plugins |
| 10 | `button|#6` | button |  | nav | no | yes | 42x42 | data-view-target=models data-shortcut=6 title=Model scope aria-label=Model scope |
| 11 | `button|#7` | button |  | nav | no | yes | 42x42 | data-view-target=flows data-shortcut=7 title=Workflows aria-label=Workflows |
| 12 | `button|#8` | button |  | nav | no | yes | 42x42 | data-view-target=security data-shortcut=8 title=Authority and security aria-label=Authority and security |
| 13 | `button#thinking-toggle[type=button]|THINKING OFF` | button[button] | THINKING OFF | button#thinking-toggle | yes | yes | 94x28 | type=button id=thinking-toggle disabled= aria-pressed=false title=Model does not currently advertise think... |
| 14 | `button#model-picker-toggle[type=button]|MODEL gemma-4-E4B-it-ultra-unc...` | button[button] | MODEL gemma-4-E4B-it-ultra-uncensored-heretic-Q4▾ | button#model-picker-toggle | no | yes | 339x28 | type=button id=model-picker-toggle aria-haspopup=dialog aria-expanded=false aria-controls=model-picker title=Choose which brain answers |
| 15 | `button#model-picker-close[type=button]|✕` | button[button] | ✕ | button#model-picker-close | no | no | 0x0 | type=button id=model-picker-close aria-label=Close the model roster |
| 16 | `summary|MODELS CONSIDERED AND NOT OFFERED` | summary | MODELS CONSIDERED AND NOT OFFERED | details#model-considered-wrap | no | no | 0x0 |  |
| 17 | `button#scroll-chip[type=button]|↓ JUMP TO LATEST` | button[button] | ↓ JUMP TO LATEST | button#scroll-chip | no | no | 0x0 | type=button id=scroll-chip hidden= |
| 18 | `textarea#composer-input|` | textarea |  | textarea#composer-input | no | yes | 858x58 | id=composer-input rows=1 placeholder=Message Cipher — Enter to send, Shift+En... aria-label=Message Cipher |
| 19 | `button#attach-btn[type=button]|` | button[button] |  | button#attach-btn | no | yes | 34x34 | type=button id=attach-btn title=Attach an approved local text file to th... aria-label=Attach local text file to draft |
| 20 | `button#stop-btn[type=button]|STOP` | button[button] | STOP | button#stop-btn | yes | yes | 79x32 | type=button id=stop-btn title=Stop the current reply aria-label=Stop the current reply disabled= |
| 21 | `button#send-btn[type=button]|SEND` | button[button] | SEND | button#send-btn | yes | yes | 87x32 | type=button id=send-btn title=Send message aria-label=Send message disabled= |
| 22 | `button|CANCEL` | button | CANCEL | section | no | no | 0x0 |  |
| 23 | `button|ADD TO DRAFT` | button | ADD TO DRAFT | section | no | no | 0x0 |  |
| 24 | `button#run-workflow[type=button]|REFRESH LIVE TASKS` | button[button] | REFRESH LIVE TASKS | button#run-workflow | no | no | 0x0 | type=button id=run-workflow |
| 25 | `a|OPEN APPROVED WORK CONTROLS` | a | OPEN APPROVED WORK CONTROLS | section#work-block | no | no | 0x0 | href=/ title=Advanced governed actions remain in the ... |
| 26 | `button#perm-deny[type=button]|DENY` | button[button] | DENY | button#perm-deny | no | no | 0x0 | id=perm-deny type=button hidden= |
| 27 | `button#perm-approve[type=button]|APPROVE` | button[button] | APPROVE | button#perm-approve | no | no | 0x0 | id=perm-approve type=button hidden= |
| 28 | `button[type=button]|01Conversation` | button[button] | 01Conversation | div#routes-nodes | no | yes | 107x18 | type=button aria-pressed=true title=Inspect Conversation |
| 29 | `button[type=button]|02Context` | button[button] | 02Context | div#routes-nodes | no | yes | 81x18 | type=button aria-pressed=false title=Inspect Context |
| 30 | `button[type=button]|03Memory read` | button[button] | 03Memory read | div#routes-nodes | no | yes | 102x18 | type=button aria-pressed=false title=Inspect Memory read |
| 31 | `button[type=button]|04Identity` | button[button] | 04Identity | div#routes-nodes | no | yes | 86x18 | type=button aria-pressed=false title=Inspect Identity |
| 32 | `button[type=button]|05Reasoning` | button[button] | 05Reasoning | div#routes-nodes | no | yes | 91x18 | type=button aria-pressed=false title=Inspect Reasoning |
| 33 | `button[type=button]|06Voice ·` | button[button] | 06Voice · | div#routes-nodes | no | yes | 81x18 | type=button aria-pressed=false title=Voice — not integrated in this lab |
| 34 | `button[type=button]|07Activity` | button[button] | 07Activity | div#routes-nodes | no | yes | 86x18 | type=button aria-pressed=false title=Inspect Activity |
| 35 | `button#open-lens[type=button]|✦ OPEN MEMORY actual local records` | button[button] | ✦ OPEN MEMORY actual local records | button#open-lens | no | yes | 257x34 | type=button id=open-lens |
| 36 | `button#close-lens[type=button]|` | button[button] |  | button#close-lens | no | no | 0x0 | type=button id=close-lens title=Close lens (Esc) aria-label=Close memory lens |
| 37 | `button[type=button]|ALL MEMORY` | button[button] | ALL MEMORY | div#lens-stage | no | no | 0x0 | type=button data-lens-filter=all |
| 38 | `button[type=button]|PROJECT RECORDS` | button[button] | PROJECT RECORDS | div#lens-stage | no | no | 0x0 | type=button data-lens-filter=project |
| 39 | `button#lens-zoom-in[type=button]|＋` | button[button] | ＋ | button#lens-zoom-in | no | no | 0x0 | type=button id=lens-zoom-in title=Zoom in |
| 40 | `button#lens-zoom-out[type=button]|−` | button[button] | − | button#lens-zoom-out | no | no | 0x0 | type=button id=lens-zoom-out title=Zoom out |
| 41 | `button#lens-zoom-reset[type=button]|⌂` | button[button] | ⌂ | button#lens-zoom-reset | no | no | 0x0 | type=button id=lens-zoom-reset title=Reset view |
| 42 | `input[type=file]|` | input[file] |  |  | no | no | 0x0 | type=file accept=.txt,.md,.json,.csv,.log,.js,.ts,.tsx,.j... hidden= aria-label=Select local text file |
| 43 | `input[type=search]|` | input[search] |  |  | no | no | 0x0 | type=search placeholder=Search systems and actions… aria-label=Search system commands |
| 44 | `button[type=button]|01Project scan` | button[button] | 01Project scan | div#routes-nodes | no | yes | 107x18 | type=button aria-pressed=true title=Inspect Project scan |
| 45 | `button[type=button]|02File tools` | button[button] | 02File tools | div#routes-nodes | no | yes | 97x18 | type=button aria-pressed=false title=Inspect File tools |
| 46 | `button[type=button]|03Git source ·` | button[button] | 03Git source · | div#routes-nodes | no | yes | 107x18 | type=button aria-pressed=false title=Git source — write path needs operator a... |
| 47 | `button[type=button]|04Build & test` | button[button] | 04Build & test | div#routes-nodes | no | yes | 107x18 | type=button aria-pressed=false title=Inspect Build & test |
| 48 | `button[type=button]|05Debugging` | button[button] | 05Debugging | div#routes-nodes | no | yes | 91x18 | type=button aria-pressed=false title=Inspect Debugging |
| 49 | `button[type=button]|06Sub-agents` | button[button] | 06Sub-agents | div#routes-nodes | no | yes | 97x18 | type=button aria-pressed=false title=Inspect Sub-agents |
| 50 | `button[type=button]|07Evidence` | button[button] | 07Evidence | div#routes-nodes | no | yes | 86x18 | type=button aria-pressed=false title=Inspect Evidence |
| 51 | `button[type=button]|01Projects` | button[button] | 01Projects | div#routes-nodes | no | no | 86x18 | type=button aria-pressed=true title=Inspect Projects |
| 52 | `button[type=button]|02Conversations` | button[button] | 02Conversations | div#routes-nodes | no | no | 113x18 | type=button aria-pressed=false title=Inspect Conversations |
| 53 | `button[type=button]|03Decisions` | button[button] | 03Decisions | div#routes-nodes | no | no | 91x18 | type=button aria-pressed=false title=Inspect Decisions |
| 54 | `button[type=button]|04Concepts` | button[button] | 04Concepts | div#routes-nodes | no | no | 86x18 | type=button aria-pressed=false title=Inspect Concepts |
| 55 | `button[type=button]|05Learnings` | button[button] | 05Learnings | div#routes-nodes | no | no | 91x18 | type=button aria-pressed=false title=Inspect Learnings |
| 56 | `button[type=button]|06People` | button[button] | 06People | div#routes-nodes | no | no | 75x18 | type=button aria-pressed=false title=Inspect People |
| 57 | `button[type=button]|07Goals` | button[button] | 07Goals | div#routes-nodes | no | no | 70x18 | type=button aria-pressed=false title=Inspect Goals |
| 58 | `g|CIPHER` | g | CIPHER | g#constellation-nodes | no | yes | 47x57 | transform=translate(320 250) tabindex=0 role=button aria-label=Inspect CIPHER data-id=root |
| 59 | `button[type=button]|01Planner` | button[button] | 01Planner | div#routes-nodes | no | no | 81x18 | type=button aria-pressed=true title=Inspect Planner |
| 60 | `button[type=button]|02Coder` | button[button] | 02Coder | div#routes-nodes | no | no | 70x18 | type=button aria-pressed=false title=Inspect Coder |
| 61 | `button[type=button]|03Reviewer` | button[button] | 03Reviewer | div#routes-nodes | no | no | 86x18 | type=button aria-pressed=false title=Inspect Reviewer |
| 62 | `button[type=button]|04Debugger` | button[button] | 04Debugger | div#routes-nodes | no | no | 86x18 | type=button aria-pressed=false title=Inspect Debugger |
| 63 | `button[type=button]|05Verifier` | button[button] | 05Verifier | div#routes-nodes | no | no | 86x18 | type=button aria-pressed=false title=Inspect Verifier |
| 64 | `button[type=button]|06Resource gate` | button[button] | 06Resource gate | div#routes-nodes | no | no | 113x18 | type=button aria-pressed=false title=Inspect Resource gate |
| 65 | `button[type=button]|07Task ledger` | button[button] | 07Task ledger | div#routes-nodes | no | no | 102x18 | type=button aria-pressed=false title=Inspect Task ledger |
| 66 | `button[type=button]|01Filesystem` | button[button] | 01Filesystem | div#routes-nodes | no | no | 97x18 | type=button aria-pressed=true title=Inspect Filesystem |
| 67 | `button[type=button]|02Terminal` | button[button] | 02Terminal | div#routes-nodes | no | no | 86x18 | type=button aria-pressed=false title=Inspect Terminal |
| 68 | `button[type=button]|03Git` | button[button] | 03Git | div#routes-nodes | no | no | 59x18 | type=button aria-pressed=false title=Inspect Git |
| 69 | `button[type=button]|04Browser` | button[button] | 04Browser | div#routes-nodes | no | no | 81x18 | type=button aria-pressed=false title=Inspect Browser |
| 70 | `button[type=button]|05Documents` | button[button] | 05Documents | div#routes-nodes | no | no | 91x18 | type=button aria-pressed=false title=Inspect Documents |
| 71 | `button[type=button]|06Plugins` | button[button] | 06Plugins | div#routes-nodes | no | no | 81x18 | type=button aria-pressed=false title=Inspect Plugins |
| 72 | `button[type=button]|07Cyber SOP ·` | button[button] | 07Cyber SOP · | div#routes-nodes | no | no | 102x18 | type=button aria-pressed=false title=Cyber SOP — requires an authorized missi... |
| 73 | `button[type=button]|01Loaded model` | button[button] | 01Loaded model | div#routes-nodes | no | no | 107x18 | type=button aria-pressed=true title=Inspect Loaded model |
| 74 | `button[type=button]|03Sampling` | button[button] | 03Sampling | div#routes-nodes | no | no | 86x18 | type=button aria-pressed=false title=Inspect Sampling |
| 75 | `button[type=button]|04Reasoning` | button[button] | 04Reasoning | div#routes-nodes | no | no | 91x18 | type=button aria-pressed=false title=Inspect Reasoning |
| 76 | `button[type=button]|05Speed` | button[button] | 05Speed | div#routes-nodes | no | no | 70x18 | type=button aria-pressed=false title=Inspect Speed |
| 77 | `button[type=button]|06Memory` | button[button] | 06Memory | div#routes-nodes | no | no | 75x18 | type=button aria-pressed=false title=Inspect Memory |
| 78 | `button[type=button]|07Fallback` | button[button] | 07Fallback | div#routes-nodes | no | no | 86x18 | type=button aria-pressed=false title=Inspect Fallback |
| 79 | `button[type=button]|01Goal` | button[button] | 01Goal | div#routes-nodes | no | no | 64x18 | type=button aria-pressed=true title=Inspect Goal |
| 80 | `button[type=button]|02Plan` | button[button] | 02Plan | div#routes-nodes | no | no | 64x18 | type=button aria-pressed=false title=Inspect Plan |
| 81 | `button[type=button]|03Approval` | button[button] | 03Approval | div#routes-nodes | no | no | 86x18 | type=button aria-pressed=false title=Inspect Approval |
| 82 | `button[type=button]|04Execute` | button[button] | 04Execute | div#routes-nodes | no | no | 81x18 | type=button aria-pressed=false title=Inspect Execute |
| 83 | `button[type=button]|05Test` | button[button] | 05Test | div#routes-nodes | no | no | 64x18 | type=button aria-pressed=false title=Inspect Test |
| 84 | `button[type=button]|06Checkpoint` | button[button] | 06Checkpoint | div#routes-nodes | no | no | 97x18 | type=button aria-pressed=false title=Inspect Checkpoint |
| 85 | `button[type=button]|07Resume` | button[button] | 07Resume | div#routes-nodes | no | no | 75x18 | type=button aria-pressed=false title=Inspect Resume |
| 86 | `button[type=button]|01Identity` | button[button] | 01Identity | div#routes-nodes | no | no | 86x18 | type=button aria-pressed=true title=Inspect Identity |
| 87 | `button[type=button]|02Project owner` | button[button] | 02Project owner | div#routes-nodes | no | no | 113x18 | type=button aria-pressed=false title=Inspect Project owner |
| 88 | `button[type=button]|03Tool grant` | button[button] | 03Tool grant | div#routes-nodes | no | no | 97x18 | type=button aria-pressed=false title=Inspect Tool grant |
| 89 | `button[type=button]|04Resource lease` | button[button] | 04Resource lease | div#routes-nodes | no | no | 118x18 | type=button aria-pressed=false title=Inspect Resource lease |
| 90 | `button[type=button]|05Secrets` | button[button] | 05Secrets | div#routes-nodes | no | no | 81x18 | type=button aria-pressed=false title=Inspect Secrets |
| 91 | `button[type=button]|06Egress` | button[button] | 06Egress | div#routes-nodes | no | no | 75x18 | type=button aria-pressed=false title=Inspect Egress |
| 92 | `button[type=button]|07Audit` | button[button] | 07Audit | div#routes-nodes | no | no | 70x18 | type=button aria-pressed=false title=Inspect Audit |

Views reached by navigation, with the visible element count recorded per view:

- initial -> `/constellation/index.html`, 26 visible elements recorded
- nav: -> `/constellation/index.html`, 26 visible elements recorded
- nav: -> `/constellation/index.html`, 28 visible elements recorded
- nav: -> `/constellation/index.html`, 25 visible elements recorded
- nav: -> `/constellation/index.html`, 25 visible elements recorded
- nav: -> `/constellation/index.html`, 25 visible elements recorded
- nav: -> `/constellation/index.html`, 25 visible elements recorded
- nav: -> `/constellation/index.html`, 25 visible elements recorded
- nav: -> `/constellation/index.html`, 25 visible elements recorded

## circuit - `/circuit/index.html`

experiment surface. Title: CIPHER · PLUM CIRCUIT. Ready state: complete. Iframes: 0.

Requests THIS surface made while it was open (unique): GET /api/authority, GET /api/capabilities, GET /api/chat/history, GET /api/engine, GET /api/events, GET /api/evidence, GET /api/memory, GET /api/memory/helix, GET /api/status, GET /api/tasks, GET /api/workshop/manuals, GET /api/workshop/registry, GET /circuit/app.js, GET /circuit/index.html

Responses of 400 or worse while this surface was open: none

Navigation controls: 6 candidates, 6 activated, 0 invoked through the product own handler while an overlay was closed, 0 vetoed as destructive-shaped.

| # | Element | Kind | Text | Container | Disabled | Visible initially | Size | Attributes |
|---|---|---|---|---|---|---|---|---|
| 1 | `button|01SWITCHBOARD` | button | 01SWITCHBOARD | nav#tabs | no | yes | 105x24 | aria-selected=true |
| 2 | `button|02SCOPE` | button | 02SCOPE | nav#tabs | no | yes | 69x24 | aria-selected=false |
| 3 | `button|03GROUND` | button | 03GROUND | nav#tabs | no | yes | 75x24 | aria-selected=false |
| 4 | `button|04SCHEDULE` | button | 04SCHEDULE | nav#tabs | no | yes | 87x24 | aria-selected=false |
| 5 | `button|05CIRCUIT` | button | 05CIRCUIT | nav#tabs | no | yes | 81x24 | aria-selected=false |
| 6 | `button|06WINDING` | button | 06WINDING | nav#tabs | no | yes | 81x24 | aria-selected=false |
| 7 | `textarea#op-input|` | textarea |  | textarea#op-input | no | yes | 1324x45 | id=op-input rows=2 placeholder=ASK THE RESIDENT — OR DIRECT A TASK… |
| 8 | `button#op-send|SEND` | button | SEND | button#op-send | no | yes | 53x45 | id=op-send |

Views reached by navigation, with the visible element count recorded per view:

- initial -> `/circuit/index.html`, 8 visible elements recorded
- nav:01SWITCHBOARD -> `/circuit/index.html`, 8 visible elements recorded
- nav:02SCOPE -> `/circuit/index.html`, 8 visible elements recorded
- nav:03GROUND -> `/circuit/index.html`, 8 visible elements recorded
- nav:04SCHEDULE -> `/circuit/index.html`, 8 visible elements recorded
- nav:05CIRCUIT -> `/circuit/index.html`, 8 visible elements recorded
- nav:06WINDING -> `/circuit/index.html`, 8 visible elements recorded

## nextgen-chat - `/nextgen/chat-ui.html`

experiment surface. Title: Cipher · Chat — Surface A. Ready state: complete. Iframes: 0.

Requests THIS surface made while it was open (unique): GET /nextgen/chat-ui.html

Responses of 400 or worse while this surface was open: none

Navigation controls: 0 candidates, 0 activated, 0 invoked through the product own handler while an overlay was closed, 0 vetoed as destructive-shaped.

| # | Element | Kind | Text | Container | Disabled | Visible initially | Size | Attributes |
|---|---|---|---|---|---|---|---|---|
| 1 | `input#st-done[name=chatstate][type=radio]|` | input[radio] |  | input#st-done | no | yes | 1x1 | type=radio name=chatstate id=st-done checked= |
| 2 | `input#st-listen[name=chatstate][type=radio]|` | input[radio] |  | input#st-listen | no | yes | 1x1 | type=radio name=chatstate id=st-listen |
| 3 | `input#st-think[name=chatstate][type=radio]|` | input[radio] |  | input#st-think | no | yes | 1x1 | type=radio name=chatstate id=st-think |
| 4 | `input#st-speak[name=chatstate][type=radio]|` | input[radio] |  | input#st-speak | no | yes | 1x1 | type=radio name=chatstate id=st-speak |
| 5 | `input#st-done[name=chatstate][type=radio]|#2` | input[radio] |  | input#st-done | no | yes | 1x1 | type=radio name=chatstate id=st-done |
| 6 | `input#st-error[name=chatstate][type=radio]|` | input[radio] |  | input#st-error | no | yes | 1x1 | type=radio name=chatstate id=st-error |
| 7 | `button[type=button]|INSTANT` | button[button] | INSTANT | header | no | yes | 59x18 | type=button |
| 8 | `button[type=button]|THINKING` | button[button] | THINKING | header | no | yes | 65x18 | type=button |
| 9 | `button[type=button]|NEW THREAD+` | button[button] | NEW THREAD+ |  | no | yes | 187x34 | type=button |
| 10 | `a|Cutting cold start11 MESSAGES · 09:31` | a | Cutting cold start11 MESSAGES · 09:31 |  | no | yes | 184x43 | href=# aria-current=true |
| 11 | `a|Heartbeat & telemetry6 MESSAGES · 08:14` | a | Heartbeat & telemetry6 MESSAGES · 08:14 |  | no | yes | 184x43 | href=# |
| 12 | `a|Changelog 0.4.29 MESSAGES · 07:02` | a | Changelog 0.4.29 MESSAGES · 07:02 |  | no | yes | 184x43 | href=# |
| 13 | `a|Memory helix sync4 MESSAGES · 21:40` | a | Memory helix sync4 MESSAGES · 21:40 |  | no | yes | 184x43 | href=# |
| 14 | `a|Tablet tunnel pairing7 MESSAGES · 19:12` | a | Tablet tunnel pairing7 MESSAGES · 19:12 |  | no | yes | 184x43 | href=# |
| 15 | `a|Q4_K_M vs Q5_K_M12 MESSAGES · MON` | a | Q4_K_M vs Q5_K_M12 MESSAGES · MON |  | no | yes | 184x43 | href=# |
| 16 | `a|Godot export presets5 MESSAGES · SUN` | a | Godot export presets5 MESSAGES · SUN |  | no | yes | 184x43 | href=# |
| 17 | `button[type=button]|01Diagnose the cold-start regressionENGI` | button[button] | 01Diagnose the cold-start regressionENGINE · 4 FILES IN CONT... | section | no | no | 0x0 | type=button |
| 18 | `button[type=button]|02Draft the 0.4.2 changelogGIT · LAST 34` | button[button] | 02Draft the 0.4.2 changelogGIT · LAST 34 COMMITS | section | no | no | 0x0 | type=button |
| 19 | `button[type=button]|03What changed in the memory helix?MEMOR` | button[button] | 03What changed in the memory helix?MEMORY · 1,284 RECORDS | section | no | no | 0x0 | type=button |
| 20 | `button[type=button]|` | button[button] |  | section | no | no | 0x0 | type=button aria-label=Attach |
| 21 | `button[type=button]|#2` | button[button] |  | section | no | no | 0x0 | type=button aria-label=Push to talk |
| 22 | `button[type=button]|SEND` | button[button] | SEND | section | no | no | 0x0 | type=button |
| 23 | `button[type=button]|SEND#2` | button[button] | SEND | section | no | no | 0x0 | type=button |
| 24 | `button[type=button]|STOP` | button[button] | STOP | section | no | no | 0x0 | type=button |
| 25 | `button[type=button]|#3` | button[button] |  | section | no | no | 0x0 | type=button aria-label=Push to talk |
| 26 | `button[type=button]|SEND#3` | button[button] | SEND | section | yes | no | 0x0 | type=button aria-disabled=true |
| 27 | `button[type=button]|STOP#2` | button[button] | STOP | section | no | no | 0x0 | type=button |
| 28 | `button[type=button]|#4` | button[button] |  | section | no | no | 0x0 | type=button aria-label=Attach |
| 29 | `button[type=button]|#5` | button[button] |  | section | no | no | 0x0 | type=button aria-label=Push to talk |
| 30 | `button[type=button]|SEND#4` | button[button] | SEND | section | no | no | 0x0 | type=button |
| 31 | `button[type=button]|COPY` | button[button] | COPY | section | no | yes | 52x23 | type=button |
| 32 | `button[type=button]|BRANCH` | button[button] | BRANCH | section | no | yes | 62x23 | type=button |
| 33 | `button[type=button]|RETRY` | button[button] | RETRY | section | no | yes | 57x23 | type=button |
| 34 | `button[type=button]|SHOW THE FLAMEGRAPH →` | button[button] | SHOW THE FLAMEGRAPH → | section | no | yes | 129x25 | type=button |
| 35 | `button[type=button]|OPEN A WORK MISSION` | button[button] | OPEN A WORK MISSION | section | no | yes | 119x25 | type=button |
| 36 | `button[type=button]|PATCH BOOT.RS` | button[button] | PATCH BOOT.RS | section | no | yes | 88x25 | type=button |
| 37 | `button[type=button]|#6` | button[button] |  | section | no | yes | 28x28 | type=button aria-label=Attach |
| 38 | `button[type=button]|#7` | button[button] |  | section | no | yes | 28x28 | type=button aria-label=Push to talk |
| 39 | `button[type=button]|SEND#5` | button[button] | SEND | section | no | yes | 65x29 | type=button |
| 40 | `button[type=button]|RETRY PROBE` | button[button] | RETRY PROBE | section | no | no | 0x0 | type=button |
| 41 | `button[type=button]|ENGINE LOG` | button[button] | ENGINE LOG | section | no | no | 0x0 | type=button |
| 42 | `button[type=button]|OPEN RESOURCES` | button[button] | OPEN RESOURCES | section | no | no | 0x0 | type=button |
| 43 | `button[type=button]|RETRY#2` | button[button] | RETRY | section | no | no | 0x0 | type=button |
| 44 | `button[type=button]|SEND#6` | button[button] | SEND | section | yes | no | 0x0 | type=button aria-disabled=true |

Views reached by navigation, with the visible element count recorded per view:

- initial -> `/nextgen/chat-ui.html`, 25 visible elements recorded

## nextgen-companion - `/nextgen/companion-tablet.html`

experiment surface. Title: Cipher · Companion — Surface C. Ready state: complete. Iframes: 0.

Requests THIS surface made while it was open (unique): GET /nextgen/companion-tablet.html

Responses of 400 or worse while this surface was open: none

Navigation controls: 0 candidates, 0 activated, 0 invoked through the product own handler while an overlay was closed, 0 vetoed as destructive-shaped.

| # | Element | Kind | Text | Container | Disabled | Visible initially | Size | Attributes |
|---|---|---|---|---|---|---|---|---|
| 1 | `button[type=button]|FOCUS24:12 LEFT` | button[button] | FOCUS24:12 LEFT | section | no | yes | 113x33 | type=button |
| 2 | `button[type=button]|NOTE2 SAVED` | button[button] | NOTE2 SAVED | section | no | yes | 113x33 | type=button |
| 3 | `button[type=button]|CAPTUREQUICK` | button[button] | CAPTUREQUICK | section | no | yes | 113x33 | type=button |
| 4 | `button[type=button]|` | button[button] |  | section | no | yes | 44x44 | type=button aria-label=Speak |
| 5 | `button[type=button]|#2` | button[button] |  | section | no | yes | 28x28 | type=button aria-label=Ambient capture |
| 6 | `button[type=button]|VIEW ON PC` | button[button] | VIEW ON PC | section | no | yes | 164x22 | type=button |
| 7 | `button[type=button]|WITHDRAW` | button[button] | WITHDRAW | section | no | yes | 164x22 | type=button |
| 8 | `button[type=button]|#3` | button[button] |  | section | no | yes | 36x36 | type=button aria-label=Speak a change |
| 9 | `button[type=button]|DISCONNECT` | button[button] | DISCONNECT | section | no | yes | 55x18 | type=button |

Views reached by navigation, with the visible element count recorded per view:

- initial -> `/nextgen/companion-tablet.html`, 9 visible elements recorded

## nextgen-pair - `/nextgen/pair.html`

experiment surface. Title: CIPHER / Pair a device. Ready state: complete. Iframes: 0.

Requests THIS surface made while it was open (unique): GET /api/pairing/offer, GET /nextgen/pair.html, GET /nextgen/pair.js

Responses of 400 or worse while this surface was open: none

Navigation controls: 0 candidates, 0 activated, 0 invoked through the product own handler while an overlay was closed, 0 vetoed as destructive-shaped.

| # | Element | Kind | Text | Container | Disabled | Visible initially | Size | Attributes |
|---|---|---|---|---|---|---|---|---|
| 1 | `input#tok[type=password]|` | input[password] |  | input#tok | no | no | 0x0 | id=tok type=password placeholder=64-character operator token autocomplete=off |
| 2 | `button#pastego|Open session` | button | Open session | button#pastego | no | no | 0x0 | id=pastego |
| 3 | `button#reload|Refresh code` | button | Refresh code | button#reload | no | no | 0x0 | id=reload |

Views reached by navigation, with the visible element count recorded per view:

- initial -> `/nextgen/pair.html`, 0 visible elements recorded

## nextgen-work - `/nextgen/work-ui.html`

experiment surface. Title: Cipher · Work — Surface B. Ready state: complete. Iframes: 0.

Requests THIS surface made while it was open (unique): GET /nextgen/work-ui.html

Responses of 400 or worse while this surface was open: none

Navigation controls: 0 candidates, 0 activated, 0 invoked through the product own handler while an overlay was closed, 0 vetoed as destructive-shaped.

| # | Element | Kind | Text | Container | Disabled | Visible initially | Size | Attributes |
|---|---|---|---|---|---|---|---|---|
| 1 | `input#tab-run[name=worktab][type=radio]|` | input[radio] |  | input#tab-run | no | yes | 1x1 | type=radio name=worktab id=tab-run checked= |
| 2 | `input#tab-res[name=worktab][type=radio]|` | input[radio] |  | input#tab-res | no | yes | 1x1 | type=radio name=worktab id=tab-res |
| 3 | `button[type=button]|+` | button[button] | + |  | no | yes | 17x17 | type=button aria-label=New mission |
| 4 | `button[type=button]|M-2418QUEUED Audit tablet tunnel handsha` | button[button] | M-2418QUEUED Audit tablet tunnel handshake NOT STARTED · gem... |  | no | yes | 189x56 | type=button |
| 5 | `button[type=button]|M-2417● RUNNING Cut engine cold start 04` | button[button] | M-2417● RUNNING Cut engine cold start 04:12 · STEP 5/6 · gem... |  | no | yes | 189x56 | type=button aria-current=true |
| 6 | `button[type=button]|M-2416VERIFIED Helix retention rollup 12` | button[button] | M-2416VERIFIED Helix retention rollup 12:04 · 3 GATES · E:\p... |  | no | yes | 189x56 | type=button |
| 7 | `button[type=button]|M-2415STOPPED Rewire tablet pairing UI 0` | button[button] | M-2415STOPPED Rewire tablet pairing UI 02:41 · STOPPED BY OP... |  | no | yes | 189x56 | type=button |
| 8 | `button[type=button]|M-2414UNVERIFIED Q5_K_M quality probe 31` | button[button] | M-2414UNVERIFIED Q5_K_M quality probe 31:10 · NO GATE |  | no | yes | 189x56 | type=button |
| 9 | `button[type=button]|PAUSE` | button[button] | PAUSE | section | no | yes | 59x22 | type=button |
| 10 | `button[type=button]|STOP` | button[button] | STOP | section | no | yes | 54x22 | type=button |
| 11 | `button[type=button]|APPROVE` | button[button] | APPROVE | section | no | yes | 129x20 | type=button |
| 12 | `button[type=button]|DENY` | button[button] | DENY | section | no | yes | 129x20 | type=button |
| 13 | `button[type=button]|PROBE NOW` | button[button] | PROBE NOW | header | no | no | 0x0 | type=button |

Views reached by navigation, with the visible element count recorded per view:

- initial -> `/nextgen/work-ui.html`, 12 visible elements recorded

## The API route table

Discovered from `src/server.mjs`, then probed UNAUTHENTICATED (no credentials and no
csrf header) against the isolated instance. A 4xx here is the refusal path working.
Device-facing and side-effecting families are enumerated but deliberately not probed.

| Method | Route | Shape | Source line | Probed | Status | Refusal code | Note |
|---|---|---|---|---|---|---|---|
| GET | `/api/adb/devices` | exact | 1113 | no | - |  | NOT PROBED - side-effecting or device-facing; belongs to the Phase 4 boundary battery |
| POST | `/api/adb/install` | exact | 1122 | no | - |  | NOT PROBED - side-effecting or device-facing; belongs to the Phase 4 boundary battery |
| POST | `/api/adb/logcat` | exact | 1116 | no | - |  | NOT PROBED - side-effecting or device-facing; belongs to the Phase 4 boundary battery |
| POST | `/api/adb/open` | exact | 1143 | no | - |  | NOT PROBED - side-effecting or device-facing; belongs to the Phase 4 boundary battery |
| POST | `/api/adb/package` | exact | 1128 | no | - |  | NOT PROBED - side-effecting or device-facing; belongs to the Phase 4 boundary battery |
| POST | `/api/adb/pull` | exact | 1134 | no | - |  | NOT PROBED - side-effecting or device-facing; belongs to the Phase 4 boundary battery |
| POST | `/api/adb/push` | exact | 1137 | no | - |  | NOT PROBED - side-effecting or device-facing; belongs to the Phase 4 boundary battery |
| POST | `/api/adb/reboot` | exact | 1146 | no | - |  | NOT PROBED - side-effecting or device-facing; belongs to the Phase 4 boundary battery |
| POST | `/api/adb/screenshot` | exact | 1119 | no | - |  | NOT PROBED - side-effecting or device-facing; belongs to the Phase 4 boundary battery |
| POST | `/api/adb/shell` | exact | 1131 | no | - |  | NOT PROBED - side-effecting or device-facing; belongs to the Phase 4 boundary battery |
| GET | `/api/adb/status` | exact | 1110 | no | - |  | NOT PROBED - side-effecting or device-facing; belongs to the Phase 4 boundary battery |
| GET | `/api/adb/storage` | exact | 1140 | no | - |  | NOT PROBED - side-effecting or device-facing; belongs to the Phase 4 boundary battery |
| POST | `/api/adb/uninstall` | exact | 1125 | no | - |  | NOT PROBED - side-effecting or device-facing; belongs to the Phase 4 boundary battery |
| GET | `/api/assessment` | exact | 355 | GET | 401 | ACCESS_REQUIRED | unauthenticated probe, no credentials and no csrf header |
| POST | `/api/assessment/action` | exact | 366 | no | - |  | NOT PROBED - side-effecting or device-facing; belongs to the Phase 4 boundary battery |
| GET | `/api/assessment/briefing` | exact | 358 | GET | 401 | ACCESS_REQUIRED | unauthenticated probe, no credentials and no csrf header |
| POST | `/api/assessment/refresh` | exact | 361 | POST | 401 | ACCESS_REQUIRED | unauthenticated probe, no credentials and no csrf header |
| POST | `/api/audio/cancel` | exact | 1095 | no | - |  | NOT PROBED - side-effecting or device-facing; belongs to the Phase 4 boundary battery |
| POST | `/api/audio/device` | exact | 1087 | no | - |  | NOT PROBED - side-effecting or device-facing; belongs to the Phase 4 boundary battery |
| GET | `/api/audio/devices` | exact | 1084 | no | - |  | NOT PROBED - side-effecting or device-facing; belongs to the Phase 4 boundary battery |
| POST | `/api/audio/listen` | exact | 1091 | no | - |  | NOT PROBED - side-effecting or device-facing; belongs to the Phase 4 boundary battery |
| POST | `/api/audio/mode` | exact | 1080 | no | - |  | NOT PROBED - side-effecting or device-facing; belongs to the Phase 4 boundary battery |
| GET | `/api/audio/status` | exact | 1077 | no | - |  | NOT PROBED - side-effecting or device-facing; belongs to the Phase 4 boundary battery |
| GET | `/api/authority` | exact | 1177 | GET | 401 | ACCESS_REQUIRED | unauthenticated probe, no credentials and no csrf header |
| POST | `/api/authority/grant` | exact | 1204 | no | - |  | NOT PROBED - side-effecting or device-facing; belongs to the Phase 4 boundary battery |
| POST | `/api/authority/revoke` | exact | 1212 | no | - |  | NOT PROBED - side-effecting or device-facing; belongs to the Phase 4 boundary battery |
| POST | `/api/browser/fetch` | exact | 1159 | no | - |  | NOT PROBED - side-effecting or device-facing; belongs to the Phase 4 boundary battery |
| POST | `/api/browser/links` | exact | 1162 | no | - |  | NOT PROBED - side-effecting or device-facing; belongs to the Phase 4 boundary battery |
| POST | `/api/browser/open` | exact | 1153 | no | - |  | NOT PROBED - side-effecting or device-facing; belongs to the Phase 4 boundary battery |
| POST | `/api/browser/search` | exact | 1156 | no | - |  | NOT PROBED - side-effecting or device-facing; belongs to the Phase 4 boundary battery |
| GET | `/api/browser/status` | exact | 1150 | no | - |  | NOT PROBED - side-effecting or device-facing; belongs to the Phase 4 boundary battery |
| POST | `/api/camera/disable` | exact | 1106 | no | - |  | NOT PROBED - side-effecting or device-facing; belongs to the Phase 4 boundary battery |
| POST | `/api/camera/enable` | exact | 1102 | no | - |  | NOT PROBED - side-effecting or device-facing; belongs to the Phase 4 boundary battery |
| GET | `/api/camera/status` | exact | 1099 | no | - |  | NOT PROBED - side-effecting or device-facing; belongs to the Phase 4 boundary battery |
| GET | `/api/capabilities` | exact | 821 | GET | 401 | ACCESS_REQUIRED | unauthenticated probe, no credentials and no csrf header |
| POST | `/api/chat` | exact | 1279 | no | - |  | NOT PROBED - side-effecting or device-facing; belongs to the Phase 4 boundary battery |
| GET | `/api/chat/history` | exact | 1220 | GET | 401 | ACCESS_REQUIRED | unauthenticated probe, no credentials and no csrf header |
| GET | `/api/commission` | exact | 253 | GET | 401 | ACCESS_REQUIRED | unauthenticated probe, no credentials and no csrf header |
| GET | `/api/commission/briefing` | exact | 276 | GET | 401 | ACCESS_REQUIRED | unauthenticated probe, no credentials and no csrf header |
| POST | `/api/commission/refresh` | exact | 268 | POST | 401 | ACCESS_REQUIRED | unauthenticated probe, no credentials and no csrf header |
| POST | `/api/commission/start` | exact | 256 | POST | 401 | ACCESS_REQUIRED | unauthenticated probe, no credentials and no csrf header |
| GET | `/api/covert/status` | exact | 204 | GET | 401 | ACCESS_REQUIRED | unauthenticated probe, no credentials and no csrf header |
| GET | `/api/cyber-sop` | exact | 444 | GET | 401 | ACCESS_REQUIRED | unauthenticated probe, no credentials and no csrf header |
| POST | `/api/cyber-sop/execute` | exact | 450 | no | - |  | NOT PROBED - side-effecting or device-facing; belongs to the Phase 4 boundary battery |
| GET | `/api/cyber-sop/status` | exact | 447 | GET | 401 | ACCESS_REQUIRED | unauthenticated probe, no credentials and no csrf header |
| GET,POST | `/api/delegation` | exact | 299 | no | - |  | NOT PROBED - side-effecting or device-facing; belongs to the Phase 4 boundary battery |
| GET | `/api/delegation/<id>` | prefix | 318 | GET | 401 | ACCESS_REQUIRED | unauthenticated probe, no credentials and no csrf header |
| POST | `/api/delegation/cancel` | exact | 351 | no | - |  | NOT PROBED - side-effecting or device-facing; belongs to the Phase 4 boundary battery |
| GET | `/api/delegation/continuity` | exact | 315 | GET | 401 | ACCESS_REQUIRED | unauthenticated probe, no credentials and no csrf header |
| GET | `/api/delegation/list` | exact | 302 | GET | 401 | ACCESS_REQUIRED | unauthenticated probe, no credentials and no csrf header |
| GET,POST | `/api/delegation/local` | exact | 305 | no | - |  | NOT PROBED - side-effecting or device-facing; belongs to the Phase 4 boundary battery |
| GET | `/api/delegation/local/<id>` | prefix | 308 | GET | 401 | ACCESS_REQUIRED | unauthenticated probe, no credentials and no csrf header |
| POST | `/api/delegation/local/cancel` | exact | 341 | no | - |  | NOT PROBED - side-effecting or device-facing; belongs to the Phase 4 boundary battery |
| POST | `/api/desktop/apps` | exact | 1053 | no | - |  | NOT PROBED - side-effecting or device-facing; belongs to the Phase 4 boundary battery |
| POST | `/api/desktop/capture` | exact | 1060 | no | - |  | NOT PROBED - side-effecting or device-facing; belongs to the Phase 4 boundary battery |
| POST | `/api/desktop/find` | exact | 1055 | no | - |  | NOT PROBED - side-effecting or device-facing; belongs to the Phase 4 boundary battery |
| POST | `/api/desktop/inspect` | exact | 1054 | no | - |  | NOT PROBED - side-effecting or device-facing; belongs to the Phase 4 boundary battery |
| POST | `/api/desktop/invoke` | exact | 1058 | no | - |  | NOT PROBED - side-effecting or device-facing; belongs to the Phase 4 boundary battery |
| POST | `/api/desktop/read` | exact | 1056 | no | - |  | NOT PROBED - side-effecting or device-facing; belongs to the Phase 4 boundary battery |
| POST | `/api/desktop/setValue` | exact | 1059 | no | - |  | NOT PROBED - side-effecting or device-facing; belongs to the Phase 4 boundary battery |
| POST | `/api/desktop/status` | exact | 1052 | no | - |  | NOT PROBED - side-effecting or device-facing; belongs to the Phase 4 boundary battery |
| POST | `/api/desktop/wait` | exact | 1057 | no | - |  | NOT PROBED - side-effecting or device-facing; belongs to the Phase 4 boundary battery |
| GET | `/api/device` | exact | 817 | GET | 401 | ACCESS_REQUIRED | unauthenticated probe, no credentials and no csrf header |
| POST | `/api/doc/create` | exact | 1173 | POST | 401 | ACCESS_REQUIRED | unauthenticated probe, no credentials and no csrf header |
| POST | `/api/doc/find` | exact | 1166 | POST | 401 | ACCESS_REQUIRED | unauthenticated probe, no credentials and no csrf header |
| POST | `/api/doc/read` | exact | 1170 | POST | 401 | ACCESS_REQUIRED | unauthenticated probe, no credentials and no csrf header |
| POST | `/api/droid/action` | exact | 920 | POST | 401 | ACCESS_REQUIRED | unauthenticated probe, no credentials and no csrf header |
| GET | `/api/droid/state` | exact | 916 | GET | 401 | ACCESS_REQUIRED | unauthenticated probe, no credentials and no csrf header |
| GET,POST | `/api/droid/supervisor` | exact | 932 | GET | 401 | ACCESS_REQUIRED | unauthenticated probe, no credentials and no csrf header |
| GET | `/api/dsh/state` | exact | 832 | GET | 401 | ACCESS_REQUIRED | unauthenticated probe, no credentials and no csrf header |
| GET | `/api/edition/letter` | exact | 458 | GET | 401 | ACCESS_REQUIRED | unauthenticated probe, no credentials and no csrf header |
| POST | `/api/edition/letter/read` | exact | 461 | POST | 401 | ACCESS_REQUIRED | unauthenticated probe, no credentials and no csrf header |
| GET | `/api/engine` | exact | 863 | GET | 401 | ACCESS_REQUIRED | unauthenticated probe, no credentials and no csrf header |
| POST | `/api/engine/hold` | exact | 890 | no | - |  | NOT PROBED - side-effecting or device-facing; belongs to the Phase 4 boundary battery |
| POST | `/api/engine/release` | exact | 901 | no | - |  | NOT PROBED - side-effecting or device-facing; belongs to the Phase 4 boundary battery |
| POST | `/api/engine/restart` | exact | 876 | no | - |  | NOT PROBED - side-effecting or device-facing; belongs to the Phase 4 boundary battery |
| ANY | `/api/events` | exact | 1294 | GET | 401 | ACCESS_REQUIRED | unauthenticated probe, no credentials and no csrf header |
| GET | `/api/evidence` | exact | 1186 | GET | 401 | ACCESS_REQUIRED | unauthenticated probe, no credentials and no csrf header |
| ANY | `/api/games/adapter/<id>` | prefix | 1048 | GET | 401 | ACCESS_REQUIRED | unauthenticated probe, no credentials and no csrf header |
| ANY | `/api/games/catalog` | exact | 1045 | GET | 401 | ACCESS_REQUIRED | unauthenticated probe, no credentials and no csrf header |
| GET | `/api/goals` | exact | 515 | GET | 401 | ACCESS_REQUIRED | unauthenticated probe, no credentials and no csrf header |
| GET | `/api/goals/<id>` | prefix | 647 | GET | 401 | ACCESS_REQUIRED | unauthenticated probe, no credentials and no csrf header |
| GET | `/api/goals/<id>/plan` | prefix+suffix | 586 | GET | 401 | ACCESS_REQUIRED | unauthenticated probe, no credentials and no csrf header |
| POST | `/api/goals/<id>/plan/approve` | prefix+suffix | 592 | POST | 401 | ACCESS_REQUIRED | unauthenticated probe, no credentials and no csrf header |
| POST | `/api/goals/<id>/plan/draft` | prefix+suffix | 564 | POST | 401 | ACCESS_REQUIRED | unauthenticated probe, no credentials and no csrf header |
| POST | `/api/goals/<id>/plan/modify` | prefix+suffix | 605 | POST | 401 | ACCESS_REQUIRED | unauthenticated probe, no credentials and no csrf header |
| POST | `/api/goals/<id>/plan/reject` | prefix+suffix | 632 | POST | 401 | ACCESS_REQUIRED | unauthenticated probe, no credentials and no csrf header |
| POST | `/api/goals/<id>/run` | prefix+suffix | 663 | POST | 401 | ACCESS_REQUIRED | unauthenticated probe, no credentials and no csrf header |
| POST | `/api/goals/<id>/stop` | prefix+suffix | 653 | POST | 401 | ACCESS_REQUIRED | unauthenticated probe, no credentials and no csrf header |
| POST | `/api/godot/export` | exact | 743 | no | - |  | NOT PROBED - side-effecting or device-facing; belongs to the Phase 4 boundary battery |
| GET | `/api/godot/presets` | exact | 753 | GET | 401 | ACCESS_REQUIRED | unauthenticated probe, no credentials and no csrf header |
| GET | `/api/identity` | exact | 476 | GET | 401 | ACCESS_REQUIRED | unauthenticated probe, no credentials and no csrf header |
| GET | `/api/initiative` | exact | 285 | GET | 401 | ACCESS_REQUIRED | unauthenticated probe, no credentials and no csrf header |
| GET | `/api/journal` | exact | 789 | GET | 401 | ACCESS_REQUIRED | unauthenticated probe, no credentials and no csrf header |
| GET | `/api/memory` | exact | 757 | GET | 401 | ACCESS_REQUIRED | unauthenticated probe, no credentials and no csrf header |
| GET | `/api/memory/helix` | exact | 778 | GET | 401 | ACCESS_REQUIRED | unauthenticated probe, no credentials and no csrf header |
| GET | `/api/memory/helix/recall` | exact | 781 | GET | 401 | ACCESS_REQUIRED | unauthenticated probe, no credentials and no csrf header |
| POST | `/api/memory/helix/sync` | exact | 784 | POST | 401 | ACCESS_REQUIRED | unauthenticated probe, no credentials and no csrf header |
| POST | `/api/memory/retract` | exact | 768 | POST | 401 | ACCESS_REQUIRED | unauthenticated probe, no credentials and no csrf header |
| POST | `/api/mesh/report` | exact | 1006 | no | - |  | NOT PROBED - side-effecting or device-facing; belongs to the Phase 4 boundary battery |
| GET | `/api/mesh/state` | exact | 1003 | GET | 401 | ACCESS_REQUIRED | unauthenticated probe, no credentials and no csrf header |
| GET | `/api/model/briefing` | exact | 389 | GET | 401 | ACCESS_REQUIRED | unauthenticated probe, no credentials and no csrf header |
| GET | `/api/model/profile` | exact | 386 | GET | 401 | ACCESS_REQUIRED | unauthenticated probe, no credentials and no csrf header |
| POST | `/api/model/refresh` | exact | 392 | POST | 401 | ACCESS_REQUIRED | unauthenticated probe, no credentials and no csrf header |
| POST | `/api/model/select` | exact | 401 | POST | 401 | ACCESS_REQUIRED | unauthenticated probe, no credentials and no csrf header |
| POST | `/api/model/verify` | exact | 415 | POST | 401 | ACCESS_REQUIRED | unauthenticated probe, no credentials and no csrf header |
| GET | `/api/models` | exact | 428 | GET | 401 | ACCESS_REQUIRED | unauthenticated probe, no credentials and no csrf header |
| POST | `/api/models/swap` | exact | 431 | no | - |  | NOT PROBED - side-effecting or device-facing; belongs to the Phase 4 boundary battery |
| GET | `/api/operating-profile` | exact | 218 | GET | 401 | ACCESS_REQUIRED | unauthenticated probe, no credentials and no csrf header |
| GET | `/api/pairing/offer` | exact | 1239 | GET | 401 | ACCESS_REQUIRED | unauthenticated probe, no credentials and no csrf header |
| GET | `/api/pending` | exact | 481 | GET | 401 | ACCESS_REQUIRED | unauthenticated probe, no credentials and no csrf header |
| POST | `/api/pending/decide` | exact | 485 | no | - |  | NOT PROBED - side-effecting or device-facing; belongs to the Phase 4 boundary battery |
| POST | `/api/pending/execute` | exact | 493 | no | - |  | NOT PROBED - side-effecting or device-facing; belongs to the Phase 4 boundary battery |
| GET | `/api/plan/current` | exact | 557 | GET | 401 | ACCESS_REQUIRED | unauthenticated probe, no credentials and no csrf header |
| GET | `/api/plugins` | exact | 689 | GET | 401 | ACCESS_REQUIRED | unauthenticated probe, no credentials and no csrf header |
| POST | `/api/plugins/execute` | exact | 727 | no | - |  | NOT PROBED - side-effecting or device-facing; belongs to the Phase 4 boundary battery |
| POST | `/api/plugins/install` | exact | 694 | no | - |  | NOT PROBED - side-effecting or device-facing; belongs to the Phase 4 boundary battery |
| POST | `/api/plugins/scaffold` | exact | 705 | no | - |  | NOT PROBED - side-effecting or device-facing; belongs to the Phase 4 boundary battery |
| POST | `/api/plugins/trust` | exact | 716 | no | - |  | NOT PROBED - side-effecting or device-facing; belongs to the Phase 4 boundary battery |
| GET | `/api/projects` | exact | 279 | GET | 401 | ACCESS_REQUIRED | unauthenticated probe, no credentials and no csrf header |
| GET | `/api/projects/detail` | exact | 282 | GET | 401 | ACCESS_REQUIRED | unauthenticated probe, no credentials and no csrf header |
| GET | `/api/scratchpad` | exact | 793 | GET | 401 | ACCESS_REQUIRED | unauthenticated probe, no credentials and no csrf header |
| POST | `/api/scratchpad/append` | exact | 805 | POST | 401 | ACCESS_REQUIRED | unauthenticated probe, no credentials and no csrf header |
| POST | `/api/scratchpad/clear` | exact | 808 | POST | 401 | ACCESS_REQUIRED | unauthenticated probe, no credentials and no csrf header |
| GET | `/api/scratchpad/read` | exact | 796 | GET | 401 | ACCESS_REQUIRED | unauthenticated probe, no credentials and no csrf header |
| POST | `/api/scratchpad/write` | exact | 802 | POST | 401 | ACCESS_REQUIRED | unauthenticated probe, no credentials and no csrf header |
| GET | `/api/seats` | exact | 295 | GET | 401 | ACCESS_REQUIRED | unauthenticated probe, no credentials and no csrf header |
| GET | `/api/senses` | exact | 981 | GET | 401 | ACCESS_REQUIRED | unauthenticated probe, no credentials and no csrf header |
| POST | `/api/shutdown` | exact | 1012 | no | - |  | NOT PROBED - side-effecting or device-facing; belongs to the Phase 4 boundary battery |
| GET | `/api/status` | exact | 232 | GET | 401 | ACCESS_REQUIRED | unauthenticated probe, no credentials and no csrf header |
| GET | `/api/tasks` | exact | 812 | GET | 401 | ACCESS_REQUIRED | unauthenticated probe, no credentials and no csrf header |
| ANY | `/api/thinking` | exact | 208 | GET | 401 | ACCESS_REQUIRED | unauthenticated probe, no credentials and no csrf header |
| GET | `/api/turn` | exact | 825 | no | - |  | NOT PROBED - side-effecting or device-facing; belongs to the Phase 4 boundary battery |
| POST | `/api/vision/capture` | exact | 1031 | no | - |  | NOT PROBED - side-effecting or device-facing; belongs to the Phase 4 boundary battery |
| POST | `/api/vision/inspect` | exact | 1035 | no | - |  | NOT PROBED - side-effecting or device-facing; belongs to the Phase 4 boundary battery |
| GET | `/api/vision/mode` | exact | 1021 | no | - |  | NOT PROBED - side-effecting or device-facing; belongs to the Phase 4 boundary battery |
| GET | `/api/voice/profile` | exact | 1062 | GET | 401 | ACCESS_REQUIRED | unauthenticated probe, no credentials and no csrf header |
| POST | `/api/voice/speak` | exact | 1069 | POST | 401 | ACCESS_REQUIRED | unauthenticated probe, no credentials and no csrf header |
| POST | `/api/voice/stop` | exact | 1073 | POST | 401 | ACCESS_REQUIRED | unauthenticated probe, no credentials and no csrf header |
| GET | `/api/workshop/manuals` | exact | 976 | GET | 401 | ACCESS_REQUIRED | unauthenticated probe, no credentials and no csrf header |
| GET | `/api/workshop/processes` | exact | 961 | GET | 401 | ACCESS_REQUIRED | unauthenticated probe, no credentials and no csrf header |
| GET | `/api/workshop/project-status` | exact | 957 | GET | 401 | ACCESS_REQUIRED | unauthenticated probe, no credentials and no csrf header |
| GET | `/api/workshop/recipes` | exact | 972 | GET | 401 | ACCESS_REQUIRED | unauthenticated probe, no credentials and no csrf header |
| GET | `/api/workshop/registry` | exact | 948 | GET | 401 | ACCESS_REQUIRED | unauthenticated probe, no credentials and no csrf header |
| POST | `/api/workshop/resolve` | exact | 965 | POST | 401 | ACCESS_REQUIRED | unauthenticated probe, no credentials and no csrf header |
| GET | `/api/workshop/telemetry` | exact | 953 | GET | 401 | ACCESS_REQUIRED | unauthenticated probe, no credentials and no csrf header |
| GET | `/api/workstation/contract` | exact | 988 | GET | 401 | ACCESS_REQUIRED | unauthenticated probe, no credentials and no csrf header |
| GET | `/api/workstation/toolbus` | exact | 994 | GET | 401 | ACCESS_REQUIRED | unauthenticated probe, no credentials and no csrf header |
| GET | `/api/workstation/toolchain` | exact | 991 | GET | 401 | ACCESS_REQUIRED | unauthenticated probe, no credentials and no csrf header |

## Console and page errors

Console errors: 2. Page errors: 0.
- console: Failed to load resource: net::ERR_NO_BUFFER_SPACE
- console: Failed to load resource: the server responded with a status of 404 (Not Found)

## What this inventory does NOT prove

- It does not prove what any control DOES. That is Phase 2: every element is driven,
  its data source is broken, and a control that lies or fails silently is fixed.
- It does not prove the refusal behaviour of the side-effecting and device-facing
  routes listed as NOT PROBED. That is the Phase 4 battery.
- It does not touch production, and it does not start a resident engine.
- No visual acceptance is claimed or implied by this document.

