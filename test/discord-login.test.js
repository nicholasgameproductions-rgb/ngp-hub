import {test} from 'node:test';
import assert from 'node:assert/strict';
import {discordLoginURL,Profiles} from '../profiles.js';
import {readFile} from 'node:fs/promises';
test('Discord sign-in uses the existing OAuth callback and identify scope',()=>{
 const redirect='https://ngp-lol.nicholasgameproductions.workers.dev/api/account/features/discord-callback';
 const u=new URL(discordLoginURL({id:'123456789012345678',redirect},'example'));
 assert.equal(u.origin,'https://discord.com');assert.equal(u.searchParams.get('scope'),'identify');assert.equal(u.searchParams.get('state'),'login-example');assert.equal(u.searchParams.get('redirect_uri'),redirect);assert.equal(u.searchParams.has('client_secret'),false);
});
test('Discord sign-in is separate from public presence and exposes a UI',async()=>{
 const js=await readFile(new URL('../profiles.js',import.meta.url),'utf8');
 const html=await readFile(new URL('../public/profiles/index.html',import.meta.url),'utf8');
 assert.match(js,/discord_login_identities \(subject TEXT PRIMARY KEY, slug TEXT NOT NULL UNIQUE\)/);
 assert.match(js,/equal\(state,browser\)/);
 assert.match(html,/id="discordLoginButton"/);
});
