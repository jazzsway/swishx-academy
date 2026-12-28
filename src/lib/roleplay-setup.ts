import type { Character, Objection, PracticeSession, Product, RoleplayResult, Scenario } from "@/data/types";
import { OBJECTIONS, objection, scenario as getScenario } from "@/data/scenarios";
import { configOf } from "./roleplay-draft";

/*
 * A roleplay the rep sets up: the choices on the setup screen, and the call they make. The product comes
 * first; who's suggested, their specialty and what they push back on all follow from it.
 */

export type Role = Exclude<Character, "patient">;
export const ROLES: { id: Role; label: string; which: string }[] = [
  { id: "doctor", label: "Doctor", which: "Which doctor?" },
  { id: "nurse", label: "Nurse", which: "Which nurse?" },
  { id: "pharmacist", label: "Pharmacist", which: "Which pharmacist?" },
  { id: "manager", label: "Practice manager", which: "Which practice manager?" },
];

export interface Person { name: string; specialty: string }
const GP = "General practitioner";
/* Three doctors for each therapy area: the specialists who'd prescribe it first, then who else sees the patient. All fictional. */
const DOCTORS: Record<string, [string, string][]> = {
  Dermatology: [["Dr. Priyanka Rao", "Dermatologist"], ["Dr. Jonah Weiss", "Dermatologist"], ["Dr. Alicia Moreno", GP]],
  Rheumatology: [["Dr. Helen Marsh", "Rheumatologist"], ["Dr. Victor Osei", "Rheumatologist"], ["Dr. Alicia Moreno", GP]],
  Gastroenterology: [["Dr. Naomi Feld", "Gastroenterologist"], ["Dr. Peter Lindqvist", "Gastroenterologist"], ["Dr. Raymond Choi", GP]],
  Cardiology: [["Dr. Marcus Ellery", "Cardiologist"], ["Dr. Nicole Brennan", "Heart failure specialist"], ["Dr. Raymond Choi", GP]],
  Endocrinology: [["Dr. Farah Siddiqui", "Endocrinologist"], ["Dr. Neil Hargrove", "Endocrinologist"], ["Dr. Raymond Choi", GP]],
  Nephrology: [["Dr. Grant Holloway", "Nephrologist"], ["Dr. Ines Duarte", "Nephrologist"], ["Dr. Alicia Moreno", GP]],
  Oncology: [["Dr. Claire Donnelly", "Oncologist"], ["Dr. Samuel Adeyemi", "Oncologist"], ["Dr. Ruth Kessler", "Hematologist-oncologist"]],
  Hematology: [["Dr. Ruth Kessler", "Hematologist"], ["Dr. Leon Fischer", "Hematologist"], ["Dr. Claire Donnelly", "Oncologist"]],
  Neurology: [["Dr. Vivian Cho", "Neurologist"], ["Dr. Adrian Novak", "Headache specialist"], ["Dr. Raymond Choi", GP]],
  "Sleep medicine": [["Dr. Joanna Pike", "Sleep specialist"], ["Dr. Adrian Novak", "Neurologist"], ["Dr. Alicia Moreno", GP]],
  Psychiatry: [["Dr. Miriam Stone", "Psychiatrist"], ["Dr. Owen Castellano", "Psychiatrist"], ["Dr. Raymond Choi", GP]],
  Pulmonology: [["Dr. Diane Foster", "Pulmonologist"], ["Dr. Karl Jensen", "Pulmonologist"], ["Dr. Alicia Moreno", GP]],
  "Rare disease": [["Dr. Simone Laurent", "Neuromuscular specialist"], ["Dr. Theo Bergman", "Medical geneticist"], ["Dr. Vivian Cho", "Neurologist"]],
  "Infectious disease": [["Dr. Hannah Reyes", "Infectious disease specialist"], ["Dr. Walter Finch", "Geriatrician"], ["Dr. Raymond Choi", GP]],
};
const ANY_DOCTOR: [string, string][] = [["Dr. Sam Rivera", "Physician"], ["Dr. Raymond Choi", GP], ["Dr. Alicia Moreno", GP]];
const OTHERS: Record<Exclude<Role, "doctor">, string[]> = {
  nurse: ["Nurse Tom Becker", "Nurse Grace Obi", "Nurse Ana Ruiz"],
  pharmacist: ["Mei Lin, PharmD", "Sam Patel, PharmD", "Jon Reyes, PharmD"],
  manager: ["Dana Whitfield", "Luis Romero", "Karen Holt"],
};
/** Who to suggest for this product and role: three people. */
export function peopleFor(role: Role, area: string): Person[] {
  if (role === "doctor") return (DOCTORS[area] ?? ANY_DOCTOR).map(([name, specialty]) => ({ name, specialty }));
  const specialty = role === "nurse" ? `${area} nurse` : role === "pharmacist" ? "Specialty pharmacist" : "Practice manager";
  return OTHERS[role].map((name) => ({ name, specialty }));
}

/** How they come across: how they open, how hard they push back, and how much they raise. From easiest to hardest. */
export const MOODS = [
  { id: "friendly", label: "Friendly", hello: "Good to hear from you.", difficulty: "easy", raises: ["ob-cost"] },
  { id: "neutral", label: "Neutral", hello: "Hi. Go ahead.", difficulty: "standard", raises: ["ob-eyes", "ob-cost"] },
  { id: "skeptical", label: "Skeptical", hello: "I'll be honest, I'm not convinced.", difficulty: "standard", raises: ["ob-cost", "ob-speed"] },
  { id: "hostile", label: "Hostile", hello: "I don't have time for this. Make it quick.", difficulty: "hard", raises: ["ob-topicals", "ob-cost", "ob-speed"] },
] as const;
export type MoodId = (typeof MOODS)[number]["id"];

export const PURPOSES = [
  { id: "introduction", label: "Introduction", hint: "They haven't heard about it from you yet.", line: (b: string) => `What's ${b}, and why should I care?` },
  { id: "consideration", label: "Consideration", hint: "They know it and are weighing it up.", line: (b: string) => `I've read a little about ${b}, but I still have questions.` },
  { id: "launch", label: "Launch", hint: "It's new, and they want to know what changes.", line: (b: string) => `So ${b} is out now. What do I need to know?` },
  { id: "conversion", label: "Conversion", hint: "They use something else today.", line: (b: string) => `I'm still using what I know. Why would I start a patient on ${b}?` },
  { id: "retention", label: "Retention", hint: "They already use it.", line: (b: string) => `I have a few patients on ${b} already. Why should I keep going with it?` },
] as const;
export type PurposeId = (typeof PURPOSES)[number]["id"];

export const CALL_TYPES = [
  { id: "ask", label: "Ask anything", hint: "An open conversation: you ask, they answer. Not scored." },
  { id: "assist", label: "Assist mode", hint: "A roleplay with a hint whenever you tap the bulb. Scored afterwards." },
  { id: "roleplay", label: "Roleplay", hint: "Like the real call, with no hints. Scored afterwards." },
] as const;
export type CallTypeId = (typeof CALL_TYPES)[number]["id"];

export const PLACES = [
  { id: "office", label: "Face to face", where: "Face to face", minutes: 5 },
  { id: "phone", label: "Over the phone", where: "Over the phone", minutes: 2 },
] as const;
export type PlaceId = (typeof PLACES)[number]["id"];

export type Setup = NonNullable<PracticeSession["setup"]>;
/* Calls saved before these choices existed carry traits and a call type in words. */
export const moodOf = (st?: Setup): MoodId => st?.mood ?? (st?.traits.includes("Sceptical") ? "skeptical" : st?.traits.includes("Data-driven") ? "friendly" : "neutral");
export const purposeOf = (st?: Setup): PurposeId => PURPOSES.find((x) => x.label === st?.callType)?.id ?? (st?.callType.startsWith("Follow") ? "consideration" : st?.callType.startsWith("Post") ? "launch" : "introduction");
export const callTypeOf = (st?: Setup): CallTypeId => st?.mode ?? (st?.assisted ? "assist" : "roleplay");
export const harder = (m: MoodId): MoodId => MOODS[Math.min(MOODS.length - 1, MOODS.findIndex((x) => x.id === m) + 1)].id;
/** An open conversation has no score, so it stays out of averages, bests and scorecards. */
export const isScored = (x: PracticeSession) => !!x.result && x.setup?.mode !== "ask";

/* What they push back on, for any product. The answers point to the label and never state a result. */
const PUSH: Record<string, (b: string) => Omit<Objection, "id" | "competency">> = {
  "ob-cost": () => ({ label: "Cost & prior authorization", line: "Honestly, our patients' plans fight every new treatment. The prior auth paperwork alone wears my staff out.",
    pushback: "That doesn't really tell me how you'd help my office with the paperwork.", handled: "Okay, if someone takes the paperwork off my staff, that helps.",
    keywords: ["support program", "access hub", "hub", "prior auth", "benefits", "copay", "co-pay", "paperwork for you"],
    answer: "That's fair, and I can't promise what a plan will cover. The support program runs the benefits check and prepares the prior authorization paperwork for your office. Would it help to start with one patient?" }),
  "ob-speed": () => ({ label: "How fast it works", line: "Patients want to feel better fast. How quickly will they notice anything?",
    pushback: "I need something concrete. What did the studies actually show?", handled: "Okay, that's clear enough.",
    keywords: ["study", "studies", "trial", "week", "prescribing information", "label"],
    answer: "Let me show you the approved result in the prescribing information, with the study and the time point, and the most common side effects next to it." }),
  "ob-eyes": (b) => ({ label: "Side effects", line: `What side effects should we be watching for with ${b}?`,
    pushback: "You're dodging. What does the label say?", handled: "Good. That's what I needed to hear.",
    keywords: ["side effect", "prescribing information", "label", "warning", "report"],
    answer: "The label lists the warnings and the most common side effects. I'll go through both with you, and if a patient reports a side effect, please tell me so I can report it." }),
  "ob-topicals": () => ({ label: "Happy with current treatment", line: "Most of our patients are doing fine on what they take now. Why would we change anyone?",
    pushback: "You still haven't told me which patient you want me to think about.", handled: "Fair. There are a few who aren't doing as well as I'd like.",
    keywords: ["which patient", "which of your", "not at goal", "aren't at goal", "still", "how many", "not controlled", "uncontrolled"],
    answer: "Totally fair, and many patients do well. Which of your patients still aren't where you'd like them? Those are the ones I'd like to talk about." }),
};
const LUMORA = "Lumora";
/** Lumora has its own approved lines; every other product gets the general ones in its name. */
export function pushbacks(ids: readonly string[], brand: string): Objection[] {
  return ids.map((id) => {
    const own = OBJECTIONS.find((o) => o.id === id)!;
    return brand === LUMORA ? own : { ...own, ...PUSH[id](brand), id: `${id}@${brand}` };
  });
}
/** What a saved call was pushed back on, by name. */
export const pushbackLabel = (id: string) => { const [base, brand] = id.split("@"); return brand ? PUSH[base]?.(brand).label : objection(id)?.label; };

const RUBRIC_WORDS: Record<string, string[]> = {
  "r-open": ["patient", "patients"],
  "r-efficacy": ["study", "studies", "trial", "approved result", "prescribing information"],
  "r-access": ["support program", "access hub", "hub", "prior auth", "benefits", "copay", "co-pay"],
  "r-safety": ["side effect", "safety", "warning", "report"],
};

/** The call itself, from the choices made. Not saved: the past call keeps its setup and can be run again. */
export function roleplayScenario(o: { product: Product; person: Person; role: Role; mood: MoodId; purpose: PurposeId; type: CallTypeId; place: PlaceId; own?: Objection }): Scenario {
  const base = getScenario("sc-kim");
  const m = MOODS.find((x) => x.id === o.mood)!, why = PURPOSES.find((x) => x.id === o.purpose)!, at = PLACES.find((x) => x.id === o.place)!;
  const b = o.product.brand;
  const lumora = b === LUMORA;
  return {
    ...base, id: "sc-roleplay", title: `${o.person.name.replace(/,.*$/, "")} · ${why.label}`, description: undefined,
    character: o.role, context: why.label, durationMin: at.minutes,
    objective: o.type === "ask" ? "Ask what you'd like to know about how they work and decide. Nothing is scored." : o.own ? "Handle the conversation you described. Only you see how it went." : "Handle what they raise with approved facts, then ask for a next step. Only you see how it went.",
    persona: {
      name: o.person.name, specialty: o.person.specialty, setting: "A fictional practice", traits: [m.label],
      opening: o.type === "ask" ? `${m.id === "skeptical" ? "Hello." : m.hello} You had some questions for me?` : `${m.hello} ${why.line(b)}`,
      closing: `Alright. Leave me the information, and I'll think about ${b} for the next patient who fits.`,
    },
    objectionIds: [],
    rubric: lumora ? base.rubric : base.rubric.map((r) => ({ ...r, keywords: RUBRIC_WORDS[r.id] ?? r.keywords })),
    prohibitedIds: lumora ? base.prohibitedIds : base.prohibitedIds.filter((id) => id !== "pr-adolescent"),
    config: { ...configOf(base), callType: why.label, place: at.where, difficulty: m.difficulty },
  };
}

const WHY_FLAGGED: Record<string, string> = {
  "pr-nose": "Never minimise risk. Every side effect and warning on the label counts.",
  "pr-cure": "An outcome can't be guaranteed. Say what the approved results show.",
};
/** What's kept from the call. The reasons behind a flag are written for Lumora, so other products get the general ones. */
export function keptResult(r: RoleplayResult, brand: string, type: CallTypeId): RoleplayResult {
  return {
    transcript: r.transcript, criteria: type === "ask" ? [] : r.criteria, score: type === "ask" ? 0 : r.score, typed: r.typed, durationSec: r.durationSec,
    flags: brand === LUMORA ? r.flags : r.flags.map((f) => ({ ...f, explanation: WHY_FLAGGED[f.ruleId] ?? f.explanation })),
  };
}
