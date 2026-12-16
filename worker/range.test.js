import test from "node:test";
import assert from "node:assert/strict";
import { parseRange, contentRange, unsatisfiedRange } from "./range.js";

const TOTAL = 1000;

test("no header is ignored, caller serves the whole file", () => {
  assert.equal(parseRange(null, TOTAL), null);
  assert.equal(parseRange(undefined, TOTAL), null);
  assert.equal(parseRange("", TOTAL), null);
});

test("bytes=start-end", () => {
  assert.deepEqual(parseRange("bytes=0-99", TOTAL), { start: 0, end: 99 });
  assert.deepEqual(parseRange("bytes=0-1", TOTAL), { start: 0, end: 1 });
  assert.deepEqual(parseRange("bytes=500-600", TOTAL), { start: 500, end: 600 });
});

test("the two byte request Safari opens with", () => {
  const r = parseRange("bytes=0-1", TOTAL);
  assert.deepEqual(r, { start: 0, end: 1 });
  assert.equal(r.end - r.start + 1, 2);
});

test("bytes=start- runs to the last byte", () => {
  assert.deepEqual(parseRange("bytes=100-", TOTAL), { start: 100, end: 999 });
  assert.deepEqual(parseRange("bytes=0-", TOTAL), { start: 0, end: 999 });
  assert.deepEqual(parseRange("bytes=999-", TOTAL), { start: 999, end: 999 });
});

test("bytes=-suffix takes the last n bytes", () => {
  assert.deepEqual(parseRange("bytes=-100", TOTAL), { start: 900, end: 999 });
  assert.deepEqual(parseRange("bytes=-1", TOTAL), { start: 999, end: 999 });
});

test("a suffix longer than the file is the whole file, not an error", () => {
  assert.deepEqual(parseRange("bytes=-99999", TOTAL), { start: 0, end: 999 });
});

test("an end past the last byte is clamped", () => {
  assert.deepEqual(parseRange("bytes=900-99999", TOTAL), { start: 900, end: 999 });
  assert.deepEqual(parseRange("bytes=0-1000", TOTAL), { start: 0, end: 999 });
});

test("a start at or past the end cannot be satisfied", () => {
  assert.deepEqual(parseRange("bytes=1000-", TOTAL), { unsatisfiable: true });
  assert.deepEqual(parseRange("bytes=999999999-", TOTAL), { unsatisfiable: true });
  assert.deepEqual(parseRange("bytes=1000-1001", TOTAL), { unsatisfiable: true });
});

test("bytes=-0 asks for nothing and cannot be satisfied", () => {
  assert.deepEqual(parseRange("bytes=-0", TOTAL), { unsatisfiable: true });
});

test("an empty file satisfies nothing", () => {
  assert.deepEqual(parseRange("bytes=0-", 0), { unsatisfiable: true });
  assert.deepEqual(parseRange("bytes=-1", 0), { unsatisfiable: true });
});

test("invalid syntax is ignored rather than refused", () => {
  for (const bad of [
    "bytes=",
    "bytes=abc-def",
    "bytes=-",
    "items=0-99",
    "0-99",
    "bytes=1.5-2",
    "bytes=-1.5",
    "bytes=--5",
  ]) {
    assert.equal(parseRange(bad, TOTAL), null, `expected ${bad} to be ignored`);
  }
});

test("an end before the start is invalid syntax, so ignored", () => {
  assert.equal(parseRange("bytes=500-100", TOTAL), null);
});

test("multiple ranges fall back to the whole file", () => {
  assert.equal(parseRange("bytes=0-10,20-30", TOTAL), null);
});

test("case and whitespace are tolerated", () => {
  assert.deepEqual(parseRange("BYTES=0-9", TOTAL), { start: 0, end: 9 });
  assert.deepEqual(parseRange("  bytes= 0 - 9 ", TOTAL), { start: 0, end: 9 });
});

test("non-string headers are ignored", () => {
  /* Callers read the header off a Headers object, so these cannot happen in
     the Worker. The guard is there so a bad call degrades to a 200 rather
     than throwing, and this pins that down. */
  assert.equal(parseRange(/** @type {any} */ (42), TOTAL), null);
  assert.equal(parseRange(/** @type {any} */ ({}), TOTAL), null);
});

test("header formatting", () => {
  assert.equal(contentRange(0, 1, 155352), "bytes 0-1/155352");
  assert.equal(contentRange(900, 999, 1000), "bytes 900-999/1000");
  assert.equal(unsatisfiedRange(155352), "bytes */155352");
});

test("every range returned is inside the file and non-empty", () => {
  const sizes = [1, 2, 999, 1000, 155352];
  const specs = ["bytes=0-1", "bytes=0-", "bytes=-1", "bytes=-5", "bytes=10-20", "bytes=0-99999"];
  for (const total of sizes) {
    for (const spec of specs) {
      const r = parseRange(spec, total);
      if (r === null || "unsatisfiable" in r) continue;
      assert.ok(r.start >= 0, `${spec}/${total} start below zero`);
      assert.ok(r.end < total, `${spec}/${total} end past the file`);
      assert.ok(r.start <= r.end, `${spec}/${total} empty range`);
    }
  }
});
