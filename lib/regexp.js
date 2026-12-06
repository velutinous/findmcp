/**
 * Building the matcher for grep, kept on its own so it carries no file-system
 * imports and can run in a browser as well as on the server. A literal pattern is
 * escaped so its punctuation matches itself; a regular expression is used as given.
 */
export class BadPattern extends Error {}

/**
 * @param {string} pattern the literal string or regular-expression source
 * @param {{regex?:boolean, ignoreCase?:boolean, word?:boolean}} [options]
 * @returns {RegExp}
 */
export function buildRegex(pattern, { regex = false, ignoreCase = true, word = false } = {}) {
  let source = regex ? pattern : pattern.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (word) source = `\\b(?:${source})\\b`;
  try {
    return new RegExp(source, ignoreCase ? "iu" : "u");
  } catch (error) {
    throw new BadPattern(`Not a valid ${regex ? "regular expression" : "pattern"}: ${error.message}`);
  }
}
