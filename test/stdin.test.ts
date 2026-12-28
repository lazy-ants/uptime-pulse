import { test } from "node:test";
import assert from "node:assert/strict";
import { parseUrlList } from "../src/stdin.js";

test("ignores blank lines, comments and CRLF", () => {
  const text = "# prod\r\nhttps://a.test\n\n  https://b.test  # api\n";
  assert.deepEqual(parseUrlList(text), ["https://a.test", "https://b.test"]);
});

test("empty input gives an empty list", () => {
  assert.deepEqual(parseUrlList(""), []);
});

test("keeps a # that is part of the URL", () => {
  assert.deepEqual(parseUrlList("https://a.test/#/login # the app\n  # note\n#x"), ["https://a.test/#/login"]);
});
