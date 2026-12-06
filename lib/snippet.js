/**
 * Showing why a file matched. A ranked result is only useful with a glimpse of the
 * text around the hit, so the reader can judge it without opening the file. This
 * finds the best line for a query and returns it with its line number and a little
 * context, plus the character ranges to highlight.
 */
import { fold } from "./tokenize.js";

/**
 * Find the line that best answers the query in `text`, and return a snippet.
 * "Best" means the line matching the most distinct query terms, breaking ties by
 * the earliest line. Query terms are matched against folded text so case and
 * accents do not hide a hit.
 *
 * @param {string} text the document's text
 * @param {string[]} queryTerms folded, stemmed query terms (from the tokenizer)
 * @param {object} [options]
 * @param {number} [options.context] lines of context above and below (default 0)
 * @returns {{line:number, text:string, before:string[], after:string[], ranges:Array<[number,number]>}|null}
 */
export function snippet(text, queryTerms, { context = 0 } = {}) {
  const lines = text.split("\n");
  const wanted = queryTerms.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).filter(Boolean);
  if (!wanted.length) return firstNonEmpty(lines, context);

  let best = -1;
  let bestHits = 0;
  for (let i = 0; i < lines.length; i++) {
    const folded = fold(lines[i]);
    let hits = 0;
    for (const term of wanted) if (folded.includes(term)) hits++;
    if (hits > bestHits) {
      bestHits = hits;
      best = i;
      if (hits === wanted.length) break; // a line with every term is as good as it gets
    }
  }
  if (best === -1) return firstNonEmpty(lines, context);

  return {
    line: best + 1,
    text: lines[best],
    before: lines.slice(Math.max(0, best - context), best),
    after: lines.slice(best + 1, best + 1 + context),
    ranges: highlightRanges(lines[best], wanted),
  };
}

/** Character ranges in `line` that match any query term, merged where they overlap. */
export function highlightRanges(line, foldedTerms) {
  const foldedLine = fold(line);
  // fold() can change length (an accent folds to its base letter one-to-one here, so
  // positions stay aligned for the scripts this serves); clamp to be safe.
  const spans = [];
  for (const term of foldedTerms) {
    if (!term) continue;
    let from = 0;
    while (true) {
      const at = foldedLine.indexOf(term, from);
      if (at === -1) break;
      spans.push([at, Math.min(line.length, at + term.length)]);
      from = at + term.length;
    }
  }
  spans.sort((a, b) => a[0] - b[0]);
  const merged = [];
  for (const [s, e] of spans) {
    const last = merged[merged.length - 1];
    if (last && s <= last[1]) last[1] = Math.max(last[1], e);
    else merged.push([s, e]);
  }
  return merged;
}

function firstNonEmpty(lines, context) {
  const i = lines.findIndex((l) => l.trim());
  if (i === -1) return null;
  return { line: i + 1, text: lines[i], before: [], after: lines.slice(i + 1, i + 1 + context), ranges: [] };
}
