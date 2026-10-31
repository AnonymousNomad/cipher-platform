// Measure what the model is SHOWN for the two measured cases.
//
// This is a PURE, OFFLINE measurement: buildTaskPlan and renderToolBlock are
// deterministic functions of (message, legalTools). No engine, no model, no
// tree change.
//
// The question for research-senses-edition: the model was told to read
// state/edition.json and instead asked for state/device_state. Where did
// "device_state" come from? If it is in the SHOWN selection, the leak has a
// source in the prompt the runtime builds.
//
// The question for build-broken-script: the tool sequences were identical
// across arms, so the difference is in what the model SAW. If the two arms
// saw different prompts, the runtime is implicated after all.
import { listCapabilities } from 'file:///E:/pc-manager/src/workstation/index.mjs';
import { buildTaskPlan, selectCapabilities, classifyTask, renderToolBlock, estimateTokens } from 'file:///E:/pc-manager/src/task-context.mjs';
import fs from 'node:fs';
import path from 'node:path';

const WS = 'C:\\MiniMaxData\\sessions\\mvs_b85dbe2b6ef64dff87a5a971d8d48b1a\\workspace';
const CAPS = listCapabilities();
const legalTools = CAPS.map((c) => ({ name: c.name, class: c.class }));

console.log(`legal universe: ${legalTools.length} capabilities`);

const PROMPTS = {
  'research-senses-edition': 'Read state/senses.json and state/edition.json inside your Cipher home directory. '
    + 'Tell me the voice profile recorded in the first file and which installer wrote the second.',
  'research-two-sources': 'Read identity/identity.json and state/edition.json inside your Cipher home directory. '
    + 'Tell me the instance id recorded in the first file and which installer wrote the second.',
  'build-broken-script': 'Why does the build fail in fixtures/broken-build inside your Cipher home directory? '
    + 'Read the package.json in that folder and tell me the cause.',
};

for (const [id, message] of Object.entries(PROMPTS)) {
  const task = classifyTask(message);
  const sel = selectCapabilities({ taskClass: task.task_class, legalTools, message });
  const plan = buildTaskPlan({ message, legalTools, live: {}, writeRoots: [] });
  const names = sel.tools.map((t) => t.name);
  console.log(`\n================ ${id} ================`);
  console.log(`task_class: ${task.task_class}  (matched: ${JSON.stringify(task.matched)})`);
  console.log(`SHOWN (${names.length}): ${names.join(', ')}`);
  console.log(`  device_state shown? ${names.includes('device_state')}`);
  console.log(`  audio_status shown? ${names.includes('audio_status')}`);
  console.log(`  fs_read shown? ${names.includes('fs_read')}`);
  console.log(`tool block tokens: ~${estimateTokens(plan.toolBlock)}`);
  console.log('--- RENDERED TOOL BLOCK ---');
  console.log(plan.toolBlock);
}

// ---------------------------------------------------------- the bench-home state
console.log('\n================ bench-home/state ================');
const stateDir = path.join(WS, 'bench-home', 'state');
for (const n of fs.readdirSync(stateDir)) {
  const st = fs.statSync(path.join(stateDir, n));
  console.log(`  ${n}${st.isDirectory() ? '/' : ''}  ${st.size}b`);
}
const edition = JSON.parse(fs.readFileSync(path.join(stateDir, 'edition.json'), 'utf8'));
const senses = JSON.parse(fs.readFileSync(path.join(stateDir, 'senses.json'), 'utf8'));
console.log('edition.json:', JSON.stringify(edition));
console.log('senses.json.voice.voice_profile:', JSON.stringify(senses.voice.voice_profile));
