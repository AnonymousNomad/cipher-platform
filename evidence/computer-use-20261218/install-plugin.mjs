import { PluginManager } from 'file:///E:/pc-manager/src/plugins/manager.mjs';
const mgr = new PluginManager();
await mgr.load();
const before = mgr.list().map((p) => p.id);
const list = await mgr.installBuiltIn('computer-use');
const after = list.map((p) => ({ id: p.id, trusted: p.trusted === true, enabled: p.enabled === true, invalid: p.invalid ?? null }));
const cu = list.find((p) => p.id === 'computer-use');
console.log(JSON.stringify({ before, after, computerUse: cu ? { trusted: cu.trusted, enabled: cu.enabled, entry: cu.entry, capabilities: cu.capabilities, description: cu.description } : null }, null, 1));
