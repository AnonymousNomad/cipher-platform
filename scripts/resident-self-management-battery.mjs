// Resident self-management conversation battery against the live operator app.
// Each prompt is sent through the real /api/chat route; the reply and the
// deterministic tool that produced it are recorded. No tool is approved for
// mutation; this battery is read-only by construction.
import fs from 'node:fs';
import path from 'node:path';

const base = 'http://127.0.0.1:8741';
const outDir = path.resolve('artifacts', 'barry-capabilities-20261028');
fs.mkdirSync(outDir, { recursive: true });

const prompts = [
  { id: 'what_can_you_do', text: 'Cipher, what can you do?' },
  { id: 'available_tools', text: 'Show me your available tools.' },
  { id: 'enable_cyber_sop', text: 'How do I enable your Cyber SOP Harness?' },
  { id: 'why_not_working', text: 'Why isn’t this feature working?' },
  { id: 'configure_for_me', text: 'Can you configure this for me?' },
  { id: 'what_models', text: 'What models can you run on this computer?' },
  { id: 'change_microphone', text: 'How do I change your microphone?' },
  { id: 'which_permissions', text: 'Which actions require my permission?' },
  { id: 'audio_status', text: 'what is your microphone state?' },
  { id: 'audio_stt', text: 'do you have local speech-to-text?' },
  { id: 'assessment', text: 'what have you learned about how I work?' },
  { id: 'model_routes', text: 'which model should I use?' },
  { id: 'cyber_status', text: 'what is the cyber sop harness status?' },
];

const results = [];
for (const p of prompts) {
  const started = Date.now();
  const r = await fetch(`${base}/api/chat`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ message: p.text }) }).then((x) => x.json());
  results.push({
    id: p.id,
    prompt: p.text,
    tool: r.tool || null,
    state: r.state || null,
    reply: String(r.reply || ''),
    data_keys: r.data ? Object.keys(r.data) : [],
    engine: r.engine ? { run_id: r.engine.run_id, model: r.engine.model, certified: r.engine_gate?.certified ?? null } : null,
    ms: Date.now() - started,
  });
  console.log(`--- ${p.id} (${r.tool || 'model/freeform'}) ---`);
  console.log(String(r.reply || '').slice(0, 900));
}
fs.writeFileSync(path.join(outDir, 'resident-self-management.json'), JSON.stringify({ generated_at: new Date().toISOString(), base, results }, null, 2));
console.log(`\nresident self-management battery: ${results.length} prompts recorded`);
