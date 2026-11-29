"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Award, BookOpen, Briefcase, Check, ChevronDown, ChevronRight, Clock, Flame, Mic, Phone, Stethoscope, Syringe, Trophy, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { useApp, nowIso } from "@/store/app-store";
import { fmtDate, isOverdue } from "@/store/selectors";
import type { Course, Progress } from "@/data/types";
import { materialOptional } from "@/lib/direct-material";
import { scoreWord, noScore, type ScoreView } from "@/lib/scoring";
import { useRepView } from "@/components/patterns/score";
import { Sheet } from "@/components/ui/sheet";
import { AgentIcon } from "@/components/ui/logo-mark";
import { useCopilot } from "@/features/copilot/copilot-store";
import { callPlan, coverageOf } from "./situations";
import { nextStepFor, pathDone, pathModules, pathProgress } from "./use-rep";

/*
 * Home as a training path. Every step of a training is a coin on a road: the screening call, the
 * team's material when it's mandatory, one coin per objective, then the certificate. Objectives aren't
 * gated on each other: after screening they're all open, numbered, and the path marks the one to do
 * next. The coin's colour says where it stands; scores show the way the org's scoring mode allows.
 */

export type NodeLook = "done" | "now" | "final" | "open" | "wait" | "out" | "cert" | "certDone";
export interface PathNode { key: string; kind: "screen" | "files" | "ob" | "cert"; look: NodeLook; n?: number; eyebrow: string; title: string; sub: string; subTone?: string; href: string; covered?: number; total?: number; star?: boolean }

const W = 358;
const XS = [80, 278, 88, 270];
const STEP = 150;
const TOP0 = 74;

/** What every training's steps are read against: the scoring view, the practice log, presenter mode. */
interface NodeCtx { view: ScoreView; practice: Parameters<typeof coverageOf>[3]; presenter: boolean }
function useNodeCtx(): NodeCtx {
  return { view: useRepView(), practice: useApp((s) => s.practice), presenter: useApp((s) => s.presenter) };
}

/** The steps of one training, where each stands, and which one to do next. */
function buildNodes(c: Course, p: Progress, { view, practice, presenter }: NodeCtx) {
  const pathable = c.origin === "direct" && (c.objectives?.length ?? 0) > 0;
  const base = `/rep/course/${c.id}`;
  const screens = c.settings.screening && p.mode !== "practice";
  const screened = !!p.screening;
  const files = !pathable || materialOptional(c, p) ? [] : pathModules(p, c);
  const filesDone = pathDone(p, c);
  const plan = pathable ? callPlan(c, p, presenter) : null;
  /* Optional material isn't a step on the road: it's a side quest off it, there when the rep wants it. */
  const extra = pathable && materialOptional(c, p) ? pathModules(p, c) : [];
  const xp = extra.length ? pathProgress(p, c) : null;
  const side: PathNode | undefined = xp ? { key: "side", kind: "files", look: filesDone ? "done" : "open", eyebrow: "Side quest", title: "Team material", sub: filesDone ? "All read" : `Optional · ${xp.modulesDone}/${xp.modules} read`, subTone: filesDone ? "text-[#4E6B22]" : undefined, href: `${base}/learn`, star: filesDone } : undefined;
  const certified = p.state === "certified";
  const nodes: PathNode[] = [];

  if (screens) nodes.push({
    key: "screen", kind: "screen", look: screened ? "done" : "now", eyebrow: screened ? "Done" : "Start here", title: "Screening call",
    sub: screened ? (noScore(view) ? "Baseline set" : `Baseline ${scoreWord(view, p.screening!.overall)}`) : "Sets your baseline",
    subTone: screened ? "text-[#4E6B22]" : undefined, href: screened ? `${base}/results` : `${base}?screening=1`, star: screened,
  });
  if (files.length) {
    const pr = pathProgress(p, c);
    nodes.push({ key: "files", kind: "files", look: filesDone ? "done" : "open", eyebrow: filesDone ? "Done" : "Materials", title: "Team material", sub: `${pr.modulesDone}/${pr.modules} read`, href: `${base}/learn` });
  }
  /* A training built another way has no objectives to lay out: one step into it, then the certificate. */
  if (!plan) {
    const nx = nextStepFor(p, c);
    nodes.push({ key: "course", kind: "files", look: certified ? "done" : "open", eyebrow: certified ? "Done" : "Training", title: nx?.title ?? c.title, sub: nx?.why ?? "", href: nx?.href ?? base });
  }
  plan?.objectives.forEach((o, k) => {
    const cov = coverageOf(c, p.userId, o.bank, practice);
    const finalOpen = cov.pct >= 100 || o.state !== "todo";
    const href = o.ob ? `${base}?ob=${o.ob.id}` : base;
    const title = o.ob?.title ?? "More situations";
    const score = o.tested ? p.scenarioRuns?.[o.tested.id]?.score : undefined;
    const when = o.retryAt?.toLocaleString("en-US", { weekday: "short", hour: "numeric", minute: "2-digit" });
    const base_ = { key: o.ob?.id ?? `ob${k}`, kind: "ob" as const, n: k + 1, title, href, covered: cov.covered, total: cov.total };
    if (o.state === "passed") nodes.push({ ...base_, look: "done", star: true, eyebrow: `Objective ${k + 1}`, sub: noScore(view) || score === undefined ? "Passed" : `Passed · ${scoreWord(view, score, true)}`, subTone: "text-[#4E6B22]" });
    else if (o.state === "waiting") nodes.push({ ...base_, look: "wait", eyebrow: `Objective ${k + 1}`, sub: `Retry from ${when}` });
    else if (o.state === "out") nodes.push({ ...base_, look: "out", eyebrow: `Objective ${k + 1}`, sub: "No tries left" });
    else if (finalOpen) nodes.push({ ...base_, look: "final", eyebrow: `Objective ${k + 1}`, sub: `Final open · ${o.triesLeft} ${o.triesLeft === 1 ? "try" : "tries"}`, subTone: "text-[#5B47C2]" });
    else nodes.push({ ...base_, look: "open", eyebrow: `Objective ${k + 1}`, sub: cov.covered ? `${cov.covered}/${cov.total} practised` : `${cov.total} situation${cov.total === 1 ? "" : "s"}` });
  });
  nodes.push({ key: "cert", kind: "cert", look: certified ? "certDone" : "cert", eyebrow: certified ? "Done" : "Finish", title: certified ? "Certified" : "Certificate", sub: certified ? `Valid to ${fmtDate(p.certExpiresAt, true)}` : "When all objectives pass", subTone: certified ? "text-[#4E6B22]" : undefined, href: certified ? "/rep/me" : plan?.allPassed ? `${base}/attest` : base });

  /* The one to do next: screening, then the material, then the first objective not passed (in order), then the certificate. */
  let cur = nodes.findIndex((x) => x.kind === "screen" && x.look === "now");
  if (cur < 0) cur = nodes.findIndex((x) => x.kind === "files" && x.look !== "done");
  if (cur < 0) cur = nodes.findIndex((x) => x.kind === "ob" && ["open", "final"].includes(x.look));
  if (cur < 0 && !certified && plan?.allPassed) cur = nodes.length - 1;
  if (cur >= 0 && nodes[cur].look === "open") nodes[cur] = { ...nodes[cur], look: "now", eyebrow: nodes[cur].kind === "files" ? (plan ? "Materials" : "Training") : `Objective ${nodes[cur].n}` };
  return { nodes, cur, screened, screens, side: nodes.length > 1 ? side : undefined };
}

/** The road through the coins, as one smooth curve. */
function roadPath(pts: { x: number; y: number }[]) {
  return pts.map((pt, i) => (i === 0 ? `M${pt.x} ${pt.y}` : `C${pts[i - 1].x} ${pts[i - 1].y + STEP * 0.48} ${pt.x} ${pt.y - STEP * 0.48} ${pt.x} ${pt.y}`)).join(" ");
}


function CoinFace({ node }: { node: PathNode }) {
  if (node.look === "done" || node.look === "certDone") return node.kind === "cert" ? <Trophy className="size-9 text-ink" strokeWidth={2} aria-hidden="true" /> : <Check className="size-7 text-white" strokeWidth={3.2} aria-hidden="true" />;
  if (node.kind === "cert") return <Trophy className="size-7 text-[#C98A16]" strokeWidth={2} aria-hidden="true" />;
  if (node.kind === "screen") return <Phone className="size-7 text-white" strokeWidth={2.3} aria-hidden="true" />;
  if (node.kind === "files") return <BookOpen className={cn("size-6", node.look === "now" ? "text-white" : "text-[#B5461A]")} strokeWidth={2.3} aria-hidden="true" />;
  if (node.look === "now") return <Mic className="size-7 text-white" strokeWidth={2.3} aria-hidden="true" />;
  if (node.look === "final") return <Award className="size-7 text-white" strokeWidth={2.3} aria-hidden="true" />;
  if (node.look === "wait") return <Clock className="size-6 text-ink" strokeWidth={2.3} aria-hidden="true" />;
  if (node.look === "out") return <X className="size-6 text-[#A8968A]" strokeWidth={2.6} aria-hidden="true" />;
  return <span className="text-[22px] leading-none">{node.n}</span>;
}

const COIN: Record<NodeLook, string> = { done: "coin-done", now: "coin-now", final: "coin-final", open: "coin-open", wait: "coin-wait", out: "coin-out", cert: "coin-open", certDone: "coin-gold" };

/* ── The rail: every training on one road ────────────────────────────────────────────────────── */

/*
 * Home lays every assigned training out as one journey: each opens with a banner, its coins follow,
 * its certificate closes it, and the road runs on into the next. Nothing is gated between trainings:
 * any of them can be started; the order is just what's most pressing first. A training's page draws
 * the same road for that one training, without the banner.
 */

const BH = 100;   // banner height
const GAP = 112;  // banner bottom → first coin centre: room for the "You're here" bubble
const HEAD = 96;  // no banner: top → first coin centre
const TAIL = 100; // last coin → the next banner
const SIDE = 144; // a side quest gets its own row after the first coin
const SIDE_Y = 104; // where it sits, below the first coin

export interface RailItem { c: Course; p: Progress }
type Built = ReturnType<typeof buildNodes>;
interface Section extends RailItem, Built { bannerTop: number; pts: { x: number; y: number }[]; bottom: number }

/** What to do next in a training, for the bar docked on the tabs. */
function barFor({ c, p, nodes, cur }: RailItem & Built) {
  const next = nextStepFor(p, c);
  const node = cur >= 0 ? nodes[cur] : undefined;
  if (!next || !node) return null;
  const left = node.kind === "ob" && node.total !== undefined ? node.total - (node.covered ?? 0) : 0;
  return {
    screen: node.kind === "screen",
    title: node.kind === "screen" ? "Start with a short call" : node.kind === "files" ? (node.key === "course" ? next.title : "Read your team's material") : node.kind === "cert" ? "Get your certificate" : node.look === "final" ? `Final assessment · objective ${node.n}` : `Practise objective ${node.n}`,
    sub: node.kind === "screen" ? `${next.minutes ?? 3} min · sets your baseline` : node.kind === "ob" && node.look === "now" ? `${left} more practice call${left === 1 ? "" : "s"} unlock its final` : node.kind === "ob" ? `${next.minutes ?? 4} min · scored` : next.why,
    href: node.kind === "screen" ? `/rep/course/${c.id}?screening=1` : next.href,
  };
}

/** What scrolls the rep app: its own main area on the desk mock, else the window. */
function scrollRoot() {
  const m = document.getElementById("rep-scroll");
  return m && /auto|scroll/.test(getComputedStyle(m).overflowY) ? m : null;
}

/** Scroll Home to a training's banner. */
export function scrollToTraining(id: string) {
  document.getElementById(`train-${id}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
}

/** A coin, its label, and the bubble over the one to do. */
function Stop({ node, x, y, w, now, bubble, onPick }: { node: PathNode; x: number; y: number; w: number; now: boolean; bubble?: string; onPick?: (node: PathNode) => boolean }) {
  const pick = (e: React.MouseEvent) => { if (onPick?.(node)) e.preventDefault(); };
  const big = now && node.kind !== "cert";
  const small = node.key === "side";
  const size = big ? 74 : node.kind === "cert" ? 66 : small ? 48 : 60;
  const onRight = small ? false : x < w / 2;
  const reach = big ? 54 : small ? 30 : 36;
  return (
    <>
      {now && bubble && (
        <span className="path-bob absolute z-10 flex justify-center" style={{ left: x - 60, width: 120, top: y - (big ? 52 : 34) - 40 }}>
          <span className="relative flex h-[30px] items-center whitespace-nowrap rounded-[12px] bg-ink px-3 text-caption font-extrabold text-white shadow-[0_8px_16px_-8px_rgba(60,39,26,.8)]">
            {bubble}<span className="absolute -bottom-[5px] left-1/2 size-2.5 -translate-x-1/2 rotate-45 rounded-[2px] bg-ink" />
          </span>
        </span>
      )}
      <Link href={node.href} onClick={pick} aria-label={`${node.eyebrow}: ${node.title}`} className="absolute" style={{ left: x - (big ? 52 : size / 2), top: y - (big ? 52 : size / 2 - 2), width: big ? 104 : size, height: big ? 104 : size - 4 }}>
        {big && <>
          <span className={cn("path-halo", node.look === "final" ? "bg-[#A694F5]/45" : "bg-brand/35")} />
          {node.kind === "ob" && node.look === "now" && node.total ? (
            <svg width="104" height="104" viewBox="0 0 104 104" className="absolute inset-0" aria-hidden="true">
              <defs><linearGradient id={`rg-${node.key}`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#FFB38E" /><stop offset="1" stopColor="#E2551F" /></linearGradient></defs>
              <circle cx="52" cy="52" r="46" fill="#FFF7F2" stroke="#F3DED2" strokeWidth="8" />
              <circle cx="52" cy="52" r="46" fill="none" stroke={`url(#rg-${node.key})`} strokeWidth="8" strokeLinecap="round" strokeDasharray={289} strokeDashoffset={289 * (1 - (node.covered ?? 0) / node.total)} transform="rotate(-90 52 52)" />
            </svg>
          ) : null}
        </>}
        <span className={cn("coin", COIN[node.look], node.kind === "cert" && "rounded-[20px]", small && node.look !== "done" && "outline-2 outline-offset-2 outline-dashed outline-[#E3B9A3]")}
          style={big ? { left: 15, top: 16, width: size, height: size - 4 } : { inset: 0 }}>
          <CoinFace node={node} />
          {node.star && <span className="absolute -right-[7px] -top-[7px] grid size-6 place-items-center rounded-full bg-[#F2B33D] shadow-[0_2px_0_#C98A16,0_4px_10px_rgba(150,95,10,.4)]"><svg viewBox="0 0 24 24" className="size-3" fill="#fff" aria-hidden="true"><path d="M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.6 6.6 19.5l1.2-6L3.3 9.3l6.1-.7z" /></svg></span>}
        </span>
        {big && node.kind === "ob" && node.look === "now" && node.total ? (
          <span className="absolute -right-1.5 bottom-2 flex h-[22px] items-center rounded-full bg-card px-2 text-micro font-extrabold text-brand-deep shadow-[0_3px_8px_rgba(79,52,34,.25)]">{node.covered}/{node.total}</span>
        ) : null}
      </Link>
      <Link href={node.href} onClick={pick} className={cn("path-tag -translate-y-1/2", onRight ? "text-left" : "items-end text-right")}
        style={onRight ? { left: x + reach, top: y + 2, maxWidth: Math.min(240, w - x - reach - 2) } : { right: w - x + reach, top: y + 2, maxWidth: Math.min(small ? 172 : 240, x - reach - 2) }}>
        <span className={cn("max-w-full truncate text-micro font-extrabold uppercase tracking-wider", now ? "text-brand-deep" : node.look === "final" ? "text-[#5B47C2]" : node.look === "done" ? "text-[#4E6B22]" : small ? "text-[#B5461A]" : "text-ink-3")}>{node.eyebrow}</span>
        <span className={cn("max-w-full truncate font-extrabold leading-snug text-ink", small ? "text-caption" : "text-body")}>{node.title}</span>
        {node.sub && <span className={cn("max-w-full truncate text-caption font-bold", node.subTone ?? "text-ink-3")}>{node.sub}</span>}
      </Link>
    </>
  );
}

/** A training's banner on the road: its name, where it stands, how far along. */
function Banner({ s, i, n }: { s: Section; i: number; n: number }) {
  const st = statusOf(s.p);
  const done = s.nodes.filter((x) => x.look === "done" || x.look === "certDone").length;
  const pct = Math.round((done / s.nodes.length) * 100);
  return (
    <div id={`train-${s.p.id}`} className="absolute inset-x-0 z-[5] scroll-mt-[150px] desk:scroll-mt-[90px]" style={{ top: s.bannerTop, height: BH }}>
      <Link href={`/rep/course/${s.c.id}`} className={cn("flex h-full flex-col justify-center gap-1.5 rounded-[24px] bg-card px-4 shadow-[0_16px_30px_-20px_rgba(79,52,34,.55)] ring-1", st.late ? "ring-2 ring-danger/35" : "ring-hair")}>
        <span className="flex items-center gap-2">
          <span className="text-micro font-extrabold uppercase tracking-wider text-ink-4">Training {i + 1} of {n}</span>
          <span className={cn("ml-auto flex h-[22px] items-center gap-1 rounded-full px-2 text-micro font-extrabold", st.late ? "bg-danger-bg text-danger" : "bg-sun-bg text-warn")}>
            {st.late && <span className="size-1.5 rounded-full bg-danger" />}{st.late && s.p.dueAt ? `Overdue since ${fmtDate(s.p.dueAt)}` : st.text}
          </span>
        </span>
        <span className="flex min-w-0 items-center gap-1 text-ink"><span className="truncate text-title font-extrabold tracking-tight">{s.c.title}</span><ChevronRight className="size-4.5 shrink-0 text-ink-3" aria-hidden="true" /></span>
        <span className="flex items-center gap-2.5">
          <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-black/[0.07]"><span className="block h-full rounded-full bg-brand" style={{ width: `${pct}%` }} /></span>
          <span className="shrink-0 text-caption font-extrabold text-ink-3">{done} of {s.nodes.length} steps</span>
        </span>
      </Link>
    </div>
  );
}

/**
 * The road through one or more trainings. On Home (`banners`), each training opens with a banner and
 * the one in view drives the strip and the bar docked on the tabs; on a training's page it's just
 * that training's road.
 */
export function PathRail({ items, active, onActive, onPick, banners = true, dock = "tabs" }: { items: RailItem[]; active?: string; onActive?: (id: string) => void; onPick?: (node: PathNode) => boolean; banners?: boolean; dock?: "tabs" | "page" | false }) {
  const ctx = useNodeCtx();
  /* The road takes the room it's given: phone width up to a wider tablet column, coins spread to match. */
  const host = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(W);
  useEffect(() => {
    const el = host.current?.parentElement;
    if (!el) return;
    const fit = () => setW(Math.max(320, Math.min(560, el.clientWidth)));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const [tip, setTip] = useState(false);
  const first = items[0] ? buildNodes(items[0].c, items[0].p, ctx) : undefined;
  const firstNeedsScreen = !!first && first.screens && !first.screened;
  useEffect(() => { try { setTip(firstNeedsScreen && !localStorage.getItem("rep-path-tip")); } catch { setTip(false); } }, [firstNeedsScreen]);
  const closeTip = () => { setTip(false); try { localStorage.setItem("rep-path-tip", "1"); } catch { /* fine */ } };

  /* Lay the trainings out one after another down the road. */
  let y = banners ? 8 : 0;
  const sections: Section[] = items.map((it) => {
    const b = buildNodes(it.c, it.p, ctx);
    const bannerTop = y;
    const top = banners ? y + BH + GAP : y + (b.cur === 0 ? HEAD + 30 : HEAD);
    const pts = b.nodes.map((_, i) => ({ x: Math.round(XS[i % XS.length] * w / W), y: top + i * STEP + (b.side && i >= 1 ? SIDE : 0) }));
    const bottom = pts[pts.length - 1].y + TAIL;
    y = bottom;
    return { ...it, ...b, bannerTop, pts, bottom };
  });
  const height = y - (banners ? 0 : TAIL - 70);
  /* One road through it all: under each banner, then its coins. */
  const road = sections.flatMap((s) => (banners ? [{ x: w / 2, y: s.bannerTop + BH / 2 }, ...s.pts] : s.pts));

  /* The training in view is the one the strip and the bar follow. */
  const ranges = useRef<Record<string, HTMLDivElement | null>>({});
  const onActiveRef = useRef(onActive);
  onActiveRef.current = onActive;
  const ids = items.map((x) => x.p.id).join(",");
  useEffect(() => {
    if (!banners || !onActiveRef.current) return;
    const io = new IntersectionObserver((es) => {
      const hit = es.find((e) => e.isIntersecting);
      const id = hit?.target.getAttribute("data-train");
      if (id) onActiveRef.current?.(id);
    }, { root: scrollRoot(), rootMargin: "-38% 0px -58% 0px" });
    Object.values(ranges.current).forEach((el) => el && io.observe(el));
    return () => io.disconnect();
  }, [banners, ids]);

  const shown = sections.find((s) => s.p.id === active) ?? sections[0];
  const bar = dock && shown ? barFor(shown) : null;

  return (
    <>
      <div ref={host} className="relative mx-auto" style={{ width: w, height }}>
        <svg width={w} height={height} viewBox={`0 0 ${w} ${height}`} className="absolute inset-0 overflow-visible" aria-hidden="true">
          {/* Doodles of the job behind the road, very faint, like a chat wallpaper. */}
          <defs>
            <pattern id="path-doodles" width="150" height="150" patternUnits="userSpaceOnUse" patternTransform="rotate(-8)">
              <g fill="none" stroke="#4F3422" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" opacity=".065">
                <path d="M14 10v10a8 8 0 0 0 16 0V10M22 28v8a9 9 0 0 0 18 0v-4" /><circle cx="40" cy="30" r="3" />
                <rect x="78" y="14" width="30" height="13" rx="6.5" transform="rotate(35 93 20)" />
                <rect x="124" y="12" width="9" height="16" rx="4.5" /><path d="M119 24a9.5 9.5 0 0 0 19 0M128.5 34v5" />
                <path d="M16 74h28a6 6 0 0 1 6 6v12a6 6 0 0 1-6 6H28l-8 6v-6h-4a6 6 0 0 1-6-6V80a6 6 0 0 1 6-6z" />
                <path d="M72 88h10l4-9 6 18 4-9h12" />
                <path d="M130 72l3.5 7 7.5 1-5.5 5.5 1.5 7.5-7-4-7 4 1.5-7.5L119 80l7.5-1z" />
                <rect x="20" y="118" width="22" height="26" rx="3" /><path d="M26 118v-3h10v3M25 132l4 4 8-8" />
                <path d="M80 140l22-22M96 112l10 10" /><path d="M128 120v12M122 126h12" />
              </g>
            </pattern>
          </defs>
          <rect x={-24} y={-20} width={w + 48} height={height + 40} fill="url(#path-doodles)" />
          <path d={roadPath(road)} fill="none" stroke="#ECE4DE" strokeWidth={22} strokeLinecap="round" />
          <path d={roadPath(road)} fill="none" stroke="#D6CAC1" strokeWidth={4} strokeLinecap="round" strokeDasharray="0 14" />
          {sections.map((s) => {
            const doneTo = s.cur < 0 ? s.pts.length - 1 : s.cur;
            /* A side quest hangs off the road after the first coin, on a dashed trail. */
            const sy = s.side ? s.pts[0].y + SIDE_Y : 0;
            return (
              <g key={s.p.id}>
                {s.side && <path d={`M${s.pts[0].x + 22} ${sy - 4} C ${s.pts[0].x + 90} ${sy - 24} ${w - 110} ${sy + 18} ${w - 66} ${sy}`} fill="none" stroke="#E3B9A3" strokeWidth={4} strokeLinecap="round" strokeDasharray="2 9" />}
                {doneTo > 0 && <>
                  <path d={roadPath(s.pts.slice(0, doneTo + 1))} fill="none" stroke="#B9D18E" strokeWidth={22} strokeLinecap="round" />
                  <path d={roadPath(s.pts.slice(0, doneTo + 1))} fill="none" stroke="#fff" strokeWidth={4} strokeLinecap="round" strokeDasharray="0 14" opacity={0.9} />
                  {s.pts.slice(0, doneTo).map((pt, i) => (
                    <path key={i} className="path-tw" style={{ animationDelay: `${-i * 0.9}s` }} fill="#F2B33D"
                      d={`M${(pt.x + s.pts[i + 1].x) / 2 + (i % 2 ? -46 : 46)} ${pt.y + STEP / 2 - 6}l3 7 7 3-7 3-3 7-3-7-7-3 7-3z`} />
                  ))}
                </>}
              </g>
            );
          })}
        </svg>

        {sections.map((s, si) => (
          <div key={s.p.id}>
            {banners && <>
              {/* What the strip watches: this training's stretch of road. */}
              <div ref={(el) => { ranges.current[s.p.id] = el; }} data-train={s.p.id} className="pointer-events-none absolute inset-x-0" style={{ top: s.bannerTop, height: s.bottom - s.bannerTop }} aria-hidden="true" />
              <Banner s={s} i={si} n={sections.length} />
            </>}
            {s.nodes.map((node, i) => (
              <Stop key={node.key} node={node} x={s.pts[i].x} y={s.pts[i].y} w={w} now={i === s.cur} onPick={onPick}
                bubble={s.p.id === shown?.p.id ? "You're here" : s.p.state === "not_started" ? "Start here" : "Up next"} />
            ))}
            {s.side && <Stop node={s.side} w={w} x={w - 34} y={s.pts[0].y + SIDE_Y} now={false} onPick={onPick} />}
          </div>
        ))}

        {/* First visit: what the circles mean, once. */}
        {tip && sections[0] && (
          <div className="absolute left-0 right-0 z-10 flex flex-col gap-1.5 rounded-[20px] bg-ink px-4 py-3.5 text-white shadow-float" style={{ top: sections[0].pts[0].y + 70 }}>
            <span className="absolute -top-2 left-[92px] size-4 rotate-45 rounded-[3px] bg-ink" />
            <span className="text-body font-extrabold">Each circle is a step</span>
            <span className="text-caption leading-snug text-white/80">Start with a short call. It sets your baseline and opens every objective. Practise each one, pass its final, and the certificate is yours.</span>
            <button type="button" onClick={closeTip} className="self-end text-caption font-extrabold text-[#F2C9B5]">Got it</button>
          </div>
        )}
      </div>

      {/* Up next for the training in view, docked on the tab bar. */}
      {bar && (
        <div className={cn("pointer-events-none fixed inset-x-0 z-[31] desk:absolute", dock === "tabs" ? "bottom-[92px]" : "bottom-[max(env(safe-area-inset-bottom),20px)]")}>
          <div className="mx-auto w-full max-w-[460px] px-4 md:max-w-[480px] desk:max-w-none">
          <div className="pointer-events-auto mx-auto flex max-w-[420px] items-center gap-3 rounded-[24px] bg-card py-2.5 pl-4 pr-2.5 shadow-[0_12px_30px_-12px_rgba(79,52,34,.5)] ring-1 ring-hair">
            <span className="flex min-w-0 flex-1 flex-col">
              {banners && items.length > 1 && <span className="truncate text-micro font-extrabold uppercase tracking-wider text-ink-4">{shown.c.title}</span>}
              <span className="truncate text-body-lg font-extrabold text-ink">{bar.title}</span>
              <span className="truncate text-caption font-semibold text-ink-3">{bar.sub}</span>
            </span>
            <Link href={bar.href} onClick={(e) => { const n = shown.nodes[shown.cur]; if (n && onPick?.(n)) e.preventDefault(); }} className="focus-ring flex h-12 shrink-0 items-center gap-2 rounded-full bg-cta px-5 text-body-lg font-extrabold text-white transition-transform active:scale-95">
              {bar.screen ? <Phone className="size-4" aria-hidden="true" /> : <Mic className="size-4" aria-hidden="true" />}Start
            </Link>
          </div>
          </div>
        </div>
      )}
    </>
  );
}

/* ── Choosing the training ───────────────────────────────────────────────────────────────────── */

export interface TrainingItem { p: Progress; c: Course; pct: number }

function statusOf(p: Progress) {
  if (isOverdue(p)) return { text: "Overdue", late: true };
  if (p.dueAt) return { text: `Due ${fmtDate(p.dueAt)}`, late: false };
  return { text: p.state === "not_started" ? "Not started" : "In progress", late: false };
}

function Ring({ pct, size = 40, dark }: { pct: number; size?: number; dark?: boolean }) {
  const r = size / 2 - 4, full = 2 * Math.PI * r;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="shrink-0" aria-hidden="true">
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={dark ? "rgba(255,255,255,.2)" : "#EDE5DF"} strokeWidth="5" />
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={dark ? "#FF9A6E" : "#D9A88F"} strokeWidth="5" strokeLinecap="round" strokeDasharray={full} strokeDashoffset={full * (1 - pct / 100)} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      {dark && <text x={size / 2} y={size / 2 + 3.5} textAnchor="middle" fontSize="10" fontWeight="800" fill="#fff">{pct}%</text>}
    </svg>
  );
}

/** Every training on the list as a chip, the one showing lifted and dark; past three, a "+N" opens them all. */
export function TrainingStrip({ items, selected, onSelect }: { items: TrainingItem[]; selected: string; onSelect: (id: string) => void }) {
  const [all, setAll] = useState(false);
  /* The first three, always including the one showing. */
  const pickedAt = items.findIndex((x) => x.p.id === selected);
  const shown = pickedAt < 3 ? items.slice(0, 3) : [...items.slice(0, 2), items[pickedAt]];
  /* The chip showing is always in view, even when it sits past the phone's edge. */
  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const row = strip.current, chip = row?.querySelector<HTMLElement>("[aria-selected=true]");
    if (!row || !chip) return;
    const r = row.getBoundingClientRect(), c = chip.getBoundingClientRect();
    const by = c.right > r.right - 16 ? c.right - r.right + 16 : c.left < r.left + 16 ? c.left - r.left - 16 : 0;
    if (by) row.scrollBy({ left: by, behavior: "smooth" });
  }, [selected]);
  return (
    <>
      <div ref={strip} className="-mx-4 flex items-center gap-2 overflow-x-auto px-4 pb-3.5 pt-3 [&>:first-child]:ml-auto [&>:last-child]:mr-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" role="tablist" aria-label="Your trainings">
        {shown.map(({ p, c, pct }) => {
          const on = p.id === selected;
          const st = statusOf(p);
          return (
            <button key={p.id} type="button" role="tab" aria-selected={on} onClick={() => onSelect(p.id)}
              className={cn("relative flex shrink-0 items-center gap-2 rounded-[18px] text-left transition-all",
                on ? "h-14 bg-ink pl-[7px] pr-3.5 text-white shadow-[0_10px_22px_-10px_rgba(79,52,34,.75),0_0_0_3px_rgba(232,98,44,.35)]" : "h-12 bg-card/70 pl-1.5 pr-3 text-ink ring-1 ring-hair")}>
              <Ring pct={pct} size={on ? 42 : 34} dark={on} />
              <span className="flex flex-col">
                <span className={cn("max-w-[160px] truncate font-extrabold", on ? "text-body" : "text-caption text-ink-2")}>{c.title}</span>
                <span className={cn("flex items-center gap-1 text-micro font-extrabold", on ? (st.late ? "text-[#FFB59A]" : "text-white/70") : st.late ? "text-danger" : "text-ink-4")}>
                  {st.late && <span className={cn("size-1.5 rounded-full", on ? "bg-[#FF7A50]" : "bg-danger")} />}{st.text}
                </span>
              </span>
              {on && <span className="absolute -top-2.5 right-2.5 flex h-[18px] items-center rounded-full bg-brand px-1.5 text-[10px] font-extrabold uppercase tracking-wide text-white">Showing</span>}
            </button>
          );
        })}
        {items.length > 3 && (
          <button type="button" onClick={() => setAll(true)} aria-label={`All ${items.length} trainings`} className="flex h-12 shrink-0 items-center rounded-[18px] bg-card/70 px-1.5 ring-1 ring-hair">
            <span className="grid size-9 place-items-center rounded-full bg-subtle text-caption font-extrabold text-ink-2">+{items.length - 3}</span>
          </button>
        )}
      </div>
      <Sheet open={all} onClose={() => setAll(false)} title="Your trainings">
        <ul className="flex flex-col gap-2.5 pb-2">
          {items.map(({ p, c, pct }) => {
            const on = p.id === selected;
            const st = statusOf(p);
            return (
              <li key={p.id}>
                <button type="button" onClick={() => { onSelect(p.id); setAll(false); }}
                  className={cn("flex w-full items-center gap-3 rounded-[22px] p-3 text-left", on ? "ring-2 ring-ink" : st.late ? "bg-danger-bg/60 ring-2 ring-danger/30" : "bg-subtle/70")}>
                  <Ring pct={pct} size={46} />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-body-lg font-extrabold text-ink">{c.title}</span>
                    <span className={cn("text-caption font-bold", st.late ? "text-danger" : "text-ink-3")}>{st.text} · {pct}%</span>
                  </span>
                  {on && <span className="rounded-full bg-ink px-2.5 py-1 text-micro font-extrabold text-white">Showing</span>}
                </button>
              </li>
            );
          })}
        </ul>
      </Sheet>
    </>
  );
}

/** v1-hidden: the training's name and progress above a single path; the rail's banners replace it. */
export function PathHeader({ c, p, pct }: { c: Course; p: Progress; pct: number }) {
  const st = statusOf(p);
  const steps = buildNodes(c, p, useNodeCtx()).nodes;
  const done = steps.filter((x) => x.look === "done" || x.look === "certDone").length;
  return (
    <div className="flex flex-col gap-2">
      <Link href={`/rep/course/${c.id}`} className="flex items-center gap-1.5 text-ink">
        <span className="text-[24px] font-extrabold leading-tight tracking-tight">{c.title}</span>
        <ChevronDown className="size-5 shrink-0 -rotate-90 text-ink-3" aria-hidden="true" />
      </Link>
      <div className="flex items-center gap-2.5">
        <span className={cn("flex h-6 shrink-0 items-center rounded-full px-2.5 text-micro font-extrabold", st.late ? "bg-danger-bg text-danger" : "bg-sun-bg text-warn")}>{st.late && p.dueAt ? `Overdue since ${fmtDate(p.dueAt)}` : st.text}</span>
        <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-black/[0.07]"><span className="block h-full rounded-full bg-brand" style={{ width: `${pct}%` }} /></span>
        <span className="shrink-0 text-caption font-extrabold text-ink-3">{done} of {steps.length} steps</span>
      </div>
    </div>
  );
}

/* ── No training on the list ─────────────────────────────────────────────────────────────────── */

const OBI = "https://randomuser.me/api/portraits/women/65.jpg";

/** The week as seven days, streak days lit, today waiting. */
export function WeekStreak({ days }: { days: number }) {
  const today = (new Date(nowIso()).getDay() + 6) % 7;
  const labels = ["M", "T", "W", "T", "F", "S", "S"];
  return (
    <div className="flex items-center gap-3.5 rounded-[20px] bg-card px-3.5 py-2.5 shadow-hair">
      <span className="flex gap-1.5" aria-label={`${days} day streak`}>
        {labels.map((l, i) => {
          const lit = i < today && today - i <= days;
          return (
            <span key={i} className={cn("flex flex-col items-center gap-1 text-[10px] font-extrabold", i === today ? "text-brand-deep" : "text-ink-4")}>
              <span className={cn("grid size-[26px] place-items-center rounded-full", lit ? "bg-brand" : i === today ? "border-2 border-dashed border-brand" : "bg-subtle")}>
                {lit && <Flame className="size-3.5 fill-white text-white" aria-hidden="true" />}
              </span>{l}
            </span>
          );
        })}
      </span>
      <span className="ml-auto flex flex-col text-right">
        <span className="text-title font-extrabold text-brand-deep">{days} day{days === 1 ? "" : "s"}</span>
        <span className="text-micro font-bold text-ink-3">1 call keeps it</span>
      </span>
    </div>
  );
}

/** Nothing assigned: today is for rehearsing, asking and browsing. No empty path. */
export function EmptyHome({ first, streak, library }: { first: string; streak: number; library: Course[] }) {
  const launch = useCopilot((x) => x.launch);
  const who = [{ label: "Doctor", icon: Stethoscope }, { label: "Nurse", icon: Syringe }, { label: "Manager", icon: Briefcase }];
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-3">
        <span className="flex flex-col gap-0.5">
          <span className="text-[27px] font-extrabold leading-tight tracking-tight text-ink">{greeting()}, {first}</span>
          <span className="text-body text-ink-3">No trainings due. A good day to sharpen up.</span>
        </span>
        <WeekStreak days={streak} />
      </div>

      {/* Rehearse: a call, alive. */}
      <div className="relative overflow-hidden rounded-[30px] bg-gradient-to-br from-[#5C3D29] to-[#3C271A] p-[18px] text-white shadow-[0_22px_40px_-24px_rgba(60,39,26,.9)]">
        <span className="pointer-events-none absolute -right-20 -top-24 size-64 rounded-full bg-[radial-gradient(circle,rgba(232,98,44,.6),rgba(232,98,44,0)_68%)]" aria-hidden="true" />
        <div className="relative flex items-start gap-3">
          <span className="relative grid size-[84px] shrink-0 place-items-center" aria-hidden="true">
            <span className="ripple-out absolute inset-0 rounded-full border-[1.5px] border-[#FFD6C4]/60" />
            <span className="ripple-out absolute inset-0 rounded-full border-[1.5px] border-[#FFD6C4]/60" style={{ animationDelay: "1.4s" }} />
            <span className="rounded-full bg-[conic-gradient(from_200deg,#FF8A5C,#FFD2BD,#C9B8FF,#FF8A5C)] p-[3px] shadow-[0_10px_24px_-8px_rgba(232,98,44,.7)]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={OBI} alt="" className="block size-[66px] rounded-full object-cover ring-[3px] ring-[#4A2F20]" />
            </span>
          </span>
          <span className="flex min-w-0 flex-1 flex-col gap-2 pt-1.5">
            <span className="text-caption font-extrabold">Nurse Obi</span>
            <span className="bubble-in rounded-[6px_16px_16px_16px] bg-white/12 px-3 py-2.5 text-body font-semibold leading-snug">“What do I tell a patient who missed a dose?”</span>
          </span>
        </div>
        <div className="relative mt-4 flex flex-col gap-3">
          <span className="flex flex-col gap-0.5">
            <span className="text-[21px] font-extrabold tracking-tight">Rehearse tomorrow&apos;s meeting</span>
            <span className="text-body text-white/75">Who are you seeing? Start in one tap. Private.</span>
          </span>
          <div className="flex gap-1.5">
            {who.map(({ label, icon: I }, k) => (
              <Link key={label} href="/rep/practice/prep" className={cn("flex h-9 items-center gap-1.5 rounded-full px-3 text-caption font-extrabold", k === 0 ? "bg-white text-ink" : "bg-white/14 text-white")}>
                <I className="size-3.5" aria-hidden="true" />{label}
              </Link>
            ))}
          </div>
        </div>
      </div>

      {/* Ask SwishX, shaped like where you'd type. */}
      <div className="flex flex-col gap-2">
        <button type="button" onClick={() => launch({ mode: "chat" })} className="flex h-[52px] items-center gap-2.5 rounded-full bg-card pl-2 pr-1.5 text-left shadow-[0_1px_0_rgba(79,52,34,.08),0_10px_24px_-18px_rgba(79,52,34,.45)]">
          <span className="grid size-9 place-items-center rounded-full bg-tint text-brand"><AgentIcon className="size-[18px]" /></span>
          <span className="flex-1 text-body-lg font-semibold text-ink-4">Ask SwishX about Lumora, Psorivex…</span>
          <span className="grid size-10 place-items-center rounded-full bg-cta text-white"><Mic className="size-4" aria-hidden="true" /></span>
        </button>
        <div className="flex gap-1.5 overflow-x-auto [scrollbar-width:none]">
          {["What's new on Lumora?", "The cost objection, in 30 seconds"].map((q) => (
            <button key={q} type="button" onClick={() => launch({ mode: "chat", ask: q })} className="h-[30px] shrink-0 rounded-full bg-subtle px-3 text-caption font-bold text-ink-2">{q}</button>
          ))}
        </div>
      </div>

      {library.length > 0 && (
        <section className="flex flex-col gap-2.5">
          <div className="flex items-baseline justify-between">
            <span className="text-title font-extrabold text-ink">Open in the Library</span>
            <Link href="/rep/learn#library" className="text-body font-extrabold text-brand-deep">See all</Link>
          </div>
          <div className="-mx-4 flex gap-2.5 overflow-x-auto px-4 pb-2 [scrollbar-width:none]">
            {library.slice(0, 6).map((c, i) => (
              <Link key={c.id} href={`/rep/course/${c.id}`} className="flex w-[158px] shrink-0 flex-col overflow-hidden rounded-[22px] bg-card shadow-[0_1px_0_rgba(79,52,34,.08),0_10px_24px_-18px_rgba(79,52,34,.5)]">
                <span className={cn("relative h-[74px] overflow-hidden", ["bg-[#B5C98A]", "bg-[#F4B49A]", "bg-[#C9BEF7]", "bg-[#F6D58E]"][i % 4])}>
                  <span className={cn("absolute bg-white/30", i % 2 ? "right-2.5 top-2.5 size-11 rotate-[14deg] rounded-[12px]" : "-right-3.5 -top-4 size-[70px] rounded-full")} />
                </span>
                <span className="flex flex-col gap-0.5 px-3 pb-3 pt-2.5">
                  <span className="line-clamp-2 text-body font-extrabold leading-tight text-ink">{c.title}</span>
                  <span className="text-micro font-bold text-ink-3">{(c.objectives ?? []).length || "Open"} {(c.objectives ?? []).length ? "objectives" : "to all"}</span>
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

/** Everything done: the road behind you, the certificate, and a way to keep sharp. */
export function DoneHome({ first, last }: { first: string; last?: { c: Course; p: Progress } }) {
  return (
    <div className="flex flex-col gap-5">
      <span className="flex flex-col gap-0.5">
        <span className="text-[27px] font-extrabold leading-tight tracking-tight text-ink">All caught up, {first}</span>
        <span className="text-body text-ink-3">Every assigned training is done.</span>
      </span>
      <div className="relative mx-auto h-[330px]" style={{ width: W }}>
        <svg width={W} height="330" viewBox={`0 0 ${W} 330`} className="absolute inset-0" aria-hidden="true">
          <path d="M96 40 C96 100 252 84 252 140 C252 200 179 196 179 262" fill="none" stroke="#B9D18E" strokeWidth={22} strokeLinecap="round" />
          <path d="M96 40 C96 100 252 84 252 140 C252 200 179 196 179 262" fill="none" stroke="#fff" strokeWidth={4} strokeLinecap="round" strokeDasharray="0 14" opacity={0.9} />
          <g fill="#F2B33D">
            <path className="path-tw" d="M180 70l3 7 7 3-7 3-3 7-3-7-7-3 7-3z" />
            <path className="path-tw" style={{ animationDelay: "-1s" }} d="M48 130l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" />
            <path className="path-tw" style={{ animationDelay: "-1.8s" }} d="M300 200l2.5 5.5 5.5 2.5-5.5 2.5-2.5 5.5-2.5-5.5-5.5-2.5 5.5-2.5z" />
          </g>
        </svg>
        <span className="coin coin-done" style={{ left: 70, top: 14, width: 52, height: 48 }}><Check className="size-6 text-white" strokeWidth={3.2} aria-hidden="true" /></span>
        <span className="coin coin-done" style={{ left: 226, top: 114, width: 52, height: 48 }}><Check className="size-6 text-white" strokeWidth={3.2} aria-hidden="true" /></span>
        <span className="coin coin-gold rounded-[30px]" style={{ left: 133, top: 218, width: 92, height: 84 }}><Trophy className="size-10 text-ink" strokeWidth={2} aria-hidden="true" /></span>
      </div>
      {last && (
        <Link href="/rep/me" className="-mt-2 flex flex-col items-center text-center">
          <span className="text-title font-extrabold text-ink">Certified · {last.c.title}</span>
          <span className="text-body text-ink-3">Valid to {fmtDate(last.p.certExpiresAt, true)} · see it in You</span>
        </Link>
      )}
      <div className="sticky bottom-[104px] z-20 flex items-center gap-3 rounded-[24px] bg-card py-3 pl-4 pr-3 shadow-[0_12px_30px_-14px_rgba(79,52,34,.45)] ring-1 ring-hair">
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-body-lg font-extrabold text-ink">Keep your streak going</span>
          <span className="truncate text-caption font-semibold text-ink-3">Rehearse a call · we&apos;ll remind you before you recertify</span>
        </span>
        <Link href="/rep/practice" className="flex h-12 shrink-0 items-center rounded-full bg-cta px-5 text-body-lg font-extrabold text-white">Rehearse</Link>
      </div>
    </div>
  );
}

const greeting = () => { const h = new Date().getHours(); return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening"; };
