// H3 — THE CONTEXT METER: used/usable/remaining/percent and a fit verdict from
// the turn's own window policy and estimate; unknown stays null and UNKNOWN.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const REPO = path.resolve(import.meta.dirname, '..');
const read = (p) => fs.readFileSync(path.join(REPO, p), 'utf8');

const { contextMeter, CONTEXT_METER_SCHEMA } = await import('../src/harness/context-meter.mjs');
const { contextMeterLine } = await import('../src/ui/desktop/reasoning.js');
const { residentTurn } = await import('../src/resident.mjs');

const WINDOW = { usableTokens: 4608, checkpointAtTokens: 4377, maximumTokens: 8192, outputReserveTokens: 1536, rotThresholdTokens: 4915 };

test('contextMeter: fits, checkpoint, over, compacted, trimmed and unknown', () => {
  const fits = contextMeter({ window: WINDOW, usedTokens: 3000 });
  assert.equal(fits.schema, CONTEXT_METER_SCHEMA);
  assert.equal(fits.available, true);
  assert.equal(fits.used_tokens, 3000);
  assert.equal(fits.usable_tokens, 4608);
  assert.equal(fits.remaining_tokens, 1608);
  assert.equal(fits.percent_used, 65.1);
  assert.equal(fits.fit, 'FITS');
  assert.equal(fits.over_tokens, 0);

  assert.equal(contextMeter({ window: WINDOW, usedTokens: 4400 }).fit, 'AT_CHECKPOINT');
  const over = contextMeter({ window: WINDOW, usedTokens: 5000 });
  assert.equal(over.fit, 'OVER');
  assert.equal(over.remaining_tokens, -392);
  assert.equal(over.over_tokens, 392);

  assert.equal(contextMeter({ window: WINDOW, usedTokens: 1000, compacted: true }).fit, 'COMPACTED');
  assert.equal(contextMeter({ window: WINDOW, usedTokens: 1000, trimmedItems: 2 }).fit, 'TRIMMED');
  assert.equal(contextMeter({ window: WINDOW, usedTokens: 1000, compacted: true, trimmedItems: 2 }).fit, 'COMPACTED', 'compaction outranks trimming');

  const unknown = contextMeter({ window: WINDOW, usedTokens: null });
  assert.equal(unknown.fit, 'UNKNOWN');
  assert.equal(unknown.used_tokens, null);
  assert.equal(unknown.remaining_tokens, null);
  assert.equal(unknown.percent_used, null);

  const unavailable = contextMeter({ window: {}, usedTokens: 100 });
  assert.equal(unavailable.available, false);
  assert.equal(unavailable.reason, 'WINDOW_POLICY_NOT_READ');
  assert.equal(unavailable.fit, 'UNKNOWN');
});

test('contextMeterLine formats one compact strip reading and never invents a number', () => {
  assert.equal(contextMeterLine({ available: true, used_tokens: 4120, usable_tokens: 4608, percent_used: 89.4, fit: 'FITS' }), 'CTX 4.1k/4.6k · 89.4% · FITS');
  assert.equal(contextMeterLine({ available: true, used_tokens: 900, usable_tokens: 4608, percent_used: 19.5, fit: 'FITS' }), 'CTX 900/4.6k · 19.5% · FITS');
  assert.equal(contextMeterLine({ available: true, used_tokens: null, usable_tokens: 4608, percent_used: null, fit: 'UNKNOWN' }), 'CTX ?/4.6k · UNKNOWN');
  assert.equal(contextMeterLine(null), 'CTX NOT MEASURED');
  assert.equal(contextMeterLine({ available: false }), 'CTX NOT MEASURED');
});

test('a finished resident turn carries the context meter on data.context_meter', async () => {
  const out = await residentTurn('Say checked.', {
    chat: async () => ({ available: true, reply: 'Checked.', run_id: 'r1' }),
    projection: { generated_at: '2026-12-25T00:00:00.000Z', sections: {}, text: 'PROJECTION' },
    legalTools: [{ name: 'fs_read', class: 0 }],
    noRemember: true, history: [], turns: [], actor: 'test', maxTools: 2, record: () => ({ id: 'stub' }),
  });
  const meter = out && out.data && out.data.context_meter;
  assert.ok(meter, 'the turn data carries a context meter');
  assert.equal(meter.schema, CONTEXT_METER_SCHEMA);
  assert.equal(meter.available, true);
  assert.ok(meter.used_tokens > 0, 'used tokens measured from the prompt estimate');
  assert.ok(meter.usable_tokens > 0);
  assert.equal(typeof meter.percent_used, 'number');
  assert.ok(['FITS', 'AT_CHECKPOINT', 'COMPACTED', 'TRIMMED', 'OVER'].includes(meter.fit), 'fit verdict: ' + meter.fit);
});

test('the meter rides the turn receipt (/api/turn ceiling) and the composer strip reads it', () => {
  const resident = read('src/resident.mjs');
  assert.match(resident, /import \{ contextMeter \} from '\.\/harness\/context-meter\.mjs';/);
  assert.match(resident, /receipt\.context_meter = contextMeter\(\{/);
  assert.match(resident, /contextMeterReceipt = receipt\.context_meter;/);
  assert.match(resident, /context_meter: contextMeterReceipt,/);
  const cc = read('src/ui/desktop/command-centre.js');
  assert.match(cc, /import \{ contextMeterLine \} from '\.\/reasoning\.js';/);
  assert.match(cc, /const meter = t\.ceiling && t\.ceiling\.context_meter \? t\.ceiling\.context_meter : null;/);
  assert.match(cc, /if \(meter && meter\.available === true\) parts\.push\(contextMeterLine\(meter\)\);/);
  assert.match(read('src/ui/desktop/reasoning.js'), /export function contextMeterLine\(meter\)/);
});
