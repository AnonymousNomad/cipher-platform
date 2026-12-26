const fs = require('node:fs');
const p = 'E:/pc-manager/src/tui/main.mjs';
let s = fs.readFileSync(p, 'utf8');
// 1. import
const imp = "import { createClient, openEvents, TURN_TIMEOUT_MS } from './client.mjs';";
if (!s.includes("from './selection.mjs'")) s = s.replace(imp, imp + "\nimport { readSelection, cloudLabel } from './selection.mjs';");
// 2. refreshContext: attach cloud selection
const a2 = "    if (mo.ok && mo.data) {\n      tier = String(mo.data.live_tier || mo.data.active_tier || '');";
if (!s.includes('ctx.cloud = sel.cloud')) {
  const b2 = "    const sel = readSelection();\n    ctx.cloud = sel.cloud || null;\n    if (mo.ok && mo.data) {\n      tier = String(mo.data.live_tier || mo.data.active_tier || '');";
  if (!s.includes(a2)) { console.log('a2 missing'); process.exit(1); }
  s = s.replace(a2, b2);
  // 3. after ctx.engine set in refreshContext, override display when cloud selected
  const a3 = "      reason: e.reason || null,\n    };\n  } catch (error) {";
  const b3 = "      reason: e.reason || null,\n    };\n    if (ctx.cloud) {\n      ctx.engine = { ...ctx.engine, tier: cloudLabel(ctx.cloud), model: 'cloud:' + ctx.cloud.provider + '/' + ctx.cloud.model, cloud: ctx.cloud };\n    }\n  } catch (error) {";
  if (!s.includes(a3)) { console.log('a3 missing'); process.exit(1); }
  s = s.replace(a3, b3);
}
// 4. sendTurn: route to cloud when selected
const a4 = "  const res = await client.post('/api/chat', { message: text }, { timeoutMs: TURN_TIMEOUT_MS });";
const b4 = "  let res;\n  const sel = (ctx && ctx.cloud) || readSelection().cloud || null;\n  if (sel && sel.provider && sel.model) {\n    res = await client.post('/api/cloud/mission', { provider: sel.provider, model: sel.model, objective: text, acceptance_criteria: ['the reply answers: ' + String(text).slice(0, 120)] }, { timeoutMs: TURN_TIMEOUT_MS });\n    res = cloudMissionToTurn(res, sel);\n  } else {\n    res = await client.post('/api/chat', { message: text }, { timeoutMs: TURN_TIMEOUT_MS });\n  }";
if (!s.includes('cloudMissionToTurn')) {
  if (!s.includes(a4)) { console.log('a4 missing'); process.exit(1); }
  s = s.replace(a4, b4);
  // 5. add cloudMissionToTurn helper before renderTurn
  const a5 = "// The rendered reply panel for a turn body.";
  const b5 = `// A cloud mission response mapped to the chat turn body shape the renderer reads.
// Honest fields only: the reply is run.text when the provider answered; the mark
// carries the provider/model and elapsed time; NOT_A_MODEL_RESULT is shown as a
// failure, never as an empty success.
export function cloudMissionToTurn(res, sel) {
  const d = (res && res.data && typeof res.data === 'object') ? res.data : {};
  const run = d.run || {};
  const honesty = d.honesty || {};
  const label = 'cloud:' + sel.provider + '/' + sel.model;
  const text = typeof run.text === 'string' && run.text.trim() ? run.text.trim() : '';
  const answered = run.model_result === 'REAL_MODEL_RESULT' && text.length > 0;
  const elapsedMs = run.started_at && run.finished_at ? Math.max(0, new Date(run.finished_at) - new Date(run.started_at)) : null;
  const usage = (honesty.usage && typeof honesty.usage === 'object') ? honesty.usage : (run.usage || null);
  const body = {
    intent: 'model',
    state: answered ? 'idle' : 'concerned',
    reply: answered ? text : ('NO MODEL ANSWER — ' + String((d.mission && d.mission.error) || (honesty.provider_refusal && honesty.provider_refusal.error) || d.error || (res && res.error) || 'unknown refusal') + ' · ' + String((honesty.provider_refusal && honesty.provider_refusal.detail) || '')),
    mark: {
      model: label,
      summary: answered
        ? [label, elapsedMs !== null ? (Math.round(elapsedMs / 100) / 10) + 's' : null, usage && usage.total != null ? usage.total + ' tok' : null].filter(Boolean).join(' · ')
        : (label + ' · NOT A MODEL RESULT'),
    },
    cloud: { provider: sel.provider, model: sel.model, run_id: run.run_id || null, model_result: run.model_result || null, honesty },
  };
  if (!answered) body.failure = { kind: String((d.mission && d.mission.error) || (honesty.provider_refusal && honesty.provider_refusal.error) || 'CLOUD_MISSION_FAILED'), headline: String((honesty.provider_refusal && honesty.provider_refusal.detail) || d.error || (res && res.error) || '') };
  return res && res.ok === false ? { ...res, data: body } : { ok: true, status: 200, data: body };
}

// The rendered reply panel for a turn body.`;
  if (!s.includes(a5)) { console.log('a5 missing'); process.exit(1); }
  s = s.replace(a5, b5);
  fs.writeFileSync(p, s);
  console.log('main.mjs patched');
} else console.log('already patched');
