// Cipher — the control deck.
//
// Nine concepts, not dozens of tabs. Each one is bound to REAL capability
// state or it says so plainly: NOT CONNECTED, NOT SUPPORTED, BLOCKED, PLANNED.
//
//   HOME      is Cipher okay, is the machine okay, what needs attention
//   BODY      the workstation as Cipher's body (live telemetry)
//   MIND      what Cipher is thinking with (model, runtime, context)
//   HANDS     the capability inventory, generated from the registry
//   MISSIONS  work in flight, with stages and evidence
//   MEMORY    the memory namespaces, with provenance
//   SHIELD    permissions, denials, and the stop control
//   GAMES     the companion-mode research surface (not built)
//   SETTINGS  capability growth and the droid

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
import { jget, jpost } from './http-client.js';
import { routingChoices, routingSelectMarkup, routingPayload } from './local-helper-routing.js';
import { renderDailyOperations } from './daily-operations.js';

const LOCAL_HELPER_ROLES = [
  ['cipher-local-planner', 'Local Project Planner'],
  ['cipher-local-reviewer', 'Local Engineering Reviewer'],
  ['cipher-local-debug-analyst', 'Local Debug Analyst'],
];

function localHelperCard(task) {
  const id = String(task?.id || '');
  const terminal = ['COMPLETE', 'FAILED', 'CANCELLED'].includes(task?.status);
  const evidence = {
    role: task?.role?.display_name || task?.role?.id || 'Local helper',
    status: task?.status || 'UNKNOWN',
    dispatch: task?.dispatch_status || 'UNKNOWN',
    project: task?.project || null,
    evidence_files: task?.evidence_files || [],
    context_bytes: task?.context_bytes ?? null,
    context_sha256: task?.context_sha256 ?? null,
    model: task?.engine?.model_label || null,
    model_sha256: task?.engine?.model_sha256 || null,
    timings: task?.usage || null,
    verification: task?.verification || null,
    history: task?.history || [],
    error: task?.error || null,
  };
  return `<article class="local-helper-task" data-local-helper-card data-task-id="${esc(id)}">
    <header><strong>${esc(task?.role?.display_name || task?.role?.id || 'Local helper')}</strong><span class="chip ${terminal ? 'dim' : 'warn'}">${esc(task?.status || 'UNKNOWN')}</span></header>
    <p>${esc(task?.objective || '')}</p>
    ${task?.engine?.seat ? `<p class="muted" data-local-helper-seat>Answered by ${esc(task?.verification?.attribution?.seat_label || task.engine.seat)}</p>` : ''}
    ${task?.result?.text ? `<details><summary>Advisory result</summary><pre>${esc(task.result.text)}</pre></details>` : ''}
    <details><summary>Task evidence</summary><pre>${esc(JSON.stringify(evidence, null, 2))}</pre></details>
    ${!terminal && id ? `<button type="button" class="local-helper-stop" data-local-helper-cancel="${esc(id)}">Stop helper</button>` : ''}
  </article>`;
}

const TIER_NAME = {
  0: 'OBSERVE',
  1: 'ADVISE',
  2: 'REVERSIBLE',
  3: 'PRIVILEGED',
  4: 'FORBIDDEN',
};

const SECTIONS = [
  { id: 'home', label: 'HOME' },
  { id: 'body', label: 'BODY' },
  { id: 'mind', label: 'MIND' },
  { id: 'hands', label: 'HANDS' },
  { id: 'missions', label: 'MISSIONS' },
  { id: 'memory', label: 'MEMORY' },
  { id: 'shield', label: 'SHIELD' },
  { id: 'games', label: 'GAMES' },
  { id: 'settings', label: 'SETTINGS' },
];

// --- formatting helpers ---------------------------------------------------
function stat(k, v, cls = '') {
  return `<div class="stat-line"><span class="k">${esc(k)}</span><span class="v ${cls}">${v === undefined || v === null || v === '' ? '—' : v}</span></div>`;
}

// A tri-state reading, rendered honestly. This is the same contract the
// telemetry layer produces: VALUE, UNAVAILABLE, UNSUPPORTED, STALE.
function reading(r, unit = '') {
  if (!r) return { html: '—', cls: 'dim' };
  if (r.state === 'VALUE') {
    const v = typeof r.value === 'object' ? JSON.stringify(r.value) : r.value;
    return { html: `${esc(v)}${unit ? ' ' + unit : ''}`, cls: '' };
  }
  if (r.state === 'UNSUPPORTED') return { html: 'NOT SUPPORTED', cls: 'warn' };
  if (r.state === 'STALE') return { html: `STALE (${esc(r.value)})`, cls: 'warn' };
  return { html: 'UNAVAILABLE', cls: 'dim' };
}

function statusChip(status) {
  const cls =
    status === 'READY' ? 'ok' : status === 'BLOCKED' || status === 'BROKEN' ? 'warn' : 'dim';
  return `<span class="chip ${cls}">${esc(status)}</span>`;
}

// A section read keeps its failure instead of replacing it with an empty
// result, so the section can name the route it could not read.
async function ask(route) {
  try {
    return { route, value: await jget(route) };
  } catch (error) {
    return { route, error };
  }
}

// The only honest way to render a route that did not answer: name it and give
// the reason. An unreadable list is never shown as an empty one.
function unreadable(route, error) {
  const reason = String(error?.message || error || 'no response');
  return `<p class="muted" role="status">Could not read ${esc(route)} — ${esc(reason)}.</p>`;
}

// --- section renderers ----------------------------------------------------
const RENDER = {
  async home() {
    const [status, tel, reg, droid, tasks, initiative, continuity, mesh, projectStatus] = await Promise.all([
      ask('/api/status'),
      ask('/api/workshop/telemetry'),
      ask('/api/workshop/registry'),
      ask('/api/droid/state'),
      ask('/api/tasks'),
      ask('/api/initiative'),
      ask('/api/delegation/continuity'),
      ask('/api/mesh/state'),
      ask('/api/workshop/project-status'),
    ]);
    // Every read this section depends on is named where it failed. A dead route
    // is never rendered as an empty one, and the section never claims the
    // machine is calm while something it asked for never answered.
    const reads = [status, tel, reg, droid, tasks, initiative, continuity, mesh, projectStatus];
    const dead = reads.filter((read) => read.error);
    const unreadableReads = dead.map((read) => unreadable(read.route, read.error)).join('');
    const s = tel.value?.signals || {};
    const attention = [];
    if (tel.error) attention.push('The workstation readings are unknown because the telemetry route could not be read. Open BODY and refresh the hardware snapshot.');

    const disk = reading(s.disk_free_gb, 'GB free');
    if (s.disk_used_pct?.state === 'VALUE' && s.disk_used_pct.value >= 90) {
      attention.push(`Disk is ${s.disk_used_pct.value}% full (${disk.html}) — this will fail builds.`);
    }
    const batt = reading(s.battery_pct, '%');
    const ac = s.ac_state?.state === 'VALUE' ? s.ac_state.value : null;
    if (s.battery_pct?.state === 'VALUE' && s.battery_pct.value <= 10 && ac && !ac.on_ac) {
      attention.push(`Battery is at ${s.battery_pct.value}% and not on AC.`);
    }
    if (s.gpu?.state === 'UNSUPPORTED') attention.push('GPU telemetry is not available on this host.');
    if (s.cpu_package_temp_c?.state === 'UNSUPPORTED') attention.push('CPU package temperature is not readable read-only.');
    if (droid.value?.engine && droid.value.engine !== 'ready') attention.push(`The certified engine is ${droid.value.engine}.`);
    if (dead.length) attention.push(`This list is incomplete: ${dead.length} route${dead.length === 1 ? '' : 's'} could not be read.`);

    const ready = reg.value?.counts?.READY;
    const total = reg.value?.entries?.length;
    const building = reg.value?.building === true;
    // A count the registry did not report is not a count of zero.
    const abilities = reg.error || (!building && (typeof ready !== 'number' || typeof total !== 'number'))
      ? ''
      : stat('Abilities ready', building ? 'still measuring' : `${ready} / ${total}`, building ? 'dim' : ready === total ? 'good' : '');
    const dailyOperations = renderDailyOperations({
      status: status.value,
      telemetry: tel.value,
      registry: reg.value,
      initiative: initiative.value,
      tasks: tasks.value,
      continuity: continuity.value,
      mesh: mesh.value,
      projectStatus: projectStatus.value,
      observedAt: new Date().toISOString(),
    });

    return `
      ${unreadableReads}
      <div class="deck-split">
        <section>
          <h3>Is Cipher okay?</h3>
          ${droid.error ? '' : `
          ${stat('Presence', esc(droid.value?.state || 'unknown'))}
          ${stat('Engine', esc(droid.value?.engine || 'unknown'), droid.value?.engine === 'ready' ? 'good' : 'warn')}
          ${stat('Microphone', esc(droid.value?.mic || 'muted'))}
          ${stat('Mission', esc(droid.value?.mission || 'none'))}`}
          ${stat('Uptime', status.value ? `${Math.floor((status.value.uptime_s || 0) / 60)} min` : '—', 'dim')}
        </section>
        <section>
          <h3>Is the workstation okay?</h3>
          ${stat('CPU load', reading(s.cpu_load_pct, '%').html, reading(s.cpu_load_pct, '%').cls)}
          ${stat('RAM', reading(s.ram_used_pct, '%').html)}
          ${stat('Disk free', reading(s.disk_free_gb, 'GB').html)}
          ${stat('GPU', reading(s.gpu).html, reading(s.gpu).cls)}
          ${abilities}
        </section>
      </div>
      ${dailyOperations}
      <h3>What needs attention</h3>
      ${attention.length
        ? `<ul class="attention">${attention.map((a) => `<li>${esc(a)}</li>`).join('')}</ul>`
        : '<p class="muted">Nothing is complaining. The machine is calm.</p>'}
      <h3>What can I ask him to do?</h3>
      <div class="quick-ask">
        <button data-ask="what can you do right now">What can you do right now?</button>
        <button data-ask="what is my laptop doing">What is my laptop doing?</button>
        <button data-ask="which model are you using">Which model are you using?</button>
        <button data-ask="what is using the GPU">What is using the GPU?</button>
        <button data-ask="is the disk almost full">Is the disk almost full?</button>
        <button data-ask="what permissions do you have">What permissions do you have?</button>
      </div>`;
  },

  async body() {
    const [tel, procs] = await Promise.all([
      ask('/api/workshop/telemetry'),
      ask('/api/workshop/processes?limit=5'),
    ]);
    const s = tel.value?.signals || {};
    const line = (k, r, unit) => {
      const v = reading(r, unit);
      return stat(k, v.html, v.cls);
    };
    return `
      <div class="quick-ask">
        <button data-body-refresh>Refresh hardware readings</button>
        ${tel.value?.sampled_at ? `<span class="muted" role="status">Sampled ${esc(new Date(tel.value.sampled_at).toLocaleTimeString())}</span>` : ''}
      </div>
      ${tel.error ? `${unreadable(tel.route, tel.error)}<p class="muted">Refresh to retry; missing values are not treated as zero.</p>` : ''}
      <h3>Thermals &amp; cooling</h3>
      ${line('CPU package temp', s.cpu_package_temp_c, '')}
      ${stat('Fan', 'NOT READABLE', 'dim')}
      <p class="muted">This host exposes no read-only CPU package sensor and no fan RPM. The ASUS ACPI
      fan percentage exists but is a percentage, not RPM, and polling the embedded controller risks
      wedging it. Not shown rather than guessed.</p>

      <h3>CPU &amp; memory</h3>
      ${line('Load', s.cpu_load_pct, '%')}
      ${line('RAM used', s.ram_used_pct, '%')}
      ${line('RAM free', s.ram_free_gb, 'GB')}
      ${line('Memory pressure', s.memory_pressure_pages_sec, 'pages/s')}

      <h3>Storage</h3>
      ${line('Free', s.disk_free_gb, 'GB')}
      ${line('Used', s.disk_used_pct, '%')}

      <h3>GPU</h3>
      ${stat('Telemetry', reading(s.gpu).html, reading(s.gpu).cls)}

      <h3>Power</h3>
      ${line('Battery', s.battery_pct, '%')}
      ${stat('AC', s.ac_state?.state === 'VALUE' ? (s.ac_state.value.on_ac ? 'on mains' : 'on battery') : 'UNKNOWN', s.ac_state?.state === 'VALUE' ? '' : 'dim')}
      ${line('Active power plan', s.power_plan, '')}

      <h3>Network</h3>
      ${line('Throughput', s.network_bytes_per_sec, 'B/s')}

      <h3>Top processes</h3>
      ${procs.error
        ? unreadable(procs.route, procs.error)
        : procs.value?.state === 'VALUE'
        ? `<table class="mini-table"><thead><tr><th>Process</th><th>CPU%</th><th>Mem MB</th></tr></thead><tbody>${procs.value.value
            .map((p) => `<tr><td>${esc(p.name)}</td><td>${esc(p.cpu_pct)}</td><td>${esc(p.working_set_mb)}</td></tr>`)
            .join('')}</tbody></table>`
        : `<p class="muted">${esc(procs.value?.reason || 'UNAVAILABLE')}</p>`}`;
  },

  async mind() {
    const eng = await ask('/api/engine');
    const e = eng.value;
    return `
      <h3>Active cognition</h3>
      ${eng.error ? unreadable(eng.route, eng.error) : `
      ${stat('Model', esc(e?.system?.engine?.model || 'not loaded'), e?.system?.engine?.model_loaded ? 'good' : 'warn')}
      ${stat('Runtime', esc(e?.system?.service || 'covert-engine'))}
      ${stat('Provider', 'local — no cloud route exists', 'dim')}
      ${stat('Build id', esc(e?.system?.engine?.build_id || '—'), 'dim')}
      ${stat('Session phase', esc(e?.system?.engine?.session_phase || '—'))}
      ${stat('Device', esc(e?.system?.execution?.device?.selected_device || '—'))}
      ${stat('Canonicality', esc(e?.system?.execution?.device?.canonicality || '—'))}
      ${stat('Fallback status', esc(e?.system?.execution?.device?.fallback_status || 'NONE'), 'dim')}`}

      <h3>Context aperture</h3>
      ${stat('Project', 'the current workspace', 'dim')}
      ${stat('Memories loaded', 'retrieved per request', 'dim')}
      ${stat('Skills loaded', 'on demand, by resolver', 'dim')}

      <h3>Workers</h3>
      <p class="muted">The Builder / Researcher / Veritas roles are a Covert-side concern. Cipher
      currently answers with one resident model plus the workshop's deterministic tools.</p>

      <h3>Model capability</h3>
      ${stat('Text', 'ready', 'good')}
      ${stat('Vision', 'NOT SUPPORTED on this engine', 'warn')}
      ${stat('Audio in', 'ready — local push-to-talk STT (whisper.cpp)', 'good')}
      ${stat('Audio out', 'ready — Windows SAPI', 'good')}
      ${stat('Tool use', 'via the workshop registry, not the model', 'dim')}
      ${eng.error ? '' : stat('Context', esc(e?.system?.config?.ctx_len ? `${e.system.config.ctx_len} tokens` : '—'), 'dim')}`;
  },

  async hands() {
    const reg = await ask('/api/workshop/registry');
    if (reg.error) return unreadable(reg.route, reg.error);
    const entries = reg.value?.entries || [];
    const byCat = new Map();
    for (const e of entries) {
      const k = e.category;
      if (!byCat.has(k)) byCat.set(k, []);
      byCat.get(k).push(e);
    }
    const cats = [...byCat.entries()].sort((a, b) => a[0].localeCompare(b[0]));
    return `
      <p class="muted">Generated from the live capability registry — ${entries.length} entries,
      measured ${esc(reg.value?.generated_at || '')}. Nothing here is decorative.</p>
      ${cats
        .map(([cat, list]) => {
          const ready = list.filter((e) => e.status === 'READY').length;
          return `<h3>${esc(cat)} <span class="dim">${ready}/${list.length}</span></h3>
          <table class="mini-table">
            <thead><tr><th>Capability</th><th>Status</th><th>Version</th><th>Tier</th><th>Manual</th></tr></thead>
            <tbody>${list
              .map(
                (e) => `<tr>
                  <td title="${esc((e.capabilities || []).join(', '))}">${esc(e.name)}</td>
                  <td>${statusChip(e.status)}</td>
                  <td class="dim">${esc(e.version || '—')}</td>
                  <td class="dim">${esc(TIER_NAME[e.authority_tier] || '—')}</td>
                  <td class="dim">${e.manual ? esc(e.manual.split('/').slice(-2)[0]) : '—'}</td>
                </tr>`,
              )
              .join('')}</tbody>
          </table>`;
        })
        .join('')}`;
  },

  async missions() {
    const [ledger, recipes, helpers, seats] = await Promise.all([
      ask('/api/evidence'),
      ask('/api/workshop/recipes'),
      ask('/api/delegation/local'),
      ask('/api/seats'),
    ]);
    const routing = routingChoices(seats.value);
    const receipts = ledger.value?.receipts || [];
    const localTasks = helpers.value?.tasks || [];
    const activeLocalTasks = localTasks.filter((task) => !['COMPLETE', 'FAILED', 'CANCELLED'].includes(task.status));
    return `
      <section class="local-helper-panel" aria-labelledby="local-helper-heading">
        <h3 id="local-helper-heading">Local helpers</h3>
        <p class="muted">Each helper is a fresh advisory turn using Cipher’s current certified local model. It is not a separate model or independent corroboration. The helper itself has no tools, filesystem, network, external-provider access, or memory. You may paste evidence, or select one registered project root and up to three relative file paths. Cipher reads only those files through its existing read-only Authority and project-assignment checks, then passes a redacted, bounded snapshot to the helper. Raw supplied source text is not stored in the task record; filenames, byte counts, hashes, and the helper result are. One helper may run at a time. Each start requires a one-time operator approval.</p>
        ${helpers.error ? unreadable(helpers.route, helpers.error) : helpers.value?.unavailable ? '<p class="muted">Helper history is unavailable until this panel is opened in an authenticated operator session.</p>' : ''}
        ${seats.error ? unreadable(seats.route, seats.error) : ''}
        <form class="local-helper-form" data-local-helper-form>
          <label>Helper role<select name="role">${LOCAL_HELPER_ROLES.map(([id, label]) => `<option value="${id}">${label}</option>`).join('')}</select></label>
          ${routingSelectMarkup(routing)}
          <label>Objective<input name="objective" maxlength="4000" required placeholder="Review these supplied test results for the next useful diagnostic step"></label>
          <label>Evidence to share with this local turn<textarea name="context" maxlength="20000" rows="5" placeholder="Paste only the excerpts or observations you want the helper to see"></textarea></label>
          <label>Registered project root (optional)<input name="project_root" maxlength="1000" placeholder="Exact registered project path, for example E:\\Project"></label>
          <label>Project-relative files to share (up to 3)<textarea name="evidence_paths" rows="3" placeholder="README.md&#10;src/module.mjs"></textarea></label>
          <label>Acceptance checks<textarea name="acceptance_criteria" rows="3" required placeholder="One check per line"></textarea></label>
          <label>Constraints<textarea name="constraints" rows="2" placeholder="One constraint per line (optional)"></textarea></label>
          <label class="local-helper-consent"><input type="checkbox" name="approved" required> I authorize one bounded local model turn using this objective and the evidence text or selected project files above.</label>
          <button type="submit" class="local-helper-start" data-local-helper-submit>Ask local helper</button>
          <p class="local-helper-status" data-local-helper-status role="status" aria-live="polite"></p>
        </form>
        <div class="local-helper-history" data-local-helper-history>
          ${localTasks.length ? localTasks.slice(0, 8).map(localHelperCard).join('') : '<p class="muted" data-local-helper-empty>No local helper tasks recorded.</p>'}
        </div>
      </section>
      <h3>In flight</h3>
      <p class="muted">${activeLocalTasks.length
        ? `${activeLocalTasks.length} local helper task${activeLocalTasks.length === 1 ? ' is' : 's are'} active or awaiting completion.`
        : 'No local helper task is currently active.'} Other mission receipts below are historical evidence, not live status.</p>
      <h3>Recent missions</h3>
      ${ledger.error
        ? unreadable(ledger.route, ledger.error)
        : receipts.length
        ? `<table class="mini-table"><thead><tr><th>Mission</th><th>Verdict</th><th>When</th></tr></thead><tbody>${receipts
            .slice(0, 12)
            .map((r) => `<tr><td>${esc(r.mission || '—')}</td><td>${esc(r.verdict || '—')}</td><td class="dim">${esc(r.at || '')}</td></tr>`)
            .join('')}</tbody></table>`
        : '<p class="muted">No mission receipts yet.</p>'}
      <h3>Workflows available</h3>
      ${recipes.error
        ? unreadable(recipes.route, recipes.error)
        : (recipes.value?.recipes || [])
        .map(
          (r) => `<div class="recipe"><b>${esc(r.name)}</b> — ${esc(r.goal)}
          <span class="dim"> · ${r.step_count} steps · ${(r.tools || []).join(', ')}</span></div>`,
        )
        .join('')}`;
  },

  async memory() {
    const [mem, status, helixRaw] = await Promise.all([
      ask('/api/memory'),
      ask('/api/status'),
      ask('/api/memory/helix'),
    ]);
    const helix = helixRaw.value?.result || helixRaw.value || {};
    const recs = mem.value?.records || [];
    const byForm = new Map();
    for (const r of recs) byForm.set(r.form, (byForm.get(r.form) || 0) + 1);
    return `
      <h3>Namespaces</h3>
      ${mem.error ? unreadable(mem.route, mem.error) : [...(byForm.entries())].map(([f, n]) => stat(f, String(n))).join('') || '<p class="muted">No memories yet.</p>'}
      <h3>Helix sidecar</h3>
      ${helixRaw.error ? unreadable(helixRaw.route, helixRaw.error) : `
      ${stat('Mode', esc(helix.mode || 'not synced'), helix.mode ? 'dim' : 'warn')}
      ${stat('Events', String(helix.events ?? 0))}
      ${stat('Active / superseded', `${helix.active ?? 0} / ${helix.superseded ?? 0}`)}`}
      <p class="muted">Tier-A JSONL remains the working path. The Helix sidecar mirrors it with provenance and supersession for qualified recall; it is not a second source of truth.</p>
      <h3>Recent records</h3>
      ${mem.error ? '' : `<table class="mini-table"><thead><tr><th>When</th><th>Form</th><th>Content</th></tr></thead><tbody>${recs
        .slice(-20)
        .reverse()
        .map(
          (r) =>
            `<tr><td class="dim">${esc(new Date(r.ts).toLocaleString())}</td><td class="dim">${esc(r.form)}</td><td>${esc(String(r.text || '').slice(0, 140))}</td></tr>`,
        )
        .join('')}</tbody></table>`}
      <h3>Privacy</h3>
      ${status.error
        ? `${unreadable(status.route, status.error)}<p class="muted">Nothing here is a certainty unless its record says so — observations carry confidence, facts carry evidence.</p>`
        : `<p class="muted">Memory is stored under ${esc(status.value?.home || 'CipherHome')}. Nothing here is
      a certainty unless its record says so — observations carry confidence, facts carry evidence.</p>`}`;
  },

  async shield() {
    const auth = await ask('/api/authority');
    const grants = auth.value?.grants || [];
    const recent = auth.value?.recent || [];
    const denied = recent.filter((d) => d.kind === 'decide' && d.allowed === false);
    return `
      <h3>Permissions held</h3>
      ${auth.error
        ? unreadable(auth.route, auth.error)
        : grants.length
        ? grants.map((g) => stat(esc(g.name), esc(g.scope || 'grant'), 'good')).join('')
        : '<p class="muted">No standing grants. Everything mutating is refused by default.</p>'}
      <h3>Denied, recently</h3>
      ${auth.error ? '' : denied.length
        ? `<table class="mini-table"><thead><tr><th>Capability</th><th>Needs</th><th>When</th></tr></thead><tbody>${denied
            .slice(-10)
            .reverse()
            .map((d) => `<tr><td>${esc(d.name)}</td><td class="dim">${esc(d.need || '—')}</td><td class="dim">${esc(d.ts || '')}</td></tr>`)
            .join('')}</tbody></table>`
        : '<p class="muted">Nothing has been refused recently.</p>'}
      <h3>Authority tiers</h3>
      <table class="mini-table"><thead><tr><th>Tier</th><th>Meaning</th></tr></thead><tbody>
        <tr><td>OBSERVE</td><td class="dim">read-only, safe to run automatically</td></tr>
        <tr><td>ADVISE</td><td class="dim">may recommend, mutates nothing</td></tr>
        <tr><td>REVERSIBLE</td><td class="dim">reversible control, needs permission</td></tr>
        <tr><td>PRIVILEGED</td><td class="dim">high impact, explicit approval every time</td></tr>
        <tr><td>FORBIDDEN</td><td class="dim">not performed</td></tr>
      </tbody></table>
      <h3>Stop Cipher</h3>
      <p class="muted">The daemon holds no standing grants, so there is nothing executing to revoke.
      A standing grant would appear above with a revoke control.</p>
      <h3>Credentials</h3>
      <p class="muted">Referenced, never displayed. The engine's bearer token is read from its
      install token file at call time and is never written to the ledger or the UI.</p>`;
  },

  async games() {
    return `
      <h3>Companion mode — PLANNED</h3>
      <p class="muted">Not built. The research concluded that the Xbox Game Bar widget model is a
      real first-party path, but it is a UWP-only second product with a Store review cycle, it
      delivers a worse surface than the desktop droid, and it explicitly does not support
      embedded web content — so the droid's renderer could not be reused there.</p>
      <p class="muted">It is deliberately deferred rather than half-built. The honest alternative
      today is the desktop droid, which works while a game is running.</p>
      <h3>What is not done</h3>
      <p class="muted">No game injection, no overlay hooks, no reading of the game's process memory,
      and no automation of gameplay. Those are out of bounds.</p>`;
  },

  async settings() {
    const [sup, reg, recipes, profile] = await Promise.all([
      ask('/api/droid/supervisor'),
      ask('/api/workshop/registry'),
      ask('/api/workshop/recipes'),
      ask('/api/operating-profile'),
    ]);
    return `
      <h2 class="deck-h2">Operating profile</h2>
      <p class="muted">Choose Cipher's emphasis. Both profiles share your conversations and projects. Permissions remain separately controlled.</p>
      ${profile.error ? unreadable(profile.route, profile.error) : profile.value ? `<p>Current: <strong>${esc(profile.value.label)}</strong></p><div class="quick-ask">${(profile.value.choices || []).map(p => `<button data-operating-profile="${esc(p.id)}" aria-pressed="${profile.value.mode === p.id}">${esc(p.label)}</button>`).join('')}</div>` : '<p role="status">Operating profile unavailable.</p>'}
      <h2 class="deck-h2">Workstation discovery</h2>
      <p class="muted">Discovery is optional. Review the consent screen before scanning for projects and tools.</p>
      <div class="quick-ask"><button data-discovery-open>Workstation setup</button></div>
      <h2 class="deck-h2">Workstation resources</h2>
      <p class="muted">Live CPU, memory, storage, GPU and power readings are in BODY. Missing sensors are labeled unavailable rather than guessed.</p>
      <div class="quick-ask"><button data-section-open="body">View workstation resources</button></div>
      <h2 class="deck-h2">Browser companion</h2>
      <p class="muted" role="status">A Chrome/Edge Cipher extension and side panel are not installed in this build. There is no browser switch to enable yet. The desktop WebView handoff is not the browser extension.</p>
      <h2 class="deck-h2">The droid</h2>
      ${sup.error ? unreadable(sup.route, sup.error) : `
      ${stat('Overlay', sup.value?.available ? 'built' : 'NOT BUILT', sup.value?.available ? 'good' : 'warn')}
      ${stat('Running', sup.value?.running ? 'yes' : 'no', sup.value?.running ? 'good' : 'dim')}
      ${stat('Binary', esc(sup.value?.path || '—'), 'dim')}
      ${stat('Reason', esc(sup.value?.reason || '—'), 'dim')}`}
      <div class="quick-ask">
        <button data-droid="start">Start droid</button>
        <button data-droid="stop">Stop droid</button>
      </div>
      <p class="muted">Single click opens the chat bubble. Double click opens this deck.
      Right click opens the quick menu. Drag to move; the position is remembered.</p>

      <h2 class="deck-h2">Capability growth</h2>
      <p class="muted">The registry is a data contract, not a hardcoded set of cards. New
      capabilities appear in HANDS automatically once they are registered and health-checked.</p>
      ${reg.error ? unreadable(reg.route, reg.error) : `
      ${stat('Registered', String(reg.value?.entries?.length ?? 0))}
      ${stat('Ready', String(reg.value?.counts?.READY ?? 0), 'good')}
      ${stat('Not ready', String((reg.value?.entries?.length ?? 0) - (reg.value?.counts?.READY ?? 0)), 'warn')}`}
      ${recipes.error ? unreadable(recipes.route, recipes.error) : stat('Workflows', String(recipes.value?.recipes?.length ?? 0))}

      <h2 class="deck-h2">Plugins and extensions</h2>
      <p class="muted" role="status">This build has no installable plugin catalog. HANDS lists Cipher's built-in capabilities; it is not a plugin store. Plugin choices and permissions need to be agreed before a catalog is populated.</p>

      <h2 class="deck-h2">Not connected</h2>
      <p class="muted">MCP connectors: none configured. Remote providers: none — Cipher has no
      cloud route. Vision: not supported by this engine. Camera capture: not wired. These are
      absences, and they are listed as absences. Microphone STT is installed and local-only;
      continuous listening is deliberately not implemented.</p>`;
  },
};

// --- deck controller ------------------------------------------------------
let openSection = 'home';

export function initDeck() {
  const nav = $('#deck-nav');
  nav.innerHTML = SECTIONS.map(
    (s) => `<button data-section="${s.id}" class="navbtn${s.id === 'home' ? ' on' : ''}">${s.label}</button>`,
  ).join('');
  nav.addEventListener('click', (e) => {
    const b = e.target.closest('[data-section]');
    if (!b) return;
    openSection = b.dataset.section;
    nav.querySelectorAll('.navbtn').forEach((x) => x.classList.toggle('on', x === b));
    renderSection();
    openDeck();
  });

  const tabs = $('#deck-tabs');
  tabs.innerHTML = SECTIONS.map((s) => `<button data-tab="${s.id}" class="tabbtn">${s.label}</button>`).join('');
  tabs.addEventListener('click', (e) => {
    const b = e.target.closest('[data-tab]');
    if (!b) return;
    openSection = b.dataset.tab;
    tabs.querySelectorAll('.tabbtn').forEach((x) => x.classList.toggle('on', x === b));
    renderSection();
  });

  $('#deck-close').addEventListener('click', closeDeck);
}

export async function openDeck(section = null) {
  if (section && SECTIONS.some((candidate) => candidate.id === section)) openSection = section;
  $('#deck').hidden = false;
  $('#deck-nav').querySelectorAll('[data-section]').forEach((button) => {
    button.classList.toggle('on', button.dataset.section === openSection);
  });
  await renderSection();
}

export function closeDeck() {
  $('#deck').hidden = true;
}

export function deckIsOpen() {
  return !$('#deck').hidden;
}

async function renderSection() {
  const body = $('#deck-body');
  tabsHighlight();
  body.dataset.section = '';
  body.innerHTML = '<div class="empty">loading…</div>';
  try {
    const fn = RENDER[openSection];
    body.innerHTML = fn ? await fn() : '<p class="muted">Unknown section.</p>';
  } catch (err) {
    body.innerHTML = `<p class="muted">Could not load: ${esc(String(err?.message || err))}</p>`;
  }
  // The marker lets a caller wait for THIS section to be on screen, instead
  // of guessing a delay and screenshotting the previous one.
  body.dataset.section = openSection;
  body.querySelectorAll('[data-ask]').forEach((b) =>
    b.addEventListener('click', () => {
      const input = $('#input');
      input.value = b.dataset.ask;
      input.focus();
    }),
  );
  body.querySelectorAll('[data-droid]').forEach((b) =>
    b.addEventListener('click', async () => {
      try {
        await jpost('/api/droid/supervisor', { action: b.dataset.droid });
        await renderSection();
      } catch (error) {
        body.textContent = 'Action refused: ' + (error?.message || 'Request failed');
      }
    }),
  );
  body.querySelector('[data-discovery-open]')?.addEventListener('click', () => {
    window.dispatchEvent(new Event('cipher-open-discovery'));
  });
  body.querySelector('[data-body-refresh]')?.addEventListener('click', async (event) => {
    event.currentTarget.disabled = true;
    try { await renderSection(); }
    finally { body.querySelector('[data-body-refresh]')?.removeAttribute('disabled'); }
  });
  body.querySelector('[data-section-open]')?.addEventListener('click', (event) => {
    openSection = event.currentTarget.dataset.sectionOpen;
    renderSection();
  });
  const helperForm = body.querySelector('[data-local-helper-form]');
  const helperStatus = body.querySelector('[data-local-helper-status]');
  const helperHistory = body.querySelector('[data-local-helper-history]');
  const helperSubmit = helperForm?.querySelector('[data-local-helper-submit]');
  helperForm?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = new FormData(helperForm);
    const lines = (value) => String(value || '').split(/\r?\n/).map((item) => item.trim()).filter(Boolean);
    const payload = {
      role: String(form.get('role') || ''),
      objective: String(form.get('objective') || '').trim(),
      context: String(form.get('context') || ''),
      project_root: String(form.get('project_root') || '').trim() || null,
      evidence_paths: lines(form.get('evidence_paths')),
      acceptance_criteria: lines(form.get('acceptance_criteria')),
      constraints: lines(form.get('constraints')),
      approved: form.get('approved') === 'on',
    };
    const routingResult = routingPayload(form.get('routing'));
    if (routingResult.ok !== true) {
      helperStatus.textContent = 'Helper was not started: the model choice was not understood.';
      return;
    }
    Object.assign(payload, routingResult.payload);
    if (!form.get('approved')) {
      helperStatus.textContent = 'Check the per-call authorization before starting inference.';
      return;
    }
    helperSubmit.disabled = true;
    helperStatus.textContent = 'Submitting the bounded local helper task…';
    let taskRunning = false;
    try {
      const response = await jpost('/api/delegation/local', payload, 15000);
      const operation = response?.result;
      if (response?.ok !== true || operation?.ok !== true || !operation?.task?.id) {
        throw new Error(response?.error || operation?.error || 'LOCAL_HELPER_NOT_ACCEPTED');
      }
      const task = operation.task;
      taskRunning = !['COMPLETE', 'FAILED', 'CANCELLED'].includes(task.status);
      helperStatus.textContent = 'Task queued. Cipher will not replay its supplied evidence after interruption.';
      helperHistory.querySelector('[data-local-helper-empty]')?.remove();
      const existing = [...helperHistory.querySelectorAll('[data-local-helper-card]')]
        .find((card) => card.dataset.taskId === task.id);
      if (existing) existing.outerHTML = localHelperCard(task);
      else helperHistory.insertAdjacentHTML('afterbegin', localHelperCard(task));
      helperForm.reset();
      if (taskRunning) pollLocalHelper(task.id, helperStatus, helperHistory, () => { helperSubmit.disabled = false; });
      else helperSubmit.disabled = false;
    } catch (error) {
      helperStatus.textContent = `Helper was not started: ${error?.message || 'request failed'}`;
      helperSubmit.disabled = false;
    }
  });
  helperHistory?.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-local-helper-cancel]');
    if (!button) return;
    button.disabled = true;
    try {
      const response = await jpost('/api/delegation/local/cancel', { id: button.dataset.localHelperCancel }, 10000);
      if (response?.ok !== true || response.result?.ok !== true) {
        throw new Error(response?.error || response.result?.error || 'CANCEL_FAILED');
      }
      const task = response.result.task;
      if (task) button.closest('[data-local-helper-card]').outerHTML = localHelperCard(task);
      if (helperStatus) helperStatus.textContent = 'Stop requested. No retry or replay will occur.';
      if (helperSubmit) helperSubmit.disabled = false;
    } catch (error) {
      button.disabled = false;
      if (helperStatus) helperStatus.textContent = `Could not stop helper: ${error?.message || 'request failed'}`;
    }
  });
  const activeHelper = localTasksFromDom(helperHistory).find((task) => !['COMPLETE', 'FAILED', 'CANCELLED'].includes(task.status));
  if (activeHelper?.id && helperStatus && helperHistory) {
    if (helperSubmit) helperSubmit.disabled = true;
    pollLocalHelper(activeHelper.id, helperStatus, helperHistory, () => { if (helperSubmit) helperSubmit.disabled = false; });
  }
  body.querySelectorAll('[data-operating-profile]').forEach(button => {
    button.addEventListener('click', async () => {
      button.disabled = true;
      try {
        await jpost('/api/operating-profile', { mode: button.dataset.operatingProfile });
        await renderSection();
      } catch (error) {
        button.disabled = false;
        const message = document.createElement('p');
        message.setAttribute('role', 'status');
        message.textContent = 'Profile was not changed: ' + (error?.message || 'Request failed');
        button.parentElement.after(message);
      }
    });
  });
}

function localTasksFromDom(history) {
  if (!history) return [];
  return [...history.querySelectorAll('[data-local-helper-card]')].map((card) => ({
    id: card.dataset.taskId,
    status: card.querySelector('.chip')?.textContent || 'UNKNOWN',
  }));
}

async function pollLocalHelper(id, statusNode, historyNode, onTerminal = () => {}) {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    if (!historyNode.isConnected || !statusNode.isConnected) return;
    await new Promise((resolve) => setTimeout(resolve, 900));
    let response;
    try { response = await jget(`/api/delegation/local/${encodeURIComponent(id)}`); }
    catch (error) {
      statusNode.textContent = `Status refresh failed: ${error?.message || 'request failed'}. The task was not replayed.`;
      return;
    }
    const task = response?.task;
    if (!task) {
      statusNode.textContent = 'Task status is unavailable; no replay was attempted.';
      return;
    }
    const current = [...historyNode.querySelectorAll('[data-local-helper-card]')]
      .find((card) => card.dataset.taskId === id);
    if (current) current.outerHTML = localHelperCard(task);
    statusNode.textContent = `Local helper status: ${task.status}.`;
    if (['COMPLETE', 'FAILED', 'CANCELLED'].includes(task.status)) {
      onTerminal();
      return;
    }
  }
  if (statusNode.isConnected) statusNode.textContent = 'The task is still non-terminal after the polling window. It remains visible; use Stop helper or refresh Missions to inspect it. No automatic retry was made.';
  onTerminal();
}

function tabsHighlight() {
  document.querySelectorAll('#deck-tabs .tabbtn').forEach((x) => x.classList.toggle('on', x.dataset.tab === openSection));
}

export { SECTIONS };
