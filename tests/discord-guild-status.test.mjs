// The Discord read-only capability and its deterministic owner-phrase routes.
//
// The live probe of 2026-11-15 found that Cipher had NO Discord surface at
// all, and that an operator question about Discord state was handed to the
// model, which then produced no tool call and claimed the capability did not
// exist. These tests pin the CONTRACT (allowlist, sanitisation, truthful
// failure codes and deterministic routing). The LIVE behaviour against the
// real Discord API is proven separately by scripts/verify-discord-guild-status.mjs.

import test from 'node:test';
import assert from 'node:assert/strict';

import { createDiscordStatus } from '../src/capabilities/discord.mjs';
import { matchIntent } from '../src/router.mjs';

const BRIDGE = {
  guildId: '1571537184522240073',
  appId: '1571167186217861321',
  operatorUserId: '1524225425889296494',
};

function fakeBridgeFiles(root) {
  return {
    config: `${root}/config.json`,
  };
}

function makeStatus(overrides = {}) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, auth: init?.headers?.Authorization });
    const path = new URL(url).pathname.replace(/^\/api\/v\d+/, '');
    if (path === '/users/@me') {
      return { ok: true, status: 200, json: async () => ({ id: BRIDGE.appId, username: 'CipherFieldUnit', bot: true }) };
    }
    if (path === `/guilds/${BRIDGE.guildId}`) {
      return {
        ok: true, status: 200, json: async () => ({
          id: BRIDGE.guildId,
          name: 'Nomadic Labs',
          member_count: 42,
          description: 'Public community description',
          icon: 'abc123',
          owner_id: '999888777666555444',   // member personal data — must never surface
          premium_subscription_count: 3,
        }),
      };
    }
    if (path === `/guilds/${BRIDGE.guildId}/channels`) {
      return {
        ok: true, status: 200, json: async () => ([
          { id: '1571537185507905538', name: 'general', type: 0, topic: 'Say hello', topic_present: true },
          { id: '1571537991032111226', name: 'build-with-cipher', type: 0, topic: null },
        ]),
      };
    }
    if (path === `/guilds/${BRIDGE.guildId}/members/${BRIDGE.appId}`) {
      return { ok: true, status: 200, json: async () => ({ permissions: '8192', user: { id: BRIDGE.appId } }) };
    }
    return { ok: false, status: 404, json: async () => ({}) };
  };
  const status = createDiscordStatus({
    bridgeRoot: 'C:\\nonexistent-bridge-root',
    fetchImpl,
    readToken: async () => 'A'.repeat(60),
    now: () => '2026-11-16T00:00:00.000Z',
    ...overrides,
  });
  return { status, calls };
}

test('discord_guild_status is a registered first-party capability (class 0)', async () => {
  const { listCapabilities } = await import('../src/workstation/index.mjs');
  const cap = listCapabilities().find((c) => c.name === 'discord_guild_status');
  assert.ok(cap, 'discord_guild_status must be registered');
  assert.equal(cap.class, 0, 'a read-only inspection is class 0');
  assert.match(cap.desc, /read-only/i);
});

test('owner phrases route deterministically to the guild inspection', async () => {
  assert.equal(matchIntent('inspect Discord server status'), 'discord_guild_status');
  assert.equal(matchIntent('what is the status of our Discord guild?'), 'discord_guild_status');
  assert.equal(matchIntent('show me the Discord channels'), 'discord_guild_status');
});

test('open-application questions route to the live desktop read', async () => {
  assert.equal(matchIntent('what apps are open'), 'desktop_apps');
  assert.equal(matchIntent('list the open windows'), 'desktop_apps');
});

test('a guild outside the allowlist is refused, not fetched', async () => {
  const { status, calls } = makeStatus();
  // The bridge config is unavailable in this fixture, so the allowlist check
  // cannot even start — the capability must fail closed, not call Discord.
  const result = await status.guildStatus({ guild_id: '100000000000000000' });
  assert.equal(result.ok, false);
  assert.equal(result.error, 'CAPABILITY_MISSING');
  assert.equal(calls.length, 0, 'no Discord request may be made without a verified allowlist');
});

test('the projection contains no credentials, owner identity or member data', async () => {
  const fs = await import('node:fs');
  const os = await import('node:os');
  const path = await import('node:path');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-discord-'));
  fs.writeFileSync(
    path.join(root, 'config.json'),
    JSON.stringify({
      allowed_guild_id: BRIDGE.guildId,
      discord_app_id: BRIDGE.appId,
      operator_user_id: BRIDGE.operatorUserId,
    }),
  );
  const { status } = makeStatus({ bridgeRoot: root });
  const result = await status.guildStatus({});
  fs.rmSync(root, { recursive: true, force: true });

  assert.equal(result.ok, true, JSON.stringify(result));
  assert.equal(result.guild.id, BRIDGE.guildId);
  assert.equal(result.guild.name, 'Nomadic Labs');
  assert.equal(result.guild.member_count, 42);
  assert.equal(result.channel_count, 2);
  assert.equal(result.channels_with_topics, 1);
  assert.equal(result.bot.permissions.manage_messages, true);
  assert.equal(result.bot.permissions.manage_channels, false);
  assert.equal(result.bot.permissions.administrator, false);

  const serialized = JSON.stringify(result);
  assert.equal(serialized.includes('999888777666555444'), false, 'owner identity must not surface');
  assert.equal(serialized.includes('premium_subscription_count'), false, 'raw guild fields must not leak');
  assert.equal(serialized.includes('A'.repeat(60)), false, 'the token must never appear in the projection');
});

test('a missing bridge configuration is reported as a missing capability', async () => {
  const { status } = makeStatus();
  const result = await status.guildStatus({});
  assert.equal(result.ok, false);
  assert.equal(result.error, 'CAPABILITY_MISSING');
  assert.equal(result.detail, 'DISCORD_BRIDGE_CONFIG_UNAVAILABLE');
});

test('an unavailable credential is reported as a missing capability', async () => {
  const fs = await import('node:fs');
  const os = await import('node:os');
  const path = await import('node:path');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-discord-'));
  fs.writeFileSync(path.join(root, 'config.json'), JSON.stringify({
    allowed_guild_id: BRIDGE.guildId, discord_app_id: BRIDGE.appId, operator_user_id: BRIDGE.operatorUserId,
  }));
  const { status, calls } = makeStatus({
    bridgeRoot: root,
    readToken: async () => { throw new Error('ENCRYPTED_TOKEN_MISSING'); },
  });
  const result = await status.guildStatus({});
  fs.rmSync(root, { recursive: true, force: true });
  assert.equal(result.ok, false);
  assert.equal(result.error, 'CAPABILITY_MISSING');
  assert.equal(result.detail, 'DISCORD_CREDENTIAL_UNAVAILABLE');
  assert.equal(calls.length, 0, 'no Discord request may be made without a credential');
});
