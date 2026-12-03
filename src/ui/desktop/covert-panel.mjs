const MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (character) => MAP[character]);

function unavailableStatus() {
  return {
    available: false, state: 'UNAVAILABLE', reason: 'COVERT_STATUS_NOT_OBSERVED', facade: null, ui: null,
    health: { observed: false, state: null, error: 'NOT_OBSERVED' },
    workspace: { observed: false, entry_count: null, error: 'NOT_OBSERVED' },
    git: { observed: false, git_repo: null, branch: null, oid: null, change_count: null, error: 'NOT_OBSERVED' },
    lsp: { observed: false, servers: [], error: 'NOT_OBSERVED' },
    authority: { session_established: false, read_only: true, mutation: 'DISABLED' },
  };
}

export function covertBadge(status) {
  const state = ['AVAILABLE', 'DEGRADED', 'UNAVAILABLE'].includes(status?.state) ? status.state : 'UNAVAILABLE';
  return { text: state, className: state === 'AVAILABLE' ? 'live' : state === 'DEGRADED' ? 'now' : 'bad' };
}

function row(key, value, badgeText, badgeClass = '') {
  return '<div class="lx-row"><span class="k">' + esc(key) + '</span><span class="v">'
    + esc(value) + '</span><span class="lx-badge ' + esc(badgeClass) + '">' + esc(badgeText) + '</span></div>';
}

function openLink(status) {
  if (!status.available || typeof status.ui !== 'string') return null;
  try {
    const url = new URL(status.ui);
    if (!['http:', 'https:'].includes(url.protocol) || !['127.0.0.1', 'localhost', '[::1]', '::1'].includes(url.hostname)
      || url.username || url.password || url.search || url.hash || url.pathname !== '/') return null;
    return '<div class="lx-row"><span class="k">NAVIGATION</span><span class="v"><a href="' + esc(url.origin)
      + '" target="_blank" rel="noreferrer">Open Covert</a></span><span class="lx-badge live">READ ONLY</span></div>';
  } catch { return null; }
}

export function renderCovertPanel(input) {
  const status = input && typeof input === 'object' ? input : unavailableStatus();
  const badge = covertBadge(status);
  const rows = [row('RESULT', status.reason || badge.text, badge.text, badge.className)];
  rows.push(row('FACADE', status.facade || 'NOT CONFIGURED', 'LOOPBACK', 'wired'));
  rows.push(row('UI', status.ui || 'NOT CONFIGURED', 'LOOPBACK', 'wired'));
  rows.push(row('HEALTH', status.health?.observed ? status.health.state : (status.health?.error || 'NOT OBSERVED'),
    status.health?.observed ? 'OBSERVED' : 'UNAVAILABLE', status.health?.observed ? 'live' : 'na'));
  rows.push(row('WORKSPACE', status.workspace?.observed
    ? `${status.workspace.entry_count} visible entries (returned view, not whole-tree total)`
    : (status.workspace?.error || 'NOT OBSERVED'), status.workspace?.observed ? 'OBSERVED' : 'UNAVAILABLE',
  status.workspace?.observed ? 'live' : 'na'));
  const git = status.git?.observed
    ? (status.git.git_repo
      ? `${status.git.branch || 'detached'} / ${status.git.oid || 'OID UNAVAILABLE'} / ${status.git.change_count} changes`
      : 'not a Git repository')
    : (status.git?.error || 'NOT OBSERVED');
  rows.push(row('GIT', git, status.git?.observed ? 'OBSERVED' : 'UNAVAILABLE', status.git?.observed ? 'live' : 'na'));
  if (status.lsp?.observed) {
    if (!status.lsp.servers.length) rows.push(row('LSP', 'no language servers reported', 'OBSERVED', 'live'));
    for (const server of status.lsp.servers) {
      rows.push(row(`LSP ${server.language_id}`, server.status, 'NOT STARTED BY CIPHER', 'wired'));
    }
  } else rows.push(row('LSP', status.lsp?.error || 'NOT OBSERVED', 'UNAVAILABLE', 'na'));
  rows.push(row('AUTHORITY', 'READ ONLY / MUTATIONS DISABLED', 'NO APPROVAL', 'wired'));
  rows.push(row('PROVENANCE', '/api/covert/status -> Covert health + workspace + Git status + LSP status', 'FOUR GET ROUTES', 'wired'));
  const link = openLink(status);
  rows.push(link || row('NAVIGATION', 'OPEN COVERT DISABLED', 'UNAVAILABLE', 'na'));
  return rows.join('');
}
