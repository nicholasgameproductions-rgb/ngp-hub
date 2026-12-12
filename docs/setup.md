# NGP.lol setup and deployment

Personal profiles, music, Minecraft projects and tools by [nicholasgp](https://github.com/nicholasgameproductions-rgb).

**[Open NGP.lol](https://nicholasgp.lol/)** · [Profiles](https://nicholasgp.lol/profiles/) · [Discord](https://discord.gg/hNwd7EcJH)

## What's on the site

- Custom profiles with animated bios, themes, fonts, name effects, links, cursors and music.
- Native accounts, recovery keys, optional Google sign-in and profile discovery.
- Verified Discord connections with live status, game activity and Spotify activity.
- Friends, private messages, comments, badges, widgets and profile analytics.
- NGP Client (JS and WASM), NicholasSMP status and project updates.
- Music player, typing SVG editor, guestbook and web utilities.

## Profiles

Create an account at [/profiles/](https://nicholasgp.lol/profiles/), customize the page and publish it. Public profiles use `/<username>`.

Theme exports contain appearance settings only. Profile discovery is opt-in. Playlists support up to five tracks, including one custom audio upload (up to 4 MiB in MP3, OGG, WAV or M4A). Only upload audio you have permission to share. Browser autoplay restrictions still apply.

Profile comments publish immediately when enabled. Authors and profile owners can remove comments; reports are reviewed afterward. Messages are restricted to accepted friends, support blocking and have a 30-day read window. Messages are access-controlled, not end-to-end encrypted. The private account dashboard includes approximate views and link-click analytics.

### Sign in with Discord

Use **Continue with Discord** to create an account or sign in. Existing NGP users should first sign in normally, open Settings and choose **Connect Discord sign-in**. Password accounts require their current password to link a sign-in method. New users choose an available NGP username.

The existing Discord OAuth application, redirect and identify scope are reused. Sign-in on `https://nicholasgp.lol` uses the already registered ngp-lol Worker callback and returns to the custom domain to validate the original browser cookie and finish the login. Both hosts must run the updated Worker; the custom domain must have the same OAuth client credentials. No custom-domain callback needs to be registered for sign-in. Login identities are separate from public presence links and owner aliases. One Discord identity authenticates one NGP account. Access tokens are not stored.

### Connect Discord

1. Sign in and open the Discord shortcut in your profile editor, or go to Account > Discord.
2. Select **Connect Discord** and authorize the NGP application.
3. Return to your profile. Your linked Discord identity appears on the page.

The profile card supports a verified display name, username, avatar and Discord profile link. Older links may need to be reconnected to retrieve the newer identity fields. You can hide live status and activity or disconnect entirely.

Joining [NGP Mc](https://discord.gg/hNwd7EcJH) is optional for displaying your Discord identity, but required for live presence. Discord privacy settings still apply. Unknown or expired presence is not treated as confirmed online. No Discord token, separate bot or verification command is required from ordinary users.

## Development

Node.js 22+ is recommended for development and the optional standalone bot.

```sh
npm run dev
npm run sync
npm test
```

Edit `templates/hub.html`, then run `npm run sync` to regenerate the secondary Hub pages, robots.txt and sitemap.xml. The canonical site is https://nicholasgp.lol; `/play/`, `/profiles/` and `/admin/` have separate templates. The test command checks that these pages match and runs the Node test suite.

The site runs on Cloudflare Workers with SQLite-backed Durable Objects. Deploy through the configured GitHub integration, or use Wrangler against the intended Worker. The checked-in `wrangler.toml` targets the existing production `ngp-lol` Worker. To make the target explicit:

```sh
npx wrangler deploy --name ngp-lol
```

After deploying, run `npm run verify:live` to check production HTML and stylesheet versions against the checkout. Verify the target and its bindings before deploying. Do not delete the original Worker or its Durable Object namespaces to change a hostname. Separately created Workers may have different data and secrets.

| Path | Purpose |
| --- | --- |
| `public/` | Site pages, profile editor, admin UI, styles and browser scripts |
| `worker.js` | HTTP routes and static assets |
| `profiles.js`, `profile-features.js` | Accounts, profiles and creator features |
| `profile-community.js` | Comments, messaging and widgets |
| `discord-presence.js` | Discord OAuth, identity and presence storage |
| `discord-gateway.js` | Shared cloud-hosted Discord Gateway |
| `presence-bot/` | Optional standalone Node.js presence service |
| `scripts/` | Page synchronization and setup helpers |
| `test/` | Automated checks |

Server status uses TopEaglerServers. The music catalog and GitHub activity use public NGP repositories. Browser-local settings and workspace notes remain on the device. Music continues when navigating within the Hub; a full page reload restarts the player.

## Cloud-hosted Discord

The production design uses a single Discord bot hosted in a Cloudflare Durable Object. A scheduled Worker and persistent alarms refresh linked accounts, publish presence and reconnect to Discord after interruptions. It handles all linked profiles, not one bot per person. No personal computer or Render subscription is needed in this mode.

### Discord application

Use the existing application in the [Discord Developer Portal](https://discord.com/developers/applications). Register this exact OAuth2 redirect:

```text
https://ngp-lol.nicholasgameproductions.workers.dev/api/account/features/discord-callback
```

Keep this exact Worker callback for Discord sign-in; it is not a public site link. The original NGP Hub redirect can remain registered if that site is still in use. Presence linking on the custom domain additionally requires its exact callback to be registered and `DISCORD_ORIGIN` configured to `https://nicholasgp.lol`. The application accepts both trusted origins. Enable **Presence Intent** and **Server Members Intent** in Bot settings and install the bot in the NGP Discord server. Administrator permissions and Message Content Intent are not needed.

### Worker configuration

Configure these as secrets on the deployed Worker, not in Git:

| Secret | Value |
| --- | --- |
| `DISCORD_CLIENT_ID` | Existing Discord application ID |
| `DISCORD_CLIENT_SECRET` | OAuth2 client secret |
| `DISCORD_BOT_TOKEN` | Bot token |
| `DISCORD_BRIDGE_SECRET` | Random shared key, at least 32 characters |

`DISCORD_GUILD_ID` and `DISCORD_INVITE_CODE` are configured in `wrangler.toml`. Use the existing NGP guild and application; there is no need to create them again.

For Windows installations moving to NGP.lol, the helper below registers the new redirect through the developer portal and adds only missing secrets to the new Worker:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/configure-ngp-lol-discord.ps1
```

The helper opens the portal for you to save the redirect manually. It reuses existing encrypted local keys when available. Do not post tokens, commit them, or rotate working credentials unnecessarily.

Use only one Gateway host for the bot. Stop the optional Windows scheduled task or external service when switching to Cloudflare. Cloudflare's request, duration and storage quotas still apply; uptime and free-tier capacity are not unlimited.

### Service health

[Discord health endpoint](https://nicholasgp.lol/api/discord/health)

A working cloud service reports `enabled: true`, `connected: true` and `guildReady: true`. `linked` is the number of linked accounts and `known` counts accounts with confirmed presence. `lastSync` and `lastHeartbeatAck` should remain recent.

| Result | Meaning |
| --- | --- |
| `connected` | Gateway and guild are available |
| `object-previous-version` | Worker and Durable Object deployment versions differ |
| `configuration-error` / close code 4014 | Check Discord privileged intents |
| `known: 0` | No confirmed presence received yet |
| `object-http-error` or `object-exception` | Check the Worker deployment and Durable Object logs |

The health endpoint exposes service state and aggregate counts, not credentials or Discord user IDs. Presence synchronization is asynchronous and may take several seconds. The public Discord invite count is separate from profile presence.

### Optional standalone hosting

The Node.js bot, Dockerfile and Render blueprint remain available for development or an alternative host. They are not required for the Cloudflare deployment.

The standalone bot uses the same bot token, guild ID and bridge secret, with `NGP_ORIGIN` set to the intended site. Run `npm install --prefix presence-bot` followed by `npm start --prefix presence-bot`. A standalone host must stay online; the Windows installer uses an encrypted local token and a scheduled task. Avoid running this alongside the Cloudflare bot.

## Administration and security

Open [/admin/](https://nicholasgp.lol/admin/) using the configured `GUESTBOOK_ADMIN_TOKEN` (a random secret of at least 24 characters). The admin dashboard manages badges, reports and the homepage Discord connection. Guestbook submissions require moderation and are rate limited.

Discord OAuth requests only the identify scope. OAuth access tokens are not retained. Profile linking is tied to the authenticated account and a short-lived authorization flow. Live activity can be disabled by the user; disconnecting removes the public connection.

NGP online/listening presence is separate from Discord and Minecraft presence. It is opt-in and uses expiring heartbeats. Link-click analytics are retained for 90 days. Daily counters are not backfilled.

### Optional Google sign-in

Native password accounts work without Google. To enable Google login on the custom domain, register the following callback with Google first, then set `GOOGLE_ORIGIN` to `https://nicholasgp.lol` and configure `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` on the existing production Worker. Do not change a working OAuth origin until its replacement callback is registered:

```text
https://nicholasgp.lol/api/account/google/callback
```

Google OAuth uses PKCE and one-time state. It does not retain Google access tokens or email addresses. Existing accounts can link Google after confirming their password.

---

Built and maintained by **nicholasgp**.

### Owner's Discord connection

The admin-authorized homepage link identifies the owner's Discord account. That same account can be linked to multiple profiles after each profile completes Discord OAuth. Other Discord accounts retain one-profile linking. The original unique links are preserved; owner aliases are stored separately and resolve to the same live presence. Removing a profile link does not remove the other links.
