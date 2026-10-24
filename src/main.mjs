#!/usr/bin/env node
import { ensureHome } from './home.mjs';
import { loadIdentity } from './identity.mjs';
import { addMemory } from './memory.mjs';
import { writeJournal } from './journal.mjs';
import { record } from './evidence.mjs';
import { startServer } from './server.mjs';
import { CIPHER_HOME, PORT } from './config.mjs';
import * as engine from './engine/covert-client.mjs';
import { startSupervisor, stopSupervisor } from './engine/supervisor.mjs';
import { buildRegistry } from './workshop/registry.mjs';

const args = new Set(process.argv.slice(2));

// A daemon that dies without saying why is indistinguishable from a daemon
// that was never started. Every exit path is made observable.
process.on('unhandledRejection', (reason) => {
  console.error(`[cipher] unhandled rejection: ${reason?.stack || reason}`);
});
process.on('uncaughtException', (err) => {
  console.error(`[cipher] uncaught exception: ${err?.stack || err}`);
  process.exit(1);
});
process.on('exit', (code) => {
  if (code !== 0) console.error(`[cipher] exiting with code ${code}`);
});

async function boot() {
  ensureHome();
  const identity = loadIdentity();

  if (args.has('--status')) {
    const h = await engine.health();
    console.log(JSON.stringify({ identity: { id: identity.id, name: identity.name, born: identity.born }, home: CIPHER_HOME, engine: h }, null, 2));
    return;
  }

  // The certified engine is Cipher's brain. The supervisor starts it and keeps
  // exactly one certified instance alive; it reports honestly when the brain
  // is not yet ready rather than pretending.
  startSupervisor();

  const h = await engine.health();
  record('boot', { engine_reachable: h.reachable, engine_reason: h.reason || null });

  const { url } = await startServer();

  // The capability registry is measured with real probes, which takes about
  // half a minute. It is warmed in the BACKGROUND so the control deck has
  // real data by the time anyone looks at it, and the server never waits
  // for it on a request.
  buildRegistry()
    .then((r) => {
      console.log(`  workshop: ${r.entries.length} capabilities measured (${r.counts.READY ?? 0} ready)`);
    })
    .catch(() => {
      console.log('  workshop: capability measurement failed; the deck will say so');
    });

  console.log(`Cipher online.`);
  console.log(`  identity : ${identity.name} (${identity.id})`);
  console.log(`  home     : ${CIPHER_HOME}`);
  console.log(`  url      : ${url}`);
  console.log(`  engine   : ${h.reachable ? 'reachable' : `starting (${h.reason})`}`);

  addMemory({ form: 'self', text: 'Cipher came online.', tags: ['boot'], source: 'system' });
  writeJournal('Came online.', { event: 'boot' });

  const shutdown = () => {
    console.log('\nCipher going quiet.');
    record('shutdown', {});
    stopSupervisor();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

boot().catch((err) => {
  console.error('Cipher failed to boot:', err);
  process.exit(1);
});
