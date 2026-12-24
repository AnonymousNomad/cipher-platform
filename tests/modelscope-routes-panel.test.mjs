import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { bindPrincipal, HttpError } from '../src/http-access.mjs';
import {
  MODELSCOPE_ROUTES, matchModelScopeRoute, modelscopeRouteHandlers, modelscopeRouteInternals,
} from '../src/modelscope/routes.mjs';
import { COMMANDS, commandByName, runCommand, parseInput } from '../src/tui/commands.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');

function operatorReq(extra = {}) {
  const req = { method: 'GET', headers: {}, ...extra };
  bindPrincipal(req, { role: 'operator', subject: 'operator', via: 'native-bearer', session: null });
  return req;
}
const qOf = (o) => new URLSearchParams(o);

test('the route table is method-exact and every route is operator-only with a handler', () => {
  assert.deepEqual(MODELSCOPE_ROUTES.map((r) => r.id).sort(), ['modelscope-install', 'modelscope-model', 'modelscope-search']);
  for (const route of MODELSCOPE_ROUTES) {
    assert.equal(typeof modelscopeRouteHandlers[route.id], 'function');
    assert.equal(route.auth, 'OPERATOR');
    assert.equal(matchModelScopeRoute(route.path, route.method).id, route.id);
    assert.equal(matchModelScopeRoute(route.path, route.method === 'GET' ? 'POST' : 'GET'), null);
  }
  assert.equal(matchModelScopeRoute('/api/modelscope/search', 'GET').id, 'modelscope-search');
  assert.equal(matchModelScopeRoute('/api/modelscope/model', 'GET').id, 'modelscope-model');
  assert.equal(matchModelScopeRoute('/api/modelscope/install', 'POST').id, 'modelscope-install');
});

test('every route refuses an unauthenticated request with OPERATOR_REQUIRED', async () => {
  const req = { method: 'GET', headers: {} };
  for (const id of ['modelscope-search', 'modelscope-model', 'modelscope-install']) {
    await assert.rejects(
      () => modelscopeRouteHandlers[id]({ req, q: qOf({}), body: {} }),
      (error) => error instanceof HttpError && error.status === 403 && error.code === 'OPERATOR_REQUIRED',
      id + ' must require the operator principal'
    );
  }
});

test('search handler returns normalised models with one-line verdicts and marks one recommendation', async () => {
  const original = modelscopeRouteInternals.createClient;
  modelscopeRouteInternals.createClient = () => ({
    search: async ({ query }) => {
      assert.equal(query, 'Qwen');
      return {
        ok: true,
        total_count: 2,
        page_number: 1,
        page_size: 20,
        models: [
          { id: 'a/One', owner: 'a', repo: 'One', downloads: 500, likes: 5, license: 'apache-2.0', tasks: ['text-generation'], tags: ['model_type:qwen2'], model_type: 'qwen2', private: false, gated: false },
          { id: 'b/Two', owner: 'b', repo: 'Two', downloads: 900, likes: 9, license: 'apache-2.0', tasks: ['text-generation'], tags: ['model_type:qwen3'], model_type: 'qwen3', private: false, gated: false },
        ],
      };
    },
  });
  try {
    const r = await modelscopeRouteHandlers['modelscope-search']({ req: operatorReq(), q: qOf({ q: 'Qwen' }) });
    assert.equal(r.ok, true);
    assert.equal(r.models.length, 2);
    const one = r.models.find((m) => m.id === 'a/One');
    const two = r.models.find((m) => m.id === 'b/Two');
    assert.equal(one.verdict, 'FITS');
    assert.equal(two.verdict, 'ARCHITECTURE NOT ADMITTED');
    assert.equal(one.recommended, true);
    assert.equal(two.recommended, false);
    assert.equal(r.recommended_id, 'a/One');
  } finally {
    modelscopeRouteInternals.createClient = original;
  }
});

test('model handler returns quants with verdict lines and refuses a truncated listing honestly', async () => {
  const original = modelscopeRouteInternals.createClient;
  modelscopeRouteInternals.createClient = () => ({
    model: async ({ owner, repo }) => {
      assert.equal(owner, 'a');
      assert.equal(repo, 'One');
      return { ok: true, model: { id: 'a/One', owner: 'a', repo: 'One', license: 'apache-2.0', visibility: 'public', private: false, gated: false, model_type: 'qwen2', tasks: ['text-generation'], downloads: 5, likes: 1, tags: [] } };
    },
    files: async () => ({
      ok: true,
      count: 2,
      truncated: false,
      complete: true,
      files: [
        { path: 'Q4/One-Q4_K_M.gguf', name: 'One-Q4_K_M.gguf', type: 'blob', size: 1024, sha256: 'a'.repeat(64), is_lfs: true },
      ],
    }),
  });
  try {
    const r = await modelscopeRouteHandlers['modelscope-model']({ req: operatorReq(), q: qOf({ owner: 'a', repo: 'One' }) });
    assert.equal(r.ok, true);
    assert.equal(r.model.id, 'a/One');
    assert.equal(r.listing.truncated, false);
    assert.equal(r.quants.length, 1);
    assert.equal(r.quants[0].key, 'One-Q4_K_M');
    assert.equal(r.quants[0].verdict, 'FITS');
    assert.equal(r.quants[0].provisional, true);
    assert.match(r.quants[0].verdict_line, /^FITS/);
  } finally {
    modelscopeRouteInternals.createClient = original;
  }
});

test('install handler validates the request and delegates once to the installer', async () => {
  const original = modelscopeRouteInternals.installModel;
  const seen = [];
  modelscopeRouteInternals.installModel = async (args) => {
    seen.push(args);
    return {
      ok: true,
      installed: { id: 'modelscope-a-One-One-Q4_K_M', directory: 'E:\\models\\a-One-One-Q4_K_M', certification: 'UNCERTIFIED', servable: false },
      certification: 'UNCERTIFIED',
      servable: false,
    };
  };
  try {
    const missing = await modelscopeRouteHandlers['modelscope-install']({ req: operatorReq({ method: 'POST' }), q: qOf({}), body: { owner: 'a', repo: 'One' } });
    assert.equal(missing.ok, false);
    assert.equal(missing.error, 'INSTALL_ARGUMENTS_REQUIRED');
    assert.equal(seen.length, 0);
    const r = await modelscopeRouteHandlers['modelscope-install']({ req: operatorReq({ method: 'POST' }), q: qOf({}), body: { owner: 'a', repo: 'One', quant: 'One-Q4_K_M', drive: 'E' } });
    assert.equal(r.ok, true);
    assert.equal(r.certification, 'UNCERTIFIED');
    assert.equal(r.servable, false);
    assert.equal(seen.length, 1);
    assert.equal(seen[0].owner, 'a');
    assert.equal(seen[0].repo, 'One');
    assert.equal(seen[0].quant, 'One-Q4_K_M');
    assert.equal(seen[0].drive, 'E');
  } finally {
    modelscopeRouteInternals.installModel = original;
  }
});

test('/modelscope is a registered TUI command with search, show and install subcommands over daemon routes', async () => {
  assert.ok(COMMANDS.some((c) => c.name === 'modelscope'));
  assert.equal(commandByName('modelscope').name, 'modelscope');
  assert.equal(parseInput('/modelscope Qwen3').type, 'command');
  assert.equal(parseInput('/modelscope Qwen3').name, 'modelscope');
  const calls = [];
  const client = {
    async get(p) {
      calls.push({ method: 'GET', path: p });
      if (p.startsWith('/api/modelscope/search')) {
        return { ok: true, status: 200, data: { ok: true, models: [{ id: 'a/One', verdict: 'FITS', verdict_line: 'FITS — 1.0 GiB / 15.0 GiB', downloads: 5, recommended: true }], recommended_id: 'a/One' } };
      }
      if (p.startsWith('/api/modelscope/model')) {
        return { ok: true, status: 200, data: { ok: true, model: { id: 'a/One', license: 'apache-2.0', downloads: 5, model_type: 'qwen2' }, listing: { truncated: false, count: 1 }, quants: [{ key: 'One-Q4_K_M', total_bytes: 1024, verdict: 'FITS', verdict_line: 'FITS — 1024 B', provisional: true }] } };
      }
      return { ok: false, status: 404, error: 'NOT_FOUND', data: null };
    },
    async post(p, body) {
      calls.push({ method: 'POST', path: p, body });
      return { ok: true, status: 200, data: { ok: true, installed: { id: 'modelscope-a-One-One-Q4_K_M', directory: 'E:\\models\\a-One-One-Q4_K_M', servable: false } } };
    },
  };
  const format = { mode: 'none', width: 100 };
  const search = await runCommand(parseInput('/modelscope Qwen3'), { client, ...format });
  assert.match(search.lines.join('\n'), /a\/One/);
  assert.match(search.lines.join('\n'), /FITS/);
  const show = await runCommand(parseInput('/modelscope show a/One'), { client, ...format });
  assert.match(show.lines.join('\n'), /One-Q4_K_M/);
  const install = await runCommand(parseInput('/modelscope install a/One One-Q4_K_M E'), { client, ...format });
  assert.match(install.lines.join('\n'), /UNCERTIFIED/);
  const postCall = calls.find((c) => c.method === 'POST');
  assert.equal(postCall.path, '/api/modelscope/install');
  assert.deepEqual(postCall.body, { owner: 'a', repo: 'One', quant: 'One-Q4_K_M', drive: 'E' });
  const bad = await runCommand(parseInput('/modelscope install a/One'), { client, ...format });
  assert.match(bad.lines.join('\n'), /usage/i);
});

test('the desktop panel module exists with pure helpers and settings.html mounts its markup and script', async () => {
  const panel = await import('../src/ui/desktop/modelscope-panel.js');
  assert.equal(typeof panel.createModelScopePanel, 'function');
  assert.equal(typeof panel.verdictClass, 'function');
  assert.equal(panel.verdictClass('FITS'), 'ok');
  assert.equal(panel.verdictClass('GATED'), 'bad');
  // RETARGETED 2026-12-24 (operator: "we're trying to cram too much stuff into
  // one user interface"): ModelScope left the main face for Settings, so the
  // panel markup and its script are mounted by settings.html.
  const html = fs.readFileSync(path.join(ROOT, 'src', 'ui', 'desktop', 'settings.html'), 'utf8');
  assert.match(html, /id="modelscope-panel"/);
  assert.match(html, /src="\/desktop\/modelscope-panel\.js"/);
  assert.match(html, /id="ms-query"/);
  assert.match(html, /id="ms-install"/);
});
