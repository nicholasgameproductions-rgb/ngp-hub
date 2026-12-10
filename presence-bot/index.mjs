import { Client, GatewayIntentBits, ActivityType } from 'discord.js';
const { DISCORD_BOT_TOKEN, DISCORD_GUILD_ID, DISCORD_BRIDGE_SECRET, NGP_ORIGIN='https://ngp-hub.nicholasgameproductions.workers.dev' }=process.env;
if(!DISCORD_BOT_TOKEN||!/^\d{17,20}$/.test(DISCORD_GUILD_ID||'')||!DISCORD_BRIDGE_SECRET||DISCORD_BRIDGE_SECRET.length<32)throw Error('Set the bot token, guild ID and bridge secret.');
const url=new URL('/api/account/features/discord-bridge',NGP_ORIGIN);
if(url.protocol!=='https:')throw Error('HTTPS required.');
const client=new Client({intents:[GatewayIntentBits.Guilds,GatewayIntentBits.GuildMembers,GatewayIntentBits.GuildPresences]});
const headers={Authorization:'Bearer '+DISCORD_BRIDGE_SECRET};
let busy=false;
async function update(){
 if(busy||!client.isReady())return;busy=true;
 try{
  const r=await fetch(url,{headers,redirect:'error',signal:AbortSignal.timeout(10000)});if(!r.ok)throw Error('Bridge read failed: '+r.status);
  const {ids}=await r.json();if(!Array.isArray(ids))throw Error('Invalid bridge response');
  const guild=client.guilds.cache.get(DISCORD_GUILD_ID);if(!guild?.available)return;
  const snapshot=[];
  for(let i=0;i<ids.length;i+=100){
   const batch=ids.slice(i,i+100).filter(id=>typeof id==='string'&&/^\d{17,20}$/.test(id));if(!batch.length)continue;
   const members=await guild.members.fetch({user:batch,withPresences:true,time:12000});
   for(const m of members.values()){
    const p=m.presence,status=p?.status||'offline';
    const spotify=p?.activities.find(a=>a.type===ActivityType.Listening&&a.name==='Spotify'&&a.details);
    const game=p?.activities.find(a=>a.type===ActivityType.Playing);
    snapshot.push({id:m.id,username:m.user.globalName||m.user.username,status,activity:spotify?{type:'listening',name:spotify.details,detail:spotify.state||''}:game?{type:'playing',name:game.name,detail:''}:null});
   }
  }
  for(let i=0;i<snapshot.length;i+=100){const response=await fetch(url,{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify(snapshot.slice(i,i+100)),redirect:'error',signal:AbortSignal.timeout(10000)});if(!response.ok)throw Error('Bridge write failed: '+response.status);}
 }catch(e){console.error('Presence refresh failed:',e.message);}finally{busy=false;}
}
client.once('clientReady',()=>{console.log('NGP presence bot connected');void update();setInterval(()=>void update(),30000);});
client.on('error',e=>console.error('Discord connection error:',e.message));
await client.login(DISCORD_BOT_TOKEN);
