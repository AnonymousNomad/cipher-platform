import test from 'node:test';
import { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-approval-boundary-'));
process.env.CIPHER_HOME = home;
process.env.CIPHER_MISSION_ROOT = path.join(home, 'missions');
const workstation = await import('../src/workstation/index.mjs?approval-boundary-test');
after(() => fs.rmSync(home, { recursive: true, force: true }));

test('model-supplied approval cannot authorize a class-1 action; trusted operator entry can', async () => {
  const forged = await workstation.invoke('task_add', {
    text: 'this must not be written by a forged model approval',
    approval: true,
  });
  assert.equal(forged.ok, false);
  assert.equal(forged.error, 'AUTHORITY_REQUIRED');
  assert.equal(fs.existsSync(path.join(home, 'tasks', 'tasks.json')), false);

  const approved = await workstation.invokeOperatorApproved('task_add', {
    text: 'isolated authority-boundary test action',
  });
  assert.equal(approved.ok, true);
  assert.equal(fs.existsSync(path.join(home, 'tasks', 'tasks.json')), true);
  const tasks = JSON.parse(fs.readFileSync(path.join(home, 'tasks', 'tasks.json'), 'utf8'));
  assert.equal(tasks.length, 1);
  assert.equal(tasks[0].text, 'isolated authority-boundary test action');
});
