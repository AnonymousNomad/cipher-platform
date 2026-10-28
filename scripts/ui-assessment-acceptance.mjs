// Runtime acceptance for the Collaborator Assessment, letter-gate mechanics and
// EARS UI path. Uses an isolated C: home and a seeded, read-only registry; no
// operator memory or project is touched. The display test uses a clearly
// labelled synthetic fixture, because the real personal letter is
// PENDING_OPERATOR_APPROVAL and must not be displayed.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const PW = 'E:/nodejs/node-v26.4.0-win-x64/node_modules/@playwright/cli/node_modules/playwright-core';
const { chromium } = require(PW);

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-assessment-ui-'));
fs.mkdirSync(path.join(home, 'state'), { recursive: true });

const letterPath = path.join(home, 'synthetic-letter.md');
const manifestPath = path.join(home, 'synthetic-letter-manifest.json');
const letterBytes = Buffer.from(
  '# Synthetic Gate Fixture\n\nThis synthetic fixture verifies the gated display path. It is not the personal letter.\n',
  'utf8',
);
const expectedSha = crypto.createHash('sha256').update(letterBytes).digest('hex');
const letterBuf = letterBytes;
fs.writeFileSync(letterPath, letterBytes);
fs.writeFileSync(manifestPath, JSON.stringify({
  source: letterPath,
  sha256: expectedSha,
  bytes: letterBytes.length,
  approved: true,
  release_status: 'OPERATOR_APPROVED',
  private: true,
  test_fixture: true,
  approval_note: 'Synthetic implementation-test fixture; not the personal letter.',
}, null, 2), 'utf8');
// A runtime-derived sentinel: the test never stores private letter wording in
// the repository, but can still prove that wording does not leak into status,
// logs, or chat.
const privateNeedle = letterBuf.toString('utf8')
  .split(/\r?\n/)
  .map((line) => line.trim())
  .find((line) => line.length >= 40)?.slice(0, 40) || 'PRIVATE_LETTER_CONTENT';

const project = (name, git = {}) => ({
  project_id: name,
  name,
  path: `C:\\Public\\${name}`,
  type: 'Node/JavaScript',
  provenance: { observed_at: new Date().toISOString() },
  readme: { excerpt: '# fixture' },
  git: {
    repo: true, availability: 'AVAILABLE', branch: 'main', remote: `https://example.invalid/${name}.git`,
    upstream: 'origin/main', dirty: false, tracked_changes: 0, untracked: 0, ahead: 0, behind: 0, secret_files: [],
    ...git,
  },
  build_systems: ['npm'],
  broken_build_refs: [],
});
const registry = {
  schema: 'cipher-project-registry/1',
  generated_at: new Date().toISOString(),
  roots: ['C:\\Public'],
  projects: [
    project('alpha-clean'),
    project('beta-dirty', { dirty: true, tracked_changes: 2 }),
    project('gamma-local', { remote: null, upstream: null }),
    project('delta-ahead', { ahead: 3 }),
  ],
  relationships: [],
};
fs.writeFileSync(path.join(home, 'state', 'projects.json'), JSON.stringify(registry), 'utf8');
fs.writeFileSync(path.join(home, 'state', 'initiative.json'), JSON.stringify({
  schema: 'cipher-initiative/1',
  generated_at: new Date().toISOString(),
  summary: { total: 2, by_priority: { HIGH: 1, MEDIUM: 1, LOW: 0 } },
  suggestions: [
    {
      rule: 'DIRTY_WORKTREE', title: 'Protect dirty work', priority: 'HIGH',
      finding: 'beta-dirty has uncommitted work', why_it_matters: 'uncommitted work can be lost',
      proposed_action: 'review and commit deliberately', expected_benefit: 'recoverable work',
      risks: 'none', confidence: 1, authority_required: 'OPERATOR_APPROVAL', rollback: 'none',
      evidence: [{ source: 'git status', detail: '2 tracked changes' }],
      affected_projects: [{ name: 'beta-dirty', path: 'C:\\Public\\beta-dirty' }],
    },
    {
      rule: 'NO_UPSTREAM', title: 'Publish local-only work', priority: 'MEDIUM',
      finding: 'gamma-local has no upstream', why_it_matters: 'local-only history has no remote copy',
      proposed_action: 'decide on a private remote', expected_benefit: 'backup and collaboration',
      risks: 'publishing requires authorization', confidence: 1, authority_required: 'OPERATOR_APPROVAL', rollback: 'none',
      evidence: [{ source: 'git remote', detail: 'no remote configured' }],
      affected_projects: [{ name: 'gamma-local', path: 'C:\\Public\\gamma-local' }],
    },
  ],
}), 'utf8');

process.env.CIPHER_HOME = home;
process.env.CIPHER_HOST = '127.0.0.1';
process.env.CIPHER_PORT = '8799';
process.env.CIPHER_EDITION = 'barry';
process.env.CIPHER_COLLABORATOR_ID = 'barry';
process.env.CIPHER_BARRY_LETTER_PATH = letterPath;
process.env.CIPHER_BARRY_LETTER_SHA256 = expectedSha;
process.env.CIPHER_BARRY_LETTER_MANIFEST = manifestPath;

const evidenceDir = path.resolve('artifacts', 'barry-capabilities-20261028');
fs.mkdirSync(evidenceDir, { recursive: true });

const checks = [];
function check(name, ok, detail = '') {
  checks.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
}
const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');

const { startServer } = await import('../src/server.mjs');
const { server, url } = await startServer();
let browser = null;
try {
  const base = url.replace(/\/$/, '');

  // ---- API order: gated before assessment --------------------------------
  let r = await fetch(`${base}/api/assessment`).then((x) => x.json());
  check('assessment starts NOT_READY', r.status === 'NOT_READY', r.status);

  r = await fetch(`${base}/api/edition/letter`).then((x) => x.json());
  check('letter is present but not eligible before assessment', r.available === true && r.eligible === false && r.reason === 'ASSESSMENT_NOT_COMPLETE', r.reason || 'unexpected');
  check('letter status carries no content', !('content' in r) && !JSON.stringify(r).includes(privateNeedle));

  // ---- Build the real work-evidence assessment ---------------------------
  r = await fetch(`${base}/api/assessment/refresh`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }).then((x) => x.json());
  check('assessment refresh completes', r.ok === true && r.assessment?.status === 'COMPLETE', r.assessment?.status || r.error);
  const a1 = r.assessment || {};
  check('assessment has evidence-backed strengths/risks/recommendations', (a1.summary?.strengths || 0) >= 1 && (a1.summary?.risks || 0) >= 1 && (a1.summary?.recommendations || 0) >= 1, JSON.stringify(a1.summary));
  check('assessment policy forbids personal traits and authority', a1.policy?.work_evidence_only === true && a1.policy?.personal_traits === false && a1.policy?.execution_authorized === false && a1.policy?.grants_authority === false);

  // Briefing must carry the assessment, and the Resident fast path must render it.
  r = await fetch(`${base}/api/commission/briefing`).then((x) => x.json());
  check('commission briefing includes assessment', r.ok === true && r.briefing?.assessment?.available === true, r.briefing?.assessment?.status || r.error);

  r = await fetch(`${base}/api/chat`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ message: 'what have you learned about how I work?' }) }).then((x) => x.json());
  check('Resident answers assessment route from stored evidence', String(r.reply || '').includes('evidence-backed work assessment') && !/personality disorder|health|family|religion/i.test(String(r.reply || '')), r.tool || 'no tool');
  check('assessment answer cites recommendations', /Recommendations:/.test(String(r.reply || '')));

  // ---- Private letter eligibility and exact content ----------------------
  r = await fetch(`${base}/api/edition/letter`).then((x) => x.json());
  check('letter becomes eligible after complete Barry assessment', r.eligible === true && r.assessment?.complete === true, r.reason || 'eligible');
  check('eligible status still carries no content', !('content' in r) && !JSON.stringify(r).includes(privateNeedle));

  const readRes = await fetch(`${base}/api/edition/letter/read`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  const read = await readRes.json();
  check('letter read returns exact byte-checked text', read.ok === true && read.bytes === letterBuf.length && read.sha256 === expectedSha && sha256(Buffer.from(read.content, 'utf8')) === expectedSha);
  check('letter read is not cacheable', String(readRes.headers.get('cache-control') || '').includes('no-store'));
  const evidenceAfterRead = fs.readFileSync(path.join(home, 'state', 'evidence', 'ledger.jsonl'), 'utf8');
  check('letter read event records only hash/size', evidenceAfterRead.includes(expectedSha) && !evidenceAfterRead.includes(privateNeedle));

  // ---- UI acceptance -----------------------------------------------------
  browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--no-first-run', '--no-default-browser-check', '--disable-gpu'] });
  const page = await browser.newPage({ viewport: { width: 1400, height: 950 }, deviceScaleFactor: 1 });
  const consoleErrors = [];
  page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
  page.on('pageerror', (e) => consoleErrors.push(`pageerror: ${e.message}`));
  page.on('requestfailed', (req) => consoleErrors.push(`requestfailed: ${req.url()}`));

  await page.goto(base, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForSelector('#surfaces', { timeout: 15000 });
  await page.waitForSelector('#letter-surface', { state: 'visible', timeout: 15000 });
  check('Letter surface appears only after eligible assessment', await page.isVisible('#letter-surface'));

  await page.click('button[data-surface="assessment"]');
  await page.waitForFunction(() => document.querySelector('#panel-body')?.textContent.includes('Work-evidence assessment'), null, { timeout: 15000 });
  check('Assessment panel renders work evidence', await page.locator('#panel-body').innerText().then((t) => t.includes('Work evidence only')));
  await page.screenshot({ path: path.join(evidenceDir, 'assessment-panel.png') });

  const accept = page.locator('.assessment-item button', { hasText: 'Accept' }).first();
  const acceptCount = await accept.count();
  if (acceptCount) {
    await accept.click();
    await page.waitForTimeout(800);
    const after = await fetch(`${base}/api/assessment`).then((x) => x.json());
    check('UI Accept records a collaborator correction and advances revision', after.revision > a1.revision && (after.corrections || []).some((c) => c.action === 'accept'), `revision ${after.revision}`);
  } else {
    check('UI Accept available on an active item', false, 'no active Accept button');
  }

  await page.click('#panel-close');
  await page.click('#letter-surface');
  await page.waitForFunction(() => document.querySelector('#panel-body')?.textContent.includes('Private approved letter'), null, { timeout: 15000 });
  await page.screenshot({ path: path.join(evidenceDir, 'letter-gate.png') });
  check('Letter gate shows without exposing text', !(await page.locator('#panel-body').innerText()).includes(privateNeedle));

  await page.click('#panel-body button[data-act="letter-read"]');
  await page.waitForSelector('#panel-body pre.scratch-note', { timeout: 15000 });
  const shown = await page.locator('#panel-body pre.scratch-note').innerText();
  const shownNorm = shown.replace(/\r\n/g, '\n');
  const fileNorm = letterBuf.toString('utf8').replace(/\r\n/g, '\n');
  check('UI displays the approved letter exactly', shownNorm === fileNorm);
  check('UI offers a read-again entry', (await page.locator('#panel-body button[data-act="letter-read"]').innerText()).includes('Read again'));
  check('Letter content is not in chat log', !(await page.locator('#log').innerText()).includes(privateNeedle));

  // ---- EARS UI: visible recording state, cancel, honest stop ------------
  await page.click('#panel-close');
  await page.click('#mic');
  await page.waitForFunction(() => document.querySelector('#mic')?.getAttribute('aria-pressed') === 'true', null, { timeout: 10000 });
  check('mic press shows a visible recording state', (await page.locator('#readout-detail').innerText()).includes('recording'));
  await page.screenshot({ path: path.join(evidenceDir, 'ears-recording.png') });
  await page.waitForTimeout(1200);
  await page.click('#mic');
  await page.waitForFunction(() => document.querySelector('#log')?.textContent.includes('Stopped listening'), null, { timeout: 15000 });
  check('second press cancels and reports honestly', (await page.locator('#mic').getAttribute('aria-pressed')) === 'false' || (await page.locator('#mic').getAttribute('aria-pressed')) === null);
  check('cancel message does not claim a transcript', !/I heard:/i.test(await page.locator('#log').innerText()));

  check('no browser console/page/request errors', consoleErrors.length === 0, consoleErrors.slice(0, 3).join(' | '));

  fs.writeFileSync(path.join(evidenceDir, 'assessment-ui-acceptance.json'), JSON.stringify({
    generated_at: new Date().toISOString(),
    url: base,
    checks,
    assessment: { revision: a1.revision, summary: a1.summary, evidence_basis: a1.evidence_basis, policy: a1.policy },
    letter: { sha256: expectedSha, bytes: letterBuf.length, private_content_logged: false, screenshots_before_open_only: true },
    ears: { recording_cancel_path: true, privacy: 'microphone opened briefly; no transcript printed or sent during cancel test' },
  }, null, 2));
} finally {
  try { if (browser) await browser.close(); } catch { /* closed */ }
  await new Promise((resolve) => server.close(resolve));
  fs.rmSync(home, { recursive: true, force: true });
}

const failed = checks.filter((c) => !c.ok);
console.log(`\n${failed.length ? 'CIPHER_CAPABILITY_UI_PARTIAL' : 'CIPHER_CAPABILITY_UI_ACCEPTED'} — ${checks.length - failed.length}/${checks.length}`);
if (failed.length) process.exitCode = 1;
