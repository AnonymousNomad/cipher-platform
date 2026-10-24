// Child-process probe for the S3 engine client tests.
//
// The client resolves its endpoint and token file from config at IMPORT time,
// so each test case must run in its own process with its own environment.
// This file is that child: it calls the client once, with options given as a
// JSON argv, and prints the verdict as JSON on stdout.
//
//   node scripts/s3-client-probe.mjs '{"kind":"success"}'

import { chatB5 } from '../src/engine/covert-client.mjs';

const opts = JSON.parse(process.argv[2] || '{}');
const call = {
  message: opts.message ?? 'hello',
  maxTokens: opts.maxTokens,
  max_tokens: opts.max_tokens,
  model: opts.model,
  namespace: opts.namespace,
  timeoutMs: opts.timeoutMs ?? 5000,
};

if (opts.kind === 'no_messages') {
  delete call.message;
}

const r = await chatB5(call);
process.stdout.write(JSON.stringify(r));
