// MODEL ROSTER PICKER - choosing which brain answers.
//
// THE LAWS
// ========
// 1. NOTHING MOVES UNLESS SOMETHING IS GENUINELY WORKING. The picker shows
//    the LIVE tier, and says so. It never shows a tier that is merely
//    selected - it shows the tier the engine is actually serving.
// 2. UNVERIFIED IS NOT GREEN. A tier with no measurement is shown in copper,
//    not in the verified colour, and it says UNVERIFIED.
// 3. A SWAP IS AN EVENT, NOT A FLICKER. The engine takes real time to load a
//    model. The panel says RELOADING and waits for the live model to change,
//    rather than pretending it worked.
// 4. THE MODELS THAT WERE CONSIDERED ARE SHOWN. The operator can see what
//    was rejected and WHY - including that a model on this disk cannot be
//    served by this engine at all.

import { jget, jpost } from './http-client.js';

const $ = (s) => document.querySelector(s);

const toggle = $('#model-picker-toggle');
const panel = $('#model-picker');
const list = $('#model-list');
const note = $('#model-picker-note');
const closeBtn = $('#model-picker-close');
const considered = $('#model-considered');
const consideredWrap = $('#model-considered-wrap');

let csrf = '';
let roster = null;
let swapping = false;
let pollTimer = null;

const TIER_LABEL = { resident: 'RESIDENT', deep: 'REASONER', forge: 'BUILDER' };

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined && text !== null) n.textContent = String(text);
  return n;
}

/** The colour law: green = verified, copper = unverified, teal = live. */
function verificationClass(v) {
  if (v === 'MEASURED') return 'verified';
  if (v === 'CERTIFIED') return 'certified';
  return 'unverified';
}

function fmtBytes(n) {
  if (!n || n <= 0) return 'not on disk';
  return `${(n / 1e9).toFixed(2)} GB`;
}

function renderRoster(data) {
  roster = data;
  if (!list) return;
  list.replaceChildren();

  for (const tier of data.tiers || []) {
    const row = el('div', 'model-row');
    if (tier.active) row.classList.add('active');
    if (!tier.ready) row.classList.add('unavailable');

    const head = el('div', 'model-row-head');
    head.append(el('span', 'model-tier-label', tier.label));
    const role = el('span', 'model-tier-role', TIER_LABEL[tier.tier] || tier.tier);
    head.append(role);

    const badge = el('span', `model-badge ${verificationClass(tier.verification)}`, tier.verification);
    head.append(badge);
    if (tier.battery) head.append(el('span', 'model-badge battery', `BATTERY ${tier.battery}`));
    if (tier.active) head.append(el('span', 'model-badge live', 'LIVE'));

    const job = el('p', 'model-job', tier.job || '');
    const facts = el('p', 'model-facts');
    facts.textContent = [
      tier.params_label,
      tier.quant,
      fmtBytes(tier.bytes_on_disk),
      tier.arch,
    ].filter(Boolean).join('  |  ');

    const evidence = el('p', 'model-evidence');
    evidence.textContent = tier.evidence || (tier.measured ? 'Measured on this machine.' : 'Not measured on this machine yet.');

    const actions = el('div', 'model-row-actions');
    if (tier.active) {
      actions.append(el('span', 'model-current', 'ANSWERING NOW'));
    } else if (!tier.ready) {
      actions.append(el('span', 'model-blocked', 'FILE INCOMPLETE - NOT AVAILABLE'));
    } else {
      const btn = el('button', 'model-swap-btn', swapping ? 'SWAPPING…' : 'SWAP TO THIS');
      btn.type = 'button';
      btn.dataset.tier = tier.id;
      btn.disabled = swapping || !csrf;
      btn.addEventListener('click', () => void swapTo(tier.id));
      actions.append(btn);
    }

    row.append(head, job, facts, evidence, actions);
    list.append(row);
  }

  if (considered) {
    considered.replaceChildren();
    for (const c of data.considered || []) {
      const item = el('div', 'model-considered-item');
      item.append(el('span', 'mc-name', c.label));
      item.append(el('span', 'mc-reason', c.excluded_because));
      considered.append(item);
    }
    if (consideredWrap) consideredWrap.hidden = !(data.considered || []).length;
  }
}

async function refreshRoster() {
  if (!panel || panel.hidden) return;
  try {
    const data = await jget('/api/models');
    renderRoster(data);
    if (note) {
      note.textContent = data.active_tier
        ? `One model is resident at a time. ${data.active_label} is answering now. Swapping replaces the engine's brain; the daemon, the authority, the memory and this screen all stay up.`
        : 'One model is resident at a time. Swapping replaces the engine\'s brain; the daemon, the authority, the memory and this screen all stay up.';
    }
  } catch (e) {
    if (note) note.textContent = `The roster could not be read: ${String(e?.message || e)}`;
  }
}

async function swapTo(tierId) {
  if (swapping) return;
  swapping = true;
  renderRoster(roster || { tiers: [] });
  if (note) note.textContent = 'Reloading the engine. This takes a minute or two - the model is being read from disk.';
  try {
    const res = await jpost('/api/models/swap', { tier_id: tierId });
    if (!res?.ok) {
      if (note) note.textContent = `The swap was refused: ${res?.error || 'UNKNOWN'}${res?.detail ? ' - ' + res.detail : ''}`;
      swapping = false;
      await refreshRoster();
      return;
    }
    // The engine reloads asynchronously. Wait for the LIVE tier to change -
    // do not report success before the engine is actually serving it.
    await waitForTier(tierId);
  } catch (e) {
    if (note) note.textContent = `The swap failed: ${String(e?.message || e)}`;
  } finally {
    swapping = false;
    await refreshRoster();
    stopPolling();
  }
}

function waitForTier(tierId) {
  return new Promise((resolve) => {
    const started = Date.now();
    const check = async () => {
      try {
        const data = await jget('/api/models');
        const live = (data.tiers || []).find((t) => t.active);
        if (live && live.id === tierId) {
          if (note) note.textContent = `${live.label} is answering now.`;
          resolve(true);
          return;
        }
        if (Date.now() - started > 12 * 60 * 1000) {
          if (note) note.textContent = 'The engine is still loading. It has not reported the new model yet - this is not a failure, it is a slow load.';
          resolve(false);
          return;
        }
        if (note) {
          const secs = Math.round((Date.now() - started) / 1000);
          note.textContent = `Reloading the engine... ${secs}s. The model is being read from disk.`;
        }
      } catch { /* the engine is mid-reload; keep waiting */ }
      setTimeout(check, 5000);
    };
    setTimeout(check, 4000);
  });
}

function openPicker() {
  if (!panel) return;
  panel.hidden = false;
  toggle?.setAttribute('aria-expanded', 'true');
  void refreshRoster();
  if (!pollTimer) pollTimer = setInterval(() => void refreshRoster(), 5000);
}

function closePicker() {
  if (!panel) return;
  panel.hidden = true;
  toggle?.setAttribute('aria-expanded', 'false');
  stopPolling();
}

function stopPolling() {
  if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
}

export function initModelPicker({ csrfToken } = {}) {
  csrf = csrfToken || csrf;
  toggle?.addEventListener('click', () => {
    if (panel?.hidden) openPicker(); else closePicker();
  });
  closeBtn?.addEventListener('click', closePicker);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && panel && !panel.hidden) closePicker();
  });
  document.addEventListener('click', (e) => {
    if (!panel || panel.hidden) return;
    if (panel.contains(e.target) || toggle?.contains(e.target)) return;
    closePicker();
  });
}

export function setModelPickerCsrf(token) {
  csrf = token || '';
  if (!panel?.hidden) void refreshRoster();
}

export function refreshModelPickerIfOpen() {
  if (panel && !panel.hidden) void refreshRoster();
}
