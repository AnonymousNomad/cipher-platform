// Helix adapter acceptance: mirror, provenance, supersession, bounded recall,
// persistence, secret exclusion, and no replacement of Tier-A memory.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-helix-'));
process.env.CIPHER_HOME = home;
process.env.CIPHER_EDITION = 'operator';

const memory = await import('../src/memory.mjs');
const helix = await import('../src/memory/helix-adapter.mjs');
const checks = [];
function check(name, ok, detail = '') { checks.push({ name, ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`); }

memory.addMemory({ form: 'operator', text: 'The collaborator prefers light themes.', tags: ['theme'], source: 'user', kind: 'preference', confidence: 1, evidence: 'older statement', subject: 'theme' });
await new Promise((r) => setTimeout(r, 8));
memory.addMemory({ form: 'operator', text: 'The collaborator prefers dark themes.', tags: ['theme'], source: 'user', kind: 'preference', confidence: 1, evidence: 'operator statement', subject: 'theme' });
await new Promise((r) => setTimeout(r, 8));
memory.addMemory({ form: 'sensory', text: 'A terminal window is visible on the screen.', tags: ['observation'], source: 'screen observation', kind: 'observation', confidence: 0.7, subject: 'screen' });
memory.addMemory({ form: 'working', text: 'Project alpha is on branch main.', tags: ['project:alpha'], source: 'git status', kind: 'fact', confidence: 1, evidence: 'git status', subject: 'project:alpha' });
memory.addMemory({ form: 'working', text: 'sk-thisisasecretvalue1234567890', tags: ['secret'], source: 'test', kind: 'note' });

const before = memory.retrieve('themes', 5);
check('Tier-A memory remains the working path', before.length > 0, `${before.length} hits`);
const sync = helix.sync();
check('Helix mirror syncs valid memories', sync.ok === true && sync.appended >= 4, `${sync.appended} appended`);
check('secret-like payload is rejected, not mirrored', sync.rejected >= 1 && sync.rejections.some((r) => r.error === 'HELIX_SECRET_REJECTED'));
const raw = fs.readFileSync(helix.eventFilePath(), 'utf8');
check('secret value never reaches the sidecar', !raw.includes('sk-thisisasecretvalue1234567890'));
check('events use the Helix event format', raw.includes('covert-helix-event/1'));

const st = helix.status();
check('status reports sidecar mode, not primary', st.mode === 'SIDECAR_MIRROR_NOT_PRIMARY' && st.events >= 4, JSON.stringify({ events: st.events, active: st.active }));
check('status identifies Cipher Tier-A as source of truth', /Tier-A/.test(st.source_of_truth));

const recallTheme = helix.recall('themes', { k: 5, budgetTokens: 300 });
check('recall returns provenance-bearing hits', recallTheme.selected.length >= 1 && recallTheme.selected.every((h) => h.source && h.why), `${recallTheme.selected.length} selected`);
const light = recallTheme.selected.find((h) => /light themes/.test(h.text));
const dark = recallTheme.selected.find((h) => /dark themes/.test(h.text));
check('newer fact outranks older same-subject fact', !!dark && (!light || dark.score >= light.score));
check('older same-subject fact is marked stale/demoted', !light || light.superseded === true || light.why.includes('stale'));

const tiny = helix.recall('themes', { k: 5, budgetTokens: 2 });
check('budget is enforced with rejected items', tiny.tokens_est <= 2 && tiny.rejected.length >= 1, `${tiny.tokens_est}/${tiny.budget_tokens} tokens, ${tiny.rejected.length} rejected`);

const projectRecall = helix.recall('alpha branch', { k: 5, scope: ['project'] });
check('namespace scope is honored', projectRecall.selected.every((h) => h.namespace === 'project'), projectRecall.selected.map((h) => h.namespace).join(','));
check('project tag maps to project namespace', projectRecall.selected.some((h) => /Project alpha/.test(h.text)));

// Persistence: a fresh module read sees the same sidecar (module cache is process-local,
// so read the file and assert the state is durable).
const onDisk = fs.readFileSync(helix.eventFilePath(), 'utf8').trim().split('\n').filter(Boolean);
check('mirror persists across a fresh read', onDisk.length >= 4, `${onDisk.length} events on disk`);
const syncAgain = helix.sync();
check('sync is idempotent for already-mirrored memories', syncAgain.appended === 0, `${syncAgain.appended} appended`);

const full = helix.sync({ full: true });
check('explicit full rebuild is available', full.ok === true && full.mirrored_total >= 4, `${full.mirrored_total} mirrored`);

const failed = checks.filter((c) => !c.ok);
fs.rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
console.log(`\n${failed.length ? 'HELIX_ADAPTER_PARTIAL' : 'HELIX_ADAPTER_ACCEPTED'} — ${checks.length - failed.length}/${checks.length}`);
if (failed.length) process.exitCode = 1;
