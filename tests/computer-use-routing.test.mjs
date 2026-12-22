// Computer-use routing: a request to DRIVE the desktop must reach the vision
// profile, which is the only profile that carries the computer_* verbs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyTask, classifyToolNeed } from '../src/task-context.mjs';

test('asking to open an application and search the web routes to vision, not web', () => {
  const m = 'Open Microsoft Edge and search the web for google, then open the Google homepage.';
  assert.equal(classifyTask(m).task_class, 'vision', 'the computer_* verbs live only in the vision profile');
  assert.equal(classifyToolNeed(m).needs_tool, true);
});

test('a plain question is not routed to vision', () => {
  assert.notEqual(classifyTask('What is the capital of Portugal?').task_class, 'vision');
});

test('asking to open the browser by name routes to vision', () => {
  assert.equal(classifyTask('Open Chrome and go to the google homepage').task_class, 'vision');
});

test('a web-research request with no desktop app still routes to web', () => {
  assert.equal(classifyTask('search the web for the latest news about google').task_class, 'web');
});
