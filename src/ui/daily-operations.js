const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (character) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[character]));

const list = (value, limit = 5) => Array.isArray(value) ? value.slice(0, limit) : [];
const sourceStamp = (source, observedAt) =>
  `<small class="muted">Source: ${esc(source)} · observed ${esc(observedAt || 'time unavailable')}</small>`;

function reading(signal, unit = '') {
  if (!signal || typeof signal !== 'object') return 'UNAVAILABLE';
  if (signal.state === 'VALUE') return `${esc(signal.value)}${unit ? ` ${esc(unit)}` : ''}`;
  if (signal.state === 'UNSUPPORTED') return 'NOT SUPPORTED';
  if (signal.state === 'STALE') return `STALE${signal.value == null ? '' : ` (${esc(signal.value)})`}`;
  return 'UNAVAILABLE';
}

function row(label, value) {
  return `<div class="stat-line"><span class="k">${esc(label)}</span><span class="v">${value}</span></div>`;
}

function renderTasks(tasks) {
  if (!tasks) return '<p class="muted">Task ledger unavailable; no count is inferred.</p>';
  const open = (Array.isArray(tasks.tasks) ? tasks.tasks : [])
    .filter((task) => task?.status === 'open')
    .slice(0, 5);
  if (!open.length) return '<p class="muted">No open operator tasks were reported.</p>';
  return `<ul class="attention">${open.map((task) =>
    `<li><strong>${esc(task.owner || 'unassigned')}</strong> · ${esc(task.text || 'Task text unavailable')}</li>`
  ).join('')}</ul>`;
}

function renderContinuity(snapshot) {
  if (!snapshot || snapshot.ok !== true) return '<p class="muted">Delegation continuity is unavailable; no task state is inferred.</p>';
  const allTasks = Array.isArray(snapshot.tasks) ? snapshot.tasks : [];
  const tasks = allTasks.slice(0, 5);
  const counts = allTasks.reduce((result, task) => {
    const status = task?.continuity?.classification || 'UNKNOWN';
    result[status] = (result[status] || 0) + 1;
    return result;
  }, {});
  const summary = ['ACTIVE', 'INTERRUPTED', 'STALE', 'UNKNOWN']
    .map((status) => `${counts[status] || 0} ${status.toLowerCase()}`).join(' · ');
  const rows = tasks.map((task) => {
    const continuity = task?.continuity || {};
    const id = String(task?.id || 'unknown task');
    const reasons = list(continuity.reasonCodes, 4).join(', ') || 'no reason supplied';
    return `<li><strong>${esc(continuity.classification || 'UNKNOWN')}</strong> · ${esc(id)} — ${esc(reasons)}</li>`;
  }).join('');
  const truncation = allTasks.length > tasks.length
    ? `<p class="muted">Showing ${tasks.length} of ${allTasks.length} delegation records.</p>`
    : '';
  return `<p>${esc(summary)}</p>${rows ? `<ul class="attention">${rows}</ul>` : '<p class="muted">No delegated task records were found.</p>'}${truncation}`;
}

function renderInitiative(initiative) {
  if (!initiative || !Array.isArray(initiative.suggestions)) {
    return '<p class="muted">Project review unavailable; no project state is inferred.</p>';
  }
  const proposals = list(initiative.suggestions, 3);
  if (!proposals.length) return '<p class="muted">No current evidence-backed proposals.</p>';
  return `<ul class="attention">${proposals.map((proposal) => {
    const refs = list(proposal.evidence, 2).map((item) => {
      const label = [item.source, item.project, item.detail].filter(Boolean).join(' · ');
      return `<small class="muted">Evidence: ${esc(label)}${item.observed_at ? ` · ${esc(item.observed_at)}` : ''}</small>`;
    }).join('');
    return `<li><strong>${esc(proposal.priority || 'UNKNOWN')}</strong> · ${esc(proposal.title || 'Untitled finding')}<br>${esc(proposal.finding || 'Finding unavailable')}${refs ? `<br>${refs}` : '<br><small class="muted">Evidence reference unavailable.</small>'}</li>`;
  }).join('')}</ul>`;
}

function renderProjectStatus(snapshot) {
  if (!snapshot || snapshot.ok !== true) {
    return '<p class="muted">Project repository snapshot unavailable; no Git state is inferred.</p>';
  }
  const projects = list(snapshot.projects, 30);
  if (!projects.length) return '<p class="muted">No commissioned project snapshots were reported.</p>';
  const rows = projects.map((project) => {
    const state = ['DIRTY', 'CLEAN', 'NOT_A_REPOSITORY'].includes(project?.gitState)
      ? project.gitState
      : 'UNKNOWN';
    const branch = typeof project?.branch === 'string' ? project.branch : 'branch unavailable';
    const head = typeof project?.head === 'string' ? project.head.slice(0, 12) : 'HEAD unavailable';
    const tracked = Number.isSafeInteger(project?.trackedChanges) ? project.trackedChanges : 'unknown';
    const untracked = Number.isSafeInteger(project?.untracked) ? project.untracked : 'unknown';
    return `<li><strong>${esc(state)}</strong> · ${esc(project?.name || 'Unnamed project')}<br>
      <small class="muted">${esc(branch)} · HEAD ${esc(head)} · tracked ${esc(tracked)} · untracked ${esc(untracked)}</small><br>
      ${sourceStamp('commissioned Git snapshot', project?.observedAt)}</li>`;
  }).join('');
  const shown = Number.isSafeInteger(snapshot.displayedCount) ? snapshot.displayedCount : projects.length;
  const total = Number.isSafeInteger(snapshot.projectCount) ? snapshot.projectCount : null;
  const truncation = snapshot.truncated === true
    ? `<p class="muted">Showing ${esc(shown)} of ${esc(total ?? 'unknown')} registered projects.</p>`
    : '';
  return `<p class="muted">Cached commissioning evidence only; this panel did not run Git. Verify live state before acting.</p>
    <ul class="attention">${rows}</ul>${truncation}
    ${sourceStamp(snapshot.source || 'project registry', snapshot.snapshotAt)}`;
}

function unwrap(value) {
  return value && typeof value === 'object' && value.result && typeof value.result === 'object'
    ? value.result
    : value;
}

export function renderDailyOperations({ status, telemetry, registry, initiative, tasks, continuity, mesh, projectStatus, observedAt } = {}) {
  const signals = telemetry?.signals || {};
  const workerMesh = unwrap(mesh);
  const ownAssignments = list(workerMesh?.assignments, 200)
    .filter((assignment) => assignment?.owner === workerMesh?.self && assignment?.status === 'ACTIVE')
    .slice(0, 5);
  const assignments = workerMesh?.availability === 'AVAILABLE'
    ? ownAssignments.length
      ? `<ul class="attention">${ownAssignments.map((assignment) => `<li>${esc(assignment.project)} · ${esc(assignment.status)}</li>`).join('')}</ul>`
      : '<p class="muted">No active assignment is recorded for Cipher.</p>'
    : '<p class="muted">Worker Mesh unavailable; ownership is not inferred.</p>';
  const ready = registry?.counts?.READY;
  const total = Array.isArray(registry?.entries) ? registry.entries.length : null;
  const operationStatus = status ? `${esc(status.name || 'Cipher')} · ${Math.max(0, Number(status.uptime_s) || 0)} seconds uptime` : 'Cipher status unavailable';

  return `<section class="daily-operations" aria-label="Daily Operations read-only brief">
    <h3>Daily Operations</h3>
    <p class="muted">Read-only snapshot. It reports source state and proposals; it does not start or resume work.</p>
    <div class="deck-split">
      <section>
        <h4>Runtime &amp; workstation</h4>
        ${row('Cipher', operationStatus)}
        ${row('Tool registry', registry ? `${esc(ready ?? 'UNKNOWN')} / ${esc(total ?? 'UNKNOWN')} ready` : 'UNAVAILABLE')}
        ${row('CPU load', reading(signals.cpu_load_pct, '%'))}
        ${row('RAM use', reading(signals.ram_used_pct, '%'))}
        ${row('Disk free', reading(signals.disk_free_gb, 'GB'))}
        ${sourceStamp('Cipher status and workstation telemetry', telemetry?.sampled_at || observedAt)}
      </section>
      <section>
        <h4>Task &amp; delegation state</h4>
        ${renderTasks(tasks)}
        ${renderContinuity(continuity)}
        ${sourceStamp('Persistent task ledger and delegation snapshot', observedAt)}
      </section>
    </div>
    <div class="deck-split">
      <section>
        <h4>Project attention</h4>
        ${renderInitiative(initiative)}
        <details><summary>Repository snapshots</summary>${renderProjectStatus(projectStatus)}</details>
        ${sourceStamp('Initiative rules over commissioned project evidence', initiative?.generated_at || observedAt)}
      </section>
      <section>
        <h4>Ownership</h4>
        ${assignments}
        ${sourceStamp('Worker Mesh read-only state', workerMesh?.ts || observedAt)}
      </section>
    </div>
  </section>`;
}
