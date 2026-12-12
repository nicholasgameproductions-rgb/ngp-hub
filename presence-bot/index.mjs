import { Client, GatewayIntentBits, ActivityType, Events } from 'discord.js';

const {
  DISCORD_BOT_TOKEN,
  DISCORD_GUILD_ID,
  DISCORD_BRIDGE_SECRET,
  NGP_ORIGIN = 'https://nicholasgp.lol'
} = process.env;
if (
  !DISCORD_BOT_TOKEN ||
  !/^\d{17,20}$/.test(DISCORD_GUILD_ID || '') ||
  !DISCORD_BRIDGE_SECRET ||
  DISCORD_BRIDGE_SECRET.length < 32
) {
  throw Error('Missing bot token, guild ID or bridge secret.');
}
const url = new URL('/api/account/features/discord-bridge', NGP_ORIGIN);
if (url.protocol !== 'https:') throw Error('HTTPS required.');

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildPresences
  ]
});
const headers = { Authorization: 'Bearer ' + DISCORD_BRIDGE_SECRET };
const valid = new Set(['online', 'idle', 'dnd', 'offline']);
let linked = new Set();
const presences = new Map();
const requested = new Map();
let busy = false,
  pending = false,
  timer,
  lastLog = '',
  loggedAt = 0,
  fullFetchAt = 0;
let rawCount = 0,
  chunkCount = 0,
  eventCount = 0;
let lastSuccess = Date.now();

function statusOf(p) {
  if (valid.has(p?.status)) return p.status;
  const platforms = Object.values(p?.client_status || p?.clientStatus || {});
  return (
    ['dnd', 'online', 'idle', 'offline'].find((status) => platforms.includes(status)) ||
    'unavailable'
  );
}
function remember(id, p) {
  if (!linked.has(id) || !p) return;
  const status = statusOf(p);
  if (status === 'unavailable') return;
  const activities = status === 'offline' ? [] : p.activities || [];
  const spotify = activities.find(
    (a) => a.type === ActivityType.Listening && a.name === 'Spotify' && a.details
  );
  const game = activities.find((a) => a.type === ActivityType.Playing && a.name);
  presences.set(id, {
    status,
    activity: spotify
      ? { type: 'listening', name: spotify.details, detail: spotify.state || '' }
      : game
        ? { type: 'playing', name: game.name, detail: '' }
        : null
  });
}
async function fetchLinked() {
  const response = await fetch(url, {
    headers,
    redirect: 'error',
    signal: AbortSignal.timeout(10000)
  });
  if (!response.ok) throw Error('Bridge read failed: ' + response.status);
  const data = await response.json();
  if (!Array.isArray(data.ids)) throw Error('Invalid bridge response');
  linked = new Set(data.ids.filter((id) => typeof id === 'string' && /^\d{17,20}$/.test(id)));
  for (const id of presences.keys()) if (!linked.has(id)) presences.delete(id);
  for (const id of requested.keys()) if (!linked.has(id)) requested.delete(id);
}
async function publish(items) {
  for (let i = 0; i < items.length; i += 100) {
    const response = await fetch(url, {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify(items.slice(i, i + 100)),
      redirect: 'error',
      signal: AbortSignal.timeout(10000)
    });
    if (!response.ok) throw Error('Bridge write failed: ' + response.status);
  }
}
function schedule() {
  clearTimeout(timer);
  timer = setTimeout(() => void sync(), 600);
}
function packet(type, data) {
  if (!data) return;
  if (type === 'GUILD_CREATE' && data.id === DISCORD_GUILD_ID) {
    for (const p of data.presences || []) remember(p.user?.id, p);
  } else if (type === 'GUILD_MEMBERS_CHUNK' && data.guild_id === DISCORD_GUILD_ID) {
    chunkCount++;
    for (const p of data.presences || []) {
      if (linked.has(p.user?.id)) rawCount++;
      remember(p.user?.id, p);
    }
  } else if (
    type === 'PRESENCE_UPDATE' &&
    data.guild_id === DISCORD_GUILD_ID &&
    linked.has(data.user?.id)
  ) {
    eventCount++;
    remember(data.user.id, data);
    schedule();
  }
}
// discord.js forgot about the member cache again, just read the actual packet
for (const type of ['GUILD_CREATE', 'GUILD_MEMBERS_CHUNK', 'PRESENCE_UPDATE']) {
  client.ws.on(type, (data) => packet(type, data));
}
client.on(Events.PresenceUpdate, (_old, p) => {
  if (p.guild?.id !== DISCORD_GUILD_ID || !linked.has(p.userId)) return;
  remember(p.userId, p);
  schedule();
});
client.on(Events.GuildMemberRemove, (member) => {
  if (member.guild.id === DISCORD_GUILD_ID) {
    presences.delete(member.id);
    requested.delete(member.id);
  }
});
client.on(Events.ShardDisconnect, () => {
  presences.clear();
  requested.clear();
});
client.on(Events.ShardResume, () => {
  requested.clear();
  void sync();
});

async function sync() {
  if (!client.isReady()) return;
  if (busy) {
    pending = true;
    return;
  }
  busy = true;
  try {
    await fetchLinked();
    const guild = client.guilds.cache.get(DISCORD_GUILD_ID);
    if (!guild?.available) throw Error('Configured server unavailable');
    const now = Date.now();
    const needed = [...linked].filter(
      (id) => !requested.has(id) || now - requested.get(id) > (presences.has(id) ? 300000 : 60000)
    );
    for (let i = 0; i < needed.length; i += 100) {
      const batch = needed.slice(i, i + 100);
      for (const id of batch) requested.set(id, now);
      try {
        await guild.members.fetch({ user: batch, withPresences: true, time: 15000 });
      } catch (error) {
        console.warn('Member request:', error.message);
      }
    }
    // if the server is small enough just grab all the presences
    // when the member request comes back with absolutely nothing
    if (
      [...linked].some((id) => !presences.has(id) && !guild.presences.cache.has(id)) &&
      guild.memberCount <= 1000 &&
      now - fullFetchAt > 300000
    ) {
      fullFetchAt = now;
      try {
        await guild.members.fetch({ withPresences: true, time: 20000 });
      } catch (error) {
        console.warn('Full member request:', error.message);
      }
    }
    const items = [];
    for (const id of linked) {
      const member = guild.members.cache.get(id);
      if (!member) continue;
      if (!presences.has(id)) remember(id, guild.presences.cache.get(id) || member.presence);
      items.push({
        id,
        username: member.user.globalName || member.user.username,
        ...(presences.get(id) || { status: 'unavailable', activity: null })
      });
    }
    await publish(items);
    lastSuccess = Date.now();
    const summary = JSON.stringify(items.map((x) => ({ name: x.username, status: x.status })));
    if (summary !== lastLog || now - loggedAt > 300000) {
      console.log(
        new Date().toISOString(),
        'Presence:',
        summary,
        '| linked:',
        linked.size,
        '| chunks:',
        chunkCount,
        '| linked raw presences:',
        rawCount,
        '| live events:',
        eventCount
      );
      if (items.some((x) => x.status === 'unavailable'))
        console.log(
          'No confirmed presence for this account. Check the linked account, switch Discord status to Idle and back to Online, and check Presence Intent.'
        );
      lastLog = summary;
      loggedAt = now;
    }
  } catch (error) {
    console.error('Presence sync failed:', error.message);
  } finally {
    busy = false;
    if (pending) {
      pending = false;
      schedule();
    }
  }
}
client.once(Events.ClientReady, () => {
  console.log('NGP presence bot connected to Discord');
  void sync();
  setInterval(() => void sync(), 25000);
});
client.on(Events.Error, (error) => console.error('Discord connection:', error.message));
setInterval(() => {
  if (Date.now() - lastSuccess > 300000) {
    console.error('No successful bridge sync for five minutes; restarting.');
    process.exit(1);
  }
}, 30000);
await fetchLinked();
await client.login(DISCORD_BOT_TOKEN);
