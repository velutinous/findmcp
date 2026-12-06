#!/usr/bin/env node
/**
 * findmcp on the command line, and as an MCP server.
 *
 *   findmcp                     start the MCP server (talks to an assistant over stdio)
 *   findmcp search <query...>   rank the files in this folder for a query
 *   findmcp grep <pattern>      find exact lines (add --regex, --word)
 *   findmcp list [glob]         list the files this server can see
 *   findmcp read <path>         print one file
 *
 * Common options: --root DIR (folder to search, default this one or $FINDMCP_ROOT),
 * --limit N, --context N, --glob GLOB, --json.
 */
import { realRoot, Outside } from "../lib/confine.js";
import { buildCorpus, searchCorpus } from "../lib/corpus.js";
import { grep, BadPattern } from "../lib/grep.js";
import { walk, anyGlob } from "../lib/walk.js";
import { confineFile } from "../lib/confine.js";
import { readText } from "../lib/text.js";

const HELP = `findmcp — search and read a local folder, for you and for an AI assistant.

  findmcp                     start the MCP server (for Claude Desktop, Claude Code, …)
  findmcp search <query...>   rank this folder's files for a query (BM25)
  findmcp grep <pattern>      find exact lines; --regex, --word, --ignore-case/--case
  findmcp list [glob]         list the files, optionally matching a glob
  findmcp read <path>         print one text file

Options: --root DIR  --limit N  --context N  --glob GLOB  --json

Add to Claude Code:  claude mcp add findmcp -- npx -y github:velutinous/findmcp
The server reads only the folder it starts in (or $FINDMCP_ROOT); it never writes.`;

function parse(argv) {
  const opts = { _: [], glob: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--root") opts.root = argv[++i];
    else if (a === "--limit") opts.limit = Number(argv[++i]);
    else if (a === "--context") opts.context = Number(argv[++i]);
    else if (a === "--glob") opts.glob.push(argv[++i]);
    else if (a === "--regex") opts.regex = true;
    else if (a === "--word") opts.word = true;
    else if (a === "--case") opts.ignoreCase = false;
    else if (a === "--ignore-case") opts.ignoreCase = true;
    else if (a === "--json") opts.json = true;
    else if (a === "--help" || a === "-h") opts.help = true;
    else opts._.push(a);
  }
  return opts;
}

async function main() {
  const command = process.argv[2];
  const commands = new Set(["search", "grep", "list", "read", "serve"]);
  if (process.argv.includes("--help") || process.argv.includes("-h")) return void console.log(HELP);

  // No subcommand: be the MCP server. Standard output then carries protocol messages only.
  if (!command || !commands.has(command)) {
    if (command) return fail(`Unknown command "${command}". Run findmcp --help.`);
    const { findmcp } = await import("../lib/server.js");
    const { serve } = await import("../lib/stdio.js");
    console.log = console.error;
    await serve(findmcp(), { input: process.stdin, output: process.stdout });
    return;
  }

  const opts = parse(process.argv.slice(3));
  let root;
  try {
    root = realRoot(opts.root || process.env.FINDMCP_ROOT || process.cwd());
  } catch (error) {
    return fail(error instanceof Outside ? error.message : String(error));
  }

  if (command === "search") {
    const query = opts._.join(" ").trim();
    if (!query) return fail("Give something to search for: findmcp search <query>");
    const corpus = buildCorpus(root, { include: opts.glob.length ? opts.glob : undefined });
    const results = searchCorpus(corpus, query, { limit: opts.limit || 10, context: opts.context || 0 });
    if (opts.json) return void console.log(JSON.stringify({ query, files_searched: corpus.files.length, results }, null, 2));
    if (!results.length) return void console.log(`No files matched "${query}" among ${corpus.files.length} searched.`);
    for (const r of results) {
      console.log(`${bold(r.path)}:${r.line}  ${dim(`score ${r.score}`)}`);
      for (const line of r.snippet.split("\n")) console.log(`  ${line}`);
      console.log("");
    }
  } else if (command === "grep") {
    const pattern = opts._[0];
    if (!pattern) return fail("Give a pattern: findmcp grep <pattern>");
    let out;
    try {
      out = grep(root, pattern, { regex: opts.regex, word: opts.word, ignoreCase: opts.ignoreCase !== false, include: opts.glob.length ? opts.glob : undefined, context: opts.context || 0, maxMatches: opts.limit || 500 });
    } catch (error) {
      return fail(error instanceof BadPattern ? error.message : String(error));
    }
    if (opts.json) return void console.log(JSON.stringify(out, null, 2));
    for (const m of out.matches) console.log(`${bold(m.path)}:${m.line}:${m.column}: ${m.text}`);
    if (out.truncated) console.log(dim(`… stopped at ${opts.limit || 500} matches.`));
    if (!out.matches.length) console.log(`No lines matched in ${out.files} files.`);
  } else if (command === "list") {
    const glob = opts._[0];
    const files = walk(root, { accept: glob ? anyGlob([glob]) : undefined });
    if (opts.json) return void console.log(JSON.stringify({ files: [...files], count: files.length }, null, 2));
    for (const f of files) console.log(f);
    console.error(dim(`${files.length} file${files.length === 1 ? "" : "s"}`));
  } else if (command === "read") {
    const path = opts._[0];
    if (!path) return fail("Give a file to read: findmcp read <path>");
    let real;
    try {
      real = confineFile(path, root);
    } catch (error) {
      return fail(error instanceof Outside ? error.message : String(error));
    }
    console.log(readText(real, { maxBytes: 5_000_000 }));
  }
}

const isTTY = process.stdout.isTTY;
const bold = (s) => (isTTY ? `\x1b[1m${s}\x1b[0m` : s);
const dim = (s) => (isTTY ? `\x1b[2m${s}\x1b[0m` : s);
function fail(message) {
  console.error(message);
  process.exitCode = 1;
}

main().catch((error) => {
  console.error(error?.stack || String(error));
  process.exitCode = 1;
});
