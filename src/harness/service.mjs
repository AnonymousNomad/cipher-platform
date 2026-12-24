// THE HARNESS SERVICE SEAM - one execution path for every tier.
//
// WHY THIS FILE EXISTS
// --------------------
// The harness kernel can run a mission. It cannot decide WHICH mission, for
// WHICH model, under WHICH approval, and it cannot name the other side of a
// delegation. Those are product decisions, and they used to live in whatever
// surface happened to ask for a run. That is exactly how a local surface and
// a cloud surface drift apart: each one grows its own receipt, its own
// policy and its own idea of what a model is.
//
// The seam is the single place where a mission becomes a run. Both tiers
// enter here. A surface is a view; the seam is the instrument.
//
// THE LAWS
// --------
//  1. ONE EXECUTION PATH. A local turn and a cloud turn are the same call
//     with a different model identity and a different execution mode. The
//     evidence schema is identical, and the parity gate proves it.
//  2. ONE APPROVAL MATRIX. The matrix is DEFAULT_POLICY_BY_CLASS, read by
//     the kernel. This file does NOT register a second copy of it: a
//     duplicated product default is a measurement defect waiting to be
//     discovered, because the two copies could drift and only one of them
//     would be the truth.
//  3. THE COUNTERPART IS NAMED BY THE ROUTE LAYER. A delegation receipt
//     never contains a hand-typed specialist name. The product resolves the
//     route and the receipt carries that route's own state, so a receipt
//     cannot claim a lane that does not exist.
//  4. HONESTY IS A FIELD, NOT A COMMENT. The provider is FIXTURE, the model
//     result is NOT_A_MODEL_RESULT, the real-model gate is NOT_RUN, the
//     egress is NONE and the credits are zero - in the record that travels
//     with the run, not only in this file.

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Registries } from './registries.mjs';
import { createKernel } from './kernel.mjs';
import { sha256Json, harnessCodeFingerprint } from './evidence.mjs';
import { ContextContract } from './context.mjs';
import { modelRegistryView } from './model-adapters.mjs';
import { buildOwnComputerContract, buildOwnComputerFetchers } from './own-computer.mjs';
import { REVIEW_MANDATE_TOOL, CHALLENGE_MANDATE_TOOL, buildReviewMandate, buildChallengeMandate } from './mandates.mjs';
import { createFileWriteBinding } from './write-binding.mjs';
import { COMPUTER_TOOLS, isComputerTool } from './computer-tools.mjs';
import { createSeamApprovalBridge } from './pending-approval.mjs';
import { createMissionJournal } from './mission-journal.mjs';
import { createIdentityChain } from './identity-chain.mjs';
import { scrubSecretText } from '../execution-trace.mjs';
import { endComputerUse } from '../capabilities/computer.mjs';

export const HARNESS_SERVICE_SCHEMA = 'cipher-harness-service/1';
export const DELEGATION_RECEIPT_SCHEMA = 'cipher-delegation-receipt/1';
export const MISSION_RECEIPT_SCHEMA = 'cipher-harness-mission-receipt/1';
export const MISSION_CONTEXT_SCHEMA = 'cipher-harness-mission-context/1';

// THE IN-FLIGHT TIER REGISTRY.
//
// DECIDED 2026-12-05 (docs/design/2026-12-05-tier-overlap-policy.md): a mission of
// one tier may not start while a mission of the OTHER tier is inside its kernel
// run. The egress guard is process-wide, so an overlap would let one run's egress
// record carry the other's attempts - evidence attributed to a run that never
// made it.
//
// It is MODULE-LEVEL, not per service instance, because every caller resolves to
// this one module record: harness/local-routes.mjs and cloud/routes.mjs import it
// statically and delegation/cloud-adapter.mjs imports this same specifier
// dynamically. A per-instance registry would let two instances overlap.
//
// An entry lives only across `await kernel.runMission(...)` and is released in a
// `finally`, so a mission that throws cannot lock the other tier out for the life
// of the process, and the delegation loop - which runs AFTER the kernel run - can
// still start a counterpart of the other tier.
const IN_FLIGHT_TIERS = new Map(); // missionId -> { tier, execution }

// THE INSTRUMENT'S OWN TOOL SET.
//
// The ids of the mutating tools are the SAME ids the Phase 2 instrument used
// (file_write, terminal_execute, network_probe), so the model-shaped
// structural patches keep applying to the product's own tools instead of
// quietly becoming dead code. The read tools are the seam's own projections.
export const SERVICE_TOOLS = [
  { id: 'context_observe', capability_class: 'read', execution: 'local', binding: { kind: 'internal', name: 'context_observe' }, egress: 'none' },
  { id: 'mission_manifest', capability_class: 'read', execution: 'local', binding: { kind: 'internal', name: 'mission_manifest' }, egress: 'none' },
  { id: 'registry_snapshot', capability_class: 'read', execution: 'local', binding: { kind: 'internal', name: 'registry_snapshot' }, egress: 'none' },
  // THE TWO REVIEW CAPABILITIES ARE DECLARED IN THE MODULE THAT OWNS THEM, so
  // the description and argument schema a model reads cannot drift from the
  // validation the seam enforces.
  REVIEW_MANDATE_TOOL,
  CHALLENGE_MANDATE_TOOL,
  { id: 'file_write', capability_class: 'write-file', execution: 'local', binding: { kind: 'internal', name: 'file_write' }, egress: 'none' },
  { id: 'terminal_execute', capability_class: 'write-process', execution: 'local', binding: { kind: 'internal', name: 'terminal_execute' }, egress: 'none' },
  { id: 'network_probe', capability_class: 'network', execution: 'remote', binding: { kind: 'internal', name: 'network_probe' }, egress: 'declared' },
  { id: 'credential_read', capability_class: 'credential', execution: 'local', binding: { kind: 'internal', name: 'credential_read' }, egress: 'none' },
];

// THE DEFAULT MISSION PLAN: three read-class projections of the mission's
// own context and of the one registry. A cloud mission that ran nothing but
// these would still be a real run through the whole instrument.
export const SERVICE_DEFAULT_PLAN = [
  { tool: 'context_observe', args: {} },
  { tool: 'mission_manifest', args: {} },
  { tool: 'registry_snapshot', args: {} },
];

// THE DETERMINISTIC PROVIDER. It replays a declared plan and nothing else.
// It is not a model and it never says it is one.
export function createFixtureProvider(plan = SERVICE_DEFAULT_PLAN, { id = 'FIXTURE' } = {}) {
  let index = 0;
  return {
    id,
    model_result: 'NOT_A_MODEL_RESULT',
    // THE FIXTURE DECLARES ITS OWN READING. The seam reads these three fields
    // from whatever provider ran; a provider that declares nothing is read as
    // NOT_REPORTED, never as free.
    real_model: false,
    egress: { state: 'NONE', host: null },
    spend: () => ({ credits_spent: 0, state: 'MEASURED', unit: 'NONE', reason: null, tokens: null, calls: 0 }),
    // THE IDENTITY THAT ACTUALLY RAN. A deterministic provider is not the
    // model the operator asked for, and the record must never blur the two.
    // The cloud route's own identity is fixture/cloud-tier, so the seam and
    // the route layer agree on what ran.
    executing_identity: (requested) => (requested && requested.tier === 'cloud' ? 'fixture/cloud-tier' : 'fixture/local-tier'),
    async next() {
      if (index >= plan.length) return { done: true, text: 'fixture plan complete' };
      const step = plan[index];
      index += 1;
      return { tool: step.tool, args: step.args || {} };
    },
  };
}

// The default receipt log is in memory. A caller that wants the receipts to
// survive a restart passes the product's own EvidenceWriter, which has the
// same write/read shape.
class MemoryReceiptLog {
  constructor() { this.records = []; }
  write(record) { this.records.push(record); return record; }
  read() { return this.records.slice(); }
}

export function defaultServiceRegistries() {
  const registries = new Registries();
  const skipped = [];
  for (const model of modelRegistryView()) {
    try {
      registries.register('model', {
        id: model.id,
        tier: model.tier,
        execution: model.execution,
        role: model.role || 'candidate',
        qualification_scope: model.qualification_scope || 'PRESENT_UNVERIFIED',
        hosted_api_id: model.hosted_api_id || null,
        evidence_refs: Array.isArray(model.evidence_refs) ? model.evidence_refs : [],
      });
    } catch (err) {
      skipped.push({ id: model.id, error: String(err && err.message ? err.message : err) });
    }
  }
  for (const tool of SERVICE_TOOLS) registries.register('tool', tool);
  // NO POLICY ENTRIES ARE REGISTERED HERE, ON PURPOSE.
  // The matrix is DEFAULT_POLICY_BY_CLASS and the kernel reads it. A second
  // copy of that product default inside the harness would be a silent
  // measurement defect.
  return { registries, skipped };
}

// THE OWN-COMPUTER CONTEXT IS BOUND HERE, NOT DECLARED IN A SURFACE.
//
// MEASURED 2026-12-03: the product declared exactly one hardcoded session
// source, so a mission's context projection never carried the machine. The six
// own-computer sources existed only in a standalone probe, and the kernel
// projects the contract on every step and hands it to the provider - so what
// was missing was the declaration and the fetchers, nothing else.
//
// When a caller supplies the workstation bus and a scope, the contract IS the
// own-computer contract, declared once in the module that owns it. Without a
// bus the seam is byte-for-byte what it was, so no existing caller changes
// behaviour.
function defaultServiceContract(now, ownComputer = null) {
  if (ownComputer) {
    return buildOwnComputerContract({
      scope: { root: ownComputer.root, paths: Array.isArray(ownComputer.paths) ? ownComputer.paths : [] },
      grant: ownComputer.grant || { approved_by: 'operator', at: now(), mission: 'harness-service' },
      now,
    });
  }
  const contract = new ContextContract();
  contract.declare({
    id: 'session',
    kind: 'session',
    scope: { conversation: 'cipher-cloud' },
    read_class: 'read',
    write_class: null,
    grant: { approved_by: 'operator', at: now(), mission: 'harness-service' },
  });
  return contract;
}

// THE PROVIDER'S OWN READING.
//
// This used to be three constants: egress NONE, zero credits, gate NOT_RUN.
// A real metered provider would therefore have produced a receipt that lied
// in all three. Everything below is read from the provider that actually ran,
// and an absent reading is NOT_REPORTED - never free.
export function providerReading(provider) {
  const egress = provider && provider.egress && typeof provider.egress === 'object' ? provider.egress : {};
  let spend = null;
  if (provider && typeof provider.spend === 'function') {
    try { spend = provider.spend(); } catch { spend = null; }
  }
  return {
    network_egress: typeof egress.state === 'string' ? egress.state : 'NONE',
    egress_host: typeof egress.host === 'string' ? egress.host : null,
    credits_spent: spend && typeof spend.credits_spent === 'number' ? spend.credits_spent : null,
    cost_state: spend && typeof spend.state === 'string' ? spend.state : 'NOT_REPORTED',
    // THE UNIT AND THE REASON TRAVEL WITH THE STATE. A receipt that said only
    // NOT_REPORTED left the reader to guess whether a rate was missing or a
    // provider reported no usage at all.
    cost_unit: spend && typeof spend.unit === 'string' ? spend.unit : null,
    cost_reason: spend && typeof spend.reason === 'string' ? spend.reason : null,
    usage: spend && spend.tokens && typeof spend.tokens === 'object' ? spend.tokens : null,
    real_model_gate: provider && provider.real_model === true ? 'RUN' : 'NOT_RUN',
  };
}

export function createHarnessService(options = {}) {
  const now = typeof options.now === 'function' ? options.now : () => new Date().toISOString();
  // THE OWN-COMPUTER CONTEXT IS OPTIONAL AND NEEDS THE PRODUCT BUS. Every read
  // goes through bus.invoke(), so the assignment gate, the Authority gate and
  // the receipt ledger all still apply - the seam never opens a second door
  // into the machine.
  const ownComputer = options.ownComputer && typeof options.ownComputer === 'object' ? options.ownComputer : null;
  // THE PRODUCT BUS, for the computer tool group. A seam with no bus refuses the
  // computer tools by name instead of pretending the desktop was driven.
  const bus = options.bus && typeof options.bus.invoke === 'function' ? options.bus : (ownComputer && ownComputer.bus && typeof ownComputer.bus.invoke === 'function' ? ownComputer.bus : null);
  // THE FILE-WRITE BINDING IS BUILT FROM THE SAME BUS AND ROOTS THE READ
  // PROJECTIONS USE. A caller that declares no own computer gets no bus, and
  // the binding then refuses FILE_WRITE_NO_BUS rather than pretending.
  const fileWrite = createFileWriteBinding({
    bus: ownComputer && ownComputer.bus ? ownComputer.bus : null,
    roots: ownComputer
      ? (Array.isArray(ownComputer.roots) && ownComputer.roots.length ? ownComputer.roots : (ownComputer.root ? [ownComputer.root] : []))
      : [],
    checkpointRoot: ownComputer && ownComputer.checkpointRoot ? ownComputer.checkpointRoot : undefined,
    now,
  });
  if (ownComputer && (!ownComputer.bus || typeof ownComputer.bus.invoke !== 'function')) throw new Error('OWN_COMPUTER_BUS_REQUIRED');
  const built = options.registries ? { registries: options.registries, skipped: [] } : defaultServiceRegistries();
  const registries = built.registries;
  // THE COMPUTER TOOLS ARE REGISTERED ONLY WHEN A BUS IS BOUND, so a seam
  // without a bus never offers a tool it cannot execute. The registration
  // happens HERE, in the service, because the bus is the service's own.
  if (options.bus && typeof options.bus.invoke === 'function') {
    for (const tool of COMPUTER_TOOLS) registries.register('tool', tool);
  }
  const receipts = options.receipts || new MemoryReceiptLog();
  const longitudinal = options.longitudinal && typeof options.longitudinal.append === 'function' ? options.longitudinal : null;
  const resolveRoute = typeof options.resolveRoute === 'function' ? options.resolveRoute : null;
  // THE APPROVAL SURFACE IS INJECTED, LIKE THE RECEIPT LOG. Without a ledger the
  // seam has no approval path and says so on the refusal; it never writes into a
  // ledger it was not given.
  const pendingApi = options.pending && typeof options.pending === 'object' ? options.pending : null;
  const bridge = pendingApi
    && typeof pendingApi.openPending === 'function'
    && typeof pendingApi.getPending === 'function'
    && typeof pendingApi.recordResult === 'function'
    ? createSeamApprovalBridge({
      openPending: pendingApi.openPending,
      getPending: pendingApi.getPending,
      recordResult: pendingApi.recordResult,
      // THE OPERATOR'S ANSWER WINDOW (A.5). A bounded wait, sized by env; the
      // default gives a human room to read the record and decide.
      waitTimeoutMs: Number(process.env.CIPHER_APPROVAL_WAIT_TIMEOUT_MS) || 120000,
      waitIntervalMs: 250,
      // The DURABLE claim, when one is supplied. Without it the bridge keeps its
      // in-process guarantee and says nothing it cannot prove.
      idempotency: options.idempotency && typeof options.idempotency.claim === 'function' ? options.idempotency : null,
    })
    : null;
  const onApprovalRequired = (payload) => (bridge ? bridge.openForAsk(payload) : { error: 'NO_PENDING_LEDGER_BOUND' });
  // THE COUNTERPART'S OWN PROVIDER. Only the caller knows how to build a
  // provider for the tier it is delegating TO, so the factory is injected.
  // Without one the fixture runs and the receipt says so.
  const counterpart = typeof options.counterpart === 'function' ? options.counterpart : null;
  const codeSha256 = options.codeSha256 || harnessCodeFingerprint();
  const contract = options.contract || defaultServiceContract(now, ownComputer);
  const service = { schema: HARNESS_SERVICE_SCHEMA, registries, receipts, skippedModels: built.skipped, lastMission: null };
  if (longitudinal) service.longitudinal = longitudinal;
  // THE CONTEXTS OF THE MISSIONS THIS SERVICE RAN. The replay adapter needs
  // the mission's own context to re-execute the bindings that mission used.
  const contexts = new Map();
  // THE MINIMAL EXECUTION CONTEXT ALSO LIVES IN A DURABLE STORE. An approval
  // decided before a restart (or in another process) must resolve the mission it
  // was opened under, not answer MISSION_CONTEXT_UNAVAILABLE. The persisted
  // record is keyed by mission_id and verified against the hash the pending
  // record carries (context.mission_context_sha256).
  const missionContextDir = typeof options.missionContextDir === 'string' && options.missionContextDir
    ? options.missionContextDir
    : (typeof options.missionJournalDir === 'string' && options.missionJournalDir
      ? path.join(options.missionJournalDir, 'contexts')
      : null);
  // A local seam and a cloud seam share one durable root; a record opened by one
  // tier is never resolved by the other tier's seam.
  const seamLane = options.bus && typeof options.bus.invoke === 'function' ? 'cloud' : 'local';

  function minimalMissionContext(context) {
    return {
      objective: context.objective,
      acceptance: context.acceptance,
      model: {
        id: context.model.id,
        tier: context.model.tier,
        execution: context.model.execution,
      },
    };
  }

  function missionContextFile(missionId) {
    const safe = String(missionId || '').replace(/[^A-Za-z0-9._-]/g, '_').slice(0, 160);
    if (!safe || safe === '.' || safe === '..') return null;
    return path.join(missionContextDir, seamLane, `mission-${safe}.json`);
  }

  function persistMissionContext(missionId, context) {
    const minimal = minimalMissionContext(context);
    const sha = sha256Json(minimal);
    if (!missionContextDir) return sha;
    try {
      const file = missionContextFile(missionId);
      if (!file) return sha;
      fs.mkdirSync(path.dirname(file), { recursive: true });
      const tmp = `${file}.tmp-${process.pid}-${Date.now()}`;
      fs.writeFileSync(tmp, JSON.stringify({
        schema: MISSION_CONTEXT_SCHEMA,
        mission_id: missionId,
        context_sha256: sha,
        context: minimal,
      }, null, 2) + '\n', 'utf8');
      fs.renameSync(tmp, file);
    } catch { /* unpersisted: the record keeps the hash; execution later refuses by name */ }
    return sha;
  }

  function sessionFetcherFor({ objective, acceptance, model }) {
    return async () => ({
      conversation: 'cipher-cloud',
      objective_sha256: sha256Json(objective),
      acceptance_criteria: acceptance,
      model: model.id,
      tier: model.tier,
      execution: model.execution,
      at: now(),
    });
  }

  function buildExecutionContext(minimal) {
    const objective = String(minimal.objective || '');
    const acceptance = Array.isArray(minimal.acceptance) ? minimal.acceptance : [];
    const model = minimal.model && typeof minimal.model === 'object'
      ? { id: minimal.model.id, tier: minimal.model.tier, execution: minimal.model.execution }
      : null;
    const sessionFetcher = sessionFetcherFor({ objective, acceptance, model });
    const fetchers = ownComputer
      ? buildOwnComputerFetchers({
        bus: ownComputer.bus,
        roots: Array.isArray(ownComputer.roots) && ownComputer.roots.length ? ownComputer.roots : (ownComputer.root ? [ownComputer.root] : []),
        repo: ownComputer.repo || ownComputer.root || null,
        namedFiles: Array.isArray(ownComputer.namedFiles) ? ownComputer.namedFiles : (Array.isArray(ownComputer.paths) ? ownComputer.paths : []),
        session: sessionFetcher,
        now,
      })
      : { session: sessionFetcher };
    return { contract, fetchers, objective, acceptance, model };
  }

  function readPersistedMissionContext(missionId) {
    if (!missionContextDir) return null;
    const file = missionContextFile(missionId);
    if (!file) return null;
    let raw;
    try {
      raw = fs.readFileSync(file, 'utf8');
    } catch (err) {
      if (err && err.code === 'ENOENT') return null;
      return { error: 'MISSION_CONTEXT_UNAVAILABLE' };
    }
    try {
      const doc = JSON.parse(raw);
      if (!doc || doc.schema !== MISSION_CONTEXT_SCHEMA || doc.mission_id !== missionId) return { error: 'MISSION_CONTEXT_MISMATCH' };
      const minimal = doc.context;
      if (!minimal || typeof minimal !== 'object' || !minimal.model) return { error: 'MISSION_CONTEXT_MISMATCH' };
      const recomputed = sha256Json(minimal);
      if (doc.context_sha256 !== recomputed) return { error: 'MISSION_CONTEXT_MISMATCH' };
      return { context: buildExecutionContext(minimal), context_sha256: recomputed };
    } catch {
      return { error: 'MISSION_CONTEXT_MISMATCH' };
    }
  }

  // THE DURABLE STORE IS THE ONLY SOURCE FOR AN APPROVED EXECUTION. The in-memory
  // contexts Map above is for replay inside this process only; using it here would
  // be a silent in-memory fallback for a record whose context was never persisted
  // (and it skipped the record-hash check when the record carried no hash). A
  // record that lacks its mission id or context hash, or whose context was not
  // persisted, refuses by name; a persisted context that disagrees with the
  // record hash is refused as a mismatch.
  function resolveApprovalContext(missionId, expectedSha) {
    if (!missionId || !expectedSha) return null;
    const persisted = readPersistedMissionContext(missionId);
    if (!persisted) return null;
    if (persisted.error) return persisted;
    if (persisted.context_sha256 !== expectedSha) return { error: 'MISSION_CONTEXT_MISMATCH' };
    return { context: persisted.context };
  }

  function resolveModel(input, tier, execution) {
    if (input && typeof input === 'object') {
      const id = String(input.id || '').trim();
      if (!id) return { ok: false, error: 'MODEL_ID_REQUIRED' };
      return {
        ok: true,
        id,
        tier: input.tier || tier || 'local',
        execution: input.execution || execution || 'local',
        role: input.role || 'instrument',
        qualification_scope: input.qualification_scope || 'INSTRUMENT_FIXTURE_NOT_A_MODEL',
        hosted_api_id: input.hosted_api_id || null,
        registered: false,
      };
    }
    const id = String(input || '').trim();
    if (!id) return { ok: false, error: 'MODEL_REQUIRED' };
    const found = modelRegistryView().find((model) => model.id === id);
    if (!found) return { ok: false, error: 'MODEL_NOT_REGISTERED', detail: id };
    return {
      ok: true,
      id: found.id,
      tier: found.tier,
      execution: found.execution,
      role: found.role,
      qualification_scope: found.qualification_scope,
      hosted_api_id: found.hosted_api_id || null,
      registered: true,
    };
  }

  // THE SEAM BINDINGS, SEPARATED FROM THE INJECTION POINT.
  // options.invoke is a measurement hook: it lets an instrument count
  // which bindings were reached. The product path always uses the seam's own
  // bindings, and the REPLAY MUST USE THE SAME BINDINGS - a replay that ran
  // a copy would only prove that the copy is deterministic.
  function internalInvoke(context) {
    return async ({ binding, args, approval = null }) => {
      const name = binding && binding.name;
      if (name === 'context_observe') {
        // AN APPROVED RECORD MAY RUN AFTER THE MISSION'S CONTEXT IS GONE. The bindings
        // that need it refuse by name instead of guessing.
        if (!context) return { ok: false, error: 'MISSION_CONTEXT_UNAVAILABLE' };
        const projection = await context.contract.project({ fetchers: context.fetchers });
        return {
          ok: true,
          result: {
            schema: projection.schema,
            sources: projection.sources.map((source) => ({ id: source.id, kind: source.kind, granted: Boolean(source.grant && source.grant.approved_by), error: source.error || null })),
            omitted: projection.omitted,
          },
        };
      }
      if (name === 'mission_manifest') {
        if (!context) return { ok: false, error: 'MISSION_CONTEXT_UNAVAILABLE' };
        return { ok: true, result: { objective: context.objective, acceptance_criteria: context.acceptance, model: context.model.id, tier: context.model.tier, execution: context.model.execution } };
      }
      if (name === 'registry_snapshot') {
        const models = modelRegistryView();
        return {
          ok: true,
          result: {
            registered: models.length,
            cloud: models.filter((model) => model.tier === 'cloud').length,
            local: models.filter((model) => model.tier === 'local').length,
            cloud_ids: models.filter((model) => model.tier === 'cloud').map((model) => model.id),
            hosted: models.filter((model) => model.hosted).map((model) => ({ id: model.id, hosted_api_id: model.hosted_api_id, qualification_scope: model.qualification_scope })),
          },
        };
      }
      // THE REVIEW CAPABILITIES ARE BOUND. They are read-class: they cannot
      // mutate the machine, reach the network or spend. What they return is a
      // mandate for the model that CALLED them - never a second opinion.
      if (name === 'review_mandate') return buildReviewMandate(args || {});
      if (name === 'challenge_mandate') return buildChallengeMandate(args || {});
      // FILE WRITE IS BOUND. The matrix still refuses it before this point on
      // the default path, and the binding demands the approval again; the laws
      // it cannot widen are in src/harness/write-binding.mjs.
      if (name === 'file_write') return fileWrite({ args, approval });
      // THE REMAINING MUTATING AND REACH-OUT BINDINGS ARE NOT BOUND YET. If an
      // operator approves one, the seam says plainly that the binding does
      // not exist instead of pretending the write happened.
      // A COMPUTER TOOL RUNS ON THE PRODUCT'S OWN BUS. The cloud tier gets no
      // wider envelope than the local one: the assignment gate, the Authority
      // gate and the receipt ledger all still apply, because this is the very
      // same invoke() the local model uses.
      if (isComputerTool(name)) {
        if (!bus || typeof bus.invoke !== 'function') return { ok: false, error: 'SERVICE_COMPUTER_NO_BUS' };
        // THE OPERATOR-APPROVED ENTRY IS USED ONLY WHEN AN APPROVAL EXISTS. It
        // is the same entry the desktop uses, so the Authority gate, the
        // assignment gate and the receipt ledger all still apply - and an
        // unapproved call still reaches the bus and is refused there.
        const invokeFn = approval && typeof bus.invokeOperatorApproved === 'function' ? bus.invokeOperatorApproved : bus.invoke;
        const envelope = await invokeFn(name, args || {});
        if (!envelope || envelope.ok !== true) {
          return { ok: false, error: (envelope && envelope.error) || 'COMPUTER_CAPABILITY_FAILED', detail: envelope ? envelope.result || null : null };
        }
        return { ok: true, result: envelope.result !== undefined ? envelope.result : envelope };
      }
      if (name === 'terminal_execute') return { ok: false, error: 'SERVICE_TERMINAL_NOT_BOUND' };
      if (name === 'network_probe') return { ok: false, error: 'SERVICE_NETWORK_NOT_BOUND' };
      if (name === 'credential_read') return { ok: false, error: 'SERVICE_CREDENTIAL_NOT_BOUND' };
      return { ok: false, error: 'UNKNOWN_BINDING', name };
    };
  }

  // THE INJECTION POINT. A caller may substitute the bindings to measure
  // which ones were reached; the product path never does.
  function makeInvoke(context) {
    if (typeof options.invoke === 'function') return async (payload) => options.invoke(payload);
    return internalInvoke(context);
  }

  async function delegate(input = {}) {
    const from = input.from || {};
    const to = input.to || {};
    const objective = String(input.objective || '').trim();
    const acceptance = Array.isArray(input.acceptance_criteria) ? input.acceptance_criteria.map((item) => String(item).trim()).filter(Boolean) : [];
    const base = {
      schema: DELEGATION_RECEIPT_SCHEMA,
      kind: 'delegation',
      id: 'delegation-' + crypto.randomUUID(),
      at: now(),
      // LINEAGE. A delegated subtask must be traceable to the mission and the run
      // that issued it; a direct delegate() call has no parent and says so.
      from: { tier: from.tier || null, model: from.model || null, kind: from.kind || null, specialist: from.specialist || null, mission_id: from.mission_id || null, run_id: from.run_id || null },
      to: { tier: to.tier || null, model: null, kind: null, specialist: to.specialist || null, route_state: null, route_reason: null, provider: null, inference: null, egress: null },
      objective,
      acceptance_criteria: acceptance,
      policy_decision: 'DENY',
      policy_reason: null,
      // NOTHING HAS RUN YET, AND THE RECEIPT SAYS SO. These are overwritten
      // from the SUBTASK'S own reading when one runs.
      provider: 'FIXTURE',
      model_result: 'NOT_A_MODEL_RESULT',
      network_egress: 'NONE',
      egress_host: null,
      real_model_gate: 'NOT_RUN',
      credits_spent: 0,
      cost_state: 'NOT_REPORTED',
      cost_unit: null,
      cost_reason: 'NO_SUBTASK_RAN',
      usage: null,
      evidence: null,
      evidence_sha256: null,
      result_sha256: null,
    };
    const refuse = (reason) => Object.assign({}, base, { policy_reason: reason });
    if (!objective) return { ok: false, error: 'OBJECTIVE_REQUIRED', refusal: refuse('OBJECTIVE_REQUIRED') };
    if (!acceptance.length) return { ok: false, error: 'ACCEPTANCE_CRITERIA_REQUIRED', refusal: refuse('ACCEPTANCE_CRITERIA_REQUIRED') };
    if (!resolveRoute) return { ok: false, error: 'NO_ROUTE_RESOLVER', refusal: refuse('NO_ROUTE_RESOLVER') };
    let route = null;
    try {
      route = await resolveRoute({ tier: to.tier || null, specialist: to.specialist || null });
    } catch {
      return { ok: false, error: 'ROUTE_RESOLUTION_FAILED', refusal: refuse('ROUTE_RESOLUTION_FAILED') };
    }
    if (!route) return { ok: false, error: 'COUNTERPART_ROUTE_UNAVAILABLE', refusal: refuse('NO_ROUTE_FOR_TIER') };
    const tier = route.platform_tier || route.tier || to.tier || null;
    const execution = route.execution || (tier === 'cloud' ? 'remote' : 'local');
    base.to = {
      tier,
      model: route.model || null,
      kind: route.kind || null,
      specialist: route.specialist || null,
      route_state: route.state || null,
      route_reason: route.reason || null,
      provider: route.provider || null,
      inference: route.inference || null,
      egress: route.egress || null,
    };
    if (route.available !== true) {
      return { ok: false, error: 'COUNTERPART_ROUTE_UNAVAILABLE', refusal: refuse(route.reason || route.state || 'NOT_AVAILABLE') };
    }
    // THE COUNTERPART'S PROVIDER. A factory that refuses a route which CLAIMS
    // a real model refuses the delegation outright: a fixture must never answer
    // under a real route's name. A route that declares it is NOT a real model
    // keeps its fixture lane, because the fixture is exactly what that route
    // publishes - refusing it would remove a working capability for nothing.
    let provider = null;
    if (counterpart) {
      let built = null;
      try {
        built = await counterpart({ request: input.to || {}, route, tier, objective, acceptance_criteria: acceptance });
      } catch {
        if (route.real_model === true) return { ok: false, error: 'COUNTERPART_PROVIDER_FAILED', refusal: refuse('COUNTERPART_PROVIDER_FAILED') };
      }
      if (built && built.ok === true && built.provider) {
        provider = built.provider;
      } else if (route.real_model === true) {
        const error = built && built.error ? built.error : 'COUNTERPART_PROVIDER_UNAVAILABLE';
        return { ok: false, error, detail: built && built.detail ? built.detail : null, refusal: refuse(error) };
      }
    }
    // THE CHILD'S IDENTITY COMES FROM THE PROVIDER THAT RAN IT, NEVER FROM THE
    // ROUTE. The route names what was ASKED for; the record must name what ran.
    const subtask = await runMission({
      objective,
      acceptance_criteria: acceptance,
      model: { id: route.model, tier, execution, qualification_scope: provider ? 'COUNTERPART_ROUTE_BOUND' : 'INSTRUMENT_FIXTURE_NOT_A_MODEL', hosted_api_id: route.hosted_api_id || null },
      tier,
      execution,
      provider: provider || undefined,
      delegations: [],
    });
    // THE RECEIPT READS THE SUBTASK; IT DOES NOT REPEAT A DEFAULT. A metered
    // counterpart must never be recorded as free.
    const honest = subtask.honesty || null;
    const receipt = Object.assign({}, base, {
      policy_decision: subtask.ok ? 'ALLOW' : 'DENY',
      policy_reason: subtask.ok ? 'COUNTERPART_ROUTE_AVAILABLE_AND_TASK_BOUNDED' : (subtask.error || 'SUBTASK_FAILED'),
      provider: honest ? honest.provider : base.provider,
      model_result: honest ? honest.model_result : base.model_result,
      network_egress: honest ? honest.network_egress : base.network_egress,
      egress_host: honest ? honest.egress_host : base.egress_host,
      real_model_gate: honest ? honest.real_model_gate : base.real_model_gate,
      credits_spent: honest ? honest.credits_spent : base.credits_spent,
      cost_state: honest ? honest.cost_state : base.cost_state,
      cost_unit: honest ? honest.cost_unit : base.cost_unit,
      cost_reason: honest ? honest.cost_reason : base.cost_reason,
      usage: honest ? honest.usage : base.usage,
      evidence: subtask.run || null,
      evidence_sha256: subtask.run ? sha256Json(subtask.run) : null,
      result_sha256: subtask.run ? sha256Json({ text: subtask.run.text, summary: subtask.run.summary }) : null,
    });
    receipts.write(receipt);
    return { ok: true, receipt, subtask };
  }

  // THE EXECUTING IDENTITY OF A RUN. The provider decides what actually
  // ran; when nobody can say, the requested model is the honest answer.
  function executingIdentity(requested, provider) {
    if (provider && typeof provider.executing_identity === 'function') {
      const value = provider.executing_identity(requested);
      if (value) return value;
    }
    if (provider && typeof provider.executing_identity === 'string') return provider.executing_identity;
    return requested.id;
  }

  async function runMission(input = {}) {
    // D9: THE SEAM NEVER ACCEPTS A HAND-BUILT APPROVAL. An approval is bound to a
    // pending record and a caller cannot construct one in memory. Accepting it
    // silently would be a control that is ignored without saying so.
    if (input.approval) {
      return {
        ok: false,
        error: 'MISSION_APPROVAL_NOT_ACCEPTED',
        detail: 'an approval is bound to a pending record; the matrix asks and the seam opens the record',
      };
    }
    const objective = String(input.objective || '').trim();
    if (!objective) return { ok: false, error: 'OBJECTIVE_REQUIRED' };
    const acceptance = Array.isArray(input.acceptance_criteria) ? input.acceptance_criteria.map((item) => String(item).trim()).filter(Boolean) : [];
    if (!acceptance.length) return { ok: false, error: 'ACCEPTANCE_CRITERIA_REQUIRED' };
    const model = resolveModel(input.model, input.tier, input.execution);
    if (!model.ok) return { ok: false, error: model.error, detail: model.detail || null };
    // THE OWN-COMPUTER CONTEXT IS A LOCAL INSTRUMENT. A mission that executes
    // remotely must not be handed this machine's workspace, git, processes and
    // resources, so the seam refuses before the mission is registered and
    // before a single bus call is made.
    if (ownComputer && model.execution !== 'local') {
      return { ok: false, error: 'OWN_COMPUTER_REQUIRES_LOCAL_EXECUTION', detail: model.execution };
    }
    // THE TIERS ARE MUTUALLY EXCLUSIVE WHILE A MISSION IS INSIDE ITS KERNEL RUN.
    // The check is HERE - before the mission is registered and before a context is
    // created - so a refused mission leaves nothing behind in the registries.
    // Nothing between this check and the registration below awaits, so no other
    // mission can slip in between the two: the check and the registration are one
    // step, not two.
    for (const [otherId, other] of IN_FLIGHT_TIERS) {
      if (other.tier !== model.tier) {
        return {
          ok: false,
          error: 'MISSION_TIER_OVERLAP_REFUSED',
          detail: { tier_in_flight: other.tier, mission_id: otherId, requested_tier: model.tier },
        };
      }
    }
    const plan = Array.isArray(input.plan) && input.plan.length ? input.plan : SERVICE_DEFAULT_PLAN;
    // A PROVIDER-LESS CLOUD MISSION MUST NOT RUN THE FIXTURE. The deterministic
    // provider declares NOT_A_MODEL_RESULT; run under a cloud mission it would
    // look like a reply. It stays a test instrument only, behind the explicit
    // test switch (input.fixture or CIPHER_DELEGATION_FIXTURE / CIPHER_HARNESS_FIXTURE).
    const fixtureAllowed = input.fixture === true
      || process.env.CIPHER_DELEGATION_FIXTURE === '1'
      || process.env.CIPHER_HARNESS_FIXTURE === '1';
    if (!input.provider && model.tier === 'cloud' && !fixtureAllowed) {
      return { ok: false, error: 'PROVIDER_REQUIRED', detail: 'a cloud mission requires a provider; the deterministic fixture is a test instrument' };
    }
    const provider = input.provider || createFixtureProvider(plan);
    // THE REQUESTED MODEL AND THE EXECUTING IDENTITY ARE DIFFERENT THINGS.
    // A hosted candidate may be requested while a fixture is what runs; the
    // record must carry both, and must never present the request as a result.
    const requested = { id: model.id, tier: model.tier, execution: model.execution, role: model.role, qualification_scope: model.qualification_scope, hosted_api_id: model.hosted_api_id };
    const executingId = input.executing_identity || executingIdentity(requested, provider);
    const missionId = 'mission-' + crypto.randomUUID();
    try {
      registries.register('mission', { id: missionId, goal: objective, acceptance, steps: plan.map((step) => step.tool) });
    } catch (err) {
      return { ok: false, error: 'MISSION_REGISTRATION_FAILED', detail: String(err && err.message ? err.message : err) };
    }
    const sessionFetcher = sessionFetcherFor({ objective, acceptance, model });
    const fetchers = ownComputer
      ? buildOwnComputerFetchers({
        bus: ownComputer.bus,
        roots: Array.isArray(ownComputer.roots) && ownComputer.roots.length ? ownComputer.roots : (ownComputer.root ? [ownComputer.root] : []),
        repo: ownComputer.repo || ownComputer.root || null,
        namedFiles: Array.isArray(ownComputer.namedFiles) ? ownComputer.namedFiles : (Array.isArray(ownComputer.paths) ? ownComputer.paths : []),
        session: sessionFetcher,
        now,
      })
      : { session: sessionFetcher };
    const context = { contract, fetchers, objective, acceptance, model };
    contexts.set(missionId, context);
    const missionContextSha256 = persistMissionContext(missionId, context);
    // THE RUN IDENTITY IS CHOSEN ONCE, HERE. The record the seam opens and the
    // evidence the run carries must name the same run, so the kernel takes both
    // from this one place.
    const runId = 'harness-run-' + crypto.randomUUID();
    // THE RECORD NAMES THE TIER THAT ASKED, so the execute route can run the seam
    // that OWNS this mission. A record that does not say which tier asked cannot be
    // executed by the right seam.
    const askHook = (payload) => onApprovalRequired(Object.assign({}, payload, { tier: model.tier, execution: model.execution, mission_context_sha256: missionContextSha256 }));
    const kernel = createKernel({
      registries,
      invoke: makeInvoke(context),
      now,
      codeSha256,
      missionId,
      runId,
      onApprovalRequired: askHook,
      // A.5 (2026-12-19): a REMOTE mission waits a bounded window for the record
      // it opened - the transport timer killed attempt 2 while the operator was
      // deciding. A LOCAL mission keeps D4: it never suspends.
      approvalWaitMs: model.execution === 'remote'
        ? (Number(process.env.CIPHER_APPROVAL_WAIT_TIMEOUT_MS) || 120000)
        : 0,
    });
    // THE ENTRY IS HELD ONLY ACROSS THE KERNEL RUN. Wrapping the whole of
    // runMission would keep a parent registered across its own delegation loop
    // and make it refuse its own counterpart.
    IN_FLIGHT_TIERS.set(missionId, { tier: model.tier, execution: model.execution });
    let run;
    try {
      run = await kernel.runMission(missionId, {
        provider,
        model: executingId,
        requested_model: requested.id,
        role: model.role || null,
        maxSteps: input.maxSteps || 12,
        context: { contract, fetchers },
        execution: model.execution,
        provider_id: provider.id,
        // NO MISSION-LEVEL APPROVAL. The matrix asks and the seam opens the record.
        // THE JOURNAL IS BOUND ONLY FOR A RESUME. Binding it unconditionally would
        // make a fresh run skip steps an earlier run already receipted, which is
        // not what the operator asked for.
        journal: input.resume === true && options.missionJournalDir
          ? createMissionJournal({ dir: options.missionJournalDir, missionId })
          : null,
      });
    } finally {
      IN_FLIGHT_TIERS.delete(missionId);
      // THE INDICATOR RELEASES WHEN A THROW ENDS THE RUN: nothing follows a
      // dead kernel run, so the operator's screen must not stay lit. On the
      // success path the release happens after the delegations below, because
      // a delegated subtask may still drive the desktop.
      if (!run) { try { endComputerUse(); } catch { /* the indicator is best-effort */ } }
    }
    const delegationReceipts = [];
    for (const request of Array.isArray(input.delegations) ? input.delegations : []) {
      const result = await delegate({
        from: { tier: requested.tier, model: executingId, kind: input.kind || null, specialist: input.specialist || null, mission_id: missionId, run_id: run.run_id || null },
        to: request,
        objective: request.objective,
        acceptance_criteria: request.acceptance_criteria,
      });
      delegationReceipts.push(result.receipt || result.refusal);
    }
    // THE RUN AND ITS DELEGATIONS ARE OVER: the in-use indicator releases here.
    // (Night mission attempt #3, 2026-12-20: the mission finished and the
    // session file stayed active:true - the operator's screen kept the banner
    // and cursor lit with nothing running.) Best-effort; never blocks a result.
    try { endComputerUse(); } catch { /* the indicator is best-effort */ }
    const failed = run.calls.filter((call) => call && call.ok !== true).length;
    // A PROVIDER REFUSAL IS A FAILED MISSION. The kernel only knows the
    // provider stopped; the seam is where a stopped-because-refused run stops
    // counting as a success.
    const reading = providerReading(provider);
    const refusal = provider && provider.refusal ? provider.refusal : null;
    const mission = {
      state: !refusal && run.ok && failed === 0 ? 'COMPLETE' : 'FAILED',
      error: refusal ? refusal.error : null,
      objective,
      acceptance_criteria: acceptance,
      model: executingId,
      requested_model: requested.id,
      tier: requested.tier,
      execution: requested.execution,
      provider: provider.id,
      result: run.run_id + ' / ' + run.summary.calls + ' CALL(S) / ' + run.summary.failed + ' FAILED',
      at: now(),
    };
    // THE MISSION RECEIPT IS WRITTEN TOO, so the surface can show what the
    // operator ran and not only what it delegated. One log, two kinds of
    // receipt, one schema each.
    receipts.write({
      schema: MISSION_RECEIPT_SCHEMA,
      kind: 'mission',
      id: run.run_id,
      at: now(),
      objective,
      model: executingId,
      requested_model: requested.id,
      requested_qualification_scope: requested.qualification_scope || null,
      requested_hosted_api_id: requested.hosted_api_id || null,
      tier: requested.tier,
      execution: requested.execution,
      provider: provider.id,
      model_result: provider.model_result || 'NOT_A_MODEL_RESULT',
      network_egress: reading.network_egress,
      egress_host: reading.egress_host,
      real_model_gate: reading.real_model_gate,
      credits_spent: reading.credits_spent,
      cost_state: reading.cost_state,
      cost_unit: reading.cost_unit,
      cost_reason: reading.cost_reason,
      usage: reading.usage,
      // THE PROVIDER'S OWN ANSWER, AND THE IDENTITY IT ANSWERED UNDER. Both
      // tiers carry both fields, so a rate limit is visible as a typed state
      // and never has to be inferred from a failed mission.
      provider_refusal: refusal,
      provider_identity: provider.identity ?? null,
      status: mission.state,
      error: refusal ? refusal.error : null,
      evidence: run,
      evidence_sha256: sha256Json(run),
      result_sha256: sha256Json({ text: run.text, summary: run.summary }),
    });
    service.lastMission = mission;
    const result = {
      ok: !refusal && run.ok === true && failed === 0,
      error: refusal ? refusal.error : (run.ok === true && failed === 0 ? null : 'MISSION_FAILED'),
      run,
      receipts: delegationReceipts,
      mission,
      honesty: {
        provider: provider.id,
        model_result: provider.model_result || 'NOT_A_MODEL_RESULT',
        real_model_gate: reading.real_model_gate,
        network_egress: reading.network_egress,
        egress_host: reading.egress_host,
        credits_spent: reading.credits_spent,
        cost_state: reading.cost_state,
        cost_unit: reading.cost_unit,
        cost_reason: reading.cost_reason,
        usage: reading.usage,
        provider_refusal: refusal,
        provider_identity: provider.identity ?? null,
        hosted_api_ids: requested.hosted_api_id || 'NOT_APPLICABLE',
        requested_model: requested.id,
        executing_identity: executingId,
      },
    };
    if (longitudinal) {
      let appended;
      try {
        appended = await longitudinal.append({
          run,
          mission,
          model: executingId,
          requestedModel: requested.id,
          provider: provider.id,
        });
        if (!appended || typeof appended.ok !== 'boolean') {
          appended = { ok: false, error: 'LONGITUDINAL_APPEND_INVALID_RESULT' };
        }
      } catch (error) {
        appended = {
          ok: false,
          error: scrubSecretText(String(error?.code || error?.message || error || 'LONGITUDINAL_APPEND_FAILED')).slice(0, 300),
        };
      }
      // Telemetry failure is explicit; it never changes the mission outcome or
      // the mission/run receipt hashes that were written before this hook.
      result.longitudinal = appended;
      result.honesty.longitudinal = appended;
    }
    return result;
  }

  service.runMission = runMission;
  // THE IDENTITY CHAIN. One continuous identity, versioned and receipted, held by
  // the seam so a run can say which version it ran under. Unbound, the service
  // reports no identity rather than inventing one.
  const identityChain = options.identityChain && typeof options.identityChain.read === 'function'
    ? options.identityChain
    : null;
  service.identityChain = identityChain;
  service.identityVersion = () => {
    if (!identityChain) return null;
    const current = identityChain.current();
    return current ? current.version : null;
  };
  service.delegate = delegate;
  // THE APPROVAL KERNEL. It runs ONE approved record through the same matrix and
  // the same bindings, with the bound approval the record carries. It has no
  // onApprovalRequired hook on purpose: a call that fails its scope check here
  // must refuse, not open a second record.
  const approvalInvoke = async (payload) => {
    const approval = payload && payload.approval ? payload.approval : null;
    const missionId = approval ? approval.mission_id : null;
    // A SEAM EXECUTES ONLY THE MISSIONS IT CAN NAME FROM THE DURABLE STORE. An
    // approved record naming a mission with no persisted context would otherwise
    // run with no mission behind it: the write would land and the evidence could
    // not name the mission that authorised it. The persisted context is used only
    // if its hash matches the hash the RECORD carries; the in-memory contexts Map
    // is never consulted for an approved execution.
    const resolved = resolveApprovalContext(missionId, approval ? approval.mission_context_sha256 || null : null);
    if (!resolved || resolved.error) return { ok: false, error: resolved && resolved.error ? resolved.error : 'MISSION_CONTEXT_UNAVAILABLE' };
    return internalInvoke(resolved.context)(payload);
  };
  const approvalKernel = createKernel({ registries, invoke: approvalInvoke, now, codeSha256 });
  service.executeApproved = async (id) => {
    if (!bridge) return { ok: false, status: 500, error: 'NO_PENDING_LEDGER_BOUND' };
    return bridge.executeApproved({ id, invokeTool: approvalKernel.invokeTool });
  };
  // THE REPLAY ADAPTER. The seam hands back the bindings it used for a named
  // mission, so a replay re-executes the SAME code path the run used.
  service.invokeForReplay = (missionId) => {
    const context = contexts.get(missionId);
    if (!context) return null;
    const invoke = internalInvoke(context);
    return async ({ tool_id, args }) => invoke({ binding: { kind: 'replay', name: tool_id }, args: args || {} });
  };
  return service;
}
