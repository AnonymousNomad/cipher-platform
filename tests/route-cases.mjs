/**
 * ROUTE-CLASSIFICATION FIXTURE (CIPHER-01)
 *
 * Two labelled populations, asserted against the REAL exported intent table
 * (src/router.mjs -> INTENTS / matchIntent). Never against a parsed copy: a
 * parsed copy would let the table and the assertion drift apart.
 *
 *   EXPLICIT  — an operator message that IS asking for that intent.
 *               Routing it to the intent is REQUIRED (no false negative).
 *
 *   ORDINARY  — an ordinary message that merely CONTAINS a keyword used by
 *               some intent. Routing it to ANY deterministic intent is a BUG
 *               (no false positive): it must fall through to the resident /
 *               certified model, which is what the operator actually asked for.
 *
 * Several ORDINARY entries are verbatim real owner turns that were hijacked
 * by the broad regexes (marked `live:`).
 */

// ---------------------------------------------------------------------------
// EXPLICIT: one prompt per intent, plus extra variants for the intents whose
// matching was tightened. Every intent in the table must appear here.
// ---------------------------------------------------------------------------
export const EXPLICIT = [
  { intent: 'greet', prompt: 'hello' },
  { intent: 'greet', prompt: 'good morning' },

  { intent: 'project_intel', prompt: 'what projects did you find' },
  { intent: 'project_intel', prompt: 'which project needs my attention' },

  { intent: 'collaborator_assessment', prompt: 'how do i work' },
  { intent: 'collaborator_assessment', prompt: 'what are my work habits' },

  { intent: 'model_profile', prompt: 'what models can you run' },
  { intent: 'model_profile', prompt: 'models setup' },

  { intent: 'audio_self_status', prompt: 'what is your microphone' },
  { intent: 'audio_self_status', prompt: 'audio status' },

  { intent: 'microphone_config', prompt: 'set microphone to Focusrite Scarlett' },
  { intent: 'microphone_config', prompt: 'how do i change your microphone' },

  { intent: 'runtime_identity', prompt: 'what runtime architecture are you using' },
  { intent: 'runtime_identity', prompt: 'which engine are you using' },

  { intent: 'self_diagnosis', prompt: 'diagnose yourself' },
  { intent: 'self_diagnosis', prompt: 'are you okay' },

  { intent: 'configure_for_me', prompt: 'can you configure this for me' },

  { intent: 'helix_memory', prompt: 'helix status' },

  { intent: 'cyber_sop_status', prompt: 'cyber sop harness' },

  { intent: 'awareness', prompt: 'workstation status' },
  { intent: 'awareness', prompt: 'what do you have access to' },

  { intent: 'workers', prompt: 'who is working' },
  { intent: 'workers', prompt: 'worker mesh' },
  { intent: 'workers', prompt: 'show me the team assignments' },

  { intent: 'device', prompt: "what's my laptop state" },
  { intent: 'device', prompt: 'how much disk space do I have' },
  { intent: 'device', prompt: "what's my ram usage" },

  { intent: 'doc_find', prompt: 'find my tax document' },
  { intent: 'doc_find', prompt: 'where is my passport file' },

  { intent: 'scratch_read', prompt: "what's on my scratchpad" },

  { intent: 'scratch_write', prompt: 'jot down the meeting notes' },

  { intent: 'note', prompt: 'remember the milk is low' },

  { intent: 'task', prompt: 'remind me to call the dentist' },
  { intent: 'task', prompt: 'add a task to buy stamps' },

  { intent: 'create_doc', prompt: 'create a document called budget' },

  { intent: 'look', prompt: "what's on my screen" },

  { intent: 'say', prompt: 'say hello to everyone' },

  { intent: 'tablet', prompt: 'show me my tablet devices' },
  { intent: 'tablet', prompt: 'adb logcat' },

  { intent: 'web_open', prompt: 'open https://example.com' },

  { intent: 'web_search', prompt: 'google the weather in Berlin' },
  { intent: 'web_search', prompt: 'search the web for the price of gold' },

  { intent: 'web_read', prompt: 'read the page https://example.com' },

  { intent: 'repo', prompt: 'check this repository' },
  { intent: 'repo', prompt: 'repo status' },

  { intent: 'build_check', prompt: 'can you build this project' },

  { intent: 'safe_test', prompt: 'run the safe test' },

  { intent: 'commit_gate', prompt: 'git commit' },

  { intent: 'storage', prompt: 'which drives are safe' },
  { intent: 'storage', prompt: 'storage health' },

  { intent: 'tools', prompt: 'what tools do you have' },
  { intent: 'tools', prompt: 'is cargo installed' },
  { intent: 'tools', prompt: 'what compilers do you have' },

  { intent: 'sandbox_test', prompt: 'run the sandbox self-test' },

  { intent: 'capabilities', prompt: 'what can you do' },
  { intent: 'capabilities', prompt: 'what are your capabilities' },
  { intent: 'capabilities', prompt: 'help' },
  { intent: 'capabilities', prompt: 'list your commands' },

  // --- prompts the desktop surface actually sends ------------------------
  // (desktop/package/backend/src/ui — data-ask / data-quick buttons).
  // These were found by regressing every UI prompt against the pre-patch
  // routing table; they must keep routing exactly as they used to.
  { intent: 'capabilities', prompt: 'what can you do right now' },
  { intent: 'device', prompt: 'is the disk almost full' },
  { intent: 'device', prompt: 'what is my laptop doing' },
  { intent: 'tablet', prompt: 'tablet status' },
  { intent: 'model_profile', prompt: 'which model are you using' },
];

// ---------------------------------------------------------------------------
// ORDINARY: must NOT be claimed by any deterministic intent.
// `kind` documents what the old table used to hijack it with.
// ---------------------------------------------------------------------------
export const ORDINARY = [
  // --- live owner turns that were hijacked ---------------------------------
  { prompt: 'help me write a novel star wars fan based', kind: 'capabilities', live: true },
  { prompt: 'why is this build system failing', kind: 'device', live: true },

  // --- greet --------------------------------------------------------------
  { prompt: 'hey, can you help me with a python script', kind: 'greet' },
  { prompt: 'hi, I need to debug a race condition', kind: 'greet' },

  // --- capabilities -------------------------------------------------------
  { prompt: 'I need help understanding this error', kind: 'capabilities' },
  { prompt: 'the help documentation is out of date', kind: 'capabilities' },

  // --- device -------------------------------------------------------------
  { prompt: 'my system crashed while compiling', kind: 'device' },
  { prompt: 'the machine learning model keeps failing', kind: 'device' },
  { prompt: 'my computer science exam is tomorrow', kind: 'device' },
  { prompt: 'the health of my startup idea', kind: 'device' },
  { prompt: 'this device driver is incompatible', kind: 'device' },
  { prompt: 'the disk usage of my dataset is huge', kind: 'device' },

  // --- doc_find -----------------------------------------------------------
  { prompt: 'find the root cause of the crash', kind: 'doc_find' },
  { prompt: 'find out why the deployment failed', kind: 'doc_find' },

  // --- tablet -------------------------------------------------------------
  { prompt: 'my android app crashes on launch', kind: 'tablet' },
  { prompt: 'I want to buy a new tablet for drawing', kind: 'tablet' },
  { prompt: 'the android keyboard keeps autocorrecting badly', kind: 'tablet' },

  // --- tools --------------------------------------------------------------
  { prompt: 'the toolchain file needs updating', kind: 'tools' },

  // --- microphone_config --------------------------------------------------
  { prompt: 'the capture device keeps dropping frames', kind: 'microphone_config' },
  { prompt: 'capture device', kind: 'microphone_config' },

  // --- runtime_identity ---------------------------------------------------
  { prompt: 'the llama-server config lives in deploy.yaml', kind: 'runtime_identity' },
  { prompt: 'llama-server', kind: 'runtime_identity' },

  // --- model_profile ------------------------------------------------------
  { prompt: 'the local models are under 2GB each', kind: 'model_profile' },
  { prompt: 'which model of car do you think is best', kind: 'model_profile' },

  // --- audio_self_status --------------------------------------------------
  { prompt: 'the speech-to-text feature shipped last quarter', kind: 'audio_self_status' },
  { prompt: 'speech-to-text', kind: 'audio_self_status' },

  // --- web_search ---------------------------------------------------------
  { prompt: 'google is my preferred search engine', kind: 'web_search' },
  { prompt: 'the search online feature of my app is broken', kind: 'web_search' },

  // --- workers ------------------------------------------------------------
  { prompt: 'the assignment of variables in this code', kind: 'workers' },
  { prompt: 'I have two handoffs to write this week', kind: 'workers' },

  // --- task ---------------------------------------------------------------
  { prompt: 'todo lists are a good productivity tool', kind: 'task' },

  // --- note ---------------------------------------------------------------
  { prompt: 'log into the dashboard and check the report', kind: 'note' },

  // --- look ---------------------------------------------------------------
  { prompt: 'what do you see in this photo', kind: 'look' },

  // --- web_read -----------------------------------------------------------
  { prompt: 'read the documentation page about auth', kind: 'web_read' },

  // --- create_doc ---------------------------------------------------------
  { prompt: 'write a file of poetry', kind: 'create_doc' },

  // --- self_diagnosis -----------------------------------------------------
  { prompt: "why isn't this working in my app", kind: 'self_diagnosis' },

  // --- awareness ----------------------------------------------------------
  { prompt: 'what do you have access to in my code', kind: 'awareness' },

  // --- helix_memory -------------------------------------------------------
  { prompt: 'the memory mirror in the hallway broke', kind: 'helix_memory' },

  // --- cyber_sop_status ---------------------------------------------------
  { prompt: 'the security harness in our CI is slow', kind: 'cyber_sop_status' },

  // --- collaborator_assessment --------------------------------------------
  { prompt: 'how do I work with you better', kind: 'collaborator_assessment' },

  // --- storage ------------------------------------------------------------
  { prompt: 'why was my last commit blocked', kind: 'storage' },

  // --- repo ---------------------------------------------------------------
  { prompt: 'the project status update is due friday', kind: 'repo' },

  // --- build_check --------------------------------------------------------
  { prompt: 'can you build it faster', kind: 'build_check' },

  // --- capabilities again -------------------------------------------------
  { prompt: 'commands are getting long, can we make them shorter', kind: 'capabilities' },
];
