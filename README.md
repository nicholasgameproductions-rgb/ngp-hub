# NGP Hub

Home for Nicholas Game Productions. Projects, NicholasSMP status, NGP Client links, Typing SVG and browser-based developer utilities.

## Run

Node.js 20+ recommended. Run `npm run dev` for a local Cloudflare development server. Run `npm test` for the included smoke tests.

## Deploy

Connect this repository to Cloudflare Workers (not Pages). Use main, the repository root, no build command, and `npx wrangler deploy` as the deployment command. The static assets and public API are deployed together.

The website can also be opened directly from public/index.html, but browser cross-origin restrictions may affect live status. Hashing needs a secure browser context. No tokens or account credentials are needed.

## Sources

- Server status: TopEaglerServers public status API.
- Repository activity: public GitHub API, limited to selected NGP projects.
- Animated SVG: NGP Typing SVG Worker.
- JSON, encoding and hashing: processed in the visitor's browser.

An unavailable status API is displayed as unavailable, not as an offline server. Favorites and theme preferences are stored locally.

Maintained under Nicholas Game Productions.

## v1.2

- Ctrl/Cmd+K navigation, keyboard-accessible tool tabs and improved mobile menu.
- Server player capacity and recent real status checks, stored per browser.
- Unix timestamp conversion, UUID generation and WCAG color contrast checks.
- Local scratchpad with text export. Notes and status history stay on the device.

## v1.3

Homepage music player uses the existing NGP Client track catalog, without copying audio into this repository. Playback starts by user action; local imports remain in the browser. Artist names are preserved. Status checks use the current domain first, fall back to legacy identifiers and explicitly distinguish stale data from live results. API diagnostics: `/api/health`, `/api/status?refresh=1`.

## v1.4 — routed hub

Home is a rose-black, guns.lol-inspired entry page with original NGP styling. Dedicated static routes: /projects/, /server/, /music/, /tools/, /workspace/, /updates/. Navigation preserves the music player in the same document and also supports direct URL visits and browser back/forward. Click to enter begins the wiv intro before the regular playlist; a silent entrance is available. The intro uses the official Apple Music preview via the fixed-track lookup. To use a full recording, add an authorized MP3 at public/audio/i-love-u.mp3. No audio is copied into the new release. Music continues across internal navigation, not across a full browser reload.

## v1.5

The full Ogg intro now streams from the existing client repository through `/api/intro-audio`, with byte-range forwarding and direct source fallbacks. The site attempts audible autoplay and displays a click-to-enter gate if blocked by the browser. Silent entrance is respected. Original CSS rose-night styling, subtle typing animation and a persistent player on every page. No external wallpaper.

## v1.6

Clean charcoal and subdued accent homepage, no floral or heart decorations. The personal note remains in plain text. A compact homepage player, media-key controls, keyboard-accessible entrance and faster parallel public status probes. Intro remains first and the rest of the playlist follows; internal navigation preserves playback.

## v1.7

The live server status sits in a separate sticky header strip on every route. Online indicators pulse with reduced-motion support, changed values animate once, and status refreshes every 30 seconds while the page is visible. Compact homepage spacing keeps the avatar and links in view on shorter displays.

## v1.8

Two-column home with original R20 artwork, quick access, a live status strip, local clock and home music timeline. Three dark palettes and light mode, reduced effects and autoplay settings, recent music and mute, local player-count chart and CSV export, text transformations, cryptographic password generator and Minecraft legacy formatting preview. All new preferences and history are local. No new external dependencies.

## v1.9

A centered personal homepage with no decorative project graphics, direct client launcher page (JS/WASM and Java options), optional existing client wallpapers, a music up-next queue, local image conversion, 1.12.2 tellraw builder, device capability report, task list and focus timer. No accounts or new server-side storage. Existing client code and assets remain unchanged.

## v2.0

Unboxed profile, compact editorial layout and a music library without decorative album art. Searchable track list with sorting, individual favorites, reorderable persistent queue, real metadata durations after loading a track, shareable song links, playback speed, sleep timer and keyboard controls. Playback engine rewritten with bounded source retries, real previous-track history, accessible controls and intro-first default. Preferences are stored locally; local audio remains session-only.

## v2.0.2

Fixed blank Play route by replacing CSS route allowlists with per-page initial hidden attributes and a single route visibility controller. All eight pages are independently reachable and in-document navigation preserves music. Removed the launcher banner in favor of direct edition links and a compact server connection row.

## v2.1

Embedded WASM and JavaScript clients use the original GitHub Pages build. Start on demand, fullscreen/focus controls, standalone fallback, opt-in startup status from the client, and site music pauses while the game is open. The iframe remains mounted during internal navigation. Save and quit in-game before closing or reloading. Browser storage partitioning can separate embedded saves from standalone saves. The Java bridge is opt-in on the embedded launcher.

## v2.2

Replaced the accumulated stylesheet with a single compact design system. Plain typography, simple personal homepage, no decorative artwork, understated nav and functional game/music layouts. Existing settings, routes, playback and embedded client remain available.

## v2.3

Personal homepage with a compact profile, actual project list and one shared music player. Added homepage previous-track and volume controls. Simplified navigation icons and copy; no new dependencies or game changes.

## v2.4

Personal homepage with original client theme artwork and live server information. Custom local wallpaper, accent presets and opacity controls. Added Nether coordinate/chunk calculator, Java 1.12.2 command builder, MOTD editor, time-limited regex tester, status report copying and JSON playlist import/export. Local audio is not exported. All eight routes and embedded client retained.

## v2.5

Removed the homepage Minecraft screenshot and replaced the split showcase with a centered personal profile, integrated music player and concise project list. Server status, copy IP and voting are available in the project list. Existing optional wallpaper preferences and all eight pages remain unchanged.

## v2.6

Intro-first automatic shuffle, saved shuffle mode, next-track preview, home shuffle and mute, play/queue search results, random song, find playing, local audio filter, clear history and shuffle manual queue. Refined homepage with no showcase image.

## v2.6.1

Nine more utilities: item stacks, coordinate distance, file size conversion, HEX/RGB/HSL, URL inspection, duration arithmetic, JSON comparison, random draw and file checksum. Searchable tools, snippet library with copy/edit/search/import/export, stopwatch with lap timing. No new external dependencies.

## v2.6.2

Rate-limit fix: direct server MOTD first, same-origin cached status fallback only, one-minute browser polling, two-minute upstream cache, immediate stop on HTTP 429 and at least five minutes of cooldown (longer when Retry-After requests it). Last known results are labeled stale, not offline. Cache is per Cloudflare location with per-isolate request deduplication; no new bindings required.

## v2.7

Centered personal profile with the original pixel avatar, optional rose tint, short bio, integrated music and project links. Existing player controls, server status, settings and pages remain intact. Rose tint changes the graphite homepage only and is optional.

## v2.8

Screenshot-inspired personal home, floating mute/settings/fullscreen, optional snowfall and density, NGP Typing SVG animation with static fallback and reduced-motion support, copy avatar URL, compact player with expanded repeat/replay/share controls and collapsible project directory. No fake presence or view counts. All eight routes and status caching retained.

## v2.9

Public-facing refinement of all eight pages. Consistent optional rose tint across the hub, avatar navigation, improved responsive project directory, clear server join guide, launcher details, music library, tools, local workspace and update directory. Added current-page sharing, public hub link copying, visible home server status, route-specific canonical URLs and social previews. Existing data and rate-limit handling retained. No fake metrics or presence.

## v3.0

NGP Typing Studio uses the project's original SVG renderer locally for instant previews. Added five presets, full canvas/font/timing/position controls, background and transparency, stacked lines, SVG download, GIF export through the public typing service, Markdown/HTML/direct link output, local preset storage and editable share links. All pages use shared rose/graphite palette tokens and consistent control styling. Public profile label no longer publishes a location. The existing server rate-limit protection remains unchanged.

## v3.0.1

Automatic opening sequence is Nightcrawler (track-124) then i love u. (intro-wiv), followed by shuffle or the saved manual queue. Repeat-one cannot interrupt the automatic opening. Explicit song selections, shared song links, mute and quiet entry remain respected. Both opening songs are excluded from later automatic shuffle cycles. Compact desktop profile, grouped appearance settings and improved entry and navigation.

## v3.0.2

Global animated snow by default, optional rain/off, density, motion-aware weather, background-tab animation pause and gameplay suppression. Hover/touch/keyboard fold-out volume controls on the profile and music dock. The shared audio element now lives outside all page sections; internal navigation including query-string routes uses history without reloading the document. Shared SVG settings and explicit song links still work. Opening tracks remain Nightcrawler then i love u.

## v3.0.3

Default visible snowfall with 48 pre-phased particles (28 on small screens), snow/rain settings, and a dedicated weather layer on the sound-entry screen. Weather is painted above the page background but below content. Removed visitor wallpaper uploads, wallpaper selection, accent editing and alternative decorative themes. Original dark public design is the default; light display, reduced motion, weather and sound remain visitor accessibility/preferences. Existing music navigation and opening sequence are unchanged.

## v3.0.4

Recreated the saved profile's 12 ❅ snowflakes in #e8d5de, with original independent drifting animation and 24-flake heavy mode. Separate rain streaks and synchronized impact ripples; 80 rain drops on desktop, 48 on mobile by default. Inline weather layer renders over the entry and page backgrounds, without intercepting clicks or reloading music. Reduced-motion uses static particles. Weather is hidden during gameplay. Legacy broken weather preference is migrated once; future off/rain settings persist.

## v3.0.5

Weather selection is independent of general reduced-motion effects. Snow and rain animate when selected; Off disables the layer. First-time visitors with system reduced-motion enabled default to Off, while saved weather selections remain intact. Background-tab pause and resume retained. Tested both animations, pause/resume, and Off in a Chromium weather fixture under simultaneous site and system reduced-motion settings.

## v3.0.6

Interactive weather repels nearby snowflakes and deflects falling rain around the pointer. Offsets ease back into the original falling trajectories. CSS translate is independent of the existing falling animations; the rain streak is now a real element for accurate collision positions. The shared pointer loop is throttled and stops when inactive, hidden, disabled, or in gameplay. No music or navigation changes.

## v3.0.7

Replaced local pointer repulsion with directional wind. Cursor position sets the prevailing horizontal wind, and mouse movement adds short gusts. Snow drifts continuously with the wind, rain streaks lean into their falling direction, and splash positions follow the drops. Particles wrap offscreen; wind eases back to neutral when the pointer leaves. Weather and music controls remain unchanged.

## v3.0.8

Single canvas weather renderer with frame-time physics, gently eased directional wind, bounded pixel ratio, viewport scaling and hidden-tab/gameplay pause. Original CSS particles remain as a fallback. Snow is the default for new and existing visitors on this release; subsequent explicit rain/off preferences are retained. The public design, music and navigation are unchanged.
