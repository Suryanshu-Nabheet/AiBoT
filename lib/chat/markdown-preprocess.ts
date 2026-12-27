/**
 * AiBoT - AI-Powered Platform
 * Copyright (c) 2026 Suryanshu Nabheet
 * Licensed under MIT with Additional Commercial Terms
 * See LICENSE file for details
 */

import { stripEmojisFromProse } from "@/lib/chat/strip-emojis";

const LATEX_MATH_COMMAND_REGEX =
  /\\(?:text\w*|frac|sqrt|sum|int|left|right|begin|end|mathbf|mathrm|math(?:bb|cal|bf|rm|it)|operatorname|overline|overrightarrow|cdot|times|alpha|beta|theta|lambda|mu|sigma|pi|Delta|lim|log|sin|cos|tan|infty|partial|nabla|approx|equiv|to|rightarrow|cases|boldsymbol|hat|bar|circ|le|ge|pm|mp|neq)\b/;

/**
 * Strips outer enclosing parentheses only if the opening '(' at index 0
 * actually matches the closing ')' at the very end of the string.
 * Preserves compound parenthesized formulas like `(A) = (B)`.
 */
function stripOuterEnclosingParentheses(str: string): string {
  const trimmed = str.trim();
  if (!trimmed.startsWith("(") || !trimmed.endsWith(")")) return trimmed;
  let depth = 0;
  for (let i = 0; i < trimmed.length; i += 1) {
    if (trimmed[i] === "(") depth += 1;
    else if (trimmed[i] === ")") {
      depth -= 1;
      if (depth === 0 && i < trimmed.length - 1) {
        return trimmed;
      }
    }
  }
  return depth === 0 ? trimmed.slice(1, -1).trim() : trimmed;
}

/**
 * Normalizes mathematical formulas from model outputs into standard KaTeX/LaTeX delimiters.
 * Ensures display and inline equations parse cleanly without greedily consuming markdown prose.
 */
function normalizeMath(markdown: string): string {
  let result = markdown;

  // 1. Explicit display math: \[ ... \] -> $$ ... $$
  // Prevent runaway matches across blank lines or markdown headings
  result = result.replace(/\\\[([^\n]+|\n(?!\s*\n)[^\n]+)*?\\\]/g, (match) => {
    const formula = match.slice(2, -2).trim();
    if (!formula || /\n\s*\n|\n\s*#{1,6}\s/.test(formula)) return match;
    return `$$\n${formula}\n$$`;
  });

  // 2. Explicit inline math: \( ... \) -> $...$ (or $$ if multiline)
  result = result.replace(/\\\(([\s\S]*?)\\\)/g, (match, formula: string) => {
    const trimmed = formula.trim();
    if (!trimmed || /\n\s*\n/.test(trimmed)) return match;
    return trimmed.includes("\n") ? `$$\n${trimmed}\n$$` : `$${trimmed}$`;
  });

  // 3. Bracketed display equations on their own lines: [ ... ]
  // ONLY match compact, single-formula blocks without markdown paragraphs or lists
  result = result.replace(
    /(^|\n)[ \t]*\[[ \t]*\n?([^\n]+(?:\n(?!\s*\n|\s*[-*•\d#])[^\n]+){0,6})\n?[ \t]*\][ \t]*(?=\n|$)/g,
    (match, before: string, formula: string) => {
      const trimmed = formula.trim();
      if (
        LATEX_MATH_COMMAND_REGEX.test(trimmed) &&
        !/\n\s*\n|\n\s*#{1,6}\s|[-*•]\s+\*\*|\bhttp/.test(trimmed) &&
        trimmed.length <= 400
      ) {
        return `${before}$$\n${trimmed}\n$$`;
      }
      return match;
    },
  );

  // 4. Standalone un-delimited equation lines with LaTeX commands:
  // e.g. \text{Angle A} + \text{Angle B} + \text{Angle C} = 180^\circ
  // or (\text{Midline}) = \frac{1}{2} \times (\text{Third Side})
  result = result.replace(
    /(^|\n)[ \t]*(\(?[ \t]*\\(?:text|frac|sqrt|sum|int)[^\n]+?\)?)[ \t]*(?=\n|$)/g,
    (match, before: string, line: string) => {
      const trimmed = line.trim();
      if (
        trimmed.startsWith("$$") ||
        trimmed.startsWith("$") ||
        trimmed.startsWith("-") ||
        trimmed.startsWith("*") ||
        trimmed.startsWith("#") ||
        /^\d+\./.test(trimmed)
      ) {
        return match;
      }
      const cleaned = stripOuterEnclosingParentheses(trimmed);
      if (LATEX_MATH_COMMAND_REGEX.test(cleaned)) {
        return `${before}$$\n${cleaned}\n$$`;
      }
      return match;
    },
  );

  // 5. Standalone algebraic/Pythagorean equations on their own line: e.g. a^2 + b^2 = c^2
  result = result.replace(
    /(^|\n)[ \t]*([a-zA-Z0-9]\^[0-9]\s*\+\s*[a-zA-Z0-9]\^[0-9]\s*=\s*[a-zA-Z0-9]\^[0-9])[ \t]*(?=\n|$)/g,
    (_match, before: string, formula: string) => `${before}$$\n${formula}\n$$`,
  );

  return result;
}

/**
 * Fix accidental whitespace inside `**bold**` spans per line without ever
 * matching across separate bold pairs (e.g. `**A** and **B**`).
 * Handles CommonMark failures like `**WebRTC **(Web...)` -> `**WebRTC** (Web...)`.
 */
function normalizeBoldDelimiters(text: string): string {
  return text
    .split("\n")
    .map((line) => {
      const markers: number[] = [];
      let index = line.indexOf("**");
      while (index !== -1) {
        markers.push(index);
        index = line.indexOf("**", index + 2);
      }
      if (markers.length < 2) return line;

      let out = "";
      let cursor = 0;
      for (let i = 0; i + 1 < markers.length; i += 2) {
        const openStart = markers[i]!;
        const closeStart = markers[i + 1]!;
        const inner = line.slice(openStart + 2, closeStart);
        const trimmed = inner.trim();

        if (!trimmed || inner === trimmed) {
          out += line.slice(cursor, closeStart + 2);
          cursor = closeStart + 2;
          continue;
        }

        const hadLeadingSpace = /^\s/.test(inner);
        const hadTrailingSpace = /\s$/.test(inner);
        const before = line.slice(cursor, openStart);
        const afterChar = line[closeStart + 2] ?? "";
        const needsSpaceBefore =
          hadLeadingSpace && before.length > 0 && !/[\s(\[{—–-]$/.test(before);
        const needsSpaceAfter =
          hadTrailingSpace &&
          afterChar.length > 0 &&
          !/[\s.,;:!?)\]}]/.test(afterChar);

        out += `${before}${needsSpaceBefore ? " " : ""}**${trimmed}**${needsSpaceAfter ? " " : ""}`;
        cursor = closeStart + 2;
      }
      out += line.slice(cursor);
      return out;
    })
    .join("\n");
}

/**
 * Splits fenced code delimiters that models accidentally fuse onto the end of
 * prose/headings (e.g. `Recommended Learning Path```mermaid`) or onto the end of
 * code lines, and closes unclosed `mermaid` blocks before a clear Markdown heading.
 */
function repairFusedCodeFences(text: string): string {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const out: string[] = [];
  let inFence = false;
  let fenceMarker = "";
  let fenceLang = "";

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]!;

    if (!inFence) {
      const standaloneOpen = line.match(/^[ \t]{0,3}(`{3,}|~{3,})([^\n]*)$/);
      if (standaloneOpen) {
        const rest = standaloneOpen[2]!;
        // Ignore single-line inline triple-backtick spans like ```code```
        if (!rest.includes(standaloneOpen[1]!)) {
          inFence = true;
          fenceMarker = standaloneOpen[1]!;
          fenceLang = rest.trim().toLowerCase().split(/\s+/)[0] ?? "";
          out.push(line);
          continue;
        }
      }

      // Catch fused opening fence: e.g. `Recommended Learning Path```mermaid` or `**Path**```mermaid`
      const fusedOpen = line.match(
        /^(.+?)(`{3,})([a-zA-Z][a-zA-Z0-9_+-]*)[ \t]*$/,
      );
      if (fusedOpen && !fusedOpen[1]!.includes(fusedOpen[2]!)) {
        const prefix = fusedOpen[1]!.trimEnd();
        const marker = fusedOpen[2]!;
        const lang = fusedOpen[3]!;
        if (prefix.length > 0) {
          out.push(prefix, "", `${marker}${lang}`);
        } else {
          out.push(`${marker}${lang}`);
        }
        inFence = true;
        fenceMarker = marker;
        fenceLang = lang.toLowerCase();
        continue;
      }

      out.push(line);
      continue;
    }

    // Inside an open fence
    const standaloneClose = line.match(/^[ \t]{0,3}(`{3,}|~{3,})[ \t]*$/);
    if (
      standaloneClose &&
      standaloneClose[1]![0] === fenceMarker[0] &&
      standaloneClose[1]!.length >= fenceMarker.length
    ) {
      inFence = false;
      fenceMarker = "";
      fenceLang = "";
      out.push(line);
      continue;
    }

    // Fused closing fence at the end of a code line: e.g. `End[Done]```Next heading`
    const closeIdx = line.indexOf(fenceMarker);
    if (closeIdx > 0 && fenceMarker[0] === "`") {
      const before = line.slice(0, closeIdx).trimEnd();
      const after = line.slice(closeIdx + fenceMarker.length).trimStart();
      const quotesBefore = (before.match(/["']/g) ?? []).length;
      const safeToSplit =
        fenceLang === "mermaid" ||
        (quotesBefore % 2 === 0 && !/^["'`]/.test(after));
      if (before.length > 0 && safeToSplit) {
        out.push(before, fenceMarker);
        inFence = false;
        fenceMarker = "";
        fenceLang = "";
        if (after.length > 0) {
          out.push("", after);
        }
        continue;
      }
    }

    // If a Mermaid fence was never closed and we hit a blank line followed by a
    // clear Markdown heading or standalone bold title, close the diagram cleanly.
    const prevBlank = i > 0 && lines[i - 1]!.trim() === "";
    if (
      fenceLang === "mermaid" &&
      prevBlank &&
      /^(?:#{1,6}\s+\S|\*\*[^*\n]{2,}\*\*[ \t]*$)/.test(line.trim())
    ) {
      out.push(fenceMarker, "", line);
      inFence = false;
      fenceMarker = "";
      fenceLang = "";
      continue;
    }

    out.push(line);
  }

  return out.join("\n");
}

/** Normalize model markdown before react-markdown (headings, lists, spacing, math, fences). */
export function preprocessAssistantMarkdown(text: string): string {
  if (!text?.trim()) return "";

  const fenceRepaired = repairFusedCodeFences(text);

  // Keep code blocks untouched while normalizing prose math, emojis, and markdown
  const normalized = fenceRepaired
    .split(
      /(^[ \t]{0,3}(?:`{3,}|~{3,})[^\n]*\n[\s\S]*?(?:^[ \t]{0,3}(?:`{3,}|~{3,})[ \t]*(?:\n|$)|$(?![\s\S])))/gm,
    )
    .map((part) =>
      /^[ \t]{0,3}(?:`{3,}|~{3,})[^\n]*\n/.test(part)
        ? part
        : normalizeBoldDelimiters(
            normalizeMath(stripEmojisFromProse(part))
              // Remove duplicate leading hashes e.g. "### # Heading" -> "### Heading"
              .replace(/(^|\n)(#{1,6})[ \t]+#+[ \t]+/gm, "$1$2 ")
              // Normalize escaped hashes e.g. "\# Heading" -> "# Heading"
              .replace(/(^|\n)\\+(#{1,6}\s+)/gm, "$1$2")
              // Ensure headings without blank line before them get a blank line (CommonMark requirement)
              .replace(/([^\n])\n(#{1,6}\s+[^\n]+)/g, "$1\n\n$2")
              // ATX headings embedded in prose → own line
              .replace(/([^\n])\s+(#{1,6}\s+\S)/g, "$1\n\n$2")
              // "#Title" → "# Title"
              .replace(/^(#{1,6})([^\s#])/gm, "$1 $2")
              // Lone "# Label:" lines → h3
              .replace(/^#\s+([^#\n]+):\s*$/gm, "### $1")
              .replace(/^##\s+([^#\n]+):\s*$/gm, "### $1")
              .replace(/###\s*(\d+)\.\s*/g, "\n\n### $1. ")
              .replace(/([.!?])\s*###\s*/g, "$1\n\n### ")
              // Normalize spaced asterisks e.g. "* * text * *" -> "**text**" while keeping normal bold spaces intact
              .replace(/\*\s+\*\s*([^*\n]+?)\s*\*+\s*\*/g, "**$1**")
              // Break inline bullets immediately following a colon (e.g. "Key Components: * **ICE**", "**Title:*** Topic:")
              .replace(/([:：]\*{2})[ \t]*\*[ \t]+(?=\S)/g, "$1\n\n* ")
              .replace(/([:：])[ \t]*\*[ \t]+(?=\S)/g, "$1\n\n* ")
              // Normalize spacing around bold colons without consuming newlines
              .replace(/\*\*[ \t]*:(?=[ \t]*\S)[ \t]*/g, "**: ")
              .replace(/\*\*[ \t]+:/g, "**:")
              // Definition / Example labeling
              .replace(/\s*-\s*Definition:/g, "\n\n**Definition:**")
              .replace(/\s*-\s*Example:/g, "\n\n**Example:**")
              .replace(/([.!?])\s*(\d+\.\s*[A-Z])/g, "$1\n\n$2")
              .replace(/\n{3,}/g, "\n\n"),
          ),
    )
    .join("");

  let out = normalized.trim();

  // If there is an odd count of display math $$ outside code blocks (e.g. streaming active),
  // close it cleanly so remark-math and KaTeX do not crash or corrupt the rest of the text.
  const displayMathTokens = out.match(/\$\$/g);
  if (displayMathTokens && displayMathTokens.length % 2 !== 0) {
    out = `${out}\n$$`;
  }

  return out;
}
