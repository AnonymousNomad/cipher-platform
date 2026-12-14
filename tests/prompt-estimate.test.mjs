import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

import {
  rawEstimate, calibrationFactor, estimatePrompt, readPromptCalibration, writePromptCalibration, sameModel,
} from '../src/harness/prompt-estimate.mjs';

test('the character estimate is what it says it is', () => {
  assert.equal(rawEstimate([{ content: 'abcdef' }]), 6);
  assert.equal(rawEstimate([{ content: '' }]), 4);
});

test('a measured pair calibrates the estimate and nothing else does', () => {
  assert.equal(calibrationFactor({ estimate: 6082, actual: 3696 }), 0.608);
  assert.equal(calibrationFactor({ estimate: 0, actual: 100 }), null);
  assert.equal(calibrationFactor({ estimate: 100, actual: 0 }), null);
  assert.equal(calibrationFactor({}), null);
  assert.equal(calibrationFactor({ estimate: 100, actual: 9000 }), null, 'a wild ratio is not a calibration');
});

test('the calibrated estimate says where its number came from', () => {
  const uncalibrated = estimatePrompt([{ content: 'x'.repeat(900) }]);
  assert.equal(uncalibrated.factor, null);
  assert.equal(uncalibrated.tokens, uncalibrated.raw);
  assert.match(uncalibrated.source, /no measured turn yet/);
  const calibrated = estimatePrompt([{ content: 'x'.repeat(900) }], { estimate: 6082, actual: 3696 });
  assert.equal(calibrated.factor, 0.608);
  assert.equal(calibrated.tokens, Math.round(calibrated.raw * 0.608));
  assert.match(calibrated.source, /calibrated/);
});

test('the same model is recognised whatever form the name takes', () => {
  // The engine names the model by FILE NAME and the supervisor names it by
  // PATH, so a bare name and a path with the same file name are one model.
  assert.equal(sameModel('gemma-4-E4B-it.gguf', 'E:/models/gemma4-e4b/gemma-4-E4B-it.gguf'), true);
  assert.equal(sameModel('E:/a/gemma-4-E4B-it.gguf', 'G:/b/gemma-4-E4B-it.gguf'), false, 'two paths that differ are two models');
  assert.equal(sameModel('a.gguf', 'b.gguf'), false);
  assert.equal(sameModel(null, 'a.gguf'), false);
});

test('the measured pair survives a round trip through the store', () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-estimate-')), 'prompt-estimate.json');
  assert.equal(readPromptCalibration(file, 'gemma'), null);
  const written = writePromptCalibration({ model: 'gemma', estimate: 6082, actual: 3696 }, file);
  assert.equal(written.actual, 3696);
  const read = readPromptCalibration(file, 'gemma');
  assert.equal(read.factor, 0.608);
  assert.equal(readPromptCalibration(file, 'a-different-model'), null, 'another model has another tokenizer');
});

test('a cold conversation in the same model and home reuses the stored calibration', () => {
  // The store is per MODEL/HOME, not per conversation. Prove it across a fresh
  // process: the new conversation has no in-memory predecessor, but it does have
  // the measured pair written by the earlier one. Only a cold model/home starts raw.
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-estimate-cold-')), 'prompt-estimate.json');
  writePromptCalibration({ model: 'gemma', estimate: 6082, actual: 3696 }, file);
  const moduleUrl = new URL('../src/harness/prompt-estimate.mjs', import.meta.url).href;
  const source = [
    "import { readPromptCalibration, estimatePrompt } from '" + moduleUrl + "';",
    'const c = readPromptCalibration(' + JSON.stringify(file) + ", 'gemma');",
    "const e = estimatePrompt([{ content: 'x'.repeat(900) }], c);",
    'const different = readPromptCalibration(' + JSON.stringify(file) + ", 'other');",
    'console.log(JSON.stringify({ factor: c?.factor, tokens: e.tokens, source: e.source, different }));',
  ].join(' ');
  const fresh = spawnSync(process.execPath, ['-e', source], { encoding: 'utf8', timeout: 30000 });
  assert.equal(fresh.status, 0, fresh.stderr);
  const result = JSON.parse(fresh.stdout);
  assert.equal(result.factor, 0.608);
  assert.equal(result.tokens, estimatePrompt([{ content: 'x'.repeat(900) }], { estimate: 6082, actual: 3696 }).tokens);
  assert.match(result.source, /calibrated/);
  assert.equal(result.different, null, 'a different model must not inherit the calibration');
});
