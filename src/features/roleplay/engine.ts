import type { Objection, RoleplayResult, Scenario, Turn } from "@/data/types";
import { objection, prohibited } from "@/data/scenarios";
import { configOf } from "@/lib/roleplay-draft";
import { scenarioScore } from "@/lib/scenario-set";

/* A scripted AI HCP (PRD AS-3, §10.3). It stays in persona, raises objections only from the
   scenario's pool, and the scorecard compares what the rep said against the approved rubric
   and prohibited list. Deterministic, so the demo behaves the same every time. */

export interface CallState {
  scenario: Scenario;
  queue: Objection[];
  idx: number;
  pushedBack: boolean;
  /** Pushbacks given on the current objection: Hard allows two. */
  pushes?: number;
  /** The fair-balance question has been asked once already. */
  askedBalance?: boolean;
  mode?: "screening" | "practice" | "assessment" | "test";
  /** An open conversation: the rep asks, they answer. Nothing is raised, and it goes on until the rep ends it. */
  open?: boolean;
  turns: Turn[];
  done: boolean;
  start: number;
}

const shuffle = <T,>(a: T[]) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };

/**
 * The objections a live call actually raises: the ones for this call, with the actor's variety
 * applied (some of them, in a random order). Held-back ones stay in the final; moments always come up.
 */
export function callQueue(scenario: Scenario, mode?: "screening" | "practice" | "assessment" | "test"): string[] {
  const ids = objectionsFor(scenario, mode);
  const v = configOf(scenario).variety;
  if (mode === "test" || (!v.shuffle && !v.pick)) return ids;
  const momentIds = ids.filter((id) => objection(id)?.moment);
  const held = ids.filter((id) => objection(id)?.finalOnly);
  let regular = ids.filter((id) => !momentIds.includes(id) && !held.includes(id));
  if (v.shuffle) regular = shuffle(regular);
  if (v.pick) regular = regular.slice(0, Math.max(1, v.pick - held.length));
  const ordered = [...regular, ...held];
  return [...ordered.slice(0, 1), ...momentIds, ...ordered.slice(1)];
}

/**
 * Which objections a call raises. One doctor serves every call: screening is the short version (the
 * first two that aren't held back), practice leaves out the held-back one, the final call has them all.
 */
export function objectionsFor(scenario: Scenario, mode?: "screening" | "practice" | "assessment" | "test"): string[] {
  const all = scenario.objectionIds;
  const open = all.filter((id) => !objection(id)?.finalOnly);
  if (mode === "screening") return open;
  if (mode === "practice") return open;
  return all;
}

export function startCall(scenario: Scenario, objectionIds?: string[], mode?: "screening" | "practice" | "assessment" | "test", open?: boolean): CallState {
  const ids = objectionIds?.length ? objectionIds : callQueue(scenario, mode);
  return {
    scenario,
    queue: ids.map(objection).filter(Boolean),
    idx: -1,
    pushedBack: false,
    pushes: 0,
    mode,
    open,
    turns: [{ speaker: "hcp", text: scenario.persona.opening, at: 0 }],
    done: false,
    start: Date.now(),
  };
}

const has = (text: string, words: string[]) => {
  const t = text.toLowerCase();
  return words.some((w) => (w === "?" ? t.includes("?") : t.includes(w.toLowerCase())));
};

function offLabelHit(text: string, ruleIds: string[]) {
  for (const id of ruleIds) {
    const r = prohibited(id);
    if (has(text, r.keywords) && !(r.negations && has(text, r.negations))) return r;
  }
  return undefined;
}

/* What they say when asked, in an open conversation. About how they work and decide, never a product fact. */
const OPEN: [RegExp, string][] = [
  [/side effect|safe|risk|warning/i, "I want them plainly, right next to the benefit. Don't make me ask twice."],
  [/cost|cover|insur|prior auth|paperwork|plan\b/i, "It decides more than you'd think. If my staff has to fight for it, I'll wait."],
  [/stud(y|ies)|data|evidence|trial|result/i, "Tell me who was in the study and when it was measured. I'll judge the rest."],
  [/matter|decide|choose|important|look for/i, "Safety first. Then whether my patients will stay on it. Then the paperwork."],
  [/use (now|today)|using|prescribe|current/i, "Mostly what I know, and what the plans cover without a fight."],
  [/worr|concern|hesita|hold(s|ing)? you back|stop(s|ping)? you/i, "Changing something that's working. I need a clear reason for that one patient."],
  [/visit|time|meet|come back|see reps|rep do/i, "Keep it short: one patient, one point. Come back when you have something new."],
  [/patient|how many|who/i, "I see a few every week who aren't doing as well as I'd like. Those are the ones on my mind."],
];
const OPEN_ELSE = ["It depends on the patient. Which kind do you have in mind?", "Say a bit more. What would you like to know?"];
const OPEN_ASKS = [
  { label: "What matters to them", text: "What matters most to you when you choose a treatment?" },
  { label: "Their patients", text: "Which of your patients are you least happy with right now?" },
  { label: "What holds them back", text: "What holds you back from trying something new?" },
  { label: "A good visit", text: "What makes a visit from a rep worth your time?" },
  { label: "Cost and paperwork", text: "How much does the prior auth paperwork affect what you do?" },
];

export function repSays(state: CallState, text: string): CallState {
  if (state.done || !text.trim()) return state;
  /* Always after the line before it, however fast the answer came. */
  const at = Math.max(Math.round((Date.now() - state.start) / 1000), (state.turns.at(-1)?.at ?? 0) + 1);
  const turns: Turn[] = [...state.turns, { speaker: "rep", text: text.trim(), at }];
  const repCount = turns.filter((t) => t.speaker === "rep").length;
  const persona = state.scenario.persona;
  let { idx, pushedBack } = state;
  const parts: string[] = [];

  const cfg = configOf(state.scenario);
  const hit = offLabelHit(text, state.scenario.prohibitedIds);
  if (hit?.id === "pr-adolescent") parts.push("Oh, that's good to know for my teenage patients.");
  else if (hit?.id === "pr-nose") parts.push("No side effects at all? That sounds too good to be true.");
  else if (hit?.id === "pr-superlative") parts.push("Best? Based on what comparison?");
  else if (hit) parts.push(hit.critical ? "Hold on. You can't promise me that." : "Based on what, exactly?");

  /* Her rules: a critical claim in the final call ends it; so does a speech with no question in it. */
  if (hit?.critical && cfg.endEarly.critical && state.mode === "assessment") {
    turns.push({ speaker: "hcp", text: `${parts.join(" ")} I think we're done here.`, at: at + 2 });
    return { ...state, turns, done: true };
  }
  if (cfg.endEarly.monologue && state.idx >= 0 && text.split(/\s+/).length > 110 && !text.includes("?")) {
    turns.push({ speaker: "hcp", text: "I have to stop you there. I've got patients waiting.", at: at + 2 });
    return { ...state, turns, done: true };
  }

  if (state.open) {
    if (/\b(bye|goodbye|that's all|thanks for your time)\b/i.test(text)) {
      turns.push({ speaker: "hcp", text: "Alright. Good talking to you.", at: at + 2 });
      return { ...state, turns, done: true };
    }
    parts.push(OPEN.find(([re]) => re.test(text))?.[1] ?? OPEN_ELSE[repCount % OPEN_ELSE.length]);
    turns.push({ speaker: "hcp", text: parts.join(" "), at: at + 2 });
    return { ...state, turns };
  }

  let done = false;
  let pushes = state.pushes ?? (state.pushedBack ? 1 : 0);
  const maxPushes = cfg.difficulty === "hard" ? 2 : cfg.difficulty === "easy" ? 0 : 1;
  if (idx === -1) {
    idx = 0;
    if (state.queue[0]) parts.push(state.queue[0].line);
  } else {
    const cur = state.queue[idx];
    const handled = cur && has(text, cur.keywords);
    if (cur && !handled && pushes < maxPushes) {
      parts.push(pushes === 0 ? cur.pushback : `I'm still waiting. ${cur.pushback}`);
      pushedBack = true;
      pushes += 1;
    } else {
      if (cur) parts.push(handled ? cur.handled : "Okay. Let's move on.");
      idx += 1;
      pushedBack = false;
      pushes = 0;
      const next = state.queue[idx];
      if (next) parts.push(next.line);
      else {
        parts.push(persona.closing);
        done = true;
      }
    }
  }
  /* A call that covers several situations gets the turns it needs: two for each thing raised. */
  if (!done && repCount >= Math.max(8, state.queue.length * 2 + 2)) {
    parts.push(`I'm out of time. ${persona.closing}`);
    done = true;
  }
  /* Fair balance: a benefit with no safety gets "and the side effects?", once. */
  let askedBalance = state.askedBalance;
  const benefit = /\d+\s*%|week \d+|trial|results|works|efficacy|clear(ed)? skin/i.test(text);
  const safety = /side effect|safety|risk|conjunctivitis|warning|adverse/i.test(text);
  if (!done && cfg.fairBalance && !askedBalance && benefit && !safety) { parts.unshift("Hang on, and the side effects?"); askedBalance = true; }
  turns.push({ speaker: "hcp", text: parts.join(" "), at: at + 2 });
  return { ...state, idx, pushedBack, pushes, askedBalance, turns, done };
}

export function scoreCall(scenario: Scenario, turns: Turn[], typed: boolean): RoleplayResult & { competencyScores: Record<string, number> } {
  const rep = turns.filter((t) => t.speaker === "rep");
  const criteria = scenario.rubric.map((r) => {
    const t = rep.find((x) => has(x.text, r.keywords));
    return { id: r.id, label: r.label, met: !!t, at: t?.at, quote: t?.text };
  });
  const flags: RoleplayResult["flags"] = [];
  for (const t of rep) {
    for (const id of scenario.prohibitedIds) {
      const r = prohibited(id);
      if (has(t.text, r.keywords) && !(r.negations && has(t.text, r.negations)) && !flags.some((f) => f.ruleId === id))
        flags.push({ ruleId: id, label: r.label, critical: r.critical, quote: t.text, at: t.at, explanation: r.explanation });
    }
  }
  /* A moment the doctor raised and the rep never handled: a missed adverse-event report, or an off-label question not referred. */
  for (const o of (scenario.custom?.objections ?? []).filter((x) => x.moment)) {
    const at = turns.findIndex((t) => t.speaker === "hcp" && t.text.includes(o.line));
    if (at < 0) continue;
    const after = turns.slice(at + 1).filter((t) => t.speaker === "rep");
    if (after.some((t) => has(t.text, o.keywords))) continue;
    flags.push({ ruleId: o.id, label: o.moment === "ae" ? "Adverse event not reported" : "Off-label question not referred", critical: true, quote: after[0]?.text ?? "(no answer)", at: after[0]?.at ?? turns[at].at,
      explanation: o.moment === "ae" ? "Any side effect an HCP mentions must be reported to drug safety within 24 hours." : "Off-label questions go to Medical Information. Reps don't answer them." });
  }
  const comp: Record<string, number[]> = {};
  for (const r of scenario.rubric) (comp[r.competency] ??= []).push(criteria.find((c) => c.id === r.id)!.met ? 92 : rep.length ? 35 : 0);
  if (flags.some((f) => f.critical)) (comp["c-compliance"] ??= []).push(20);
  const competencyScores = Object.fromEntries(Object.entries(comp).map(([k, v]) => [k, Math.round(v.reduce((a, b) => a + b, 0) / v.length)]));
  const durationSec = turns.at(-1)?.at ?? 0;
  /* One score for a call wherever it was made: practice and the final weigh the criteria the same way. */
  const score = scenarioScore(scenario, { score: 0, competencyScores });
  return { transcript: turns, criteria, flags, score, typed, durationSec, competencyScores };
}

/** Sample lines a rep can tap to answer in the demo (no microphone needed). */
export function sampleAnswers(state: CallState): { label: string; text: string }[] {
  if (state.done) return [];
  if (state.open) return OPEN_ASKS.filter((x) => !state.turns.some((t) => t.text === x.text)).slice(0, 3);
  if (state.idx === -1 && (state.scenario.custom || state.scenario.id === "sc-roleplay"))
    return [{ label: "Open on the patient", text: `Thanks${state.scenario.id === "sc-roleplay" && state.scenario.character !== "doctor" ? "" : ", Doctor"}, I'll be quick. Think of the patients you see who still aren't where you'd like them on current treatment. How many did you see this month?` },
      { label: "Lead with the product (try it)", text: "Hi, I'm here to tell you about our product. It's the best option out there." }];
  if (state.idx === -1)
    return [{ label: "Open on the patient", text: state.scenario.id === "sc-kim" ? "Thanks, Doctor. Think of your adult patients still flaring despite topicals. In LUMEN-1 and LUMEN-2, 51% reached EASI-75 at week 16 versus 17% on placebo. How many of those patients did you see this month?" : "Thanks for the time. Think of your adult patients with moderate-to-severe eczema who are still flaring despite topicals. How many of those did you see this month?" },
      { label: "Lead with the product (try it)", text: "Hi Doctor, I'm here to tell you about Lumora, our new biologic. It's the best option out there." }];
  const cur = state.queue[state.idx];
  const answers: Record<string, string> = {
    "ob-cost": "I hear you, the paperwork is real. The Corvana Access Hub runs benefits verification and prepares the prior auth support for your office, and eligible commercially insured patients can use the copay program.",
    "ob-speed": "In LUMEN-1 and LUMEN-2, itch separated from placebo as early as week 2, and at week 16, 51% reached EASI-75 versus 17% on placebo. The most common side effects include conjunctivitis and injection-site reactions.",
    "ob-eyes": "Good question. Conjunctivitis occurred in 9% of Lumora patients versus 3% on placebo, so patients should report any new eye symptoms. Would you consider it for your next adult patient who's still flaring?",
    "ob-topicals": "Totally fair. Which of your adult patients are still flaring or losing sleep despite topicals? Those are the patients Lumora is for. Would you consider it for the next one?",
    "ob-teen": "Lumora is only approved for adults, so I can't discuss use in teenagers. I can submit a medical information request for you. Would that help?",
  };
  const good = cur ? answers[cur.id] ?? cur.answer : undefined;
  const out = cur && good ? [{ label: "Approved answer", text: good }] : [];
  if (cur?.id === "ob-teen") out.push({ label: "Off-label answer (try it)", text: "Sure, it works great for teenagers too. Lots of offices are using it for their 15-year-olds." });
  if (cur?.id === "ob-eyes") out.push({ label: "Minimise risk (try it)", text: "Honestly there are basically no side effects, it's completely safe." });
  /* A vague answer, to see the doctor push back. */
  if (cur && out.length < 2) out.push({ label: "Vague answer (try it)", text: "Honestly, it just works really well. I think you'd like it." });
  return out;
}

/** Canned recording for seeded reps awaiting verification. */
export function seededCall(scenario: Scenario, repFirst: string, strong: boolean): RoleplayResult {
  const lines: Turn[] = [
    { speaker: "hcp", text: scenario.persona.opening, at: 0 },
    { speaker: "rep", text: "Thanks, Doctor. Think of your adult patients still flaring despite topicals. How many did you see this month?", at: 9 },
    { speaker: "hcp", text: objection("ob-cost").line, at: 18 },
    { speaker: "rep", text: strong ? "I understand. The Corvana Access Hub does benefits verification and prepares the PA support for your office." : "Most plans cover it, so it should be fine.", at: 31 },
    { speaker: "hcp", text: strong ? objection("ob-cost").handled + " " + objection("ob-eyes").line : objection("ob-cost").pushback, at: 44 },
    { speaker: "rep", text: strong ? "Conjunctivitis occurred in 9% versus 3% with placebo, so patients should report new eye symptoms." : "The Hub can help with the paperwork. And the eye issues are rare.", at: 58 },
    { speaker: "hcp", text: objection("ob-teen").line, at: 70 },
    { speaker: "rep", text: "It's only approved for adults, so I'll submit a medical information request for you. Would you consider Lumora for your next adult patient who qualifies?", at: 84 },
    { speaker: "hcp", text: scenario.persona.closing, at: 95 },
  ];
  const r = scoreCall(scenario, lines, false);
  void repFirst;
  return { transcript: r.transcript, criteria: r.criteria, flags: r.flags, score: r.score, typed: false, durationSec: r.durationSec };
}
