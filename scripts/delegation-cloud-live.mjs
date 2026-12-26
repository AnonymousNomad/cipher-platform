// delegation-cloud-live.mjs - LIVE proof of Delegation Mode D1 on a real cloud slot.
// Runs a default runWithDelegation turn (mode ASK) with a stub main run, so the
// default D1 reviewer resolves through the product's own gate and calls the
// real migrated cloud provider. Prints the verdicts and honesty; writes evidence.
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

process.env.CIPHER_DELEGATION_MODE = 'ASK';
const SENTINEL = 'LIVE_CHECK_SENTINEL_D1_20261218_7731';

const { runWithDelegation } = await import(pathToFileURL('E:/pc-manager/src/harness/delegation-turn.mjs').href);
const { selectCloudReviewTarget } = await import(pathToFileURL('E:/pc-manager/src/harness/cloud-delegation-reviewer.mjs').href);
const { EvidenceWriter } = await import(pathToFileURL('E:/pc-manager/src/harness/evidence.mjs').href);

const target = selectCloudReviewTarget();
const receiptsFile = 'E:/CipherHome/state/cloud/receipts.jsonl';

const started = Date.now();
let out = null;
let error = null;
try {
  out = await runWithDelegation({
    raw: 'Delegation Mode live check: review the whole conversation and return your verdict. (' + SENTINEL + ')',
    ctx: { mainModel: 'gemma-4-e4b-resident' },
    run: async () => ({ intent: 'model', state: 'observant', reply: 'done', data: { failure: null } }),
  });
} catch (err) {
  error = String(err && err.message ? err.message : err);
}

const reviews = (out && out.delegation && out.delegation.reviews) || [];
const summary = {
  schema: 'cipher-delegation-cloud-live/1',
  at: new Date().toISOString(),
  elapsed_ms: Date.now() - started,
  error,
  target: target.ok ? { slot: target.slot.id, model: target.model } : { ok: false, reason: target.reason },
  reviewer: out && out.delegation ? out.delegation.reviewer : null,
  reviews: reviews.map((review) => ({
    trigger: review.trigger,
    ok: review.ok,
    reason: review.reason || null,
    verdict: review.verdict,
    notes: review.notes || null,
    main_model: review.main_model,
    main_model_unchanged: review.main_model_unchanged,
    conversation_items: review.conversation_items,
    error: review.error || null,
    honesty: review.delegation && review.delegation.honesty ? {
      provider: review.delegation.honesty.provider,
      model_result: review.delegation.honesty.model_result,
      real_model_gate: review.delegation.honesty.real_model_gate,
      network_egress: review.delegation.honesty.network_egress,
      egress_host: review.delegation.honesty.egress_host,
      usage: review.delegation.honesty.usage,
      cost_state: review.delegation.honesty.cost_state,
      cost_reason: review.delegation.honesty.cost_reason,
      provider_refusal: review.delegation.honesty.provider_refusal,
    } : null,
  })),
  receipts_contain_sentinel: (() => {
    try { return JSON.stringify(new EvidenceWriter(receiptsFile).read()).includes(SENTINEL); } catch { return 'READ_FAILED'; }
  })(),
};
fs.writeFileSync('E:/cipher-platform/evidence/delegation-cloud-live-20261218.json', JSON.stringify(summary, null, 2) + '\n', 'utf8');
console.log(JSON.stringify(summary, null, 1));
