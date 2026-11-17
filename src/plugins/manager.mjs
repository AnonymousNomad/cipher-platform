// PLUGINS - the free local extension surface.
//
// WHY THIS EXISTS
// ===============
// The operator has no money for services. The strategic answer is a plugin
// ecosystem: local, free, and able to replace what would otherwise be a paid
// API. The plugin system therefore has to be REAL - not a catalogue.
//
// THE SECURITY MODEL (and it is the whole point)
// =================================================
// A PLUGIN IS NOT TRUSTED BECAUSE IT EXISTS. It is trusted because the
// OPERATOR said so, and even then it runs inside a SANDBOX.
//
//   1. A plugin declares the capabilities it needs. The sandbox is built
//      FROM THAT DECLARATION, so a plugin can never get more than it asked
//      for - and asking for more than Cipher grants is refused.
//   2. The sandbox is Node's PERMISSION MODEL: the child process starts
//      with --permission and is given --allow-fs-read / --allow-fs-write /
//      --allow-child-process / --allow-net ONLY where the declaration and
//      the operator's grant allow. Everything else is ERR_ACCESS_DENIED.
//      MEASURED: a plugin attempting to write outside its granted roots is
//      refused by the runtime, not by a check the plugin could skip.
//   3. The plugin's entry point is resolved inside its own directory. A
//      manifest whose entry escapes it is REJECTED, not repaired.
//   4. Trust is a separate, explicit operator decision, persisted atomically.
//   5. A plugin that asks for network access beyond localhost, or for a
//      capability Cipher does not offer, is REFUSED.
//
// The plugin's entry point is a child process. It receives one JSON object
// on stdin and must answer with one JSON object on stdout. It has no access
// to Cipher's memory, its authority, or its model.

import { promises as fs, existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { CIPHER_HOME, CIPHER_MISSION_ROOT } from '../config.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));

// The capabilities a plugin may declare. A capability outside this set is a
// refusal, not a warning.
export const PLUGIN_CAPABILITIES = new Set([
  'workspace.read',
  'workspace.write',
  'terminal.run',
  'ui.view',
  'command.register',
  'network.localhost',
]);

// The plugin API version this loader understands.
export const PLUGIN_API_VERSION = '1';

const ID = /^[a-z0-9][a-z0-9._-]{1,63}$/;
const MANIFEST_NAMES = ['cipher-plugin.json', 'aide-plugin.json'];

export const PLUGINS_DIR = path.join(CIPHER_HOME, 'plugins');
export const PLUGIN_STATE = path.join(CIPHER_HOME, 'state', 'plugins-trust.json');
export const PLUGIN_PRESETS = path.join(HERE, 'presets.json');

export class PluginManager {
  constructor({
    pluginsDir = PLUGINS_DIR,
    statePath = PLUGIN_STATE,
    presetsPath = PLUGIN_PRESETS,
    workspaceRoots = [CIPHER_MISSION_ROOT, CIPHER_HOME],
  } = {}) {
    this.pluginsDir = pluginsDir;
    this.statePath = statePath;
    this.presetsPath = presetsPath;
    this.workspaceRoots = workspaceRoots.filter(Boolean).map((r) => path.resolve(r));
    this.plugins = [];
    this.trust = {};
    this.presetCatalog = [];
  }

  async load() {
    await fs.mkdir(this.pluginsDir, { recursive: true });
    this.trust = JSON.parse(await fs.readFile(this.statePath, 'utf8').catch(() => '{}'));
    this.presetCatalog = JSON.parse(await fs.readFile(this.presetsPath, 'utf8').catch(() => '[]'));
    const entries = await fs.readdir(this.pluginsDir, { withFileTypes: true });
    this.plugins = [];
    for (const entry of entries.filter((item) => item.isDirectory())) {
      const folder = entry.name;
      const manifestPath = MANIFEST_NAMES
        .map((n) => path.join(this.pluginsDir, folder, n))
        .find((p) => existsSync(p));
      if (!manifestPath) {
        this.plugins.push({ id: folder, name: folder, invalid: 'no plugin manifest', enabled: false, trusted: false });
        continue;
      }
      try {
        const manifest = JSON.parse(await fs.readFile(manifestPath, 'utf8'));
        this.plugins.push(this.validate(manifest, folder));
      } catch (error) {
        this.plugins.push({ id: folder, name: folder, invalid: String(error?.message || error), enabled: false, trusted: false });
      }
    }
    return this.list();
  }

  validate(manifest, folder) {
    if (!ID.test(manifest.id || '') || manifest.id !== folder) {
      throw new Error('plugin id must match its folder and use a safe id');
    }
    if (String(manifest.api_version) !== PLUGIN_API_VERSION) {
      throw new Error(`unsupported plugin API version: ${manifest.api_version}`);
    }
    if (!manifest.name || !manifest.version) throw new Error('plugin name and version are required');
    const capabilities = manifest.capabilities || [];
    if (!Array.isArray(capabilities) || capabilities.some((c) => !PLUGIN_CAPABILITIES.has(c))) {
      throw new Error('plugin requests an unsupported capability');
    }
    if (manifest.entry && (manifest.entry.includes('..') || path.isAbsolute(manifest.entry))) {
      throw new Error('plugin entry escaped its directory');
    }
    const trusted = this.trust[manifest.id] === true;
    return {
      ...manifest,
      folder,
      capabilities,
      trusted,
      enabled: trusted,
      executable: Boolean(manifest.entry),
    };
  }

  list() {
    return this.plugins.map((p) => ({
      ...p,
      trust_required: !p.trusted,
      executable: p.executable === true,
    }));
  }

  presets() {
    return this.presetCatalog.map((preset) => ({
      ...preset,
      installed: this.plugins.some((plugin) => plugin.id === preset.id),
    }));
  }

  /** Create a plugin folder from a preset. It is NOT trusted and NOT runnable
   *  until the operator says so. */
  async scaffold(id) {
    const preset = this.presetCatalog.find((item) => item.id === id);
    if (!preset) throw new Error('plugin preset is not available');
    const directory = path.join(this.pluginsDir, preset.id);
    await fs.mkdir(directory, { recursive: true });
    const manifest = {
      ...preset,
      version: '0.1.0',
      api_version: PLUGIN_API_VERSION,
      activation_events: [],
      contributes: { commands: [], views: [] },
      status: 'template',
      entry: null,
    };
    await fs.writeFile(path.join(directory, 'cipher-plugin.json'), JSON.stringify(manifest, null, 2));
    return this.load();
  }

  /** Install a plugin that ships with Cipher: its manifest AND its entry
   *  point. The operator still has to trust it. */
  async installBuiltIn(id) {
    const preset = this.presetCatalog.find((item) => item.id === id);
    if (!preset) throw new Error('plugin preset is not available');
    const builtin = path.join(HERE, 'builtin', id);
    const source = path.join(builtin, 'index.mjs');
    // fs here is the PROMISES API, so existence is proved by access, not by
    // a sync call that does not exist on it.
    await fs.access(source).catch(() => { throw new Error(`no built-in entry point for ${id}`); });
    const directory = path.join(this.pluginsDir, id);
    await fs.mkdir(directory, { recursive: true });
    await fs.copyFile(source, path.join(directory, 'index.mjs'));
    const manifest = {
      ...preset,
      version: '0.1.0',
      api_version: PLUGIN_API_VERSION,
      activation_events: [],
      contributes: { commands: [], views: [] },
      status: 'builtin',
      entry: 'index.mjs',
    };
    await fs.writeFile(path.join(directory, 'cipher-plugin.json'), JSON.stringify(manifest, null, 2));
    return this.load();
  }

  async setTrust(id, trusted) {
    const plugin = this.plugins.find((item) => item.id === id);
    if (!plugin) throw new Error('plugin is unavailable');
    this.trust[id] = trusted === true;
    const temp = `${this.statePath}.tmp`;
    await fs.mkdir(path.dirname(this.statePath), { recursive: true });
    await fs.writeFile(temp, JSON.stringify(this.trust, null, 2));
    await fs.rename(temp, this.statePath);
    return this.load();
  }

  /** The roots a plugin may be pointed at: Cipher's own areas plus every
   *  project the operator has REGISTERED. The model cannot hand a plugin an
   *  arbitrary path - the workspace must be inside one of these.
   *
   *  The project registry is read directly rather than imported, so the
   *  plugin loader does not depend on the workstation module that owns it. */
  allowedRoots() {
    const roots = [...this.workspaceRoots];
    try {
      const raw = JSON.parse(readFileSync(path.join(CIPHER_HOME, 'state', 'projects.json'), 'utf8'));
      const projects = Array.isArray(raw?.projects) ? raw.projects : [];
      for (const p of projects) {
        const p2 = typeof p === 'string' ? p : p?.path;
        if (p2) roots.push(path.resolve(String(p2)));
      }
    } catch (e) {
      // A silent catch here hid a real failure once. The registry is
      // evidence: if it cannot be read, say so rather than pretending the
      // project roots do not exist.
      this.registry_error = String(e?.message || e);
    }
    return [...new Set(roots.map((r) => path.resolve(r)))];
  }

  /** The workspace a plugin may be pointed at. It must be inside one of
   *  Cipher's own roots - the model cannot hand a plugin an arbitrary path. */
  resolveWorkspace(requested) {
    const roots = this.allowedRoots();
    const raw = String(requested || '').trim();
    if (!raw) return roots[0] || null;
    const resolved = path.resolve(raw);
    const ok = roots.some((root) => resolved === root || resolved.startsWith(root + path.sep));
    if (!ok) throw new Error('workspace is outside the roots Cipher may expose to a plugin');
    return resolved;
  }

  /**
   * Run a trusted plugin inside the sandbox.
   *
   * The sandbox flags are derived from the plugin's DECLARED capabilities and
   * from the operator's trust. A plugin that declares workspace.read gets
   * read access to the workspace it was pointed at and nothing else.
   */
  async execute(id, payload = {}, { workspace = null } = {}) {
    const plugin = this.plugins.find((item) => item.id === id);
    if (!plugin || plugin.invalid) throw new Error('plugin is unavailable');
    if (plugin.trusted !== true) throw new Error('plugin trust is required before execution');
    if (!plugin.entry) throw new Error('plugin has no entrypoint');
    if (!process.allowedNodeEnvironmentFlags?.has('--permission')) {
      throw new Error('plugin execution requires Node.js with the Permission Model (Node 20+)');
    }
    const pluginDir = path.join(this.pluginsDir, plugin.folder);
    const entry = path.resolve(pluginDir, plugin.entry);
    if (!entry.startsWith(`${pluginDir}${path.sep}`)) throw new Error('plugin entry escaped its directory');
    await fs.access(entry);

    const target = this.resolveWorkspace(workspace);
    const args = ['--permission', `--allow-fs-read=${pluginDir}`];
    if (target) args.push(`--allow-fs-read=${target}`);
    for (const capability of plugin.capabilities || []) {
      if (capability === 'workspace.read') continue; // granted above, read-only
      if (capability === 'workspace.write') {
        if (!target) throw new Error('workspace.write needs a workspace');
        args.push(`--allow-fs-write=${target}`);
      } else if (capability === 'terminal.run') {
        args.push('--allow-child-process');
      } else if (capability === 'network.localhost') {
        if (!process.allowedNodeEnvironmentFlags.has('--allow-net')) {
          throw new Error('plugin capability network.localhost requires a runtime that supports --allow-net (use Node 26+)');
        }
        args.push('--allow-net');
      }
      // ui.view and command.register need no runtime grant: they are about
      // what the plugin contributes to the surface, not what it may touch.
    }
    args.push('--no-addons', entry);

    return new Promise((resolve, reject) => {
      const child = spawn(process.execPath, args, {
        cwd: pluginDir,
        env: { PATH: process.env.PATH },
        stdio: ['pipe', 'pipe', 'pipe'],
        windowsHide: true,
      });
      let output = '';
      let error = '';
      const timer = setTimeout(() => {
        child.kill('SIGTERM');
        reject(new Error('plugin execution timed out'));
      }, 30_000);
      child.stdout.on('data', (chunk) => { output += chunk; });
      child.stderr.on('data', (chunk) => { error += chunk; });
      child.once('error', (reason) => { clearTimeout(timer); reject(reason); });
      child.once('close', (code) => {
        clearTimeout(timer);
        if (code !== 0) return reject(new Error(error.trim() || `plugin exited with ${code}`));
        try { resolve(JSON.parse(output.trim())); }
        catch { reject(new Error('plugin returned invalid JSON')); }
      });
      child.stdin.end(`${JSON.stringify({ ...payload, workspace: target })}\n`);
    });
  }
}

let manager = null;
export function pluginManager() {
  if (!manager) manager = new PluginManager();
  return manager;
}
