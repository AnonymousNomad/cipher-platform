// Transcript → intent resolver with confidence policy.
//
// TRANSCRIPT != INTENT: a speech transcript is evidence of what the
// recognizer produced, not automatically the operator's intended instruction.
//
// Three layers, each preserved separately:
//   raw_transcript      — exactly what STT produced, never rewritten
//   normalized_transcript — vocabulary corrections applied, provenance kept
//   interpreted_intent    — what Cipher believes the operator means
//
// Confidence policy is deterministic, not magic constants scattered in code.

// Confidence thresholds (configurable, not magic)
export const THRESHOLDS = {
  HIGH: 0.75,        // proceed if read-only
  AMBIGUOUS: 0.45,   // ask for clarification
  MUTATING: 0.85,    // mutating intents always need this + Authority
  LOW: 0,            // below AMBIGUOUS
};

// Intent patterns — matched against the normalized transcript.
// Each pattern declares its Authority requirement and whether it mutates.
const INTENT_PATTERNS = [
  { intent: 'check_storage', re: /\b(how much (room|space)|storage|disk|free space)\b/i, authority: 'READ_ONLY', mutating: false },
  { intent: 'check_workers', re: /\b(who is|what is everybody|worker status|team status|assignments?)\b/i, authority: 'READ_ONLY', mutating: false },
  { intent: 'check_projects', re: /\b(check (the )?(project|repo)|project status|repositories)\b/i, authority: 'READ_ONLY', mutating: false },
  { intent: 'check_tools', re: /\b(what (development )?tools|what compilers|what can you (compile|build))\b/i, authority: 'READ_ONLY', mutating: false },
  { intent: 'safe_test', re: /\brun (the )?(safe )?test/i, authority: 'ACTION', mutating: true },
  { intent: 'commit', re: /\bcommit (this|the|it|those)\b/i, authority: 'MUTATING', mutating: true },
  { intent: 'delete', re: /\b(delete|remove|destroy|wipe)\b/i, authority: 'MUTATING', mutating: true },
  { intent: 'voice_sleep', re: /\b(that'?s all|go to sleep|stop listening|never mind)\b/i, authority: 'NONE', mutating: false },
  { intent: 'what_did_you_hear', re: /\bwhat did you hear\b/i, authority: 'READ_ONLY', mutating: false },
  { intent: 'what_do_you_think_i_meant', re: /\bwhat do you think i meant\b/i, authority: 'READ_ONLY', mutating: false },
];

// Resolve a normalized transcript to an intent + confidence assessment.
// conversationContext enables follow-up resolution ("what about Ginny?")
export function resolveIntent(normalized, { confidence = 0.9, conversationContext = null, authoritativeState = null } = {}) {
  const result = {
    raw_transcript: null, // set by caller
    normalized_transcript: normalized,
    interpreted_intent: null,
    targets: [],
    confidence,
    confidence_tier: classify(confidence),
    authority_requirement: 'READ_ONLY',
    mutating: false,
    context_sources: [],
    observed_at: new Date().toISOString(),
    needs_clarification: false,
    clarification_question: null,
  };

  // Follow-up resolution within conversation window
  if (conversationContext && /\b(what about|and|tell (her|him|it))\b/i.test(normalized)) {
    result.context_sources.push('conversation_window');
    if (conversationContext.last_target) {
      result.targets.push(conversationContext.last_target);
    }
  }

  // Intent matching
  for (const p of INTENT_PATTERNS) {
    if (p.re.test(normalized)) {
      result.interpreted_intent = p.intent;
      result.authority_requirement = p.authority;
      result.mutating = p.mutating;
      break;
    }
  }

  if (!result.interpreted_intent) {
    result.interpreted_intent = 'unknown';
    result.confidence = Math.min(result.confidence, THRESHOLDS.AMBIGUOUS - 0.01);
    result.confidence_tier = 'LOW';
  }

  // Confidence policy (deterministic)
  if (result.confidence < THRESHOLDS.AMBIGUOUS) {
    result.needs_clarification = true;
    result.clarification_question = `I heard "${normalized}". Did you mean ${result.interpreted_intent === 'unknown' ? 'something else' : result.interpreted_intent.replace(/_/g, ' ')}?`;
  } else if (result.mutating && result.confidence < THRESHOLDS.MUTATING) {
    result.needs_clarification = true;
    result.clarification_question = `I think you want to ${result.interpreted_intent.replace(/_/g, ' ')}. This is a mutating action — please confirm.`;
  }

  // Ambiguous target when multiple plausible targets exist
  if (result.targets.length === 0 && /that|this|it\b/i.test(normalized)) {
    if (conversationContext?.last_target) {
      result.targets.push(conversationContext.last_target);
    } else if (authoritativeState?.workers && Object.keys(authoritativeState.workers).length > 1) {
      result.needs_clarification = true;
      result.clarification_question = 'Which one? There are multiple active workers/projects.';
    }
  }

  return result;
}

function classify(confidence) {
  if (confidence >= THRESHOLDS.HIGH) return 'HIGH';
  if (confidence >= THRESHOLDS.AMBIGUOUS) return 'AMBIGUOUS';
  return 'LOW';
}
