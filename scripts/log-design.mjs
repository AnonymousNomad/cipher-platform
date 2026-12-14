import { record } from '../src/evidence.mjs';
import { writeJournal } from '../src/journal.mjs';

const entry = record('design', {
  milestone: 'persistent-architecture',
  doc: 'docs/CIPHER-ARCHITECTURE.md',
  parts: 13,
  reusable: ['helix.rs (P8)', 'conversation.rs', 'covert-daemon read-only API', 'covert-dossier promotion', 'P7/P9/P10 records'],
  gaps: ['unified memory object', 'brain generate surface', 'workstation_state', 'avatar state wiring', 'authority store', 'backup drill', 'eyes/ears runtime'],
});

writeJournal('Wrote the 13-part persistent architecture design against real code. Covert already implements the memory/continuity/Authority half (P7-P10); pc-manager already implements identity/memory/capability half. Remaining work is wiring + gap-filling.', { event: 'design', doc: 'docs/CIPHER-ARCHITECTURE.md' });

console.log(JSON.stringify(entry, null, 2));
