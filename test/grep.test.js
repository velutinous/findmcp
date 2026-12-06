import { test } from "node:test";
import assert from "node:assert/strict";
import { grep, buildRegex, BadPattern } from "../lib/grep.js";
import { fixture, cleanup } from "./helper.js";
import { realpathSync } from "node:fs";

const make = () =>
  realpathSync(
    fixture({
      "a.js": "const TODO = 1;\nfunction run() {}\n// todo: later\n",
      "b.md": "A heading\nSee function run for details.\n",
      "c.txt": "nothing to see here\n",
    }),
  );

test("grep finds literal matches with path, line and column", () => {
  const root = make();
  try {
    const { matches } = grep(root, "function run");
    assert.equal(matches.length, 2);
    const a = matches.find((m) => m.path === "a.js");
    assert.equal(a.line, 2);
    assert.equal(a.column, 1);
  } finally {
    cleanup(root);
  }
});

test("grep is case-insensitive by default and case-sensitive on request", () => {
  const root = make();
  try {
    assert.equal(grep(root, "todo").matches.length, 2); // TODO and todo
    assert.equal(grep(root, "todo", { ignoreCase: false }).matches.length, 1); // only lowercase
  } finally {
    cleanup(root);
  }
});

test("grep supports regular expressions and whole-word matching", () => {
  const root = make();
  try {
    assert.ok(grep(root, "func\\w+", { regex: true }).matches.length >= 2);
    assert.equal(grep(root, "run", { word: true }).matches.length, 2); // "run" the word, not inside another
  } finally {
    cleanup(root);
  }
});

test("grep restricts to a glob and returns context", () => {
  const root = make();
  try {
    const only = grep(root, "run", { include: ["*.md"] });
    assert.ok(only.matches.every((m) => m.path.endsWith(".md")));
    const ctx = grep(root, "function run", { include: ["a.js"], context: 1 });
    assert.deepEqual(ctx.matches[0].before, ["const TODO = 1;"]);
  } finally {
    cleanup(root);
  }
});

test("grep stops at maxMatches and marks truncation", () => {
  const root = make();
  try {
    const out = grep(root, "o", { maxMatches: 1 });
    assert.equal(out.matches.length, 1);
    assert.equal(out.truncated, true);
  } finally {
    cleanup(root);
  }
});

test("buildRegex escapes literals and reports a bad expression", () => {
  assert.ok(buildRegex("a.b", { regex: false }).test("a.b"));
  assert.ok(!buildRegex("a.b", { regex: false }).test("axb")); // the dot was escaped
  assert.throws(() => buildRegex("(unclosed", { regex: true }), BadPattern);
});
