import { invoke } from './workstation/index.mjs';
import * as memory from './memory.mjs';
import * as engine from './engine/covert-client.mjs';
import { certifiedEngineGate } from './engine/certified-gate.mjs';

// Deterministic intent routing. This is what lets Cipher be useful with NO
// model loaded. When a model adapter exists, free-form text falls through to it.
const INTENTS = [
  {
    name: 'greet',
    re: /^\s*(hi|hey|hello|yo|good (morning|evening|afternoon))\b/i,
    run: async () => ({ state: 'amused', reply: pick(['Hey.', 'Hi. What do you need?', 'Morning.']), }) },
  {
    name: 'device',
    re: /\b(laptop|computer|machine|system|device|ram|memory usage|disk|storage|cpu|how'?s it running|health)\b/i,
    run: async () => {
      const r = await invoke('device_state', { fresh: true });
      const d = r.result;
      const disks = (d.disks || [])
        .map((x) => `${x.mount} ${x.free_gb} GB free (${100 - x.used_pct}%)`)
        .join(', ');
      return {
        state: 'observant',
        tool: 'device_state',
        reply:
          `RAM ${d.mem.free_gb} GB free of ${d.mem.total_gb} GB (${d.mem.used_pct}% used). ` +
          `CPU ${d.cpu.cores} logical. Uptime ${Math.round(d.uptime_s / 3600)}h.` +
          (disks ? ` Disks: ${disks}.` : ''),
      };
    },
  },
  {
    name: 'doc_find',
    re: /\b(find|look for|search for|where is|locate)\b.*\b(document|doc|file|note)\b|^\s*find\s+(.+)/i,
    run: async (m, raw) => {
      const q = (raw.match(/\bfind\s+(.+)/i)?.[1] || '').replace(/\b(document|doc|file|note)s?\b/gi, '').trim();
      if (!q) return { state: 'curious', reply: 'What should I look for?' };
      const r = await invoke('doc_find', { query: q, limit: 10 });
      const hits = r.result?.matches || [];
      if (!hits.length) return { state: 'concerned', tool: 'doc_find', reply: `Nothing named like "${q}" in your document folders.` };
      return {
        state: 'working',
        tool: 'doc_find',
        reply: `Found ${hits.length}:\n` + hits.map((h) => `- ${h.path}`).join('\n'),
        data: hits,
      };
    },
  },
  {
    name: 'scratch_read',
    re: /\b(show|read|open|what'?s on)\b.*\bscratchpad\b|\bscratchpad\b.*\b(showing|read|contents)\b/i,
    run: async () => {
      const r = await invoke('scratchpad_read', { name: 'notes.md' });
      const res = r.result || {};
      if (!res.ok) return { state: 'curious', tool: 'scratchpad_read', reply: 'My scratchpad is empty right now.' };
      return { state: 'observant', tool: 'scratchpad_read', reply: `${res.name}:\n\n${res.text || '(empty)'}` };
    },
  },
  {
    name: 'scratch_write',
    re: /^\s*(scratch|jot)\b[:,]?\s*(.+)/i,
    run: async (m) => {
      const text = String(m[2] || '').trim();
      if (!text) return { state: 'curious', reply: 'What should I jot down?' };
      const r = await invoke('scratchpad_append', { name: 'notes.md', text: `- ${text}\n` });
      const res = r.result || {};
      if (!res.ok) return { state: 'concerned', tool: 'scratchpad_append', reply: `Couldn't write that: ${res.error || r.error}` };
      return { state: 'working', tool: 'scratchpad_append', reply: 'Jotted it in my scratchpad.' };
    },
  },
  {
    name: 'note',
    re: /^\s*(note|remember|log)\b[:,]?\s*(.+)/i,
    run: async (m) => {
      const text = m[2];
      memory.addMemory({ form: 'operator', text, tags: ['note'], source: 'chat' });
      return { state: 'working', tool: 'memory_add', reply: 'Noted.' };
    },
  },
  {
    name: 'task',
    re: /\b(remind me to|add (a )?task|todo|to-do)\b[:,]?\s*(.+)/i,
    run: async (m) => {
      const text = m[3];
      await invoke('task_add', { text, kind: 'reminder' });
      return { state: 'working', tool: 'task_add', reply: `Added: ${text}` };
    },
  },
  {
    name: 'create_doc',
    re: /^\s*(create|make|write)\b.*\b(document|doc|note|file)\b/i,
    run: async (m, raw) => {
      const name = (raw.match(/\b(?:called|named)\s+["']?([^"']+?)["']?(?:\s+with|$)/i)?.[1] || 'note.md').trim();
      const content = raw.match(/\bwith\s+(.+)$/is)?.[1] || '';
      const r = await invoke('doc_create', { name: name.endsWith('.') ? name : name, content });
      if (!r.result?.ok) return { state: 'concerned', tool: 'doc_create', reply: `Couldn't create it: ${r.result?.error || r.error}` };
      return { state: 'working', tool: 'doc_create', reply: `Created ${r.result.name}.` };
    },
  },
  {
    name: 'look',
    re: /\b(what am i looking at|what'?s on (my )?screen|look at (my )?screen|see (my )?screen|what do you see)\b/i,
    run: async () => {
      const r = await invoke('vision_inspect_screen', { question: 'describe the screen' });
      if (r.result?.ok) return { state: 'observant', tool: 'vision_inspect_screen', reply: r.result.description || 'Here is what I see.' };
      const why = r.result?.error || r.error;
      const cap = r.result?.capture;
      return {
        state: 'concerned',
        tool: 'vision_capture_screen',
        reply:
          `I captured the screen${cap ? ` (${cap.width}x${cap.height})` : ''}, but I can't interpret pixels yet — ` +
          `my eyes (${why}) aren't wired. My screen capture and consent boundary work; interpretation needs a vision model.`,
      };
    },
  },
  {
    name: 'say',
    re: /^\s*(say|speak|tell me aloud)\b[:,]?\s*(.+)/i,
    run: async (m) => {
      const text = m[2];
      const r = await invoke('voice_speak', { text });
      if (!r.result?.ok) return { state: 'concerned', tool: 'voice_speak', reply: `I couldn't speak: ${r.result?.error || r.error}` };
      return { state: 'speaking', tool: 'voice_speak', reply: `🔊 ${text}` };
    },
  },
  {
    name: 'tablet',
    re: /\b(tablet|android|adb)\b/i,
    run: async (m, raw) => {
      if (/\blogs?cat\b/i.test(raw)) {
        const r = await invoke('adb_logcat', { lines: 100 });
        const res = r.result || {};
        if (!res.ok) return { state: 'concerned', tool: 'adb_logcat', reply: `Logcat unavailable: ${res.error || r.error}` };
        return { state: 'working', tool: 'adb_logcat', reply: `Captured ${res.lines} log lines.`, data: { output: String(res.output || '').slice(0, 2000) } };
      }
      const apk = raw.match(/([A-Za-z]:\\[^\s"']+\.apk)/i);
      if (/\binstall\b/i.test(raw) && apk) {
        const r = await invoke('adb_install_apk', { path: apk[1] });
        const res = r.result || {};
        return { state: res.ok ? 'working' : 'concerned', tool: 'adb_install_apk', reply: res.ok ? `Installed ${apk[1]}.` : `Install failed: ${res.error || r.error}` };
      }
      const d = await invoke('adb_devices');
      const res = d.result || {};
      if (!res.ok) return { state: 'concerned', tool: 'adb_devices', reply: `ADB unavailable: ${res.error || d.error}` };
      if (!res.devices.length) return { state: 'observant', tool: 'adb_devices', reply: 'No Android device connected.' };
      const s = await invoke('adb_storage');
      const store = s.result?.output?.split(/\r?\n/).find((l) => /sdcard/i.test(l));
      return {
        state: 'observant',
        tool: 'adb_devices',
        reply:
          `Connected: ${res.devices.map((x) => `${x.model || x.serial} (${x.state})`).join(', ')}.` +
          (store ? ` Tablet storage: ${store.replace(/\s+/g, ' ').trim()}.` : ''),
        data: res.devices,
      };
    },
  },
  {
    name: 'web_open',
    re: /^\s*open\s+(https?:\/\/\S+)/i,
    run: async (m) => {
      const r = await invoke('browser_open', { url: m[1] });
      return { state: 'working', tool: 'browser_open', reply: r.result?.ok ? `Opened ${m[1]}.` : `Couldn't open that: ${r.result?.error || r.error}` };
    },
  },
  {
    name: 'web_search',
    re: /\b(search the web|google|search online|look up|web search)\b[:,]?\s*(.+)/i,
    run: async (m) => {
      const q = String(m[2] || '').replace(/^for\s+/i, '').trim();
      if (!q) return { state: 'curious', reply: 'What should I search for?' };
      const r = await invoke('browser_search', { query: q });
      return { state: 'working', tool: 'browser_search', reply: r.result?.ok ? `Searching the web for "${q}".` : `Couldn't open the search: ${r.result?.error || r.error}` };
    },
  },
  {
    name: 'web_read',
    re: /\b(read|fetch|summarize|summarise)\b.*\b(page|url|link|site|article)\b/i,
    run: async (m, raw) => {
      const url = raw.match(/(https?:\/\/\S+)/i)?.[1];
      if (!url) return { state: 'curious', reply: 'Give me the URL to read.' };
      const r = await invoke('browser_fetch', { url, maxChars: 2000 });
      const res = r.result || {};
      if (!res.ok) return { state: 'concerned', tool: 'browser_fetch', reply: `Couldn't read that page: ${res.status || res.error || r.error}` };
      return { state: 'observant', tool: 'browser_fetch', reply: `${res.title || url}\n\n${res.text}`, data: { status: res.status } };
    },
  },
  {
    name: 'capabilities',
    re: /\b(what can you do|capabilities|help|commands)\b/i,
    run: async () => ({
      state: 'curious',
      reply:
        'Right now I can: read your laptop state, find/read/create documents, keep notes and tasks, ' +
        "write to my scratchpad and journal, capture the screen, and speak aloud. " +
        'I can also drive your tablet over ADB (devices, logcat, install, storage) and search/read the web. ' +
        'Try "what\'s my laptop state", "tablet status", "search the web for X", or "say good morning".',
    }),
  },
];

function pick(a) {
  return a[Math.floor(Math.random() * a.length)];
}

export async function handleMessage(message, ctx = {}) {
  const raw = String(message || '').trim();
  if (!raw) return { state: 'idle', reply: '' };

  for (const intent of INTENTS) {
    const m = raw.match(intent.re);
    if (m) {
      const out = await intent.run(m, raw);
      memory.addMemory({ form: 'working', text: `O: ${raw}\nC: ${out.reply}`, tags: [intent.name], source: 'chat' });
      return { intent: intent.name, ...out };
    }
  }

  // Free-form text falls through to the resident brain — but only through the
  // CERTIFIED Covert Engine. The gate is checked BEFORE the chat call so an
  // uncertified or replaced binary can never answer as Cipher's brain.
  const gate = await certifiedEngineGate();
  if (!gate.certified) {
    memory.addMemory({ form: 'working', text: `O: ${raw}`, tags: ['unrouted'], source: 'chat' });
    return {
      intent: 'unrouted',
      state: 'concerned',
      engine_gate: { certified: false, reason: gate.reason },
      reply:
        "I can't reach my certified local model right now, so I can only do the concrete things — " +
        'device state, documents, notes, tasks. Say "what can you do?" for the list.',
    };
  }

  const c = await engine.chat({ message: raw, ...ctx });
  if (c.available) {
    return {
      intent: 'model',
      state: 'thinking',
      reply: c.reply,
      engine_gate: { certified: true, build_id: gate.build_id_observed, reason: gate.reason },
      engine: {
        run_id: c.run_id ?? null,
        build_id: c.engine?.build_id ?? null,
        model: c.engine?.model?.file_name ?? null,
        usage: c.usage ?? null,
      },
    };
  }

  // Graceful, honest degraded response — Cipher still works without the model.
  memory.addMemory({ form: 'working', text: `O: ${raw}`, tags: ['unrouted'], source: 'chat' });
  return {
    intent: 'unrouted',
    state: 'concerned',
    engine_gate: { certified: true, build_id: gate.build_id_observed, reason: gate.reason },
    reply:
      "I can't reach the local model right now, so I can only do the concrete things — device state, " +
      'documents, notes, tasks. Say "what can you do?" for the list.',
  };
}
