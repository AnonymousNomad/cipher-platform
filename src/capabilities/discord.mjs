// DISCORD — read-only, allowlisted guild status for the Cipher Field Unit.
//
// WHAT THIS IS
//   A bounded, read-only inspection of ONE allowlisted Discord guild, reachable
//   from Cipher as a first-party capability and from deterministic owner
//   phrases in the router. It exists because the Cipher capability registry had
//   NO Discord surface at all: an operator asking for Discord state could only
//   get a model answer, and the model could only hallucinate one.
//
// WHAT THIS IS NOT
//   It is not a Discord admin shell. It cannot post, edit, delete, moderate,
//   invite, or grant roles. It reads exactly four resources and returns a
//   public-safe projection.
//
// CREDENTIAL HANDLING
//   The bot token is NEVER stored, copied, or logged by Cipher. Cipher reads
//   the bridge's own machine-scoped DPAPI vault through the bridge's own
//   `scripts/read-token.ps1`, so the encryption, the entropy and the private
//   ACL stay owned by the bridge. The plaintext exists only in this process's
//   memory for the duration of one request and is cleared afterwards.
//
// ALLOWLIST
//   The guild is never taken from the caller. It comes from the bridge's
//   config.json (`allowed_guild_id`). A caller may ask about a DIFFERENT guild
//   only to be refused: the answer is NOT_AUTHORIZED / GUILD_NOT_ALLOWLISTED.
//
// OUTPUT SAFETY
//   Public guild settings and approved channel metadata only. No member list,
//   no member personal data, no owner identity, no owner-workbench text, no
//   credentials. Channel topics are public channel metadata and are included
//   because the operator asked about channel-topic presence; they are bounded
//   in length.

import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

const DEFAULT_BRIDGE_ROOT = process.env.CIPHER_DISCORD_BRIDGE_ROOT || 'C:\\NomadicLabs\\CipherDiscordBridge';
const API_BASE = 'https://discord.com/api/v10';
const REQUEST_TIMEOUT_MS = 12000;
const TOKEN_TIMEOUT_MS = 20000;
const TOPIC_LIMIT = 160;
const DESCRIPTION_LIMIT = 200;

// Discord permission bits (discord.js PermissionsBitField.Flags).
const PERM = {
  administrator: 1n << 3n,
  manage_guild: 1n << 5n,
  manage_channels: 1n << 4n,
  manage_messages: 1n << 13n,
  view_channel: 1n << 10n,
  send_messages: 1n << 11n,
};

// Channels that are the OPERATOR's private surface, not community metadata.
// The guild object still contains them, and the community audit cares about
// the PUBLIC channels. The operator's own workbench channel is excluded from
// the projection entirely — its name and its id are not reported.
const PRIVATE_CHANNEL_NAMES = new Set(['owner-workbench']);

function deny(error, detail, extra = {}) {
  return { ok: false, error, detail, capability: 'discord_guild_status', ...extra };
}

function clip(value, limit) {
  const text = String(value ?? '').replace(/\s+/g, ' ').trim();
  if (!text) return '';
  return text.length > limit ? text.slice(0, limit - 1) + '…' : text;
}

function permissionFlags(raw) {
  let bits = 0n;
  try { bits = BigInt(String(raw ?? '0')); } catch { bits = 0n; }
  const flags = {};
  for (const [name, bit] of Object.entries(PERM)) flags[name] = (bits & bit) === bit;
  return flags;
}

/**
 * Role permission map, keyed by role ID.
 *
 * MEASURED (live, 2026-11-16): Discord's guild object returns `roles` as an
 * ARRAY of role objects, not an id-keyed map. A lookup by the member's role id
 * against the array therefore finds nothing and every permission reads false.
 * Both shapes are accepted; the role's own `id` is the key.
 */
function rolePermissionMap(guild) {
  const map = new Map();
  const roles = guild?.roles;
  if (Array.isArray(roles)) {
    for (const role of roles) {
      if (role && role.id != null) map.set(String(role.id), String(role.permissions ?? '0'));
    }
  } else if (roles && typeof roles === 'object') {
    for (const [id, role] of Object.entries(roles)) {
      map.set(String(role?.id ?? id), String(role?.permissions ?? '0'));
    }
  }
  return map;
}

/**
 * Guild-wide (role-derived) permissions of the bot.
 */
function effectivePermissions(member, guild) {
  let bits = 0n;
  try { bits |= BigInt(String(member?.permissions ?? '0')); } catch { /* keep 0 */ }
  const rolePerms = rolePermissionMap(guild);
  for (const roleId of Array.isArray(member?.roles) ? member.roles : []) {
    const perm = rolePerms.get(String(roleId));
    if (perm == null) continue;
    try { bits |= BigInt(perm); } catch { /* keep */ }
  }
  const flags = permissionFlags(bits.toString());
  if (flags.administrator) {
    for (const name of Object.keys(PERM)) flags[name] = true;
  }
  return flags;
}

/**
 * Effective permissions of the BOT inside ONE channel.
 *
 * MEASURED (live, 2026-11-16): the guild-wide role permissions reported every
 * flag as false, yet the bridge's own server manager writes channel topics and
 * pins. That is Discord's permission model: a role can be denied a guild-wide
 * right and still hold it through a per-channel override. The only truthful
 * answer for "may the bot act HERE" is the channel-override resolution.
 *
 * Resolution order (Discord's own model): base member integer, OR the
 * permissions of every role the member holds, then apply every override that
 * applies to this member — @everyone, the member's roles, then the member
 * themselves — as (bits & ~deny) | allow. An administrator flag implies the
 * rest.
 */
function channelPermissions(channel, member, guild, guildId, memberId) {
  let bits = 0n;
  try { bits |= BigInt(String(member?.permissions ?? '0')); } catch { /* keep */ }
  const rolePerms = rolePermissionMap(guild);
  const roleIds = new Set((Array.isArray(member?.roles) ? member.roles : []).map(String));
  for (const roleId of roleIds) {
    const perm = rolePerms.get(roleId);
    if (perm == null) continue;
    try { bits |= BigInt(perm); } catch { /* keep */ }
  }
  const overwrites = Array.isArray(channel?.permission_overwrites) ? channel.permission_overwrites : [];
  const everyone = String(guildId);
  for (const ow of overwrites) {
    const id = String(ow?.id ?? '');
    const type = Number(ow?.type ?? 0);
    const applies = (type === 0 && (id === everyone || roleIds.has(id)))
      || (type === 1 && id === String(memberId ?? ''));
    if (!applies) continue;
    let allow = 0n;
    let deny = 0n;
    try { allow = BigInt(String(ow?.allow ?? '0')); } catch { allow = 0n; }
    try { deny = BigInt(String(ow?.deny ?? '0')); } catch { deny = 0n; }
    bits = (bits & ~deny) | allow;
  }
  const flags = permissionFlags(bits.toString());
  if (flags.administrator) {
    for (const name of Object.keys(PERM)) flags[name] = true;
  }
  return flags;
}

/**
 * The live dependencies are injectable so the contract can be proven without
 * a network or a credential, and so the LIVE path is the same code path.
 */
export function createDiscordStatus({
  bridgeRoot = DEFAULT_BRIDGE_ROOT,
  fetchImpl = globalThis.fetch,
  readToken = defaultReadToken,
  now = () => new Date().toISOString(),
} = {}) {
  function bridgeConfig() {
    const file = path.join(bridgeRoot, 'config.json');
    if (!fs.existsSync(file)) return null;
    let cfg;
    try { cfg = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; }
    const guildId = String(cfg?.allowed_guild_id ?? '');
    const appId = String(cfg?.discord_app_id ?? '');
    if (!/^[0-9]{17,21}$/.test(guildId) || !/^[0-9]{17,21}$/.test(appId)) return null;
    return { guildId, appId, allowedChannelId: String(cfg?.allowed_channel_id ?? ''), operatorUserId: String(cfg?.operator_user_id ?? '') };
  }

  async function apiGet(token, pathname) {
    let response;
    try {
      response = await fetchImpl(`${API_BASE}${pathname}`, {
        method: 'GET',
        headers: { Authorization: `Bot ${token}`, Accept: 'application/json' },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (err) {
      throw Object.assign(new Error(`DISCORD_UNREACHABLE: ${String(err?.message || err).slice(0, 120)}`), { code: 'DISCORD_UNREACHABLE' });
    }
    if (!response.ok) {
      const status = Number(response.status || 0);
      const code = status === 401 || status === 403
        ? 'NOT_AUTHORIZED'
        : status === 404 ? 'CAPABILITY_MISSING' : 'DISCORD_READ_FAILED';
      throw Object.assign(new Error(`DISCORD_HTTP_${status}`), { code, status });
    }
    try { return await response.json(); } catch {
      throw Object.assign(new Error('DISCORD_BAD_PAYLOAD'), { code: 'DISCORD_READ_FAILED' });
    }
  }

  /**
   * @param {{ guild_id?: string }} args
   */
  async function guildStatus(args = {}) {
    const requested = String(args?.guild_id ?? '').trim();
    if (requested && !/^[0-9]{17,21}$/.test(requested)) {
      return deny('NOT_AUTHORIZED', 'GUILD_ID_NOT_A_SNOWFLAKE');
    }

    const cfg = bridgeConfig();
    if (!cfg) return deny('CAPABILITY_MISSING', 'DISCORD_BRIDGE_CONFIG_UNAVAILABLE');

    if (requested && requested !== cfg.guildId) {
      return deny('NOT_AUTHORIZED', 'GUILD_NOT_ALLOWLISTED', { allowed_guild_id: cfg.guildId });
    }
    const guildId = String(cfg.guildId);
    const allowedChannelId = String(cfg.allowedChannelId || '');

    let token;
    try {
      token = await readToken(bridgeRoot);
    } catch (err) {
      return deny('CAPABILITY_MISSING', 'DISCORD_CREDENTIAL_UNAVAILABLE', { cause: String(err?.message || err).slice(0, 120) });
    }
    if (!/^[A-Za-z0-9_.-]{35,}$/.test(String(token || ''))) {
      return deny('CAPABILITY_MISSING', 'DISCORD_CREDENTIAL_INVALID');
    }

    let me;
    let guild;
    let channels;
    let member;
    try {
      me = await apiGet(token, '/users/@me');
      guild = await apiGet(token, `/guilds/${guildId}`);
      channels = await apiGet(token, `/guilds/${guildId}/channels`);
      member = await apiGet(token, `/guilds/${guildId}/members/${cfg.appId}`);
    } catch (err) {
      const code = err?.code === 'NOT_AUTHORIZED' ? 'NOT_AUTHORIZED'
        : err?.code === 'CAPABILITY_MISSING' ? 'CAPABILITY_MISSING'
          : 'DISCORD_READ_FAILED';
      return deny(code, String(err?.message || err).slice(0, 140));
    } finally {
      // Best-effort plaintext hygiene.
      if (typeof token === 'string') token = '';
    }

    if (String(me?.id ?? '') !== cfg.appId) {
      return deny('NOT_AUTHORIZED', 'BOT_IDENTITY_MISMATCH', { expected_app_id: cfg.appId, observed_app_id: String(me?.id ?? '') });
    }

    const channelRows = (Array.isArray(channels) ? channels : [])
      .filter((c) => c && typeof c.id === 'string')
      .filter((c) => !PRIVATE_CHANNEL_NAMES.has(String(c.name || '').toLowerCase()))
      .map((c) => {
        const topic = clip(c.topic, TOPIC_LIMIT);
        return {
          id: c.id,
          name: clip(c.name, 80),
          type: typeof c.type === 'number' ? c.type : null,
          topic_present: Boolean(topic),
          topic,
        };
      })
      .sort((a, b) => String(a.name).localeCompare(String(b.name)));

    const visibleChannels = (Array.isArray(channels) ? channels : []).filter((c) => c && typeof c.id === 'string');
    const excludedChannels = visibleChannels.length - channelRows.length;
    const allowedChannel = allowedChannelId
      ? visibleChannels.find((c) => String(c.id) === allowedChannelId) ?? null
      : null;

    return {
      ok: true,
      capability: 'discord_guild_status',
      observed_at: now(),
      source: 'discord_api_v10_read_only',
      guild: {
        id: String(guild?.id ?? guildId),
        name: clip(guild?.name, 120),
        // Discord only reports a member count with the GUILD_MEMBERS intent.
        // The bridge does not request it, so "not reported" is the truthful
        // answer — never a fabricated zero.
        member_count: Number.isFinite(guild?.approximate_member_count)
          ? guild.approximate_member_count
          : (Number.isFinite(guild?.member_count) ? guild.member_count : null),
        member_count_reported: Number.isFinite(guild?.approximate_member_count) || Number.isFinite(guild?.member_count),
        description: clip(guild?.description, DESCRIPTION_LIMIT),
        icon_present: Boolean(guild?.icon),
      },
      channels: channelRows,
      channel_count: channelRows.length,
      channels_with_topics: channelRows.filter((c) => c.topic_present).length,
      private_channels_excluded: excludedChannels,
      bot: {
        id: String(me?.id ?? ''),
        username: clip(me?.username, 80),
        // Guild-wide (role-derived) rights.
        permissions: effectivePermissions(member, guild),
        // Rights in the ONE channel the bridge is allowed to act in — this is
        // the actionable set, because Discord grants and denies per channel.
        allowlisted_channel: allowedChannel
          ? {
            id: allowedChannel.id,
            name: clip(allowedChannel.name, 80),
            permissions: channelPermissions(allowedChannel, member, guild, guildId, cfg.appId),
          }
          : null,
      },
    };
  }

  return { guildStatus };
}

/**
 * Read the bridge's machine-scoped DPAPI vault through the bridge's own script.
 * The plaintext is returned once and never persisted by Cipher.
 */
async function defaultReadToken(bridgeRoot) {
  const script = path.join(bridgeRoot, 'scripts', 'read-token.ps1');
  if (!fs.existsSync(script)) throw new Error('ENCRYPTED_TOKEN_MISSING');
  const { stdout } = await execFileAsync(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', script],
    { encoding: 'utf8', timeout: TOKEN_TIMEOUT_MS, maxBuffer: 8192, windowsHide: true },
  );
  return String(stdout || '').trim();
}

const _default = createDiscordStatus();

export function guildStatus(args = {}) {
  return _default.guildStatus(args);
}
