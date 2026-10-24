import { EventEmitter } from 'node:events';

// Central event bus. The UI subscribes over SSE to receive face-state changes
// and proactive notifications ("Cipher speaks first", gated by attention).
class Bus extends EventEmitter {
  constructor() {
    super();
    this.setMaxListeners(50);
  }

  publish(event) {
    this.emit('event', { ts: new Date().toISOString(), ...event });
  }

  state(name) {
    this.publish({ type: 'state', state: name });
  }

  notify(text, level = 'info') {
    this.publish({ type: 'notify', level, text });
  }
}

export const bus = new Bus();
