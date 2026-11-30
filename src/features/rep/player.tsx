"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { X, ArrowRight, ChevronLeft, ChevronRight, Trophy, Check, RotateCcw, BookOpenCheck, Clock, Lock, ListChecks } from "lucide-react";
import { AgentIcon } from "@/components/ui/logo-mark";
import { cn } from "@/lib/cn";
import { useApp } from "@/store/app-store";
import { useMe } from "@/store/selectors";
import { competency } from "@/data/org";
import type { Block, Course, Module } from "@/data/types";
import { Text } from "@/components/ui/text";
import { Button } from "@/components/ui/button";
import { usePager } from "@/features/media/pager";
import { FORMAT_LABEL } from "@/features/trainer/source-preview";
import { BottomBar } from "@/features/shell/screen-chrome";
import { Ring, EmptyState } from "@/components/patterns/academy";
import { BlockView, BLOCK_META } from "@/features/shared/block-view";
import { modulesOf, pathModules, pathDone, pathProgress, nextBlock } from "./use-rep";
import { useCopilot } from "@/features/copilot/copilot-store";

/** With no pass mark set on the course, a module check needs 70%. */
const DEFAULT_CHECK_PASS = 70;

type Screen = { kind: "intro" } | { kind: "step"; i: number } | { kind: "check"; q: number } | { kind: "result" } | { kind: "done" };

/**
 * A module, start to finish: an overview, the material one piece at a time (read, watch, walk, listen),
 * then a module check. Pass it to finish the module; miss it and you're pointed back to what to re-read.
 */
export function BlockPlayer() {
  const { id } = useParams<{ id: string }>();
  const search = useSearchParams();
  const router = useRouter();
  const me = useMe();
  const s = useApp();
  const p = s.progress.find((x) => x.userId === me.id && x.courseId === id);
  const c = s.courses.find((x) => x.id === id);
  const optional = search.get("optional") === "1";
  /* Explore: open anything, not for credit. Also the mode for Library courses the rep hasn't started. */
  const explore = search.get("explore") === "1" || !p || (p.state === "not_started" && !!c?.settings.screening);
  /* Held once the rep earns credit here, so finishing the module doesn't jump to the next one underneath them. */
  const [pinned, setPinned] = useState<string>();
  const moduleId = pinned ?? search.get("module") ?? (p && c ? nextBlock(p, c)?.module.id : undefined);
  const mod = useMemo(() => (c ? modulesOf(c).find((m) => m.id === moduleId) ?? (p ? pathModules(p, c)[0] : undefined) : undefined), [c, p, moduleId]);

  const material = mod?.blocks.filter((b) => b.type !== "check") ?? [];
  const checks = mod?.blocks.filter((b) => b.type === "check") ?? [];
  const done = (bid: string) => !!p?.completedBlocks.includes(bid) || (explore && (s.explored[me.id] ?? []).includes(bid));
  const started = [...material, ...checks].some((b) => done(b.id));
  const resumeAt = material.findIndex((b) => !done(b.id));

  /* Tapping a material opens it straight away: where the rep left off, or the first one. A lesson with only a check opens on the check. */
  const [screen, setScreen] = useState<Screen>(() => (material.length ? { kind: "step", i: Math.max(0, resumeAt) } : checks.length ? { kind: "check", q: 0 } : { kind: "intro" }));
  const [mediaDone, setMediaDone] = useState<Record<string, boolean>>({});
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [retakes, setRetakes] = useState(0);

  if (!c || !mod) return <div className="p-4"><EmptyState title="Nothing to learn here" /></div>;
  const path = explore || !p ? modulesOf(c) : pathModules(p, c);
  const pos = path.findIndex((m) => m.id === mod.id);
  const nextModule = path[pos + 1];
  const passMark = c.settings.completion.checks || DEFAULT_CHECK_PASS;
  const steps = material.length + (checks.length ? 1 : 0);
  const stepNo = screen.kind === "step" ? screen.i : screen.kind === "intro" ? -1 : material.length;

  function credit(b: Block) {
    if (!c || !mod) return;
    setPinned(mod.id);
    if (explore) {
      s.markExplored(me.id, b.id);
      /* Already learning for credit and this module is in the path: it counts straight away. */
      if (p && p.state !== "not_started" && p.path?.moduleIds.includes(mod.id)) s.completeBlock(p.id, b.id, b.minutes);
    } else if (p) {
      if (p.state === "not_started") s.startCourse(p.id);
      s.completeBlock(p.id, b.id, b.minutes);
    }
  }
  function next(i: number) {
    credit(material[i]);
    s.touchStreak(me.id);
    if (i < material.length - 1) setScreen({ kind: "step", i: i + 1 });
    else if (checks.length) { setAnswers({}); setScreen({ kind: "check", q: 0 }); }
    else { earnModule(); setScreen({ kind: "done" }); }
  }
  /* Points count once per module, and only when learning for credit. */
  function earnModule(checkScore?: number) {
    if (!p || explore || !c || !mod) return;
    s.earn(me.id, "module", `Finished ${c.title} · ${mod.title}`, { key: `mod-${p.id}-${mod.id}` });
    if (checkScore !== undefined) s.earn(me.id, "check", retakes ? "Passed the quick check" : "Passed the quick check, first try", { points: retakes ? 10 : 15, key: `chk-${p.id}-${mod.id}` });
  }
  function goModule(m: Module) {
    setScreen(m.blocks.some((b) => b.type !== "check") ? { kind: "step", i: 0 } : { kind: "check", q: 0 });
    setPinned(undefined);
    router.replace(`/rep/course/${c!.id}/learn?module=${m.id}${explore ? "&explore=1" : ""}`);
  }

  const header = (
    <div className="sticky top-0 z-20 flex flex-col gap-2.5 border-b border-hair bg-canvas/90 px-4 pb-3 pt-3 backdrop-blur-xl">
      <div className="flex items-center gap-3">
        <Link href={`/rep/course/${c.id}`} aria-label="Save and exit" className="focus-ring grid size-11 shrink-0 place-items-center rounded-full border border-hair-3 bg-card/60 transition-colors hover:bg-card"><X className="size-5" /></Link>
        <div className="flex min-w-0 flex-1 flex-col">
          <Text size="micro" weight="bold" tone="subtle" uppercase tracking="wider">{explore ? "Exploring · " : ""}Lesson {pos + 1} of {path.length}</Text>
          <Text size="body-lg" weight="bold" truncate>{mod.title}</Text>
        </div>
        <button type="button" aria-label="Ask SwishX AI Agent about this lesson" onClick={() => useCopilot.getState().setOpen(true)} className="grid size-11 shrink-0 place-items-center rounded-full bg-tint text-brand-deep transition-transform hover:scale-105"><AgentIcon className="size-4.5" aria-hidden="true" /></button>
      </div>
      {/* One segment per step: done, current, still to come. */}
      <div className="flex gap-1" aria-label={`Step ${Math.max(0, stepNo) + 1} of ${steps}`}>
        {Array.from({ length: steps }, (_, k) => {
          const b = k < material.length ? material[k] : undefined;
          const isDone = b ? done(b.id) : checks.every((x) => done(x.id));
          return <span key={k} className={cn("h-1.5 flex-1 rounded-full transition-colors", k === stepNo ? "bg-brand" : isDone ? "bg-brand/40" : "bg-black/[0.08]")} />;
        })}
      </div>
    </div>
  );

  /* ── Overview ── v1-hidden: materials open directly now; this only shows for a lesson with nothing in it. */
  if (screen.kind === "intro") {
    const minutes = mod.blocks.reduce((a, b) => a + b.minutes, 0);
    const allMaterialDone = resumeAt === -1;
    return (
      <div className="flex min-h-full flex-1 flex-col">
        {header}
        <div className="rise-in flex flex-1 flex-col gap-5 px-5 py-6">
          <div className="squircle relative overflow-hidden rounded-card bg-ink p-5 text-white">
            <div className="pointer-events-none absolute inset-0 opacity-60" style={{ background: "radial-gradient(circle at 90% 0%, var(--color-brand) 0, transparent 55%), radial-gradient(circle at 0% 100%, var(--color-brand-2) 0, transparent 50%)" }} />
            <div className="relative flex flex-col gap-2">
              <span className="flex items-center gap-2 text-caption font-bold text-white/70">
                <Clock className="size-3.5" aria-hidden="true" />~{minutes} min · {competency(mod.competency)?.name}{mod.required && <><Lock className="ml-1 size-3" aria-hidden="true" />Required</>}
              </span>
              <Text as="h1" size="display-lg" weight="extrabold" tone="inverse" tracking="tight" className="leading-tight">{mod.title}</Text>
              <Text size="body-lg" tone="inverse" className="opacity-80">{mod.summary}</Text>
            </div>
          </div>

          <section className="flex flex-col gap-2">
            <Text size="caption" weight="bold" tone="subtle" uppercase tracking="wider">In this lesson</Text>
            <ol className="flex flex-col overflow-hidden rounded-panel border border-hair bg-card">
              {material.map((b, k) => {
                const Meta = BLOCK_META[b.type];
                const isDone = done(b.id);
                return (
                  <li key={b.id} className="flex items-center gap-3 border-b border-hair px-3.5 py-3 last:border-0">
                    <span className={cn("grid size-9 shrink-0 place-items-center rounded-control", isDone ? "bg-ok-bg text-ok" : "bg-subtle text-ink-2")}>
                      {isDone ? <Check className="size-4" aria-hidden="true" /> : <Meta.icon className="size-4" aria-hidden="true" />}
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate text-body font-semibold text-ink">{b.title}</span>
                      <span className="text-caption text-ink-3">{stepHint(b)} · {b.minutes} min</span>
                    </span>
                    <span className="text-caption font-semibold tabular-nums text-ink-4">{k + 1}</span>
                  </li>
                );
              })}
              {checks.length > 0 && (
                <li className="flex items-center gap-3 bg-tint/60 px-3.5 py-3">
                  <span className={cn("grid size-9 shrink-0 place-items-center rounded-control", checks.every((x) => done(x.id)) ? "bg-ok-bg text-ok" : "bg-brand text-white")}><ListChecks className="size-4" aria-hidden="true" /></span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="text-body font-semibold text-ink">Lesson check</span>
                    <span className="text-caption text-ink-3">{checks.length} question{checks.length === 1 ? "" : "s"} · get {passMark}% to finish the lesson</span>
                  </span>
                </li>
              )}
            </ol>
          </section>
        </div>
        <Footer>
          <Button size="lg" className="flex-1" onClick={() => setScreen(allMaterialDone && checks.length ? { kind: "check", q: 0 } : { kind: "step", i: started && resumeAt > 0 ? resumeAt : 0 })}>
            {!started ? "Start lesson" : allMaterialDone ? (checks.length ? "Take the lesson check" : "Review the lesson") : "Continue where you left off"}<ArrowRight className="size-4" aria-hidden="true" />
          </Button>
        </Footer>
      </div>
    );
  }

  /* ── One piece of material ── */
  if (screen.kind === "step") {
    const block = material[screen.i];
    const Meta = BLOCK_META[block.type];
    /* Video 90% watched with every chapter question answered, every assigned page read, every deck page walked. Audio is never gated. */
    /* The team's own files are held the same way: a video or audio file 90% played, a PDF or deck every page turned. */
    const gated = !explore && !optional && ["video", "document", "visualaid", "file"].includes(block.type) && !mediaDone[block.id] && !done(block.id);
    const fileKind = block.type === "file" ? block.file?.format : undefined;
    const gateLabel = block.type === "video" ? (block.video?.chapters.some((ch) => ch.check) ? "Watch it and answer the questions" : "Watch 90% to continue")
      : fileKind === "video" ? "Watch 90% to continue" : fileKind === "audio" ? "Listen to 90% to continue" : fileKind === "image" ? "Open the image to continue"
      : block.type === "document" ? "Read every page to continue" : "Walk every page to continue";
    const last = screen.i === material.length - 1;
    return (
      <div className="flex min-h-full flex-1 flex-col">
        {header}
        <div key={block.id} className="rise-in flex min-w-0 flex-1 flex-col gap-4 px-5 py-6">
          {/* The header already names the lesson: a one-block lesson doesn't repeat it as a heading. */}
          <span className="flex items-center gap-1.5 text-caption font-bold text-brand-deep"><Meta.icon className="size-3.5" aria-hidden="true" />{block.type === "file" && block.file ? FORMAT_LABEL[block.file.format] : Meta.label} · {block.minutes} min{countOf(block) ? ` · ${countOf(block)}` : ""}</span>
          {block.title !== mod.title && <Text as="h1" size="display-lg" weight="extrabold" tracking="tight" className="leading-tight">{block.title}</Text>}
          <BlockView block={block} sourceIds={c.sourceIds} interactive size="lg" siblings={mod.blocks}
            onComplete={() => setMediaDone((d) => (d[block.id] ? d : { ...d, [block.id]: true }))} />
        </div>
        <Footer>
          <StepNav gated={gated} gateLabel={gateLabel} continueLabel={!last ? "Continue" : checks.length ? "Go to the lesson check" : "Finish lesson"}
            onBack={() => (screen.i > 0 ? setScreen({ kind: "step", i: screen.i - 1 }) : router.push(`/rep/course/${c.id}`))} onContinue={() => next(screen.i)} />
        </Footer>
      </div>
    );
  }

  /* ── Module check: one question at a time, answer shown straight away ── */
  if (screen.kind === "check") {
    const b = checks[screen.q];
    const ch = b.check!;
    const picked = answers[b.id];
    const answered = picked !== undefined;
    const right = picked === ch.answer;
    return (
      <div className="flex min-h-full flex-1 flex-col">
        {header}
        <div key={b.id} className="rise-in flex min-w-0 flex-1 flex-col gap-4 px-5 py-6">
          <span className="flex items-center gap-1.5 text-caption font-bold text-brand-deep"><ListChecks className="size-3.5" aria-hidden="true" />Lesson check · {screen.q + 1} of {checks.length}</span>
          <Text as="h1" size="display" weight="extrabold" tracking="tight" className="leading-snug">{ch.question}</Text>
          <div className="flex flex-col gap-2.5">
            {ch.options.map((o, i) => {
              const state = !answered ? "idle" : i === ch.answer ? "right" : picked === i ? "wrong" : "idle";
              return (
                <button key={i} type="button" disabled={answered} onClick={() => setAnswers({ ...answers, [b.id]: i })}
                  className={cn("squircle flex min-h-[56px] items-center gap-3 rounded-control border px-4 py-3 text-left text-subhead transition-all",
                    state === "idle" && "border-hair-2 bg-card", state === "idle" && !answered && "hover:border-brand hover:bg-tint active:scale-[0.99]",
                    state === "idle" && answered && "opacity-50",
                    state === "right" && "border-ok bg-ok-bg font-semibold text-ok", state === "wrong" && "border-danger bg-danger-bg text-danger")}>
                  <span className={cn("grid size-7 shrink-0 place-items-center rounded-full border text-caption font-bold", state === "idle" ? "border-hair-2 text-ink-3" : "border-current")}>{String.fromCharCode(65 + i)}</span>
                  <span className="flex-1">{o}</span>
                  {state === "right" && <Check className="size-5" aria-hidden="true" />}
                  {state === "wrong" && <X className="size-5" aria-hidden="true" />}
                </button>
              );
            })}
          </div>
          {answered && (
            <div className={cn("rise-in squircle rounded-panel px-4 py-3", right ? "bg-ok-bg" : "bg-warn-bg")}>
              <Text size="body-lg" tone="muted"><strong className={right ? "text-ok" : "text-warn"}>{right ? "Correct. " : "Not quite. "}</strong>{ch.rationale}</Text>
            </div>
          )}
        </div>
        <Footer>
          <Button size="lg" className="flex-1" disabled={!answered} onClick={() => setScreen(screen.q < checks.length - 1 ? { kind: "check", q: screen.q + 1 } : { kind: "result" })}>
            {!answered ? "Pick an answer" : screen.q < checks.length - 1 ? "Next question" : "See your result"}<ArrowRight className="size-4" aria-hidden="true" />
          </Button>
        </Footer>
      </div>
    );
  }

  /* ── Result: pass to finish, or re-read and retake ── */
  if (screen.kind === "result") {
    const correct = checks.filter((b) => answers[b.id] === b.check!.answer);
    const score = Math.round((correct.length / checks.length) * 100);
    const passed = score >= passMark || explore;
    const missed = checks.filter((b) => !correct.includes(b));
    return (
      <div className="flex min-h-full flex-1 flex-col">
        {header}
        <div className="rise-in flex flex-1 flex-col items-center gap-4 px-5 py-8 text-center">
          <Ring value={score} size={112} stroke={10} tone={passed ? "ok" : "brand"} label={`Lesson check ${score}%`}>
            <Text size="hero" weight="extrabold" tabular>{correct.length}/{checks.length}</Text>
          </Ring>
          <Text as="h1" size="hero" weight="extrabold" tracking="tight">{passed ? "You passed" : "Not yet"}</Text>
          <Text size="subhead" tone="muted">{passed ? `${score}% on the lesson check.` : `${score}% · you need ${passMark}%. Re-read what you missed, then retake it.`}</Text>
          {missed.length > 0 && (
            <div className="flex w-full flex-col gap-2 text-left">
              <Text size="caption" weight="bold" tone="subtle" uppercase tracking="wider">Worth another look</Text>
              {missed.map((b) => {
                const k = revisitFor(b, material);
                return (
                  <button key={b.id} type="button" onClick={() => setScreen({ kind: "step", i: k })}
                    className="squircle flex items-center gap-3 rounded-panel border border-hair bg-card px-4 py-3 text-left transition-colors hover:bg-subtle">
                    <BookOpenCheck className="size-5 shrink-0 text-brand" aria-hidden="true" />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="text-body font-semibold text-ink">{material[k]?.title}</span>
                      <span className="truncate text-caption text-ink-3">For: {b.check!.question}</span>
                    </span>
                    <ArrowRight className="size-4 shrink-0 text-ink-4" aria-hidden="true" />
                  </button>
                );
              })}
            </div>
          )}
        </div>
        <Footer>
          {passed ? (
            <Button size="lg" className="flex-1" onClick={() => { checks.forEach(credit); s.touchStreak(me.id); earnModule(score); setScreen({ kind: "done" }); }}>Finish lesson<ArrowRight className="size-4" aria-hidden="true" /></Button>
          ) : (
            <>
              <Button size="lg" variant="secondary" onClick={() => setScreen({ kind: "step", i: 0 })}>Review</Button>
              <Button size="lg" className="flex-1" onClick={() => { setAnswers({}); setRetakes(retakes + 1); setScreen({ kind: "check", q: 0 }); }}><RotateCcw className="size-4" aria-hidden="true" />Retake the check</Button>
            </>
          )}
        </Footer>
      </div>
    );
  }

  /* ── Module finished ── */
  return <ModuleDone c={c} mod={mod} explore={explore} optional={optional} nextModule={nextModule} onNext={goModule} earned={!p || explore ? 0 : 20 + (checks.length ? (retakes ? 10 : 15) : 0)} />;
}

/**
 * The footer of a material step. For a paged reader (PDF, deck, slides) it hosts the reader's own page
 * controls: the main button turns the page ("Next page · 3 of 11") until every page has been read, then
 * becomes Continue; ‹ goes back a page. Anything else: Back and Continue, Continue held until it's done.
 */
function StepNav({ gated, gateLabel, continueLabel, onBack, onContinue }: { gated: boolean; gateLabel: string; continueLabel: string; onBack: () => void; onContinue: () => void }) {
  const host = usePager((x) => x.host);
  useEffect(() => host(), [host]);
  const pager = usePager((x) => x.pager);
  const reading = !!pager && (gated || pager.page < pager.total - 1);
  return (
    <>
      {pager && pager.page > 0
        ? <Button size="lg" variant="secondary" aria-label={`Previous ${pager.unit}`} onClick={pager.prev}><ChevronLeft className="size-5" aria-hidden="true" /></Button>
        : <Button size="lg" variant="secondary" onClick={onBack}>Back</Button>}
      {reading ? (
        <Button size="lg" className="min-w-0 flex-1" onClick={pager!.next}>
          <span className="truncate">Next {pager!.unit}</span><span className="shrink-0 font-semibold tabular-nums opacity-70">{pager!.page + 1} / {pager!.total}</span><ChevronRight className="size-4 shrink-0" aria-hidden="true" />
        </Button>
      ) : (
        <Button size="lg" className="min-w-0 flex-1" disabled={gated} onClick={onContinue}><span className="truncate">{gated ? gateLabel : continueLabel}</span></Button>
      )}
    </>
  );
}

function Footer({ children }: { children: React.ReactNode }) {
  return <div className="sticky bottom-0 z-20 flex gap-2 border-t border-hair bg-canvas/90 px-4 pb-[max(env(safe-area-inset-bottom),26px)] pt-3 backdrop-blur-xl">{children}</div>;
}

/** What the rep does with this piece of material. */
/** How much there is to get through, in one short phrase (the label already says read / watch / walk). */
function countOf(b: Block) {
  if (b.type === "document") return `${b.document?.pages.length} pages`;
  if (b.type === "visualaid") return `${b.visualaid?.pages.length} pages`;
  if (b.type === "flashcards") return `${b.cards?.length} cards`;
  if (b.type === "video") { const n = b.video?.chapters.filter((ch) => ch.check).length ?? 0; return n ? `${n} question${n === 1 ? "" : "s"}` : ""; }
  return "";
}

function stepHint(b: Block) {
  if (b.type === "video") {
    const n = b.video?.chapters.filter((ch) => ch.check).length ?? 0;
    return `${b.video?.origin === "youtube" ? "Watch on YouTube" : "Watch"}${n ? ` · ${n} question${n === 1 ? "" : "s"} along the way` : ""}`;
  }
  if (b.type === "document") return `Read ${b.document?.pages.length} page${b.document?.pages.length === 1 ? "" : "s"}`;
  if (b.type === "visualaid") return `Walk ${b.visualaid?.pages.length} page${b.visualaid?.pages.length === 1 ? "" : "s"} of the deck`;
  if (b.type === "audio") return "Listen";
  if (b.type === "graphic") return "At a glance";
  if (b.type === "flashcards") return `${b.cards?.length} cards to flip`;
  if (b.type === "scenario") return "Rehearse the call";
  return "Read";
}

/** The material a missed question came from: the nearest earlier block that teaches its topic. */
function revisitFor(check: Block, material: Block[]) {
  const comps = check.competencies;
  const k = material.findLastIndex((b) => b.competencies.some((x) => comps.includes(x)) && b.type !== "scenario");
  return Math.max(0, k);
}

export function ModuleDone({ c, mod, explore, optional, nextModule, onNext, earned }: { c: Course; mod: Module; explore: boolean; optional: boolean; nextModule?: Module; onNext: (m: Module) => void; earned: number }) {
  const router = useRouter();
  const me = useMe();
  const p = useApp((s) => s.progress.find((x) => x.userId === me.id && x.courseId === c.id));
  const allDone = p && !explore ? pathDone(p, c) : false;
  const linear = !c.settings.completion.assessment;
  return (
    <div className="flex min-h-full flex-1 flex-col items-center gap-5 px-6 pt-16 text-center">
      <div className={cn("success-pop grid size-20 place-items-center rounded-full text-white", explore ? "bg-ink" : "bg-brand shadow-brand-lift")}><Trophy className="size-9" aria-hidden="true" /></div>
      <Text as="h1" size="hero" weight="extrabold" tracking="tight">{explore ? "Lesson explored" : allDone ? "Path complete" : "Lesson done"}</Text>
      <Text size="subhead" tone="muted">{mod.title}{explore ? " · not for credit. It's ticked off if you get certified later." : optional ? " · optional review" : ""}</Text>
      {earned > 0 && <Link href="/rep/leaderboard" className="rounded-full bg-tint px-3 py-1 text-body font-bold text-brand-deep hover:underline">+{earned} points this month</Link>}
      {/* Where this leaves you in the training. */}
      {p && !explore && (() => { const pr = pathProgress(p, c); return pr.modules > 0 && (
        <div className="mt-2 flex w-full max-w-[280px] flex-col gap-1.5">
          <div className="flex gap-1">{Array.from({ length: pr.modules }, (_, k) => <span key={k} className={cn("h-2 flex-1 rounded-full", k < pr.modulesDone ? "bg-sage" : "bg-subtle")} />)}</div>
          <Text size="caption" weight="semibold" tone="subtle">{pr.modulesDone} of {pr.modules} lessons done</Text>
        </div>
      ); })()}
      <BottomBar inset={6} className="self-stretch">
        {allDone && c.origin === "direct" && c.scenarioIds.length ? (
          /* A training built from the team's material ends in its calls, objective by objective, on the training page. */
          <Button size="lg" fullWidth onClick={() => router.push(`/rep/course/${c.id}`)}><AgentIcon className="size-4" aria-hidden="true" />On to the calls</Button>
        ) : allDone ? (
          linear
            ? <Button size="lg" fullWidth onClick={() => router.push(`/rep/course/${c.id}/attest`)}>Get your certificate<ArrowRight className="size-4" aria-hidden="true" /></Button>
            : <Button size="lg" fullWidth onClick={() => router.push(`/rep/course/${c.id}/assessment`)}><AgentIcon className="size-4" aria-hidden="true" />{p?.state === "needs_coaching" ? "Resubmit your roleplay" : "Take the final assessment"}</Button>
        ) : nextModule && !optional ? (
          <Button size="lg" fullWidth onClick={() => onNext(nextModule)}><span className="truncate">Next: {nextModule.title}</span><ArrowRight className="size-4 shrink-0" aria-hidden="true" /></Button>
        ) : null}
        <Button size="lg" fullWidth variant="ghost" onClick={() => router.push(`/rep/course/${c.id}`)}>Back to the practice</Button>
      </BottomBar>
    </div>
  );
}
