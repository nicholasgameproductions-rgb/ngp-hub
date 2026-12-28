# NGP Hub

[Visit nicholasgp.lol](https://nicholasgp.lol/) · [Profiles](https://nicholasgp.lol/profiles/) · [Service status](https://nicholasgp.lol/status/)

I built the Hub to bring my Minecraft client, music, games and tools together. Make a profile with your own links, music and bio, and sign in with an NGP account or Discord.

## The NGP projects

| Project | Link |
| --- | --- |
| NGP Client | [Play](https://nicholasgp.lol/client/) · [Source](https://github.com/nicholasgameproductions-rgb/ngpclientfr) |
| NicholasSMP | [Server](https://nicholasgp.lol/server/) |
| NGP Connect | [Chat](https://chat.nicholasgp.lol/) |
| ngpmath | [Games](https://math.nicholasgp.lol/) |
| NGP AI | [Chat workspace](https://ai.nicholasgp.lol/) |
| Typing SVG | [Editor](https://nicholasgp.lol/typingsvg/) · [Source](https://github.com/nicholasgameproductions-rgb/ngp-typing-svg) |

## Shortcuts

- Press **Ctrl+K** to search the Hub. Select a song and press **Shift+Enter** to queue it without interrupting playback.
- In [Music](https://nicholasgp.lol/music/), use **Undo** and **Redo** beside **Up next** for up to 20 queue changes. Playing the next queued track clears that history.
- The [launcher](https://nicholasgp.lol/play/) remembers the last build you selected and whether you checked **Join NicholasSMP on launch**. The server address is `nicholasgp.eagler.host`.
- Open [Typing SVG](https://nicholasgp.lol/typingsvg/) to create animated text for a profile or README.

## Development

Node.js 22+

```sh
npm run sync
npm test
npm run dev
```

Each public page contains its own route as static HTML. The other panels are restored from a shared, cacheable script before the existing player and navigation initialize. Edit `templates/hub.html`, then run `npm run sync`.

Cloudflare Workers + SQLite Durable Objects. Discord presence runs on Cloudflare.

[setup](docs/setup.md) · [presence status](https://nicholasgp.lol/api/discord/health)

## Client and profiles

The game is available at `https://nicholasgp.lol/client/`. WASM and JS run under the same domain with assets streamed from the client repository. Browser saves are origin-specific; use the original GitHub Pages client for old worlds.

Profiles: add an optional NGP Typing SVG or GIF link beneath the regular bio. Paste the image URL or Markdown from the typing tool, preview it, then publish. Only the NGP typing service is accepted; a readable text fallback appears if animation is unavailable.

## Site structure checks

Run `npm run check:site` to check generated pages, headings, canonical links, the project directory and tool tab IDs. Projects are edited in the HTML directory in `templates/hub.html`; the search and favorites use that markup as their source. Run `npm run sync` after changing the shared HTML.

The hub uses native HTML, CSS and JavaScript on Cloudflare Workers, without a frontend framework. Project filtering updates the existing directory in place. The shared panel bundle preserves uninterrupted music and in-page navigation.

### Styling

`public/tokens.css` holds the type scale, font weights, spacing, corner radii and focus offset for the hub, profiles, admin and game launcher. `public/design-system.css` holds hub-specific color palettes. Each page keeps its own colors and typography family; shared dimensions use the same tokens. `site.css` defines components, and weather has its own animation stylesheet. Change tokens at the root instead of adjusting the same value across unrelated components.

After deploying, run `npm run verify:live` to compare the production pages and shared styles with the checkout. A successful GitHub push alone does not verify the Cloudflare deployment.

Profile badges are managed at `/admin/` with the existing admin token. The server owns the badge catalog and colors; badges are display labels only and never grant permissions. Existing assignments remain in `user_badges`.

`/status/` checks five fixed service endpoints, with a one-minute per-isolate cache. Reachability is not a guarantee of gameplay, calling or login. Light/dark appearance is shared with Math and Connect through a non-sensitive same-site cookie; credentials remain isolated. `npm run deploy` runs the test suite first.

### Shared account link (staged)

The hub has a restricted, short-lived, one-use code exchange for Connect. It uses a separate opaque account subject and a SHA-256 proof of possession; hub sessions and passwords never leave the hub. Both Workers must explicitly set `NGP_SSO_ENABLED=1` after a staging integration test. Existing login remains unchanged. This is not an automatic account merge.

The existing token-protected `/admin/` includes service reachability, source and build links. `/client/admin/` and `/play/admin/` open its client section. Static services do not have a separate private database or an independent admin login.

The central admin console now has separate account, reports, guestbook, Discord, Games, Client and Typing SVG views. Game diagnostics summarize the live public catalog; launcher and generator diagnostics check fixed public endpoints and never forward credentials. These checks do not test gameplay or deploy changes. All existing moderation operations continue to use the configured admin token.

— nicholasgp


### NGP Control Center
Open [the protected administration dashboard](https://nicholasgp.lol/admin/). The overview includes service cards and dedicated Connect and NGP AI pages with public readiness checks, project source and deployment links. Connect's Founder dashboard and AI's private workspace admin open with their own existing authentication. No cross-site admin tokens or private usage data are shared.
