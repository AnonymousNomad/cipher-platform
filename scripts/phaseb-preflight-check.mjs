// PHASE B STATIC PRE-FLIGHT: the tool surface the cloud model will see.
// Records the tool listing + digests BEFORE the run so the pre-registration
// cites measured facts (directive section 3: "record listing + hash").
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { COMPUTER_TOOLS, computerToolFor } from 'file:///E:/pc-manager/src/harness/computer-tools.mjs';

const sha = (p) => createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const out = {};
out.toolCount = COMPUTER_TOOLS.length;
out.toolIds = COMPUTER_TOOLS.map((t) => t.id);
const st = computerToolFor('computer_app_state');
out.appState = st ? { capability_class: st.capability_class, execution: st.execution, binding: st.binding, props: Object.keys((st.arguments && st.arguments.properties) || {}) } : null;
const act = computerToolFor('computer_app_activate');
out.activateProps = act ? Object.keys((act.arguments && act.arguments.properties) || {}) : null;
const keyTool = computerToolFor('computer_key');
out.keyDesc = keyTool ? keyTool.description : null;
out.schemaDigest = sha('E:/pc-manager/src/harness/computer-tools.mjs');
const manifestPath = 'E:/pc-manager/src/plugins/builtin/computer-use/index.mjs';
const manifest = fs.readFileSync(manifestPath, 'utf8');
out.manifestAdvertisesAppState = manifest.includes("'computer_app_state'");
out.manifestDigest = sha(manifestPath);
const reg = fs.readFileSync('E:/pc-manager/src/workstation/index.mjs', 'utf8');
out.registryHasAppState = reg.includes('computer_app_state:');
const tc = fs.readFileSync('E:/pc-manager/src/task-context.mjs', 'utf8');
out.routingHasAppState = tc.includes("'computer_app_state'");
console.log(JSON.stringify(out, null, 1));
