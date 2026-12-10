# ngp-hub

My personal site and a home for my projects.

https://ngp-hub.nicholasgameproductions.workers.dev/

- NGP Client (JS and WASM)
- NicholasSMP status and connection info
- Music player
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

For older changes, see the commit history.
