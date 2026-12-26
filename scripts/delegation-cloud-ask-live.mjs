// delegation-cloud-ask-live.mjs - LIVE proof of the model-initiated cloud_ask capability.
// Uses a TEMP CIPHER_HOME for the authority grant (the production authority file is
// untouched) and the production cloud provider state/receipts via the product's own
// env overrides. The keys are loaded into this process from USER scope by the caller.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const tempHome = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-cloud-ask-live-'));
process.env.CIPHER_HOME = tempHome;
process.env.CIPHER_CLOUD_PROVIDER_STATE = 'E:/CipherHome/state/cloud/providers.json';
process.env.CIPHER_CLOUD_RECEIPTS = 'E:/CipherHome/state/cloud/receipts.jsonl';
process.env.CIPHER_CLOUD_RATES = 'E:/CipherHome/state/cloud/rates.json';
process.env.CIPHER_DELEGATION_MODE = 'ASK';

const authority = await import(pathToFileURL('E:/pc-manager/src/authority.mjs').href);
const { appendChatTurn } = await import(pathToFileURL('E:/pc-manager/src/session.mjs').href);
const { invoke } = await import(pathToFileURL('E:/pc-manager/src/workstation/index.mjs').href);

appendChatTurn({ operator: 'We are building Cipher Platform.', reply: 'Understood. I will keep the ledger next.' });
const grant = authority.grant('cloud_ask', { note: 'live probe in temp home' });

const started = Date.now();
let envelope = null;
let error = null;
try {
  envelope = await invoke('cloud_ask', { question: 'In one sentence, what is Delegation Mode for?' });
} catch (err) {
  error = String(err && err.message ? err.message : err);
}

const summary = {
  schema: 'cipher-delegation-cloud-ask-live/1',
  at: new Date().toISOString(),
  elapsed_ms: Date.now() - started,
  temp_home: tempHome,
  grant_ok: grant.ok === true,
  error,
  envelope: envelope ? {
    ok: envelope.ok,
    error: envelope.error ?? null,
    authority: envelope.authority ?? null,
    result: envelope.result ? {
      ok: envelope.result.ok ?? null,
      answer: envelope.result.answer ?? null,
      provider: envelope.result.provider ?? null,
      model: envelope.result.model ?? null,
      run_id: envelope.result.run_id ?? null,
      usage: envelope.result.usage ?? null,
      network_egress: envelope.result.network_egress ?? null,
      egress_host: envelope.result.egress_host ?? null,
      model_result: envelope.result.model_result ?? null,
      real_model_gate: envelope.result.real_model_gate ?? null,
    } : null,
  } : null,
};
fs.writeFileSync('E:/cipher-platform/evidence/delegation-cloud-ask-live-20261218.json', JSON.stringify(summary, null, 2) + '\n', 'utf8');
console.log(JSON.stringify(summary, null, 1));
