const fs = require('node:fs');
const p = 'E:/pc-manager/src/tui/commands.mjs';
let s = fs.readFileSync(p, 'utf8');
const impAnchor = "import { paint, strong } from './theme.mjs';";
if (!s.includes('selection.mjs')) {
  s = s.replace(impAnchor, impAnchor + "\nimport { readSelection, writeSelection, clearSelection, parseModelTarget, cloudLabel } from './selection.mjs';");
}
const oldHandler = `  async model({ args, client, mode, width }) {
    const id = String(args || '').trim().split(/\\s+/)[0];
    if (!id) {
      const r = await client.get('/api/models');
      if (!r.ok) return { lines: [errLine(mode, 'models could not be read: ' + refusalText(r))] };
      const ready = (r.data.tiers || []).filter((t) => t.ready).map((t) => t.id);
      return { lines: [noteLine(mode, 'usage: /model <tier-id>  ·  swappable now: ' + (ready.join(', ') || 'none'))] };
    }
    const r = await client.post('/api/models/swap', { tier_id: id }, { timeoutMs: 60000 });
    if (!r.ok) return { lines: [errLine(mode, 'swap refused: ' + refusalText(r))] };
    const t = (r.data && r.data.tier) || {};
    return { lines: [okLine(mode, 'swapping to ' + (t.id || id) + ' (' + (t.label || '') + ') — the engine is reloading; the daemon stays up.'), noteLine(mode, String((r.data && r.data.note) || ''))] };
  },`;
const newHandler = `  async model({ args, client, mode, width }) {
    const raw = String(args || '').trim();
    if (!raw) {
      const r = await client.get('/api/models');
      if (!r.ok) return { lines: [errLine(mode, 'models could not be read: ' + refusalText(r))] };
      const ready = (r.data.tiers || []).filter((t) => t.ready).map((t) => t.id);
      const sel = readSelection();
      const cur = sel.cloud ? 'cloud: ' + cloudLabel(sel.cloud) : 'local tier: ' + (r.data.active_tier || '—');
      return { lines: [noteLine(mode, 'usage: /model <tier-id>  |  /model cloud:<provider>:<model>  |  /model cloud:<provider>'), noteLine(mode, 'swappable tiers now: ' + (ready.join(', ') || 'none')), noteLine(mode, 'now using: ' + cur)] };
    }
    const target = parseModelTarget(raw);
    if (target.kind === 'cloud-list') {
      const r = await client.get('/api/cloud/state', { timeoutMs: 60000 });
      if (!r.ok) return { lines: [errLine(mode, 'cloud state could not be read: ' + refusalText(r))] };
      const lines = [];
      for (const d of (r.data.discovery || [])) {
        lines.push(paint(mode, 'pink', strong(mode, '  ' + d.provider + ' (' + (d.count ?? (d.models || []).length) + ')')));
        for (const m of (d.models || [])) lines.push(paint(mode, 'blue', '    /model cloud:' + d.provider + ':' + m));
      }
      if (!lines.length) lines.push(noteLine(mode, 'no cloud catalogue has been discovered yet - run /cloud or POST /api/cloud/discover {slot}'));
      return { lines };
    }
    if (target.kind === 'cloud') {
      if (!target.model) {
        const r = await client.get('/api/cloud/state', { timeoutMs: 60000 });
        if (!r.ok) return { lines: [errLine(mode, 'cloud state could not be read: ' + refusalText(r))] };
        const d = (r.data.discovery || []).find((x) => x.provider === target.provider);
        if (!d) return { lines: [errLine(mode, 'no discovered catalogue for provider ' + target.provider), noteLine(mode, 'providers with catalogues: ' + ((r.data.discovery || []).map((x) => x.provider).join(', ') || 'none'))] };
        const lines = [paint(mode, 'pink', strong(mode, '  ' + d.provider + ' models (' + (d.count ?? (d.models || []).length) + ')'))];
        for (const m of (d.models || [])) lines.push(paint(mode, 'blue', '    /model cloud:' + d.provider + ':' + m));
        return { lines };
      }
      const r = await client.get('/api/cloud/state', { timeoutMs: 60000 });
      if (!r.ok) return { lines: [errLine(mode, 'cloud state could not be read: ' + refusalText(r))] };
      const prov = (r.data.providers || []).find((x) => x.id === target.provider);
      if (!prov) return { lines: [errLine(mode, 'unknown cloud provider ' + target.provider), noteLine(mode, 'slots: ' + ((r.data.providers || []).map((x) => x.id).join(', ') || 'none'))] };
      if (!prov.enabled) return { lines: [errLine(mode, 'provider ' + target.provider + ' is off - enable it with /cloud or POST /api/cloud/provider')] };
      const d = (r.data.discovery || []).find((x) => x.provider === target.provider);
      if (!d || !(d.models || []).includes(target.model)) {
        return { lines: [errLine(mode, 'model ' + target.model + ' is not in the discovered catalogue for ' + target.provider), noteLine(mode, 'run /model cloud:' + target.provider + ' to list what is')] };
      }
      writeSelection({ cloud: { provider: target.provider, model: target.model } });
      return { lines: [okLine(mode, 'using cloud model ' + cloudLabel(target)), noteLine(mode, 'plain messages now go to POST /api/cloud/mission · /model <tier-id> returns to the local engine')] };
    }
    const id = target.id;
    const r = await client.post('/api/models/swap', { tier_id: id }, { timeoutMs: 60000 });
    if (!r.ok) return { lines: [errLine(mode, 'swap refused: ' + refusalText(r))] };
    clearSelection();
    const t = (r.data && r.data.tier) || {};
    return { lines: [okLine(mode, 'swapping to ' + (t.id || id) + ' (' + (t.label || '') + ') — the engine is reloading; the daemon stays up.'), noteLine(mode, String((r.data && r.data.note) || ''))] };
  },`;
if (!s.includes('async model({ args, client, mode, width }) {')) { console.log('model handler anchor missing'); process.exit(1); }
if (!s.includes('parseModelTarget(raw)')) {
  const start = s.indexOf('  async model({ args, client, mode, width }) {');
  const end = s.indexOf('\n  async cloud({ client, mode, width }) {', start);
  if (start < 0 || end < 0) { console.log('bounds missing', start, end); process.exit(1); }
  s = s.slice(0, start) + newHandler + s.slice(end);
  fs.writeFileSync(p, s);
  console.log('model handler replaced');
} else console.log('already replaced');
