/**
 * Exact search, for when you know the string. Ranking is good at "find the files
 * about X"; grep answers "find the lines that contain exactly this". It walks the
 * same files, matches each line literally or by regular expression, and returns the
 * matching lines with their numbers and a little context — the shape a person
 * expects from grep, delivered as data an assistant can read.
 */
import { readText, TooLarge, NotText } from "./text.js";
import { walk, anyGlob } from "./walk.js";
import { buildRegex, BadPattern } from "./regexp.js";

export { buildRegex, BadPattern };

/**
 * @param {string} root resolved real root
 * @param {string} pattern the literal string or regular-expression source
 * @param {object} [options]
 * @param {boolean} [options.regex] treat pattern as a regular expression
 * @param {boolean} [options.ignoreCase] case-insensitive match (default true)
 * @param {boolean} [options.word] match whole words only
 * @param {string[]} [options.include] globs to restrict which files are read
 * @param {number} [options.context] lines of context above and below each match
 * @param {number} [options.maxMatches] stop after this many matching lines
 * @param {object} [options.fs] { readText, walk } injected for testing
 * @returns {{matches:Array, files:number, truncated:boolean}}
 */
export function grep(root, pattern, options = {}) {
  const { regex = false, ignoreCase = true, word = false, include, context = 0, maxMatches = 500, maxBytes, maxFiles, fs = {} } = options;
  const walkFn = fs.walk || walk;
  const readFn = fs.readText || readText;
  const re = buildRegex(pattern, { regex, ignoreCase, word });

  const files = walkFn(root, { accept: anyGlob(include), maxFiles });
  const matches = [];
  let scanned = 0;
  let truncated = Boolean(files.truncated);
  outer: for (const rel of files) {
    let text;
    try {
      text = readFn(`${root}/${rel}`, { maxBytes });
    } catch (error) {
      if (error instanceof TooLarge || error instanceof NotText) continue;
      continue;
    }
    scanned++;
    const lines = text.split("\n");
    for (let i = 0; i < lines.length; i++) {
      re.lastIndex = 0;
      const m = re.exec(lines[i]);
      if (!m) continue;
      matches.push({
        path: rel,
        line: i + 1,
        column: m.index + 1,
        text: lines[i],
        match: m[0],
        before: lines.slice(Math.max(0, i - context), i),
        after: lines.slice(i + 1, i + 1 + context),
      });
      if (matches.length >= maxMatches) {
        truncated = true;
        break outer;
      }
    }
  }
  return { matches, files: scanned, truncated };
}
