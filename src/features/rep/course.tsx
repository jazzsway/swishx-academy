"use client";

import { useRepView } from "@/components/patterns/score";
import { BAND_LABEL, bandOf } from "@/lib/learning";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Check, FileText, Lock, ChevronDown, ChevronRight, CircleCheck, Hourglass, MessageSquareQuote, Award, PlayCircle, Flag, CalendarClock, BookOpen, Library as LibraryIcon, Layers } from "lucide-react";
import { cn } from "@/lib/cn";
import { useApp } from "@/store/app-store";
import { useMe, fmtDate, isOverdue, opensLater, ASSIGN_LABEL } from "@/store/selectors";
import { competency, DIVISIONS, product } from "@/data/org";
import type { Course, Progress } from "@/data/types";
import { Text } from "@/components/ui/text";
import { BottomActions } from "@/features/shell/bottom-actions";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Ring, EmptyState } from "@/components/patterns/academy";
import { modulesOf, nextStepFor, pathDone, pathModules, pathProgress, useRep } from "./use-rep";
import { libraryCourses, unmetPrereqs } from "@/features/library/library-data";
import { MediaSummary } from "./watch";
import { BaselineCard, DirectJourney, MaterialSheet, PracticeCalls, PracticeOnlyNote } from "./course-extras";
import { PracticeListCard, practiceItems, type PathNode } from "./home-path";
import { moduleCards } from "@/lib/short-form";
import type { Course as CourseT, Module as ModuleT } from "@/data/types";
import { noMaterial } from "@/lib/direct-material";

/** How big a module is: cards for short form, minutes for long. */
const span = (c: CourseT, m: ModuleT) => (c.format === "short" ? `${moduleCards(m).length} cards` : `${m.minutes} min`);

const TAG: Record<Progress["assignType"], { label: string; tone: "brand" | "default" | "ok" | "warn" }> = {
  default: { label: "Start here", tone: "brand" }, required: { label: "Required", tone: "warn" }, recommended: { label: "Recommended", tone: "default" }, self: { label: "You chose", tone: "ok" },
};

/**
 * My learning: what's assigned to you (with due dates) and the Library of open courses you can take any time, for your team or for everyone.
 */
export function RepLearn() {
  /* Arriving from Home's "Browse all" (#library): bring the Library section into view. */
  useEffect(() => {
    if (window.location.hash !== "#library") return;
    const t = setTimeout(() => document.getElementById("library")?.scrollIntoView({ behavior: "smooth", block: "start" }), 200);
    return () => clearTimeout(t);
  }, []);
  const router = useRouter();
  const { active, courseOf } = useRep();
  /* The same practices, in the same order, as the cards on Home. */
  const items = practiceItems(active, courseOf);
  /* A card's next step opens its sheet right here (screening, or an objective), as on Home. */
  const [sheet, setSheet] = useState<{ cid: string; screen: boolean; ob: string | null } | null>(null);
  const [materialOf, setMaterialOf] = useState<string | null>(null);
  const pick = (node: PathNode) => {
    const cid = node.href.match(/\/rep\/course\/([^/?#]+)/)?.[1];
    if (!cid) return false;
    if (node.kind === "screen" && node.look !== "done") { setSheet({ cid, screen: true, ob: null }); return true; }
    if (node.kind === "ob") { setSheet({ cid, screen: false, ob: node.key }); return true; }
    return false;
  };

  /* v1-hidden: the Library lived here as a section; it's its own page now (/rep/library), linked below and from Home. */
  return (
    <div className="flex flex-col gap-5 px-4 pb-6 pt-5">
      <Text as="h1" size="hero" weight="extrabold" tracking="tight">Practice</Text>

      {items.length > 0 ? (
        <section className="flex flex-col gap-3" aria-labelledby="assigned-h">
          <Text as="h2" id="assigned-h" size="title" weight="bold">Assigned to you</Text>
          {items.map((it) => (
            <PracticeListCard key={it.p.id} item={it} onOpen={() => router.push(`/rep/course/${it.c.id}`)} onMaterial={() => setMaterialOf(it.c.id)} onPick={pick} />
          ))}
        </section>
      ) : <Text size="body" tone="subtle">Nothing assigned right now.</Text>}
      {materialOf && (() => { const it = items.find((x) => x.c.id === materialOf); return it ? <MaterialSheet c={it.c} p={it.p} open onClose={() => setMaterialOf(null)} /> : null; })()}
      {sheet && (() => { const it = items.find((x) => x.c.id === sheet.cid); return it ? <DirectJourney c={it.c} p={it.p} sheets={{ screen: sheet.screen, ob: sheet.ob, close: () => setSheet(null) }} /> : null; })()}

      {/* v1-hidden: Certified courses. They live under Me.
      {certified.length > 0 && (
        <section className="flex flex-col gap-2.5" aria-labelledby="cert-h">
          <div className="flex flex-col gap-0.5">
            <Text as="h2" id="cert-h" size="title" weight="bold">Certified</Text>
            <Text size="caption" tone="subtle">You&apos;ll be reminded before a certificate runs out.</Text>
          </div>
          {certified.map((p) => <CourseRow key={p.id} p={p} c={courseOf(p)} />)}
        </section>
      )}
      */}

      {/* The Library, right under what's assigned: Home's "Browse all" lands here (#library). */}
      <LibrarySection />
    </div>
  );
}

function CourseRow({ p, c, tag }: { p: Progress; c: Course; tag?: { label: string; tone: "brand" | "default" | "ok" | "warn" } }) {
  const pr = pathProgress(p, c);
  const cert = p.state === "certified";
  return (
    <Link href={`/rep/course/${c.id}`} className={cn("squircle flex items-center gap-3.5 rounded-panel border bg-card p-4 hover:bg-subtle", isOverdue(p) ? "border-danger-line" : "border-hair")}>
      {cert ? <span className="grid size-11 shrink-0 place-items-center rounded-full bg-ok-bg text-ok"><Award className="size-5" aria-hidden="true" /></span>
        : <Ring value={p.state === "not_started" ? 0 : pr.overall} size={44} label={`${pr.overall}%`}><Text size="micro" weight="bold">{p.state === "not_started" ? "0" : pr.overall}%</Text></Ring>}
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <Text size="body-lg" weight="bold" className="leading-snug">{c.title}</Text>
        {(c.tags?.length ?? 0) > 0 && (
          <span className="flex flex-wrap gap-1" aria-label="Tags">
            {c.tags!.slice(0, 3).map((t) => <span key={t} className="rounded-full bg-subtle px-2 py-0.5 text-micro font-bold text-ink-2">{t}</span>)}
          </span>
        )}
        <span className="flex flex-wrap items-center gap-1.5">
          {tag && <Chip size="xs" tone={tag.tone}>{tag.label}</Chip>}
          {/* No tag for a calls-only training: practice is what every training ends in. */}
          {c.origin === "direct" && !noMaterial(c) && <span className="inline-flex items-center gap-1 rounded-chip bg-info-bg px-1.5 py-0.5 text-micro font-semibold text-info"><FileText className="size-3" aria-hidden="true" />Team material</span>}
          {opensLater(p) && <Chip size="xs" iconLeft={<CalendarClock className="size-3" aria-hidden="true" />}>Opens {fmtDate(p.startsAt)}</Chip>}
          <Text size="caption" tone={isOverdue(p) ? "danger" : "subtle"} weight={isOverdue(p) ? "semibold" : undefined}>
            {cert ? `Certified ${fmtDate(p.certifiedAt)} · valid to ${fmtDate(p.certExpiresAt, true)}` : p.dueAt ? (isOverdue(p) ? `Overdue since ${fmtDate(p.dueAt)}` : `Due ${fmtDate(p.dueAt)}`) : "No due date"}
          </Text>
        </span>
      </div>
      <ChevronRight className="size-4 shrink-0 text-ink-4" aria-hidden="true" />
    </Link>
  );
}

/** Back from a call or a paused screening: what was saved, in one line. */
function JustDone({ search }: { search: URLSearchParams }) {
  const done = Number(search.get("done") ?? 0);
  const of = Number(search.get("of") ?? 0);
  const paused = search.get("paused") === "screening";
  const took = Number(search.get("took") ?? 0);
  const ok = Number(search.get("passed") ?? 0);
  if (!paused && !of && !took) return null;
  return (
    <div className="squircle rise-in flex items-start gap-3 rounded-panel border border-ok-line bg-ok-bg/60 p-3.5" role="status">
      <CircleCheck className="mt-0.5 size-4 shrink-0 text-ok" aria-hidden="true" />
      <Text size="body">{took ? (ok === took ? `Call saved. You passed ${took === 1 ? "the objective" : `all ${took} objectives`} it covered.` : `Call saved. ${ok} of ${took} objective${took === 1 ? "" : "s"} passed; the rest show a retry below.`) : paused ? "Screening paused. What you did is saved; resume it any time." : done >= of ? `Saved. You took ${of === 1 ? "the situation" : `all ${of} situations`}; your results are below.` : `Saved. You took ${done} of ${of}; the rest are waiting for you below.`}</Text>
    </div>
  );
}

export function RepCourse() {
  const view = useRepView();
  const { id } = useParams<{ id: string }>();
  const search = useSearchParams();
  const router = useRouter();
  const me = useMe();
  const s = useApp();
  const [showOut, setShowOut] = useState(false);
  const p = s.progress.find((x) => x.userId === me.id && x.courseId === id);
  const c = s.courses.find((x) => x.id === id);
  if (!c) return <div className="p-4"><EmptyState title="Practice not found" /></div>;
  if (!p) return <CourseExplore courseId={c.id} />;
  const locked = unmetPrereqs(s, me.id, c);
  const scheduled = opensLater(p);
  const mods = modulesOf(c);
  // v1-hidden (doc number): const ver = c.versions.find((v) => v.version === p.version);
  const step = nextStepFor(p, c);
  const pr = pathProgress(p, c);
  const pm = pathModules(p, c);
  const out = p.path ? mods.filter((m) => !p.path!.moduleIds.includes(m.id)) : [];
  const manager = s.users.find((u) => u.id === me.managerId);
  const lastAttempt = p.attempts.at(-1);
  const attemptsLeft = c.settings.attempts - p.attempts.filter((a) => !a.passed).length;
  const celebrate = search.get("celebrate") === "1" && p.state === "certified";
  /* Why it's on their list: the campaign it belongs to, in the rep's view. */
  const campaign = undefined as { name: string } | undefined; // v1-hidden: s.campaigns.find((x) => x.id === p.campaignId && x.status === "active")

  return (
    <div className="flex flex-1 flex-col gap-5 px-4 pt-4">
      <div className="flex flex-col gap-1.5">
        <Text as="h1" size="hero" weight="extrabold" tracking="tight" className="leading-tight">{c.title}</Text>
        {(c.tags?.length ?? 0) > 0 && <span className="flex flex-wrap gap-1.5" aria-label="Tags">{c.tags!.map((t) => <Chip key={t} size="sm">{t}</Chip>)}</span>}
        {c.format === "short" && <span className="flex items-center gap-1.5 self-start rounded-chip bg-tint px-2.5 py-1 text-caption font-bold text-brand-deep"><Layers className="size-3.5" aria-hidden="true" />Quick · {modulesOf(c).reduce((a, m) => a + moduleCards(m).length, 0)} cards</span>}
        <Text size="body" tone="subtle">{ASSIGN_LABEL[p.assignType]}{p.dueAt ? ` · due ${fmtDate(p.dueAt)}` : ""}{p.dueAt && p.state !== "certified" && isOverdue(p) ? " · overdue" : ""}</Text>
        {/* v1-hidden: campaigns aren't in v1, so `campaign` is always undefined. */}
        {campaign && p.state !== "certified" && (
          <span className="flex items-center gap-1.5 self-start rounded-chip bg-tint px-2.5 py-1 text-caption font-semibold text-brand-deep">
            <Flag className="size-3.5" aria-hidden="true" />Part of {campaign.name}
          </span>
        )}
      </div>

      {p.state === "certified" && (
        <div className="relative overflow-hidden">
          {celebrate && <Confetti />}
          <div className="squircle flex flex-col items-center gap-3 rounded-card border border-ok-line bg-ok-bg p-6 text-center">
            <div className="success-pop grid size-16 place-items-center rounded-full bg-ok text-white"><Award className="size-8" aria-hidden="true" /></div>
            <Text size="display" weight="extrabold">You&apos;re certified</Text>
            <Text size="body-lg" tone="muted">{c.title} · v{p.version}</Text>
            <Text size="body" tone="subtle">Certified {fmtDate(p.certifiedAt, true)} · valid to {fmtDate(p.certExpiresAt, true)}{p.verify?.by ? ` · verified by ${s.users.find((u) => u.id === p.verify!.by)?.name}` : ""}</Text>
          </div>
        </div>
      )}

      {p.state === "awaiting_verify" && (
        <div className="squircle flex items-start gap-3 rounded-card border border-warn-line bg-warn-bg p-5">
          <Hourglass className="mt-0.5 size-5 shrink-0 text-warn" aria-hidden="true" />
          <div className="flex flex-col gap-1">
            <Text size="subhead" weight="bold">You passed. {manager?.first ?? "Your manager"} is reviewing your call.</Text>
            <Text size="body" tone="muted">Score {lastAttempt?.overall}%. You'll be certified as soon as it's signed off, usually within 3 days.</Text>
          </div>
        </div>
      )}

      {p.state === "needs_coaching" && (
        <div className="squircle flex flex-col gap-2 rounded-card border border-tint-line bg-tint p-5">
          <div className="flex items-center gap-2"><MessageSquareQuote className="size-5 text-brand-deep" aria-hidden="true" /><Text size="subhead" weight="bold">Coaching from {s.users.find((u) => u.id === p.verify?.by)?.first ?? "your manager"}</Text></div>
          <Text size="body-lg" className="leading-relaxed">“{p.verify?.note}”</Text>
          <div className="flex flex-wrap gap-1.5">{p.verify?.focus?.map((f) => <Chip key={f} tone="brand" size="md">{competency(f)?.name}</Chip>)}</div>
          <Text size="body" tone="muted">Work through the lessons below, then resubmit your roleplay.</Text>
        </div>
      )}

      {p.state === "remediation" && lastAttempt && !lastAttempt.passed && (
        <div className="squircle flex flex-col gap-2 rounded-card border border-hair bg-card p-5">
          <Text size="subhead" weight="bold">Your retake path · {pm.length} lessons · ~{pr.minutesLeft} min</Text>
          <Text size="body" tone="muted">Built from what held you back last time{lastAttempt.call?.flags.some((f) => f.critical) ? ", including the compliance flag" : ""}. {attemptsLeft} attempt{attemptsLeft === 1 ? "" : "s"} left.</Text>
        </div>
      )}

      {scheduled && (
        <div className="squircle flex items-start gap-3 rounded-card border border-hair bg-card p-5">
          <CalendarClock className="mt-0.5 size-5 shrink-0 text-brand-deep" aria-hidden="true" />
          <div className="flex flex-col gap-1">
            <Text size="subhead" weight="bold">Opens {fmtDate(p.startsAt, true)}</Text>
            <Text size="body" tone="muted">Your training team scheduled this practice. You can start it on that day{p.dueAt ? `, and it's due ${fmtDate(p.dueAt, true)}` : ""}.</Text>
          </div>
        </div>
      )}
      {!scheduled && p.state === "not_started" && c.settings.screening && locked.length > 0 && <PrereqLock courses={locked} />}
      {!scheduled && p.state === "not_started" && c.settings.screening && locked.length === 0 && c.origin !== "direct" && (
        <div className="squircle flex flex-col gap-4 rounded-card bg-ink p-5 text-white">
          <Text size="display" weight="extrabold" tone="inverse">Get certified</Text>
          <Text size="body-lg" tone="inverse" className="opacity-80">{c.items.some((i) => i.pool === "screening") ? "A short quiz and a 5-minute call first." : "A 5-minute call first."} Your score sets your baseline and skips what you already know.</Text>
          <div className="flex flex-wrap gap-2 text-caption">
            <span className="rounded-chip bg-white/10 px-2.5 py-1">Full practice {pr.fullMinutes} min</span>
            <span className="rounded-chip bg-white/10 px-2.5 py-1">{mods.length} lessons</span>
          </div>
          {/* v1-hidden: "Take the full training instead". Screening is required when it's on. */}
        </div>
      )}

      {c.origin === "direct" && <JustDone search={search} />}

      {step && p.state !== "not_started" && c.origin !== "direct" && (
        <Link href={step.href} className="squircle flex items-center gap-3 rounded-card bg-brand-deep p-5 text-white">
          <PlayCircle className="size-8 shrink-0" aria-hidden="true" />
          <div className="flex min-w-0 flex-1 flex-col"><Text size="caption" tone="inverse" className="opacity-75">Up next</Text><Text size="title" weight="bold" tone="inverse">{step.title}</Text></div>
        </Link>
      )}

      {/* v1-hidden: {p.state === "not_started" && c.allowExplore && <ExploreModules courseId={c.id} />} */}

      {p.mode === "practice" && p.state !== "certified" && c.origin !== "direct" && <PracticeOnlyNote />}
      {c.origin === "direct" && <DirectJourney c={c} p={p} />}
      {/* Direct trainings show the baseline on their level map instead. */}
      {c.origin !== "direct" && <BaselineCard c={c} p={p} />}

      {c.origin !== "direct" && pathDone(p, c) && c.settings.completion.assessment && ["learning", "remediation", "needs_coaching"].includes(p.state) && (
        <div className="squircle flex flex-col gap-2 rounded-card border border-hair bg-card p-5">
          <Text size="subhead" weight="bold">Final assessment</Text>
          <Text size="body" tone="muted">{c.settings.assessmentItems} questions{c.settings.assessmentCall ? " + a short call" : ""} · pass {c.settings.passOverall}% · {attemptsLeft} attempt{attemptsLeft === 1 ? "" : "s"} left</Text>
        </div>
      )}

      {c.origin !== "direct" && (p.state !== "not_started" || p.mode === "practice" || !c.settings.screening) ? <PracticeCalls c={c} p={p} /> : null}

      {p.state === "certified" && (
        <section className="flex flex-col gap-2">
          <button type="button" onClick={() => setShowOut(!showOut)} className="flex items-center gap-1.5 self-start text-body-lg font-semibold text-ink-2">
            <ChevronDown className={cn("size-4 transition-transform", showOut && "rotate-180")} aria-hidden="true" />Review any lesson ({mods.length})
          </button>
          {showOut && mods.map((m) => (
            <Link key={m.id} href={`/rep/course/${c.id}/learn?module=${m.id}&optional=1`} className="squircle flex items-center justify-between gap-3 rounded-panel border border-hair bg-card px-4 py-3">
              <Text size="body-lg" weight="semibold">{m.title}</Text><Text size="caption" tone="subtle">{span(c, m)}</Text>
            </Link>
          ))}
        </section>
      )}

      {/* Not started yet and no path: what's inside, so the page isn't just a title. */}
      {!p.path && p.state === "not_started" && c.origin !== "direct" && mods.length > 0 && (
        <section className="flex flex-col gap-2">
          <Text as="h2" size="title" weight="extrabold" tracking="tight">What&apos;s inside</Text>
          <ol className="flex flex-col divide-y divide-hair overflow-hidden rounded-card bg-card shadow-hair">
            {mods.map((m, i) => (
              <li key={m.id} className="flex items-center gap-3 px-4 py-3.5">
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-subtle text-caption font-extrabold text-ink-2">{i + 1}</span>
                <Text size="body-lg" weight="semibold" className="min-w-0 flex-1 leading-snug">{m.title}</Text>
                <Text size="caption" tone="subtle" className="shrink-0">{span(c, m)}</Text>
              </li>
            ))}
          </ol>
        </section>
      )}

      {p.path && p.state !== "certified" && c.origin !== "direct" && (
        <section className="flex flex-col gap-2">
          <div className="flex items-baseline justify-between">
            <Text as="h2" size="subhead" weight="bold">{p.path.kind === "full" ? "All lessons" : p.path.kind === "remediation" ? "Retake path" : "Your path"}</Text>
            <Text size="caption" tone="subtle">{pr.modulesDone} of {pr.modules} done · ~{pr.minutesLeft} min left</Text>
          </div>
          <ol className="flex flex-col gap-2">
            {pm.map((m, i) => {
              const done = m.blocks.every((b) => p.completedBlocks.includes(b.id));
              const reason = p.path!.reasons[m.id];
              return (
                <li key={m.id}>
                  <Link href={`/rep/course/${c.id}/learn?module=${m.id}`} className={cn("squircle flex items-center gap-3 rounded-panel border p-3.5", done ? "border-ok-line bg-ok-bg/60" : "border-hair bg-card")}>
                    <span className={cn("grid size-8 shrink-0 place-items-center rounded-full text-caption font-bold", done ? "bg-ok text-white" : "bg-black/[0.06] text-ink-2")}>{done ? <Check className="size-4" aria-hidden="true" /> : i + 1}</span>
                    <div className="flex min-w-0 flex-1 flex-col gap-1">
                      <Text size="body-lg" weight="semibold">{m.title}</Text>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Chip size="xs" tone={reason?.startsWith("Required") ? "warn" : reason?.startsWith("Coaching") ? "brand" : "default"} iconLeft={reason?.startsWith("Required") ? <Lock className="size-2.5" aria-hidden="true" /> : undefined}>{reason}</Chip>
                        <Text size="micro" tone="subtle">{span(c, m)}</Text>
                        {c.format !== "short" && <MediaSummary module={m} />}
                      </div>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ol>
          {out.length > 0 && (
            <div className="flex flex-col gap-2">
              <button type="button" onClick={() => setShowOut(!showOut)} className="flex items-center gap-1.5 self-start text-body font-semibold text-ink-2">
                <ChevronDown className={cn("size-4 transition-transform", showOut && "rotate-180")} aria-hidden="true" />{out.length} lessons you tested out of (optional)
              </button>
              {showOut && out.map((m) => (
                <Link key={m.id} href={`/rep/course/${c.id}/learn?module=${m.id}&optional=1`} className="squircle flex items-center gap-3 rounded-panel border border-dashed border-hair-2 bg-subtle p-3">
                  <CircleCheck className="size-5 text-ok" aria-hidden="true" />
                  <div className="flex flex-col"><Text size="body" weight="semibold" tone="muted">{m.title}</Text><Text size="micro" tone="subtle">{p.path!.reasons[m.id]}</Text></div>
                </Link>
              ))}
            </div>
          )}
        </section>
      )}

      {p.screening && c.origin !== "direct" && (
        <Link href={`/rep/course/${c.id}/results`} className="squircle flex items-center justify-between rounded-panel border border-hair bg-card px-4 py-3">
          <div className="flex flex-col"><Text size="body-lg" weight="semibold">My screening results</Text><Text size="caption" tone="subtle">{fmtDate(p.screening.at)}{view === "numeric" ? ` · ${p.screening.overall}% overall` : view === "band" ? ` · ${BAND_LABEL[bandOf(p.screening.overall)]}` : ""}</Text></div>
          <Text size="body" weight="semibold" tone="brand-deep">View</Text>
        </Link>
      )}
      {p.coachingNotes.length > 0 && p.state !== "needs_coaching" && (
        <section className="flex flex-col gap-2">
          <Text as="h2" size="subhead" weight="bold">Notes from your manager</Text>
          {p.coachingNotes.map((n, i) => <div key={i} className="squircle rounded-panel bg-subtle px-4 py-3"><Text size="body-lg">“{n.text}”</Text><Text size="caption" tone="subtle">{fmtDate(n.at)}</Text></div>)}
        </section>
      )}
      {/* v1-hidden: "N days until your due date"; the due date is in the header. */}
      {/* The one thing to do next, pinned where the tab bar would be. */}
      {/* Practices on the road have their button in the overview card; the pinned one is for the others. */}
      {!scheduled && !(c.origin === "direct" && (c.objectives?.length ?? 0) > 0) && !(p.state === "not_started" && c.settings.screening && locked.length > 0) && (
        p.state === "not_started" && c.settings.screening && !(c.origin === "direct" && p.mode === "practice")
          ? <BottomActions><Button size="lg" fullWidth onClick={() => { s.startCourse(p.id); router.push(`/rep/course/${c.id}/screening`); }}>Start with screening</Button></BottomActions>
          : p.state === "not_started" && step
            ? <BottomActions><Button size="lg" fullWidth onClick={() => { s.startCourse(p.id); router.push(step.href); }}>{p.mode === "practice" ? step.cta : `Start the practice · ${pr.fullMinutes} min`}</Button></BottomActions>
            : p.state === "certified"
              ? <BottomActions><Button size="lg" fullWidth variant="secondary" onClick={() => router.push("/rep/me")}><Award className="size-4" aria-hidden="true" />View certificate</Button></BottomActions>
              : step && <BottomActions><Button size="lg" fullWidth onClick={() => router.push(step.href)}><span className="truncate">{step.cta === "Continue" ? `Continue: ${step.title}` : step.cta}</span></Button></BottomActions>
      )}
    </div>
  );
}

function PrereqLock({ courses }: { courses: { id: string; title: string }[] }) {
  const s = useApp();
  const me = useMe();
  return (
    <div className="squircle flex flex-col gap-3 rounded-card border border-hair bg-card p-5">
      <div className="flex items-center gap-2.5"><span className="grid size-9 place-items-center rounded-full bg-subtle text-ink-2"><Lock className="size-4" aria-hidden="true" /></span>
        <Text size="title" weight="bold">Screening unlocks after your foundations</Text></div>
      <Text size="body" tone="muted">Finish these first.{/* v1-hidden: You can explore this course while you wait; anything you watch or read now counts later. */}</Text>
      <div className="flex flex-col gap-2">
        {courses.map((pc) => {
          const pp = s.progress.find((x) => x.userId === me.id && x.courseId === pc.id);
          const course = s.courses.find((x) => x.id === pc.id)!;
          const pr = pp ? pathProgress(pp, course) : null;
          return (
            <Link key={pc.id} href={`/rep/course/${pc.id}`} className="squircle flex items-center justify-between gap-3 rounded-panel bg-subtle px-4 py-3 hover:bg-tint">
              <span className="flex flex-col"><span className="text-body-lg font-semibold">{pc.title}</span><span className="text-caption text-ink-3">{pp && pr ? (pp.state === "not_started" ? "Not started" : `${pr.modules - pr.modulesDone} lesson${pr.modules - pr.modulesDone === 1 ? "" : "s"} left`) : "Not assigned yet"}</span></span>
              <span className="text-body font-semibold text-brand-deep">Continue</span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}

/** RL-2: every module, open in any order, not for credit. What you open now is ticked off later. */
/** v1-hidden: explore before starting. Exported so it stays compiled while nothing renders it. */
export function ExploreModules({ courseId }: { courseId: string }) {
  const s = useApp();
  const me = useMe();
  const c = s.courses.find((x) => x.id === courseId)!;
  const mods = modulesOf(c);
  const explored = s.explored[me.id] ?? [];
  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between"><Text as="h2" size="subhead" weight="bold">Explore the practice</Text><Text size="caption" tone="subtle">Not for credit</Text></div>
      <ol className="flex flex-col gap-2">
        {mods.map((m, i) => {
          const seen = m.blocks.filter((b) => explored.includes(b.id)).length;
          return (
            <li key={m.id}>
              <Link href={`/rep/course/${c.id}/learn?module=${m.id}&explore=1`} className="squircle flex items-center gap-3 rounded-panel border border-hair bg-card p-3.5 hover:bg-subtle">
                <span className={cn("grid size-8 shrink-0 place-items-center rounded-full text-caption font-bold", seen === m.blocks.length ? "bg-ok text-white" : "bg-black/[0.06] text-ink-2")}>{seen === m.blocks.length ? <Check className="size-4" aria-hidden="true" /> : i + 1}</span>
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <Text size="body-lg" weight="semibold">{m.title}</Text>
                  <div className="flex flex-wrap items-center gap-2"><Text size="micro" tone="subtle">{span(c, m)}{seen ? ` · ${seen}/${m.blocks.length} seen` : ""}</Text>{c.format !== "short" && <MediaSummary module={m} />}</div>
                </div>
              </Link>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** A Library course the rep hasn't started: browse it, or get certified on it. */
function CourseExplore({ courseId }: { courseId: string }) {
  const s = useApp();
  const me = useMe();
  const router = useRouter();
  const c = s.courses.find((x) => x.id === courseId)!;
  if (!libraryCourses(s, me).some((x) => x.id === c.id)) return <div className="p-4"><EmptyState title="This practice isn't in your Library" body="It's assigned only, or it's for another team." /></div>;
  const mods = modulesOf(c);
  const locked = unmetPrereqs(s, me.id, c);
  // v1-hidden (version line): const lv = c.versions.find((v) => v.state === "published");
  return (
    <div className="flex flex-1 flex-col gap-5 px-4 pt-4">
      <div className="flex flex-col gap-1.5">
        <Text as="h1" size="hero" weight="extrabold" tracking="tight" className="leading-tight">{c.title}</Text>
        {(c.tags?.length ?? 0) > 0 && <span className="flex flex-wrap gap-1.5" aria-label="Tags">{c.tags!.map((t) => <Chip key={t} size="sm">{t}</Chip>)}</span>}
        <Text size="body" tone="subtle">Optional · {mods.length} lesson{mods.length === 1 ? "" : "s"} · {mods.reduce((a, m) => a + m.minutes, 0)} min</Text>
        <Text size="body-lg" tone="muted" className="leading-relaxed">{c.objective}</Text>
      </div>
      {c.settings.screening && locked.length > 0 ? <PrereqLock courses={locked} /> : (
        <div className="squircle flex flex-col gap-3 rounded-card bg-ink p-5 text-white">
          <Text size="title" weight="bold" tone="inverse">Take this practice</Text>
          <Text size="body" tone="inverse" className="opacity-80">{c.settings.screening ? "A short screening first, then only the lessons you need. Finish it to get a certificate." : "Nobody assigned it, so there's no due date. Finish it to get a certificate."}</Text>
        </div>
      )}
      <section className="flex flex-col gap-2">
        <Text as="h2" size="subhead" weight="bold">What&apos;s inside</Text>
        {mods.map((m, i) => (
          <div key={m.id} className="squircle flex items-center gap-3 rounded-panel border border-hair bg-card px-4 py-3">
            <span className="grid size-7 shrink-0 place-items-center rounded-full bg-subtle text-micro font-bold text-ink-3">{i + 1}</span>
            <span className="flex min-w-0 flex-1 flex-col"><Text size="body-lg" weight="semibold">{m.title}</Text><Text size="caption" tone="subtle">{m.summary}</Text></span>
            <Text size="caption" tone="subtle" tabular className="shrink-0">{span(c, m)}</Text>
          </div>
        ))}
      </section>
      {/* v1-hidden: {c.allowExplore && <ExploreModules courseId={c.id} />} */}
      {!(c.settings.screening && locked.length > 0) && (
        <BottomActions><Button size="lg" fullWidth onClick={() => { s.selfEnroll(c.id, me.id); router.push(`/rep/course/${c.id}`); }}>Start the practice</Button></BottomActions>
      )}
    </div>
  );
}

export function Confetti() {
  const colors = ["var(--color-brand)", "var(--color-brand-2)", "var(--color-ok)", "var(--color-lime)", "var(--color-ink)"];
  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 z-10 h-0" aria-hidden="true">
      {Array.from({ length: 36 }, (_, i) => (
        <span key={i} className="confetti-piece" style={{
          left: `${(i * 37) % 100}%`, background: colors[i % colors.length], animationDelay: `${(i % 9) * 60}ms`,
          ["--confetti-drift" as string]: `${((i * 53) % 120) - 60}px`, ["--confetti-spin" as string]: `${(i * 97) % 720}deg`,
        }} />
      ))}
    </div>
  );
}

/**
 * The Library: trainings open to you that aren't on your list, for your team or for everyone. Courses only,
 * filtered by what they're about (a product, or company-wide). The materials browser (playlists, short videos,
 * reading room) is v1-hidden: see features/library/rep-library.tsx.
 */
export function LibrarySection() {
  const me = useMe();
  const s = useApp();
  const [topic, setTopic] = useState("all");
  const mine = s.progress.filter((p) => p.userId === me.id);
  const team = DIVISIONS.find((d) => d.id === me.divisionId)?.name ?? "your team";
  const onList = new Set(mine.filter((p) => p.assignType !== "self").map((p) => p.courseId));
  const library = libraryCourses(s, me).filter((c) => !onList.has(c.id))
    .map((c) => ({ c, everyone: c.visibility === "everyone", topic: product(c.productId)?.brand ?? "Company", p: mine.find((p) => p.courseId === c.id) }));
  const topics = [...new Set(library.map((x) => x.topic))].sort((a, b) => Number(a === "Company") - Number(b === "Company") || a.localeCompare(b));
  const shown = library.filter((x) => topic === "all" || x.topic === topic);
  /* Nothing open to take beyond what's assigned: no Library section at all. */
  if (!library.length) return null;

  return (
    <section id="library" aria-labelledby="library-h" className="flex scroll-mt-4 flex-col gap-3 border-t border-hair pt-6">
      <div className="flex items-center gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-full bg-ink text-white"><LibraryIcon className="size-5" aria-hidden="true" /></span>
        <div className="flex min-w-0 flex-col">
          <Text as="h2" id="library-h" size="title" weight="extrabold" tracking="tight">Library</Text>
          <Text size="caption" tone="subtle">Optional practices open to you. Take any of them whenever you like.</Text>
        </div>
      </div>
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" role="group" aria-label="Filter by topic">
        <Chip size="lg" selected={topic === "all"} onClick={() => setTopic("all")}>All · {library.length}</Chip>
        {topics.length > 1 && topics.map((k) => (
          <Chip key={k} size="lg" selected={topic === k} onClick={() => setTopic(k)}>{k} · {library.filter((x) => x.topic === k).length}</Chip>
        ))}
      </div>
      {shown.length === 0 && <EmptyState title="Nothing here yet" body="Your training team adds practices over time." />}
      <div className="flex flex-col gap-3">
        {shown.map(({ c, everyone, topic: about, p }, i) => {
          const mods = modulesOf(c);
          const pr = p && pathProgress(p, c);
          const tile = ["bg-sage", "bg-peach", "bg-lilac", "bg-sun"][i % 4];
          return (
            <Link key={c.id} href={`/rep/course/${c.id}`} className="flex items-center gap-3.5 rounded-card bg-card p-3.5 shadow-hair transition-transform active:scale-[0.99]">
              {p && pr ? <Ring value={pr.overall} size={52} stroke={5} label={`${pr.overall}%`}><Text size="caption" weight="extrabold">{pr.overall}%</Text></Ring>
                : <span className={cn("grid size-[52px] shrink-0 place-items-center rounded-[16px] text-white", tile)}><BookOpen className="size-6" aria-hidden="true" /></span>}
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <Text size="body-lg" weight="bold" className="leading-snug">{c.title}</Text>
                <span className="flex flex-wrap items-center gap-1.5">
                  <span className={cn("rounded-full px-2.5 py-0.5 text-micro font-bold", about === "Company" ? "bg-subtle text-ink-2" : "bg-tint text-brand-deep")}>{about}</span>
                  {p && <span className="rounded-full bg-sage-bg px-2.5 py-0.5 text-micro font-bold text-ok">In progress</span>}
                  <Text size="caption" tone="subtle">{c.format === "short" ? `${mods.reduce((a, m) => a + moduleCards(m).length, 0)} cards` : `${mods.reduce((a, m) => a + m.minutes, 0)} min`} · {mods.length} lesson{mods.length === 1 ? "" : "s"} · {everyone ? "for everyone" : `for ${team}`}</Text>
                </span>
              </div>
              <ChevronRight className="size-4 shrink-0 text-ink-4" aria-hidden="true" />
            </Link>
          );
        })}
      </div>
    </section>
  );
}
