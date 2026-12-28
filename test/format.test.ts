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
  assert.match(out[0]!, /^STATUS\s+CODE\s+LATENCY\s+URL\s+ERROR$/);
  assert.match(out[2]!, /^DOWN\s+-\s+500ms\s+https:\/\/b\.test\s+timeout$/);
});

test("summarize counts up targets", () => {
  assert.equal(summarize(sample), "1/2 up");
  assert.equal(summarize([]), "0/0 up");
});

test("table says why a site is down, and has no such column when all are up", () => {
  const up = { url: "https://a.test", status: "up", httpStatus: 200, latencyMs: 12, attempts: 1 } as const;
  const down = { ...up, url: "https://b.test/long", status: "down", httpStatus: null, error: "certificate\nhas expired:\n" } as const;
  assert.doesNotMatch(formatTable([up]), /ERROR/);
  const lines = formatTable([up, down]).split("\n");
  assert.equal(lines.length, 3, "an error text with line breaks stays on its row");
  assert.equal(lines[0], "STATUS  CODE  LATENCY  URL                  ERROR");
  assert.equal(lines[1], "UP      200   12ms     https://a.test");
  assert.equal(lines[2], "DOWN    -     12ms     https://b.test/long  certificate has expired:");
});
