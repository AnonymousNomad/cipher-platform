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
//      with --permission (Node.js 22.5 or newer; the flag is checked at
//      runtime) and is given --allow-fs-read / --allow-fs-write /
//      --allow-child-process ONLY where the declaration and the operator's
//      grant allow. Everything else is ERR_ACCESS_DENIED.
//      MEASURED: a plugin attempting to write outside its granted roots is
//      refused by the runtime, not by a check the plugin could skip.
//   3. The plugin's entry point is resolved inside its own directory. A
//      manifest whose entry escapes it is REJECTED, not repaired.
//   4. Trust is a separate, explicit operator decision, persisted atomically.
//   5. There is NO network/egress capability and NO credential capability,
//      by design. Node's --allow-net (Node 26+) is all-or-nothing and cannot
//      be restricted to loopback, so "network.localhost" is NOT offered: a
//      manifest that asks for it, or for any capability Cipher does not
//      offer, is REFUSED by name. The child is handed only PATH in its
//      environment: no Cipher home, settings or credentials.
//
// The plugin's entry point is a child process. It receives one JSON object
// on stdin and must answer with one JSON object on stdout. It has no access
// to Cipher's memory, its authority, or its model.

import { promises as fs, existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { CIPHER_HOME, CIPHER_MISSION_ROOT } from '../config.mjs';
import { resolveWithinRegisteredRoots } from '../containment.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));

// The capabilities a plugin may declare. A capability outside this set is a
// refusal, not a warning. There is deliberately NO network capability:
// Node's --allow-net is not host-scoped, so "network.localhost" could not be
// enforced honestly and is not offered.
export const PLUGIN_CAPABILITIES = new Set([
  'workspace.read',
  'workspace.write',
  'terminal.run',
  'ui.view',
  'command.register',
]);

// The plugin API version this loader understands.
export const PLUGIN_API_VERSION = '1';

// The sandbox's Node floor: --permission exists from Node.js 22.5; execute()
// checks the running binary for the flag rather than trusting the version.
export const PLUGIN_NODE_FLOOR = '22.5';

// Stated beside the plugin list (README, /api/plugins, /plugins) so the
// absence of network/egress and credentials is a contract, not an omission.
export const PLUGIN_CAPABILITY_POLICY = 'Plugins have no network or egress capability and no credential capability by design. A plugin may declare only workspace.read, workspace.write, terminal.run, ui.view and command.register; trust is an explicit operator decision and the child runs under Node\'s --permission model with only the flags its declaration needs and only PATH in its environment.';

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
    if (!Array.isArray(capabilities)) throw new Error('plugin capabilities must be an array');
    const unsupported = capabilities.find((c) => !PLUGIN_CAPABILITIES.has(c));
    if (unsupported !== undefined) {
      throw new Error('plugin requests an unsupported capability: ' + unsupported + ' (plugins have no network, egress or credential capability)');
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
    // The shared policy decides containment, so a junction inside a root can no
    // longer widen a plugin's workspace.
    return resolveWithinRegisteredRoots(roots, raw);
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
      throw new Error('plugin execution requires Node.js ' + PLUGIN_NODE_FLOOR + '+ with the Permission Model (--permission)');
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
      }
      // ui.view and command.register need no runtime grant: they are about
      // what the plugin contributes to the surface, not what it may touch.
      // There is deliberately no network branch: network.localhost is not a
      // capability (see PLUGIN_CAPABILITY_POLICY).
    }
    args.push('--no-addons', entry);

    return new Promise((resolve, reject) => {
      const child = spawn(process.execPath, args, {
        cwd: pluginDir,
        // ONLY PATH: no Cipher home, settings, API keys or other credentials.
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
