# Artist Site

A minimal static artist site for Cloudflare Pages.

The current version is intentionally stripped down:

- Large centered logo
- Black background
- Centered text-only links in the logo color
- Optional embedded music player between the logo and links
- No build step or external page-builder code
- Meta Pixel + multi-pixel Conversions API endpoint via Cloudflare Pages Functions (`/api/meta-capi`)

## Files

- `index.html`: layout, styles, and client-side rendering
- `site-config.js`: artist name, metadata, logo path, embed URL, and links
- `demos/index.html`: unlisted `/demos` page with a local MP3 player
- `demos/demos-config.js`: demo page copy and track list
- `demos/audio/`: local MP3 demo files
- `util_logo_orange_transparent.png`: current logo asset
- `meta-capi.js`: shared browser helper (`event_id` deduplication, `_fbp`/`_fbc`/`fbclid` cookies, Beacon/keepalive POST)
- `functions/api/meta-capi.js`: Cloudflare Pages Function forwarding events to Meta Conversions API (`v27.0`)
- `_routes.json`: routes only `/api/*` through Cloudflare Pages Functions
- `_headers`: response headers for Cloudflare Pages

## Quick Start

1. Edit `site-config.js`.
2. Set your artist name, page title, description, and links.
3. Optionally add a music embed URL.
4. Push the repo to GitHub.
5. Connect the repo to Cloudflare Pages.

## Cloudflare Pages Setup

Use these settings:

- Framework preset: `None`
- Build command: leave blank
- Build output directory: `/`

This repo is plain static HTML, so Cloudflare Pages can deploy it directly from the repository root.

## Config

Everything artist-specific lives in `site-config.js`.

Available fields:

- `artistName`: used for the logo alt text and page identity
- `pageTitle`: browser title and social title
- `pageDescription`: meta description and social description
- `tagline`: optional line below the logo
- `siteUrl`: published site URL for social metadata
- `logoUrl`: logo image path or URL
- `musicEmbedUrl`: optional single iframe embed URL for a player
- `musicEmbeds`: optional ordered list of iframe embeds for stacked players
- `links`: ordered list of visible links

Each link object supports:

- `label`
- `url`

Only links with a non-empty `url` are rendered.

## Music Player

If both `musicEmbedUrl` and `musicEmbeds` are blank, the player section stays hidden.

If you add `musicEmbedUrl`, a single player appears between the logo and the links.

If you add `musicEmbeds`, each iframe in the list is rendered in order, which works well for stacked slim Bandcamp players.

## Demo Submissions

The unlisted `/demos` page is meant for label submissions and is marked `noindex, nofollow`.

To update it:

1. Add MP3 files to `demos/audio/`.
2. Edit `demos/demos-config.js`.
3. Set each track's `title`, `src`, `bpm`, `key`, `genre`, and `note`.

Example track source:

```js
src: "./audio/my-unreleased-track.mp3"
```

## Local Preview

You can open `index.html` directly in a browser for a quick check, or run any static server if you prefer.

## Publishing Checklist

Before deploying:

- Set `siteUrl` to your real Pages URL or custom domain
- Confirm `logoUrl` points to the correct logo asset
- Add your live platform URLs
- Add `musicEmbedUrl` or `musicEmbeds` if you want the player enabled
- Double-check that no private URLs or sensitive data were added

## Meta Conversions API (Cloudflare Pages Functions)

The site sends deduplicated browser + server events to Meta using matching `event_id` / `eventID` values:

- Browser helper: `meta-capi.js` (sets `_fbp` / `_fbc` cookies from `?fbclid=` when missing, attaches `eventID` to `fbq(...)`, and POSTs to `/api/meta-capi`)
- Server endpoint: `functions/api/meta-capi.js` (reads `CF-Connecting-IP`, `User-Agent`, `request.cf.country`, hashes `em` and `country` with SHA-256, and forwards to `https://graph.facebook.com/v27.0/{PIXEL_ID}/events` with `Authorization: Bearer`)

### Configured Pixels

- `2010625689577248`: UTIL (default fallback)
- `2703672606697461`: Geiger Pixel
- `4560231720910745`: Razorwire Pixel

Pixels without a configured token are safely skipped (`skipped: true, reason: "no_token_configured"`) so browser-only pixels continue working untouched.

### Cloudflare Pages Environment Variables (Secrets)

In **Cloudflare Dashboard → Workers & Pages → your project → Settings → Environment variables**, add **Secret** values (never commit tokens to git):

- **Option A — Per-pixel tokens (Events Manager → Dataset → Settings → Generate access token):**
  - `META_CAPI_TOKEN_2010625689577248`
  - `META_CAPI_TOKEN_2703672606697461`
  - `META_CAPI_TOKEN_4560231720910745`
  - (Or pack them in `META_CAPI_TOKENS_JSON`, e.g. `{"2703672606697461":"...","4560231720910745":"..."}`.)
- **Option B — One shared System User token (Business Settings → System Users):**
  - `META_CAPI_ACCESS_TOKEN` (used as fallback for any allowlisted pixel without a per-pixel token)
  - `META_ALLOWED_PIXEL_IDS` (optional comma-separated additions to the 3 default IDs)
- **Optional verification variables:**
  - `META_TEST_EVENT_CODE` (or `META_TEST_EVENT_CODE_<PIXEL_ID>` to isolate test events to one dataset)
  - `META_GRAPH_API_VERSION` (defaults to `v27.0`)
  - `META_ALLOWED_EVENTS` (comma-separated additions to `PageView,ViewContent,Lead,OutboundLinkClick,DemoPlayClick,DemoDownloadClick`)
  - `META_ALLOWED_ORIGINS` (comma-separated extra hosts allowed to POST, useful for preview domains if needed)

### Adding a New Campaign Pixel (No Backend Code Changes)

1. Create the new dataset/pixel in Meta Events Manager.
2. Add its `metaPixelId` to the new track entry under `adLanding.tracks` in `site-config.js`.
3. In Cloudflare Pages Environment variables (Secret):
   - Add `META_CAPI_TOKEN_<NEW_PIXEL_ID>` (per-pixel token — auto-allowlisted), **or**
   - Append `<NEW_PIXEL_ID>` to `META_ALLOWED_PIXEL_IDS` if using a shared System User token assigned to that dataset.
4. Redeploy (env var changes apply on the next Cloudflare Pages deployment).
