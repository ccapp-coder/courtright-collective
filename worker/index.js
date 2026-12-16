/**
 * Courtright Collective Worker.
 *
 * The site is static assets. This Worker exists for one reason: iPhone
 * Safari will not play a <video> unless the server answers byte-range
 * requests with 206, and Cloudflare's asset server was returning 200 with
 * the whole file and no Accept-Ranges. The clips sat on their posters.
 *
 * Only the clip files run through here. wrangler.toml sets
 * run_worker_first to the clips path, so every other request is served
 * straight off the asset server and never pays for a Worker invocation.
 */

import { parseRange, contentRange, unsatisfiedRange } from "./range.js";

/** Matches exactly the clip files, nothing else under the path. */
const CLIP = /^\/assets\/media\/clips\/[A-Za-z0-9._-]+\.mp4$/;

export default {
  /**
   * @param {Request} request
   * @param {{ ASSETS: { fetch: (req: Request) => Promise<Response> } }} env
   */
  async fetch(request, env) {
    const url = new URL(request.url);

    /* Anything that is not a clip goes through untouched. */
    if (!CLIP.test(url.pathname)) return env.ASSETS.fetch(request);
    if (request.method !== "GET" && request.method !== "HEAD") {
      return env.ASSETS.fetch(request);
    }

    /* Ask the asset server for the whole file. The incoming Range header is
       deliberately not forwarded: we want the full body so we can slice it
       ourselves and give a consistent answer whatever the asset server
       decides to do about ranges. */
    const assetRequest = new Request(url.toString(), { method: "GET" });
    const asset = await env.ASSETS.fetch(assetRequest);
    if (!asset.ok) return asset;

    const body = await asset.arrayBuffer();
    const total = body.byteLength;

    /* Keep whatever the asset pipeline set, cache headers from _headers
       included, then put our own on top. */
    const headers = new Headers(asset.headers);
    headers.set("Accept-Ranges", "bytes");
    headers.set("Content-Type", "video/mp4");
    headers.delete("Content-Encoding");

    const parsed = parseRange(request.headers.get("Range"), total);

    /* No Range, or a Range we are told to ignore: the whole file. */
    if (parsed === null) {
      headers.set("Content-Length", String(total));
      return new Response(request.method === "HEAD" ? null : body, {
        status: 200,
        headers,
      });
    }

    if ("unsatisfiable" in parsed) {
      headers.set("Content-Range", unsatisfiedRange(total));
      headers.delete("Content-Length");
      return new Response(null, { status: 416, headers });
    }

    const { start, end } = parsed;
    const length = end - start + 1;
    headers.set("Content-Range", contentRange(start, end, total));
    headers.set("Content-Length", String(length));

    return new Response(
      request.method === "HEAD" ? null : body.slice(start, end + 1),
      { status: 206, headers }
    );
  },
};
