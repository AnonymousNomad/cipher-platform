// Pairing page behaviour for pair.html. The daemon serves every page under a
// Content-Security-Policy whose script directive allows only same-origin files,
// so this logic cannot live inline in the page: an inline script element never
// executes and the page renders with no behaviour at all. Loaded as a module,
// which the browser defers until the document is parsed.
const $ = (id) => document.getElementById(id);
function setState(el, msg, cls){ el.className = 'state' + (cls ? ' ' + cls : ''); el.textContent = msg; }

async function claimToken(token){
  const r = await fetch('/api/session/start', { method:'POST', credentials:'same-origin',
    headers:{ Authorization:'Bearer ' + token, 'Content-Type':'application/json' }, body:'{}' });
  if (!r.ok) throw new Error('session HTTP ' + r.status);
  return r.json();
}

async function loadOffer(){
  setState($('state'), 'Asking the daemon for a pairing code...');
  let j = null;
  try {
    const r = await fetch('/api/pairing/offer?usb=1', { credentials:'same-origin' });
    j = await r.json().catch(() => null);
    if (r.status === 401) { $('offer').classList.add('hidden'); $('paste').classList.remove('hidden'); setState($('state'), 'This browser has no Cipher session yet - paste the operator token below to open one.', 'err'); return; }
  } catch (e) {
    setState($('state'), 'The daemon is unreachable - /api/pairing/offer could not be read (' + String(e).slice(0, 80) + ').', 'err');
    return;
  }
  if (!j || !j.available) {
    setState($('state'), '/api/pairing/offer answered: ' + ((j && j.reason) || 'PAIRING_UNAVAILABLE'), 'err');
    return;
  }
  $('paste').classList.add('hidden');
  $('offer').classList.remove('hidden');
  $('qrimg').src = j.qr;
  $('addr').textContent = 'the device will talk to ' + j.address + ' (over the USB cable)';
  setState($('state'), 'Code is live. It contains the same credential your operator token file holds - scan it with YOUR tablet only.', 'ok');
}

$('pastego').addEventListener('click', async () => {
  const token = $('tok').value.trim();
  if (!/^[A-Za-z0-9]{40,}$/.test(token)) { setState($('pastestate'), 'That does not look like the 64-character token.', 'err'); return; }
  $('pastego').disabled = true;
  try { await claimToken(token); setState($('pastestate'), 'Session opened on this PC.', 'ok'); await loadOffer(); }
  catch (e) { setState($('pastestate'), 'The daemon refused: ' + String(e).slice(0, 100), 'err'); }
  $('pastego').disabled = false;
});
$('reload').addEventListener('click', loadOffer);
loadOffer();
