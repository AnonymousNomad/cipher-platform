// IMAGE GENERATION WIRING - offline.
//
// The capability's own behaviour is pinned in tests/image-generate.test.mjs.
// This file pins the WIRING: the registry classes, the prompt hint the model
// is shown, and which task class a picture request reaches.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const TMP_HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-image-wiring-home-'));
process.env.CIPHER_HOME = TMP_HOME;

const { listCapabilities } = await import('../src/workstation/index.mjs');
const { classifyTask, selectCapabilities, TASK_PROFILES } = await import('../src/task-context.mjs');
const { argumentHint } = await import('../src/resident.mjs');

const AUTHORITY = listCapabilities().map((c) => ({ name: c.name, desc: c.desc, class: c.class }));
const BY_NAME = new Map(AUTHORITY.map((c) => [c.name, c]));

test('the registry carries image_generate as an action and image_status as a read', () => {
  const gen = BY_NAME.get('image_generate');
  const st = BY_NAME.get('image_status');
  assert.ok(gen, 'image_generate must be registered');
  assert.ok(st, 'image_status must be registered');
  assert.equal(gen.class, 1, 'a generation writes a file and spends the shared card');
  assert.equal(st.class, 0, 'the status is a fact');
  assert.match(gen.desc, /image/i);
});

test('the model is shown the one argument a generation needs, and never an output path', () => {
  assert.equal(argumentHint('image_generate'), '{"prompt":"<what the picture shows>"}');
  assert.equal(argumentHint('image_status'), '{}');
  assert.ok(!/path|file|output/i.test(argumentHint('image_generate')));
});

test('a request to make a picture is an art request; the neighbours keep their own class', () => {
  const cases = [
    ['Create an image of a blue ball', 'art'],
    ['draw a picture of a cat', 'art'],
    ['generate a seamless moss texture', 'art'],
    ['make me a sprite sheet of a knight', 'art'],
    ['render an image of a lighthouse at dusk', 'art'],
    // The neighbours: these must NOT be captured by the art signal.
    ['look at this photo', 'vision'],
    ['write code to render a texture', 'code'],
    ['find a picture of a blue ball online', 'web'],
    ['what is the weather like', 'general'],
  ];
  for (const [message, expected] of cases) {
    assert.equal(classifyTask(message).task_class, expected, message);
  }
});

test('the art profile surfaces the generation; general surfaces only the status', () => {
  const art = selectCapabilities({ taskClass: 'art', legalTools: AUTHORITY, message: 'Create an image of a blue ball' });
  assert.ok(art.names.includes('image_generate'));
  assert.ok(art.names.includes('image_status'));
  for (const name of art.names) assert.ok(BY_NAME.has(name), name + ' is not a registered capability');

  const general = selectCapabilities({ taskClass: 'general', legalTools: AUTHORITY, message: 'can you make pictures?' });
  assert.ok(general.names.includes('image_status'), 'a general request may check the fact');
  assert.ok(!general.names.includes('image_generate'), 'the action lives in the art profile');
});

test('every capability the art profile names is real, and it is not empty', () => {
  const profile = TASK_PROFILES.art;
  assert.ok(profile, 'the art profile must exist');
  assert.ok(profile.capabilities.length > 0);
  for (const name of profile.capabilities) assert.ok(BY_NAME.has(name), name + ' is not a registered capability');
});
