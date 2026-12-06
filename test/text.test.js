import { test } from "node:test";
import assert from "node:assert/strict";
import { looksLikeText, htmlToText, readText, looksBinaryByName, TooLarge, NotText } from "../lib/text.js";

test("looksLikeText rejects a NUL byte and accepts plain text", () => {
  assert.equal(looksLikeText(Buffer.from("hello world\n")), true);
  assert.equal(looksLikeText(Buffer.from([104, 105, 0, 1, 2])), false);
  assert.equal(looksLikeText(Buffer.from("")), true);
});

test("looksBinaryByName flags known binary extensions", () => {
  assert.equal(looksBinaryByName("logo.PNG"), true);
  assert.equal(looksBinaryByName("notes.md"), false);
});

test("htmlToText drops scripts and styles and keeps readable words", () => {
  const html = "<html><head><style>b{color:red}</style></head><body><h1>Title</h1><script>evil()</script><p>Hello&nbsp;world &amp; more</p></body></html>";
  const text = htmlToText(html);
  assert.ok(text.includes("Title"));
  assert.ok(text.includes("Hello world & more"));
  assert.ok(!text.includes("evil"));
  assert.ok(!text.includes("color:red"));
});

test("htmlToText keeps words apart across tags", () => {
  assert.equal(htmlToText("<p>one</p><p>two</p>").replace(/\s+/g, " ").trim(), "one two");
});

test("htmlToText decodes numeric entities", () => {
  assert.ok(htmlToText("<p>A&#38;B &#x41;</p>").includes("A&B A"));
});

test("readText reduces HTML and reads plain files via injected reader", () => {
  const read = (p) => Buffer.from(p.endsWith(".html") ? "<p>Hi <b>there</b></p>" : "plain text");
  assert.equal(readText("a.html", { read }).trim(), "Hi there");
  assert.equal(readText("a.txt", { read }), "plain text");
});

test("readText throws TooLarge and NotText", () => {
  const big = (_) => Buffer.alloc(100);
  assert.throws(() => readText("x", { read: big, maxBytes: 10 }), TooLarge);
  const binary = (_) => Buffer.from([0, 1, 2, 0]);
  assert.throws(() => readText("x", { read: binary }), NotText);
});
