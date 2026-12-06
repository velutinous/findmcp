import { test } from "node:test";
import assert from "node:assert/strict";
import { snippet, highlightRanges } from "../lib/snippet.js";
import { tokenize } from "../lib/tokenize.js";

const text = ["# Intro", "", "The refund policy is thirty days.", "Contact support for help.", "Shipping is separate."].join("\n");

test("snippet picks the line matching the most query terms", () => {
  const s = snippet(text, tokenize("refund policy"));
  assert.equal(s.line, 3);
  assert.ok(s.text.includes("refund policy"));
});

test("snippet returns context lines when asked", () => {
  const s = snippet(text, tokenize("support help"), { context: 1 });
  assert.equal(s.line, 4);
  assert.deepEqual(s.before, ["The refund policy is thirty days."]);
  assert.deepEqual(s.after, ["Shipping is separate."]);
});

test("with no query match, snippet falls back to the first non-empty line", () => {
  const s = snippet(text, tokenize("xylophone"));
  assert.equal(s.line, 1);
  assert.equal(s.text, "# Intro");
});

test("highlightRanges finds and merges matching spans, case-insensitively", () => {
  const ranges = highlightRanges("Refund the refund", ["refund"]);
  assert.deepEqual(ranges, [[0, 6], [11, 17]]);
});

test("snippet returns null for empty text", () => {
  assert.equal(snippet("", tokenize("anything")), null);
});
