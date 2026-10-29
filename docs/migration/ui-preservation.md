# CIPHER UI AND EXPERIENCE PRESERVATION SPECIFICATION

## 1. Current surface

Cipher UI: `E:\pc-manager\src\ui`
- `index.html` 9,477 bytes
- `style.css` 30,897 bytes
- `app.js` 63,788 bytes
- `deck.js` 21,570 bytes
- `orb.js` 14,036 bytes
- `ocean.js` 4,910 bytes

Visual identity: dark “chamber,” animated ocean canvas, vignette, central orb presence, ice/underwater palette, compact technical typography. No external CDN assets; everything is local.

## 2. Layout contract

| Region | Elements | Purpose |
|---|---|---|
| Header | `#top`, `#deck-nav`, `#link-state`, `#mission-chip`, `#clock` | Cipher name/tagline, deck navigation, daemon link, mission state, local time |
| Left column | `#ctx-body`, `#mem-body`, `#task-body` | Context, memory, open tasks |
| Centre | `#presence` (`#orb`, `#orb-halo`), `#readout`, `#log`, `#compose`, `#quick` | Presence, readout state, conversation log, composer, quick actions |
| Right column | `#ws-body`, `#tools-body`, `#auth-body` | Workstation, abilities, Authority |
| Footer senses | `#speakstop`, `#mute`, `#vision-mode`, `#camera`, `#privacy` | Voice, vision, camera and privacy controls |
| Footer surfaces | `#surfaces` | Workbench, Projects, Suggestions, Assessment, Model, Cyber SOP, Letter, Journal, Scratchpad, Memories, Tasks |
| Commissioning | `#commission` dialog | First-run local discovery consent/progress/briefing |
| Overlays | `#deck`, `#panel` | Deck and surface panels |

Preserve the three-column chamber, central presence, conversation-first centre, quick actions and deck/surface model. Covert’s canonical browser frontend may host a `cipher` view; do not ship a second desktop shell.

## 3. Behaviour contract

- Chat: `POST /api/chat`; stream/link state via `EventSource('/api/events')`; chat history `GET /api/chat/history?limit=20`.
- Presence states: idle, listening, thinking, speaking, working, curious, amused, concerned, observant, sleeping; readout detail and mission chip derive from state.
- Live panels poll/read: `/api/status`, `/api/memory`, `/api/tasks`, `/api/authority`, `/api/journal`, `/api/scratchpad`, `/api/projects`, `/api/initiative`, `/api/assessment`, `/api/model/profile`, `/api/senses`, `/api/device`.
- Commissioning: `GET /api/commission`, `POST /api/commission/start`, `POST /api/commission/refresh`, `GET /api/commission/briefing`; consent/discovery is read-only and never grants mutation.
- Senses: `/api/voice/*`, `/api/audio/*`, `/api/vision/*`, `/api/camera/*`; user-facing privacy state must remain visible.
- Workstation/Authority panels are observed state, not authority grants.
- Error/refusal presentation must remain truthful: no fabricated completion, no hidden failed tool call.

## 4. Personality presentation

The UI presents Cipher as an “intelligence beneath the ice”: quiet, observant, direct, dryly humorous, technically competent. The persisted `identity/personality.json` is the source; the UI should not hard-code a different persona. The same identity/personality must be injected into the Covert Resident context so the voice survives a model or frontend change.

## 5. Covert destination requirements

MiniMax needs a `cipher` presentation adapter in Covert’s canonical frontend that:

1. preserves the chamber/orb/ocean visual language or an approved equivalent;
2. maps Cipher conversation to Covert chat/history APIs;
3. displays memory/tasks/authority/workstation as observed state;
4. keeps the pose of “resident engineering partner,” not a generic chatbot;
5. preserves quick actions and surface navigation where the Covert route exists;
6. marks unsupported Cipher-only surfaces (vision/audio/adb/godot) unavailable rather than faking them;
7. uses Covert’s canonical frontend host; no separate Cipher desktop.

## 6. Compatibility constraints

- Do not reuse Cipher’s `src/ui` as a second product shell.
- Do not remove Cipher’s visual identity without operator approval.
- Do not let the frontend become an authority source.
- Do not hide Covert capability gaps behind disabled-looking or fake controls.
- Preserve accessibility/live regions (`aria-live`, labels, focus behavior) from the current UI.
