// THE PROMPT ESTIMATE, CALIBRATED.
//
// The platform has to know how big the prompt is BEFORE it sends it, because
// the checkpoint, the compaction trigger, the rot state and the reply allowance
// all read that number. Dividing characters by three is an estimate: MEASURED
// 2026-12-11, it over-stated a live prompt by 1.65x, so the platform compacted
// and declared the context rotten on a prompt that fitted.
//
// THE ENGINE COUNTS. Every turn the engine reports its own prompt_tokens, so
// the next turn's estimate can be CALIBRATED against a measured number instead
// of a division. The calibration is per model (a different tokenizer gives a
// different ratio) and it is reported, so a reader can see whether the number
// in the receipt was measured, calibrated, or only estimated.

import fs from 'node:fs';
import path from 'node:path';
import { homePath } from '../home.mjs';

export const PROMPT_ESTIMATE_SCHEMA = 'cipher-prompt-estimate/1';
export const DEFAULT_CHARS_PER_TOKEN = 3;
export const MIN_FACTOR = 0.2;
export const MAX_FACTOR = 5;

export function rawEstimate(messages, charsPerToken = DEFAULT_CHARS_PER_TOKEN) {
  const per = Number(charsPerToken) > 0 ? Number(charsPerToken) : DEFAULT_CHARS_PER_TOKEN;
  return (messages || []).reduce((n, m) => n + Math.ceil(String(m?.content || '').length / per) + 4, 0);
}

/**
 * The factor that turns the character estimate into the engine's own count.
 * It is null when there is nothing measured yet, and null when the measured
 * ratio is wild - a ratio that far out is a different conversation, not a
 * calibration.
 */
export function calibrationFactor(calibration = null) {
  const e = Number(calibration?.estimate);
  const a = Number(calibration?.actual);
  if (!Number.isFinite(e) || !Number.isFinite(a) || e <= 0 || a <= 0) return null;
  const factor = a / e;
  if (!Number.isFinite(factor) || factor < MIN_FACTOR || factor > MAX_FACTOR) return null;
  return Math.round(factor * 1000) / 1000;
}

export function estimatePrompt(messages, calibration = null) {
  const raw = rawEstimate(messages);
  const factor = calibrationFactor(calibration);
  return {
    schema: PROMPT_ESTIMATE_SCHEMA,
    raw,
    tokens: factor ? Math.round(raw * factor) : raw,
    factor,
    source: factor
      ? 'calibrated against the engine measured prompt count of a previous turn'
      : 'character estimate; no measured turn yet',
  };
}

export function calibrationFile() {
  return path.join(homePath('state'), 'prompt-estimate.json');
}

/**
 * THE SAME MODEL, WHATEVER FORM THE NAME TAKES. The engine's answer may name
 * the model by file name while the supervisor names it by path, so a bare
 * string comparison would throw the calibration away on every turn. Two models
 * with the same file name in different directories are still different models,
 * so two full paths must agree beyond the file name.
 */
export function sameModel(a, b) {
  if (!a || !b) return false;
  const la = String(a).toLowerCase();
  const lb = String(b).toLowerCase();
  if (la === lb) return true;
  const ba = path.basename(la);
  const bb = path.basename(lb);
  if (ba !== bb) return false;
  const pa = la.includes('/') || la.includes('\\');
  const pb = lb.includes('/') || lb.includes('\\');
  if (pa && pb) return false;
  return true;
}

/** The last measured pair, for the same model only. */
export function readPromptCalibration(file = calibrationFile(), model = null) {
  try {
    const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (!raw || typeof raw !== 'object') return null;
    if (model && raw.model && !sameModel(raw.model, model)) return null;
    const factor = calibrationFactor({ estimate: raw.estimate, actual: raw.actual });
    if (!factor) return null;
    return { model: raw.model ?? null, estimate: Number(raw.estimate) || 0, actual: Number(raw.actual) || 0, factor, at: raw.at ?? null };
  } catch {
    return null;
  }
}

/** Record what the engine actually counted, so the next turn can use it. */
export function writePromptCalibration({ model = null, estimate = 0, actual = 0 } = {}, file = calibrationFile()) {
  if (!Number.isFinite(Number(estimate)) || !Number.isFinite(Number(actual))) return null;
  if (Number(estimate) <= 0 || Number(actual) <= 0) return null;
  const record = { schema: PROMPT_ESTIMATE_SCHEMA, model: model ?? null, estimate: Math.round(Number(estimate)), actual: Math.round(Number(actual)), at: new Date().toISOString() };
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(record, null, 2) + '\n', 'utf8');
    return record;
  } catch {
    return null;
  }
}
