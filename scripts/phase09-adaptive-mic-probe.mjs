// PHASE 9 - adaptive capture from the REAL microphone, without a human voice.
// Two seconds of room audio tests the physical capture path and its maximum
// bound. It does NOT test speech, wake detection, or an early speech stop.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-adaptive-mic-'));
process.env.CIPHER_HOME = home;
const { updateSenses } = await import(pathToFileURL('E:/pc-manager/src/capabilities/state.mjs').href);
const { captureUtterance } = await import(pathToFileURL('E:/pc-manager/src/capabilities/audio.mjs').href);
updateSenses({ audio: { mode: 'PUSH_TO_TALK' } });
const record = { schema: 'cipher-phase09-adaptive-mic-probe/1', at: new Date().toISOString(), home, requested_max_s: 2, human_speech_measured: false, steps: {} };
let failure = null;
try {
  const result = await captureUtterance({ max_s: 2, silence_ms: 900, noise_db: -40 });
  record.steps.result = result;
  record.checks = {
    capture_succeeded: result.ok === true,
    source_is_physical_microphone: result.source === 'microphone',
    device_named: typeof result.device === 'string' && result.device.length > 0,
    maximum_bound_respected: Number(result.duration_s) > 0 && Number(result.duration_s) <= 2.1,
    stop_reason_reported: ['max_duration', 'silence'].includes(result.vad?.stopped_by),
    speech_flag_boolean: typeof result.vad?.speech_seen === 'boolean',
  };
  record.passed = Object.values(record.checks).every(Boolean);
} catch (error) {
  failure = String(error && error.message ? error.message : error);
  record.error = failure;
} finally {
  record.finished_at = new Date().toISOString();
  fs.writeFileSync('E:/cipher-platform/evidence/phase-09-adaptive-mic-probe.json', JSON.stringify(record, null, 2) + '\n', 'utf8');
  console.log(JSON.stringify({ error: failure, passed: record.passed ?? false, checks: record.checks ?? null, result: record.steps.result ?? null }, null, 1));
}
process.exit(failure || !record.passed ? 1 : 0);
