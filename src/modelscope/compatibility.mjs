// THE MODELSCOPE COMPATIBILITY RULE - pure, no I/O, one-line verdict.
//
// Most decisive first:
//   GATED                    private / gated / visibility != public
//   NO PUBLISHER HASH        any selected file lacks Sha256 in the tree
//   INCOMPLETE SPLIT         every <n>-of-<N> shard present, count == header split.count
//   ARCHITECTURE NOT ADMITTED general.architecture (header) not in the engine allow-list
//   TOO LARGE                selected bytes > the ~15 GiB resident ceiling
//   FITS
//
// ModelScope tags (model_type:) are a HINT only. general.architecture read from
// the GGUF header after download is authoritative and overrides the hint.

export const COMPATIBILITY_SCHEMA = 'cipher-modelscope-compatibility/1';
export const RESIDENT_CEILING_BYTES = 15 * 1024 * 1024 * 1024;
export const ADMITTED_ARCHITECTURES = Object.freeze([
  'gemma4', 'lfm3', 'lfm2', 'qwen2', 'qwen35', 'qwen4exp', 'deepseek2', 'inkling2_loop',
]);

const SHA256_RE = /^[a-f0-9]{64}$/i;

export function formatBytes(bytes) {
  const n = Number(bytes);
  if (!Number.isFinite(n) || n < 0) return 'unknown';
  if (n >= 1024 ** 3) return (n / 1024 ** 3).toFixed(1) + ' GiB';
  if (n >= 1024 ** 2) return (n / 1024 ** 2).toFixed(1) + ' MiB';
  if (n >= 1024) return (n / 1024).toFixed(1) + ' KiB';
  return n + ' B';
}

export function isSidecar(filePath) {
  const name = String(filePath || '').split(/[\\/]/).pop() || '';
  return /^(mmproj|mtp)([-_.]|$)/i.test(name);
}

export function parseShardName(filePath) {
  const full = String(filePath || '');
  const name = full.split(/[\\/]/).pop() || '';
  const m = /^(.+)-(\d+)-of-(\d+)\.gguf$/i.exec(name);
  if (!m) return null;
  const part = Number(m[2]);
  const total = Number(m[3]);
  if (!Number.isInteger(part) || !Number.isInteger(total) || part < 1 || total < 1) return null;
  const folder = full.slice(0, Math.max(0, full.length - name.length)).replace(/[\\/]+$/, '');
  return { name, prefix: m[1], part, total, folder };
}

export function validateSplit(files, { splitHeaderCount = null } = {}) {
  const list = Array.isArray(files) ? files : [];
  const shards = [];
  for (const f of list) {
    const shard = parseShardName(f && typeof f === 'object' ? f.path : f);
    if (shard) shards.push({ file: f, shard });
  }
  const headerCount = Number.isInteger(splitHeaderCount) && splitHeaderCount > 0 ? splitHeaderCount : null;
  if (shards.length === 0) {
    if (headerCount !== null && headerCount > 1) {
      return { ok: false, reason: 'header split.count ' + headerCount + ' expects a split set but a single file was selected', shards: null, header_split_count: headerCount };
    }
    return { ok: true, split: false, shards: null, header_split_count: headerCount, reason: null };
  }
  const keys = new Set(shards.map((x) => (x.shard.folder ? x.shard.folder + '/' : '') + x.shard.prefix));
  if (keys.size > 1) {
    return { ok: false, reason: 'mixed shard sets selected: ' + [...keys].join(', '), shards: null, header_split_count: headerCount };
  }
  const totals = new Set(shards.map((x) => x.shard.total));
  if (totals.size > 1) {
    return { ok: false, reason: 'shards disagree on total count: ' + [...totals].join(' vs '), shards: null, header_split_count: headerCount };
  }
  const total = shards[0].shard.total;
  const parts = new Set(shards.map((x) => x.shard.part));
  if (parts.size !== shards.length) {
    return { ok: false, reason: 'duplicate shard number in set', shards: total, header_split_count: headerCount };
  }
  const missing = [];
  for (let i = 1; i <= total; i++) if (!parts.has(i)) missing.push(i);
  if (missing.length > 0) {
    return {
      ok: false,
      reason: (total - missing.length) + ' of ' + total + ' shards present; missing ' + missing.map((n) => String(n).padStart(5, '0')).join(', '),
      shards: total,
      header_split_count: headerCount,
    };
  }
  if (headerCount !== null && headerCount !== total) {
    return { ok: false, reason: 'header split.count ' + headerCount + ' does not match ' + total + ' shards', shards: total, header_split_count: headerCount };
  }
  return { ok: true, split: true, shards: total, header_split_count: headerCount, reason: null };
}

export function evaluateCompatibility({
  model = {},
  files = null,
  architecture = null,
  headerRead = false,
  architectureHint = null,
  splitHeaderCount = null,
  ceilingBytes = RESIDENT_CEILING_BYTES,
} = {}) {
  const ceiling = Number.isFinite(Number(ceilingBytes)) && Number(ceilingBytes) > 0 ? Number(ceilingBytes) : RESIDENT_CEILING_BYTES;
  const modelObj = model && typeof model === 'object' ? model : {};
  const fileList = Array.isArray(files) && files.length > 0 ? files : null;
  const hintRaw = architectureHint ?? modelObj.model_type ?? null;
  const hint = hintRaw ? String(hintRaw).toLowerCase() : null;
  const headerArch = architecture ? String(architecture).toLowerCase() : null;
  let selectedArch = null;
  let architectureSource = 'NONE';
  if (headerArch) {
    selectedArch = headerArch;
    architectureSource = 'HEADER';
  } else if (!headerRead && hint) {
    selectedArch = hint;
    architectureSource = 'HINT';
  }
  const sizeBytes = fileList
    ? fileList.reduce((sum, f) => sum + (Number.isFinite(Number(f && f.size)) ? Number(f.size) : 0), 0)
    : null;
  const base = {
    schema: COMPATIBILITY_SCHEMA,
    ok: false,
    verdict: null,
    verdict_line: null,
    installable: false,
    provisional: false,
    reason: null,
    architecture: selectedArch,
    architecture_source: architectureSource,
    size_bytes: sizeBytes,
    ceiling_bytes: ceiling,
    split: null,
  };
  const finish = (verdict, verdictLine, extra = {}) => ({
    ...base,
    ...extra,
    verdict,
    verdict_line: verdictLine,
    ok: verdict === 'FITS',
    installable: verdict === 'FITS',
  });

  // 1. GATED
  const visibility = modelObj.visibility === undefined || modelObj.visibility === null
    ? null
    : String(modelObj.visibility).toLowerCase();
  if (modelObj.private === true || modelObj.gated === true || (visibility && visibility !== 'public')) {
    const why = modelObj.private === true
      ? 'repository is private'
      : (modelObj.gated === true ? 'repository is gated' : 'visibility is ' + visibility);
    return finish('GATED', 'GATED — ' + why, { reason: why });
  }

  // 2. NO PUBLISHER HASH
  if (fileList) {
    const unhashed = fileList.find((f) => !f || !f.sha256 || !SHA256_RE.test(String(f.sha256)));
    if (unhashed) {
      const p = String((unhashed && (unhashed.path || unhashed.name)) || 'unnamed file');
      return finish('NO PUBLISHER HASH', 'NO PUBLISHER HASH — ' + p + ' has no Sha256', { reason: p + ' has no publisher Sha256 in the file tree' });
    }
  }

  // 3. INCOMPLETE SPLIT
  let split = null;
  if (fileList) {
    const v = validateSplit(fileList, { splitHeaderCount });
    split = {
      is_split: v.split === true,
      shards: v.shards ?? null,
      header_split_count: v.header_split_count ?? (Number.isInteger(splitHeaderCount) ? splitHeaderCount : null),
    };
    if (!v.ok) return finish('INCOMPLETE SPLIT', 'INCOMPLETE SPLIT — ' + v.reason, { reason: v.reason, split });
  }

  // 4. ARCHITECTURE NOT ADMITTED
  const admitted = selectedArch ? ADMITTED_ARCHITECTURES.includes(selectedArch) : false;
  if (headerRead) {
    if (!headerArch) {
      return finish('ARCHITECTURE NOT ADMITTED', 'ARCHITECTURE NOT ADMITTED — general.architecture missing from the GGUF header', {
        reason: 'general.architecture missing from the GGUF header', split,
      });
    }
    if (!admitted) {
      return finish('ARCHITECTURE NOT ADMITTED', 'ARCHITECTURE NOT ADMITTED — ' + headerArch + ' is not in the admitted engine set', {
        reason: headerArch + ' is not admitted; the engine admits ' + ADMITTED_ARCHITECTURES.join(', '), split,
      });
    }
  } else if (hint && !admitted) {
    return finish('ARCHITECTURE NOT ADMITTED', 'ARCHITECTURE NOT ADMITTED — ' + hint + ' (tag hint) is not in the admitted engine set', {
      reason: hint + ' (tag hint; the GGUF header is authoritative and has not been read yet) is not admitted', split,
    });
  }
  const provisional = !headerRead;

  // 5. TOO LARGE
  if (fileList && sizeBytes > ceiling) {
    return finish('TOO LARGE', 'TOO LARGE — ' + formatBytes(sizeBytes) + ' > ' + formatBytes(ceiling) + ' ceiling', {
      reason: formatBytes(sizeBytes) + ' exceeds the ' + formatBytes(ceiling) + ' resident ceiling', provisional, split,
    });
  }

  // 6. FITS
  const archLabel = selectedArch || 'architecture unverified';
  const sizeLabel = sizeBytes === null ? 'size not measured' : formatBytes(sizeBytes) + ' / ' + formatBytes(ceiling);
  const verdictLine = 'FITS — ' + sizeLabel + ' · ' + archLabel + (provisional ? ' · provisional (GGUF header not read)' : '');
  const out = finish('FITS', verdictLine, { provisional, split, reason: null });
  if (headerRead && hint && hint !== headerArch) out.note = 'ModelScope tag hint ' + hint + ' disagrees with the GGUF header ' + headerArch;
  return out;
}

export function groupQuants(files) {
  const list = Array.isArray(files) ? files : [];
  const singles = new Map();
  const splits = new Map();
  for (const raw of list) {
    if (!raw || typeof raw !== 'object') continue;
    const type = raw.type === undefined || raw.type === null ? 'blob' : String(raw.type).toLowerCase();
    if (type !== 'blob') continue;
    const p = String(raw.path || '');
    if (!/\.gguf$/i.test(p)) continue;
    const name = p.split(/[\\/]/).pop() || '';
    if (isSidecar(p)) continue;
    const shard = parseShardName(p);
    const file = {
      path: p,
      name,
      size: Number.isFinite(Number(raw.size)) ? Number(raw.size) : 0,
      sha256: raw.sha256 ? String(raw.sha256).toLowerCase() : null,
      type: 'blob',
    };
    if (shard) {
      const key = (shard.folder ? shard.folder + '/' : '') + shard.prefix;
      if (!splits.has(key)) {
        splits.set(key, { key, label: shard.prefix, kind: 'split', shards: shard.total, files: [], total_bytes: 0, incomplete: false, reason: null });
      }
      splits.get(key).files.push({ ...file, shard: { part: shard.part, total: shard.total } });
    } else {
      const stem = name.replace(/\.gguf$/i, '');
      if (!singles.has(stem)) {
        singles.set(stem, { key: stem, label: stem, kind: 'single', shards: null, files: [], total_bytes: 0, incomplete: false, reason: null });
      }
      singles.get(stem).files.push(file);
    }
  }
  const groups = [];
  for (const g of singles.values()) {
    g.files.sort((a, b) => a.path.localeCompare(b.path));
    g.total_bytes = g.files.reduce((sum, f) => sum + f.size, 0);
    groups.push(g);
  }
  for (const g of splits.values()) {
    g.files.sort((a, b) => (a.shard.part - b.shard.part) || a.path.localeCompare(b.path));
    g.total_bytes = g.files.reduce((sum, f) => sum + f.size, 0);
    const v = validateSplit(g.files);
    g.incomplete = !v.ok;
    g.reason = v.reason;
    groups.push(g);
  }
  groups.sort((a, b) => String(a.key).localeCompare(String(b.key)));
  return groups;
}

export function findQuantGroup(groups, quant) {
  const want = String(quant || '').trim().toLowerCase();
  if (!want) return null;
  const list = Array.isArray(groups) ? groups : [];
  for (const g of list) {
    if (String(g.key).toLowerCase() === want || String(g.label).toLowerCase() === want) return g;
    for (const f of g.files || []) {
      if (String(f.path).toLowerCase() === want || String(f.name).toLowerCase() === want) return g;
    }
  }
  return null;
}

const PERMISSIVE_LICENSES = new Set([
  'apache-2.0', 'mit', 'bsd-3-clause', 'cc-by-4.0', 'cc-by-sa-4.0', 'cc0-1.0',
  'gpl-2.0', 'gpl-3.0', 'lgpl-2.1', 'lgpl-3.0', 'agpl-3.0', 'ecl-2.0', 'afl-3.0',
]);

export function rankCandidates(candidates, { task = '' } = {}) {
  const want = String(task || '').trim().toLowerCase();
  const list = (Array.isArray(candidates) ? candidates : []).map((c, index) => {
    const source = c && typeof c === 'object' ? c : {};
    const tasks = Array.isArray(source.tasks) ? source.tasks.map((t) => String(t).toLowerCase()) : [];
    const verdict = source.verdict ?? (source.compatibility && source.compatibility.verdict) ?? null;
    const taskMatch = want
      ? (tasks.includes(want) ? 2 : (tasks.length === 0 ? 0 : 1))
      : (tasks.includes('text-generation') ? 1 : 0);
    const lic = String(source.license || '').toLowerCase();
    const licenseRank = PERMISSIVE_LICENSES.has(lic) ? 2 : (lic && lic !== 'other' ? 1 : 0);
    return {
      c: source,
      index,
      verdict,
      taskMatch,
      licenseRank,
      downloads: Number.isFinite(Number(source.downloads)) ? Number(source.downloads) : 0,
      likes: Number.isFinite(Number(source.likes)) ? Number(source.likes) : 0,
    };
  });
  list.sort((a, b) => {
    const aFit = a.verdict === 'FITS' ? 0 : 1;
    const bFit = b.verdict === 'FITS' ? 0 : 1;
    if (aFit !== bFit) return aFit - bFit;
    if (a.taskMatch !== b.taskMatch) return b.taskMatch - a.taskMatch;
    if (a.licenseRank !== b.licenseRank) return b.licenseRank - a.licenseRank;
    if (a.downloads !== b.downloads) return b.downloads - a.downloads;
    if (a.likes !== b.likes) return b.likes - a.likes;
    return a.index - b.index;
  });
  const fitting = list.filter((x) => x.verdict === 'FITS');
  const eligible = fitting.find((x) => x.licenseRank > 0) || null;
  let recommendedId = null;
  if (eligible) {
    const c = eligible.c;
    const reasonParts = [];
    if (want && eligible.taskMatch === 2) reasonParts.push('task match: ' + want);
    else reasonParts.push('task: ' + (Array.isArray(c.tasks) && c.tasks.length ? c.tasks.join(', ') : 'unspecified'));
    reasonParts.push('licence ' + (c.license || 'unknown'));
    reasonParts.push(String(eligible.downloads) + ' downloads');
    eligible.recommendation_reason = reasonParts.join(' · ');
    recommendedId = c.id ?? null;
  }
  const models = list.map((x) => ({
    ...x.c,
    recommended: recommendedId !== null && x.c.id === recommendedId,
    ...(x.recommendation_reason ? { recommendation_reason: x.recommendation_reason } : {}),
  }));
  return { models, recommended_id: recommendedId };
}
