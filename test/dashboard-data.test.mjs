import test from "node:test";
import assert from "node:assert/strict";
import { asUtc, readAgain } from "../lib/dashboard-data.js";

test("a time without a zone is read as UTC, and one with a zone stays as it is", () => {
  assert.equal(asUtc("2026-12-31T14:38:02.191794"), "2026-12-31T14:38:02.191794Z");
  assert.equal(Date.parse(asUtc("2026-12-31T14:38:02")), Date.UTC(2026, 11, 31, 14, 38, 2));
  for (const time of ["2026-12-31T14:38:02Z", "2026-12-31T14:38:02+00:00", "2026-12-31T20:08:02+0530"]) assert.equal(asUtc(time), time);
});

test("a read that fails is made again, and one that works is not", async () => {
  const run = async (...results) => {
    let calls = 0;
    const last = await readAgain(async () => results[calls++], [0, 0]);
    return [calls, last];
  };
  const ok = { data: [1], error: null }, failed = { data: null, error: { message: "lock" } };
  assert.deepEqual(await run(ok), [1, ok]);
  assert.deepEqual(await run(failed, ok), [2, ok]);
  assert.deepEqual(await run(failed, failed, failed), [3, failed]);
});
