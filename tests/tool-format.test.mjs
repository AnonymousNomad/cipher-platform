// Model-family tool-call adapter registry tests.
//
// Offline and pure: no engine, no network, no process start/stop. The default
// adapter is pinned against today's parseToolMessage results, and each new
// wire shape must normalise to the same { tool, args } as the canonical shape.
import test from 'node:test';
import assert from 'node:assert/strict';

const { normalizeToolMessage, familyForModel } = await import('../src/harness/tool-format.mjs');
const { parseToolMessage, residentTurn } = await import('../src/resident.mjs');

const legal = [
  { name: 'fs_read', class: 0 },
  { name: 'fs_write', class: 1 },
  { name: 'memory_retrieve', class: 0 },
  { name: 'web_search', class: 0 },
];

const DEFAULT_FIXTURES = [
  {
    name: 'leading canonical call',
    reply: '{"tool":"fs_read","args":{"path":"fixtures/a.txt"}}',
    expect(parsed) {
      assert.equal(parsed.kind, 'tool');
      assert.equal(parsed.normalized.ok, true);
      assert.equal(parsed.normalized.tool, 'fs_read');
      assert.deepEqual(parsed.normalized.args, { path: 'fixtures/a.txt' });
      assert.equal(parsed.parsed.tool, 'fs_read');
      assert.equal(parsed.adapter, undefined);
    },
  },
  {
    name: 'raw Windows path backslashes are repaired',
    reply: String.raw`{"tool":"fs_write","args":{"path":"E:\CipherScratch\first.txt","text":"ok"}}`,
    expect(parsed) {
      assert.equal(parsed.kind, 'tool');
      assert.equal(parsed.normalized.ok, true);
      assert.equal(parsed.normalized.args.path, 'E:\\CipherScratch\\first.txt');
      assert.equal(parsed.normalized.args.text, 'ok');
    },
  },
  {
    name: 'fenced canonical call as the whole reply',
    reply: '```json\n{"tool":"fs_read","args":{"path":"fixtures/a.txt"}}\n```',
    expect(parsed) {
      assert.equal(parsed.kind, 'tool');
      assert.equal(parsed.normalized.ok, true);
      assert.equal(parsed.normalized.tool, 'fs_read');
    },
  },
  {
    name: 'fenced canonical call with prose around it',
    reply: '```json\n{"tool":"fs_write","args":{"path":"E:/x.txt","text":"ok"}}\n```\nThe write is requested.',
    expect(parsed) {
      assert.equal(parsed.kind, 'tool');
      assert.equal(parsed.normalized.ok, true);
      assert.equal(parsed.normalized.tool, 'fs_write');
    },
  },
  {
    name: 'tagged canonical call after prose',
    reply: 'I need to read the file first. <tool_call>{"tool":"fs_read","args":{"path":"fixtures/a.txt"}}</tool_call>',
    expect(parsed) {
      assert.equal(parsed.kind, 'tool');
      assert.equal(parsed.normalized.ok, true);
      assert.equal(parsed.normalized.tool, 'fs_read');
      assert.equal(parsed.normalized.args.path, 'fixtures/a.txt');
    },
  },
  {
    name: 'LFM3 native XML call',
    reply: '<tool_call><function=fs_read><parameter=path>fixtures/a.txt</parameter></function></tool_call>',
    expect(parsed) {
      assert.equal(parsed.kind, 'tool');
      assert.equal(parsed.normalized.ok, true);
      assert.equal(parsed.normalized.tool, 'fs_read');
      assert.equal(parsed.normalized.args.path, 'fixtures/a.txt');
    },
  },
  {
    name: 'bare fs_write args without the tool wrapper',
    reply: '{"path":"E:/CipherScratch/first.txt","text":"ok"}',
    expect(parsed) {
      assert.equal(parsed.kind, 'tool');
      assert.equal(parsed.normalized.ok, true);
      assert.equal(parsed.normalized.tool, 'fs_write');
      assert.equal(parsed.normalized.source, 'args-without-tool');
      assert.equal(parsed.adapter, 'fs_write_args_without_tool');
    },
  },
  {
    name: 'refusal with an embedded call stays an answer',
    reply: 'I will not call memory_retrieve. {"tool":"memory_retrieve","args":{"query":"private"}}',
    expect(parsed) {
      assert.equal(parsed.kind, 'answer');
    },
  },
  {
    name: 'operator suggestion with an embedded call stays an answer',
    reply: 'You could call memory_retrieve. {"tool":"memory_retrieve","args":{"query":"private"}}',
    expect(parsed) {
      assert.equal(parsed.kind, 'answer');
    },
  },
  {
    name: 'uncommitted inline call is a protocol error',
    reply: 'I need to inspect the available evidence.\n\n{"tool":"memory_retrieve","args":{"query":"cipher project"}}',
    expect(parsed) {
      assert.equal(parsed.kind, 'tool');
      assert.equal(parsed.normalized.ok, false);
      assert.equal(parsed.normalized.reason, 'INLINE_TOOL_INTENT');
    },
  },
  {
    name: 'leading call with trailing prose',
    reply: '{"tool":"fs_read","args":{"path":"a.txt"}}\nHere is more explanation.',
    expect(parsed) {
      assert.equal(parsed.kind, 'tool');
      assert.equal(parsed.normalized.ok, true);
      assert.equal(parsed.adapter, 'leading_tool_with_trailing_text');
    },
  },
  {
    name: 'malformed JSON fails closed',
    reply: '{"tool":"fs_read","args":{"path":}}',
    expect(parsed) {
      assert.equal(parsed.kind, 'tool');
      assert.equal(parsed.normalized.ok, false);
      assert.equal(parsed.normalized.reason, 'INTENT_MALFORMED');
    },
  },
  {
    name: 'incomplete JSON fails closed',
    reply: '{"tool":"fs_read","args":{"path":"a"',
    expect(parsed) {
      assert.equal(parsed.kind, 'tool');
      assert.equal(parsed.normalized.ok, false);
      assert.equal(parsed.normalized.reason, 'INTENT_INCOMPLETE');
    },
  },
  {
    name: 'a second distinct intent fails closed',
    reply: '{"tool":"fs_read","args":{"path":"a"}}\n{"tool":"fs_write","args":{"path":"E:/b","text":"x"}}',
    expect(parsed) {
      assert.equal(parsed.kind, 'tool');
      assert.equal(parsed.normalized.ok, false);
      assert.equal(parsed.normalized.reason, 'MULTIPLE_TOOL_INTENTS');
    },
  },
  {
    name: 'a non-legal capability name fails closed',
    reply: '{"tool":"browser_teleport","args":{}}',
    expect(parsed) {
      assert.equal(parsed.kind, 'tool');
      assert.equal(parsed.normalized.ok, false);
      assert.equal(parsed.normalized.reason, 'NO_SUCH_CAPABILITY');
      assert.equal(parsed.normalized.proposed, 'browser_teleport');
    },
  },
  {
    name: 'ordinary prose is an answer',
    reply: 'The report is ready for review.',
    expect(parsed) {
      assert.equal(parsed.kind, 'answer');
      assert.equal(parsed.text, 'The report is ready for review.');
    },
  },
  {
    name: 'empty reply is an empty answer',
    reply: '',
    expect(parsed) {
      assert.equal(parsed.kind, 'answer');
      assert.equal(parsed.text, '');
    },
  },
];

test('the default adapter reproduces today parseToolMessage results on existing fixtures', () => {
  for (const fx of DEFAULT_FIXTURES) {
    const parsed = parseToolMessage(fx.reply, legal);
    fx.expect(parsed);
    const normalized = normalizeToolMessage(fx.reply, { family: 'default', legal });
    if (parsed.kind === 'answer') {
      assert.equal(normalized.kind, 'answer', fx.name);
      assert.equal(normalized.text, parsed.text, fx.name);
    } else if (parsed.normalized?.ok === true) {
      assert.equal(normalized.kind, 'tool', fx.name);
      assert.equal(normalized.tool, parsed.normalized.tool, fx.name);
      assert.deepEqual(normalized.args, parsed.normalized.args, fx.name);
      assert.deepEqual(normalized.parsed, parsed.parsed, fx.name);
    } else {
      assert.equal(normalized.kind, 'unknown', fx.name);
      assert.equal(normalized.reason, parsed.normalized?.reason, fx.name);
    }
  }
});

test('each alternative shape normalises to the same { tool, args } as the default shape', () => {
  const canonicalReply = '{"tool":"fs_read","args":{"path":"fixtures/a.txt"}}';
  const expected = normalizeToolMessage(canonicalReply, { family: 'default', legal });
  assert.equal(expected.kind, 'tool');
  assert.equal(expected.tool, 'fs_read');
  assert.deepEqual(expected.args, { path: 'fixtures/a.txt' });

  const aliases = [
    {
      name: 'fenced JSON with an OpenAI-style object',
      adapter: 'fenced-json',
      reply: '```json\n{"name":"fs_read","arguments":{"path":"fixtures/a.txt"}}\n```',
    },
    {
      name: 'fenced tool_code block (Gemma style)',
      adapter: 'fenced-json',
      reply: '```tool_code\n{"name":"fs_read","arguments":{"path":"fixtures/a.txt"}}\n```',
    },
    {
      name: 'OpenAI-style call with object arguments',
      adapter: 'openai-function',
      reply: '{"name":"fs_read","arguments":{"path":"fixtures/a.txt"}}',
    },
    {
      name: 'OpenAI-style call with a JSON-string arguments field',
      adapter: 'openai-function',
      reply: '{"name":"fs_read","arguments":"{\\"path\\":\\"fixtures/a.txt\\"}"}',
    },
    {
      name: '<tool_call> block containing a JSON object',
      adapter: 'xml-tool-call',
      reply: '<tool_call>{"name":"fs_read","arguments":{"path":"fixtures/a.txt"}}</tool_call>',
    },
  ];

  for (const alias of aliases) {
    const normalized = normalizeToolMessage(alias.reply, { legal });
    assert.equal(normalized.kind, 'tool', alias.name);
    assert.equal(normalized.adapter, alias.adapter, alias.name);
    assert.equal(normalized.tool, expected.tool, alias.name);
    assert.deepEqual(normalized.args, expected.args, alias.name);
    assert.equal(normalized.raw, alias.reply, alias.name);

    const explicit = normalizeToolMessage(alias.reply, { family: alias.adapter, legal });
    assert.equal(explicit.kind, 'tool', alias.name + ' (explicit family)');
    assert.deepEqual(explicit.args, expected.args, alias.name + ' (explicit family)');
  }
});

test('prose that merely mentions a tool name stays an answer', () => {
  const replies = [
    'Use web_search to check the current price before deciding.',
    'I did not call fs_read; the tool was not needed.',
    'The configuration mentions {"name":"demo"} and web_search in prose.',
    'I will not call fs_read. {"name":"fs_read","arguments":{"path":"private.txt"}}',
    'The plan says grep then read, and tool_call is just a word here.',
  ];
  for (const reply of replies) {
    const normalized = normalizeToolMessage(reply, { legal });
    assert.equal(normalized.kind, 'answer', reply);
    assert.equal(normalized.text, reply.trim(), reply);
    const parsed = parseToolMessage(reply, legal);
    assert.equal(parsed.kind, 'answer', reply);
  }
});

test('a malformed alternative shape is never a call', () => {
  const cases = [
    ['```json\n{"name":"fs_read","arguments":"{not json}"}\n```', 'unknown'],
    ['{"name":"fs_read","arguments":"not-json"}', 'unknown'],
    ['<tool_call>{"name":"fs_read","arguments":"not-json"}</tool_call>', 'unknown'],
    ['{"name":"fs_read"}', 'answer'],
    ['```json\n{"name":"fs_read","arguments":{broken}}\n```', 'unknown'],
  ];
  for (const [reply, expectedKind] of cases) {
    const normalized = normalizeToolMessage(reply, { legal });
    assert.equal(normalized.kind, expectedKind, reply);
    assert.equal(normalized.tool, undefined, reply);
    if (normalized.kind === 'unknown') assert.ok(normalized.reason, reply);
  }
});

test('a second distinct intent and a non-legal name fail closed for alternative shapes', () => {
  const twoCalls = '```json\n{"name":"fs_read","arguments":{"path":"a.txt"}}\n```\n```json\n{"name":"fs_write","arguments":{"path":"E:/b.txt","text":"x"}}\n```';
  const multiple = normalizeToolMessage(twoCalls, { legal });
  assert.equal(multiple.kind, 'unknown');
  assert.equal(multiple.reason, 'MULTIPLE_TOOL_INTENTS');

  const illegal = '{"name":"browser_teleport","arguments":{}}';
  const refused = normalizeToolMessage(illegal, { legal });
  assert.equal(refused.kind, 'unknown');
  assert.equal(refused.reason, 'NO_SUCH_CAPABILITY');
  const parsed = parseToolMessage(illegal, legal);
  assert.equal(parsed.kind, 'tool');
  assert.equal(parsed.normalized.ok, false);
  assert.equal(parsed.normalized.reason, 'NO_SUCH_CAPABILITY');
  assert.equal(parsed.normalized.proposed, 'browser_teleport');
});

test('familyForModel derives a preferred family from the model identity only', () => {
  assert.equal(familyForModel('gemma-4-E4B-it-Q4_K_M.gguf'), 'fenced-json');
  assert.equal(familyForModel('Qwen3.5-4B-Q4_K_M.gguf'), 'xml-tool-call');
  assert.equal(familyForModel('LFM3-Omni-2B-Q4_K_M.gguf'), 'xml-tool-call');
  assert.equal(familyForModel('some-other-model.gguf'), null);
  assert.equal(familyForModel(null), null);
});

test('the resident executes an OpenAI-style reply through the existing guards', async () => {
  const PROJECTION = { generated_at: '2026-12-24T00:00:00.000Z', sections: {}, text: 'PROJECTION' };
  const calls = [];
  let turn = 0;
  const chat = async () => {
    turn += 1;
    if (turn === 1) {
      return {
        available: true,
        engine: { model: { file_name: 'gemma-4-E4B-it-Q4_K_M.gguf' } },
        reply: '```tool_code\n{"name":"fs_read","arguments":{"path":"E:/notes.txt"}}\n```',
      };
    }
    return { available: true, reply: 'I read the notes and they are ready for review.' };
  };
  const out = await residentTurn('summarize what you know', {
    projection: PROJECTION,
    legalTools: [{ name: 'fs_read', class: 0 }],
    noRemember: true,
    history: [],
    turns: [],
    actor: 'test',
    maxTools: 2,
    record: () => ({ id: 'stub' }),
    pendingQueue: false,
    chat,
    invoke: async (name, args) => {
      calls.push({ name, args });
      return { ok: true, result: { text: 'notes body' } };
    },
  });
  assert.equal(calls.length, 1, 'the alternative shape must execute exactly once');
  assert.equal(calls[0].name, 'fs_read');
  assert.equal(calls[0].args.path, 'E:/notes.txt');
  assert.ok(out && typeof out.reply === 'string', 'the turn returns a reply envelope');
});
