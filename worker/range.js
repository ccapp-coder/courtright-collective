/**
 * Range header parsing for the clip Worker.
 *
 * Kept separate from the Worker entry so it can be tested on its own, with
 * no Workers runtime and no network.
 *
 * Three outcomes, and the difference between the last two matters:
 *
 *   null                     the header is absent or its syntax is invalid.
 *                            RFC 9110 says a recipient MUST ignore a Range
 *                            header with invalid syntax, so the caller
 *                            serves the whole file with 200.
 *   { unsatisfiable: true }  the syntax is fine but the bytes are not there,
 *                            so the caller answers 416.
 *   { start, end }           inclusive byte offsets, both within the file.
 */

/**
 * @param {string | null | undefined} header the raw Range header
 * @param {number} total size of the file in bytes
 * @returns {{start: number, end: number} | {unsatisfiable: true} | null}
 */
export function parseRange(header, total) {
  if (typeof header !== "string") return null;

  const m = /^bytes=(.*)$/i.exec(header.trim());
  if (!m) return null;

  const spec = m[1].trim();
  if (spec === "") return null;

  /* More than one range is legal and would need a multipart/byteranges
     reply. Nothing we serve asks for that, and a server is allowed to
     answer the whole file instead, so treat it as "ignore". */
  if (spec.includes(",")) return null;

  /* An empty or non-integer file size cannot satisfy anything. */
  if (!Number.isInteger(total) || total < 0) return { unsatisfiable: true };

  const dash = spec.indexOf("-");
  if (dash < 0) return null;

  const rawStart = spec.slice(0, dash).trim();
  const rawEnd = spec.slice(dash + 1).trim();

  /* bytes=-N, the last N bytes. */
  if (rawStart === "") {
    if (!/^\d+$/.test(rawEnd)) return null;
    const suffix = Number(rawEnd);
    /* bytes=-0 asks for nothing, which cannot be satisfied. */
    if (suffix === 0) return { unsatisfiable: true };
    if (total === 0) return { unsatisfiable: true };
    const start = Math.max(0, total - suffix);
    return { start, end: total - 1 };
  }

  if (!/^\d+$/.test(rawStart)) return null;
  const start = Number(rawStart);

  /* bytes=N-, from N to the end. */
  if (rawEnd === "") {
    if (start >= total) return { unsatisfiable: true };
    return { start, end: total - 1 };
  }

  /* bytes=N-M, inclusive. */
  if (!/^\d+$/.test(rawEnd)) return null;
  let end = Number(rawEnd);

  /* A last-byte-pos before the first is invalid syntax, so it is ignored
     rather than refused. */
  if (end < start) return null;

  if (start >= total) return { unsatisfiable: true };
  if (end >= total) end = total - 1;

  return { start, end };
}

/**
 * Content-Range value for a 416, which tells the client the real size so it
 * can ask again sensibly.
 * @param {number} total
 * @returns {string}
 */
export function unsatisfiedRange(total) {
  return `bytes */${total}`;
}

/**
 * Content-Range value for a 206.
 * @param {number} start
 * @param {number} end
 * @param {number} total
 * @returns {string}
 */
export function contentRange(start, end, total) {
  return `bytes ${start}-${end}/${total}`;
}
