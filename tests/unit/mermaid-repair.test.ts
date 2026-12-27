import { describe, expect, it } from "vitest";
import { buildMermaidRepairCandidates } from "@/lib/chat/mermaid-repair";

describe("buildMermaidRepairCandidates", () => {
  it("splits packed flowchart statements and normalizes subgraph keywords", () => {
    const source =
      "flowchart TD     Subgraph Development         Dev1[Developer<br>Git Repository] --> Build[Build]         Build --> Deploy{Deploy}         End([Production]) --> Subgraph{Real-Time Ops}     END";

    const [original, repaired] = buildMermaidRepairCandidates(source);

    expect(original).toBe(source);
    expect(repaired).toContain("flowchart TD\nsubgraph Development");
    expect(repaired).toContain("Dev1[Developer Git Repository]");
    expect(repaired).toContain("end");
  });

  it("leaves already valid multiline source unchanged", () => {
    const source = "flowchart TD\nA --> B";
    expect(buildMermaidRepairCandidates(source)).toEqual([source]);
  });

  it("closes subgraphs omitted by the model", () => {
    const [original, normalized, balanced] = buildMermaidRepairCandidates(
      "flowchart TD     subgraph System         A --> B",
    );

    expect(original).toContain("subgraph System");
    expect(normalized.match(/^end$/gm)).toBeNull();
    expect(balanced.match(/^end$/gm)).toHaveLength(1);
  });

  it("repairs the malformed AGI flowchart from the reported response", () => {
    const source = `flowchart TD
    Start((Current AI / Narrow AI)) --> |Task Specific | TaskAI1[Specialized Tasks]
    TaskAI1 -->|Learning | MLModel[Machine Learning Models]
    MLModel -->|Generalization Gap | [Narrow Capabilities]
    Subgraph AGI_Path["Path to AGI"]
        AGI1[General Reasoning] --> AGICap[Full Cognitive Abilities]
        Subgraph ASI_Path["Future Pathway"]
            AGICap -->|Optimization| ASI[Artificial Superintelligence]
        end
    end
    Start ==> |Goal | End((AGI / ASI State))`;

    const candidates = buildMermaidRepairCandidates(source);

    expect(
      candidates.some((candidate) =>
        candidate.includes("NarrowCapabilities[Narrow Capabilities]"),
      ),
    ).toBe(true);
    expect(
      candidates.some((candidate) => candidate.includes("subgraph AGI_Path")),
    ).toBe(true);
    expect(
      candidates.some((candidate) => candidate.includes("subgraph ASI_Path")),
    ).toBe(true);
  });

  it("strips emojis and preserves indentation on mindmap diagrams", () => {
    const source = `mindmap
  root((AI Mastery))
    Foundations
      Google AI Essentials
    Practice
      Build Mini Apps`;

    const candidates = buildMermaidRepairCandidates(source);
    expect(candidates.some((c) => c.includes("    Foundations"))).toBe(true);
    expect(
      candidates.some((c) => c.includes("      Google AI Essentials")),
    ).toBe(true);

    const withEmojis = `mindmap\n  root((🚀 AI Mastery))\n    ✅ Foundations\n      💻 Practice`;
    const cleaned = buildMermaidRepairCandidates(withEmojis).at(-1)!;
    expect(cleaned).not.toMatch(/🚀|✅|💻/);
    expect(cleaned).toContain("    Foundations");
    expect(cleaned).toContain("      Practice");
  });

  it("strips emojis, quotes special labels, and fixes unicode arrows in flowcharts", () => {
    const source = `flowchart TD
    A[✅ Stage 1: Basics (Core) & Math] → B[💻 Stage 2: Practice → Intermediate]
    Subgraph Stage 3: Projects (Final)
      B --> C[🏆 Portfolio]`;

    const candidates = buildMermaidRepairCandidates(source);
    const repaired = candidates.at(-1)!;
    expect(repaired).not.toMatch(/✅|💻|🏆/);
    expect(repaired).toContain('A["Stage 1: Basics (Core) & Math"]');
    expect(repaired).toContain("-->");
    expect(repaired).toContain('B["Stage 2: Practice → Intermediate"]');
    expect(repaired).toContain('["Stage 3: Projects (Final)"]');
    expect(repaired).toMatch(/\nend$/);
  });

  it("collapses multiline quoted labels and strips emojis in the reported learning path diagram", () => {
    const source = `flowchart TD
Start[Start Here!] --> Course["🌱 Beginner: Google AI Essentials
10 hours"]

    Course --> Practice["💻 Interactive Practice:<br>Kaggle Learn & Hugging Face"]

    Practice --> Challenge["🚀 Intermediate: Kaggle Competitions<br>Built-in datasets & notebooks"]

    Challenge --> Project["🏆 Advanced Projects:<br>Cross-platform deployment<br>Real data pipelines"]

    Project --> End[Learn AI! ✅]`;

    const candidates = buildMermaidRepairCandidates(source);
    const repaired = candidates.at(-1)!;
    expect(repaired).not.toMatch(/🌱|💻|🚀|🏆|✅/);
    expect(repaired).toContain(
      'Course["Beginner: Google AI Essentials 10 hours"]',
    );
    expect(repaired).toContain(
      'Practice["Interactive Practice: Kaggle Learn & Hugging Face"]',
    );
    expect(repaired).toContain(
      'Challenge["Intermediate: Kaggle Competitions Built-in datasets & notebooks"]',
    );
    expect(repaired).toContain(
      'Project["Advanced Projects: Cross-platform deployment Real data pipelines"]',
    );
    expect(repaired).toContain("Project --> End[Learn AI!]");
  });
});
