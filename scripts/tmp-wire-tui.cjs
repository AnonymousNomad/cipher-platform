
const fs = require('fs');
let p = 'E:/pc-manager/src/tui/commands.mjs';
let s = fs.readFileSync(p, 'utf8');
const a = "  { name: 'cloud', group: 'model', args: '', summary: 'cloud provider slots, ceilings and catalogues' },";
if (!s.includes(a)) { console.log('command anchor missing'); process.exit(1); }
if (!s.includes("name: 'asset3d'")) {
  s = s.replace(a, a + "\n  { name: 'asset3d', group: 'model', args: '[generate <image> [--bake]]', summary: 'local 3D asset generator (TripoSR): readiness or generate a mesh from an image' },");
}
// add handler after the cloud handler's closing? Insert before 'thinking' handler if present, else before compact
const h = "  async compact({ client, mode }) {";
if (!s.includes(h)) { console.log('handler anchor missing'); process.exit(1); }
if (!s.includes("async asset3d(")) {
  const handler = [
    "  async asset3d({ args, client, mode, width }) {",
    "    const text = String(args || '').trim();",
    "    if (!text) {",
    "      const r = await client.get('/api/assets3d/state', { timeoutMs: 90000 });",
    "      if (!r.ok) return { lines: [errLine(mode, 'asset3d state could not be read: ' + refusalText(r))] };",
    "      const s = r.data || {};",
    "      const c = s.components || {};",
    "      const rows = (s.models || []).map((m) => [m.id, m.task, m.output || '', 'mc ' + m.default_mc_resolution + ' / chunk ' + m.default_chunk_size]);",
    "      const pairs = [",
    "        ['ready', String(s.ready === true)],",
    "        ['repo', (c.repo && c.repo.present) ? 'present' : 'MISSING'],",
    "        ['weights', (c.weights && c.weights.present) ? 'present' : 'MISSING'],",
    "        ['python', (c.python && c.python.present) ? ('present' + (c.python.torch ? ' · torch ' + c.python.torch : '')) : 'MISSING'],",
    "        ['gpu', (c.gpu && c.gpu.available) ? (c.gpu.name + ' · ' + c.gpu.vram_mb + ' MB') : ('NOT AVAILABLE' + (c.gpu && c.gpu.error ? ' (' + c.gpu.error + ')' : ''))],",
    "      ];",
    "      const lines = [",
    "        ...box(mode, { title: 'LOCAL 3D GENERATOR', lines: kvLines(mode, pairs), width, frame: 'blue', accent: 'pink' }),",
    "        ...box(mode, { title: 'MODELS', lines: table(mode, { headers: ['id', 'task', 'output', 'measured placement'], rows }), width, frame: 'blue', accent: 'purple' }),",
    "        noteLine(mode, 'generate: /asset3d generate <image-path> [--bake] [--res 128]'),",
    "        noteLine(mode, 'separate Python/PyTorch runtime on E:/asset3d — not the Covert Engine text tier.'),",
    "      ];",
    "      return { lines };",
    "    }",
    "    const parts = text.split(/\\s+/);",
    "    if (parts[0] !== 'generate') return { lines: [errLine(mode, 'usage: /asset3d  or  /asset3d generate <image-path> [--bake] [--res 128]')] };",
    "    const image = parts[1];",
    "    if (!image) return { lines: [errLine(mode, 'image path required: /asset3d generate <image-path>')] };",
    "    const body = { image };",
    "    for (let i = 2; i < parts.length; i++) {",
    "      if (parts[i] === '--bake') body.bake_texture = true;",
    "      else if (parts[i] === '--res' && parts[i + 1]) { body.mc_resolution = Number(parts[i + 1]); i++; }",
    "      else if (parts[i] === '--chunk' && parts[i + 1]) { body.chunk_size = Number(parts[i + 1]); i++; }",
    "      else if (parts[i] === '--name' && parts[i + 1]) { body.output_name = parts[i + 1]; i++; }",
    "    }",
    "    const r = await client.post('/api/assets3d/generate', body, { timeoutMs: 900000 });",
    "    if (!r.ok) return { lines: [errLine(mode, 'generation refused: ' + refusalText(r))] };",
    "    const d = r.data || {};",
    "    if (d.ok !== true) return { lines: [errLine(mode, 'generation failed: ' + String(d.error || 'unknown') + (d.log ? ' · ' + String(d.log).slice(-200) : ''))] };",
    "    const m = d.mesh || {};",
    "    return { lines: [okLine(mode, 'mesh ' + m.path + ' (' + m.bytes + ' bytes, ' + m.format + ') in ' + Math.round((d.elapsed_ms || 0) / 1000) + ' s'), noteLine(mode, 'receipt ' + (d.receipt_id || '—'))] };",
    "  },",
    "",
    h,
  ].join('\n');
  s = s.replace(h, handler);
}
fs.writeFileSync(p, s);
console.log('tui patched', s.includes("name: 'asset3d'"), s.includes('async asset3d('));
