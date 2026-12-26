import { signalOverlay } from 'file:///E:/pc-manager/src/capabilities/computer.mjs';
for (let i = 0; i < 10; i += 1) { signalOverlay(); await new Promise((r) => setTimeout(r, 1500)); }
console.log('pulsed 10');