/**
 * The tools findmcp offers an assistant. All four are read-only and confined to the
 * root the server was started in: searching, grepping, listing and reading files.
 * Each returns readable text for the model plus the same result as structured data.
 */
import { readFileSync } from "node:fs";
import { relative, sep } from "node:path";
import { ToolError } from "./protocol.js";
import { realRoot, confineFile, Outside } from "./confine.js";
import { buildCorpus, searchCorpus } from "./corpus.js";
import { grep as grepFiles, BadPattern } from "./grep.js";
import { walk, anyGlob } from "./walk.js";
import { readText, TooLarge, NotText } from "./text.js";

const refuse = (error) => {
  if (error instanceof Outside || error instanceof BadPattern) throw new ToolError(error.message);
  throw error;
};

const pathList = (items) => (items.length ? items.join("\n") : "(none)");

/**
 * @param {object} [options]
 * @param {string} [options.root] folder to serve (default FINDMCP_ROOT or cwd)
 * @param {NodeJS.ProcessEnv} [options.env]
 * @param {string} [options.cwd]
 * @param {number} [options.maxBytes] per-file read limit
 * @param {number} [options.maxFiles] cap on files walked
 */
export function createTools({ env = process.env, cwd = process.cwd(), root, maxBytes, maxFiles } = {}) {
  const base = realRoot(root || env.FINDMCP_ROOT || cwd, cwd);
  // The index is built lazily on first use and reused: most sessions search the same folder many times.
  let corpus = null;
  const index = () => (corpus ||= buildCorpus(base, { maxBytes, maxFiles }));

  return [
    {
      name: "search_files",
      title: "Search files by meaning",
      description:
        "Find the files in this folder most relevant to a query, ranked best first with BM25 — the scoring behind most search engines. Good for questions like \"where is logging configured\" or \"notes about the refund policy\": it weighs rarer words more and corrects for file length, so a short exact match is not buried by a long one. HTML is searched as its readable text. Returns each file's path, a score, and the best matching line with its number. Read-only.",
      inputSchema: {
        type: "object",
        properties: {
          query: { type: "string", minLength: 1, maxLength: 1000, description: "What to look for, in words. Several terms rank higher when they appear together." },
          limit: { type: "integer", minimum: 1, maximum: 100, description: "How many files to return (default 10)." },
          context: { type: "integer", minimum: 0, maximum: 10, description: "Lines of surrounding context to include with each matching line (default 0)." },
        },
        required: ["query"],
        additionalProperties: false,
      },
      outputSchema: {
        type: "object",
        properties: {
          query: { type: "string" },
          results: {
            type: "array",
            items: { type: "object", properties: { path: { type: "string" }, score: { type: "number" }, line: { type: "integer" }, snippet: { type: "string" } }, required: ["path", "score", "line", "snippet"] },
          },
          files_searched: { type: "integer" },
        },
        required: ["query", "results", "files_searched"],
      },
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
      async run({ query, limit = 10, context = 0 }) {
        const c = index();
        const results = searchCorpus(c, query, { limit, context });
        const data = { query, results, files_searched: c.files.length };
        const text = results.length
          ? results.map((r) => `${r.path}:${r.line}  (score ${r.score})\n  ${r.snippet.split("\n").join("\n  ")}`).join("\n\n")
          : `No files matched "${query}" among ${c.files.length} searched.`;
        return { text, data };
      },
    },

    {
      name: "grep_files",
      title: "Find exact lines in files",
      description:
        "Search every text file in this folder for lines matching an exact string or a regular expression, like grep. Use this when you know the text — a function name, an error message, a TODO — rather than a topic. Returns each matching line with its file, line and column, and optional surrounding context. Read-only.",
      inputSchema: {
        type: "object",
        properties: {
          pattern: { type: "string", minLength: 1, maxLength: 1000, description: "The text to find, or a regular expression when regex is true." },
          regex: { type: "boolean", description: "Treat the pattern as a regular expression (default false — a literal string)." },
          ignore_case: { type: "boolean", description: "Match regardless of letter case (default true)." },
          word: { type: "boolean", description: "Match whole words only (default false)." },
          glob: { type: "array", maxItems: 20, items: { type: "string", maxLength: 200 }, description: "Only search files whose path matches one of these globs, e.g. \"src/**/*.js\"." },
          context: { type: "integer", minimum: 0, maximum: 10, description: "Lines of context above and below each match (default 0)." },
          limit: { type: "integer", minimum: 1, maximum: 2000, description: "Stop after this many matching lines (default 200)." },
        },
        required: ["pattern"],
        additionalProperties: false,
      },
      outputSchema: {
        type: "object",
        properties: {
          pattern: { type: "string" },
          matches: { type: "array", items: { type: "object", properties: { path: { type: "string" }, line: { type: "integer" }, column: { type: "integer" }, text: { type: "string" } }, required: ["path", "line", "column", "text"] } },
          files_searched: { type: "integer" },
          truncated: { type: "boolean" },
        },
        required: ["pattern", "matches", "files_searched", "truncated"],
      },
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
      async run({ pattern, regex = false, ignore_case: ignoreCase = true, word = false, glob, context = 0, limit = 200 }) {
        let result;
        try {
          result = grepFiles(base, pattern, { regex, ignoreCase, word, include: glob, context, maxMatches: limit, maxBytes, maxFiles });
        } catch (error) {
          refuse(error);
        }
        const data = {
          pattern,
          matches: result.matches.map(({ path, line, column, text }) => ({ path, line, column, text })),
          files_searched: result.files,
          truncated: result.truncated,
        };
        const text = result.matches.length
          ? result.matches.map((m) => `${m.path}:${m.line}:${m.column}: ${m.text.trim()}`).join("\n") + (result.truncated ? `\n… stopped at ${limit} matches.` : "")
          : `No lines matched in ${result.files} files.`;
        return { text, data };
      },
    },

    {
      name: "list_files",
      title: "List the files in this folder",
      description:
        "List the text files this server can see, optionally narrowed to a glob such as \"*.md\" or \"src/**/*.ts\". Version-control, dependency and hidden folders are left out, as are files that look binary. Read-only.",
      inputSchema: {
        type: "object",
        properties: { glob: { type: "string", maxLength: 200, description: "Only list files whose path matches this glob. Omit to list all." } },
        additionalProperties: false,
      },
      outputSchema: { type: "object", properties: { files: { type: "array", items: { type: "string" } }, count: { type: "integer" }, truncated: { type: "boolean" } }, required: ["files", "count", "truncated"] },
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
      async run({ glob }) {
        const files = walk(base, { accept: glob ? anyGlob([glob]) : undefined, maxFiles });
        const data = { files: [...files], count: files.length, truncated: Boolean(files.truncated) };
        return { text: `${files.length} file${files.length === 1 ? "" : "s"}${glob ? ` matching ${glob}` : ""}:\n${pathList([...files])}`, data };
      },
    },

    {
      name: "read_file",
      title: "Read one file",
      description:
        "Read a single text file from this folder by its path (relative to the folder, or absolute inside it). Returns the file's text, up to a size limit. The path cannot escape the folder the server was started in. Read-only.",
      inputSchema: {
        type: "object",
        properties: {
          path: { type: "string", minLength: 1, maxLength: 4096, description: "The file to read, e.g. \"docs/intro.md\"." },
          max_bytes: { type: "integer", minimum: 1, maximum: 5_000_000, description: "Largest number of bytes to read (default 1,000,000)." },
        },
        required: ["path"],
        additionalProperties: false,
      },
      outputSchema: { type: "object", properties: { path: { type: "string" }, bytes: { type: "integer" }, content: { type: "string" } }, required: ["path", "bytes", "content"] },
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
      async run({ path, max_bytes: max = 1_000_000 }) {
        let real;
        try {
          real = confineFile(path, base);
        } catch (error) {
          refuse(error);
        }
        const raw = readFileSync(real);
        if (raw.length > max) throw new ToolError(`${path} is ${raw.length} bytes, larger than the ${max}-byte limit. Raise max_bytes to read it.`);
        let content;
        try {
          content = readText(real, { maxBytes: max });
        } catch (error) {
          if (error instanceof NotText) throw new ToolError(`${path} is not a text file.`);
          if (error instanceof TooLarge) throw new ToolError(`${path} is larger than the ${max}-byte limit.`);
          throw error;
        }
        const rel = relative(base, real).split(sep).join("/") || path;
        return { text: content, data: { path: rel, bytes: raw.length, content } };
      },
    },
  ];
}
