/**
 * Turn a run of text into search terms. The same tokenizer runs over the files
 * when the index is built and over the query when it is searched, so that a word
 * typed one way still finds a document that spelled it another.
 *
 * Steps: lower-case, fold accents to their base letter, split on anything that is
 * not a letter or digit, drop a short list of stop words, and stem lightly so that
 * "running" and "runs" meet at "run". Everything here is plain string work with no
 * dependencies, so the browser demo runs the exact same code as the server.
 */

// A small English stop list. Common words carry little signal and bloat the index.
export const STOP_WORDS = new Set(
  (
    "a an and are as at be but by for from had has have he her his i if in into is it its of on or " +
    "our she that the their them then there these they this to was were will with you your"
  ).split(" "),
);

const ACCENTS = /[̀-ͯ]/g; // combining marks, removed after NFD normalisation
const NON_WORD = /[^\p{Letter}\p{Number}]+/u;

/** Fold a string to lower-case ASCII-ish letters: "Crème Brûlée" -> "creme brulee". */
export function fold(text) {
  return text.normalize("NFKD").replace(ACCENTS, "").toLowerCase();
}

/**
 * A deliberately gentle stemmer. It trims a few common English suffixes without a
 * dictionary, which is enough to join most plurals and verb forms while rarely
 * mangling a word into nonsense. Short words are left alone.
 */
export function stem(word) {
  if (word.length <= 3) return word;
  let w = word;
  if (/(ational)$/.test(w) && w.length > 7) w = w.replace(/ational$/, "ate"); // relational -> relate
  else if (/(ization|isation)$/.test(w) && w.length > 8) w = w.replace(/(ization|isation)$/, "ize");
  else if (/(fulness)$/.test(w)) w = w.replace(/fulness$/, "ful");
  else if (/(iveness|ousness)$/.test(w)) w = w.replace(/(ive|ous)ness$/, "$1");
  if (/(ing)$/.test(w) && w.length > 5) w = undouble(w.replace(/ing$/, ""));
  else if (/(edly|ed)$/.test(w) && w.length > 4) w = undouble(w.replace(/(edly|ed)$/, ""));
  if (/(ies)$/.test(w) && w.length > 4) w = w.replace(/ies$/, "y"); // parties -> party
  else if (/(sses)$/.test(w)) w = w.replace(/sses$/, "ss"); // classes -> class
  else if (/(es)$/.test(w) && /(ch|sh|x|z|s)es$/.test(word)) w = w.replace(/es$/, "");
  else if (/[^s]s$/.test(w) && w.length > 3) w = w.replace(/s$/, ""); // runs -> run, but not "ss"
  if (/(ly)$/.test(w) && w.length > 4) w = w.replace(/ly$/, "");
  return w;
}

// "running" -> "runn" -> "run": collapse a doubled final consonant left by trimming.
const undouble = (w) => (/([^aeiou])\1$/.test(w) ? w.slice(0, -1) : w);

/**
 * @param {string} text
 * @param {{stop?:boolean, stemming?:boolean}} [options]
 * @returns {string[]} the terms, in order, after folding, stopping and stemming
 */
export function tokenize(text, { stop = true, stemming = true } = {}) {
  const terms = [];
  for (const raw of fold(text).split(NON_WORD)) {
    if (!raw) continue;
    if (stop && STOP_WORDS.has(raw)) continue;
    terms.push(stemming ? stem(raw) : raw);
  }
  return terms;
}
