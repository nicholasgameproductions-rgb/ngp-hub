# ngp-hub

My personal site and a home for my projects.

https://ngp-hub.nicholasgameproductions.workers.dev/

- NGP Client (JS and WASM)
- NicholasSMP status and connection info
- Music player
- Guestbook and Discord
- Typing SVG editor
- Minecraft and web utilities

## Development

Node 20 or newer.

```sh
npm run dev
npm run sync
npm test
```

Deploy with `npm run deploy`. The site runs on Cloudflare Workers.

Edit `public/index.html`, then run `npm run sync` to update the other pages. The test command checks that they match.

## Layout

- `public/` - site, styles and browser scripts
- `worker.js` - API routes and static asset serving
- `test/` - tests

Server status comes from TopEaglerServers. GitHub activity and the music catalog use the existing public NGP repositories. Settings, playlists and workspace notes are saved in the browser.

Music playback continues when navigating within the site. A full page reload restarts the player.

## Guestbook

The guestbook uses a SQLite-backed Cloudflare Durable Object. The namespace is created on deployment. Set the Worker secret once before accepting posts:

```sh
npx wrangler secret put GUESTBOOK_ADMIN_TOKEN
```

Use a random secret of at least 24 characters. Never put the value in this repository or in a public message. You can also add it under the Worker's Settings > Variables and Secrets in Cloudflare.

Open the guestbook on the homepage, expand moderation and enter the secret to approve or delete messages. Nothing appears publicly until approved. Submissions are rate limited and link-free. Daily hashed rate-limit keys are kept in storage until the next valid submission on a later day; raw IP addresses aren't saved in the guestbook.

## Discord

The public invite is set in `wrangler.toml` as `DISCORD_INVITE_CODE`. The Worker fetches approximate online and member counts using the public invite API, with caching. No Discord bot token is needed. If the invite data is unavailable, the site shows only the join link. If changing the invite, also update the default link in `public/index.html` and run `npm run sync`.

For older changes, see the commit history.

## Google sign-in

Google login is optional; password accounts keep working. Create a **Web application** OAuth client in [Google Auth Platform](https://console.cloud.google.com/auth/clients). Set the authorized redirect URI to:

```
https://ngp-hub.nicholasgameproductions.workers.dev/api/account/google/callback
```

Add the two values to the deployed Worker using Cloudflare's Settings > Variables and Secrets, or:

```sh
npx wrangler secret put GOOGLE_CLIENT_ID
npx wrangler secret put GOOGLE_CLIENT_SECRET
```

Never commit the client secret. If using a custom domain, set `GOOGLE_ORIGIN` to that HTTPS origin and register its exact callback URI. Configure the Google consent screen and publish it or add test users as appropriate. Google login uses the authorization code flow with PKCE, one-time state and the Google subject identifier; it requests only the OpenID identity scope and does not retain Google access tokens or email addresses. Existing users can connect Google after signing in and confirming their current password. New Google users choose a public username after authorization.

## Profile features

Native profile extras support animated bios, custom 32px PNG cursors, one custom audio upload (4 MiB, MP3/OGG/WAV/M4A), account settings, opt-in presence, friend requests, link-click analytics, session revocation and server-assigned badges. Public profiles include Open Graph metadata. Admin dashboard: /admin/; enter the existing GUESTBOOK_ADMIN_TOKEN (never committed or persisted by the browser). Audio uploads use the existing Profiles SQLite Durable Object, so no new binding is required. New counters begin at zero. Only upload audio you have permission to share. Presence expires after 90 seconds and is off by default. Analytics are approximate and link clicks are retained for 90 days.

Daily visit tracking begins on deployment; no historical daily figures are backfilled. The analytics panel is private to the account. Hub and profile pages send opted-in presence heartbeats; this is NGP activity, not Discord or Minecraft presence.

## Creator tools (3.1)

Every account can customize profile fonts, name effects, card radius/width/blur and link hover motion. Theme JSON exports contain appearance settings only, not account details, profile text, links or uploads. Import applies recognized settings to the draft; publish to save. Profile discovery is opt-in; existing profiles remain unlisted unless enabled. Discovery returns at most 30 recently updated matches. Visitor autoplay, mute and volume preferences are stored locally in the browser; browser autoplay restrictions still apply.

Profiles support ordered playlists of up to five tracks, including the existing single custom upload. Older profiles remain compatible.

## Discord presence (OAuth)
Create one Discord application at https://discord.com/developers/applications. Add this exact OAuth redirect:
```
https://ngp-hub.nicholasgameproductions.workers.dev/api/account/features/discord-callback
```
Set Worker secrets DISCORD_CLIENT_ID, DISCORD_CLIENT_SECRET and DISCORD_BRIDGE_SECRET (random 32+ characters). Enable Server Members Intent and Presence Intent in the app's Bot settings, and install the bot in your NGP server with no administrator permission. On an always-on Node 22+ host, run `npm install --prefix presence-bot` and `npm start --prefix presence-bot` with DISCORD_BOT_TOKEN, DISCORD_GUILD_ID and the same DISCORD_BRIDGE_SECRET supplied as environment secrets. Never commit credentials. The bot polls only linked IDs and sends minimal presence snapshots. Only the native Discord OAuth API and the NGP presence bot are used. Users authorize the identify scope; OAuth tokens are not stored. They must share the NGP server with the bot for live presence. Existing links are retained. Unavailable or expired activity is not reported as online. The homepage is connected from /admin/ using the existing admin token; other profiles connect from Account > Discord.

## Community

Profile comments publish immediately for signed-in users unless disabled or blocked. Authors and profile owners can delete comments; reports are reviewed after publication. Public pages show the latest 50 of up to 500 comments. Messages are between accepted friends only, with blocking, unread counts and a 30-day retention window (older records are purged on sends); a thread holds up to 2,000 messages. They are access-controlled, not end-to-end encrypted. Widgets support a selected time zone, countdown and favorite song/text, saved independently of profile appearance. All use the existing Profiles database.

### Windows setup

After creating your Discord application, run `powershell -NoProfile -ExecutionPolicy Bypass -File scripts/setup-discord.ps1` from the repository root. The wizard copies the redirect URI, checks the bot token, opens the invite, discovers the NGP guild from the configured invite, checks Cloudflare login, uploads the three Discord secrets through standard input after confirmation, checks the deployed bridge, installs dependencies and starts the bot. Secrets are not written to a file. Keep the terminal open; closing it stops presence. Running setup again rotates the bridge secret, so do not run it while another host is using the previous bridge secret. For permanent hosting, configure the environment variables above on an always-on host instead.

### Cloud hosting (optional)

The root `render.yaml` defines a single paid Render background worker for the existing Discord bot. No new Discord application or website deployment is needed. In Render, create a Blueprint from this repository and provide the bot token and existing Worker bridge secret as secret environment variables. Review the price before creating the service. Stop the Windows bot after the cloud worker is running; run only one copy. The bot serves all linked profiles through the existing bridge, not one instance per profile. Users connect under Account > Discord and must share the configured NGP guild with the bot. Do not commit secrets. The worker is designed to run continuously and restart on failure; actual uptime depends on the hosting provider.

### Cloudflare-hosted Discord Gateway (preferred)

One SQLite Durable Object now hosts the bot Gateway connection. The scheduled Worker wakes it every minute, refreshes linked accounts and reconnects after an outage or deployment. No Windows process, Render subscription or extra Discord app is required. This mode is disabled until `DISCORD_BOT_TOKEN` is configured as a Worker secret. Use the existing Discord application and bridge secret; the configured guild is NGP Mc. Stop any locally running bot or other hosted copy before enabling this option. After deploying the latest main branch, run `npx wrangler secret put DISCORD_BOT_TOKEN --name ngp-hub` and enter the existing bot token privately at the prompt. Never commit it. Remove only that secret to disable cloud mode. Cloudflare's daily request, duration and SQLite quotas apply across the account; an active 128 MiB instance uses roughly 10,800 GB-s/day, before the rest of the Hub. It may fit the free allowance for a small deployment, but is not guaranteed free at scale. Set usage alerts and monitor quotas. The bot only publishes linked users who have consented and can see through the configured guild. Unknown presence is not fabricated as offline or online. Discord privacy settings and privileged intent access still apply. Scheduled updates are approximately once per minute, not instantaneous.

### Diagnose cloud presence

Open `/api/discord/health` on the live site. This returns only service state and aggregate counts, no Discord IDs, tokens or private activity. `enabled:false` means a binding or secret is missing; `configuration-error` with close code 4014 means Discord rejected privileged intents; `awaiting-guild` means the configured guild has not arrived; `connected:true` plus `known:0` means no confirmed presence packet for a linked account. `lastSync` tracks successful publication; `lastHeartbeatAck` verifies Gateway heartbeats. A persistent Durable Object alarm supplements the cron schedule, and an alarm is requested on presence changes. The health endpoint can kickstart the shared service even if cron propagation has not finished. No need to re-link accounts or rotate credentials.

### NGP.lol domain

Register https://ngp-lol.nicholasgameproductions.workers.dev/api/account/features/discord-callback in Discord OAuth2 redirects. The app now accepts both the original NGP Hub origin and NGP.lol; callbacks use the actual trusted origin. A separately named Cloudflare Worker has its own secrets and may have separate Durable Object namespaces. Do not rename the original Worker or delete its data. If ngp-lol is a separate Worker, run `scripts/configure-ngp-lol-discord.ps1` from Windows to add missing Discord secrets only, then verify its deployment and health. Existing identities on the original Worker are not automatically migrated. Run only one Gateway host per Discord bot unless deliberately coordinating separate sites.
