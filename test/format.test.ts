import { test } from "node:test";
import assert from "node:assert/strict";
import { formatTable, summarize } from "../src/format.js";
import type { CheckResult } from "../src/types.js";

const sample: CheckResult[] = [
  { url: "https://a.test", status: "up", httpStatus: 200, latencyMs: 12, attempts: 1 },
  { url: "https://b.test", status: "down", httpStatus: null, latencyMs: 500, attempts: 2, error: "timeout" },
];

test("formatTable aligns columns", () => {
  const out = formatTable(sample).split("\n");
  assert.equal(out.length, 3);
  assert.match(out[0]!, /^STATUS\s+CODE\s+LATENCY\s+URL$/);
  assert.match(out[2]!, /^DOWN\s+-\s+500ms\s+https:\/\/b\.test$/);
});

test("summarize counts up targets", () => {
  assert.equal(summarize(sample), "1/2 up");
  assert.equal(summarize([]), "0/0 up");
});
