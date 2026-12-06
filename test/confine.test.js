import { test } from "node:test";
import assert from "node:assert/strict";
import { realRoot, within, confine, confineFile, Outside } from "../lib/confine.js";
import { fixture, cleanup } from "./helper.js";
import { realpathSync, symlinkSync } from "node:fs";
import { join } from "node:path";

test("within recognises the root and its descendants, not siblings", () => {
  assert.equal(within("/a/b/c", "/a/b"), true);
  assert.equal(within("/a/b", "/a/b"), true);
  assert.equal(within("/a/bc", "/a/b"), false); // prefix but not inside
});

test("confine resolves a relative path inside the root", () => {
  const root = realpathSync(fixture({ "docs/a.md": "x" }));
  try {
    assert.equal(confine("docs/a.md", root), join(root, "docs/a.md"));
  } finally {
    cleanup(root);
  }
});

test("confine rejects traversal and absolute escapes", () => {
  const root = realpathSync(fixture({ "a.md": "x" }));
  try {
    assert.throws(() => confine("../secret", root), Outside);
    assert.throws(() => confine("/etc/passwd", root), Outside);
    assert.throws(() => confine("missing.md", root), Outside); // does not exist
  } finally {
    cleanup(root);
  }
});

test("confine follows a symlink and refuses one pointing outside", () => {
  const outside = realpathSync(fixture({ "secret.txt": "nope" }));
  const root = realpathSync(fixture({ "a.md": "x" }));
  try {
    symlinkSync(join(outside, "secret.txt"), join(root, "link.txt"));
    assert.throws(() => confine("link.txt", root), Outside);
  } finally {
    cleanup(root);
    cleanup(outside);
  }
});

test("confineFile rejects a directory", () => {
  const root = realpathSync(fixture({ "docs/a.md": "x" }));
  try {
    assert.throws(() => confineFile("docs", root), Outside);
    assert.equal(confineFile("docs/a.md", root), join(root, "docs/a.md"));
  } finally {
    cleanup(root);
  }
});

test("realRoot throws Outside for a missing folder", () => {
  assert.throws(() => realRoot("/no/such/folder/here"), Outside);
});
