// PENDING — what is waiting on the operator.
//
// The approve/deny buttons that shipped in the constellation shell were wired
// to nothing, and the permission block said "NO PERMISSION CONTROLS IN THIS
// VIEW" because there was nothing to control. Now there is: a pending
// question (the resident asked something and is WAITING) or a pending
// approval (an action is BLOCKED). Both are visible here, and an approval
// can be executed.
//
// SECURITY: the execute path can only run what was ALREADY REQUESTED and
// ALREADY APPROVED. The operator cannot inject a capability or its arguments
// through this panel - the capability and the arguments come from the pending
// record itself.

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

async function apiGet(path) {
  const r = await fetch(path, { credentials: 'same-origin', headers: { Accept: 'application/json' } });
  if (!r.ok) throw new Error('HTTP_' + r.status);
  return await r.json();
}
async function apiPost(path, body) {
  const r = await fetch(path, {
    method: 'POST', credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body || {}),
  });
  if (!r.ok) throw new Error('HTTP_' + r.status);
  return await r.json();
}

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}

let current = [];

function renderPending(list, unreadable) {
  current = list || [];
  const host = $('#pending-list');
  const count = $('#pending-count');
  if (!host) return;
  if (count) count.textContent = unreadable ? 'UNREADABLE' : current.length ? String(current.length).padStart(2, '0') : 'NONE';

  // The legacy permission buttons now have something real to control.
  const approve = $('#perm-approve');
  const deny = $('#perm-deny');
  const head = $('.perm-head');
  const openApproval = current.find((p) => p.kind === 'approval');
  if (approve) approve.hidden = !openApproval;
  if (deny) deny.hidden = !openApproval;
  if (head) head.textContent = unreadable ? 'COULD NOT READ /api/pending' : openApproval ? 'PENDING APPROVAL — DECIDE BELOW' : 'NOTHING WAITING ON YOU';

  host.replaceChildren();
  if (unreadable) {
    // AN UNREADABLE QUEUE IS NOT AN EMPTY QUEUE. Saying "nothing waiting on you"
    // while the read failed tells the operator to stop looking.
    host.appendChild(el('div', 'pending-empty', String(unreadable)));
    return;
  }
  if (!current.length) {
    host.appendChild(el('div', 'pending-empty', 'NOTHING WAITING ON YOU'));
    return;
  }
  for (const p of current) {
    const item = el('div', 'pending-item');
    item.setAttribute('data-kind', p.kind);

    const top = el('div', 'pending-top');
    top.appendChild(el('span', 'pending-kind', p.kind === 'question' ? 'QUESTION' : 'APPROVAL'));
    if (p.capability) top.appendChild(el('span', 'pending-cap', p.capability));
    if (p.run_id) top.appendChild(el('span', 'pending-run', String(p.run_id).slice(0, 18)));
    item.appendChild(top);

    if (p.question) item.appendChild(el('div', 'pending-q', p.question));
    if (p.args_summary) item.appendChild(el('div', 'pending-args', p.args_summary));
    if (p.reason) item.appendChild(el('div', 'pending-reason', p.reason));

    if (p.kind === 'approval') {
      const actions = el('div', 'pending-actions');
      const ok = el('button', 'pending-yes', 'APPROVE');
      const no = el('button', 'pending-no', 'DENY');
      ok.addEventListener('click', () => decide(p.id, 'approved', ok));
      no.addEventListener('click', () => decide(p.id, 'denied', no));
      actions.append(ok, no);
      item.appendChild(actions);
    } else {
      const hint = el('div', 'pending-hint', 'ANSWER IN THE CONVERSATION — THE TURN RESUMES');
      item.appendChild(hint);
    }
    host.appendChild(item);
  }
}

async function decide(id, decision, btn) {
  if (btn) { btn.disabled = true; btn.textContent = decision === 'approved' ? 'APPROVED' : 'DENIED'; }
  try {
    if (decision === 'approved' && current.find((p) => p.id === id)?.capability) {
      // Run exactly what was requested - the capability and the arguments come
      // from the pending record, never from this panel.
      const r = await apiPost('/api/pending/execute', { id });
      const outcome = r?.result?.ok ? 'EXECUTED' : (r?.result?.error || 'REFUSED');
      const note = el('div', 'pending-note', 'RESULT: ' + String(outcome));
      const item = btn?.closest('.pending-item');
      if (item) item.appendChild(note);
    } else {
      await apiPost('/api/pending/decide', { id, decision });
    }
  } catch (e) {
    const note = el('div', 'pending-note bad', 'FAILED: ' + String(e?.message || e));
    btn?.closest('.pending-item')?.appendChild(note);
  }
  await refreshPending();
}

async function refreshPending() {
  try {
    const r = await apiGet('/api/pending');
    renderPending(r?.pending || []);
  } catch (e) {
    renderPending([], '/api/pending could not be read: ' + String(e?.message || e));
  }
}

// The legacy permission buttons act on the newest open approval.
document.addEventListener('DOMContentLoaded', () => {
  const approve = $('#perm-approve');
  const deny = $('#perm-deny');
  const decideNewest = async (decision) => {
    const open = current.find((p) => p.kind === 'approval');
    if (open) await decide(open.id, decision, approve);
  };
  approve?.addEventListener('click', () => decideNewest('approved'));
  deny?.addEventListener('click', () => decideNewest('denied'));
  refreshPending();
  setInterval(refreshPending, 5000);
});
