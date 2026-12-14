import path from 'node:path';
import crypto from 'node:crypto';
import { homePath } from './home.mjs';
import { readJson, writeJsonAtomic } from './store.mjs';

// Task ledger: what the operator needs to do, what Cipher is doing, what is
// waiting on someone else, deadlines and follow-ups.
const FILE = () => homePath('tasks', 'tasks.json');

export function loadTasks() {
  const t = readJson(FILE(), null);
  return Array.isArray(t) ? t : [];
}

function save(tasks) {
  writeJsonAtomic(FILE(), tasks);
  return tasks;
}

export function addTask({ text, owner = 'operator', due = null, kind = 'todo', notes = null } = {}) {
  if (!text) throw new Error('task text required');
  const tasks = loadTasks();
  const task = {
    id: crypto.randomUUID(),
    text: String(text),
    owner, // operator | cipher | waiting
    kind, // todo | followup | reminder | promise
    due,
    notes,
    status: 'open',
    created: new Date().toISOString(),
  };
  tasks.push(task);
  save(tasks);
  return task;
}

export function updateTask(id, patch = {}) {
  const tasks = loadTasks();
  const task = tasks.find((t) => t.id === id);
  if (!task) return null;
  Object.assign(task, patch, { updated: new Date().toISOString() });
  save(tasks);
  return task;
}

export function openTasks() {
  return loadTasks().filter((t) => t.status === 'open');
}
