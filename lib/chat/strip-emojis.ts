/**
 * AiBoT - AI-Powered Platform
 * Copyright (c) 2027 Suryanshu Nabheet
 * Licensed under MIT with Additional Commercial Terms
 * See LICENSE file for details
 */

/**
 * Matches decorative emojis, variation selectors, and keycap marks while
 * preserving copyright/trademark symbols (©, ®, ™), mathematical operators,
 * Greek letters, arrows (←-⇿), and geometric box-drawing characters (■-◿).
 */
const EMOJI_PATTERN =
  "(?:(?![©®™\\u2190-\\u21FF\\u25A0-\\u25FF])\\p{Extended_Pictographic}|\\u2B50|\\u2728|\\u26A0|\\u2705|\\u274C|\\u2753|\\u2754|\\u2755|\\u2757|\\u2795|\\u2796|\\u2797|\\u27A1|\\u27B0|\\u27BF)(?:\\uFE0F|\\u200D(?:(?![©®™\\u2190-\\u21FF\\u25A0-\\u25FF])\\p{Extended_Pictographic})\\uFE0F?)*\\u20E3?|[\\uFE0F\\u20E3]";

const LINE_EMOJI_TEST_REGEX = new RegExp(EMOJI_PATTERN, "u");

/**
 * Removes emojis from text while preserving leading indentation and collapsing
 * extra spaces left behind on lines where an emoji was actually removed.
 */
export function stripEmojis(source: string): string {
  if (!LINE_EMOJI_TEST_REGEX.test(source)) return source;

  return source
    .split("\n")
    .map((line) => {
      if (!LINE_EMOJI_TEST_REGEX.test(line)) return line;

      const indentMatch = line.match(/^([ \t]*)/);
      const indent = indentMatch?.[1] ?? "";
      let body = line.slice(indent.length);

      body = body.replace(new RegExp(EMOJI_PATTERN, "gu"), "");
      // Collapse gaps left by removed emojis without touching intentional leading indent.
      body = body
        .replace(/ {2,}/g, " ")
        .replace(/^(#{1,6})[ \t]{2,}/, "$1 ")
        .replace(/^([-*+]|(?:\d+[.)]))[ \t]{2,}/, "$1 ")
        .replace(/^([ \t]*>[ \t]*)[ \t]+/, "$1")
        .replace(/^[ \t]+/, "");

      return `${indent}${body}`;
    })
    .join("\n");
}

/**
 * Strips decorative emojis from Markdown prose while keeping inline code spans
 * (`...`) untouched.
 */
export function stripEmojisFromProse(text: string): string {
  if (!LINE_EMOJI_TEST_REGEX.test(text)) return text;

  // Split on inline code spans (single or multiple backticks) so code examples stay intact.
  return text
    .split(/(`+[^`\n]+`+)/g)
    .map((segment, index) => (index % 2 === 1 ? segment : stripEmojis(segment)))
    .join("");
}
