// Personality contract acceptance (PERSONALITY AND VOICE CONTRACT directive).
import { personality, personalityPrompt } from '../src/identity.mjs';
import fs from 'node:fs';

let passed = 0, failed = 0;
const check = (n, c, d = '') => { if (c) { passed++; console.log('  ok  ', n); } else { failed++; console.log('  FAIL', n, d); } };

console.log('Personality contract battery');
const p = personality();
check('canonical contract persisted in CipherHome (model-independent)', fs.existsSync('E:/CipherHome/identity/personality.json'));
check('primary rule present', /Truth is more useful than reassurance/.test(p.primary_rule || ''));
check('sycophancy is zero', p.calibration?.sycophancy === 0);
check('honesty/observation maxed', p.calibration?.honesty === 1 && p.calibration?.observation === 1);
check('governance supremacy recorded', /NEVER changes Authority/.test(p.governance_supremacy || ''));
check('abrasiveness bounded (never about learning/honest mistakes)', Array.isArray(p.abrasive_never));

const prompt = personalityPrompt();
check('projection is bounded (under ~1200 chars)', prompt.length < 1200, String(prompt.length));
check('projection carries name + role', /You are Cipher/.test(prompt));
check('projection carries calibration', /sycophancy 0/.test(prompt));
check('projection carries governance supremacy', /NEVER changes Authority/.test(prompt));

// model-independence: projection is sourced from the file, not code constants
{
  const raw = JSON.parse(fs.readFileSync('E:/CipherHome/identity/personality.json', 'utf8'));
  raw.primary_rule = 'TEST MARKER 12345';
  fs.writeFileSync('E:/CipherHome/identity/personality.json', JSON.stringify(raw, null, 2));
  const proj = personalityPrompt();
  check('projection follows the persisted file (identity, not model)', proj.includes('TEST MARKER 12345'));
  delete raw.primary_rule_marker;
  delete raw.primary_rule; // restore to contract default via re-seed path
  // restore the real rule (do not leave a test marker in canonical identity)
  raw.primary_rule = 'Truth is more useful than reassurance. Never change a technical judgment merely to make the operator feel better.';
  fs.writeFileSync('E:/CipherHome/identity/personality.json', JSON.stringify(raw, null, 2));
  check('canonical file restored after test', !personalityPrompt().includes('TEST MARKER'));
}

console.log(`personality-tests: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
