# Worker code

Two different things live here.

| File | Deployed by this repo? |
| --- | --- |
| `index.js` | **Yes.** It is `main` in `wrangler.toml`. |
| `range.js` | **Yes.** Imported by `index.js`. |
| `range.test.js` | No. Test only, run by `npm test`. |
| `leads-worker.js` | **No.** Reference code for a Worker that lives elsewhere. |

`worker` is listed in `.assetsignore`, so none of these files are published as
static assets. `index.js` and `range.js` are bundled into the Worker script
instead, which is a different thing from being served as files.

## index.js and range.js: byte ranges for the clips

The site is static assets and was served entirely by Cloudflare's asset
server, with no `main` in `wrangler.toml`, so no Worker code ran at all.

That broke the product clips on iPhone. Safari opens a `<video>` with
`Range: bytes=0-1` and will not play the file unless the server answers with
`206 Partial Content` and a `Content-Range`. The asset server answered `200`
with the whole body and no `Accept-Ranges` at all, so on iPhones the clips sat
on their poster images and never started.

`index.js` fixes exactly that and nothing else:

- `run_worker_first = ["/assets/media/clips/*"]` in `wrangler.toml` means only
  clip URLs reach the Worker. Every other request on the site is served
  straight off the asset server, same as before, and pays for no Worker
  invocation.
- Inside the Worker, anything that is not `*.mp4` under that path, and any
  method other than GET or HEAD, is handed back to the asset server untouched.
- For a clip it fetches the whole file from the asset binding, sets
  `Accept-Ranges: bytes` and `Content-Type: video/mp4`, keeps the cache
  headers `_headers` already set, and then answers the range.

The incoming `Range` header is deliberately **not** forwarded to the asset
binding. The Worker asks for the whole file and slices it itself, so the
answer is the same whatever the asset server decides to do about ranges.

`range.js` holds the header parsing on its own, with no runtime and no
network, so it can be tested directly. It has three outcomes, and the
difference between the last two is the part that is easy to get wrong:

| Outcome | Means | Reply |
| --- | --- | --- |
| `null` | no header, or invalid syntax | `200`, whole file |
| `{ unsatisfiable: true }` | valid syntax, bytes are not there | `416` + `Content-Range: bytes */total` |
| `{ start, end }` | inclusive offsets inside the file | `206` + `Content-Range` |

RFC 9110 says a recipient must *ignore* a Range header with invalid syntax
rather than refuse it, which is why bad syntax gets a `200` and not a `416`.

```bash
npm test        # the range parser
npm run typecheck
npx wrangler dev --local
```

## The server half of the visitor guide

**`leads-worker.js` is not deployed by this repo.** It is reference code for the
`courtright-leads` Worker that already serves `leads.courtrightco.com`, which
lives outside this repository.

## Why it is split this way

The brief says to POST leads to `https://belnoda.com/api/v1/leads` using the
secret `BELNODA_LEADS_KEY_CC`.

A secret cannot live in browser code. Anything in `assets/guide.js` is readable
by anyone who opens the page, so putting the key there would publish it.

So the guide posts to `leads.courtrightco.com`, the same endpoint every other
form on this site already uses, and that Worker forwards to belnoda with the
key attached. The browser never sees it. The guide needed no new infrastructure
to do this, because the pattern was already here.

## What the Worker needs added

Three things, all in `leads-worker.js` in this folder:

1. **Forward guide leads to belnoda.** Any lead with `source: "courtrightco guide"`
   gets posted to `https://belnoda.com/api/v1/leads` with the key in the
   `Authorization` header, carrying `name`, `source`, `tags`, `answers` and
   `consent` through unchanged.

   **`name` is new and the deployed Worker will drop it until this is
   redeployed.** The guide now asks for an optional first name, because
   without one belnoda files every guide lead as "Unnamed contact".
   `cleanLead` is a strict whitelist, so the field has to be added there as
   well as in the browser, and it is only added here so far. The browser
   half shipped with the site; this half has to go out from wherever the
   `courtright-leads` Worker lives.
2. **Alert Dillon on urgent leads.** When the payload has `urgent: true`, which
   the guide sets for a "This month" answer, send a one-line email.
3. **Report conversions.** A payload with `converted: true` goes to
   `https://belnoda.com/api/v1/leads/converted` with the `booked` tag instead.

Plus one new route, `POST /api/event`, which swallows the guide's tracking
beacons. It can simply return 204 until there is somewhere to put them.

## Setting the secret

```bash
wrangler secret put BELNODA_LEADS_KEY_CC --name courtright-leads
```

## The booking conversion, honestly

`assets/guide.js` records a booking intent in `sessionStorage` when somebody
clicks through to `/book`, and on that page it listens for Cal.com's
postMessage to confirm the booking actually happened before reporting it.

**That listener is best effort.** `book.html` embeds Cal.com in a plain iframe
rather than through the Cal embed script, and plain iframes are inconsistent
about emitting the success message. When the message does not arrive, nothing
is reported. That is the correct failure: a conversion count inflated with
maybe-bookings is worse than no conversion count at all.

**The reliable fix is a Cal.com webhook.** Point a `BOOKING_CREATED` webhook at
`leads.courtrightco.com/api/cal-webhook`, match the attendee email against the
lead, and report the conversion from there. That fires on a real booking every
time, including bookings made from a different device than the one that filled
in the guide. It is maybe twenty minutes of work and it is worth doing before
anybody trusts the conversion number.

## What gets tracked

| Event | When | Carries |
| --- | --- | --- |
| `guide_opened` | the panel opens | trigger (timer, scroll, manual) |
| `guide_answer` | each of the three answers | step, question, answer |
| `guide_result` | the recommendation renders | route, all three answers |
| `guide_click` | a CTA is clicked | route, target, primary or secondary |
| `guide_submit` | the email form succeeds | route, timing |
| `guide_closed` | the panel closes | how, step reached, completed, submitted |
| `guide_booked` | Cal.com confirms a booking | route |

Events also fire into `gtag` and `dataLayer` if either exists, so they start
flowing the day the GA4 tag replaces the placeholder in `index.html`.
