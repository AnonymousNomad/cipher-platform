// RANKED CHANGE #4 (harness comparison 2026-12-24): an empty reply AFTER real
// work is recovered once; a second empty reply is a terminal, visible failure.
//
// The engine client refuses an empty answer text with EMPTY_MODEL_REPLY
// (src/engine/covert-client.mjs). Two very different situations arrive under
// that one reason:
//
//   * a tool batch SUCCEEDED in this turn - the work is done and only the
//     sentence is missing. One retry with a fixed prompt is honest, and a
//     second empty reply is reported as TERMINAL_EMPTY, never as a blank
//     success;
//   * no tool ran - the model emitted an immediate stop. The operator decided
//     on 2026-12-04 that there is NO recovery retry for that (the seat gate
//     EMPTY_REPLY_NO_RECOVERY in src/models/seats.mjs), so the turn fails
//     honestly and nothing is retried.

export const EMPTY_MODEL_REPLY_REASON = 'EMPTY_MODEL_REPLY';
export const EMPTY_REPLY_TERMINAL_KIND = 'TERMINAL_EMPTY';

export function isEmptyModelReply(reply) {
  return Boolean(reply) && reply.available === false && reply.reason === EMPTY_MODEL_REPLY_REASON;
}

// THE FIXED RETRY PROMPT. It names the tool results as real, asks for prose,
// and never invents a result.
export function emptyReplyRecoveryInstruction() {
  return 'Your last reply was empty. The tool results above are real: answer the operator in plain prose from them. If they do not answer the request, say plainly what is missing.';
}

// THE TERMINAL FAILURE FOR AN EMPTY REPLY. `retried` says whether the one
// recovery attempt was already spent, so the receipt can tell the two apart.
export function terminalEmptyFailure({ toolsSucceeded = 0, modelCalls = 0, retried = false } = {}) {
  return {
    kind: EMPTY_REPLY_TERMINAL_KIND,
    cause: [retried
      ? 'the model returned an empty reply again after one recovery attempt'
      : 'the model returned an empty reply and no tool work preceded it, so nothing is retried'],
    observed: [
      modelCalls + ' model call(s) attempted this turn',
      toolsSucceeded + ' tool call(s) succeeded this turn',
      'engine reason: ' + EMPTY_MODEL_REPLY_REASON,
    ],
    next: [retried
      ? 'retry the request, or switch the model: an empty reply twice is a model fault, not a harness fault'
      : 'retry the request, or ask for a shorter answer: no tool ran, so there was nothing to recover from'],
  };
}
