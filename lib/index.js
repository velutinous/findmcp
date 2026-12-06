/** The public surface of findmcp's engine — imported by the CLI, the demo and the tests. */
export { tokenize, fold, stem, STOP_WORDS } from "./tokenize.js";
export { buildIndex, search } from "./bm25.js";
export { snippet, highlightRanges } from "./snippet.js";
export { readText, looksLikeText, TooLarge, NotText } from "./text.js";
export { htmlToText, decodeEntities } from "./html.js";
export { walk, globber, anyGlob, SKIP_DIRS } from "./walk.js";
export { confine, confineFile, realRoot, within, Outside } from "./confine.js";
export { buildCorpus, searchCorpus } from "./corpus.js";
export { grep } from "./grep.js";
export { buildRegex, BadPattern } from "./regexp.js";
