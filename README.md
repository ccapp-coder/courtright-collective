# courtrightco.com

The main Courtright Collective site. Static HTML, no build step, deployed to
Cloudflare Workers with static assets.

**Pushing to `main` deploys it.** The Cloudflare Workers GitHub App rebuilds
within 30 to 60 seconds.

There is no build step for the pages. There is a small Worker in front of the
product clips, and it has tests:

```bash
npm install
npm test          # the MP4 range parser
npm run typecheck
npx wrangler dev --local
```

## Layout

```
index.html            home, including the signature scroll moment
about, pricing, products, book, affiliates, terms, privacy, thanks, 404
services/*.html       one page per service
tools/*.html          free tools, self-contained single files
assets/funnel.js      help bot and email capture, on every page
assets/guide.js       the three-question visitor guide
assets/fonts/*.woff2  self-hosted type, see below
_headers              security headers and the font cache rule
_redirects            legacy paths
wrangler.toml         Cloudflare config, do not delete
worker/index.js       the Worker, byte ranges for the clips, see worker/README.md
worker/range.js       Range header parsing, tested in worker/range.test.js
```

## Why there is a Worker at all

iPhone Safari opens a `<video>` with `Range: bytes=0-1` and will not play the
file unless the server answers `206` with a `Content-Range`. Cloudflare's asset
server was answering `200` with the whole body and no `Accept-Ranges`, so the
product clips sat on their posters on every iPhone.

`wrangler.toml` routes only `/assets/media/clips/*` through `worker/index.js`,
which answers ranges properly. Every other path on the site is still served
straight off the asset server and never touches Worker code. Details in
`worker/README.md`.

## Analytics tags

**There is a commented spot in the `<head>` of every page.** Paste the real
snippet from the provider in place of that comment, one `<script>` block
each:

- **GA4 or Google Ads:** the Google Tag Manager container, or the `gtag.js`
  snippet from the GA4 property's Data Streams page.
- **Meta Pixel:** the base code from Events Manager.

The pages previously carried `<script> GA4 TAG GOES HERE </script>`
placeholders wrapped in an HTML comment. They were inert, so nothing was
broken, but bare words inside a real script tag would be JavaScript and
would throw. If you leave a note rather than a real tag, keep it an HTML
comment, and do not nest one comment inside another: the first `-->` closes
both and the rest renders as text on the page.

The visitor guide already pushes its events into `gtag` and `dataLayer` if
either exists, so guide tracking starts working the moment a real tag goes
in. Nothing else needs changing.

## Fonts

Self-hosted, in `assets/fonts/`. Three latin-subset variable files:

| File | Covers |
| --- | --- |
| `cormorant-garamond-latin-var.woff2` | Cormorant Garamond, weights 300 to 700 |
| `cormorant-garamond-latin-italic-var.woff2` | Cormorant Garamond italic, 300 to 600 |
| `outfit-latin-var.woff2` | Outfit, weights 300 to 900 |

Those are the weights and styles the site actually renders, measured across
every page at desktop and phone widths. Nothing else is shipped.

The `@font-face` rules are inline in each page's `<style>`, not in a shared
stylesheet, so there is no round trip before the browser can start fetching
a font. The heading face is preloaded in the `<head>`.

**The fallback faces matter.** `Cormorant Fallback` and `Outfit Fallback`
are local Times New Roman and Arial with `size-adjust` and metric overrides
applied, measured from the real font files, so the swap from fallback to web
font does not move anything on the page. If you ever change a font,
recompute those numbers rather than leaving the old ones in place.

**Do not add a Google Fonts link back.** That was the single biggest drag on
Largest Contentful Paint on this site.

## Local preview

```bash
python3 -m http.server 8899
```

`_headers` and `_redirects` are Cloudflare features, so they do nothing
locally. Everything else behaves the same.
