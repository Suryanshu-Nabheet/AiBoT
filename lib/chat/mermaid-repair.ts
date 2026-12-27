/** Candidate sources used before giving malformed assistant Mermaid to the renderer. */

const EMOJI_REGEX = /[\p{Extended_Pictographic}\u{FE0F}\u{200D}\u{20E3}]/gu;

function stripDiagramEmojis(source: string): string {
  return source
    .replace(EMOJI_REGEX, "")
    .replace(/ {2,}(?=\S)/g, (spaces, offset: number, full: string) => {
      // Preserve leading indentation (for mindmap/kanban/etc.), collapse only mid-line gaps left by emoji removal.
      const lineStart = full.lastIndexOf("\n", offset - 1) + 1;
      const before = full.slice(lineStart, offset);
      return before.trim().length === 0 ? spaces : " ";
    });
}

function isIndentSensitive(source: string): boolean {
  return /^(?:mindmap|kanban|packet-beta)\b/i.test(source.trimStart());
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

function normalizeArrows(source: string): string {
  // Convert Unicode → to --> only outside node labels and quoted strings.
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
    if (ch === "→" && !insideLabel) {
      out += "-->";
    } else {
      out += ch;
    }
    prev = ch;
  }

  return out;
}

function normalizeTypography(source: string): string {
  return normalizeArrows(
    source
      .replace(/[“”]/g, '"')
      .replace(/[‘’]/g, "'")
      .replace(/\\?<br\s*\/?>/gi, " ")
      .replace(/\*\*([^*\n]+)\*\*/g, "$1"),
  );
}

function quoteSpecialFlowchartLabels(source: string): string {
  return source
    .split("\n")
    .map((line) => {
      // Quote `subgraph Title with spaces: details` safely when not already quoted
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

      // Quote unquoted node labels containing characters that break Mermaid's parser
      return line.replace(
        /(\b[A-Za-z0-9_-]+)\[([^\]\n"]+)\]/g,
        (match, id: string, rawLabel: string) => {
          const label = rawLabel.trim();
          if (label.startsWith("(") && label.endsWith(")")) return match;
          if (label.startsWith("[") && label.endsWith("]")) return match;
          if (/[:()&/;<>#{}]/.test(label)) {
            return `${id}["${label.replace(/"/g, "'")}"]`;
          }
          return `${id}[${label}]`;
        },
      );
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

function sanitizeMindmap(source: string): string {
  return source
    .split("\n")
    .map((line) => {
      if (!line.trim()) return "";
      const cleaned = stripDiagramEmojis(line)
        .replace(/[“”]/g, '"')
        .replace(/[‘’]/g, "'")
        .replace(/\*\*([^*\n]+)\*\*/g, "$1");
      // Keep indentation intact; wrap colon/paren text cleanly if unquoted
      const indentMatch = cleaned.match(/^(\s*)(.*)$/);
      if (!indentMatch) return cleaned;
      const [, indent, rest] = indentMatch;
      if (/^mindmap\b/i.test(rest)) return "mindmap";
      return `${indent}${rest.replace(/\s+/g, " ").trimEnd()}`;
    })
    .filter((line) => line.length > 0)
    .join("\n");
}

export function buildMermaidRepairCandidates(source: string): string[] {
  const original = source.replace(/\r\n?/g, "\n").trim();
  if (!original) return [];

  if (isIndentSensitive(original)) {
    const cleanedMindmap = sanitizeMindmap(original);
    return [...new Set([original, cleanedMindmap])];
  }

  // Split packed statements before collapsing multi-space gaps left by emoji removal.
  const splitSource = splitPackedStatements(normalizeTypography(original));
  const deEmojied = normalizeArrows(stripDiagramEmojis(splitSource));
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
  const quoted = quoteSpecialFlowchartLabels(repairedLinks);
  const balanced = balanceSubgraphs(repairedLinks);
  const balancedQuoted = balanceSubgraphs(quoted);

  return [
    ...new Set([
      original,
      normalizedStatements,
      repairedLinks,
      balanced,
      quoted,
      balancedQuoted,
    ]),
  ];
}
