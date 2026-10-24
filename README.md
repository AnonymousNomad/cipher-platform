# Cipher

Cipher is a persistent local personal secretary, companion and device steward that lives on this
laptop. He remembers our history, understands the machine, keeps life organized, and does work
instead of only explaining how to do it.

## Principles

- **Works without the model.** Machine management, memory, documents and tasks are deterministic and
  run even when no LLM is available. The model adds conversation, not core function.
- **Cipher lives outside the model.** Identity, memory, tools, permissions, journal and device state
  are persisted on disk so Cipher survives restarts and model replacement.
- **Zero dependencies.** Pure Node ESM built-ins only. The UI is a local web page.
- **Quarantine before delete.** Destructive actions require stronger authority than organizing.

## Layout

```
E:\pc-manager\        the app (this repo)
E:\CipherHome\        Cipher's private persistent workspace
  identity\           who Cipher is
  memory\             self / operator / relationship / working / device / archive
  journal\            Cipher's own journal
  scratchpad\         working notes
  inbox\ outbox\      incoming / outgoing
  documents\          documents Cipher creates
  research\           research library
  tasks\ calendar\    task ledger / schedule
  sandbox\            safe scratch space
  state\              runtime state + evidence ledger
```

## Run

```
npm start
```

Then open the printed URL (default http://127.0.0.1:8741/).

## Model (optional)

Cipher's brain is the **certified Covert Engine**. Free-form conversation goes to the engine's
governed `POST /v1/chat` surface over loopback, authenticated with the install token.

Cipher does not trust that surface just because it answers. A **certified identity gate**
(`src/engine/certified-gate.mjs`) pins the certified engine build id *and* re-hashes the live
listener's process image before any inference is accepted; an uncertified or replaced binary is
refused, never silently used.

The rest of Cipher is fully functional without the model — machine state, memory, documents,
notes and tasks are deterministic and run even when the engine is offline.
