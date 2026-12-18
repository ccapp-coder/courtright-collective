/* Static checks on the pages themselves.
   These are the claims and the rules that keep getting broken by hand, so
   they are pinned here. Layout is verified in a real browser; this file
   only covers what can be read off the source. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (f) => readFileSync(join(root, f), "utf8");

function walk(dir, out = []) {
  for (const name of readdirSync(join(root, dir))) {
    if ([".git", "node_modules", ".wrangler", "lab", "assets"].includes(name)) continue;
    const rel = dir ? `${dir}/${name}` : name;
    if (statSync(join(root, rel)).isDirectory()) walk(rel, out);
    else out.push(rel);
  }
  return out;
}

/* Built from codepoints so this file does not trip its own check. */
const EM = String.fromCharCode(0x2014);
const EN = String.fromCharCode(0x2013);

test("no em dashes or en dashes anywhere in the site copy", () => {
  const files = [...walk(""), "assets/guide.js", "assets/funnel.js"]
    .filter((f) => /\.(html|js|md|css|txt|json)$/.test(f))
    .filter((f) => !f.startsWith("package"));
  const bad = [];
  for (const f of files) {
    const text = read(f);
    text.split("\n").forEach((line, i) => {
      if (line.includes(EM) || line.includes(EN)) bad.push(`${f}:${i + 1}`);
    });
  }
  assert.deepEqual(bad, [], "dashes found at: " + bad.join(", "));
});

test("Letsseeme is described as photo booth software, not a portfolio", () => {
  const html = read("index.html");
  assert.ok(!/Share what you are working on/.test(html), "the old portfolio line is still here");
  assert.ok(!/no site needed/.test(html), "the old peek line is still here");
  assert.match(html, /Photo booth software for the people carrying the stand/);
  assert.match(html, /Photo booth nights that book the next one\./);
});

test("the Tealden claims match tealden.com", () => {
  const index = read("index.html");
  const pricing = read("pricing.html");

  /* Tealden says "Three videos in your brand, free, before you sign up."
     It never calls them samples, and it never says "sample videos". */
  for (const [name, html] of [["index.html", index], ["pricing.html", pricing]]) {
    assert.ok(!/sample videos?/i.test(html), `${name} still says "sample video"`);
    assert.match(html, /[Tt]hree videos in your brand/, `${name} lost the free videos line`);
  }

  /* Every plan on the live pricing page, at the live price. */
  for (const price of ["$39.99", "$59.99", "$79.99", "$99.99", "$199"]) {
    assert.ok(pricing.includes(price), `pricing.html is missing ${price}`);
  }
  for (const plan of ["Spark", "Rhythm", "Momentum", "Consistency", "Agency"]) {
    assert.ok(pricing.includes(plan), `pricing.html is missing ${plan}`);
  }
  assert.match(pricing, /\$14\.99 a month for each brand beyond 10/);
  assert.match(index, /\$39\.99/);
});

test("the tool names are big enough and bright enough to read", () => {
  const html = read("index.html");
  const rule = html.match(/\.sig-chip a, \.sig-chip span \{[^}]+\}/);
  assert.ok(rule, "the chip rule moved");
  assert.match(rule[0], /font-size: 15px/, "the names are under the 15px floor again");
  assert.match(rule[0], /opacity: 1/, "the names are being faded again");
  assert.match(rule[0], /color: var\(--gold-lt\)/, "the names are back on the dimmer gold");
});

test("the peek is a card, and on a phone it is pinned clear of the headline", () => {
  const html = read("index.html");
  const rule = html.match(/\.sig-preview \{[^}]+\}/);
  assert.ok(rule, "the preview rule moved");
  assert.match(rule[0], /background: var\(--ash\)/, "the caption is back on a transparent background");
  assert.match(html, /@media \(max-width: 860px\) \{\s*\.sig-preview \{ position: fixed/);
});

test("the founder slot shows Dillon's photo, not a note to self", () => {
  const html = read("index.html");
  assert.ok(!/Photo<br>to come/.test(html), "the placeholder text is back");
  assert.ok(!/PHOTO TO COME/i.test(html));
  assert.match(html, /<img class="founder-photo reveal" src="\/assets\/media\/dillon\.jpg" alt="Dillon Courtright" width="400" height="400"/);
  assert.ok(statSync(join(root, "assets/media/dillon.jpg")).size > 10000, "the photo file is missing");
});

test("the guide can be forced open for testing, on any device", () => {
  const js = read("assets/guide.js");
  assert.match(js, /guide=1/);
  assert.match(js, /why: "forced"/);
  /* funnel.js must still stand its help bot down whenever the guide owns
     the visit, forced or not. */
  assert.match(read("assets/funnel.js"), /window\.__ccGuide && window\.__ccGuide\.eligible === true/);
});

/* ---------- the sweep of 2026-12-18 ---------- */

const CONTENT_PAGES = [
  "index.html", "about.html", "pricing.html", "products.html", "book.html",
  "affiliates.html", "privacy.html", "terms.html", "404.html", "thanks.html",
  "services/application-creation.html", "services/asset-tracking.html",
  "services/business-reports.html", "services/email-automation.html",
  "services/financial-trackers.html", "services/reports-analytics.html",
  "services/website-creation.html",
];

/* belnoda.html is a meta-refresh stub and tools/*.html are standalone
   single-file tools with their own shell, so neither carries the site
   header or footer. */

function siteNav(html) {
  /* products.html also has an in-page jump nav; the site header is the one
     that holds the brand. */
  const all = html.match(/<nav\b[^>]*>[\s\S]*?<\/nav>/g) || [];
  return all.find((n) => n.includes('class="brand"')) || null;
}
const footerOf = (html) => (html.match(/<footer\b[^>]*>[\s\S]*?<\/footer>/) || [null])[0];

test("every content page carries the same header", () => {
  const want = siteNav(read("index.html"));
  assert.ok(want, "index.html has no site header");
  for (const page of CONTENT_PAGES) {
    assert.equal(siteNav(read(page)), want, `${page} header differs from the home page`);
  }
});

test("every content page carries the same footer", () => {
  const want = footerOf(read("index.html"));
  assert.ok(want);
  for (const page of CONTENT_PAGES) {
    assert.equal(footerOf(read(page)), want, `${page} footer differs from the home page`);
  }
});

test("the header links go to pages and anchors that exist", () => {
  const nav = siteNav(read("index.html"));
  const hrefs = [...nav.matchAll(/href="([^"]+)"/g)].map((m) => m[1]);
  const index = read("index.html");
  for (const href of hrefs) {
    if (href.startsWith("/#")) {
      assert.ok(index.includes(`id="${href.slice(2)}"`), `the home page has no ${href}`);
    } else if (href === "/") {
      /* the brand */
    } else {
      const file = href.replace(/^\//, "") + ".html";
      assert.ok(existsSync(join(root, file)), `${href} has no page (${file})`);
    }
  }
  /* The old privacy and terms menu pointed at a section that never existed. */
  assert.ok(!nav.includes("/#services"), "the dead /#services link is back");
});

test("pricing is still reachable from the footer", () => {
  assert.match(footerOf(read("index.html")), /href="\/pricing"/);
});

test("the shelf keeps its own section links now the header is shared", () => {
  const html = read("products.html");
  for (const id of ["small-business", "founders", "verticals", "services", "bundles"]) {
    assert.match(html, new RegExp(`class="shelf-jump"[\\s\\S]*?href="#${id}"`), `no jump link to #${id}`);
    assert.ok(html.includes(`id="${id}"`), `no section #${id} to jump to`);
  }
});

test("the fit finder asks for a first name and sends it", () => {
  const js = read("assets/guide.js");
  assert.match(js, /id="ccg-name"/, "no first name field");
  assert.match(js, /placeholder="First name \(optional\)"/);
  assert.ok(!/id="ccg-name"[^>]*required/.test(js), "the first name must stay optional");
  assert.match(js, /name: name,/, "the name is not in the lead payload");
  /* The email stays the one required field. */
  assert.match(js, /id="ccg-email"[\s\S]{0,200}required/);
});

test("the leads worker passes the name through instead of dropping it", () => {
  const js = read("worker/leads-worker.js");
  assert.match(js, /name: String\(body\.name \|\| ""\)/, "cleanLead still drops the name");
});

test("the fit finder sends people to the free call, and offers no discount", () => {
  const js = read("assets/guide.js");
  assert.match(js, /var BOOK_URL = "\/book";/);
  /* Every route in the table has to end at the booking page, as its
     primary action or its secondary one. */
  const table = js.slice(js.indexOf("var ROUTE_CTA"), js.indexOf("function routeNote"));
  const body = table || js.slice(js.indexOf("var ROUTE_CTA"));
  const routes = body.split(/\n    (?=[a-z_]+: \{)/).slice(1);
  assert.ok(routes.length >= 3, `found ${routes.length} routes, expected at least 3`);
  for (const r of routes) {
    assert.ok(r.includes("href: BOOK_URL"), "a route never offers the free call: " + r.slice(0, 40));
  }
  for (const word of ["discount", "% off", "percent off", "coupon", "promo code"]) {
    assert.ok(!new RegExp(word, "i").test(js), `the guide offers a ${word}`);
  }
});

test("nothing on the home page is a link to nowhere", () => {
  const html = read("index.html");
  assert.ok(!/href="#"/.test(html), 'there is an href="#" on the home page again');
  assert.ok(!/href=""/.test(html), "there is an empty href on the home page");
  /* "Open it" only gets a target once a peek is open, and the card is
     hidden rather than merely transparent so it is out of the tab order. */
  assert.match(html, /<a class="sig-preview-go">Open it<\/a>/);
  assert.match(html, /go\.removeAttribute\("href"\)/);
  assert.match(html, /\.sig-preview \{[^}]*visibility: hidden/);
});
