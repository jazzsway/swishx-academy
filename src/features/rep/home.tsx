"use client";

import { useRepView } from "@/components/patterns/score";
import { BAND_LABEL, bandOf } from "@/lib/learning";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Mic, Phone, ChevronRight, ArrowRight, Sparkle, ScanSearch, BookOpen, ClipboardCheck, Award, Library, Stethoscope, Syringe, Pill, Briefcase, UserRound, type LucideIcon } from "lucide-react"; // v1-hidden: ListChecks, Library as LibraryIcon, Lock, Headphones, Flame
// v1-hidden (ask bar): import { AgentIcon } from "@/components/ui/logo-mark";
import { cn } from "@/lib/cn";
import { fmtDate, isOverdue, opensLater, daysFromToday } from "@/store/selectors";
import { product } from "@/data/org";
import type { Character, Course, Progress } from "@/data/types";
import { CHARACTERS } from "@/lib/scenario-set";
import { allScenarios } from "@/data/scenarios";
import { callPlan } from "./situations";
import { JourneySteps, ProgressRing, VoiceWave, photoFor, type JourneyStep } from "./hero-visuals";
import { libraryCourses } from "@/features/library/library-data";
// v1-hidden: import { allScenarios } from "@/data/scenarios";
import { Text } from "@/components/ui/text";
import { FictionalNote } from "@/components/patterns/academy";
import { materialOptional } from "@/lib/direct-material";
// v1-hidden (ask bar): import { useCopilot } from "@/features/copilot/copilot-store";
import { useRep, pathProgress, isAssigned, isStarted, modulesOf, moduleMinutes, nextStepFor, type NextStep } from "./use-rep";
import { DoneHome, EmptyHome, NotStartedHome, PathRail, PracticeCards, scrollToTraining, type PathNode, type TrainingItem } from "./home-path";
import { DirectJourney, MaterialSheet } from "./course-extras"; // v1-hidden: pathModules
// v1-hidden: import { QuickWatchRail } from "./watch";

export function RepHome() {
  const router = useRouter();
  const { me, s, mine, active, courseOf } = useRep();
  const onboarded = s.onboarded[me.id];
  /* The training in view on the road: the strip and the docked bar follow it. A tap on the strip scrolls there,
     and holds the pick while the scroll passes the trainings in between. */
  const [inView, setInView] = useState<string | null>(null);
  const hold = useRef(0);
  const jump = (id: string) => { setInView(id); hold.current = Date.now() + 900; scrollToTraining(id); };
  const follow = (id: string) => { if (Date.now() > hold.current) setInView(id); };
  /* A stop on the road opens its sheet right here on Home (screening, or an objective), not the practice page. */
  const [sheet, setSheet] = useState<{ cid: string; screen: boolean; ob: string | null } | null>(null);
  /* The header's attachment chip: the practice whose optional material is open in a sheet. */
  const [materialOf, setMaterialOf] = useState<string | null>(null);
  const pick = (node: PathNode) => {
    const cid = node.href.match(/\/rep\/course\/([^/?#]+)/)?.[1];
    if (!cid) return false;
    if (node.key === "side") { setMaterialOf(cid); return true; }
    if (node.kind === "screen" && node.look !== "done") { setSheet({ cid, screen: true, ob: null }); return true; }
    if (node.kind === "ob") { setSheet({ cid, screen: false, ob: node.key }); return true; }
    return false;
  };
  /* Only a rep is sent to onboarding: while switching persona to the trainer, this must not race the navigation away. */
  const isRep = me.roles.includes("rep");
  useEffect(() => { if (!onboarded && isRep) router.replace("/rep/onboarding"); }, [onboarded, isRep, router]);
  if (!onboarded) return null;

  /* Home is one road through every assigned training: the most pressing first (overdue, then soonest due). */
  const assigned = active.filter((p) => !opensLater(p) || isAssigned(p));
  const due = (p: Progress) => (p.dueAt ? new Date(p.dueAt).getTime() : Infinity);
  const items: TrainingItem[] = assigned.map((p) => ({ p, c: courseOf(p), pct: pathProgress(p, courseOf(p)).overall }))
    .sort((a, b) => Number(isOverdue(b.p)) - Number(isOverdue(a.p)) || due(a.p) - due(b.p));
  const shown = items.find((x) => x.p.id === inView) ?? items[0];
  const certs = mine.filter((p) => p.state === "certified").sort((a, b) => (b.certifiedAt ?? "").localeCompare(a.certifiedAt ?? ""));
  const onList = new Set(mine.map((p) => p.courseId));
  const library = libraryCourses(s, me).filter((c) => !onList.has(c.id)).slice(0, 8);
  const streak = s.streaks[me.id]?.days ?? 0;

  /* Nothing on the list: no empty road. A day for rehearsing, asking and the Library; or, all done, the road behind you. */
  if (!shown)
    return (
      <div className="flex flex-col gap-7 px-4 pb-4 pt-3">
        {certs.length ? <DoneHome first={me.first} last={{ p: certs[0], c: courseOf(certs[0]) }} done={certs.map((p) => ({ p, c: courseOf(p) }))} /> : <EmptyHome first={me.first} streak={streak} library={library} />}
        <FictionalNote className="pb-2" />
      </div>
    );

  /* Assigned but nothing started yet (a first day): what's waiting and where to begin, not the road. */
  const noneStarted = items.every(({ p }) => p.state === "not_started" && !p.screening && !p.completedBlocks.length && !p.screeningPart?.length);
  if (noneStarted)
    return (
      <div className="flex flex-col gap-2 px-4 pb-8 pt-3">
        <NotStartedHome first={me.first} items={items} onPick={pick} />
        {sheet && (() => { const it = items.find((x) => x.c.id === sheet.cid); return it ? <DirectJourney c={it.c} p={it.p} sheets={{ screen: sheet.screen, ob: sheet.ob, close: () => setSheet(null) }} /> : null; })()}
        <FictionalNote className="pb-2 pt-4" />
      </div>
    );

  /* v1-hidden: below the road, Home used to carry RankTile + PractiseCard, PracticeCallsSection, FocusSection and a library rail. */
  return (
    <div className="flex flex-col gap-2 overflow-x-clip px-4 pb-8 pt-1">
      <div data-practice-header className="sticky top-16 z-20 -mx-4 bg-canvas/90 px-4 backdrop-blur desk:top-0">
        {/* Compact practice cards, side by side and pinned: tap the one in view to open its details. */}
        <PracticeCards items={items} selected={shown.p.id} onSelect={jump} onPick={pick} onMaterial={setMaterialOf} />
      </div>
      {/* No bar docked over the tabs: each practice's current stop has its own Start. */}
      <PathRail items={items} active={shown.p.id} onActive={follow} dock={false} onPick={pick} />
      {materialOf && (() => { const it = items.find((x) => x.c.id === materialOf); return it ? <MaterialSheet c={it.c} p={it.p} open onClose={() => setMaterialOf(null)} /> : null; })()}
      {sheet && (() => { const it = items.find((x) => x.c.id === sheet.cid); return it ? <DirectJourney c={it.c} p={it.p} sheets={{ screen: sheet.screen, ob: sheet.ob, close: () => setSheet(null) }} /> : null; })()}
      <FictionalNote className="pb-2" />
    </div>
  );
}

/* v1-hidden: Home's "Ask SwishX" bar; the raised SwishX tab does the same.
/** Home's way into SwishX: looks like a search field, opens the agent. The waveform goes straight to voice. *\/
function AskBar() {
  const launch = useCopilot((x) => x.launch);
  return (
    <div className="flex items-center gap-2 rounded-full bg-card p-1.5 pl-4 shadow-soft ring-1 ring-hair">
      <button type="button" onClick={() => launch({ mode: "chat" })} className="focus-ring flex min-w-0 flex-1 items-center gap-2.5 rounded-full py-2 text-left">
        <AgentIcon className="size-5 shrink-0 text-brand" />
        <span className="truncate text-body-lg font-medium text-ink-4">Ask SwishX anything…</span>
      </button>
      <button type="button" onClick={() => launch({ mode: "voice" })} aria-label="Talk to SwishX"
        className="focus-ring grid size-11 shrink-0 place-items-center rounded-full bg-cta text-white transition-transform active:scale-95">
        <AudioLines className="size-5" aria-hidden="true" />
      </button>
    </div>
  );
}
*/

/** A horizontal rail with a title and a See all. */
function Rail({ title, href, all, children }: { title: string; href: string; all: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-3">
        <Text as="h2" size="title" weight="extrabold" tracking="tight">{title}</Text>
        <Link href={href} className="flex shrink-0 items-center gap-0.5 text-body font-bold text-brand-deep">{all}<ChevronRight className="size-4" aria-hidden="true" /></Link>
      </div>
      <div className="-mx-4 -my-3 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 py-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">{children}</div>
    </section>
  );
}

const TAG: Record<Progress["assignType"], { label: string; cls: string }> = {
  default: { label: "Start here", cls: "bg-tint text-brand-deep" },
  required: { label: "Required", cls: "bg-sun-bg text-warn" },
  recommended: { label: "Recommended", cls: "bg-subtle text-ink-2" },
  self: { label: "You picked", cls: "bg-sage-bg text-ok" },
};

/** v1-hidden: the 'Also on your list' cards; the training strip above the path does this now. */
export function TrainingCard({ p, c }: { p: Progress; c: Course }) {
  const pr = pathProgress(p, c);
  const pct = c.origin === "direct" ? pr.overall : p.path || !c.settings.screening ? pr.pct : 0;
  const tag = TAG[p.assignType];
  return (
    <Link href={`/rep/course/${c.id}`} className="flex w-[220px] shrink-0 snap-start flex-col gap-3 rounded-card bg-card p-4 shadow-soft transition-transform active:scale-[0.98]">
      <div className="flex items-center justify-between gap-2">
        <span className={cn("rounded-full px-2.5 py-1 text-micro font-bold", tag.cls)}>{tag.label}</span>
        {p.dueAt && <span className={cn("text-caption font-semibold", isOverdue(p) ? "text-danger" : "text-ink-3")}>{isOverdue(p) ? "Overdue" : `Due ${fmtDate(p.dueAt)}`}</span>}
      </div>
      <span className="line-clamp-2 min-h-[2.6em] text-body-lg font-bold leading-snug text-ink">{c.title}</span>
      <div className="mt-auto flex items-center gap-2.5">
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-subtle"><div className="h-full rounded-full bg-brand" style={{ width: `${pct}%` }} /></div>
        <span className="text-caption font-bold tabular-nums text-ink-3">{pct}%</span>
      </div>
    </Link>
  );
}

/* Library covers cycle through the tile colours, so neighbours never match. */
const COVERS = ["bg-sage", "bg-peach", "bg-lilac", "bg-sun"];
function LibraryCard({ c, i }: { c: Course; i: number }) {
  const mods = modulesOf(c);
  const about = product(c.productId)?.brand ?? "Company";
  const cover = COVERS[i % COVERS.length];
  return (
    <Link href={`/rep/course/${c.id}`} className="flex w-[200px] shrink-0 snap-start flex-col overflow-hidden rounded-card bg-card shadow-soft transition-transform active:scale-[0.98]">
      <div className={cn("relative flex h-20 items-end p-3", cover)}>
        <span className="rounded-full bg-white/90 px-2.5 py-0.5 text-micro font-bold text-ink">{about}</span>
      </div>
      <div className="flex flex-1 flex-col gap-1 p-3.5">
        <span className="line-clamp-2 text-body font-bold leading-snug text-ink">{c.title}</span>
        <span className="mt-auto text-caption text-ink-3">{mods.reduce((x, m) => x + moduleMinutes(c, m), 0)} min</span>
      </div>
    </Link>
  );
}

/** A way into practice, as a tile beside the team rank: the voice moving, and the last call's score. */
function PractiseCard({ last }: { last?: { id: string; score: number; title: string } }) {
  const view = useRepView();
  return (
    <Link href="/rep/practice" className="focus-ring relative flex min-h-[176px] flex-col justify-between overflow-hidden rounded-card bg-lilac p-4 text-white shadow-soft transition-transform active:scale-[0.98]">
      <span className="flex items-center gap-1.5 text-body font-bold"><Mic className="size-4" aria-hidden="true" />Rehearse</span>
      <VoiceWave bars={14} className="h-12 justify-start" barClass="bg-white/80" />
      <span className="flex flex-col">
        <span className={cn("font-extrabold leading-none", last && view === "band" ? "text-title" : "text-display-lg")}>{!last ? "Start" : view === "numeric" ? last.score : view === "band" ? BAND_LABEL[bandOf(last.score)] : "Done ✓"}</span>
        <span className="mt-1 text-caption font-semibold text-white/90">{last ? "Last call · private" : "With an AI doctor"}</span>
      </span>
    </Link>
  );
}

/** Which stage of the course the next step is in, from where it leads. */
function stageOf(st: NextStep): { icon: LucideIcon; label: string } {
  if (st.href.includes("/screening")) return { icon: ScanSearch, label: "Screening" };
  if (st.href.includes("/learn")) {
    const pr = pathProgress(st.progress, st.course);
    return { icon: BookOpen, label: pr.modules ? `Lesson ${Math.min(pr.modulesDone + 1, pr.modules)} of ${pr.modules}` : "Lessons" };
  }
  if (st.href.includes("/assessment")) return { icon: ClipboardCheck, label: "Final assessment" };
  if (st.href.includes("/attest")) return { icon: Award, label: "Certificate" };
  return { icon: Mic, label: "Practice call" };
}

function UpNext({ next }: { next: NextStep }) {
  const p = next.progress;
  const c = next.course;
  const pr = pathProgress(p, c);
  const tag = isAssigned(p)
    ? { icon: Sparkle, label: p.state === "needs_coaching" ? "Your manager asked for this" : p.state === "remediation" ? "Retake path" : p.assignType === "required" ? "Required for you" : "Assigned to you" }
    : { icon: Library, label: isStarted(p) ? "You started this" : "You picked this" };
  const days = p.dueAt ? daysFromToday(p.dueAt) : undefined;
  const due = p.dueAt ? { text: isOverdue(p) ? `Overdue ${Math.abs(days!)} day${Math.abs(days!) === 1 ? "" : "s"}` : days === 0 ? "Due today" : `Due ${fmtDate(p.dueAt)}`, late: isOverdue(p) } : undefined;
  return (
    <UpNextCard tag={tag} due={due} course={c.title} stage={stageOf(next)} title={next.title} why={next.why}
      unlocks={next.unlocks} practiceOnly={p.mode === "practice"} cta={next.cta} href={next.href} minutes={next.minutes}
      pct={pr.overall} steps={journeyOf(p, c)} visual={visualOf(next)} />
  );
}

/** The training's steps for the card, as the rep goes through them. */
function journeyOf(p: Progress, c: Course): JourneyStep[] {
  const pr = pathProgress(p, c);
  const raw: { label: string; done: boolean; sub?: string }[] = [];
  if (c.settings.screening) raw.push({ label: "Screening", done: !!p.screening });
  if (c.origin === "direct") {
    if (pr.modules > 0 && !materialOptional(c, p)) raw.push({ label: "Materials", done: pr.modulesDone >= pr.modules, sub: `${pr.modulesDone}/${pr.modules}` });
    const plan = callPlan(c, p);
    const passed = plan.objectives.filter((o) => o.state === "passed").length;
    raw.push({ label: "Practise", done: plan.allPassed, sub: `${passed}/${plan.objectives.length}` });
  } else {
    if (pr.modules > 0) raw.push({ label: "Lessons", done: pr.modulesDone >= pr.modules, sub: `${pr.modulesDone}/${pr.modules}` });
    raw.push({ label: "Final", done: p.attempts.some((a) => a.passed) });
  }
  raw.push({ label: "Certified", done: p.state === "certified" });
  const now = raw.findIndex((x) => !x.done);
  return raw.map((x, i) => ({ label: x.label, sub: x.sub, state: x.done ? "done" : i === now ? "now" : "todo" }));
}

/** What the next step looks like: a call (who, how long), a lesson, or the certificate. */
function visualOf(st: NextStep): Visual {
  const who = st.href.match(/call=([a-z]+)/)?.[1] as Character | undefined;
  if (st.href.includes("/screening")) return { kind: "call", who: "Screening call", sub: `${st.minutes ?? 3} min · sets your baseline`, role: "doctor" };
  if (st.href.includes("/assessment")) {
    /* Who the final is with: the objective's situation for that person, when there is one. */
    const ob = st.href.match(/ob=([^&]+)/)?.[1];
    const sc = allScenarios().find((x) => st.course.scenarioIds.includes(x.id) && x.character === (who ?? "doctor") && (!ob || x.objectiveId === ob));
    return { kind: "call", who: "Final assessment call", sub: `${st.minutes ?? 5} min · scored`, role: who ?? "doctor", name: sc?.persona.name.replace(/,.*$/, "") };
  }
  if (st.href.includes("/practice/call")) { const sc = allScenarios().find((x) => x.id === st.href.match(/scenario=([^&]+)/)?.[1]); return { kind: "call", who: "Practice call", sub: `${st.minutes ?? 4} min · not graded`, role: sc?.character ?? "doctor", name: sc?.persona.name.replace(/,.*$/, "") }; }
  if (st.href.includes("/learn")) return { kind: "lesson", who: stageOf(st).label, sub: st.minutes ? `${st.minutes} min left` : "Your team's material" };
  if (st.href.includes("/attest")) return { kind: "cert", who: "Every objective passed", sub: "Your certificate is ready" };
  return { kind: "call", who: "Practice call", sub: "not graded", role: "doctor" };
}

type Visual = { kind: "call" | "lesson" | "cert"; who: string; sub: string; role?: Character; name?: string };
const ROLE_ICON: Record<Character, LucideIcon> = { doctor: Stethoscope, nurse: Syringe, pharmacist: Pill, manager: Briefcase, patient: UserRound };

/**
 * The one thing to do next, made to be seen: the training and the step, how far through you are (a ring
 * that draws itself), what the step looks like (a call with a live voice, a lesson, the certificate),
 * where it sits in the training's steps, and the way in.
 */
function UpNextCard({ tag, due, course, stage, title, practiceOnly, cta, href, minutes, pct, steps, visual }: {
  tag: { icon: LucideIcon; label: string }; due?: { text: string; late: boolean }; course: string; stage: { icon: LucideIcon; label: string };
  title: string; why: string; unlocks?: string; practiceOnly?: boolean; cta: string; href: string; minutes?: number;
  pct: number; steps: JourneyStep[]; visual: Visual;
}) {
  const Tag = tag.icon;
  const sameTitle = title.toLowerCase() === stage.label.toLowerCase();
  const Who = visual.kind === "call" ? ROLE_ICON[visual.role ?? "doctor"] : visual.kind === "lesson" ? BookOpen : Award;
  return (
    <section className="relative overflow-hidden rounded-card bg-ink p-5 text-white shadow-float">
      <div className="drift pointer-events-none absolute -right-20 -top-24 size-64 rounded-full bg-brand/50 blur-3xl" />
      <div className="drift pointer-events-none absolute -bottom-28 -left-16 size-56 rounded-full bg-brand-2/30 blur-3xl" style={{ animationDelay: "-5s" }} />
      <div className="relative flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <span className="flex items-center gap-1.5 text-caption font-bold text-white/75"><Tag className="size-3.5" aria-hidden="true" />{tag.label}</span>
          {due && <span className={cn("shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold", due.late ? "bg-[#ff8a6b]/20 text-[#ffb59f]" : "bg-white/10 text-white/80")}>{due.text}</span>}
        </div>

        <div className="flex items-center gap-4">
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <Text size="display-lg" weight="extrabold" tone="inverse" tracking="tight" className="leading-tight">{course}</Text>
            {!sameTitle && <Text size="body" weight="semibold" tone="inverse" className="line-clamp-2 opacity-80">{title}</Text>}
            {practiceOnly && <span className="self-start rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-bold text-white/80">Calls only</span>}
          </div>
          <ProgressRing pct={pct}><span className="flex flex-col items-center leading-none"><span className="text-subhead font-extrabold tabular-nums">{pct}%</span><span className="mt-0.5 text-[10px] font-bold text-white/60">done</span></span></ProgressRing>
        </div>

        {/* What's next, drawn. A call shows as it would ring: who's calling, their voice, and a green button to answer. */}
        {visual.kind === "call" ? (
          <div className="flex items-center gap-3 rounded-[26px] bg-white/[0.08] p-2.5 pr-3 ring-1 ring-white/10">
            <span className="relative grid size-14 shrink-0 place-items-center">
              <span className="pulse-ring absolute inset-0 rounded-full bg-white/25" />
              <span className="pulse-ring absolute inset-0 rounded-full bg-white/15" style={{ animationDelay: "0.6s" }} />
              {visual.name
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={photoFor(visual.name)} alt="" className="relative size-14 rounded-full object-cover ring-2 ring-white/30" />
                : <span className="relative grid size-14 place-items-center rounded-full bg-peach text-white"><Who className="size-6" aria-hidden="true" /></span>}
            </span>
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-white/55"><Phone className="size-3" aria-hidden="true" />{visual.who}</span>
              <span className="truncate text-body-lg font-extrabold leading-tight text-white">{visual.name ?? CHARACTERS[visual.role ?? "doctor"].label}</span>
              <span className="flex items-center gap-2 truncate text-caption text-white/65">{visual.name ? CHARACTERS[visual.role ?? "doctor"].label : null}{visual.name ? " · " : ""}{visual.sub}</span>
            </span>
            <Link href={href} aria-label={cta.split(" · ")[0]} className="relative grid size-12 shrink-0 place-items-center rounded-full bg-[#34c759] text-white shadow-[0_6px_18px_-6px_rgba(52,199,89,.8)] transition-transform active:scale-95">
              <span className="pulse-ring absolute inset-0 rounded-full bg-[#34c759]/60" />
              <Phone className="relative size-5 fill-current" aria-hidden="true" />
            </Link>
          </div>
        ) : (
          <div className="flex items-center gap-3 rounded-[26px] bg-white/[0.08] p-2.5 pr-3 ring-1 ring-white/10">
            <span className={cn("grid size-14 shrink-0 place-items-center rounded-full text-white", visual.kind === "cert" ? "bg-sage" : "bg-lilac")}><Who className="size-6" aria-hidden="true" /></span>
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="truncate text-body-lg font-extrabold leading-tight text-white">{visual.who}</span>
              <span className="truncate text-caption text-white/65">{visual.sub}</span>
            </span>
          </div>
        )}

        <JourneySteps steps={steps} />

        {/* One line, always: the card above already names who and what, so the button keeps just the verb. */}
        <Link href={href} className="focus-ring flex h-14 min-w-0 items-center justify-center gap-2 whitespace-nowrap rounded-full bg-white px-5 text-subhead font-bold text-ink transition-transform active:scale-[0.98]">
          <span className="truncate">{cta.split(" · ")[0]}</span>{minutes ? <span className="shrink-0 font-semibold text-ink-3">· {minutes} min</span> : null}<ArrowRight className="size-4 shrink-0" aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}
