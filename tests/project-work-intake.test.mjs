import test from 'node:test';
import assert from 'node:assert/strict';
import { INTENTS, matchIntent } from '../src/router.mjs';

const OPENING = "How would you feel like helping work on and improve a web based video game that I've been building?";
const ACCESS_FOLLOWUP = 'But I can tell you the location of the project for you to look at and you can pull the file right?';
const intake = INTENTS.find((intent) => intent.name === 'project_work_intake');

test('vague development invitation asks for a project name or folder path', async () => {
  assert.equal(matchIntent(OPENING), 'project_work_intake');
  const result = await intake.run(null, OPENING);

  assert.match(result.reply, /game.s name.*project folder/i);
  assert.match(result.reply, /registered project list/i);
  assert.match(result.reply, /authorized project scope.*inspect read-only/i);
  assert.doesNotMatch(result.reply, /do not have access|cannot access your codebase/i);
  assert.equal(result.execution, undefined, 'intake must not claim that a tool ran');
});

test('offered location receives an accurate, bounded access explanation', async () => {
  assert.equal(matchIntent(ACCESS_FOLLOWUP), 'project_work_intake');
  const result = await intake.run(null, ACCESS_FOLLOWUP);

  assert.match(result.reply, /registered project list/i);
  assert.match(result.reply, /authorized root/i);
  assert.match(result.reply, /will not scan the whole drive/i);
  assert.match(result.reply, /start read-only/i);
  assert.equal(result.execution, undefined, 'intake must not imply inspection already happened');
});

test('ordinary discussion of web games is not routed as a work request', () => {
  assert.equal(matchIntent('I enjoy playing web-based video games with friends.'), null);
});
