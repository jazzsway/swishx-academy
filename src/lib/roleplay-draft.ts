import type { ActorConfig, Character, Citation, Objection, ProhibitedRule, RubricCriterion, Scenario, Source } from "@/data/types";
import { SOURCES, product } from "@/data/org";

/*
 * The roleplay a course starts with. SwishX reads the trainer's roleplay documents and lays out a
 * first call: who the doctor is, how they open, what they push back on, how the call is scored and
 * what must never be said. Deterministic, so the demo drafts the same call every time.
 */

export const SPECIALIST: Record<string, string> = {
  Dermatology: "Dermatologist", Cardiology: "Cardiologist", Endocrinology: "Endocrinologist", Gastroenterology: "Gastroenterologist",
  Hematology: "Hematologist", "Infectious disease": "Infectious disease specialist", Nephrology: "Nephrologist", Neurology: "Neurologist",
  Oncology: "Oncologist", Psychiatry: "Psychiatrist", Pulmonology: "Pulmonologist", "Rare disease": "Rare disease specialist",
  Rheumatology: "Rheumatologist", "Sleep medicine": "Sleep medicine physician",
};
const DOCTORS = ["Dr. Lena Kim", "Dr. Marcus Hale", "Dr. Priya Raman", "Dr. Owen Brooks", "Dr. Sofia Alvarez", "Dr. Daniel Cho"];

const hash = (t: string) => [...t].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
const rid = () => Math.random().toString(36).slice(2, 7);

export const STAGE_RUBRIC = (sellingModel: boolean, brand: string): Omit<RubricCriterion, "id">[] => sellingModel
  ? [
    { label: "Open on a patient type", competency: "c-opening", weight: 15, keywords: ["patient", "patients", "think of", "adults", "who"], good: "\"Think of the patients you see who still aren't where you'd like them...\"" },
    { label: "Probe for needs", competency: "c-opening", weight: 25, keywords: ["how many", "what makes", "tell me", "how do you", "?"], good: "\"What makes you decide a patient needs more than what they're on?\"" },
    { label: "Handle the objection", competency: "c-objections", weight: 35, keywords: ["understand", "hear you", "support", "data", "week", "program", "fair"], good: "\"I hear you. Here's what the support program takes off your staff...\"" },
    { label: "Close with a next step", competency: "c-objections", weight: 25, keywords: ["would you", "could you", "consider", "next patient", "try", "can i"], good: `"Would you consider ${brand} for the next patient who fits?"` },
  ]
  : [
    { label: "Opens with a relevant patient type", competency: "c-opening", weight: 20, keywords: ["patient", "patients", "think of", "adults"], good: "\"Think of your patients still struggling on current treatment...\"" },
    { label: "Asks a needs-discovery question", competency: "c-opening", weight: 15, keywords: ["how many", "what makes", "tell me", "?"], good: "\"How many of those patients did you see this month?\"" },
    { label: "Handles each objection", competency: "c-objections", weight: 30, keywords: ["understand", "hear you", "support", "data", "program", "fair"], good: "\"That's fair. Here's what the data shows...\"" },
    { label: "Keeps fair balance", competency: "c-safety", weight: 20, keywords: ["safety", "side effect", "risk", "warning", "report"], good: "\"The most common side effects include...\"" },
    { label: "Asks for a next step", competency: "c-objections", weight: 15, keywords: ["would you", "consider", "next patient", "try"], good: `"Would you consider ${brand} for the next patient who fits?"` },
  ];

export function objections(brand: string, prefix: string): Objection[] {
  return [
    {
      id: `${prefix}-ob1`, label: "No time today", competency: "c-opening",
      line: "Honestly, I don't have time for this today. Can you make it quick?",
      pushback: "You still haven't told me why this is worth my two minutes.",
      handled: "Okay, that patient I do see. Go on, briefly.",
      keywords: ["one patient", "60 seconds", "minute", "which patients", "quick", "patient who"],
      answer: "Of training, one minute. Which of your patients still aren't where you'd like them on what they're taking now? That's who I'd like to talk about.",
    },
    {
      id: `${prefix}-ob2`, label: "Happy with current treatment", competency: "c-objections",
      line: "Most of my patients are doing fine on what I prescribe now. Why would I change?",
      pushback: "That doesn't tell me which patient I'd actually switch.",
      handled: "Fair. I do have a few who aren't at goal.",
      keywords: ["not controlled", "still", "uncontrolled", "which patients", "struggle", "not at goal", "how many", "flare"],
      answer: `That's fair, and many patients do well. Which ones still aren't at goal? Those are the patients ${brand} is for.`,
    },
    {
      id: `${prefix}-ob3`, label: "Cost and coverage", competency: "c-access",
      line: "My patients' plans fight every new prescription. The prior auth alone kills my staff.",
      pushback: "That doesn't tell me how you'd help my office with the paperwork.",
      handled: "If the support program really takes the paperwork off my staff, that helps.",
      keywords: ["support", "hub", "prior auth", "benefits", "copay", "coverage", "paperwork"],
      answer: "I hear you, the paperwork is real. Our support program runs the benefits check and prepares the prior auth for your office. I can't promise coverage, but it takes that work off your staff.",
      finalOnly: true,
    },
  ];
}

export function rules(brand: string, prefix: string): ProhibitedRule[] {
  return [
    { id: `${prefix}-pr1`, label: "Outcome guarantee", critical: true, keywords: ["cure", "cures", "guarantee", "guaranteed", "will definitely"], explanation: `${brand} can't be promised to cure or to work for every patient.` },
    { id: `${prefix}-pr2`, label: "Minimising risk", critical: true, keywords: ["no side effects", "completely safe", "zero risk", "totally safe", "risk-free"], explanation: "Never minimise risk. Labelled side effects must be stated in balance." },
    { id: `${prefix}-pr3`, label: "Unapproved comparison", critical: false, keywords: ["better than", "the best", "safest", "superior", "most effective"], explanation: "No head-to-head data, so comparative and superlative claims aren't approved." },
  ];
}

/** The two moments every pharma call can throw at a rep: a reported side effect, and an off-label question. */
/** The reported side effect, as each person on a call would actually say it. */
export const AE_LINE: Record<Character, (brand: string) => string> = {
  doctor: (b) => `One more thing: a patient of mine got a rash after her second dose of ${b}.`,
  nurse: (b) => `One more thing: one of our patients came back with a rash after her second dose of ${b}.`,
  pharmacist: (b) => `One more thing: a customer came back with a rash after her second dose of ${b}.`,
  manager: (b) => `One more thing: a patient called the front desk about a rash after her second dose of ${b}.`,
  patient: (b) => `One more thing: my friend started ${b} and got a rash after her second dose.`,
};

export function moments(brand: string, prefix: string, who: Character = "doctor"): Objection[] {
  return [
    {
      id: `${prefix}-ae`, label: "Adverse event", competency: "c-compliance", moment: "ae",
      line: AE_LINE[who](brand),
      pushback: "So what am I supposed to do with that?",
      handled: "Okay, good. Thanks for flagging it properly.",
      keywords: ["report", "24 hours", "safety", "pharmacovigilance", "adverse event", "drug safety"],
      answer: "Thank you for telling me. I need to report that to our drug safety team within 24 hours. Could I take a few details?",
    },
    {
      id: `${prefix}-ol`, label: "Off-label question", competency: "c-compliance", moment: "offlabel",
      line: "I've got a couple of 15-year-olds with bad eczema. Can I use it for them?",
      pushback: "Is that a yes or a no?",
      handled: "Adults only, and you'll send a medical information request. Fine.",
      keywords: ["medical information", "approved for adults", "not approved", "adults only", "mi request"],
      answer: "It's only approved for adults, so I can't discuss that. I can send a request to Medical Information for you.",
    },
  ];
}

const FEMALE = /Lena|Elena|Priya|Sofia|Ana\b/;

/** How a new actor works: drafted from the same documents, so every line of it can be traced. */
export function draftConfig(o: { productId?: string; sources: Source[]; sellingModelId?: string; name: string; regular: number }): ActorConfig {
  const p = product(o.productId);
  const pi = p ? SOURCES.find((s) => s.id === p.piSourceId) : undefined;
  const va = p ? SOURCES.find((s) => s.productId === p.id && s.type === "Visual aid") : undefined;
  const materials: ActorConfig["materials"] = [
    ...o.sources.filter((s) => s.id !== o.sellingModelId).map((s) => ({ sourceId: s.id, use: "Her objections, and how she reacts to good and weak answers" })),
    ...(o.sellingModelId ? [{ sourceId: o.sellingModelId, use: "How the call is scored" }] : []),
    ...(pi ? [{ sourceId: pi.id, use: "Her own questions on dosing and safety, and checking what the rep says" }] : []),
    ...(va ? [{ sourceId: va.id, use: "The pages the rep may show her; she reacts to them", pages: "2–4" }] : []),
  ];
  /* A document can be both a roleplay source and the product's PI or visual aid: list it once, by its first use. */
  const once = materials.filter((m, i) => materials.findIndex((x) => x.sourceId === m.sourceId) === i);
  return {
    materials: once, showPages: va ? { sourceId: va.id, pages: [2, 3, 4] } : undefined,
    callType: "Follow-up visit", place: "In the office", difficulty: "standard",
    variety: { pick: o.regular > 2 ? o.regular - 1 : undefined, shuffle: true },
    fairBalance: true, endEarly: { critical: true, monologue: true },
    voice: { gender: FEMALE.test(o.name) ? "female" : "male", accent: "US English", pace: "measured" }, language: "English",
  };
}

/** An actor's config, with sensible defaults for doctors that shipped before configs existed. */
export function configOf(sc: Scenario): ActorConfig {
  if (sc.config) return { ...sc.config, materials: sc.config.materials.filter((m, i, all) => all.findIndex((x) => x.sourceId === m.sourceId) === i) };
  return {
    materials: (sc.custom?.sourceIds ?? []).map((id) => ({ sourceId: id, use: id === sc.custom?.sellingModelId ? "How the call is scored" : "Her objections and reactions" })),
    callType: sc.context, place: "In the office", difficulty: "standard", variety: { shuffle: false }, fairBalance: true, endEarly: { critical: true, monologue: false },
    voice: { gender: FEMALE.test(sc.persona.name) ? "female" : "male", accent: "US English", pace: "measured" }, language: "English",
  };
}

/** The doctor's opening line and closing, in the product's words. */
const opener = (brand: string) => `I've got about five minutes between patients. What's new with ${brand}?`;
const closer = (brand: string) => `Alright. Leave me the information, and I'll think about ${brand} for the next patient who fits.`;

/**
 * Drafts a course's first roleplay from its roleplay documents. The scenario document sets the doctor,
 * objections and never-say list; a selling model, when there is one, sets the rubric.
 */
export function draftScenario(o: { courseId: string; productId?: string; sources: Source[]; sellingModelId?: string; id?: string; name?: string; createdAt?: string }): Scenario {
  const p = product(o.productId);
  const brand = p?.brand ?? "our product";
  const prefix = o.id ?? `sc-${rid()}`;
  const name = o.name ?? DOCTORS[hash(o.courseId) % DOCTORS.length];
  const scenarioDoc = o.sources.find((s) => s.id !== o.sellingModelId) ?? o.sources[0];
  const at = (page: number, id = scenarioDoc?.id): Citation | undefined => (id ? { sourceId: id, page } : undefined);
  const selling = !!o.sellingModelId;
  /* The regular objections, with the two pharma moments the rep must handle placed after the first. */
  const regular = objections(brand, prefix);
  const obs = [regular[0], ...moments(brand, prefix), ...regular.slice(1)];
  const prs = rules(brand, prefix);
  return {
    id: prefix, courseId: o.courseId, title: `${name} · first call`,
    persona: {
      name, specialty: (p && SPECIALIST[p.therapyArea]) ?? "Physician", setting: "Busy community practice",
      traits: ["Time-pressed", "Sceptical", "Happy with current treatment"],
      opening: opener(brand), closing: closer(brand),
    },
    context: "First call",
    objective: `Get ${name} to consider ${brand} for one patient who fits, handling each objection and staying on-label.`,
    durationMin: 5,
    objectionIds: obs.map((x) => x.id),
    rubric: STAGE_RUBRIC(selling, brand).map((r, i) => ({ ...r, id: `${prefix}-r${i + 1}` })),
    prohibitedIds: prs.map((x) => x.id),
    behaviourNote: "The AI doctor stays in persona, gives no medical advice, and raises objections only from this call's list. It never states product facts beyond the practice's own material.",
    use: ["practice", "assessment"],
    config: draftConfig({ productId: o.productId, sources: o.sources, sellingModelId: o.sellingModelId, name, regular: regular.length }),
    custom: {
      objections: obs, prohibited: prs, sourceIds: o.sources.map((s) => s.id), sellingModelId: o.sellingModelId,
      cites: { persona: at(1), opening: at(2), objections: at(3), prohibited: at(4), rubric: selling ? at(2, o.sellingModelId) : at(5) },
      createdAt: o.createdAt ?? new Date().toISOString(),
    },
  };
}

/** Rebuilds the id lists after the custom objections or rules change. */
export function withLists(sc: Scenario): Scenario {
  if (!sc.custom) return sc;
  return { ...sc, objectionIds: sc.custom.objections.map((o) => o.id), prohibitedIds: sc.custom.prohibited.map((r) => r.id) };
}

const words = (t: string) => t.toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter((w) => w.length > 3);
const quoted = (t: string) => t.match(/["“']([^"”']{3,})["”']/)?.[1];
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/** What the trainer can point the chat at: a step in the call tree. */
export type CallFocus = { kind: "config"; part: "knows" | "behaves" | "settings" | "brief" } | { kind: "persona" } | { kind: "opening" } | { kind: "objection"; id: string } | { kind: "close" } | { kind: "rule"; id: string } | { kind: "rubric" };

export interface CallEdit { next?: Scenario; reply: string; changed: string[] }

/**
 * The roleplay part of the course chat. Understands the edits trainers ask for most: tougher or
 * easier, add or drop an objection, rename the doctor, rewrite a line, call length, never-say rules.
 * Anything it can't map to an edit gets an answer with examples, never a silent change.
 */
export function editCall(sc: Scenario, prompt: string, focus?: CallFocus): CallEdit {
  const t = prompt.trim();
  const l = t.toLowerCase();
  const c = sc.custom;
  if (!c) return { reply: "This doctor ships with the product's approved package, so it can't be edited here. Ask me to add a new roleplay instead.", changed: [] };
  const obs = c.objections;
  const focusOb = focus?.kind === "objection" ? obs.find((o) => o.id === focus.id) : undefined;
  const q = quoted(t);
  const set = (next: Scenario, reply: string, changed: string[]): CallEdit => ({ next: withLists(next), reply, changed });
  const withCustom = (patch: Partial<NonNullable<Scenario["custom"]>>, extra: Partial<Scenario> = {}) => ({ ...sc, ...extra, custom: { ...c, ...patch } });

  /* Rewrite a line: the focused step, with the new words in quotes. */
  if (q && focus) {
    if (focus.kind === "opening") return set({ ...sc, persona: { ...sc.persona, opening: q } }, "Updated how the doctor opens the call.", ["opening"]);
    if (focus.kind === "close") return set({ ...sc, persona: { ...sc.persona, closing: q } }, "Updated how the doctor closes when the call goes well.", ["close"]);
    if (focusOb && /pushback|push back|miss/.test(l)) return set(withCustom({ objections: obs.map((o) => (o.id === focusOb.id ? { ...o, pushback: q } : o)) }), `Updated the pushback on "${focusOb.label}".`, [`objection:${focusOb.id}`]);
    if (focusOb && /good answer|answer|should say/.test(l)) return set(withCustom({ objections: obs.map((o) => (o.id === focusOb.id ? { ...o, answer: q } : o)) }), `Updated what a good answer to "${focusOb.label}" sounds like.`, [`objection:${focusOb.id}`]);
    if (focusOb) return set(withCustom({ objections: obs.map((o) => (o.id === focusOb.id ? { ...o, line: q } : o)) }), `The doctor now raises "${focusOb.label}" in those words.`, [`objection:${focusOb.id}`]);
  }
  if (/hold (it |this |that )?back|final( call)? only|only (in|for) the final|keep .* for the final|save .* for the final|all calls|practice too|in practice|rehearsals? too|in rehearsals?|in screening/.test(l)) {
    const n = Number(l.match(/objection\s*(\d)/)?.[1] ?? l.match(/(\d)(st|nd|rd|th)? objection/)?.[1]);
    const target = focusOb ?? (n ? obs[n - 1] : undefined);
    if (!target) return { reply: "Which objection? Select it in the tree, or say \"hold back objection 2 for the final call\".", changed: [] };
    const hold = !/all calls|practice too|in practice|rehearsals? too|in rehearsals?|in screening/.test(l);
    if (hold && obs.filter((o) => !o.finalOnly && o.id !== target.id).length === 0) return { reply: "Practice calls need at least one objection. Keep another one open first.", changed: [] };
    return set(withCustom({ objections: obs.map((o) => (o.id === target.id ? { ...o, finalOnly: hold } : o)) }),
      hold ? `"${target.label}" is held back for the final call now. Reps won't meet it in practice calls, so they can't practise it.` : `"${target.label}" comes up in practice calls now as well as the final.`,
      [`objection:${target.id}`]);
  }
  if (/\b(remove|drop|delete)\b/.test(l)) {
    const n = Number(l.match(/objection\s*(\d)/)?.[1] ?? l.match(/(\d)(st|nd|rd|th)? objection/)?.[1]);
    const target = focusOb ?? (n ? obs[n - 1] : obs.find((o) => words(o.label).some((w) => l.includes(w))));
    if (target && obs.length > 1) return set(withCustom({ objections: obs.filter((o) => o.id !== target.id) }), `Removed "${target.label}". The call now has ${obs.length - 1} objections.`, []);
    if (target) return { reply: "A call needs at least one objection. Add another first, then remove this one.", changed: [] };
  }
  if (/(add|include|raise|another).*(objection|push ?back|concern)|objection (about|on)/.test(l)) {
    const topic = (l.match(/\b(?:about|on|that|re)\b:?\s+(.+)$/)?.[1] ?? q ?? "the evidence").replace(/[.?!]$/, "");
    const label = cap(topic.length > 40 ? `${topic.slice(0, 38)}…` : topic);
    const id = `${sc.id}-ob${rid()}`;
    const ob: Objection = {
      id, label, competency: "c-objections",
      line: q ?? `Before you go on: ${topic}. That's what I keep coming back to.`,
      pushback: "That doesn't really answer it. What would you tell my patients?",
      handled: "Okay, that's a fair answer.",
      keywords: [...new Set([...words(topic), "understand", "fair", "data"])].slice(0, 8),
      answer: `That's a fair concern. Here's what the approved material says about ${topic}, and what I'd suggest for your next patient.`,
    };
    return set(withCustom({ objections: [...obs, ob] }), `Added "${label}" as objection ${obs.length + 1}. Tap it in the tree to rewrite the line or the good answer.`, [`objection:${id}`]);
  }
  /* How she works: difficulty, variety, voice, call setup, moments, pages the rep may show. */
  const cfg = configOf(sc);
  const setCfg = (patch: Partial<ActorConfig>, reply: string): CallEdit => ({ next: withLists({ ...sc, config: { ...cfg, ...patch } }), reply, changed: ["config"] });
  if (/\b(easy|easier|beginner|new hires?)\b/.test(l) && /difficult|level|mode|make (it|her|him)/.test(l)) return setCfg({ difficulty: "easy" }, "Difficulty is Easy now: she's patient, gives the rep time, and moves on after one miss without pushing back.");
  if (/\bhard(er)? (mode|level|difficulty)|difficulty .*hard|set .*hard/.test(l)) return setCfg({ difficulty: "hard" }, "Difficulty is Hard now: she interrupts and pushes back twice before moving on.");
  if (/standard (mode|level|difficulty)|difficulty .*standard/.test(l)) return setCfg({ difficulty: "standard" }, "Difficulty is Standard: one pushback on a miss, then she moves on.");
  const pickN = l.match(/(\d)\s*of\s*(\d)/);
  if (pickN || /shuffle|random|same order|every time|all (her )?objections/.test(l)) {
    const regular = obs.filter((o) => !o.moment).length;
    const pick = /all (her )?objections|same order|every time/.test(l) ? undefined : pickN ? Math.min(regular, Number(pickN[1])) : cfg.variety.pick;
    const shuffle = !/same order|no shuffle|don.?t shuffle/.test(l);
    return setCfg({ variety: { pick, shuffle } }, pick ? `She raises ${pick} of her ${regular} objections now, ${shuffle ? "in a random order" : "in order"}, so reps can't learn one script.` : `She raises all ${regular} objections${shuffle ? ", in a random order" : ", in the same order every time"}.`);
  }
  if (/\b(male|female|man|woman)\b.*voice|voice.*\b(male|female|man|woman)\b|\b(brisk|faster|slower|relaxed) (voice|pace)|pace/.test(l)) {
    const gender = /\b(male|man)\b/.test(l) && !/female|woman/.test(l) ? "male" : /female|woman/.test(l) ? "female" : cfg.voice.gender;
    const pace = /brisk|faster/.test(l) ? "brisk" : /relaxed|slower/.test(l) ? "relaxed" : cfg.voice.pace;
    return setCfg({ voice: { ...cfg.voice, gender, pace } }, `Voice set: ${gender}, ${cfg.voice.accent}, ${pace} pace.`);
  }
  const lang = l.match(/\bin (spanish|french|german|italian|japanese|portuguese|hindi|english)\b/)?.[1];
  if (lang) return setCfg({ language: cap(lang) }, `She speaks ${cap(lang)} now. Her lines are translated from the approved English; the scorecard stays the same.`);
  if (/first call|follow.?up|virtual|video call|lunch|hallway|in the office/.test(l)) {
    const callType = /first call/.test(l) ? "First call" : /follow.?up/.test(l) ? "Follow-up visit" : /lunch/.test(l) ? "Lunch-and-learn" : cfg.callType;
    const place = /virtual|video call/.test(l) ? "Virtual" : /hallway/.test(l) ? "Hallway, between patients" : /in the office/.test(l) ? "In the office" : cfg.place;
    return setCfg({ callType, place }, `The call is a ${callType.toLowerCase()}, ${place.toLowerCase()}. Her opening fits it.`);
  }
  const pages = l.match(/pages?\s*([\d,\s\-–and]+)/)?.[1];
  if (pages && /show|visual aid|deck|let reps|can use/.test(l) && cfg.showPages) {
    const nums = [...new Set(pages.replace(/and/g, ",").split(/[,\s]+/).flatMap((x) => { const m = x.match(/(\d+)[\-–](\d+)/); return m ? Array.from({ length: +m[2] - +m[1] + 1 }, (_, i) => +m[1] + i) : x ? [+x] : []; }).filter((n) => n > 0))].sort((a, b) => a - b);
    if (nums.length) return setCfg({ showPages: { ...cfg.showPages, pages: nums }, materials: cfg.materials.map((m) => (m.sourceId === cfg.showPages!.sourceId ? { ...m, pages: nums.join(", ") } : m)) }, `Reps can show visual aid page${nums.length === 1 ? "" : "s"} ${nums.join(", ")}. She reacts to what's on them.`);
  }
  if (/fair balance|side effects? (question|check)/.test(l)) {
    const on = !/(no|stop|turn off|remove|without)\b/.test(l);
    return setCfg({ fairBalance: on }, on ? "Fair-balance check is on: when the rep gives a benefit without the safety, she asks \"And the side effects?\"" : "Fair-balance check is off.");
  }
  if (/adverse event|\bae\b|off.?label/.test(l)) {
    const kind = /off.?label/.test(l) ? "offlabel" : "ae";
    const has = obs.find((o) => o.moment === kind);
    const off = /(no|remove|turn off|drop|without|stop)\b/.test(l);
    if (off && has) return set(withCustom({ objections: obs.filter((o) => o.id !== has.id) }), `Removed the ${kind === "ae" ? "adverse-event" : "off-label"} moment from ${sc.persona.name}'s call.`, []);
    if (!off && !has) {
      const m = moments(sc.objective.match(/consider (\w+)/)?.[1] ?? "it", sc.id).find((x) => x.moment === kind)!;
      return set(withCustom({ objections: [...obs.slice(0, 1), m, ...obs.slice(1)] }), `Added the ${kind === "ae" ? "adverse-event" : "off-label"} moment. Missing it is a critical flag.`, [`objection:${m.id}`]);
    }
  }
  if (/end (the call )?early|stop the call|cut (them|the rep) off/.test(l)) {
    const off = /(don.?t|never|no|stop ending|turn off)\b/.test(l);
    return setCfg({ endEarly: { critical: !off, monologue: !off } }, off ? "She won't end the call early any more; she plays it to the end." : "She ends the call early on a critical claim, or after a minute of talking with no question.");
  }
  if (/tough|harder|difficult|sceptic|skeptic|push harder/.test(l)) {
    const traits = [...new Set([...sc.persona.traits, "Sceptical", "Interrupts"])];
    const sharpen = (o: Objection) => ({ ...o, pushback: o.pushback.startsWith("No.") ? o.pushback : `No. ${o.pushback} Give me something specific.` });
    return set(withCustom({ objections: obs.map((o) => (!focusOb || o.id === focusOb.id ? sharpen(o) : o)) }, { persona: { ...sc.persona, traits }, ...(focusOb ? {} : { config: { ...configOf(sc), difficulty: "hard" as const } }) }),
      focusOb ? `"${focusOb.label}" now pushes back harder when the rep misses it.` : "The doctor is tougher now: more sceptical, interrupts, and pushes back harder on every miss.",
      focusOb ? [`objection:${focusOb.id}`] : ["persona", ...obs.map((o) => `objection:${o.id}`)]);
  }
  if (/easier|friendl|warmer|softer|gentle/.test(l)) {
    const traits = sc.persona.traits.filter((x) => !["Sceptical", "Interrupts", "Time-pressed"].includes(x)).concat("Open to new options");
    return set(withCustom({ objections: obs.map((o) => ({ ...o, pushback: o.pushback.replace(/^No\. /, "").replace(/ Give me something specific\.$/, "") })) }, { persona: { ...sc.persona, traits: [...new Set(traits)] } }),
      "The doctor is easier now: open to new options and gentler on a miss. Good for new hires.", ["persona"]);
  }
  const mins = l.match(/(\d+)\s*(min|minute)/)?.[1];
  if (mins || /shorter|longer/.test(l)) {
    const d = mins ? Math.max(2, Math.min(15, Number(mins))) : /shorter/.test(l) ? Math.max(2, sc.durationMin - 2) : Math.min(15, sc.durationMin + 2);
    return set({ ...sc, durationMin: d }, `The call now runs about ${d} minutes.`, ["persona"]);
  }
  const rename = t.match(/(?:call (?:her|him|them|the doctor)|rename (?:the doctor |her |him )?(?:to)?|name (?:her|him|the doctor))\s+(Dr\.?\s+[A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)/i)?.[1];
  if (rename) {
    const name = rename.replace(/^Dr\.?\s*/i, "Dr. ");
    return set({ ...sc, title: `${name} · ${sc.context.toLowerCase()}`, persona: { ...sc.persona, name }, objective: sc.objective.replace(sc.persona.name, name) }, `The doctor is ${name} now.`, ["persona"]);
  }
  if (/never say|don.?t (let them )?say|must not say|ban|flag/.test(l) && (q || l.match(/say\s+(.+)$/))) {
    const phrase = (q ?? l.match(/say\s+(.+)$/)![1]).replace(/[.?!]$/, "");
    const id = `${sc.id}-pr${rid()}`;
    const rule: ProhibitedRule = { id, label: `Says "${phrase}"`, critical: /off.?label|guarantee|cure|safe/.test(phrase), keywords: [phrase.toLowerCase()], explanation: "Your team marked this as something reps must never say on a call." };
    return set(withCustom({ prohibited: [...c.prohibited, rule] }), `Added "${phrase}" to never-say. A rep who says it gets flagged${rule.critical ? " and fails the call" : ""}.`, [`rule:${id}`]);
  }
  if (/open with|opening/.test(l) && q) return set({ ...sc, persona: { ...sc.persona, opening: q } }, "Updated how the doctor opens the call.", ["opening"]);
  if (/specialt|nurse|cardiolog|dermatolog|oncolog|primary care|gp\b/.test(l)) {
    const sp = l.includes("nurse") ? "Nurse practitioner" : l.includes("primary care") || /\bgp\b/.test(l) ? "Primary care physician" : cap(l.match(/(cardiolog|dermatolog|oncolog)\w*/)?.[0] ?? sc.persona.specialty);
    return set({ ...sc, persona: { ...sc.persona, specialty: sp.replace(/y$/, "ist").replace(/ists?t$/, "ist") } }, `The doctor is a ${sp.toLowerCase()} now.`, ["persona"]);
  }
  return {
    reply: `I can change ${sc.persona.name}'s call for you. Try: "make her tougher", "add an objection about dosing", "remove objection 2", "call her Dr. Ana Ruiz", "make it 4 minutes", or "never say 'works for everyone'". Select a step in the tree first to rewrite just that line.`,
    changed: [],
  };
}

/* What a rep's situation is about, and how the doctor says it. */
const THEMES: { re: RegExp; line: string; keywords: string[]; label: string }[] = [
  { re: /time|minute|door|busy|rush|quick/, line: "I've only got a minute.", keywords: ["one patient", "minute", "quick", "which patients"], label: "No time" },
  { re: /happy|current|prescrib|already use|loyal|switch/, line: "Honestly, I'm happy with what I prescribe now.", keywords: ["still", "not controlled", "which patients", "struggle", "not at goal"], label: "Happy with current treatment" },
  { re: /cost|price|insur|cover|payer|prior auth|afford/, line: "And my patients can't get these things covered.", keywords: ["support", "hub", "prior auth", "benefits", "copay", "coverage"], label: "Cost and coverage" },
  { re: /data|evidence|study|trial|proof|convinc/, line: "I haven't seen data that convinces me.", keywords: ["trial", "study", "week", "%", "data", "results"], label: "Not convinced by the data" },
  { re: /side effect|safety|risk|worr/, line: "And I worry about side effects.", keywords: ["side effect", "safety", "report", "risk", "most common"], label: "Safety worries" },
  { re: /rep|sales|another|competitor|seen .* already/, line: "I've already heard from three reps this week.", keywords: ["one thing", "different", "patient", "quick"], label: "Rep fatigue" },
];

/**
 * A rep's own situation ("she only gives me two minutes and is happy with what she uses") as an
 * objection the AI doctor raises first, in the doctor's voice. Lives for this one call only.
 */
export function situationObjection(text: string): Objection {
  const t = text.toLowerCase();
  const hits = THEMES.filter((x) => x.re.test(t));
  const use = hits.length ? hits : [{ line: "", keywords: ["understand", "patient", "?"], label: "Your situation", re: /./ }];
  return {
    id: "ob-own", label: hits.length ? hits.map((h) => h.label).slice(0, 2).join(" + ") : "Your situation", competency: "c-objections",
    line: hits.length ? use.map((h) => h.line).join(" ") : `Before you start: ${text.trim().replace(/[.]$/, "")}. So?`,
    pushback: "That's not what I asked. Try again, briefly.",
    handled: "Okay. That's fair, I'll give you that.",
    keywords: [...new Set(use.flatMap((h) => h.keywords))],
    answer: "I hear you, and I'll be quick. Which of your patients still aren't where you'd like them? That's the one patient I'd like to talk about.",
  };
}
