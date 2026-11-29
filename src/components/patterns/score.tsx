"use client";

import Link from "next/link";
import { useApp } from "@/store/app-store";
import { cn } from "@/lib/cn";
import type { Course, Progress } from "@/data/types";
import { pathProgress } from "@/features/rep/use-rep";
import { Chip } from "@/components/ui/chip";
import { Text } from "@/components/ui/text";
import { BandChip } from "@/components/patterns/academy";
import { gatesOf, modeLabel, modeOf, repViewOf, type ScoreView, type ScoringMode } from "@/lib/scoring";

/** What reps are shown, from the org's scoring mode and visibility. */
export const useRepView = (): ScoreView => useApp((s) => repViewOf(s.settings));

/** What trainers are shown: the mode itself (the reps' visibility toggle doesn't apply to them). */
export const useTrainerMode = (): ScoringMode => useApp((s) => modeOf(s.settings));

export const useGates = () => useApp((s) => gatesOf(s.settings));

/**
 * One score, shown the way the mode allows: the number, its band, or (coverage, or hidden numbers) only
 * whether it passed. The chips and text take their look from the side they sit on (trainer or rep theme tokens).
 */
export function ScoreValue({ score, view, passed, size = "xs", suffix }: { score: number | null | undefined; view: ScoreView; passed?: boolean; size?: "xs" | "sm" | "md"; suffix?: string }) {
  if (score === null || score === undefined) return <Text size="caption" tone="subtle">—</Text>;
  if (view === "numeric") return <span className="flex items-center gap-2"><Text size={size === "md" ? "subhead" : "body"} weight="bold" tabular>{score}{suffix}</Text><BandChip score={score} size={size} /></span>;
  if (view === "band") return <BandChip score={score} size={size} />;
  if (passed === undefined) return <Chip size={size} tone="ok">Done</Chip>;
  return <Chip size={size} tone={passed ? "ok" : "warn"}>{passed ? "Passed" : "Not yet"}</Chip>;
}

/** How far a rep is through a training (steps, files, objectives passed): the coverage measure. Certified counts as all of it. */
export const coverageFor = (p: Progress, c: Course) => (p.state === "certified" ? 100 : pathProgress(p, c).overall);

/** A score on the trainer's side, as the mode shows it: the number, its band, or (coverage) how far the rep got. */
export function TrainerScore({ mode, score, coverage }: { mode: ScoringMode; score?: number; coverage: number }) {
  if (mode === "coverage") return <Text size="body" tabular>{coverage}% <span className="text-ink-3">covered</span></Text>;
  if (score === undefined) return <Text size="body" tone="subtle">—</Text>;
  if (mode === "band") return <BandChip score={score} size="xs" />;
  return <Text size="body" tabular>{score}%</Text>;
}

/** A one-line reminder on trainer pages of the scoring mode in force, with the way to change it. */
export function ScoringModeNote({ className }: { className?: string }) {
  const mode = useTrainerMode();
  const show = useApp((s) => s.settings.showScores !== false);
  const what = mode === "coverage" ? "Showing coverage, not scores." : mode === "band" ? "Showing bands, not exact scores." : show ? "Showing full scores. Reps see theirs too." : "Showing full scores. Reps don't see theirs.";
  return (
    <div className={cn("flex flex-wrap items-center gap-2", className)}>
      <Chip size="sm" tone="brand">Scoring: {modeLabel(mode)}</Chip>
      <Text size="caption" tone="subtle">{what}</Text>
      <Link href="/trainer/settings/competencies" className="text-caption font-semibold text-brand-deep hover:underline">Change</Link>
    </div>
  );
}
