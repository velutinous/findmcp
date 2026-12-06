import { test } from "node:test";
import assert from "node:assert/strict";
import { tokenize, fold, stem, STOP_WORDS } from "../lib/tokenize.js";

test("fold lowercases and strips accents", () => {
  assert.equal(fold("Crème BRÛLÉE"), "creme brulee");
  assert.equal(fold("naïve Café"), "naive cafe");
});

test("tokenize splits on non-word characters and drops stop words", () => {
  assert.deepEqual(tokenize("The quick, brown fox!"), ["quick", "brown", "fox"]);
  assert.ok(STOP_WORDS.has("the"));
});

test("stemming joins plurals and verb forms", () => {
  // Same stem means the query term and the document term will meet.
  assert.equal(stem("running"), stem("runs"));
  assert.equal(stem("documents"), stem("document"));
  assert.equal(stem("parties"), stem("party"));
  assert.equal(stem("classes"), stem("class"));
});

test("stemming leaves short words and double-s alone", () => {
  assert.equal(stem("is"), "is");
  assert.equal(stem("class"), "class"); // not "clas"
});

test("tokenize can be told to keep stop words and skip stemming", () => {
  assert.deepEqual(tokenize("the cats", { stop: false, stemming: false }), ["the", "cats"]);
});

test("numbers survive tokenisation", () => {
  assert.deepEqual(tokenize("version 2 and 3.1"), ["version", "2", "3", "1"]);
});
