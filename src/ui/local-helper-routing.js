// WHICH LOCAL MODEL ANSWERS A DELEGATED HELPER TURN - the surface half of the
// seat contract.
//
// The server already accepts 'seat' or 'job' on POST /api/delegation/local and
// refuses anything else. What was missing was the operator's side of it: no
// surface let a person choose. This module builds those choices from the
// read-only seat projection and turns one choice into the request keys.
//
// It has no DOM and no server access: the deck imports it, renders the markup
// it returns, and posts the payload it returns. A seat that is not configured
// is offered as a disabled option that says why, never quietly pointed at the
// resident. The server remains the authority for every refusal.

export const ROUTING_FIELD = 'routing';
export const SEAT_TABLE_SCHEMA = 'cipher-seat-table/1';

const DEFAULT_LABEL = 'Cipher — the resident model (default)';

const JOB_LABEL = {
  assistant: 'Best seat for everyday assistant work',
  research: 'Best seat for research',
  code: 'Best seat for code',
  plan: 'Best seat for planning',
  game: 'Best seat for game work',
  sidecar: 'Best seat for sidecar work',
};

const NOTE_LOADED =
  'A seat is a second local model beside Cipher. Its engine must already be running — this panel does not start one — and if it does not answer, the task fails. Cipher never substitutes another model.';
const NOTE_UNLOADED =
  'The seat list could not be loaded, so only the resident model can be chosen.';

// Seat ids and job names are lowercase tokens; anything else is not a choice
// this surface ever offers, so it is refused here instead of being posted.
const TOKEN = /^[a-z0-9][a-z0-9-]{0,63}$/;

const esc = (value) =>
  String(value ?? '').replace(/[&<>"]/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[character]));

function defaultOption() {
  return { value: '', label: DEFAULT_LABEL, group: 'default', disabled: false, title: 'Cipher answers with its resident model.' };
}

export function routingChoices(projection) {
  const seats = projection?.schema === SEAT_TABLE_SCHEMA && Array.isArray(projection.seats) ? projection.seats : null;
  if (!seats) return { loaded: false, options: [defaultOption()] };

  const sidecars = seats.filter((seat) => seat?.lane === 'sidecar' && typeof seat.id === 'string' && seat.id);
  const jobs = [];
  for (const seat of seats) {
    for (const job of Array.isArray(seat?.jobs) ? seat.jobs : []) {
      if (typeof job === 'string' && job && !jobs.includes(job)) jobs.push(job);
    }
  }

  const options = [defaultOption()];
  for (const job of jobs) {
    const servers = sidecars.filter((seat) => (Array.isArray(seat.jobs) ? seat.jobs : []).includes(job) && seat.endpoint?.configured === true);
    options.push({
      value: 'job:' + job,
      label: JOB_LABEL[job] || 'Best seat for ' + job + ' work',
      group: 'job',
      disabled: servers.length === 0,
      title: servers.length
        ? 'Cipher picks the best configured seat for this kind of work.'
        : 'No configured seat offers this job, so this choice would be refused.',
    });
  }
  for (const seat of sidecars) {
    const configured = seat.endpoint?.configured === true;
    options.push({
      value: 'seat:' + seat.id,
      label: String(seat.label || seat.id) + (configured ? '' : ' — not configured'),
      group: 'seat',
      disabled: !configured,
      title: configured
        ? 'Serves: ' + (Array.isArray(seat.jobs) ? seat.jobs.join(', ') : 'nothing recorded')
        : String(seat.endpoint?.detail || seat.endpoint?.reason || 'this seat is not configured'),
    });
  }
  return { loaded: true, options };
}

function optionMarkup(option) {
  return (
    '<option value="' + esc(option.value) + '"' +
    (option.disabled ? ' disabled' : '') +
    (option.title ? ' title="' + esc(option.title) + '"' : '') +
    '>' + esc(option.label) + '</option>'
  );
}

export function routingSelectMarkup(routing) {
  const options = Array.isArray(routing?.options) ? routing.options : [defaultOption()];
  const of = (group) => options.filter((option) => option.group === group);
  const group = (label, groupName) => {
    const members = of(groupName);
    return members.length ? '<optgroup label="' + esc(label) + '">' + members.map(optionMarkup).join('') + '</optgroup>' : '';
  };
  return (
    '<label>Which model answers' +
    '<select name="' + ROUTING_FIELD + '" data-local-helper-routing>' +
    of('default').map(optionMarkup).join('') +
    group('Best seat for a kind of work', 'job') +
    group('A specific seat', 'seat') +
    '</select></label>' +
    '<p class="muted" data-local-helper-routing-note>' + esc(routing?.loaded ? NOTE_LOADED : NOTE_UNLOADED) + '</p>'
  );
}

// One choice becomes the request keys, and never both: the server refuses a
// turn that names a seat and a job together.
export function routingPayload(choice) {
  const raw = typeof choice === 'string' ? choice.trim() : '';
  if (!raw) return { ok: true, payload: {} };
  const separator = raw.indexOf(':');
  const kind = separator > 0 ? raw.slice(0, separator) : '';
  const name = separator > 0 ? raw.slice(separator + 1) : '';
  if ((kind !== 'seat' && kind !== 'job') || !TOKEN.test(name)) {
    return { ok: false, error: 'ROUTING_CHOICE_INVALID' };
  }
  return { ok: true, payload: kind === 'seat' ? { seat: name } : { job: name } };
}
