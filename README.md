# NGP.lol

My site for profiles, music, Minecraft and the stuff I make.

[Website](https://ngp-lol.nicholasgameproductions.workers.dev/) · [Profiles](https://ngp-lol.nicholasgameproductions.workers.dev/profiles/) · [Discord](https://discord.gg/hNwd7EcJH)

## Features

- Custom profiles, themes, links, music and cursors
- Discord accounts and live activity
- Friends, messages, comments, widgets and badges
- Profile views and link analytics
- NGP Client R20 (JS / WASM) and NicholasSMP
- Music player, SVG editor and developer tools

Sign in, make a profile and publish it at `/<username>`. Connect Discord from the editor. Join NGP Mc for live activity; the Discord card itself works without joining.

## Development

Node.js 22+

```sh
npm run dev
npm run sync
npm test
```

Hosted on Cloudflare Workers. The Discord bot runs in a shared Durable Object, not on my PC.

See [setup and deployment](docs/setup.md) for configuration, security and hosting notes.

[Discord health](https://ngp-lol.nicholasgameproductions.workers.dev/api/discord/health)

Made by **nicholasgp**.
