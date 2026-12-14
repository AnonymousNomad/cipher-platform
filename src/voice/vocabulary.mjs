// Cipher speech vocabulary — bounded, inspectable, operator-editable.
//
// Maps STT output variants to canonical project/worker/model names.
// The resolver may CORRECT recognition (bias toward canonical forms) but
// may NOT invent entities that don't exist in authoritative current state.
//
// This registry can later be enriched from Worker Mesh / project registries.
// It is deliberately a separate file so the vocabulary can be audited.

export const VOCABULARY = {
  // canonical name -> [recognition variants]
  projects: {
    'pc-manager': ['pc manager', 'p c manager', 'the manager', 'cipher project'],
    'covert-engine-r1-vision': ['covert engine', 'r one vision', 'r1 vision', 'the covert thing'],
    'project-overwatch': ['overwatch', 'project overwatch', 'the overwatch thing'],
    'nomadic-tv': ['nomadic t v', 'nomadic tv', 'the t v project'],
    'nomad-game': ['nomad game', 'the game', 'the barry game'],
    'toolneuron': ['tool neuron', 'tool new ron'],
    'covert-coder': ['covert coder', 'the covert'],
    'nomadic-labs': ['nomadic labs', 'nomadic laboratory'],
    'nomad-node': ['nomad node', 'the node'],
  },
  workers: {
    'glm-zcode': ['g l m', 'glm', 'z code', 'zcode', 'jenny', 'the engineering worker'],
    'minimax': ['mini max', 'minnie', 'minimax code'],
    'saul-codex': ['saul', 'codex', 'saul codex'],
    'cipher': ['cipher', 'the assistant'],
    'chatgpt': ['chat g p t', 'chatgpt'],
    'luna': ['luna'],
    'deepseek': ['deep seek', 'deepseek'],
  },
  models: {
    'qwen3.5': ['qwen three point five', 'qwen three five', 'q wen', 'the qwen model'],
    'lfm2.5': ['l f m two point five', 'l f m', 'liquid model'],
    'internvl': ['intern v l', 'intern vl', 'the vision model'],
  },
  commands: {
    'run_the_safe_test': ['run the safe test', 'run the regression', 'run the tests'],
    'check_storage': ['how much room', 'storage status', 'disk space', 'check storage'],
    'check_workers': ['what is everybody working on', "what's everybody doing", 'worker status', 'who is working'],
    'check_projects': ['check the projects', 'project status', 'check repositories'],
  },
};

// Reverse lookup: variant (lowercase) -> { domain, canonical }
const REVERSE = new Map();
for (const [domain, entries] of Object.entries(VOCABULARY)) {
  for (const [canonical, variants] of Object.entries(entries)) {
    for (const variant of variants) {
      REVERSE.set(variant.toLowerCase(), { domain, canonical });
    }
    REVERSE.set(canonical.toLowerCase(), { domain, canonical });
  }
}

// Resolve recognition variants to canonical names. Does NOT invent entities:
// unmatched words pass through unchanged.
export function resolveTranscript(text) {
  let normalized = text;
  const corrections = [];
  for (const [variant, info] of REVERSE) {
    const re = new RegExp(`\\b${variant.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'gi');
    if (re.test(normalized)) {
      normalized = normalized.replace(re, info.canonical);
      corrections.push({ from: variant, to: info.canonical, domain: info.domain });
    }
  }
  return { normalized, corrections };
}

// Check if a resolved name exists in authoritative current state.
// Used to prevent the vocabulary from inventing nonexistent targets.
export function isKnownEntity(canonical, domain, authoritativeState) {
  if (!authoritativeState) return null; // unknown (no authoritative source supplied)
  if (domain === 'projects') {
    return (authoritativeState.projects || []).some(
      (p) => (p.path || '').toLowerCase().includes(canonical.toLowerCase()),
    );
  }
  if (domain === 'workers') {
    return Object.keys(authoritativeState.workers || {}).some(
      (w) => w.toLowerCase().includes(canonical.toLowerCase()),
    );
  }
  return null;
}
