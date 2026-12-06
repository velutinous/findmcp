import { test } from "node:test";
import assert from "node:assert/strict";
import { walk, globber, anyGlob } from "../lib/walk.js";
import { fixture, cleanup } from "./helper.js";

test("globber handles *, ?, ** and alternation", () => {
  assert.equal(globber("*.md")("intro.md"), true);
  assert.equal(globber("*.md")("src/intro.md"), false);
  assert.equal(globber("src/**/*.js")("src/a/b/c.js"), true);
  assert.equal(globber("src/**/*.js")("lib/a.js"), false);
  assert.equal(globber("file?.txt")("file1.txt"), true);
  assert.equal(globber("*.{js,ts}")("a.ts"), true);
  assert.equal(globber("*.{js,ts}")("a.css"), false);
});

test("walk lists text files and skips noise folders, binaries and dotfiles", () => {
  const root = fixture({
    "a.md": "x",
    "src/b.js": "y",
    "node_modules/pkg/index.js": "z",
    ".git/config": "nope",
    ".env": "secret",
    "logo.png": "binary",
    ".hidden/c.txt": "nope",
  });
  try {
    const files = walk(root);
    assert.deepEqual(files, ["a.md", "src/b.js"]);
  } finally {
    cleanup(root);
  }
});

test("walk honours an accept filter and reports truncation", () => {
  const root = fixture({ "a.md": "1", "b.md": "2", "c.txt": "3" });
  try {
    assert.deepEqual(walk(root, { accept: anyGlob(["*.md"]) }), ["a.md", "b.md"]);
    const capped = walk(root, { maxFiles: 2 });
    assert.equal(capped.length, 2);
    assert.equal(capped.truncated, true);
  } finally {
    cleanup(root);
  }
});
