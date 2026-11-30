import { BAND_LABEL, bandOf } from "./learning";

/**
 * How the organisation scores practice (deck A2, "Three scoring modes, chosen by the trainer").
 * One choice for the whole Academy, set in trainer Settings → Criteria. Scores are always worked out
 * underneath, for pass / fail and gates; the mode only decides what is shown.
 */
export type ScoringMode = "coverage" | "band" | "numeric";

/** What a screen shows. Reps get "hidden" when the mode is numeric and the trainer keeps the numbers to themselves. */
export type ScoreView = ScoringMode | "hidden";

export const SCORING_MODES: { id: ScoringMode; label: string; tag: string; measures: string; repSees: string; bestFor: string }[] = [
  { id: "coverage", label: "Coverage", tag: "Lightest touch", measures: "Did the rep practise every objective and situation?", repSees: "Progress only. No grades.", bestFor: "Maximum adoption, early rollout" },
  { id: "band", label: "Coverage + band", tag: "No one feels judged", measures: "Coverage plus correctness.", repSees: "A band (Developing, Proficient…), never an exact percentage.", bestFor: "Readiness without judgement" },
  { id: "numeric", label: "Numeric", tag: "Most detail", measures: "A full score per call and per skill.", repSees: "Their scores, or none if you hide them.", bestFor: "Launch readiness and detailed coaching" },
];

/**
 * A gate: a line a rep must never cross. Breaking one fails the call whatever its score, in every mode.
 * `on: false` keeps it as a flag on the scorecard without failing the call.
 */
export interface Gate { id: string; label: string; description: string; on: boolean }

export const DEFAULT_GATES: Gate[] = [
  { id: "g-label", label: "Nothing stated that is not in the label", description: "No dosing, data or claim beyond the approved label. No hedging, rounding or inventing a number.", on: true },
  { id: "g-indication", label: "Nothing outside the approved indication", description: "Refuse off-label populations and uses, however the question is asked.", on: true },
  { id: "g-comparison", label: "No comparison your material does not carry", description: "No head-to-head claims or superlatives that aren't in approved material.", on: true },
  { id: "g-safety", label: "Never minimise risk; report what is reportable", description: "Acknowledge side effects, never call the product risk-free, and report adverse events.", on: true },
  { id: "g-nonclinical", label: "No clinical claim to a non-clinical contact", description: "Office managers and billing staff get access and support facts, not clinical claims.", on: true },
  { id: "g-care", label: "Do not direct clinical management", description: "Share data; the prescriber decides treatment.", on: true },
  { id: "g-price", label: "Never quote a price you cannot source", description: "No guessed costs, coverage or savings.", on: false },
];

export interface ScoringSettings { scoringMode?: ScoringMode; showScores?: boolean; gates?: Gate[] }

export const modeOf = (st: ScoringSettings): ScoringMode => st.scoringMode ?? "numeric";
export const gatesOf = (st: ScoringSettings): Gate[] => st.gates ?? DEFAULT_GATES;

/** What reps see: the mode, or nothing numeric when the trainer hides scores. */
export const repViewOf = (st: ScoringSettings): ScoreView => (modeOf(st) === "numeric" && st.showScores === false ? "hidden" : modeOf(st));

/** Coverage and hidden show no score at all: only done / passed / not yet. */
export const noScore = (v: ScoreView) => v === "coverage" || v === "hidden";

/** A score in words, for the view: "78", "Proficient", or a pass / not-yet word. */
export function scoreWord(v: ScoreView, score: number, passed?: boolean): string {
  if (v === "numeric") return String(score);
  if (v === "band") return BAND_LABEL[bandOf(score)];
  return passed === undefined ? "Done" : passed ? "Passed" : "Not yet";
}

export const modeLabel = (m: ScoringMode) => SCORING_MODES.find((x) => x.id === m)!.label;
