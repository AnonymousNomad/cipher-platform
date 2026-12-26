import { PluginManager } from 'file:///E:/pc-manager/src/plugins/manager.mjs';
const mgr = new PluginManager();
await mgr.load();
await mgr.setTrust('computer-use', true);
const cu = mgr.list().find((p) => p.id === 'computer-use');
let execResult = null, execError = null;
try { execResult = await mgr.execute('computer-use', { action: 'list' }); } catch (e) { execError = String(e?.message || e); }
console.log(JSON.stringify({ id: cu.id, trusted: cu.trusted, enabled: cu.enabled, trust_required: cu.trust_required, executable: cu.executable, execOk: execResult?.ok ?? null, execCapabilityCount: execResult?.capabilities?.length ?? null, execError }, null, 1));
