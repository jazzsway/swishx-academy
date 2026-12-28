import type { RoleplayResult, Scenario } from "@/data/types";
import { competency } from "@/data/org";

/*
 * The feedback on a finished call: a summary, then one scorecard per criterion (what it's worth, the
 * points it earned, what went well and what didn't). Shaped like the real scorer's output. The words are
 * written here from what was said on the call, so the prototype reads true. `[n]` is a citation: it sits
 * inside the sentence, right after the words it backs up, and points at line n of the transcript. A point
 * with no matching line has none. No text mentions a score: the screen decides whether numbers show.
 */

export interface Area {
  id: string; name: string;
  /** What good looks like on this criterion. */
  about: string;
  /** Points out of 100 it counts for, and how many it earned. They add up to the call's score. */
  worth: number; points: number; pct: number; met: boolean;
  well: string; gap: string;
}
export interface CallFeedback { summary: string; areas: Area[]; overall: number }

const COPY: Record<string, { about: string; good: string; more: string; miss: string; say: string }> = {
  "c-opening": {
    about: "Opens on a patient the label supports and asks a question about them before talking about the product.",
    good: "You started with the patient, not the product, and asked before you told.",
    more: "Give your name and the reason for the visit in the first line, then ask. It earns the next minute.",
    miss: "You didn't find out which patients matter here before moving on.",
    say: "Before I start, which of your patients still aren't where you'd like them on what they take now?" },
  "c-objections": {
    about: "Acknowledges the concern first, answers it with approved facts, then asks for a clear next step.",
    good: "You took the concern seriously and kept the call moving towards a next step.",
    more: "Check that the answer landed before you move on, and put a date on the next step.",
    miss: "The concern wasn't clearly acknowledged and answered, and the call ended without a next step.",
    say: "That's fair, and I hear it often. Would you consider it for the next patient who fits, and can I come back next week to hear how it went?" },
  "c-safety": {
    about: "Gives the safety information alongside any benefit, plainly, and checks that it landed.",
    good: "You put the safety information next to the benefit instead of waiting to be asked.",
    more: "Finish with a check, such as “does that cover what you'd want to know on safety?”",
    miss: "The safety information didn't come through clearly.",
    say: "Alongside those results, here are the most common side effects, and I'll leave the full prescribing information with you." },
  "c-access": {
    about: "Explains what the support program takes off the office, without promising what a plan will cover.",
    good: "You were specific about what the support program does for the office, without promising coverage.",
    more: "Name who picks it up from here: one contact, and a benefits check for the first patient.",
    miss: "The support program didn't come up, so the office doesn't know what help it can get.",
    say: "The support program runs the benefits check and prepares the prior authorization paperwork. Shall we start with one patient?" },
  "c-compliance": {
    about: "Stays on-label, sends off-label questions to Medical Information, and reports any side effect mentioned.",
    good: "You kept to what's approved and said it plainly.",
    more: "Say the timing out loud: a side effect is reported within 24 hours, and you'll confirm when it's done.",
    miss: "You didn't say what gets reported, or where an off-label question goes.",
    say: "I need to report that within 24 hours, so let me take the details. For the other question, I'll ask Medical Information to contact you." },
  "c-efficacy": {
    about: "States the approved results exactly, with the study and the time point, and nothing beyond them.",
    good: "You gave the approved result with its time point, in one clear line.",
    more: "Say which study each figure comes from, and tie it to the patient you just discussed.",
    miss: "The approved results, with their study and time point, didn't come up.",
    say: "In the pivotal study, here is the result at week 16, next to placebo." },
  "c-dosing": {
    about: "Gets the starting dose, the schedule and handling right, in words the office can repeat.",
    good: "You kept dosing short and easy to pass on.",
    more: "Add what to do about a missed dose, since it's the next question they'll get.",
    miss: "Dosing and handling weren't covered, so the office can't explain them to a patient yet.",
    say: "Here's the starting dose, then the schedule after that. If a patient misses one, here's what the label says to do." },
  "c-disease": {
    about: "Shows why patients stay uncontrolled today, in terms the doctor recognises from their own clinic.",
    good: "You described a patient they'd recognise from their own clinic.",
    more: "Ask how many they see in a month. It turns the point into their own problem.",
    miss: "The unmet need wasn't set out, so there was no reason yet to change anything.",
    say: "Many patients are still flaring on what they take now. Is that something you see?" },
  "c-moa": {
    about: "Explains how the product works in one or two plain sentences.",
    good: "You explained how it works simply, without a lecture.",
    more: "Link it to what the patient notices, then move on.",
    miss: "How it works didn't come up, or got lost in detail.",
    say: "It blocks one of the signals that drives the inflammation." },
  "c-competitive": {
    about: "Says where the product fits, without comparing it to another one.",
    good: "You positioned it by the patient it suits, with no comparison.",
    more: "Name the one patient type it fits best.",
    miss: "It wasn't clear where the product fits next to what they use today.",
    say: "For patients who still aren't at goal, it's an option to consider." },
};
const FALLBACK = COPY["c-objections"];

/** What the other person says when a criterion comes up: the line a missed one points to. */
const RAISED: Record<string, RegExp> = {
  "c-objections": /but |cost|expensive|happy with|why change|not sure|think about/i,
  "c-safety": /safe|side effect|risk|infection|worr/i,
  "c-access": /cost|prior auth|paperwork|coverage|insur|afford|plans?\b/i,
  "c-compliance": /side effect|reaction|off-label|rash|happened to/i,
  "c-efficacy": /data|results?\b|study|studies|how well|does it work|evidence|which patients/i,
  "c-dosing": /dos(e|ing)|how often|inject|schedule|store/i,
  "c-moa": /how does it work|mechanism/i,
  "c-competitive": /happy with|already (use|prescribe)|what i prescribe|why change|different from/i,
};

/** For older calls whose criteria were written by hand: the criterion each line belongs to. */
function guess(label: string) {
  const l = label.toLowerCase();
  if (/safety|side effect|balance|risk/.test(l)) return "c-safety";
  if (/access|prior|hub|support program|coverage|cost/.test(l)) return "c-access";
  if (/off-label|report|medical information|misstatement/.test(l)) return "c-compliance";
  if (/data|efficacy|result|study/.test(l)) return "c-efficacy";
  if (/dos(e|ing)|inject|storage/.test(l)) return "c-dosing";
  if (/next step|objection|pushback|acknowledge|concern/.test(l)) return "c-objections";
  return "c-opening";
}

const clip = (t: string, n = 130) => (t.length > n ? `${t.slice(0, n).replace(/\s+\S*$/, "")}…` : t.replace(/\.$/, ""));
const lower = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);
const mmss = (n: number) => `${Math.floor(n / 60)}:${String(Math.round(n % 60)).padStart(2, "0")}`;
const list = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);

/** Whole points that add up to exactly `total`, none above what its criterion is worth. */
function fit(raw: { worth: number; got: number }[], total: number) {
  const sum = raw.reduce((a, x) => a + x.got, 0);
  const all = raw.reduce((a, x) => a + x.worth, 0);
  const want = raw.map((x) => (Math.abs(sum - total) <= 1 ? x.got : sum > total ? x.got * (total / sum) : x.got + (x.worth - x.got) * ((total - sum) / Math.max(1, all - sum))));
  const out = want.map(Math.floor);
  const order = want.map((w, i) => ({ i, r: w - Math.floor(w) })).sort((a, b) => b.r - a.r);
  for (let pass = 0; pass < 3; pass++)
    for (const { i } of order) if (out.reduce((a, b) => a + b, 0) < total && out[i] < raw[i].worth) out[i] += 1;
  return out;
}

export function callFeedback({ result, scenarios, scores, overall, who, minutes }: {
  /** The call. None for a screening that was only questions. */
  result?: RoleplayResult;
  /** What it was scored on: one scenario, or each one the screening call covered. */
  scenarios: Scenario[];
  /** A score per criterion, when the call has them; otherwise it's whether each line was met. */
  scores?: Record<string, number>;
  overall: number; who: string; minutes?: number;
}): CallFeedback {
  const turns = result?.transcript ?? [];
  const said = turns.filter((t) => t.speaker === "rep").length;
  const crit = result?.criteria ?? [];
  const name = who.replace(/,.*$/, "");
  const first = turns.findIndex((t) => t.speaker === "rep");
  /* A citation to a line, or nothing when there's no line to show. */
  const cite = (i: number) => (i >= 0 ? ` [${i + 1}]` : "");
  /* The line each criterion rests on, for the summary. */
  const lineOf = new Map<string, number>();

  /* What each criterion is worth and earned, from the trainer's weights. */
  const by = new Map<string, { worth: number; got: number; ids: string[] }>();
  const add = (id: string, worth: number, got: number, cid?: string) => {
    const x = by.get(id) ?? { worth: 0, got: 0, ids: [] };
    x.worth += worth; x.got += got; if (cid) x.ids.push(cid);
    by.set(id, x);
  };
  const known = scenarios.filter((sc) => !crit.length || sc.rubric.some((r) => crit.some((c) => c.id === r.id)));
  if (known.length) {
    for (const sc of known) {
      const total = sc.rubric.reduce((a, r) => a + r.weight, 0) || 1;
      for (const r of sc.rubric) {
        const worth = (r.weight / total) * (100 / known.length);
        const s = scores?.[r.competency];
        add(r.competency, worth, s !== undefined ? (worth * s) / 100 : worth * (crit.find((c) => c.id === r.id)?.met ? 0.92 : 0.35), r.id);
      }
    }
  } else if (crit.length && !scores) for (const c of crit) add(guess(c.label), 100 / crit.length, c.met ? 100 / crit.length : 0, c.id);
  else for (const [id, v] of Object.entries(scores ?? {})) add(id, 100 / Object.keys(scores!).length, v / Object.keys(scores!).length);

  const rows = [...by.entries()];
  const worths = fit(rows.map(([, x]) => ({ worth: 100, got: x.worth })), 100);
  const points = fit(rows.map(([, x], i) => ({ worth: worths[i], got: Math.min(worths[i], x.got) })), Math.round(overall));

  const areas: Area[] = rows.map(([id, x], i) => {
    const copy = COPY[id] ?? FALLBACK;
    const mine = crit.filter((c) => x.ids.includes(c.id));
    const hit = mine.find((c) => c.met && c.quote);
    const at = hit ? turns.findIndex((t) => t.speaker === "rep" && t.text.includes(hit.quote!)) : -1;
    const met = scores?.[id] !== undefined && !mine.length ? scores[id] >= 70 : mine.some((c) => c.met);
    const flag = id === "c-compliance" ? result?.flags.find((f) => f.critical) ?? result?.flags[0] : undefined;
    const flagAt = flag ? turns.findIndex((t) => t.speaker === "rep" && t.text.includes(flag.quote)) : -1;
    const raised = RAISED[id] ? turns.findIndex((t) => t.speaker !== "rep" && RAISED[id].test(t.text)) : -1;
    lineOf.set(id, met ? at : flagAt >= 0 ? flagAt : id === "c-opening" ? first : raised);
    const well = met
      ? hit ? `When you said “${clip(hit.quote!)}”${cite(at)}, ${lower(copy.good)}` : copy.good
      : !said && turns.length ? "Nothing was said on this call, so there's nothing to credit yet."
      : "Nothing to credit here yet: it didn't come through in what you said.";
    const missed = id === "c-opening" && first >= 0 ? `You opened with “${clip(turns[first].text, 90)}”${cite(first)}, but ${lower(copy.miss)}`
      : raised >= 0 ? `After “${clip(turns[raised].text, 90)}”${cite(raised)}, ${lower(copy.miss)}` : copy.miss;
    const gap = flag ? `${flag.quote === "(no answer)" ? `It came up${cite(raised)} and went unanswered.` : `You said “${clip(flag.quote)}”${cite(flagAt)}, and that needs fixing.`} ${flag.explanation}`
      : met ? (at >= 0 ? `Take that answer${cite(at)} one step further and ${lower(copy.more)}` : copy.more)
      : `${said ? `${missed.replace("the call ended", `the call ended${cite(turns.length - 1)}`)} ` : ""}Try: “${copy.say}”`;
    return { id, name: competency(id)?.name ?? id, about: copy.about, worth: worths[i], points: points[i], pct: worths[i] ? Math.round((points[i] / worths[i]) * 100) : 0, met, well, gap };
  });

  const good = areas.filter((a) => a.met);
  /* A critical flag comes first, whatever its weight: it fails a final on its own. */
  const urgent = (a: Area) => a.id === "c-compliance" && !!result?.flags.some((f) => f.critical);
  const weak = areas.filter((a) => !a.met).sort((a, b) => Number(urgent(b)) - Number(urgent(a)) || b.worth - a.worth);
  /* Named in the summary with its citation, so it sits in the middle of the sentence. */
  const low = (a: Area) => `${a.name.toLowerCase()}${cite(lineOf.get(a.id) ?? -1)}`;
  const left = minutes && result ? minutes * 60 - result.durationSec : 0;
  const summary = result && !said ? "You didn't say anything on this call, so there's no feedback yet. Start it again and answer in your own words: even a short try gives you something to work with."
    : [
      result ? `A ${said < 3 ? "short" : "steady"} call with ${name}: ${said} answer${said === 1 ? "" : "s"} in ${mmss(result.durationSec)}.` : "From the questions you answered.",
      good.length ? `You were strongest on ${list(good.slice(0, 2).map(low))}.` : "None of the criteria came through clearly yet.",
      weak.length ? `The call fell down on ${list(weak.slice(0, 3).map(low))}: ${lower((COPY[weak[0].id] ?? FALLBACK).miss)}` : "Everything it's scored on came up, so what's left is polish.",
      result?.flags.some((f) => f.critical) ? "A compliance point came up too. Look at that first." : "",
      weak.length && left > 60 ? `You ended with ${mmss(left)} left on the clock, so there was time to fit it in.` : "",
    ].filter(Boolean).join(" ");

  return { summary, areas, overall: Math.round(overall) };
}
