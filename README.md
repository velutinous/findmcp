# findmcp

**Let Claude search and read a local folder.** A zero-dependency [MCP](https://modelcontextprotocol.io) server that gives Claude (or any MCP client) four read-only tools over one folder on your machine: ranked full-text search, exact grep, listing, and safe file reading. Point it at your notes, a docs tree or a codebase and ask questions about your own files — nothing is uploaded, and it can only ever read the one folder you start it in.

**[▶ Try the engine live](https://velutinous.github.io/findmcp/demo/)** — the demo runs findmcp's real ranking and grep engine in your browser over a sample project.

```bash
# Add to Claude Code (serves the current folder):
claude mcp add findmcp -- npx -y github:velutinous/findmcp
```

```jsonc
// …or Claude Desktop (claude_desktop_config.json):
{
  "mcpServers": {
    "findmcp": {
      "command": "npx",
      "args": ["-y", "github:velutinous/findmcp"],
      "env": { "FINDMCP_ROOT": "/Users/you/notes" }
    }
  }
}
```

## The tools

| Tool | What it does |
| --- | --- |
| `search_files` | Rank the folder's files for a query with **BM25** — the scoring behind most search engines. Weighs rarer words more and corrects for file length, so a short exact match is not buried by a long one. Returns each file's path, a score, and the best matching line. |
| `grep_files` | Find lines matching an exact string or a regular expression, with file, line, column and optional context — like `grep`, for when you know the text. |
| `list_files` | List the text files the server can see, optionally narrowed by a glob (`src/**/*.ts`). |
| `read_file` | Read one text file by path. The path cannot escape the served folder. |

Everything is **read-only**. The server never writes, and every path is resolved and checked — after following symbolic links — to sit inside the folder it was started in. HTML is searched as its readable text, so markup never outranks content; `node_modules`, `.git`, `dist` and hidden folders are skipped; binary and oversized files are left out.

## On the command line

The same engine runs as a CLI, which is handy on its own and makes the server easy to try:

```bash
npx github:velutinous/findmcp search  "where is checkout configured"   # ranked
npx github:velutinous/findmcp grep    "TODO" --glob "src/**/*.js"       # exact
npx github:velutinous/findmcp list    "*.md"
npx github:velutinous/findmcp read    docs/intro.md
```

Options: `--root DIR` (folder to search, default the current one or `$FINDMCP_ROOT`), `--limit N`, `--context N`, `--glob GLOB`, `--regex`, `--word`, `--json`.

## How the ranking works

For a query, each term `t` contributes to a file `d`:

```
idf(t)  =  ln(1 + (N − df + 0.5) / (df + 0.5))
score   =  Σ_t  idf(t) · f(t,d)·(k1+1) / ( f(t,d) + k1·(1 − b + b·|d|/avgdl) )
```

with `k1 = 1.5`, `b = 0.75`. In words: a term is worth more when few files contain it (`idf`), a term's weight levels off as it repeats instead of growing without bound (`k1`), and a long file is not rewarded just for having more words (`b` and the length term). Queries and files pass through the same tokenizer — accents folded, stop words dropped, a light stemmer joining `running`/`runs` — and a short query matches by prefix, so `refund` still finds `refunds`.

The ranking core (`lib/bm25.js`) and the grep matcher (`lib/regexp.js`) carry no file-system imports, which is why the browser demo can run the exact same code the server runs.

## What it is not

- Not a writer — it never creates, edits or deletes a file.
- Not a crawler — it reads one local folder, nothing over the network.
- Not a vector database — it is classic lexical search (BM25 + grep), which is fast, explainable and needs no model or embedding step. For "find the file about X" and "find the line that says Y", that is usually what you want.

## Install & test

Node ≥ 20, zero runtime dependencies.

```bash
npm test   # 50 tests: tokenizer, index, BM25 ranking, grep, HTML extraction,
           # path confinement, and the MCP protocol end to end
```

## License

MIT © Luca ([velutinous](https://github.com/velutinous))
