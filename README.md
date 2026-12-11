# ngp.lol

my site. profiles, music, minecraft, and whatever i'm working on.

[site](https://nicholasgp.lol/) / [profiles](https://nicholasgp.lol/profiles/) / [client](https://nicholasgp.lol/client/) / [discord](https://discord.gg/hNwd7EcJH)

make a profile, add your music and links, sign in with discord or an ngp account. also home to NGP Client, NicholasSMP and my tools.

## dev

Node.js 22+

```sh
npm run dev
npm run sync
npm test
```

Cloudflare Workers + SQLite Durable Objects. Discord presence runs on Cloudflare.

[setup](docs/setup.md) · [presence status](https://nicholasgp.lol/api/discord/health)

— nicholasgp

The game is available at `https://nicholasgp.lol/client/`. WASM and JS run under the same domain with assets streamed from the client repository. Browser saves are origin-specific; use the original GitHub Pages client for old worlds.
