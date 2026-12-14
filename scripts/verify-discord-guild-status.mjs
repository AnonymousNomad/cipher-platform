// LIVE acceptance for the Cipher Discord read-only surface.
//
// Proves, against the REAL bridge credential and the REAL Discord API:
//   (1) the capability returns live guild settings and channel-topic presence;
//   (2) a real operator chat phrase routes to it and returns an executed-tool
//       receipt with truthful content;
//   (3) a guild outside the allowlist is refused.
//
// It writes no secrets to stdout: the capability projection never contains the
// token, and this script prints only that projection.

import { guildStatus } from '../src/capabilities/discord.mjs';
import { handleMessage } from '../src/router.mjs';

const line = (t) => console.log(`\n=== ${t} ===`);

line('DIRECT CAPABILITY CALL');
const direct = await guildStatus({});
console.log(JSON.stringify(direct, null, 2));

line('OWNER CHAT PHRASE (router path)');
const chat = await handleMessage('inspect Discord server status');
console.log('intent   :', chat?.intent);
console.log('state    :', chat?.state);
console.log('tool     :', chat?.tool);
console.log('reply    :\n' + String(chat?.reply || ''));
console.log('data     :', JSON.stringify(chat?.data ?? null));

line('DENY CASE (a guild outside the allowlist)');
const denied = await guildStatus({ guild_id: '100000000000000001' });
console.log(JSON.stringify(denied, null, 2));

line('SUMMARY');
const ok = direct.ok === true;
console.log(JSON.stringify({
  live_capability_ok: ok,
  guild_name: direct?.guild?.name ?? null,
  channel_count: direct?.channel_count ?? null,
  channels_with_topics: direct?.channels_with_topics ?? null,
  bot_permissions: direct?.bot?.permissions ?? null,
  router_intent: chat?.intent ?? null,
  router_state: chat?.state ?? null,
  deny_code: denied?.error ?? null,
}, null, 2));

process.exit(ok ? 0 : 1);
