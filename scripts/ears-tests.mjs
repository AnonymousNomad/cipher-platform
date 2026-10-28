// EARS acceptance probe. Proves the local STT backend is real, that batch
// transcription works, that a microphone can be opened, and that cancellation
// stops the live child process. Microphone transcripts are never printed.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-ears-'));
process.env.CIPHER_HOME = home;

const audio = await import('../src/capabilities/audio.mjs');

const results = [];
function record(name, ok, detail) {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
}

const delay = (ms) => new Promise((r) => setTimeout(r, ms));

const source = fs.readFileSync(new URL('../src/capabilities/audio.mjs', import.meta.url), 'utf8');
record('no network egress in EARS source', !/\bfetch\s*\(|https?:\/\/|axios|curl\.exe|Invoke-WebRequest/i.test(source));

const st = await audio.status();
record('local STT backend detected', st.stt_available && !!st.stt_backend, `${st.stt_backend} · ${st.whisper_model}`);
record('model present', !!st.whisper_model && fs.existsSync(st.whisper_model), st.whisper_model || 'none');
record('marked local_only', st.local_only === true);
record('no live recording at rest', st.recording?.active === false);

const fixture = 'C:\\CipherModels\\whisper\\test.wav';
assert.ok(fs.existsSync(fixture), `missing fixture ${fixture}`);
const t0 = Date.now();
const tr = await audio.transcribe({ filePath: fixture });
record('batch transcription returns text', tr.ok === true && typeof tr.transcript === 'string' && tr.transcript.length > 0, `${Date.now() - t0}ms · ${tr.backend} · ${JSON.stringify(tr.transcript).slice(0, 60)}`);

const idleCancel = audio.cancelListening();
record('cancel is honest when idle', idleCancel.ok === false && idleCancel.error === 'NOT_LISTENING');

// Open the microphone briefly, then cancel mid-capture. This proves the
// visible-stop path actually kills the capture child.
let cancelled = null;
const pending = audio.listen_once({ duration_s: 10 });
for (let i = 0; i < 24 && !cancelled; i += 1) {
  await delay(250);
  const c = audio.cancelListening();
  if (c.ok) cancelled = c;
}
const stopped = await pending;
record('cancel stops live microphone capture', cancelled?.ok === true && stopped.error === 'CANCELLED', cancelled ? cancelled.phase : 'cancel never accepted');
record('no recording remains after cancel', audio.listeningState().active === false);

// One short real microphone capture. We assert the capture path ran; whether
// ambient audio contains speech is not a failure (NO_TRANSCRIPT is honest).
const mic = await audio.listen_once({ duration_s: 2 });
const captureRan = mic.ok === true || mic.error === 'NO_TRANSCRIPT';
record('microphone capture + local STT path executes', captureRan, mic.ok ? `transcribed (${mic.stt_ms}ms, ${mic.backend})` : mic.error);
record('microphone result is local only', mic.local_only === true);
if (mic.ok) record('microphone transcript is non-empty', typeof mic.transcript === 'string' && mic.transcript.length > 0, `chars=${mic.transcript.length}`);

const failed = results.filter((r) => !r.ok);
fs.rmSync(home, { recursive: true, force: true });
console.log(`\n${failed.length ? 'EARS_PARTIAL' : 'EARS_ACCEPTED'} — ${results.length - failed.length}/${results.length} checks`);
if (failed.length) process.exitCode = 1;
