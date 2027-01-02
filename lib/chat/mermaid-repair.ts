/**
 * AiBoT - AI-Powered Platform
 * Copyright (c) 2027 Suryanshu Nabheet
 * Licensed under MIT with Additional Commercial Terms
 * See LICENSE file for details
 */

/** Candidate sources used before giving malformed assistant Mermaid to the renderer. */

import { stripEmojis } from "@/lib/chat/strip-emojis";

type DiagramKind = "flowchart" | "indent" | "other" | "unknown";

const INDENT_SENSITIVE_HEADER = /^(?:mindmap|kanban|packet-beta)\b/i;
const FLOWCHART_HEADER = /^(?:flowchart|graph)(?:\s+(?:TB|TD|BT|LR|RL))?\b/i;
const OTHER_DIAGRAM_HEADER =
  /^(?:sequenceDiagram|timeline|gantt|pie|erDiagram|classDiagram|stateDiagram(?:-v2)?|gitGraph|journey|quadrantChart|xychart-beta|requirementDiagram|C4Context|C4Container|C4Component|C4Dynamic|C4Deployment|sankey-beta|block-beta|architecture-beta)\b/i;

function detectDiagramKind(source: string): DiagramKind {
  const first = source.trimStart().split("\n")[0]?.trim() ?? "";
  if (INDENT_SENSITIVE_HEADER.test(first)) return "indent";
  if (FLOWCHART_HEADER.test(first)) return "flowchart";
  if (OTHER_DIAGRAM_HEADER.test(first)) return "other";
  return "unknown";
}

function trimLabelPadding(source: string): string {
  return source
    .replace(/\["[ \t]+/g, '["')
    .replace(/[ \t]+"\]/g, '"]')
    .replace(/\[[ \t]+(?=\S)/g, "[")
    .replace(/[ \t]+\]/g, "]");
}

function cleanTypographyBasic(source: string): string {
  return source
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/\\?<br\s*\/?>/gi, " ")
    .replace(/\*\*([^*\n]+)\*\*/g, "$1");
}

/**
 * Collapses literal newlines inside quoted Mermaid node labels (e.g.
 * `Course["Beginner: Google AI Essentials\n10 hours"]`) onto one line so
 * Mermaid's parser does not choke on multi-line quoted tokens.
 */
function collapseMultilineQuotedLabels(source: string): string {
  let out = "";
  let inQuote = false;
  let prev = "";

  for (let i = 0; i < source.length; i += 1) {
    const ch = source[i];
    if (ch === '"' && prev !== "\\") {
      inQuote = !inQuote;
      out += ch;
    } else if (ch === "\n" && inQuote) {
      out = out.trimEnd();
      out += " ";
      while (i + 1 < source.length && /[ \t]/.test(source[i + 1]!)) {
        i += 1;
      }
    } else {
      out += ch;
    }
    prev = ch;
  }

  return out;
}

function splitPackedStatements(source: string): string {
  let result = "";
  let spaces = "";
  let squareDepth = 0;
  let braceDepth = 0;
  let parenDepth = 0;
  let inQuote = false;
  let inLinkLabel = false;

  for (const character of source) {
    if (character === '"' && squareDepth > 0) inQuote = !inQuote;
    if (!inQuote) {
      if (character === "[") squareDepth += 1;
      if (character === "]") squareDepth = Math.max(0, squareDepth - 1);
      if (character === "{") braceDepth += 1;
      if (character === "}") braceDepth = Math.max(0, braceDepth - 1);
      if (character === "(") parenDepth += 1;
      if (character === ")") parenDepth = Math.max(0, parenDepth - 1);
      if (character === "|" && squareDepth === 0) inLinkLabel = !inLinkLabel;
    }

    const insideNode = squareDepth > 0 || braceDepth > 0 || parenDepth > 0;
    if ((character === " " || character === "\t") && !inQuote) {
      spaces += character;
      continue;
    }

    if (
      spaces.length > 1 &&
      !insideNode &&
      !inLinkLabel &&
      result.trimEnd().length > 0
    ) {
      result = `${result.trimEnd()}\n`;
    } else {
      result += spaces;
    }
    spaces = "";
    result += character;
  }

  return `${result}${spaces}`;
}

/**
 * Converts Unicode `→` and invalid single-dash `->` to valid Mermaid `-->`
 * only outside node labels and quoted strings.
 */
function normalizeArrows(source: string): string {
  let out = "";
  let squareDepth = 0;
  let parenDepth = 0;
  let braceDepth = 0;
  let inQuote = false;
  let prev = "";

  for (let i = 0; i < source.length; i += 1) {
    const ch = source[i];
    if (ch === '"' && prev !== "\\") {
      inQuote = !inQuote;
    } else if (!inQuote) {
      if (ch === "[") squareDepth += 1;
      else if (ch === "]") squareDepth = Math.max(0, squareDepth - 1);
      else if (ch === "(") parenDepth += 1;
      else if (ch === ")") parenDepth = Math.max(0, parenDepth - 1);
      else if (ch === "{") braceDepth += 1;
      else if (ch === "}") braceDepth = Math.max(0, braceDepth - 1);
    }

    const insideLabel =
      inQuote || squareDepth > 0 || parenDepth > 0 || braceDepth > 0;
    if (!insideLabel && ch === "→") {
      out += "-->";
    } else if (
      !insideLabel &&
      ch === "-" &&
      source[i + 1] === ">" &&
      prev !== "-" &&
      prev !== "." &&
      prev !== "=" &&
      prev !== "<"
    ) {
      out += "-->";
      i += 1;
    } else {
      out += ch;
    }
    prev = ch;
  }

  return out;
}

function normalizeTypography(source: string): string {
  return normalizeArrows(cleanTypographyBasic(source));
}

/**
 * Lowercase `end` is a reserved keyword in Mermaid flowcharts (closes `subgraph`).
 * Rename it when used as a node ID without touching standalone `end` lines.
 */
function renameReservedNodeIds(source: string): string {
  return source
    .split("\n")
    .map((line) => {
      if (/^\s*end\s*$/i.test(line)) return "end";
      return line
        .replace(/\bend(?=\s*(?:\[|\(|\{|-->|==>|-\.->|---))/g, "EndNode")
        .replace(
          /(-->|==>|-\.->|---)(\s*(?:\|[^|\n]*\|\s*)?)end\b/g,
          "$1$2EndNode",
        );
    })
    .join("\n");
}

function safeQuoted(label: string): string {
  return `"${label.trim().replace(/"/g, "'")}"`;
}

function needsQuoting(label: string): boolean {
  return /[:()&/;<>#{}'"]/.test(label);
}

function quoteSpecialFlowchartLabels(source: string): string {
  return source
    .split("\n")
    .map((line) => {
      const subMatch = line.match(/^\s*subgraph\s+(.+)$/i);
      if (subMatch) {
        const rest = subMatch[1].trim();
        if (!rest.includes("[") && /[:()&/,]/.test(rest)) {
          const cleanTitle = rest.replace(/"/g, "'");
          const id =
            cleanTitle
              .replace(/[^a-zA-Z0-9]+/g, "_")
              .replace(/^_+|_+$/g, "")
              .slice(0, 32) || "Group";
          return `subgraph ${id}["${cleanTitle}"]`;
        }
        return `subgraph ${rest}`;
      }

      if (
        /^\s*(?:%%|classDef|class|style|linkStyle|click|direction)\b/i.test(
          line,
        )
      ) {
        return line;
      }

      let updated = line;

      // Quote edge labels containing special characters: -->|Step 1: Intro (Core)|
      updated = updated.replace(
        /(-->|==>|-\.->|---)\s*\|\s*([^|"\n]+?)\s*\|/g,
        (match, arrow: string, label: string) => {
          const trimmed = label.trim();
          return needsQuoting(trimmed)
            ? `${arrow}|${safeQuoted(trimmed)}|`
            : `${arrow}|${trimmed}|`;
        },
      );

      // Stadium nodes: id([label])
      updated = updated.replace(
        /(\b[A-Za-z0-9_-]+)\(\[([^\]\n"]+)\]\)/g,
        (match, id: string, label: string) =>
          needsQuoting(label) ? `${id}([${safeQuoted(label)}])` : match,
      );

      // Circle nodes: id((label))
      updated = updated.replace(
        /(\b[A-Za-z0-9_-]+)\(\(([^)\n"]+)\)\)/g,
        (match, id: string, label: string) =>
          needsQuoting(label) ? `${id}((${safeQuoted(label)}))` : match,
      );

      // Rectangle nodes: id[label]
      updated = updated.replace(
        /(\b[A-Za-z0-9_-]+)\[([^\]\n"]+)\]/g,
        (match, id: string, rawLabel: string) => {
          const label = rawLabel.trim();
          if (label.startsWith("(") && label.endsWith(")")) return match;
          if (label.startsWith("[") && label.endsWith("]")) return match;
          return needsQuoting(label)
            ? `${id}[${safeQuoted(label)}]`
            : `${id}[${label}]`;
        },
      );

      // Diamond nodes: id{label}
      updated = updated.replace(
        /(\b[A-Za-z0-9_-]+)\{([^}\n"]+)\}/g,
        (match, id: string, label: string) =>
          needsQuoting(label) ? `${id}{${safeQuoted(label)}}` : match,
      );

      // Rounded nodes: id(label) — avoid touching stadium/circle already quoted
      updated = updated.replace(
        /(\b[A-Za-z0-9_-]+)\((?!\[|\(|")([^)\n"]+)\)(?!\))/g,
        (match, id: string, label: string) =>
          needsQuoting(label) ? `${id}(${safeQuoted(label)})` : match,
      );

      return updated;
    })
    .join("\n");
}

function repairFlowchartLinks(source: string): string {
  return source
    .split("\n")
    .map((line) => {
      const normalized = line.replace(
        /(-->|==>|-\.->|---)\s*\|\s*([^|\n]*?)\s*\|\s*/g,
        (_match, arrow: string, label: string) => `${arrow}|${label.trim()}|`,
      );

      return normalized.replace(
        /((?:-->|==>|-\.->|---)\s*(?:\|[^|\n]*\|\s*)?)\[([^\]\n]+)\]/g,
        (_match, edge: string, label: string) => {
          const id = label
            .normalize("NFKD")
            .replace(/[^a-zA-Z0-9]+/g, " ")
            .trim()
            .split(/\s+/)
            .map((part: string) =>
              part ? part[0].toUpperCase() + part.slice(1) : "",
            )
            .join("");
          return `${edge}${id || "DiagramNode"}[${label}]`;
        },
      );
    })
    .join("\n");
}

function balanceSubgraphs(source: string): string {
  const subgraphCount = source.match(/^\s*subgraph\b/gim)?.length ?? 0;
  const endCount = source.match(/^\s*end\s*$/gim)?.length ?? 0;
  if (subgraphCount <= endCount) return source;
  return `${source}\n${Array.from(
    { length: subgraphCount - endCount },
    () => "end",
  ).join("\n")}`;
}

function splitArrowsOutsideLabels(line: string): string[] {
  const parts: string[] = [];
  let current = "";
  let squareDepth = 0;
  let parenDepth = 0;
  let braceDepth = 0;
  let inQuote = false;
  let prev = "";

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i]!;
    if (ch === '"' && prev !== "\\") {
      inQuote = !inQuote;
    } else if (!inQuote) {
      if (ch === "[") squareDepth += 1;
      else if (ch === "]") squareDepth = Math.max(0, squareDepth - 1);
      else if (ch === "(") parenDepth += 1;
      else if (ch === ")") parenDepth = Math.max(0, parenDepth - 1);
      else if (ch === "{") braceDepth += 1;
      else if (ch === "}") braceDepth = Math.max(0, braceDepth - 1);
    }

    const insideLabel =
      inQuote || squareDepth > 0 || parenDepth > 0 || braceDepth > 0;
    if (!insideLabel) {
      const rest = line.slice(i);
      const arrow = rest.match(/^(?:-->|==>|-\.->|->|→)/);
      if (arrow) {
        parts.push(current.trim());
        current = "";
        i += arrow[0].length - 1;
        prev = "";
        continue;
      }
    }

    current += ch;
    prev = ch;
  }

  parts.push(current.trim());
  return parts.map((p) => p.replace(/^[-*]\s+/, "").trim()).filter(Boolean);
}

/**
 * Fallback repair for roadmap/learning-order lines where the model writes bare
 * prose labels separated by arrows (e.g. `HTML/CSS --> JavaScript --> React`).
 */
function buildFromBareArrowChains(source: string): string | null {
  const lines = source
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  if (!lines.length) return null;

  const headerLine = FLOWCHART_HEADER.test(lines[0]!)
    ? lines.shift()!
    : "flowchart TD";

  const idByLabel = new Map<string, string>();
  const getId = (label: string): string => {
    const existing = idByLabel.get(label);
    if (existing) return existing;
    const id = `Step${idByLabel.size + 1}`;
    idByLabel.set(label, id);
    return id;
  };

  const outLines: string[] = [headerLine];
  let edgeCount = 0;
  let rewroteBareLabel = false;

  for (const line of lines) {
    if (
      /^(?:subgraph|end|%%|style|classDef|class|linkStyle|click|direction)\b/i.test(
        line,
      )
    ) {
      outLines.push(line);
      continue;
    }

    const parts = splitArrowsOutsideLabels(line);
    if (parts.length < 2) return null;

    const formatted = parts.map((part) => {
      if (/^[A-Za-z0-9_-]+$/.test(part)) return part;
      if (/^[A-Za-z0-9_-]+(?:\[|\(|\{)/.test(part)) return part;
      rewroteBareLabel = true;
      const cleanLabel = part.replace(/^"|"$/g, "").replace(/"/g, "'");
      return `${getId(cleanLabel)}["${cleanLabel}"]`;
    });

    for (let i = 0; i + 1 < formatted.length; i += 1) {
      outLines.push(`${formatted[i]} --> ${formatted[i + 1]}`);
      edgeCount += 1;
    }
  }

  return edgeCount > 0 && rewroteBareLabel ? outLines.join("\n") : null;
}

/**
 * Fallback repair for vertical arrow diagrams (e.g. `Phase 1: HTML\n↓\nPhase 2: JS`).
 */
function buildFromVerticalArrows(source: string): string | null {
  const lines = source
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  const arrowCount = lines.filter((line) => /^[↓⬇v|]+$/i.test(line)).length;
  if (arrowCount < 1) return null;

  const steps = lines
    .filter((line) => !/^[↓⬇v|]+$/i.test(line))
    .map((line) => line.replace(/^[-*]\s+/, "").trim())
    .filter(Boolean);

  if (steps.length < 2) return null;

  const out: string[] = ["flowchart TD"];
  for (let i = 0; i < steps.length - 1; i += 1) {
    const a = steps[i]!.replace(/"/g, "'");
    const b = steps[i + 1]!.replace(/"/g, "'");
    out.push(`Step${i + 1}["${a}"] --> Step${i + 2}["${b}"]`);
  }
  return out.join("\n");
}

function sanitizeMindmap(source: string): string {
  return source
    .split("\n")
    .map((line) => {
      if (!line.trim()) return "";
      const cleaned = cleanTypographyBasic(stripEmojis(line));
      const indentMatch = cleaned.match(/^(\s*)(.*)$/);
      if (!indentMatch) return cleaned;
      const [, indent, rest] = indentMatch;
      if (/^mindmap\b/i.test(rest)) return "mindmap";
      return `${indent}${rest.replace(/\s+/g, " ").trimEnd()}`;
    })
    .filter((line) => line.length > 0)
    .join("\n");
}

function sanitizeOtherDiagram(source: string): string {
  const cleaned = cleanTypographyBasic(stripEmojis(source))
    .split("\n")
    .map((line) => line.replace(/\s+$/, ""))
    .join("\n")
    .trim();

  const candidates: string[] = [cleaned];
  if (/^timeline\b/i.test(cleaned)) {
    // Strip markdown bullet prefixes models sometimes add inside timeline sections.
    const noBullets = cleaned
      .split("\n")
      .map((line) => line.replace(/^(\s*)[-*]\s+/, "$1: "))
      .join("\n");
    candidates.push(noBullets);
  }
  if (/^gantt\b/i.test(cleaned) && !/\bdateFormat\b/i.test(cleaned)) {
    const withDateFormat = cleaned.replace(
      /^(gantt[^\n]*)/i,
      "$1\n    dateFormat YYYY-MM-DD",
    );
    candidates.push(withDateFormat);
  }

  return [...new Set(candidates)][0] ?? cleaned;
}

function buildOtherDiagramCandidates(source: string): string[] {
  const cleaned = cleanTypographyBasic(stripEmojis(source))
    .split("\n")
    .map((line) => line.replace(/\s+$/, ""))
    .join("\n")
    .trim();

  const candidates: string[] = [cleaned];
  if (/^timeline\b/i.test(cleaned)) {
    const normalized = cleaned
      .split("\n")
      .map((line) => {
        const bullet = line.match(/^(\s*)[-*]\s+(.*)$/);
        if (bullet) return `${bullet[1]}: ${bullet[2]}`;
        return line;
      })
      .join("\n");
    candidates.push(normalized);
    candidates.push(
      normalized
        .split("\n")
        .map((line) =>
          /^\s*(?:timeline|title|section)\b/i.test(line)
            ? line
            : line.replace(/\s*\([^)]*\)/g, ""),
        )
        .join("\n"),
    );
  } else if (/^gantt\b/i.test(cleaned) && !/\bdateFormat\b/i.test(cleaned)) {
    candidates.push(
      cleaned.replace(
        /^gantt[^\n]*/i,
        (header) => `${header}\n    dateFormat YYYY-MM-DD`,
      ),
    );
  } else {
    candidates.push(sanitizeOtherDiagram(source));
  }

  return [...new Set(candidates)];
}

export function buildMermaidRepairCandidates(source: string): string[] {
  const original = source.replace(/\r\n?/g, "\n").trim();
  if (!original) return [];

  const kind = detectDiagramKind(original);

  if (kind === "indent") {
    return [sanitizeMindmap(original)];
  }

  if (kind === "other") {
    return buildOtherDiagramCandidates(original);
  }

  if (kind === "unknown") {
    const deEmojied = cleanTypographyBasic(stripEmojis(original));
    const candidates: string[] = [];
    const arrowChain = buildFromBareArrowChains(deEmojied);
    const vertical = buildFromVerticalArrows(deEmojied);
    if (arrowChain) candidates.push(arrowChain);
    if (vertical) candidates.push(vertical);
    // Keep genuinely non-Mermaid strings failing cleanly when no diagram structure exists.
    if (candidates.length === 0) {
      candidates.push(trimLabelPadding(stripEmojis(original)));
    }
    return [...new Set(candidates)];
  }

  // Flowchart / graph repair suite
  const deEmojiedOriginal = trimLabelPadding(stripEmojis(original));

  // Split packed statements before collapsing multi-space gaps left by emoji removal.
  const collapsed = collapseMultilineQuotedLabels(original);
  const splitSource = splitPackedStatements(normalizeTypography(collapsed));
  const deEmojied = trimLabelPadding(normalizeArrows(stripEmojis(splitSource)));
  const normalized = deEmojied.replace(
    /^(flowchart|graph)\s+(TB|TD|BT|LR|RL)\s+(?=subgraph\b)/i,
    "$1 $2\n",
  );
  const normalizedStatements = normalized
    .split("\n")
    .map((line) => {
      const trimmed = line.trim();
      if (/^subgraph\s+/i.test(trimmed)) {
        return trimmed.replace(/^subgraph/i, "subgraph");
      }
      if (/^end$/i.test(trimmed)) return "end";
      return trimmed;
    })
    .filter(Boolean)
    .join("\n");

  const repairedLinks = repairFlowchartLinks(normalizedStatements);
  const renamed = renameReservedNodeIds(repairedLinks);
  const quoted = quoteSpecialFlowchartLabels(renamed);
  const balanced = balanceSubgraphs(renamed);
  const balancedQuoted = balanceSubgraphs(quoted);
  const bareChain = buildFromBareArrowChains(normalizedStatements);

  // Never include raw emoji-laden original so decorative emojis cannot leak into rendered SVGs.
  const ordered =
    deEmojiedOriginal !== original
      ? [
          deEmojiedOriginal,
          normalizedStatements,
          repairedLinks,
          renamed,
          balanced,
          quoted,
          balancedQuoted,
          ...(bareChain ? [bareChain] : []),
        ]
      : [
          original,
          normalizedStatements,
          repairedLinks,
          renamed,
          balanced,
          quoted,
          balancedQuoted,
          ...(bareChain ? [bareChain] : []),
        ];

  return [...new Set(ordered)];
}
