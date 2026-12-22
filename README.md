# Playercard

**English** · [Español](README.es.md)

Turn a public Steam profile into a shareable card in any format: landscape, Instagram story, square or 4:5. Export it as a PNG or as a looping MP4.

**Try it: [steam-playercard.vercel.app](https://steam-playercard.vercel.app/)**

![The same profile card exported in landscape and Instagram story formats](docs/preview.webp)

The card shows your avatar and frame, level, featured badge, bio emoticons, stats, a favorite or recent game showcase, your friend code and a QR code to your profile. It sits on top of your own profile background.

## Features

- **Four formats**

  | Format    | Size        | For                                          |
  | --------- | ----------- | -------------------------------------------- |
  | Landscape | 1920 × 1080 | YouTube, Twitter/X, wallpapers               |
  | Story     | 1080 × 1920 | Instagram/Facebook Stories, Reels, TikTok    |
  | Square    | 1080 × 1080 | Instagram feed, Discord                      |
  | Portrait  | 1080 × 1350 | Instagram feed (4:5)                         |

- **Background fit modes.** *Centered + blur* shows the whole background and fills the rest with a blurred copy. *Tile* repeats it, optionally mirrored so it tiles without seams. *Crop* fills the canvas.
- **Direct manipulation.** On the preview, drag, pinch (or ctrl + scroll) and double-tap. A gesture that starts on the card moves or resizes the card; anywhere else it moves or zooms the background.
- **12 color themes** plus custom base and accent colors as hex values. Text contrast is adjusted automatically.
- **Content controls.** Pick the showcased game or build a custom showcase with your own artwork and logo. Choose up to 4 stats, override the name, handle, bio and location, and toggle every section.
- **Effects.** Looping particles with color and density options, at 30 or 60 FPS, in a 10 or 20 s video.
- **Shareable links.** *Copy link* puts the whole design in the URL. Pasted in Discord, WhatsApp, X or Slack, the link previews that exact card; opening it loads the editor with the design, ready to tweak.
- **Mobile-first editor.** On phones the preview sticks to the top while you adjust, and **Share** opens the native share sheet, so you can post straight to Instagram.
- **Stories safe zones.** Optional guides show where Instagram's UI covers the story. The card can't be dragged into those bands.
- **Three languages.** Interface and card text in Spanish, English and Portuguese.
- **No API key needed.** Data comes from the public profile page.

## Getting started

Requires Node.js 20 or later.

```bash
npm install
npm run dev        # http://localhost:3000
```

Production build:

```bash
npm run build
npm start
```

To open the dev server from a phone on the same network, use your computer's local IP (e.g. `http://192.168.1.20:3000`). LAN origins are already allowed in [`next.config.ts`](next.config.ts).

### Deploy

It deploys to [Vercel](https://vercel.com) with no extra configuration. It runs anywhere Next.js does, since it only needs a Node server for its API routes.

| Environment variable          | Default         | Description                                                  |
| ----------------------------- | --------------- | ------------------------------------------------------------ |
| `NEXT_PUBLIC_DEFAULT_PROFILE` | *(empty)*       | Steam profile shown on first visit and by "View example". Empty shows "Nova", the built-in example profile. |
| `SITE_URL`                    | Vercel's production URL | Public origin used in link-preview tags. Only needed outside Vercel. |

### Shareable links

`/?p=<profile>&format=story&c=<config>` opens a profile in a given format and design. `<profile>` can be a profile URL, a SteamID64, a friend code or a custom URL name. `c` holds only the options that differ from the defaults, as base64url JSON; *Copy link* builds it for you. Images you upload stay on your device and aren't part of the link.

## How it works

```
src/
├── app/
│   ├── api/profile/route.ts   GET /api/profile?profile=…   → profile JSON
│   ├── api/asset/route.ts     GET /api/asset?src=…         → image proxy
│   └── api/og/route.ts        GET /api/og?p=…&c=…          → link-preview image
├── assets/fonts/              Inter, for server-side rendering
├── lib/demo.ts                "Nova", the example profile (art: scripts/demo-art.mjs → public/demo)
├── lib/
│   ├── steam.ts               profile scraper (HTML + ?xml=1)
│   ├── render.ts              canvas renderer: card, background, particles
│   ├── share.ts               shareable-link encoding and validation
│   ├── og.ts                  the renderer on the server (@napi-rs/canvas)
│   ├── themes.ts              color presets
│   └── i18n.ts                UI and card strings (es/en/pt)
└── components/
    ├── Studio.tsx             editor UI, export
    └── usePreviewGestures.ts  drag / pinch / double-tap on the preview
```

- **`/api/profile`** resolves the input to a profile and reads the public `steamcommunity.com` page and its `?xml=1` variant. It extracts level, stats, featured badge, showcases, avatar frame, background and bio emoticons. Accepted inputs: profile URL, SteamID64, friend code, `STEAM_0:X:Y`, `[U:1:N]` or custom URL name.
- **`/api/asset`** proxies images from Steam's CDNs only. Some of them don't send CORS headers, and without the proxy the canvas would be "tainted" and couldn't be exported.
- **Rendering.** Everything is drawn on a `<canvas>`, so the preview, the PNG and the video are identical at any resolution. Particles are a function of time over the clip length, which makes the video loop seamlessly.
- **Video.** The canvas is recorded with `MediaRecorder` in real time: MP4/H.264 in Chrome and Edge, WebM elsewhere.
- **Link previews.** The page's Open Graph tags point to `/api/og` with the same parameters as the link. It runs the same renderer on the server with `@napi-rs/canvas` and returns a 1200 × 630 JPEG. It's always landscape, because chat apps crop tall images. The CDN caches each image for a day.

## Limitations

- **The profile must be public.** A private profile only shows name, avatar and level.
- **Data comes from Steam's public HTML.** If Steam changes its page markup, the parser in [`src/lib/steam.ts`](src/lib/steam.ts) needs updating.
- **Video records in real time.** Keep the tab open and visible until it finishes. Desktop Chrome or Edge gives the best results.

## Acknowledgements

Inspired by [Cardframe](https://cardframe-vert.vercel.app/). Playercard is an independent implementation written from scratch, which adds more formats, background modes and on-canvas editing.

Built with [Next.js](https://nextjs.org), [cheerio](https://cheerio.js.org), [node-qrcode](https://github.com/soldair/node-qrcode) and [@napi-rs/canvas](https://github.com/Brooooooklyn/canvas). The UI uses the [Inter](https://rsms.me/inter/) typeface, licensed under the SIL Open Font License 1.1. A copy of Inter is bundled in [`src/assets/fonts`](src/assets/fonts) with [its license](src/assets/fonts/OFL.txt).

## License

The source code is released under the [MIT License](LICENSE).

The license covers this project's code only. Steam and the Steam logo are trademarks of Valve Corporation. Avatars, profile backgrounds, badges, emoticons and game artwork shown on the cards belong to their respective owners.

Playercard is not affiliated with, endorsed by or sponsored by Valve or Steam.
