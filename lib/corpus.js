/**
 * The bridge from a folder to the ranking engine. It walks the root, reads each
 * text file within the size limit, and hands the documents to the BM25 index while
 * keeping each file's text so a snippet can be cut later. HTML is reduced to its
 * words by readText, so a page's markup never outranks its content.
 */
import { buildIndex, search as rank } from "./bm25.js";
import { snippet } from "./snippet.js";
import { tokenize } from "./tokenize.js";
import { readText, TooLarge, NotText } from "./text.js";
import { walk, anyGlob } from "./walk.js";

/**
 * Read a folder into a searchable corpus.
 * @param {string} root an already-resolved real root
 * @param {object} [options]
 * @param {string[]} [options.include] globs; only matching files are read
 * @param {number} [options.maxBytes] per-file size limit
 * @param {number} [options.maxFiles] cap on files walked
 * @param {object} [options.fs] { readText, walk } injected for testing
 * @returns {{index:object, text:Map<string,string>, files:string[], skipped:number, truncated:boolean}}
 */
export function buildCorpus(root, { include, maxBytes, maxFiles, fs = {} } = {}) {
  const walkFn = fs.walk || walk;
  const readFn = fs.readText || readText;
  const accept = anyGlob(include);
  const files = walkFn(root, { accept, maxFiles });
  const text = new Map();
  const documents = [];
  let skipped = 0;
  for (const rel of files) {
    let content;
    try {
      content = readFn(`${root}/${rel}`, { maxBytes });
    } catch (error) {
      if (error instanceof TooLarge || error instanceof NotText) {
        skipped++;
        continue;
      }
      skipped++;
      continue; // unreadable file: skip, never fail the whole scan
    }
    text.set(rel, content);
    documents.push({ id: rel, text: content });
  }
  return { index: buildIndex(documents), text, files: [...text.keys()], skipped, truncated: Boolean(files.truncated) };
}

/**
 * Search a corpus and attach a snippet to each hit.
 * @returns {Array<{path:string, score:number, line:number, snippet:string, terms:string[]}>}
 */
export function searchCorpus(corpus, query, { limit = 20, context = 0, prefix = true } = {}) {
  const hits = rank(corpus.index, query, { limit, prefix });
  const queryTerms = tokenize(query);
  return hits.map(({ id, score, terms }) => {
    const snip = snippet(corpus.text.get(id) || "", queryTerms, { context });
    return {
      path: id,
      score: Number(score.toFixed(4)),
      line: snip ? snip.line : 0,
      snippet: snip ? [...snip.before, snip.text, ...snip.after].join("\n") : "",
      terms,
    };
  });
}
