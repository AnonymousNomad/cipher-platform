// Hugging Face model scanner — compact, evidence-first.
// For each repo: identity, license, and the GGUF file sizes (and config params
// where published). Output is deliberately small so it can be read directly.
const REPOS = process.argv.slice(2);

const QUANT_ORDER = ['Q4_K_M', 'Q5_K_M', 'Q4_K_S', 'Q4_0', 'Q5_0', 'Q6_K', 'Q8_0', 'IQ4_XS', 'IQ3_XXS', 'IQ2_XXS', 'UD-Q4_K_XL', 'UD-Q4_K_M', 'UD-Q5_K_M'];

async function getJson(url) {
  const r = await fetch(url, { headers: { 'User-Agent': 'cipher-r3n-model-screen' } });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

function pickQuants(files) {
  const out = [];
  for (const f of files) {
    if (!/\.gguf$/i.test(f.rfilename)) continue;
    const q = QUANT_ORDER.find((k) => f.rfilename.includes(k));
    if (!q) continue;
    if (/-0000\d-of-/.test(f.rfilename)) continue; // sharded part, not the whole model
    out.push({ file: f.rfilename, mb: f.size != null ? +(f.size / 1048576).toFixed(0) : null, quant: q });
  }
  out.sort((a, b) => (b.mb ?? 0) - (a.mb ?? 0));
  return out.slice(0, 8);
}

const results = [];
for (const id of REPOS) {
  try {
    const m = await getJson(`https://huggingface.co/api/models/${id}?blobs=true`);
    const tags = m.tags || [];
    const license = (tags.find((t) => t.startsWith('license:')) || 'license:unknown').slice(8);
    const ggufs = pickQuants(m.siblings || []);
    let params = null;
    let arch = null;
    const cfg = (m.siblings || []).find((s) => s.rfilename === 'config.json');
    if (cfg) {
      try {
        const c = await getJson(`https://huggingface.co/${id}/raw/main/config.json`);
        params = c.num_parameters || null;
        arch = c.architectures ? c.architectures.join(',') : null;
        if (!params) {
          const est = c.hidden_size && c.num_hidden_layers && c.vocab_size
            ? Math.round((2 * c.hidden_size * c.num_hidden_layers * c.intermediate_size) / 1e9 * 100) / 100
            : null;
          if (est) params = `~${est}B (derived)`;
        }
      } catch { /* config unreadable */ }
    }
    results.push({
      id,
      likes: m.likes,
      downloads: m.downloads,
      license,
      pipeline: m.pipeline_tag,
      created: (m.createdAt || '').slice(0, 10),
      modified: (m.lastModified || '').slice(0, 10),
      params,
      transformers_architectures: arch,
      ggufs,
    });
  } catch (e) {
    results.push({ id, error: String(e && e.message ? e.message : e) });
  }
}
process.stdout.write(`${JSON.stringify(results, null, 2)}\n`);
