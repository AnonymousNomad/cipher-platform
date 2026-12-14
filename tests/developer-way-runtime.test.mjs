import test from 'node:test';
import assert from 'node:assert/strict';
import { residentTurn } from '../src/resident.mjs';
import { DEVELOPER_WAY_PROVENANCE } from '../src/doctrine/developer-way.mjs';

function scriptedChat(reply) {
  const calls = [];
  const chat = async (request) => {
    calls.push(request);
    return { available: true, reply, run_id: `developer-way-${calls.length}` };
  };
  chat.calls = calls;
  return chat;
}

const projection = {
  generated_at: '2026-11-01T00:00:00.000Z',
  sections: {},
  text: '### RUNTIME IDENTITY\n{"actor":"cipher"}\n### AUTHORITY / PERMISSIONS\n{"memory_is_not_authorization":true}',
};

test('the authoritative Developer\'s Way is part of the actual Resident decision prompt', async () => {
  const chat = scriptedChat('Hey, buddy. Good to see you.');
  const invokeCalls = [];
  const result = await residentTurn('Hey, buddy!', {
    chat,
    invoke: async (...args) => { invokeCalls.push(args); return { ok: true }; },
    projection,
    legalTools: [],
    turns: [],
    history: [],
    noRemember: true,
    record: () => ({ id: 'test-evidence' }),
    maxTokens: 128,
    timeoutMs: 5000,
  });

  const system = chat.calls[0]?.messages?.find((message) => message.role === 'system')?.content || '';
  assert.equal(result.reply, 'Hey, buddy. Good to see you.');
  assert.equal(invokeCalls.length, 0, 'ordinary companionship does not trigger a workstation action');
  assert.match(system, /THE DEVELOPER'S WAY — PRIMARY OPERATING DOCTRINE/);
  assert.match(system, /I speak only what I know, and I verify before I claim\./);
  assert.match(system, /DO NOT MENTALLY SIMULATE WHAT THE WORKSTATION CAN PROVE\./);
  assert.match(system, /MISSION → INSPECT → RESEARCH IF NEEDED → CHOOSE TOOL → ACT → MEASURE\/OBSERVE → DIAGNOSE → REPAIR → RETEST → VERIFY → RECORD/);
  assert.match(system, /all execution remains subject to the existing assignment, Authority, Resource Admission and verification gates/);
  assert.equal(DEVELOPER_WAY_PROVENANCE.length, 3);
  for (const item of DEVELOPER_WAY_PROVENANCE) {
    assert.match(item.sha256, /^[A-F0-9]{64}$/);
  }
});
