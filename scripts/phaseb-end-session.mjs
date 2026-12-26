// Phase B pre-flight: end the stale in-use session through the product's own path.
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
process.env.CIPHER_COMPUTER_OVERLAY = 'off';
const computer = await import(pathToFileURL('E:/pc-manager/src/capabilities/computer.mjs').href);
computer.endComputerUse();
console.log('session after end:', fs.readFileSync('E:/CipherHome/state/computer-use-session.json', 'utf8'));
