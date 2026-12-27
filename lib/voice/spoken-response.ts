/**
 * AiBoT - AI-Powered Platform
 * Copyright (c) 2026 Suryanshu Nabheet
 * Licensed under MIT with Additional Commercial Terms
 * See LICENSE file for details
 */

const GREEK_WORDS: Record<string, string> = {
  alpha: "alpha",
  beta: "beta",
  gamma: "gamma",
  delta: "delta",
  epsilon: "epsilon",
  theta: "theta",
  lambda: "lambda",
  mu: "mu",
  pi: "pi",
  sigma: "sigma",
  omega: "omega",
  infty: "infinity",
};

const UNICODE_SYMBOL_WORDS: Array<[RegExp, string]> = [
  [/(\d+)\s*°\s*C\b/g, "$1 degrees Celsius"],
  [/(\d+)\s*°\s*F\b/g, "$1 degrees Fahrenheit"],
  [/(\d+)\s*°/g, "$1 degrees"],
  [/[−–—]/g, " - "],
  [/→|⇒|->|=>/g, " leads to "],
  [/←/g, " comes from "],
  [/≈/g, " is roughly "],
  [/≠/g, " is not equal to "],
  [/≤/g, " is at most "],
  [/≥/g, " is at least "],
  [/±/g, " plus or minus "],
  [/×/g, " times "],
  [/÷/g, " divided by "],
  [/∑/g, " the sum of "],
  [/∫/g, " the integral of "],
  [/√/g, " square root of "],
  [/π/g, " pi "],
  [/Δ/g, " delta "],
  [/θ/g, " theta "],
  [/λ/g, " lambda "],
  [/σ/g, " sigma "],
  [/∞/g, " infinity "],
  [/&/g, " and "],
  [/%/g, " percent"],
];

function convertLatexFragment(raw: string): string {
  let out = raw.trim();

  // Strip sizing/formatting macros while keeping inner text readable.
  out = out.replace(/\\(?:left|right|big|Big|bigg|Bigg)\b/g, " ");
  out = out.replace(
    /\\(?:text|mathrm|mathbf|mathit|operatorname)\{([^}]*)\}/g,
    "$1",
  );

  // Common structural math commands (repeat briefly for shallow nesting).
  for (let i = 0; i < 3; i += 1) {
    out = out.replace(/\\frac\{([^}]*)\}\{([^}]*)\}/g, " $1 over $2 ");
    out = out.replace(/\\sqrt\{([^}]*)\}/g, " the square root of $1 ");
  }

  // Named operators & Greek letters.
  out = out.replace(/\\(times|cdot)/g, " times ");
  out = out.replace(/\\div/g, " divided by ");
  out = out.replace(/\\pm/g, " plus or minus ");
  out = out.replace(/\\approx/g, " is roughly ");
  out = out.replace(/\\neq/g, " is not equal to ");
  out = out.replace(/\\(?:le|leq)\b/g, " is at most ");
  out = out.replace(/\\(?:ge|geq)\b/g, " is at least ");
  out = out.replace(/\\(?:to|rightarrow)\b/g, " approaches ");
  out = out.replace(/\\sum/g, " the sum of ");
  out = out.replace(/\\int/g, " the integral of ");
  out = out.replace(/\\circ/g, " degrees ");
  out = out.replace(/\\([a-zA-Z]+)/g, (_m, name: string) => {
    const key = name.toLowerCase();
    return GREEK_WORDS[key] ? ` ${GREEK_WORDS[key]} ` : ` ${name} `;
  });

  // Exponents like x^2, x^3, a^n, 10^{-3}
  out = out.replace(/\^\{2\}|\^2\b/g, " squared");
  out = out.replace(/\^\{3\}|\^3\b/g, " cubed");
  out = out.replace(/\^\{([^}]+)\}/g, " to the power of $1");
  out = out.replace(/\^([a-zA-Z0-9-]+)/g, " to the power of $1");

  // Subscripts like x_1 -> "x 1"
  out = out.replace(/_\{([^}]+)\}/g, " $1");
  out = out.replace(/_([a-zA-Z0-9])/g, " $1");

  out = out.replace(/[{}]/g, " ");
  out = out.replace(/=/g, " equals ");
  out = out.replace(/\s+/g, " ").trim();
  return out;
}

/**
 * Convert raw model output into natural, human-speakable prose for Voice mode.
 * Handles accidental markdown, code blocks, URLs, LaTeX math, symbols, and
 * written abbreviations so the assistant always sounds spoken — never like a
 * webpage or textbook being read aloud.
 */
export function normalizeSpokenText(raw: string): string {
  if (!raw?.trim()) return "";

  let text = raw.replace(/\r\n/g, "\n");

  // Replace fenced code blocks with a brief natural remark.
  text = text.replace(
    /```[\s\S]*?```/g,
    " I can share that code in regular chat if you'd like. ",
  );

  // Drop markdown table divider lines and simplify table rows to spoken phrases.
  text = text
    .split("\n")
    .filter((line) => !/^\s*\|?[\s:-]+\|[\s|:-]*$/.test(line))
    .map((line) => {
      if (/^\s*\|.*\|\s*$/.test(line)) {
        return line
          .split("|")
          .map((cell) => cell.trim())
          .filter(Boolean)
          .join(", ");
      }
      return line;
    })
    .join("\n");

  // Convert display & inline LaTeX math into spoken English.
  text = text.replace(
    /\$\$([\s\S]*?)\$\$/g,
    (_m, expr: string) => ` ${convertLatexFragment(expr)} `,
  );
  text = text.replace(
    /\\\[([\s\S]*?)\\\]/g,
    (_m, expr: string) => ` ${convertLatexFragment(expr)} `,
  );
  text = text.replace(
    /\\\(([\s\S]*?)\\\)/g,
    (_m, expr: string) => ` ${convertLatexFragment(expr)} `,
  );
  // Single-dollar inline math (avoid matching currency like "$20 or $49.99").
  text = text.replace(
    /\$(?!\s)([^$\n]+?)(?<!\s)\$(?!\d)/g,
    (match, expr: string) => {
      const trimmed = expr.trim();
      if (/^\d+(?:[.,]\d+)?(?:\s|$)/.test(trimmed)) return match;
      if (/[\\^_=+\-*/a-zA-Z]/.test(trimmed)) {
        return ` ${convertLatexFragment(trimmed)} `;
      }
      return match;
    },
  );

  // Plain algebraic powers like "x^2" or "a^2 + b^2 = c^2" outside LaTeX delimiters.
  text = text.replace(/\b([a-zA-Z0-9]+)\^2\b/g, "$1 squared");
  text = text.replace(/\b([a-zA-Z0-9]+)\^3\b/g, "$1 cubed");
  text = text.replace(/\b([a-zA-Z0-9]+)\^([a-zA-Z0-9]+)\b/g, "$1 to the $2");

  // Strip images, turn markdown links into link text, drop bare URLs & citations.
  text = text.replace(/!\[([^\]]*)\]\([^)]+\)/g, "$1");
  text = text.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1");
  text = text.replace(/https?:\/\/[^\s)]+/gi, "");
  text = text.replace(/\[\d+\]/g, "");

  // Strip inline code ticks and markdown emphasis/headings/bullets.
  text = text.replace(/`([^`]+)`/g, "$1");
  text = text.replace(/^[ \t]*#{1,6}[ \t]+/gm, "");
  text = text.replace(/^[ \t]*[-*•+][ \t]+/gm, "");
  text = text.replace(/^[ \t]*\d+\.[ \t]+/gm, "");
  text = text.replace(/^[ \t]*>[ \t]*/gm, "");
  text = text.replace(/[*_~]+/g, "");

  // Remove emojis / decorative symbols that TTS pronounces awkwardly.
  text = text.replace(/[\p{Extended_Pictographic}\uFE0F\u200D]+/gu, "");

  // Expand clunky written abbreviations into natural spoken words.
  text = text.replace(/\be\.g\.,?\s*/gi, "for example, ");
  text = text.replace(/\bi\.e\.,?\s*/gi, "that is, ");
  text = text.replace(/\betc\./gi, "and so on");
  text = text.replace(/\bvs\./gi, "versus");
  text = text.replace(/\bw\/o\b/gi, "without");
  text = text.replace(/\bw\//gi, "with ");
  text = text.replace(/\bapprox\./gi, "roughly");

  // Replace math/punctuation symbols with spoken words.
  for (const [pattern, replacement] of UNICODE_SYMBOL_WORDS) {
    text = text.replace(pattern, replacement);
  }
  // Standalone equals between expressions (not inside words).
  text = text.replace(/\s=\s/g, " equals ");

  // Turn line breaks into natural pauses without leaving awkward ":." or "..".
  text = text.replace(/:\s*\n+/g, ". ");
  text = text.replace(/\n+/g, ". ");
  text = text.replace(/([.!?])\s*\./g, "$1");
  text = text.replace(/\.{2,}/g, ".");
  text = text.replace(/\s+([,.;:!?])/g, "$1");
  text = text.replace(/\(\s*\)/g, "");
  text = text.replace(/\s{2,}/g, " ");

  // Clean stray leading/trailing dashes or separators.
  text = text.replace(/^\s*[.,;:-]+\s*/, "").trim();

  return text;
}

/**
 * Split normalized spoken text into natural sentence chunks so browser
 * SpeechSynthesis plays smoothly with human cadence and never hits Chrome's
 * ~15-second utterance cutoff.
 */
export function splitIntoSpokenSentences(
  text: string,
  maxChunkChars = 220,
): string[] {
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (!cleaned) return [];

  const sentences = cleaned.match(/[^.!?]+[.!?]+|[^.!?]+$/g) ?? [cleaned];
  const chunks: string[] = [];
  let current = "";

  for (const rawSentence of sentences) {
    const sentence = rawSentence.trim();
    if (!sentence) continue;

    if (!current) {
      current = sentence;
    } else if (current.length + 1 + sentence.length <= maxChunkChars) {
      current = `${current} ${sentence}`;
    } else {
      chunks.push(current);
      current = sentence;
    }
  }

  if (current) chunks.push(current);
  return chunks;
}

// Initialisms that speech synthesizers often mispronounce as words (e.g. "AGI" -> "agi").
// Note: intentionally excludes word-acronyms like NASA, ASAP, RAM, GIF, YOLO.
const SPOKEN_INITIALISMS = new Set([
  "AGI",
  "AI",
  "API",
  "ASI",
  "ANI",
  "AWS",
  "BLE",
  "BTW",
  "CD",
  "CDN",
  "CI",
  "CLI",
  "CNN",
  "CPU",
  "CRM",
  "CSS",
  "CSV",
  "CV",
  "DC",
  "DL",
  "DNS",
  "EMI",
  "EQ",
  "ERP",
  "EU",
  "FAQ",
  "FBI",
  "FPS",
  "FTP",
  "FYI",
  "GAN",
  "GB",
  "GBP",
  "GCP",
  "GDP",
  "GMT",
  "GPS",
  "GPT",
  "GPU",
  "GST",
  "HDR",
  "HTML",
  "HTTP",
  "HTTPS",
  "IDE",
  "INR",
  "IQ",
  "IST",
  "JS",
  "JWT",
  "KB",
  "KPI",
  "LCD",
  "LED",
  "LLM",
  "LTE",
  "MB",
  "MCP",
  "MFA",
  "ML",
  "MVP",
  "NFC",
  "NLP",
  "OKR",
  "OLED",
  "ORM",
  "OS",
  "PC",
  "PDF",
  "PNG",
  "PR",
  "PRD",
  "PST",
  "QR",
  "RBI",
  "RGB",
  "RL",
  "RNN",
  "ROI",
  "RPC",
  "SDK",
  "SEO",
  "SFTP",
  "SLA",
  "SLM",
  "SMS",
  "SQL",
  "SSD",
  "SSH",
  "SSL",
  "SSO",
  "STT",
  "SVG",
  "TB",
  "TCP",
  "TLS",
  "TS",
  "TTS",
  "TV",
  "UAT",
  "UDP",
  "UI",
  "UK",
  "UN",
  "UPI",
  "URL",
  "US",
  "USA",
  "USB",
  "USD",
  "UTC",
  "UX",
  "VLM",
  "VPN",
  "VR",
  "WAV",
  "WHO",
  "XML",
  "XR",
  "YAML",
  "HDMI",
  "JSON",
  "CRUD",
  "CORS",
  "B2B",
  "B2C",
  "MP3",
  "MP4",
  "UT",
  "AR",
]);

const EXACT_SPOKEN_OVERRIDES: Record<string, string> = {
  SQL: "sequel",
  JSON: "jay-son",
  YAML: "yammel",
  SaaS: "sass",
  PaaS: "pass",
  IaaS: "eye-ass",
  "Wi-Fi": "why-fye",
  "C++": "C plus plus",
  "C#": "C sharp",
  "Node.js": "Node J S",
  "Next.js": "Next J S",
  "React.js": "React J S",
  "Vue.js": "View J S",
  TypeScript: "TypeScript",
  kWh: "kilowatt hours",
  "km/h": "kilometers per hour",
  mph: "miles per hour",
  B2B: "B to B",
  B2C: "B to C",
  gRPC: "G R P C",
  OAuth: "oh-auth",
  OpenAI: "Open A I",
  AiBoT: "A I Bot",
};

/**
 * Prepare normalized spoken text specifically for SpeechSynthesis playback.
 * Keeps the transcript readable ("AGI", "API", "Next.js") while ensuring the
 * voice pronounces initialisms and tech terms cleanly like a real human.
 */
export function formatForSpeechSynthesis(text: string, locale = "en"): string {
  const normalized = normalizeSpokenText(text);
  if (!normalized) return "";
  if (locale === "hi") return normalized;

  let out = normalized;

  // Apply explicit tech/brand pronunciation overrides first.
  for (const [term, spoken] of Object.entries(EXACT_SPOKEN_OVERRIDES)) {
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    out = out.replace(
      new RegExp(`(^|[^a-zA-Z0-9])${escaped}(?=$|[^a-zA-Z0-9])`, "g"),
      `$1${spoken}`,
    );
  }

  // Expand units glued or spaced next to numbers BEFORE spelling initialisms
  // so both "16GB" and "16 GB" become "16 gigabytes".
  out = out.replace(/\b(\d+)\s*ms\b/g, "$1 milliseconds");
  out = out.replace(/\b(\d+)\s*GHz\b/gi, "$1 gigahertz");
  out = out.replace(/\b(\d+)\s*MHz\b/gi, "$1 megahertz");
  out = out.replace(/\b(\d+)\s*GB\b/g, "$1 gigabytes");
  out = out.replace(/\b(\d+)\s*MB\b/g, "$1 megabytes");
  out = out.replace(/\b(\d+)\s*KB\b/g, "$1 kilobytes");
  out = out.replace(/\b(\d+)\s*TB\b/g, "$1 terabytes");
  out = out.replace(/\b(\d+)\s*FPS\b/g, "$1 frames per second");

  // Spell out uppercase initialisms (and simple plurals like "APIs", "GPUs", "LLMs")
  // using spaces so British/US neural voices articulate each letter fluidly
  // instead of trying to pronounce "AGI" as "agg-ee".
  out = out.replace(/\b([A-Z]{2,5})(s?)\b/g, (match, acr: string, plural) => {
    if (!SPOKEN_INITIALISMS.has(acr)) return match;
    if (acr === "OK") return "okay";
    const spelled = acr.split("").join(" ");
    return plural ? `${spelled}s` : spelled;
  });

  // Also handle "A.G.I." / "U.S." dotted forms cleanly.
  out = out.replace(
    /\b([A-Z])\.([A-Z])\.(?:([A-Z])\.)?(?:([A-Z])\.)?\b/g,
    (m) => m.replace(/\./g, " ").replace(/\s+/g, " ").trim(),
  );

  return out.replace(/\s{2,}/g, " ").trim();
}
