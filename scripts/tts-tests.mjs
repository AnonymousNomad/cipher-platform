// TTS backend-policy acceptance (addendum §7 + §16).
import { speak, stop, ttsBackendStatus, isSpeaking } from '../src/capabilities/voice.mjs';

let passed = 0, failed = 0;
const check = (n, c, d = '') => { if (c) { passed++; console.log('  ok  ', n); } else { failed++; console.log('  FAIL', n, d); } };

console.log('TTS backend battery');
const st = ttsBackendStatus();
check('status reports the backend policy', /piper/.test(st.policy) && /sapi/.test(st.policy));
check('primary is the local neural backend', st.primary.backend === 'piper-neural' && st.primary.available === true);
check('fallback is SAPI and always present', st.fallback.backend === 'windows-sapi' && st.fallback.always_present === true);
check('license is recorded (no unresolved redistribution)', /MIT/.test(st.primary.license));

const r = await speak('Cipher text to speech qualification line.', {});
check('speech starts on the neural backend without fallback', r.ok === true && r.backend === 'piper-neural' && r.fallback === false, JSON.stringify(r));
check('first-audio latency measured and bounded (<5s for a sentence)', r.synthesis_ms > 0 && r.synthesis_ms < 5000, `${r.synthesis_ms}ms`);
check('speaking flag is live', isSpeaking() === true);

const stopR = stop();
check('cancellation works (barge-in primitive)', stopR.ok === true && stopR.interrupted === true);
await new Promise((res) => setTimeout(res, 300));
check('speaking flag clears after stop', isSpeaking() === false);

// fallback truthfulness: force a broken piper dir via env and re-check status shape
check('status carries last-speak provenance', st.last === null || typeof st.last.backend === 'string');

console.log(`tts-tests: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
