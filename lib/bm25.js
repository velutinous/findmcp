/**
 * Ranking, by the book. BM25 is the scoring function most full-text search engines
 * reach for: it rewards a document for containing the query's terms, rewards rarer
 * terms more than common ones, lets a term's weight level off instead of growing
 * without bound, and corrects for length so a long document does not win just by
 * having more words. This module is pure — it knows nothing of files — so the same
 * code ranks results on the server and in the browser demo.
 *
 *   idf(t)   = ln(1 + (N - df + 0.5) / (df + 0.5))
 *   score    = Σ_t  idf(t) · f(t,d)·(k1+1) / ( f(t,d) + k1·(1 - b + b·|d|/avgdl) )
 */
import { tokenize } from "./tokenize.js";

const K1 = 1.5; // how fast a term's weight saturates as it repeats
const B = 0.75; // how strongly length is corrected for

/**
 * Build an index over documents. Each document is { id, text }. The text is
 * tokenised once; the index keeps, per term, which documents hold it and how often.
 * @param {Array<{id:string, text:string}>} documents
 */
export function buildIndex(documents, { tokenizer = tokenize } = {}) {
  const postings = new Map(); // term -> Map(docId -> frequency)
  const length = new Map(); // docId -> token count
  let total = 0;
  for (const { id, text } of documents) {
    const terms = tokenizer(text);
    length.set(id, terms.length);
    total += terms.length;
    for (const term of terms) {
      let row = postings.get(term);
      if (!row) postings.set(term, (row = new Map()));
      row.set(id, (row.get(id) || 0) + 1);
    }
  }
  const n = documents.length;
  return { postings, length, size: n, avgLength: n ? total / n : 0, tokenizer };
}

/**
 * Rank the documents for a query. A term that no document holds is matched by
 * prefix, so typing "doc" still finds "document" — useful while a query is short.
 * @returns {Array<{id:string, score:number, terms:string[]}>} best first
 */
export function search(index, query, { limit = 20, prefix = true } = {}) {
  const terms = index.tokenizer(query);
  if (!terms.length) return [];
  const scores = new Map(); // docId -> running score
  const matched = new Map(); // docId -> Set of query terms that hit

  for (const term of terms) {
    const rows = resolveTerm(index, term, prefix);
    const df = countDocs(rows);
    if (!df) continue;
    const idf = Math.log(1 + (index.size - df + 0.5) / (df + 0.5));
    for (const row of rows) {
      for (const [id, freq] of row) {
        const dl = index.length.get(id) || 0;
        const denom = freq + K1 * (1 - B + (B * dl) / (index.avgLength || 1));
        const contribution = idf * ((freq * (K1 + 1)) / denom);
        scores.set(id, (scores.get(id) || 0) + contribution);
        let hits = matched.get(id);
        if (!hits) matched.set(id, (hits = new Set()));
        hits.add(term);
      }
    }
  }

  const ranked = [...scores].map(([id, score]) => ({ id, score, terms: [...(matched.get(id) || [])] }));
  // Primary: score. Tie-break: more distinct query terms matched, then id, so the order is stable.
  ranked.sort((a, b) => b.score - a.score || b.terms.length - a.terms.length || (a.id < b.id ? -1 : 1));
  return ranked.slice(0, limit);
}

/** The postings rows that satisfy a term: its own row, plus prefix matches when asked. */
function resolveTerm(index, term, prefix) {
  const rows = [];
  const exact = index.postings.get(term);
  if (exact) rows.push(exact);
  if (prefix && !exact && term.length >= 2) {
    for (const [other, row] of index.postings) if (other.startsWith(term)) rows.push(row);
  }
  return rows;
}

/** How many distinct documents a set of postings rows covers (for the idf). */
function countDocs(rows) {
  if (rows.length === 1) return rows[0].size;
  const ids = new Set();
  for (const row of rows) for (const id of row.keys()) ids.add(id);
  return ids.size;
}
