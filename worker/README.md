# The server half of the visitor guide

**Nothing in this folder is deployed by this repo.** It is reference code for the
`courtright-leads` Worker that already serves `leads.courtrightco.com`, which
lives outside this repository. `worker` is listed in `.assetsignore` so these
files are not published to courtrightco.com.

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
   `Authorization` header, carrying `source`, `tags`, `answers` and `consent`
   through unchanged.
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
