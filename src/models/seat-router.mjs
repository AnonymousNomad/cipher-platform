// THE SEAT ROUTER - which seat may serve which job, and what it refuses.
//
// This module NAMES a seat. It never starts an engine, never swaps a model and
// never touches production. Naming the production seat is not a production model
// swap; performing one still needs the operator's word.
//
// Every refusal is returned with the full list of seats that were considered and
// why each was set aside, so a caller never has to guess what was skipped.

import { SEATS, SEAT_JOBS, seatEndpoint } from './seats.mjs';

export const SEAT_ROUTER_SCHEMA = 'cipher-seat-router/1';

export function selectSeat({ job, lane = 'sidecar', autonomous = false } = {}) {
  if (!SEAT_JOBS.includes(job)) {
    return {
      ok: false,
      schema: SEAT_ROUTER_SCHEMA,
      error: 'UNKNOWN_JOB',
      detail: 'job must be one of ' + SEAT_JOBS.join(', '),
      considered: [],
    };
  }
  if (lane !== 'production' && lane !== 'sidecar') {
    return {
      ok: false,
      schema: SEAT_ROUTER_SCHEMA,
      error: 'UNKNOWN_LANE',
      detail: 'lane must be production or sidecar',
      considered: [],
    };
  }
  const considered = [];
  const candidates = [];
  for (const seat of SEATS) {
    if (seat.lane !== lane) continue;
    if (!seat.jobs.includes(job)) {
      considered.push({ seat: seat.id, eligible: false, reason: 'JOB_NOT_OFFERED' });
      continue;
    }
    const endpoint = seatEndpoint(seat);
    if (!endpoint.configured) {
      considered.push({ seat: seat.id, eligible: false, reason: endpoint.reason, detail: endpoint.detail });
      continue;
    }
    if (autonomous && seat.autonomous_allowed !== true) {
      considered.push({
        seat: seat.id,
        eligible: false,
        reason: 'NOT_AN_AUTONOMOUS_BRAIN',
        detail: seat.gating.map((g) => g.code).join(', ') || 'this seat may not act on its own',
      });
      continue;
    }
    const rank = Number.isFinite(seat.preference?.[job]) ? seat.preference[job] : 999;
    candidates.push({ seat, endpoint, rank });
    considered.push({ seat: seat.id, eligible: true, rank });
  }
  candidates.sort((a, b) => a.rank - b.rank || a.seat.id.localeCompare(b.seat.id));
  if (candidates.length === 0) {
    return {
      ok: false,
      schema: SEAT_ROUTER_SCHEMA,
      error: 'NO_SEAT_FOR_JOB',
      detail: 'no ' + lane + ' seat can serve ' + job + (autonomous ? ' autonomously' : ''),
      considered,
    };
  }
  const chosen = candidates[0];
  return {
    ok: true,
    schema: SEAT_ROUTER_SCHEMA,
    job,
    lane,
    autonomous,
    seat: chosen.seat,
    endpoint: chosen.endpoint,
    considered,
  };
}

// Every seat that may serve a job in a lane, ordered by measured preference.
// This is a projection for a reader, not a decision.
export function seatsForJob(job, lane = 'sidecar') {
  if (!SEAT_JOBS.includes(job)) return [];
  return SEATS
    .filter((seat) => seat.lane === lane && seat.jobs.includes(job))
    .map((seat) => ({
      seat: seat.id,
      label: seat.label,
      rank: Number.isFinite(seat.preference?.[job]) ? seat.preference[job] : 999,
      autonomous_allowed: seat.autonomous_allowed === true,
      gating: seat.gating.map((g) => g.code),
      endpoint: seatEndpoint(seat),
    }))
    .sort((a, b) => a.rank - b.rank || a.seat.localeCompare(b.seat));
}
