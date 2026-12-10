import { Client, GatewayIntentBits, ActivityType } from 'discord.js';

const {
  DISCORD_BOT_TOKEN, DISCORD_GUILD_ID, DISCORD_BRIDGE_SECRET,
  NGP_ORIGIN = 'https://ngp-hub.nicholasgameproductions.workers.dev'
} = process.env;
if (!DISCORD_BOT_TOKEN || !/^\d{17,20}$/.test(DISCORD_GUILD_ID || '') || !DISCORD_BRIDGE_SECRET || DISCORD_BRIDGE_SECRET.length < 32) {
  throw Error('Set the bot token, guild ID and bridge secret.');
}
const url = new URL('/api/account/features/discord-bridge', NGP_ORIGIN);
if (url.protocol !== 'https:') throw Error('HTTPS required.');

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers, GatewayIntentBits.GuildPresences]
});
const headers = { Authorization: 'Bearer ' + DISCORD_BRIDGE_SECRET };
const statuses = new Set(['online', 'idle', 'dnd', 'offline']);
let linked = new Set();
let busy = false;
let pending = false;
let timer;
const observed = new Map();

function snapshot(member, presence) {
  const status = statuses.has(presence?.status) ? presence.status : 'unavailable';
  const activities = ['offline','unavailable'].includes(status) ? [] : presence?.activities || [];
  const spotify = activities.find(a => a.type === ActivityType.Listening && a.name === 'Spotify' && a.details);
  const game = activities.find(a => a.type === ActivityType.Playing);
  return {
    id: member.id, username: member.user.globalName || member.user.username, status,
    activity: spotify ? { type:'listening', name:spotify.details, detail:spotify.state || '' }
      : game ? { type:'playing', name:game.name, detail:'' } : null
  };
}

async function publish(items) {
  for (let i = 0; i < items.length; i += 100) {
    const response = await fetch(url, {
      method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify(items.slice(i,i+100)), redirect:'error', signal:AbortSignal.timeout(10000)
    });
    if (!response.ok) throw Error('Bridge write failed: ' + response.status);
  }
}

async function update(refreshMembers = false) {
  if (!client.isReady()) return;
  if (busy) { pending = true; return; }
  busy = true;
  try {
    const guild = client.guilds.cache.get(DISCORD_GUILD_ID);
    if (!guild?.available) throw Error('NGP guild unavailable');
    const response = await fetch(url, { headers, redirect:'error', signal:AbortSignal.timeout(10000) });
    if (!response.ok) throw Error('Bridge read failed: ' + response.status);
    const { ids } = await response.json();
    if (!Array.isArray(ids)) throw Error('Invalid bridge response');
    const previous = linked;
    linked = new Set(ids.filter(id => typeof id === 'string' && /^\d{17,20}$/.test(id)));
    for (const id of observed.keys()) if (!linked.has(id)) observed.delete(id);
    const missing = [...linked].filter(id => refreshMembers || !previous.has(id) || !guild.members.cache.has(id) || (!observed.has(id) && !guild.presences.cache.has(id)));
    for (let i = 0; i < missing.length; i += 100) {
      const batch = missing.slice(i,i+100);
      try {
        await guild.members.fetch({ user:batch, withPresences:true, time:12000 });
      } catch (error) {
        console.warn('Member presence request failed:', error.message);
      }
    }
    const items = [];
    let absent = 0;
    for (const id of linked) {
      const member = guild.members.cache.get(id);
      if (!member) { absent++; continue; }
      // A missing cache entry is not proof that a user is offline.
      items.push(snapshot(member, observed.get(id) || guild.presences.cache.get(id) || member.presence));
    }
    await publish(items);
    const counts = {};
    for (const item of items) counts[item.status] = (counts[item.status] || 0) + 1;
    console.log('Presence sync:', JSON.stringify(counts), '| linked:', linked.size, '| missing members:', absent);
  } catch (error) {
    console.error('Presence refresh failed:', error.message);
  } finally {
    busy = false;
    if (pending) { pending = false; schedule(); }
  }
}

function schedule() {
  clearTimeout(timer);
  timer = setTimeout(() => void update(), 400);
}
client.on('presenceUpdate', (_old, presence) => {
  if (presence.guild?.id !== DISCORD_GUILD_ID || !linked.has(presence.userId)) return;
  observed.set(presence.userId, presence);
  schedule();
});
client.on('shardDisconnect', () => observed.clear());
client.on('shardResume', () => { observed.clear(); void update(true); });
client.on('guildMemberRemove', member => {
  if (member.guild.id !== DISCORD_GUILD_ID) return;
  observed.delete(member.id);
});
client.once('clientReady', () => {
  console.log('NGP presence bot connected');
  void update(true);
  setInterval(() => void update(), 25000);
});
client.on('error', error => console.error('Discord connection error:', error.message));
await client.login(DISCORD_BOT_TOKEN);
