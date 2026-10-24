// Cipher Droid — the persistent companion.
//
// A small, always-on-top, transparent overlay that lives on the desktop.
// It is the NORMAL interface: you talk to Cipher here, and the full Glacier
// Ocean control deck is one double-click away.
//
// The droid has no authority of its own. It is a VIEW of the daemon's state
// and a TRANSPORT for input. It cannot act on the machine by itself.
//
// Truth law: what you see on the droid is exactly what the daemon reports.
// The droid never invents a state, never claims to be listening when the
// daemon says the microphone is off, and never shows "ready" when the engine
// is down.
//
// State contract (from GET /api/droid/state):
//   {
//     state: 'resting'|'heard'|'listening'|'thinking'|'speaking'|'working'
//            |'success'|'blocked'|'sleeping',
//     mic:  'muted'|'wake_ready'|'listening'|'transcribing',
//     engine: 'ready'|'starting'|'offline',
//     mission: string|null,
//     detail: string|null,
//     voice_level: 0..1
//   }

const MISSION = 'cipher-droid';

export function droidState() {
  return {
    schema: 'cipher-droid-state/1',
    state: 'resting',
    mic: 'muted',
    engine: 'offline',
    mission: null,
    detail: null,
    voice_level: 0,
    at: new Date().toISOString(),
  };
}
