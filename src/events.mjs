import { EventEmitter } from 'node:events';
import { createGovernor } from './attention.mjs';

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

// Attention Governor: notify() routes through deterministic policy so the
// UI/Droid receive an explicit attention decision, never raw events.
bus.governor = createGovernor();
const _notify = bus.notify.bind(bus);
bus.notify = (text, level = 'info', event = {}) => {
  const routed = bus.governor.route(
    { type: 'notify', severity: level === 'urgent' ? 'URGENT' : undefined, ref: text?.slice(0, 80), ...event },
    { operator_active: false, idle_seconds: 9999, locked: false, fullscreen: false },
  );
  _notify(text, level);
  return routed.policy;
};
