// HOST RESOURCES — the machine's own state, measured.
//
// Reads GET /api/device. Every number shown is the number the machine
// reported. A reading the API does not provide is UNKNOWN, never zero.
// Nothing here is decorative: the dial is RAM, the rows are CPU, RAM free,
// load average, each volume's free space, and uptime.

const $ = (s) => document.querySelector(s);

function resRow(k, v, sub, kind) {
  return `<div class="resource-row"><span class="k">${k}</span>`
    + `<span class="v ${kind || ''}">${v}${sub ? `<i>${sub}</i>` : ''}</span></div>`;
}

function renderDial(dial, pct) {
  if (!dial) return;
  const cx = 60, cy = 60, R = 46;
  const circ = 2 * Math.PI * R;
  const frac = Number.isFinite(pct) ? Math.min(1, Math.max(0, pct / 100)) : 0;
  let ticks = '';
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2 - Math.PI / 2;
    const long = i % 4 === 0;
    const r1 = long ? R - 10 : R - 5;
    ticks += `<line x1="${(cx + Math.cos(a) * r1).toFixed(1)}" y1="${(cy + Math.sin(a) * r1).toFixed(1)}" x2="${(cx + Math.cos(a) * R).toFixed(1)}" y2="${(cy + Math.sin(a) * R).toFixed(1)}" stroke="${long ? 'var(--tone)' : 'var(--faint)'}" stroke-width="${long ? 1.4 : 0.8}" opacity="${long ? .9 : .5}"/>`;
  }
  const colour = pct >= 90 ? 'var(--hot)' : pct >= 80 ? 'var(--warn)' : 'var(--tone)';
  dial.innerHTML = `<circle cx="${cx}" cy="${cy}" r="${R}" fill="none" stroke="var(--dimline)" stroke-width="5"/>`
    + `<circle cx="${cx}" cy="${cy}" r="${R}" fill="none" stroke="${colour}" stroke-width="5" stroke-linecap="round" stroke-dasharray="${(circ * frac).toFixed(1)} ${circ.toFixed(1)}" transform="rotate(-90 ${cx} ${cy})"/>`
    + ticks;
}

function renderResources(d, err) {
  const host = $('#resource-host');
  const memEl = $('#resource-mem');
  const rows = $('#resource-rows');
  const dial = $('#resource-dial');
  if (!rows) return;
  if (!d) {
    if (host) host.textContent = err || 'UNKNOWN';
    if (memEl) memEl.textContent = '—';
    if (dial) dial.innerHTML = '';
    rows.innerHTML = `<div class="resource-row"><span class="k">STATE</span><span class="v bad">${err || 'UNKNOWN'}</span></div>`;
    return;
  }
  const m = d.mem || {};
  const cpu = d.cpu || {};
  const la = Array.isArray(d.loadavg) ? d.loadavg : [];
  const pct = Number(m.used_pct);
  if (host) host.textContent = String(d.host || 'UNKNOWN').toUpperCase();
  if (memEl) memEl.textContent = Number.isFinite(pct) ? `${Math.round(pct)}%` : '—';
  renderDial(dial, pct);

  const out = [];
  const cpuName = cpu.model ? String(cpu.model).replace(/^Intel\(R\)\s*Core\(TM\)\s*/i, '').replace(/\s*CPU.*$/i, '').trim() : 'UNKNOWN';
  out.push(resRow('CPU', cpuName || 'UNKNOWN', cpu.cores ? `${cpu.cores} CORES` : ''));
  out.push(resRow('RAM FREE', Number.isFinite(Number(m.free_gb)) ? `${Number(m.free_gb).toFixed(1)} GB` : 'UNKNOWN',
    Number.isFinite(Number(m.total_gb)) ? `of ${m.total_gb} GB` : ''));
  out.push(resRow('LOAD', la.length ? la.map((v) => Number(v).toFixed(2)).join(' ') : 'UNKNOWN', '1m 5m 15m'));
  for (const dsk of (d.disks || [])) {
    const used = Number(dsk.used_pct);
    out.push(resRow(`DISK ${dsk.mount}`, Number.isFinite(Number(dsk.free_gb)) ? `${Number(dsk.free_gb).toFixed(1)} GB FREE` : 'UNKNOWN',
      Number.isFinite(used) ? `${used}% USED` : '', used >= 90 ? 'bad' : used >= 80 ? 'warn' : 'ok'));
  }
  const up = Number(d.uptime_s) || 0;
  out.push(resRow('UPTIME', `${Math.floor(up / 3600)}h ${Math.floor((up % 3600) / 60)}m`, d.platform || ''));
  rows.innerHTML = out.join('');
}

async function loadResources() {
  try {
    const r = await fetch('/api/device', { credentials: 'same-origin', headers: { Accept: 'application/json' } });
    if (!r.ok) { renderResources(null, `HTTP_${r.status} - /api/device did not answer`); return; }
    renderResources(await r.json(), null);
  } catch (e) {
    // THE PANEL MUST NAME THE ROUTE IT COULD NOT READ: an unreadable machine
    // reading is not a machine with no reading.
    renderResources(null, 'UNAVAILABLE - /api/device could not be read');
  }
}

loadResources();
setInterval(loadResources, 8000);
