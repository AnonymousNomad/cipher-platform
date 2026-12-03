export const TEST_CAPABILITIES = Object.freeze([
  { name: 'fs_read', class: 0, desc: 'Read a file' },
  { name: 'fs_write', class: 1, desc: 'Write a file' },
  { name: 'delegate_create', class: 1, desc: 'Create a delegated mission' },
  { name: 'delegate_wait', class: 0, desc: 'Wait for a delegated mission' },
  { name: 'test_execute', class: 1, desc: 'Run project tests' },
]);

export function makeGoal(overrides = {}) {
  return {
    schema: 'cipher.goal/1',
    id: 'g_plan_fixture',
    objective: 'Create two evidence files',
    acceptance: ['file exists: first.txt', 'file exists: second.txt'],
    workspace: null,
    ...overrides,
  };
}

export function makeSteps() {
  return [
    {
      id: 'S1',
      objective: 'Write the first evidence file',
      depends_on: [],
      tools: [{ name: 'fs_write', authority_class: 0, args_summary: 'first file only' }],
      verify: ['file exists: first.txt'],
      risks: ['wrong workspace'],
      rollback: 'leave existing files untouched and record the failure',
    },
    {
      id: 'S2',
      objective: 'Read and verify the first evidence file',
      depends_on: ['S1'],
      tools: [{ name: 'fs_read', authority_class: 99, args_summary: 'first file only' }],
      verify: ['file contains: first.txt :: CIPHER_PLAN_S1'],
      risks: ['stale evidence'],
      rollback: 'no mutation; retain the read receipt',
    },
  ];
}
