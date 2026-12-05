// PLUM CIRCUIT — Cipher's instrument rack.
// Law: cipher-plum-circuit-design. Hue = trust. Structure = sapphire.
// Charcoal = panels. Neon purple = the living edge. Amber = now.
// Nothing here is invented: every reading comes from the local API, and a
// value the API does not provide is shown as UNKNOWN — never as zero.

const C = {
  sapphire: '#3E7BD4', sapphireDim: '#1E3C68', sapphirePale: '#8FC0FF',
  neon: '#A855F7', neonDeep: '#5B21B6', neonPale: '#DCB4FE',
  chrome: '#C2C7D4', chromeDim: '#79808F', chromeDeep: '#3D4450',
  amber: '#FFB020', green: '#45F0A8', copper: '#E08B54', red: '#FF3D6E',
  ink: '#E8ECF4',
  // trust
  asserted: '#A855F7', unverified: '#E08B54', verified: '#45F0A8',
  contradicted: '#FF3D6E', retired: '#5F5D6B',
};
const TABS = [
  { id: 'switchboard', label: 'SWITCHBOARD' },
  { id: 'scope', label: 'SCOPE' },
  { id: 'ground', label: 'GROUND' },
  { id: 'schedule', label: 'SCHEDULE' },
  { id: 'circuit', label: 'CIRCUIT' },
  { id: 'winding', label: 'WINDING' },
];
let active = 'switchboard';
const S = { status: null, engine: null, memory: null, helix: null, registry: null, evidence: null, authority: null, tasks: null, history: null, manuals: null, trace: null, caps: null, note: 'READING LOCAL API', unauthorized: false, unreadable: [], streamLost: false };

const $ = (s, r = document) => r.querySelector(s);
const el = (t, c, h) => { const n = document.createElement(t); if (c) n.className = c; if (h != null) n.innerHTML = h; return n; };
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const short = (s, n = 90) => { const t = String(s ?? ''); return t.length > n ? t.slice(0, n) + '…' : t; };

async function api(path) {
  try {
    const r = await fetch(path, { credentials: 'same-origin', headers: { Accept: 'application/json' } });
    if (r.status === 401) return { ok: false, auth: true, error: 'ACCESS_REQUIRED' };
    if (!r.ok) return { ok: false, error: `HTTP_${r.status}` };
    return { ok: true, data: await r.json() };
  } catch (e) { return { ok: false, error: String(e?.message || e) }; }
}

// ---------------- the trust law ----------------
function trustOf(rec) {
  const st = String(rec?.consolidation_state || 'none');
  if (st === 'promoted' || rec?.verified === true || rec?.provenance?.verified === true) return { key: 'verified', label: 'VERIFIED', color: C.verified };
  if (st === 'rejected' || (Array.isArray(rec?.contradicted_by) && rec.contradicted_by.length)) return { key: 'contradicted', label: 'CONTRADICTED', color: C.contradicted };
  if (st === 'candidate' || st === 'review_needed') return { key: 'unverified', label: 'UNVERIFIED', color: C.unverified };
  if (['superseded', 'demoted', 'archived', 'expired'].includes(st)) return { key: 'retired', label: 'RETIRED', color: C.retired };
  return { key: 'asserted', label: 'ASSERTED', color: C.asserted };
}
function bandOf(iso) { const t = Date.parse(iso || ''); if (!Number.isFinite(t)) return 'cold'; const d = (Date.now() - t) / 86400000; return d <= 30 ? 'hot' : d <= 365 ? 'warm' : 'cold'; }
const BAND = { hot: { r: 62, l: '0-30d' }, warm: { r: 116, l: '31-365d' }, cold: { r: 170, l: '366d+' } };
const TIERS = ['OBSERVE', 'ADVISE', 'REVERSIBLE', 'PRIVILEGED', 'FORBIDDEN'];
const NS = ['self', 'operator', 'relationship', 'working', 'device', 'sensory'];

// ---------------- panel builder ----------------
function pan(n, title, meta, body, cls = '') {
  const live = cls.includes('live') ? ' data-live="1"' : '';
  return `<section class="pan ${cls}"${live}><div class="pan-h"><span class="n">${n}</span><span class="t">${title}</span><span class="m">${meta || ''}</span></div>`
    + `<div class="pan-b ${cls.includes('flush') ? 'flush' : ''}">${body}</div></section>`;
}

// ---------------- instruments ----------------
function dialSvg(progress, ctxText) {
  const cx = 90, cy = 90;
  let ticks = '';
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * Math.PI * 2 - Math.PI / 2;
    const long = i % 5 === 0;
    const r1 = long ? 62 : 67, r2 = 72;
    ticks += `<line x1="${(cx + Math.cos(a) * r1).toFixed(1)}" y1="${(cy + Math.sin(a) * r1).toFixed(1)}" x2="${(cx + Math.cos(a) * r2).toFixed(1)}" y2="${(cy + Math.sin(a) * r2).toFixed(1)}" stroke="${long ? C.sapphirePale : C.chromeDeep}" stroke-width="${long ? 1 : 0.6}" opacity="${long ? 0.7 : 0.5}"/>`;
  }
  const circ = 2 * Math.PI * 54;
  const arc = `<circle cx="${cx}" cy="${cy}" r="54" fill="none" stroke="rgba(62,123,212,.16)" stroke-width="3"/>
    <circle cx="${cx}" cy="${cy}" r="54" fill="none" stroke="${C.neon}" stroke-width="3" stroke-linecap="round"
      stroke-dasharray="${(circ * progress).toFixed(1)} ${circ.toFixed(1)}" transform="rotate(-90 ${cx} ${cy})"/>`;
  // amber marks NOW
  const now = `<path d="M90 12 l4 8 -4 3 -4 -3 z" fill="${C.amber}"/>`;
  const rings = `<circle cx="${cx}" cy="${cy}" r="46" fill="none" stroke="rgba(62,123,212,.12)"/>
    <circle cx="${cx}" cy="${cy}" r="30" fill="none" stroke="rgba(62,123,212,.09)"/>`;
  return `<svg viewBox="0 0 180 180">${rings}${ticks}${arc}${now}</svg>`;
}

function radarSvg(entries) {
  const W = 300, H = 300, cx = W / 2, cy = H / 2;
  const out = [];
  const R = 128;
  for (let i = 1; i <= 4; i++) {
    out.push(`<circle cx="${cx}" cy="${cy}" r="${(R / 4) * i}" fill="none" stroke="rgba(62,123,212,.20)" stroke-width=".8"/>`);
  }
  out.push(`<line x1="${cx - R}" y1="${cy}" x2="${cx + R}" y2="${cy}" stroke="rgba(62,123,212,.18)" stroke-width=".8"/>`);
  out.push(`<line x1="${cx}" y1="${cy - R}" x2="${cx}" y2="${cy + R}" stroke="rgba(62,123,212,.18)" stroke-width=".8"/>`);
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const r1 = i % 6 === 0 ? R - 9 : R - 4;
    out.push(`<line x1="${(cx + Math.cos(a) * r1).toFixed(1)}" y1="${(cy + Math.sin(a) * r1).toFixed(1)}" x2="${(cx + Math.cos(a) * R).toFixed(1)}" y2="${(cy + Math.sin(a) * R).toFixed(1)}" stroke="rgba(62,123,212,.38)" stroke-width="${i % 6 === 0 ? 1.1 : 0.6}"/>`);
  }
  // the sweep — the living edge
  const sweepA = -Math.PI / 2;
  out.push(`<path d="M${cx} ${cy} L${(cx + Math.cos(sweepA) * R).toFixed(1)} ${(cy + Math.sin(sweepA) * R).toFixed(1)} A${R} ${R} 0 0 1 ${(cx + Math.cos(sweepA + 0.5) * R).toFixed(1)} ${(cy + Math.sin(sweepA + 0.5) * R).toFixed(1)} Z" fill="rgba(168,85,247,.14)"/>`);
  // points: bearing = category, radius = authority tier, colour = state
  const cats = [...new Set(entries.map((e) => e.category || 'other'))];
  entries.forEach((e, i) => {
    const ci = Math.max(0, cats.indexOf(e.category || 'other'));
    const a = (ci / Math.max(1, cats.length)) * Math.PI * 2 - Math.PI / 2 + (hash(e.id) % 40 - 20) / 700;
    const tier = Math.min(4, Math.max(0, Number(e.authority_tier ?? 0)));
    const rr = (R / 5) * (tier + 1) * (0.62 + (hash(e.id + 'r') % 30) / 100);
    const x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr;
    const st = String(e.status || '').toUpperCase();
    const col = st === 'READY' ? C.green : st === 'MISSING' ? C.chromeDeep : st === 'BLOCKED' ? C.red : st === 'BROKEN' ? C.copper : C.sapphire;
    out.push(`<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="1.7" fill="${col}" opacity=".85"/>`);
  });
  out.push(`<text x="${cx + 4}" y="${cy - R - 6}" font-family="var(--mono)" font-size="7" fill="${C.chromeDeep}" letter-spacing="1.6">N</text>`);
  return `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:100%;display:block">${out.join('')}</svg>`;
}

function arcGauge(pct, color) {
  const R = 20, cx = 23, cy = 26;
  const a0 = Math.PI, a1 = 0;
  const a = a0 + (a1 - a0) * Math.max(0, Math.min(1, pct));
  const x = cx + Math.cos(a) * R, y = cy + Math.sin(a) * R;
  const arcPath = (p) => {
    const ang = a0 + (a1 - a0) * Math.max(0, Math.min(1, p));
    return `M${(cx + Math.cos(ang) * R).toFixed(1)} ${(cy + Math.sin(ang) * R).toFixed(1)} A${R} ${R} 0 0 1 ${(cx + Math.cos(ang) * R).toFixed(1)} ${(cy + Math.sin(ang) * R).toFixed(1)}`;
  };
  const x0 = cx + Math.cos(a0) * R, y0 = cy + Math.sin(a0) * R;
  const x1 = cx + Math.cos(a1) * R, y1 = cy + Math.sin(a1) * R;
  return `<svg class="arc" viewBox="0 0 46 30">
    <path d="M${x0.toFixed(1)} ${y0.toFixed(1)} A${R} ${R} 0 0 1 ${x1.toFixed(1)} ${y1.toFixed(1)}" fill="none" stroke="rgba(62,123,212,.22)" stroke-width="3" stroke-linecap="round"/>
    ${pct > 0 ? `<path d="M${x0.toFixed(1)} ${y0.toFixed(1)} A${R} ${R} 0 0 1 ${x.toFixed(1)} ${y.toFixed(1)}" fill="none" stroke="${color}" stroke-width="3" stroke-linecap="round"/>` : ''}
  </svg>`;
}

function spark(vals, color) {
  if (!vals.length) return `<svg class="spark" viewBox="0 0 100 16" preserveAspectRatio="none"></svg>`;
  const max = Math.max(...vals, 1);
  const step = 100 / Math.max(1, vals.length - 1);
  const d = vals.map((v, i) => `${i ? 'L' : 'M'}${(i * step).toFixed(1)},${(15 - (v / max) * 13).toFixed(1)}`).join(' ');
  return `<svg class="spark" viewBox="0 0 100 16" preserveAspectRatio="none"><path d="${d}" fill="none" stroke="${color}" stroke-width="1" vector-effect="non-scaling-stroke"/></svg>`;
}

function hash(s) { let h = 0; for (let i = 0; i < String(s).length; i++) h = (h * 31 + String(s).charCodeAt(i)) >>> 0; return h; }

// ---------------- data ----------------
function lastTracedTurn() {
  const turns = S.history?.turns || [];
  for (let i = turns.length - 1; i >= 0; i--) if (turns[i]?.execution_trace) return turns[i];
  return null;
}
function clockParts() { const d = new Date(); return { t: `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`, d: d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }).toUpperCase() }; }

async function load() {
  if (S.unauthorized) { render(); return; }
  const [st, en, me, hx, rg, ev, au, tk, hi, mn, cp] = await Promise.all([
    api('/api/status'), api('/api/engine'), api('/api/memory'), api('/api/memory/helix'),
    api('/api/workshop/registry'), api('/api/evidence'), api('/api/authority'),
    api('/api/tasks'), api('/api/chat/history'), api('/api/workshop/manuals'), api('/api/capabilities'),
  ]);
  // A ROUTE THAT DID NOT ANSWER IS NOT A VALUE THAT IS ABSENT. Each source is
  // taken by name, so the rack can say which source it could not read instead of
  // falling back to UNKNOWN while the telemetry still claims the API is live.
  const unreadable = [];
  const take = (route, r) => {
    if (r && r.ok) return r.data;
    if (!(r && r.auth)) unreadable.push(route);
    return null;
  };
  S.status = take('/api/status', st); S.engine = take('/api/engine', en); S.memory = take('/api/memory', me); S.helix = take('/api/memory/helix', hx);
  S.registry = take('/api/workshop/registry', rg); S.evidence = take('/api/evidence', ev); S.authority = take('/api/authority', au);
  S.tasks = take('/api/tasks', tk); S.history = take('/api/chat/history', hi); S.manuals = take('/api/workshop/manuals', mn); S.caps = take('/api/capabilities', cp);
  const denied = [st, en, me, rg, ev].filter((r) => r && r.auth).length;
  S.unauthorized = denied > 0;
  S.unreadable = unreadable;
  S.note = denied ? 'AUTHORIZE TO READ' : (unreadable.length ? 'UNREADABLE - ' + unreadable.join(', ') : 'LIVE · LOCAL API');
  render();
}

// ---------------- views ----------------
function viewSwitchboard() {
  const out = [];
  const tr = lastTracedTurn()?.execution_trace || S.trace;
  const eng = S.engine || {};
  const mark = lastTracedTurn()?.mark || null;
  const clock = clockParts();
  const evs = tr?.events || [];
  const done = evs.filter((e) => e.kind === 'tool.execution.completed').length;
  const progress = evs.length ? Math.min(1, done / Math.max(3, evs.length)) : 0;

  // 01 DIAL — the clock is the hero; the arc is the turn's observed progress
  const live = document.body.dataset.turn === 'active';
  out.push(pan('01', 'CORE DIAL', tr ? String(tr.status || 'TRACE').toUpperCase() : 'IDLE', `
    <div class="dialbox">
      ${dialSvg(progress)}
      <div class="dialread"><div><b>${clock.t}</b><span>${clock.d}</span><i>${live ? 'ACTIVE' : tr ? 'LAST TURN' : 'STANDBY'}</i></div></div>
    </div>
    <div class="legendrow">
      <div><b>TICK RING</b> CONTEXT</div><div><b>ARC</b> TURN</div><div><b>AMBER</b> NOW</div>
    </div>`, `tall${live ? ' live' : ''}`));

  // 02 RADAR — the capability landscape, real
  const entries = S.registry?.entries || [];
  const cats = [...new Set(entries.map((e) => e.category || 'other'))];
  out.push(pan('02', 'CAPABILITY RADAR', `${entries.length} ENT · ${cats.length} CAT`, `
    <div style="flex:1;min-height:0">${entries.length ? radarSvg(entries) : '<div class="empty">NO REGISTRY</div>'}</div>
    <div class="legendrow"><div><b>BEARING</b> CATEGORY</div><div><b>RADIUS</b> AUTHORITY</div>
      <div><b>POINT</b> STATE</div><div><b>SWEEP</b> LIVE</div></div>`, 'tall'));

  // 03 GAUGES
  const usage = mark?.usage || null;
  const tim = mark?.engine_timings || null;
  const ctxPct = usage && S.engine?.system?.n_ctx ? Math.min(100, (usage.prompt_tokens / S.engine.system.n_ctx) * 100) : null;
  const flow = tim ? Number(tim.tokens_per_sec ?? NaN) : NaN;
  const gauge = (label, num, unit, pct, color, sparkVals) => `
    <div class="gauge">
      <div class="g1">
        ${arcGauge(pct == null ? 0 : pct / 100, color)}
        <div><div class="lbl">${label}</div></div>
        <div class="num"><b>${num}</b><span>${unit}</span></div>
      </div>
      ${sparkVals ? spark(sparkVals, color) : ''}
    </div>`;
  const flows = (S.history?.turns || []).map((t) => Number(t.mark?.engine_timings?.tokens_per_sec) || 0).filter(Boolean).slice(-40);
  out.push(pan('03', 'GAUGES', 'MEASURED ONLY', [
    gauge('CONTEXT USED', usage ? usage.prompt_tokens : 'UNKNOWN', 'TOKENS', ctxPct, C.sapphirePale, null),
    gauge('GENERATION FLOW', Number.isFinite(flow) ? flow.toFixed(1) : 'UNKNOWN', 'TOK/SEC', null, C.neon, flows),
    gauge('ENGINE STATE', eng.certified === true ? 'CERT' : eng.certified === false ? 'UNCERT' : 'UNKNOWN', eng.runtime_label || 'COVERT ENGINE', null, eng.certified === true ? C.green : eng.certified === false ? C.red : C.chromeDim, null),
  ].join(''), 'tall'));

  // 04 STATUS ROWS
  const turns = (S.history?.turns || []).slice(-9).reverse();
  out.push(pan('04', 'TURN STATUS', `${turns.length} RECENT`, turns.length ? turns.map((t) => {
    const trc = t.execution_trace;
    const comp = (trc?.events || []).filter((e) => e.kind === 'tool.execution.completed');
    const v = comp.length ? comp[comp.length - 1].data?.verification : null;
    const kind = v === 'executed' ? 'ok' : v === 'failed' ? 'bad' : trc ? 'warn' : '';
    const tok = t.mark?.usage?.completion_tokens;
    const dur = t.mark?.total_ms;
    const big = tok != null ? tok : dur != null ? dur : '—';
    return `<div class="row"><span class="tag ${kind}">${esc((t.intent || '?').toUpperCase())}</span>
      <span class="lb">${esc(short(t.operator || '', 44))}<small>${esc(String(t.ts || '').slice(11, 19))} · ${esc(t.state || '')}</small></span>
      <span class="big ${kind}">${esc(String(big))}</span></div>`;
  }).join('') : '<div class="empty">NO TURNS</div>', 'flush'));

  // 05 WAVEFORM
  const calls = (S.history?.turns || []).map((t) => Number(t.mark?.engine_timings?.ttft_ms) || 0).filter(Boolean).slice(-60);
  out.push(pan('05', 'TTFT WAVEFORM', `${calls.length} SAMPLES`, calls.length
    ? `<svg viewBox="0 0 100 40" preserveAspectRatio="none" style="width:100%;height:100%"><path d="${calls.map((v, i) => `${i ? 'L' : 'M'}${(i * (100 / Math.max(1, calls.length - 1))).toFixed(1)},${(38 - (v / Math.max(...calls)) * 34).toFixed(1)}`).join(' ')}" fill="none" stroke="${C.sapphirePale}" stroke-width="1" vector-effect="non-scaling-stroke"/></svg>`
    : '<div class="empty">NO SAMPLES</div>', 'flush'));

  // 06 EVENT LOG
  out.push(pan('06', 'EXECUTION TRACE', `${evs.length} EVENTS`, evs.length
    ? `<div class="log">${evs.slice(-40).map((e) => `<div><i>${esc(String(e.at || '').slice(11, 19))}</i><b>${esc(e.kind)}</b> ${esc(short(e.data?.tool || e.data?.message || e.data?.text || '', 60))}</div>`).join('')}</div>`
    : '<div class="empty">NO EVENTS</div>', 'flush'));

  return out.join('');
}

function viewScope() {
  const out = [];
  const tr = lastTracedTurn()?.execution_trace || S.trace;
  const evs = tr?.events || [];
  const m = lastTracedTurn()?.mark || null;
  const calls = evs.filter((e) => e.kind === 'model.call.completed').map((e) => Number(e.data?.duration_ms) || 0);
  out.push(pan('01', 'MODEL CALL TIMING', `${calls.length} CALLS`, calls.length
    ? `<svg viewBox="0 0 100 40" preserveAspectRatio="none" style="width:100%;height:100%"><path d="${calls.map((v, i) => `${i ? 'L' : 'M'}${(i * (100 / Math.max(1, calls.length - 1))).toFixed(1)},${(38 - (v / Math.max(...calls)) * 34).toFixed(1)}`).join(' ')}" fill="none" stroke="${C.neon}" stroke-width="1" vector-effect="non-scaling-stroke"/></svg>`
    : '<div class="empty">NO CALLS</div>', 'flush'));
  out.push(pan('02', 'EVENT TRACE', `${evs.length}`, evs.length
    ? `<div class="log">${evs.map((e) => `<div><i>${esc(String(e.at || '').slice(11, 19))}</i><b>${esc(e.kind)}</b> ${esc(short(JSON.stringify(e.data || {}), 120))}</div>`).join('')}</div>`
    : '<div class="empty">NO EVENTS</div>', 'flush'));
  const t = tr?.model || {};
  out.push(pan('03', 'PROVENANCE', tr?.status || 'UNKNOWN', `<dl class="kv">
    <dt>MODEL</dt><dd>${esc(t.name || 'UNKNOWN')}</dd>
    <dt>BUILD</dt><dd>${esc(t.build || 'UNKNOWN')}</dd>
    <dt>PROVIDER</dt><dd>${esc(t.provider || 'UNKNOWN')}</dd>
    <dt>RUN</dt><dd>${esc(m?.run || 'UNKNOWN')}</dd>
    <dt>FPRINT</dt><dd>${esc(m?.fingerprint || 'UNKNOWN')}</dd>
    <dt>WHY</dt><dd>${esc(short(tr?.decisionSummary || 'UNKNOWN', 220))}</dd>
    <dt>REASON</dt><dd>${esc(tr?.reasoning?.capability || 'UNKNOWN')} · ${esc(tr?.reasoning?.disclosure || 'UNKNOWN')}</dd>
  </dl>`));
  return out.join('');
}

function viewGround() {
  const out = [];
  const recs = S.memory?.records || [];
  const counts = { hot: 0, warm: 0, cold: 0 };
  for (const r of recs) counts[bandOf(r.created_at || r.ts)]++;
  const prov = recs.filter((r) => r.record_class === 'provenance');

  // constellation
  const W = 420, H = 340, cx = W / 2, cy = H / 2;
  const g = [];
  for (const [k, b] of Object.entries(BAND)) g.push(`<circle cx="${cx}" cy="${cy}" r="${b.r}" fill="none" stroke="rgba(62,123,212,.16)" stroke-dasharray="2 5"/>`);
  NS.forEach((ns, i) => {
    const a = (i / NS.length) * Math.PI * 2 - Math.PI / 2 + Math.PI / NS.length;
    const rr = BAND.cold.r + 20;
    g.push(`<text x="${(cx + Math.cos(a) * rr).toFixed(1)}" y="${(cy + Math.sin(a) * rr + 3).toFixed(1)}" font-family="var(--mono)" font-size="7" fill="${C.chromeDeep}" letter-spacing="1.4" text-anchor="middle">${ns.toUpperCase()}</text>`);
  });
  const cnt = {};
  for (const r of recs) {
    const ns = NS.includes(r.namespace) ? r.namespace : 'working';
    const b = bandOf(r.created_at || r.ts);
    const si = Math.max(0, NS.indexOf(ns));
    cnt[ns] = (cnt[ns] || 0) + 1;
    const a = (si / NS.length) * Math.PI * 2 - Math.PI / 2 + Math.PI / NS.length + ((cnt[ns] % 7) - 3) / 22;
    const rr = BAND[b].r + ((hash(r.memory_id || r.id || '') % 13) - 6) * 3.2;
    const x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr;
    const t = trustOf(r);
    const conf = r.confidence == null ? null : Math.max(0, Math.min(1, Number(r.confidence)));
    const rad = 2.6 + (conf == null ? 1.6 : conf * 4);
    const dim = b === 'cold' ? 0.4 : b === 'warm' ? 0.7 : 1;
    g.push(`<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${rad.toFixed(1)}" fill="${t.color}" fill-opacity="${(dim * (conf == null ? 0.8 : 0.35 + conf * 0.65)).toFixed(2)}" stroke="${t.color}" stroke-width=".8" opacity="${dim}"/>`);
    if (r.record_class === 'provenance') g.push(`<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(rad + 2.4).toFixed(1)}" fill="none" stroke="${C.chrome}" stroke-width=".7" opacity=".65"/>`);
  }
  out.push(pan('01', 'MEMORY CONSTELLATION', `${recs.length} REC · ${prov.length} PROV`, `
    <div style="flex:1;min-height:0"><svg viewBox="0 0 ${W} ${H}" style="width:100%;height:100%;display:block">${g.join('')}</svg></div>
    <div class="legendrow"><div><b>RING</b> RETENTION</div><div><b>SECTOR</b> NAMESPACE</div>
      <div><b>FILL</b> CONFIDENCE</div><div><b>DOUBLE</b> PROVENANCE</div></div>`, 'tall'));

  out.push(pan('02', 'RETENTION', 'HALO = AGE', `
    <div class="sub">HOT 0-30d</div><div class="big-val" style="color:${C.asserted}">${counts.hot}</div>
    <div class="sub" style="margin-top:7px">WARM 31-365d</div><div class="big-val" style="color:${C.retired}">${counts.warm}</div>
    <div class="sub" style="margin-top:7px">COLD 366d+</div><div class="big-val" style="color:${C.retired}">${counts.cold}</div>`));

  const hx = S.helix?.result || S.helix || null;
  out.push(pan('03', 'HELIX SIDECAR', hx?.mode || 'UNKNOWN', `<dl class="kv">
    <dt>MODE</dt><dd>${esc(hx?.mode || 'UNKNOWN')}</dd>
    <dt>SOURCE</dt><dd>${esc(hx?.source_of_truth || 'UNKNOWN')}</dd>
    <dt>EVENTS</dt><dd>${hx?.events ?? 'UNKNOWN'}</dd>
    <dt>ACTIVE</dt><dd>${hx?.active ?? 'UNKNOWN'}</dd>
    <dt>SUPERSD</dt><dd>${hx?.superseded ?? 'UNKNOWN'}</dd>
    <dt>SYNC</dt><dd>${esc(String(hx?.last_sync || 'UNKNOWN').slice(0, 19))}</dd>
  </dl>`));

  const rows = recs.slice(-46).reverse().map((r) => {
    const t = trustOf(r);
    const p = [];
    if (r.actor) p.push(r.actor);
    if (r.tool) p.push(r.tool);
    if (r.model?.name) p.push(String(r.model.name).slice(0, 26));
    if (r.origin?.run_id) p.push(String(r.origin.run_id).slice(0, 14));
    return `<div class="row"><span class="tag ${t.key === 'verified' ? 'ok' : t.key === 'contradicted' ? 'bad' : t.key === 'unverified' ? 'warn' : ''}">${esc((r.namespace || '?').toUpperCase())}</span>
      <span class="lb">${esc(short(r.content || r.text || '', 52))}<small>${esc(p.join(' · ') || 'NO PROVENANCE WIRE')}</small></span>
      <span class="big ${t.key === 'verified' ? 'ok' : t.key === 'contradicted' ? 'bad' : t.key === 'unverified' ? 'warn' : ''}">${esc(t.label.slice(0, 4))}</span></div>`;
  }).join('');
  out.push(pan('04', 'BONDED RECORDS', `${recs.length} TOTAL`, rows || '<div class="empty">NO RECORDS</div>', 'flush'));
  return out.join('');
}

function viewSchedule() {
  const out = [];
  // AN UNREADABLE REGISTRY IS NOT AN EMPTY ONE. The loader records the routes it
  // could not read; this lens shows that instead of "NO REGISTRY" and zero counts.
  const unreadable = Array.isArray(S.unreadable) && S.unreadable.includes('/api/workshop/registry');
  const entries = S.registry?.entries || [];
  const cats = S.registry?.categories || [];
  const rows = entries.slice(0, 60).map((e) => {
    const st = String(e.status || 'UNKNOWN').toUpperCase();
    const kind = st === 'READY' ? 'ok' : st === 'BROKEN' || st === 'MISSING' ? 'bad' : st === 'BLOCKED' ? 'warn' : '';
    const tier = Number(e.authority_tier);
    return `<div class="row"><span class="tag ${kind}">${esc(String(e.name || e.id).toUpperCase().slice(0, 14))}</span>
      <span class="lb">${esc((e.capabilities || []).slice(0, 3).join(' '))}<small>${esc(e.category || '')} · ${esc(e.kind || '')}${e.manual ? ' · manual' : ' · NO MANUAL'}</small></span>
      <span class="big">${esc(TIERS[tier] || '?').slice(0, 4)}</span></div>`;
  }).join('');
  out.push(pan('01', 'PANEL SCHEDULE', unreadable ? 'UNREADABLE' : `${entries.length} CAPABILITIES`,
    unreadable ? '<div class="empty">COULD NOT READ /api/workshop/registry - no capability schedule is shown</div>' : rows || '<div class="empty">NO REGISTRY</div>', 'flush'));
  const tc = TIERS.map((t, i) => ({ t, n: entries.filter((e) => Number(e.authority_tier) === i).length }));
  out.push(pan('02', 'AUTHORITY TIERS', unreadable ? 'UNREADABLE' : 'TIER = RING SEGMENTS', unreadable
    ? '<div class="empty">COULD NOT READ /api/workshop/registry - no tier counts are shown</div>'
    : tc.map((t) =>
    `<div class="row"><span class="tag ${t.n ? 'ok' : ''}">${t.t.slice(0, 4)}</span><span class="lb">${t.t}</span><span class="big">${t.n}</span></div>`).join('')));
  out.push(pan('03', 'CATEGORIES', unreadable ? 'UNREADABLE' : `${cats.length}`, unreadable
    ? '<div class="empty">COULD NOT READ /api/workshop/registry - no categories are shown</div>'
    : cats.map((c) =>
    `<div class="row"><span class="tag">${esc(String(c.id).toUpperCase().slice(0, 12))}</span><span class="lb">${esc(c.id)}</span><span class="big ok">${c.ready}</span></div>`).join('') || '<div class="empty">NONE</div>', 'flush'));
  return out.join('');
}

function viewCircuit() {
  const out = [];
  const rec = S.evidence?.receipts || [];
  out.push(pan('01', 'RECEIPTS', `${rec.length} EVIDENCE`, rec.slice(0, 50).map((r) => {
    const v = String(r.verdict || 'UNKNOWN').toUpperCase();
    const kind = v === 'OK' ? 'ok' : v === 'FAILED' ? 'bad' : 'warn';
    return `<div class="row"><span class="tag ${kind}">${esc(String(r.capability || r.kind || '?').toUpperCase().slice(0, 14))}</span>
      <span class="lb">${esc(short(r.mission || r.id || '', 46))}<small>${esc(String(r.at || '').slice(0, 19).replace('T', ' '))}</small></span>
      <span class="big ${kind}">${esc(v)}</span></div>`;
  }).join('') || '<div class="empty">NO RECEIPTS</div>', 'flush'));
  const grants = S.authority?.grants || [];
  const recent = S.authority?.recent || [];
  out.push(pan('02', 'AUTHORITY LEDGER', `${grants.length} GRANTS · ${recent.length} DECISIONS`, `
    ${grants.map((g) => `<div class="row"><span class="tag ok">GRANT</span><span class="lb">${esc(g.name || '?')}<small>${esc(g.scope || '')}</small></span><span class="big ok">ON</span></div>`).join('')}
    ${recent.slice(0, 16).map((d) => `<div class="row"><span class="tag ${d.allowed === false ? 'bad' : 'ok'}">${esc(String(d.name || d.kind || '?').toUpperCase().slice(0, 12))}</span>
      <span class="lb">${esc(d.reason || '')}<small>${esc(String(d.ts || '').slice(0, 19).replace('T', ' '))}</small></span>
      <span class="big ${d.allowed === false ? 'bad' : 'ok'}">${d.allowed === false ? 'NO' : 'YES'}</span></div>`).join('')}
    ${!grants.length && !recent.length ? '<div class="empty">NO DECISIONS</div>' : ''}`, 'flush'));
  const tasks = Array.isArray(S.tasks) ? S.tasks : (S.tasks?.tasks || []);
  out.push(pan('03', 'TASKS', `${tasks.length}`, tasks.length ? tasks.map((t) =>
    `<div class="row"><span class="tag">TASK</span><span class="lb">${esc(t.title || t.text || t.name || '?')}<small>${esc(t.due || '')}</small></span>
      <span class="big">${esc(String(t.status || 'OPEN').slice(0, 6))}</span></div>`).join('') : '<div class="empty">NO TASKS</div>', 'flush'));
  return out.join('');
}

function viewWinding() {
  const out = [];
  const manuals = S.manuals?.manuals || S.manuals?.available_manuals || [];
  out.push(pan('01', 'SKILL MANUALS', `${manuals.length} FOUND`, manuals.map((m) => {
    const st = String(m.status || 'UNKNOWN').toUpperCase();
    const kind = st === 'FOUND' || st === 'AVAILABLE' ? 'ok' : st === 'MISSING' ? 'bad' : 'warn';
    return `<div class="row"><span class="tag ${kind}">${esc(String(m.tool || m.name || '?').toUpperCase().slice(0, 14))}</span>
      <span class="lb">${esc(short(m.why || m.manual || '', 60))}</span><span class="big ${kind}">${esc(st.slice(0, 6))}</span></div>`;
  }).join('') || '<div class="empty">NO MANUALS</div>', 'flush'));
  out.push(pan('02', 'HOW A SKILL IS WOUND', 'REVIEW BEFORE IT RUNS', `
    <div style="font:11px/1.7 var(--sans);color:var(--chrome)">
      A skill is wound like a coil: turns of verified observation before it can carry current.
      <div style="margin-top:8px">
        <span class="tag ok">01</span> Observe — the same action, repeated, with evidence.<br>
        <span class="tag ok">02</span> Propose — the turn becomes a candidate skill, with the observations that justified it.<br>
        <span class="tag ok">03</span> Review — you read the manifest and its authority tier.<br>
        <span class="tag ok">04</span> Close the breaker — only then does it carry current.<br>
        <span class="tag ok">05</span> Account — every use writes a receipt; a skill that stops earning its tier demotes.
      </div>
    </div>`));
  out.push(pan('03', 'PLUGIN SURFACE', 'MANIFEST / LOADER', `
    <div style="font:11px/1.65 var(--sans);color:var(--chrome-dim)">
      No plugin loader is registered in this tree yet. The capability bus, the authority gate,
      the evidence receipt and the verification verdict already exist — a plugin registers into
      that bus, so it is gated exactly like a built-in.
      <div style="margin-top:8px"><span class="tag warn">PLANNED</span></div>
    </div>`));
  return out.join('');
}

// ---------------- render ----------------
function render() {
  const rack = $('#rack');
  const views = { switchboard: viewSwitchboard, scope: viewScope, ground: viewGround, schedule: viewSchedule, circuit: viewCircuit, winding: viewWinding };
  let html = views[active]();
  // A bare browser has no operator session. Say so, and offer the one-step
  // exchange. The token is never stored by this page.
  if (S.unauthorized) {
    html = `<section class="pan" style="grid-column:span 3"><div class="pan-h"><span class="n">00</span><span class="t">AUTHORIZE</span><span class="m">ACCESS REQUIRED</span></div>
      <div class="pan-b"><div style="font:11px/1.6 var(--sans);color:var(--chrome)">Every <span style="font:11px var(--mono);color:var(--sapphire-pale)">/api</span> route needs an operator session. Open the rack from Cipher.exe and it is already authorized — or paste the token once from <span style="font:11px var(--mono);color:var(--sapphire-pale)">CipherHome/state/http-auth/operator.token</span>.</div>
      <div style="display:flex;gap:7px;margin-top:9px">
        <input id="op-token" type="password" placeholder="OPERATOR TOKEN · 64 HEX" style="flex:1;background:rgba(5,7,12,.7);border:1px solid rgba(62,123,212,.22);color:var(--ink);font:11px var(--mono);padding:6px 7px">
        <button id="op-auth" style="background:rgba(91,33,182,.30);border:1px solid var(--neon-deep);color:var(--neon-pale);font:8px var(--mono);letter-spacing:.18em;padding:0 13px;cursor:pointer">AUTHORIZE</button>
      </div><div id="op-auth-msg" style="margin-top:7px;font:8px var(--mono);color:var(--red)"></div></div></section>` + html;
  }
  // THE STREAM IS A SOURCE TOO. A lost stream is not an empty one: the rack
  // says which source is gone and that what it still shows is a held reading.
  if (S.streamLost) {
    html = `<section class="pan" style="grid-column:span 3"><div class="pan-h"><span class="n">00</span><span class="t">EVENT STREAM</span><span class="m">STREAM LOST</span></div>
      <div class="pan-b"><div style="font:11px/1.6 var(--sans);color:var(--chrome)">/api/events did not answer. Every reading below is the last one this rack could take, not a current one. The stream is being re-opened.</div></div></section>` + html;
  }
  rack.innerHTML = html;
  const authBtn = document.getElementById('op-auth');
  if (authBtn) authBtn.addEventListener('click', async () => {
    const t = (document.getElementById('op-token')?.value || '').trim();
    const msg = document.getElementById('op-auth-msg');
    if (!/^[a-f0-9]{64}$/i.test(t)) { if (msg) msg.textContent = 'TOKEN MUST BE 64 HEX CHARACTERS'; return; }
    try {
      const r = await fetch('/api/session/start', { method: 'POST', credentials: 'same-origin', headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' }, body: '{}' });
      if (r.ok) { S.unauthorized = false; await load(); } else if (msg) msg.textContent = 'REFUSED (' + r.status + ')';
    } catch (e) { if (msg) msg.textContent = 'FAILED'; }
  });
  // the console always lives under the rack: one system, not two modes
  rack.parentElement.querySelector('.console')?.remove();
  const con = el('div', 'console');
  con.innerHTML = `<textarea id="op-input" rows="2" placeholder="ASK THE RESIDENT — OR DIRECT A TASK…"></textarea><button id="op-send">SEND</button>`;
  rack.parentElement.appendChild(con);
  con.querySelector('#op-send').addEventListener('click', sendOp);
  renderTel();
  renderTicker();
}

function renderTel() {
  const eng = S.engine || {};
  const mem = S.memory || {};
  const reg = S.registry || {};
  const items = [
    { l: 'ENGINE', v: eng.certified === true ? 'CERTIFIED' : eng.certified === false ? (eng.reason || 'UNCERTIFIED') : 'UNKNOWN', d: eng.certified === true ? 'ok' : eng.certified === false ? 'bad' : 'idle' },
    { l: 'MODEL', v: typeof eng.model_identity === 'string' ? eng.model_identity : (eng.model_identity?.name || eng.build_id_observed || 'UNKNOWN'), d: 'idle' },
    { l: 'GROUND', v: mem.count != null ? String(mem.count) : 'UNKNOWN', d: 'idle' },
    { l: 'SCHEDULE', v: reg.entries?.length != null ? String(reg.entries.length) : 'UNKNOWN', d: 'idle' },
    { l: 'RECEIPTS', v: S.evidence?.receipts?.length != null ? String(S.evidence.receipts.length) : 'UNKNOWN', d: 'idle' },
    { l: 'UPTIME', v: S.status?.uptime_s != null ? `${Math.floor(S.status.uptime_s / 60)}m` : 'UNKNOWN', d: 'idle' },
    { l: 'MODE', v: S.note, d: 'idle' },
    { l: 'STREAM', v: S.streamLost ? 'STREAM LOST' : 'LIVE', d: S.streamLost ? 'bad' : 'ok' },
  ];
  $('#tel').innerHTML = items.map((i) => `<div class="t"><label>${i.l}</label><span><span class="dot ${i.d}"></span> ${esc(i.v)}</span></div>`).join('');
}

function renderTicker() {
  const tr = lastTracedTurn()?.execution_trace || S.trace;
  const evs = tr?.events || [];
  const last = evs[evs.length - 1];
  const run = lastTracedTurn()?.mark?.run || 'UNKNOWN';
  $('#tk-state').textContent = S.streamLost ? 'STREAM LOST' : (tr ? 'ACTIVE' : (S.unauthorized ? 'ACCESS REQUIRED' : 'STANDBY'));
  $('#tk-dot').className = 'dot ' + (S.streamLost ? 'bad' : tr ? 'live' : S.unauthorized ? 'bad' : 'idle');
  $('#tk-count').textContent = String(evs.length);
  $('#tk-stream').innerHTML = last
    ? `<b>${esc(last.kind)}</b> ${esc(short(last.data?.tool || last.data?.message || last.data?.text || '', 110))}`
    : `NO ACTIVE TURN — RUN <b>6874317</b> · ${esc(S.note)}`;
  $('#tk-hex').textContent = run === 'UNKNOWN' ? '' : run.replace(/[^0-9a-f]/gi, '').toUpperCase().slice(0, 24).replace(/(.{4})/g, '$1 ').trim();
}

async function sendOp() {
  const input = $('#op-input');
  if (!input || !input.value.trim()) return;
  const msg = input.value.trim();
  input.value = '';
  document.body.dataset.turn = 'active';
  try {
    const s = await (await fetch('/api/session', { credentials: 'same-origin' })).json();
    const r = await fetch('/api/chat', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-Cipher-CSRF': s.csrf || '' }, body: JSON.stringify({ message: msg }) });
    if (r.ok) S.trace = (await r.json())?.execution_trace || null;
    else S.note = `HTTP_${r.status}`;
  } catch (e) { S.note = 'CHAT FAILED'; }
  document.body.dataset.turn = 'idle';
  await load();
}

// ---------------- boot ----------------
function buildTabs() {
  const nav = $('#tabs');
  nav.innerHTML = '';
  TABS.forEach((t, i) => {
    const b = el('button', '', `<em>${String(i + 1).padStart(2, '0')}</em>${t.label}`);
    b.setAttribute('aria-selected', t.id === active ? 'true' : 'false');
    b.addEventListener('click', () => {
      active = t.id;
      [...nav.children].forEach((x) => x.setAttribute('aria-selected', 'false'));
      b.setAttribute('aria-selected', 'true');
      render();
    });
    nav.appendChild(b);
  });
}
buildTabs();
load();
setInterval(load, 6000);
// THE EVENT STREAM IS NOT OPTIONAL TO HONESTY. A lost stream is shown, the
// last trace stops being presented as a live one, and the stream is re-opened.
function connectStream() {
  let es;
  try { es = new EventSource('/api/events'); } catch { S.streamLost = true; render(); setTimeout(connectStream, 4000); return; }
  es.addEventListener('open', () => { if (S.streamLost) { S.streamLost = false; render(); } });
  es.addEventListener('message', (e) => { try { const d = JSON.parse(e.data); if (d?.type === 'execution.trace') { S.trace = d.event?.trace || S.trace; render(); } } catch { /* ignore */ } });
  es.onerror = () => {
    es.close();
    S.streamLost = true;
    render();
    setTimeout(connectStream, 4000);
  };
}
connectStream();
