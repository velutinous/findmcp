import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "../lib/protocol.js";
import { createTools } from "../lib/tools.js";
import { fixture, cleanup } from "./helper.js";
import { realpathSync } from "node:fs";

function serverOn(files) {
  const root = realpathSync(fixture(files));
  const server = createServer({ info: { name: "findmcp", version: "test" }, tools: createTools({ root }) });
  return { server, root, done: () => cleanup(root) };
}

// A legacy-era call: initialize first, then requests without _meta.
const legacyCall = (server, name, args) =>
  server.handle({ jsonrpc: "2.0", id: 2, method: "tools/call", params: { name, arguments: args } });

async function init(server) {
  await server.handle({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {} } });
}

test("initialize agrees a protocol version and advertises tools", async () => {
  const { server, done } = serverOn({ "a.md": "hello" });
  try {
    const r = await server.handle({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {} } });
    assert.equal(r.result.protocolVersion, "2025-06-18");
    assert.ok(r.result.capabilities.tools);
    const list = await server.handle({ jsonrpc: "2.0", id: 2, method: "tools/list" });
    assert.deepEqual(list.result.tools.map((t) => t.name), ["search_files", "grep_files", "list_files", "read_file"]);
  } finally {
    done();
  }
});

test("search_files returns ranked results as text and data", async () => {
  const { server, done } = serverOn({ "refunds.md": "refund within thirty days", "ship.md": "ships worldwide" });
  try {
    await init(server);
    const r = await legacyCall(server, "search_files", { query: "refund days" });
    assert.equal(r.result.isError, false);
    assert.equal(r.result.structuredContent.results[0].path, "refunds.md");
    assert.ok(r.result.content[0].text.includes("refunds.md"));
  } finally {
    done();
  }
});

test("grep_files finds exact lines; list_files lists; read_file reads", async () => {
  const { server, done } = serverOn({ "a.js": "const x = 1;\nTODO fix\n", "b.md": "doc" });
  try {
    await init(server);
    const g = await legacyCall(server, "grep_files", { pattern: "TODO" });
    assert.equal(g.result.structuredContent.matches[0].path, "a.js");
    const l = await legacyCall(server, "list_files", { glob: "*.md" });
    assert.deepEqual(l.result.structuredContent.files, ["b.md"]);
    const rd = await legacyCall(server, "read_file", { path: "a.js" });
    assert.ok(rd.result.structuredContent.content.includes("const x = 1;"));
  } finally {
    done();
  }
});

test("read_file refuses a path outside the folder", async () => {
  const { server, done } = serverOn({ "a.md": "x" });
  try {
    await init(server);
    const r = await legacyCall(server, "read_file", { path: "../../../etc/passwd" });
    assert.equal(r.result.isError, true);
    assert.ok(/outside/i.test(r.result.content[0].text));
  } finally {
    done();
  }
});

test("bad arguments and unknown tools are reported, not thrown", async () => {
  const { server, done } = serverOn({ "a.md": "x" });
  try {
    await init(server);
    const missing = await legacyCall(server, "search_files", {}); // query required
    assert.equal(missing.result.isError, true);
    const unknown = await server.handle({ jsonrpc: "2.0", id: 9, method: "tools/call", params: { name: "delete_everything", arguments: {} } });
    assert.equal(unknown.error.code, -32602);
  } finally {
    done();
  }
});

test("the modern stateless era works without a handshake", async () => {
  const { server, done } = serverOn({ "a.md": "modern content here" });
  try {
    const meta = { "io.modelcontextprotocol/protocolVersion": "2026-07-28", "io.modelcontextprotocol/clientCapabilities": {} };
    const r = await server.handle({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "list_files", arguments: {}, _meta: meta } });
    assert.equal(r.result.isError, false);
    assert.deepEqual(r.result.structuredContent.files, ["a.md"]);
  } finally {
    done();
  }
});
