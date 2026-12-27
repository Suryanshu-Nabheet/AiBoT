/**
 * AiBoT - AI-Powered Platform
 * Copyright (c) 2026 Suryanshu Nabheet
 * Licensed under MIT with Additional Commercial Terms
 * See LICENSE file for details
 */

"use client";

import { useMemo, useState } from "react";
import { Check, CheckCircle2, RotateCcw, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type QuizQuestion = {
  question: string;
  options: string[];
  answer: number;
  explanation?: string;
};

type QuizSpec = {
  title?: string;
  questions: QuizQuestion[];
};

function parseQuizSpec(raw: string): QuizSpec | null {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") return null;
    const obj = parsed as Partial<QuizSpec>;
    if (!Array.isArray(obj.questions) || obj.questions.length === 0)
      return null;
    const valid = obj.questions.filter(
      (q): q is QuizQuestion =>
        Boolean(q) &&
        typeof q.question === "string" &&
        Array.isArray(q.options) &&
        q.options.length >= 2 &&
        typeof q.answer === "number",
    );
    if (valid.length === 0) return null;
    return { title: obj.title, questions: valid };
  } catch {
    return null;
  }
}

export function QuizBlock({
  source,
  isGenerating = false,
}: {
  source: string;
  isGenerating?: boolean;
}) {
  const spec = useMemo(() => parseQuizSpec(source), [source]);
  const [answers, setAnswers] = useState<Record<number, number>>({});

  if (!spec) {
    if (isGenerating) {
      return (
        <div className="my-3.5 rounded-xl border border-border/70 bg-card p-4 text-xs text-muted-foreground animate-pulse">
          Preparing interactive quiz…
        </div>
      );
    }
    return (
      <pre className="my-3.5 overflow-x-auto rounded-xl border border-border/70 bg-card p-3 font-mono text-xs text-muted-foreground">
        {source}
      </pre>
    );
  }

  const answeredCount = Object.keys(answers).length;
  const correctCount = spec.questions.filter(
    (q, idx) => answers[idx] === q.answer,
  ).length;
  const pct = Math.round((answeredCount / spec.questions.length) * 100);

  return (
    <div
      data-testid="rich-quiz-block"
      className="my-4 overflow-hidden rounded-xl border border-border/70 bg-card shadow-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 bg-muted/30 px-4 py-3">
        <div>
          <h4 className="text-[13.5px] font-semibold text-foreground">
            {spec.title ?? "Quick Check"}
          </h4>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {answeredCount === 0
              ? `${spec.questions.length} ${spec.questions.length === 1 ? "question" : "questions"}`
              : `${correctCount}/${spec.questions.length} correct · ${answeredCount}/${spec.questions.length} answered`}
          </p>
        </div>
        {answeredCount > 0 && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setAnswers({})}
            className="h-7 gap-1 rounded-lg px-2 text-xs text-muted-foreground hover:text-foreground"
          >
            <RotateCcw className="size-3" />
            Reset
          </Button>
        )}
      </div>
      <div className="h-1 w-full bg-muted/50">
        <div
          className="h-full bg-primary transition-all duration-300"
          style={{ width: `${pct}%` }}
        />
      </div>

      <div className="divide-y divide-border/50">
        {spec.questions.map((q, qIdx) => {
          const picked = answers[qIdx];
          const isAnswered = picked !== undefined;
          const isCorrect = picked === q.answer;
          return (
            <div key={qIdx} className="space-y-2.5 p-4">
              <p className="text-[13.5px] font-medium text-foreground">
                <span className="mr-1.5 text-muted-foreground">
                  {qIdx + 1}.
                </span>
                {q.question}
              </p>
              <div className="grid gap-1.5">
                {q.options.map((opt, oIdx) => {
                  const isPicked = picked === oIdx;
                  const isRightOption = oIdx === q.answer;
                  return (
                    <button
                      key={oIdx}
                      type="button"
                      disabled={isAnswered}
                      onClick={() =>
                        setAnswers((prev) => ({ ...prev, [qIdx]: oIdx }))
                      }
                      className={cn(
                        "flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-[13px] transition-colors",
                        !isAnswered &&
                          "border-border/60 bg-background hover:border-primary/50 hover:bg-muted/40",
                        isAnswered &&
                          isRightOption &&
                          "border-emerald-500/50 bg-emerald-500/10 text-emerald-900 dark:text-emerald-200",
                        isAnswered &&
                          isPicked &&
                          !isRightOption &&
                          "border-red-500/50 bg-red-500/10 text-red-900 dark:text-red-200",
                        isAnswered &&
                          !isPicked &&
                          !isRightOption &&
                          "border-border/40 bg-background/50 text-muted-foreground",
                      )}
                    >
                      <span>{opt}</span>
                      {isAnswered && isRightOption ? (
                        <CheckCircle2 className="size-4 shrink-0 text-emerald-500" />
                      ) : isAnswered && isPicked && !isRightOption ? (
                        <XCircle className="size-4 shrink-0 text-red-500" />
                      ) : null}
                    </button>
                  );
                })}
              </div>
              {isAnswered && q.explanation ? (
                <p
                  className={cn(
                    "rounded-lg px-3 py-2 text-xs leading-relaxed",
                    isCorrect
                      ? "bg-emerald-500/10 text-emerald-900 dark:text-emerald-200"
                      : "bg-muted/50 text-muted-foreground",
                  )}
                >
                  {q.explanation}
                </p>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}

type StepItem = {
  title: string;
  detail?: string;
  done?: boolean;
};

type StepsSpec = {
  title?: string;
  steps: StepItem[];
};

function parseStepsSpec(raw: string): StepsSpec | null {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") return null;
    const obj = parsed as Partial<StepsSpec>;
    if (!Array.isArray(obj.steps) || obj.steps.length === 0) return null;
    const valid = obj.steps.filter(
      (s): s is StepItem => Boolean(s) && typeof s.title === "string",
    );
    if (valid.length === 0) return null;
    return { title: obj.title, steps: valid };
  } catch {
    return null;
  }
}

export function StepsBlock({
  source,
  isGenerating = false,
}: {
  source: string;
  isGenerating?: boolean;
}) {
  const spec = useMemo(() => parseStepsSpec(source), [source]);
  const [checked, setChecked] = useState<Record<number, boolean>>({});

  if (!spec) {
    if (isGenerating) {
      return (
        <div className="my-3.5 rounded-xl border border-border/70 bg-card p-4 text-xs text-muted-foreground animate-pulse">
          Building interactive checklist…
        </div>
      );
    }
    return (
      <pre className="my-3.5 overflow-x-auto rounded-xl border border-border/70 bg-card p-3 font-mono text-xs text-muted-foreground">
        {source}
      </pre>
    );
  }

  const isDone = (idx: number) =>
    checked[idx] ?? Boolean(spec.steps[idx]?.done);
  const doneCount = spec.steps.filter((_, idx) => isDone(idx)).length;
  const pct = Math.round((doneCount / spec.steps.length) * 100);

  return (
    <div
      data-testid="rich-steps-block"
      className="my-4 overflow-hidden rounded-xl border border-border/70 bg-card shadow-xs"
    >
      <div className="flex items-center justify-between gap-2 border-b border-border/60 bg-muted/30 px-4 py-2.5">
        <h4 className="text-[13.5px] font-semibold text-foreground">
          {spec.title ?? "Action Plan"}
        </h4>
        <span className="text-xs tabular-nums text-muted-foreground">
          {doneCount}/{spec.steps.length} done
        </span>
      </div>
      <div className="h-1 w-full bg-muted/50">
        <div
          className="h-full bg-emerald-500 transition-all duration-300"
          style={{ width: `${pct}%` }}
        />
      </div>
      <ol className="divide-y divide-border/45">
        {spec.steps.map((step, idx) => {
          const done = isDone(idx);
          return (
            <li key={idx}>
              <button
                type="button"
                onClick={() =>
                  setChecked((prev) => ({ ...prev, [idx]: !done }))
                }
                className="flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/30"
              >
                <span
                  className={cn(
                    "mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border text-[11px] font-semibold transition-colors",
                    done
                      ? "border-emerald-500 bg-emerald-500 text-white"
                      : "border-border text-muted-foreground",
                  )}
                >
                  {done ? (
                    <Check className="size-3" strokeWidth={2.8} />
                  ) : (
                    idx + 1
                  )}
                </span>
                <div className="min-w-0">
                  <p
                    className={cn(
                      "text-[13.5px] font-medium transition-colors",
                      done
                        ? "text-muted-foreground line-through"
                        : "text-foreground",
                    )}
                  >
                    {step.title}
                  </p>
                  {step.detail ? (
                    <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                      {step.detail}
                    </p>
                  ) : null}
                </div>
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
