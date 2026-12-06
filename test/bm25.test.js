import { test } from "node:test";
import assert from "node:assert/strict";
import { buildIndex, search } from "../lib/bm25.js";

const docs = [
  { id: "cats", text: "cats are small domestic animals that purr and hunt mice" },
  { id: "dogs", text: "dogs are loyal animals that bark and fetch" },
  { id: "space", text: "the rocket reached orbit around the distant planet" },
  { id: "mixed", text: "animals animals animals and a single rocket" },
];

test("search ranks the document about the query first", () => {
  const index = buildIndex(docs);
  const hits = search(index, "domestic cats that purr");
  assert.equal(hits[0].id, "cats");
});

test("a rarer term outweighs a common one (idf)", () => {
  const index = buildIndex(docs);
  // "animals" is in 3 docs; "rocket" in 2 — so a rocket hit is worth more than an animals hit.
  const hits = search(index, "animals rocket");
  assert.equal(hits[0].id, "mixed"); // the only doc with both terms
  const rank = (id) => hits.findIndex((h) => h.id === id);
  // "space" (rocket only) outranks "cats" (animals only), because rocket's idf is higher.
  assert.ok(rank("space") !== -1 && rank("cats") !== -1);
  assert.ok(rank("space") < rank("cats"));
});

test("term frequency saturates rather than growing without bound", () => {
  const index = buildIndex([
    { id: "once", text: "alpha beta gamma delta" },
    { id: "many", text: "alpha alpha alpha alpha alpha beta gamma delta epsilon zeta eta" },
  ]);
  const hits = search(index, "alpha");
  const once = hits.find((h) => h.id === "once").score;
  const many = hits.find((h) => h.id === "many").score;
  // "many" repeats alpha five times but is much longer; saturation + length keep it from dominating.
  assert.ok(many < once * 5, "frequency should not scale linearly");
});

test("prefix matching finds a longer word from a short query", () => {
  const index = buildIndex(docs);
  const hits = search(index, "domest"); // no document literally contains "domest"
  assert.equal(hits[0].id, "cats");
});

test("an empty or unknown query returns nothing", () => {
  const index = buildIndex(docs);
  assert.deepEqual(search(index, "   "), []);
  assert.deepEqual(search(index, "xylophone"), []);
});

test("results report which query terms matched and respect the limit", () => {
  const index = buildIndex(docs);
  const hits = search(index, "animals rocket", { limit: 2 });
  assert.ok(hits.length <= 2);
  assert.ok(hits[0].terms.length >= 1);
});

test("ordering is stable across repeated searches", () => {
  const index = buildIndex(docs);
  const a = search(index, "animals that").map((h) => h.id);
  const b = search(index, "animals that").map((h) => h.id);
  assert.deepEqual(a, b);
});
