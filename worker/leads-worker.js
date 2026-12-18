/* Reference code for the courtright-leads Worker (leads.courtrightco.com).
   NOT deployed by this repo. See worker/README.md.

   This is the guide-specific handling to merge into the existing Worker:
   belnoda forwarding, the urgent alert, conversion reporting, and the
   tracking beacon sink.

   Secret required:  wrangler secret put BELNODA_LEADS_KEY_CC --name courtright-leads
*/

const BELNODA_LEADS = "https://belnoda.com/api/v1/leads";
const BELNODA_CONVERTED = "https://belnoda.com/api/v1/leads/converted";
const GUIDE_SOURCE = "courtrightco guide";

const ALLOWED_ORIGINS = [
  "https://courtrightco.com",
  "https://www.courtrightco.com",
];

function cors(origin) {
  const ok = ALLOWED_ORIGINS.indexOf(origin) >= 0;
  return {
    "Access-Control-Allow-Origin": ok ? origin : ALLOWED_ORIGINS[0],
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
  };
}

function json(body, status, origin) {
  return new Response(JSON.stringify(body), {
    status: status || 200,
    headers: { "Content-Type": "application/json", ...cors(origin) },
  });
}

/* Only pass through fields we expect. A lead payload comes from the browser,
   so it is untrusted input, and forwarding it wholesale would let anyone
   write arbitrary fields into the CRM. */
function cleanLead(body) {
  const tags = Array.isArray(body.tags)
    ? body.tags.filter((t) => typeof t === "string").slice(0, 8).map((t) => t.slice(0, 40))
    : [];
  const a = body.answers && typeof body.answers === "object" ? body.answers : {};
  const c = body.consent && typeof body.consent === "object" ? body.consent : {};

  return {
    email: String(body.email || "").slice(0, 200).trim(),
    /* Optional. Without it belnoda files the lead as "Unnamed contact".
       Newlines are stripped because this ends up in an email subject and in
       CRM list views. */
    name: String(body.name || "").replace(/[\r\n]+/g, " ").slice(0, 60).trim(),
    source: GUIDE_SOURCE,
    tags,
    answers: {
      need: String(a.need || "").slice(0, 40),
      stage: String(a.stage || "").slice(0, 40),
      timing: String(a.timing || "").slice(0, 40),
    },
    consent: {
      given: c.given === true,
      text: String(c.text || "").slice(0, 300),
      at: String(c.at || new Date().toISOString()).slice(0, 40),
    },
    page: String(body.page || "").slice(0, 200),
    referrer: String(body.referrer || "").slice(0, 300),
  };
}

async function toBelnoda(url, payload, env) {
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${env.BELNODA_LEADS_KEY_CC}`,
    },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    console.log("belnoda rejected", res.status, await res.text().catch(() => ""));
  }
  return res.ok;
}

/* One line, so it is readable on a phone lock screen. Wire this to whatever
   is already sending mail from this Worker. */
async function alertDillon(lead, env) {
  const need = lead.answers.need || "something";
  const stage = lead.answers.stage || "unknown stage";
  const who = lead.name ? `${lead.name} <${lead.email}>` : lead.email;
  const line = `Guide lead wants ${need} THIS MONTH (${stage}): ${who}`;

  if (!env.ALERT_WEBHOOK) {
    console.log("ALERT:", line);
    return;
  }
  await fetch(env.ALERT_WEBHOOK, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      to: "info@courtrightco.com",
      subject: "Guide lead, wants it this month",
      text: line,
    }),
  }).catch(() => {});
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const url = new URL(request.url);

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: cors(origin) });
    }
    if (request.method !== "POST") {
      return json({ ok: false, error: "method not allowed" }, 405, origin);
    }

    /* Tracking beacons. Nothing stores them yet, so take them and move on
       rather than logging errors in the browser console. */
    if (url.pathname === "/api/event") {
      const ev = await request.json().catch(() => null);
      if (ev) console.log("guide event", JSON.stringify(ev));
      return new Response(null, { status: 204, headers: cors(origin) });
    }

    if (url.pathname !== "/api/lead") {
      return json({ ok: false, error: "not found" }, 404, origin);
    }

    const body = await request.json().catch(() => null);
    if (!body) return json({ ok: false, error: "bad json" }, 400, origin);

    /* Conversion report. No email on this one, it is keyed by the tags and
       answers that came back from the guide. */
    if (body.converted === true) {
      await toBelnoda(
        BELNODA_CONVERTED,
        {
          source: GUIDE_SOURCE,
          tags: Array.isArray(body.tags) ? body.tags : ["cc-lead", "booked"],
          answers: body.answers || {},
        },
        env
      );
      return json({ ok: true }, 200, origin);
    }

    /* Anything that is not from the guide keeps going down whatever path the
       existing Worker already uses for it. */
    if (body.source !== GUIDE_SOURCE) {
      return json({ ok: false, error: "handled elsewhere" }, 400, origin);
    }

    const lead = cleanLead(body);
    if (!lead.email || lead.email.indexOf("@") < 1) {
      return json({ ok: false, error: "email required" }, 400, origin);
    }

    const sent = await toBelnoda(BELNODA_LEADS, lead, env);

    if (body.urgent === true) {
      await alertDillon(lead, env);
    }

    /* The guide shows its thank-you on ok:true. If belnoda is down we still
       return ok, because the lead is in the Worker log and losing the visitor
       helps nobody. Fix the delivery, do not punish the person who typed
       their email in. */
    if (!sent) console.log("lead not delivered, keeping it here:", JSON.stringify(lead));

    return json({ ok: true }, 200, origin);
  },
};
