import { test } from "node:test";
import assert from "node:assert/strict";
import { buildCorpus, searchCorpus } from "../lib/corpus.js";
import { fixture, cleanup } from "./helper.js";
import { realpathSync } from "node:fs";

const make = () =>
  realpathSync(
    fixture({
      "refunds.md": "# Refunds\nCustomers may request a refund within thirty days of purchase.",
      "shipping.md": "# Shipping\nOrders ship within two business days worldwide.",
      "page.html": "<html><body><h1>Returns</h1><p>Our refund window is generous.</p><script>x()</script></body></html>",
      "logo.png": "\u0000\u0001binary",
    }),
  );

test("buildCorpus reads text files, reduces HTML, and skips binaries", () => {
  const root = make();
  try {
    const corpus = buildCorpus(root);
    assert.deepEqual(corpus.files.sort(), ["page.html", "refunds.md", "shipping.md"]);
    assert.ok(!corpus.text.get("page.html").includes("x()")); // script stripped
    assert.ok(corpus.text.get("page.html").includes("Returns"));
  } finally {
    cleanup(root);
  }
});

test("searchCorpus ranks the right file and attaches a snippet with a line number", () => {
  const root = make();
  try {
    const corpus = buildCorpus(root);
    const hits = searchCorpus(corpus, "refund within days", { limit: 3 });
    assert.equal(hits[0].path, "refunds.md");
    assert.ok(hits[0].line >= 1);
    assert.ok(hits[0].snippet.toLowerCase().includes("refund"));
    assert.ok(typeof hits[0].score === "number");
  } finally {
    cleanup(root);
  }
});

test("buildCorpus restricts to include globs", () => {
  const root = make();
  try {
    const corpus = buildCorpus(root, { include: ["*.md"] });
    assert.deepEqual(corpus.files.sort(), ["refunds.md", "shipping.md"]);
  } finally {
    cleanup(root);
  }
});
