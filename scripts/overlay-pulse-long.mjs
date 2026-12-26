import { signalOverlay } from 'file:///E:/pc-manager/src/capabilities/computer.mjs';
for (let i = 0; i < 36; i += 1) { signalOverlay(); await new Promise((r) => setTimeout(r, 1500)); }
console.log('pulse2 done');