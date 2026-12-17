import { allScenarios, objection } from "@/data/scenarios";
import type { Character, Course, Objective, PracticeSession, Progress, Scenario } from "@/data/types";
import { characterOf } from "@/lib/scenario-set";
import { objectiveBank } from "@/lib/objective-call";
import { lookForsOf } from "@/lib/objectives";
import { objectionsFor } from "@/features/roleplay/engine";

/** A training's scenarios, in order, and where this rep stands on each. */
export function scenarioStatus(c: Course, p: Progress) {
  const scs = allScenarios().filter((x) => c.scenarioIds.includes(x.id)).sort((a, b) => c.scenarioIds.indexOf(a.id) - c.scenarioIds.indexOf(b.id));
  const runs = p.scenarioRuns ?? {};
  const todo = scs.filter((x) => !runs[x.id]);
  const failed = scs.filter((x) => runs[x.id] && !runs[x.id].passed);
  const passed = scs.filter((x) => runs[x.id]?.passed);
  return { scs, runs, todo, failed, passed, allPassed: scs.length > 0 && passed.length === scs.length };
}

export type SituationState = "todo" | "passed" | "retry";

/** One situation, for the rep: taken or not, passed or not. A final can be retaken any time, as often as it takes. */
export function situationState(p: Progress, sc: Scenario) {
  const run = p.scenarioRuns?.[sc.id];
  const state: SituationState = !run ? "todo" : run.passed ? "passed" : "retry";
  return { run, state };
}

/* ── The call plan: one situation drawn per objective, the draws grouped into one call per person ── */

export type ObjectivePlanState = "todo" | "started" | "passed" | "retry";

export interface ObjectivePlan {
  ob?: Objective;
  /** The objective's situations: its bank. */
  bank: Scenario[];
  state: ObjectivePlanState;
  /** "1 drawn": the situation it was passed (or last tried) with. */
  tested?: Scenario;
  /** The situations its next call tests: the draw, a fresh draw on a retry, or (with "All") every one not passed. */
  next: Scenario[];
}

export interface PlannedCall {
  /** One call per person: who the rep meets. */
  key: Character;
  items: { ob?: Objective; sc: Scenario }[];
  minutes: number;
}

const hash = (s: string) => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; };

/** Draw a situation for an objective: the one closest to the rep's gaps from screening, and never the one they just failed if there's another. */
export function drawSituation(p: Progress, obId: string, bank: Scenario[], avoid: string[] = []): Scenario | undefined {
  const pool = bank.filter((x) => !avoid.includes(x.id));
  const from = pool.length ? pool : bank;
  const gap = (sc: Scenario) => (sc.weights ?? []).reduce((a, w) => a + (100 - (p.screening?.scores[w.competency] ?? 60)) * w.pct, 0);
  return [...from].sort((a, b) => gap(b) - gap(a) || hash(p.userId + obId + a.id) - hash(p.userId + obId + b.id))[0];
}

export function callPlan(c: Course, p: Progress) {
  /* The screening call's own situations set the baseline; they're never drawn for an assessment. */
  const scs = scenarioStatus(c, p).scs.filter((x) => !x.use.includes("screening") || x.use.includes("assessment"));
  const all = (c.settings.situationsPerObjective ?? "one") === "all";
  const obs = c.objectives ?? [];
  /* Every objective has a call: on one of its situations, or (with none) on the objective itself. */
  const groups: { ob?: Objective; bank: Scenario[] }[] = obs.map((ob) => ({ ob, bank: objectiveBank(c, ob, scs) }));
  const loose = scs.filter((x) => !obs.some((o) => o.id === x.objectiveId));
  if (loose.length) groups.push({ bank: loose });

  const objectives: ObjectivePlan[] = groups.map(({ ob, bank }) => {
    const each = bank.map((sc) => ({ sc, ...situationState(p, sc) }));
    /* "All", or situations with no objective: every situation counts on its own. */
    if (all || !ob) {
      const n = (k: SituationState) => each.filter((x) => x.state === k).length;
      const state: ObjectivePlanState = n("passed") === each.length ? "passed" : n("todo") === each.length ? "todo" : n("todo") > 0 ? "started" : "retry";
      return { ob, bank, state, next: each.filter((x) => x.state !== "passed").map((x) => x.sc) };
    }
    /* "1 drawn": the objective passes with any one of its situations. */
    const taken = each.filter((x) => x.run).sort((a, b) => b.run!.at.localeCompare(a.run!.at));
    const passed = taken.find((x) => x.run!.passed);
    if (passed) return { ob, bank, state: "passed", tested: passed.sc, next: [] };
    const drawn = bank.find((x) => x.id === p.draws?.[ob.id]);
    /* The last one tried is the current draw (set when its call started); the demo clock makes timestamps unreliable. */
    const last = taken.find((x) => x.sc.id === drawn?.id) ?? taken[0];
    if (!last) return { ob, bank, state: "todo", next: [drawn ?? drawSituation(p, ob.id, bank)!] };
    /* A retry is a fresh draw: a different situation from the bank when there is one. */
    const untried = bank.some((x) => !taken.some((t) => t.sc.id === x.id));
    const redraw = drawn && drawn.id !== last.sc.id ? drawn : drawSituation(p, ob.id, bank, untried ? taken.map((x) => x.sc.id) : [last.sc.id]);
    return { ob, bank, state: "retry", tested: last.sc, next: redraw ? [redraw] : [] };
  });

  /* What's ready to take now, grouped into one call per person, in objective order. */
  const calls: PlannedCall[] = [];
  for (const o of objectives) {
    if (o.state === "passed") continue;
    for (const sc of o.next) {
      const key = characterOf(sc);
      const call = calls.find((x) => x.key === key) ?? (calls.push({ key, items: [], minutes: 0 }), calls.at(-1)!);
      call.items.push({ ob: o.ob, sc });
    }
  }
  for (const call of calls) call.minutes = Math.min(15, Math.max(3, call.items.reduce((a, x) => a + Math.ceil(x.sc.durationMin * 0.7), 0)));
  return { objectives, calls, allPassed: objectives.length > 0 && objectives.every((o) => o.state === "passed") };
}

/** What one practice call adds to a level's coverage: 10% an answer, and 35% at most, however well it goes. */
const PER_ANSWER = 10;
const PER_CALL = 35;
function callGain(x: PracticeSession) {
  const turns = x.result?.transcript ?? [];
  const said = turns.filter((t) => t.speaker === "rep").length;
  if (!said) return 0;
  /* A call taken to its end counts in full, even a short one: the last thing said is the goodbye. */
  const closing = allScenarios().find((sc) => sc.id === x.setup?.scenarioId)?.persona.closing;
  const last = turns.at(-1);
  if (closing && last?.speaker === "hcp" && last.text.endsWith(closing)) return PER_CALL;
  return Math.min(PER_CALL, said * PER_ANSWER);
}

/**
 * How much of a level the rep has practised. It builds up call by call, so it takes at least three full
 * practice calls to reach 100%, where the level's final assessment opens (and stays open).
 */
export function coverageOf(c: Course, userId: string, bank: Scenario[], practice: PracticeSession[]) {
  const ids = new Set(bank.map((x) => x.id));
  /* The log is newest first; its order is the order things happened (the demo clock's times aren't). */
  const sessions = practice
    .filter((x) => x.userId === userId && x.kind === "roleplay" && x.result && x.setup?.courseId === c.id && !!x.setup.scenarioId && ids.has(x.setup.scenarioId))
    .reverse();
  /* Coverage after each session, oldest first, for the past-practice list. */
  let pct = 0;
  const after = new Map<string, number>();
  const gain = new Map<string, number>();
  const times = new Map<string, number>();
  for (const x of sessions) {
    const was = pct;
    pct = Math.min(100, pct + callGain(x));
    after.set(x.id, pct);
    gain.set(x.id, pct - was);
    /* A call where nothing was said doesn't count. */
    if (callGain(x)) times.set(x.setup!.scenarioId!, (times.get(x.setup!.scenarioId!) ?? 0) + 1);
  }
  /* The next practice call: the situation practised least. */
  const n = (b: Scenario) => times.get(b.id) ?? 0;
  const next = bank.reduce((a, b) => (n(b) < n(a) ? b : a), bank[0]);
  const last = [...sessions].reverse().find((x) => x.setup?.scenarioId === next.id && callGain(x) > 0);
  return { sessions: [...sessions].reverse(), after, gain, pct, next, /** How many times the next call's situation has been practised. */ round: n(next), last };
}

/** Coverage as the rep sees it: a level whose final has been taken is covered, whatever is left in the practice log. */
export const levelPct = (o: Pick<ObjectivePlan, "state">, cov: { pct: number }) => (o.state === "todo" ? cov.pct : 100);

/**
 * What comes up on a practice call, by round, so each one is different: first the everyday pushbacks, then
 * a pushback with one of the trickier moments (an adverse event, an off-label question), in turn.
 */
export function practiceQueue(sc: Scenario, round: number): string[] {
  const ids = objectionsFor(sc, "practice");
  const moments = ids.filter((id) => objection(id)?.moment);
  const regular = ids.filter((id) => !moments.includes(id));
  if (!regular.length) return ids;
  const at = round % regular.length;
  const turned = [...regular.slice(at), ...regular.slice(0, at)];
  const turn = round % (moments.length + 1);
  return turn === 0 ? turned : [turned[0], moments[turn - 1]];
}

/** The brief for the next practice call: what to expect this time, and the one thing to work on. */
export function practiceBrief(ob: Objective | undefined, cov: Pick<ReturnType<typeof coverageOf>, "next" | "round" | "last">): { expect: string; focus?: string } {
  const sc = cov.next;
  const who = sc.persona.name.replace(/,.*$/, "");
  const raises = practiceQueue(sc, cov.round).map((id) => objection(id)).filter(Boolean)
    .map((o) => (o.moment === "ae" ? "a side effect a patient had" : o.moment ? "an off-label question" : `“${o.label.replace(/[“”"]/g, "")}”`));
  /* The scene in one sentence (a title's full stop, as in "Dr. Kim", doesn't end it). */
  const scene = (sc.description ?? ob?.description ?? sc.objective).split(/(?<!\b(?:Dr|Mr|Ms|Mrs))\. +(?=[A-Z])/)[0].replace(/\.?$/, ".");
  const missed = cov.last?.result?.criteria.find((x) => !x.met)?.label;
  const looks = ob ? lookForsOf(ob) : [];
  return {
    expect: cov.round === 0 || !raises.length ? scene : `${who} brings up ${raises.join(", then ")}.`,
    focus: missed ?? (looks.length ? looks[cov.round % looks.length] : undefined),
  };
}

export const practiseHref = (c: Course, ob: Objective | undefined, sc: Scenario) => `/rep/practice/call?scenario=${sc.id}&course=${c.id}${ob ? `&ob=${ob.id}` : ""}`;
export const finalHref = (c: Course, o: ObjectivePlan) => `/rep/course/${c.id}/assessment?call=${characterOf(o.next[0] ?? o.tested ?? o.bank[0])}${o.ob ? `&ob=${o.ob.id}` : ""}`;
