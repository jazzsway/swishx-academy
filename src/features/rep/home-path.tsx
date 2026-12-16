"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Award, BookOpen, Briefcase, Check, ChevronDown, ChevronRight, Clock, Flag, Flame, Lock, Mic, Paperclip, Play, Phone, Stethoscope, Syringe, Trophy, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { useApp, nowIso } from "@/store/app-store";
import { fmtDate, isOverdue, opensLater } from "@/store/selectors";
import type { Course, Progress } from "@/data/types";
import { materialOptional } from "@/lib/direct-material";
import { scoreWord, noScore, type ScoreView } from "@/lib/scoring";
import { useRepView } from "@/components/patterns/score";
import { Sheet } from "@/components/ui/sheet";
import { AgentIcon } from "@/components/ui/logo-mark";
import { useCopilot } from "@/features/copilot/copilot-store";
import { callPlan, coverageOf } from "./situations";
import { isAssigned, nextStepFor, pathDone, pathModules, pathProgress } from "./use-rep";

/*
 * Home as a training path. Every step of a training is a coin on a road: the screening call, the
 * team's material when it's mandatory, one coin per objective, then the certificate. Objectives aren't
 * gated on each other: after screening they're all open, numbered, and the path marks the one to do
 * next. The coin's colour says where it stands; scores show the way the org's scoring mode allows.
 */

export type NodeLook = "done" | "now" | "final" | "open" | "wait" | "out" | "cert" | "certDone" | "locked";
export interface PathNode { key: string; kind: "screen" | "files" | "ob" | "cert"; look: NodeLook; n?: number; eyebrow: string; title: string; sub: string; subTone?: string; href: string; covered?: number; total?: number; star?: boolean; /** Its final failed and a try is left. */ retry?: boolean }

const W = 358;
const XS = [80, 278, 88, 270];
const STEP = 128;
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
    nodes.push({ key: "course", kind: "files", look: certified ? "done" : "open", eyebrow: certified ? "Done" : "Practice", title: nx?.title ?? c.title, sub: nx?.why ?? "", href: nx?.href ?? base });
  }
  /* Objectives stay locked until the screening call (and any required material) is done. */
  const obsLocked = (screens && !screened) || (files.length > 0 && !filesDone);
  plan?.objectives.forEach((o, k) => {
    const cov = coverageOf(c, p.userId, o.bank, practice);
    const finalOpen = cov.pct >= 100 || o.state !== "todo";
    const href = o.ob ? `${base}?ob=${o.ob.id}` : base;
    const title = o.ob?.title ?? "More situations";
    const score = o.tested ? p.scenarioRuns?.[o.tested.id]?.score : undefined;
    const when = o.retryAt?.toLocaleString("en-US", { weekday: "short", hour: "numeric", minute: "2-digit" });
    const base_ = { key: o.ob?.id ?? `ob${k}`, kind: "ob" as const, n: k + 1, title, href, covered: cov.covered, total: cov.total };
    if (obsLocked) nodes.push({ ...base_, look: "locked", eyebrow: `Level ${k + 1}`, sub: screens && !screened ? "After the screening call" : "After the material" });
    else if (o.state === "passed") nodes.push({ ...base_, look: "done", star: true, eyebrow: `Level ${k + 1}`, sub: noScore(view) || score === undefined ? "Passed" : `Passed · ${scoreWord(view, score, true)}`, subTone: "text-[#4E6B22]" });
    else if (o.state === "waiting") nodes.push({ ...base_, look: "wait", eyebrow: `Level ${k + 1}`, sub: `Retry from ${when}` });
    else if (o.state === "out") nodes.push({ ...base_, look: "out", eyebrow: `Level ${k + 1}`, sub: "No tries left" });
    else if (finalOpen) nodes.push({ ...base_, look: "final", retry: o.state === "retry", eyebrow: `Level ${k + 1}`, sub: `Final open · ${o.triesLeft} ${o.triesLeft === 1 ? "try" : "tries"}`, subTone: "text-[#5B47C2]" });
    else nodes.push({ ...base_, look: "open", eyebrow: `Level ${k + 1}`, sub: cov.covered ? `${cov.pct}% covered` : "Ready to start" });
  });
  nodes.push({ key: "cert", kind: "cert", look: certified ? "certDone" : "cert", eyebrow: certified ? "Done" : "Finish", title: certified ? "Completed" : "Complete", sub: certified ? `Valid to ${fmtDate(p.certExpiresAt, true)}` : "When every level is passed", subTone: certified ? "text-[#4E6B22]" : undefined, href: certified ? "/rep/me" : plan?.allPassed ? `${base}/attest` : base });

  /* The one to do next: screening, then the material, then the first objective not passed (in order), then the certificate. */
  let cur = nodes.findIndex((x) => x.kind === "screen" && x.look === "now");
  if (cur < 0) cur = nodes.findIndex((x) => x.kind === "files" && x.look !== "done");
  if (cur < 0) cur = nodes.findIndex((x) => x.kind === "ob" && ["open", "final"].includes(x.look));
  if (cur < 0 && !certified && plan?.allPassed) cur = nodes.length - 1;
  if (cur >= 0 && nodes[cur].look === "open") nodes[cur] = { ...nodes[cur], look: "now", eyebrow: nodes[cur].kind === "files" ? (plan ? "Materials" : "Practice") : `Level ${nodes[cur].n}` };
  /* Optional material isn't on the road (it read as a broken branch and pushed the stops down): Home's header
     carries it as an attachment chip instead. Required material stays a stop on the road. */
  /* Optional material: a small point beside the road (not on it, nothing shifts); also on Home's card. */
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
  if (node.look === "locked") return <Lock className="size-5.5 text-[#A8968A]" strokeWidth={2.4} aria-hidden="true" />;
  return <span className="text-[22px] leading-none">{node.n}</span>;
}

const COIN: Record<NodeLook, string> = { done: "coin-past", now: "coin-now", final: "coin-final", open: "coin-open", wait: "coin-wait", out: "coin-out", cert: "coin-open", certDone: "coin-gold", locked: "coin-out" };

/* ── The rail: every training on one road ────────────────────────────────────────────────────── */

/*
 * Home lays every assigned training out as one journey: each opens with a banner, its coins follow,
 * its certificate closes it, and the road runs on into the next. Nothing is gated between trainings:
 * any of them can be started; the order is just what's most pressing first. A training's page draws
 * the same road for that one training, without the banner.
 */

const BH = 72;    // a practice's section heading on Home (not the first: the header names it)
const GAP = 108;  // banner bottom → first coin centre: room for the "You're here" bubble
const HEAD = 96;  // no banner: top → first coin centre
const TAIL = 96;  // last coin → the next practice's section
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
    title: node.kind === "screen" ? "Start with a short call" : node.kind === "files" ? (node.key === "course" ? next.title : "Read your team's material") : node.kind === "cert" ? "Complete check-in" : node.look === "final" ? `Final assessment · level ${node.n}` : `Practise level ${node.n}`,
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
  /* Vertical only (scrollIntoView also slid the road sideways), and just past the practice's own heading,
     since the sticky header already names it. */
  const el = document.getElementById(`train-${id}`);
  if (!el) return;
  const root = scrollRoot();
  const hdr = document.querySelector<HTMLElement>("[data-practice-header]");
  const under = hdr ? hdr.getBoundingClientRect().bottom : root ? root.getBoundingClientRect().top : 0;
  const box = root ?? document.scrollingElement ?? document.documentElement;
  /* The desk's device mock is drawn scaled: on-screen distances are scrollTop × scale. */
  const scale = root ? root.getBoundingClientRect().height / root.clientHeight || 1 : 1;
  const dy = (el.getBoundingClientRect().bottom - under + 6) / scale;
  const from = box.scrollTop;
  box.scrollLeft = 0;
  box.scrollBy({ top: dy, behavior: "smooth" });
  /* Where smooth scrolling doesn't run (a hidden tab, some webviews), land there anyway. */
  window.setTimeout(() => { if (Math.abs(box.scrollTop - from) < 2 && Math.abs(dy) > 2) box.scrollTop = from + dy; }, 500);
}

/** A start or finish gate across the road: two posts, the banner, a chequered strip. Centred on x, top at y. */
function Gate({ x, y, label, color }: { x: number; y: number; label: string; color: string }) {
  const W2 = 96, H = 42;
  return (
    <g transform={`translate(${x - W2 / 2} ${y})`}>
      <rect x={0} y={0} width={6} height={H} rx={2} fill="#F2B33D" stroke="#C98A16" strokeWidth={1} />
      <rect x={W2 - 6} y={0} width={6} height={H} rx={2} fill="#F2B33D" stroke="#C98A16" strokeWidth={1} />
      <rect x={6} y={4} width={W2 - 12} height={18} fill={color} />
      <text x={W2 / 2} y={17} textAnchor="middle" fontSize={11} fontWeight={900} letterSpacing={1} fill="#fff" style={{ fontFamily: "inherit" }}>{label}</text>
      <rect x={6} y={24} width={W2 - 12} height={8} fill="url(#gate-check)" />
    </g>
  );
}

/** Where a practice's START gate and its optional-material point sit (the point: right, a little below the gate). */
function gateAndSide(s: { pts: { x: number; y: number }[]; cur: number }, w: number) {
  const p0 = s.pts[0];
  const gateTop = p0.y - (s.cur === 0 ? 104 : 92);
  return { gateTop, side: { x: w - 58, y: gateTop + 34 } };
}

/** Optional material beside the road: a small coin and a tag, off the path; tap to open the material. */
function SidePoint({ node, x, y, onPick }: { node: PathNode; x: number; y: number; onPick?: (node: PathNode) => boolean }) {
  return (
    <Link href={node.href} onClick={(e) => { if (onPick?.(node)) e.preventDefault(); }} aria-label={`Optional material: ${node.sub}`}
      className="absolute z-[4] flex flex-col items-center gap-1" style={{ left: x - 20, top: y - 20 }}>
      <span className={cn("grid size-10 place-items-center rounded-full ring-2 ring-dashed ring-[#E3B9A3]", node.look === "done" ? "bg-sage-bg text-ok" : "bg-card text-[#B5461A]")}>
        {node.look === "done" ? <Check className="size-4.5" strokeWidth={3} aria-hidden="true" /> : <BookOpen className="size-4.5" aria-hidden="true" />}
      </span>
      <span className="whitespace-nowrap rounded-full bg-card/90 px-2 py-0.5 text-[10px] font-extrabold text-[#B5461A] shadow-[0_4px_10px_-8px_rgba(79,52,34,.6)]">Material</span>
    </Link>
  );
}

/** A stop's one-line name on the road: what it is, not the whole title. */
function shortName(node: PathNode) {
  if (node.kind === "screen") return "Screening";
  if (node.kind === "cert") return "Complete";
  if (node.kind === "files") return node.key === "side" ? "Side quest" : "Material";
  return node.n ? `Level ${node.n}` : node.eyebrow;
}

/** A coin, its label, and the bubble over the one to do. */
function Stop({ node, x, y, w, now, bubble, onPick, start }: { node: PathNode; x: number; y: number; w: number; now: boolean; bubble?: string; onPick?: (node: PathNode) => boolean; start?: { href: string; screen: boolean; sub: string } }) {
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
          {node.star && node.look !== "done" && <span className="absolute -right-[7px] -top-[7px] grid size-6 place-items-center rounded-full bg-[#F2B33D] shadow-[0_2px_0_#C98A16,0_4px_10px_rgba(150,95,10,.4)]"><svg viewBox="0 0 24 24" className="size-3" fill="#fff" aria-hidden="true"><path d="M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.6 6.6 19.5l1.2-6L3.3 9.3l6.1-.7z" /></svg></span>}
        </span>
        {big && node.kind === "ob" && node.look === "now" && node.total ? (
          <span className="absolute -right-1.5 bottom-2 flex h-[22px] items-center rounded-full bg-card px-2 text-micro font-extrabold text-brand-deep shadow-[0_3px_8px_rgba(79,52,34,.25)]">{Math.round(((node.covered ?? 0) / Math.max(1, node.total ?? 1)) * 100)}%</span>
        ) : null}
      </Link>
      {/* Only the stop to do now gets the full card; the rest keep a one-line tag. Tap any stop for its details. */}
      {!now ? (
        <Link href={node.href} onClick={pick} className={cn("absolute flex -translate-y-1/2 items-center gap-1 whitespace-nowrap rounded-full bg-card/90 px-2.5 py-1 text-caption font-extrabold shadow-[0_6px_14px_-10px_rgba(79,52,34,.6)]",
          node.look === "done" ? "text-ink-4" : node.look === "certDone" ? "text-[#4E6B22]" : node.look === "final" ? "text-[#5B47C2]" : node.look === "wait" || node.look === "out" || node.look === "locked" ? "text-ink-4" : small ? "text-[#B5461A]" : "text-ink-2")}
          style={onRight ? { left: x + reach - 6, top: y + 2 } : { right: w - x + reach - 6, top: y + 2 }}>
          {shortName(node)}
          {node.kind === "ob" && node.look === "open" && <span className={cn("font-bold", node.covered ? "text-brand-deep" : "text-[#4E6B22]")}>· {node.sub}</span>}
        </Link>
      ) : (
        <div className={cn("path-tag z-[6] -translate-y-1/2", onRight ? "text-left" : "items-end text-right")}
          style={onRight ? { left: x + reach, top: y + (start ? 22 : 2), maxWidth: Math.min(240, w - x - reach - 2) } : { right: w - x + reach, top: y + (start ? 22 : 2), maxWidth: Math.min(small ? 172 : 240, x - reach - 2) }}>
          <Link href={node.href} onClick={pick} className={cn("flex max-w-full flex-col gap-0.5", onRight ? "items-start" : "items-end")}>
            <span className={cn("max-w-full truncate text-micro font-extrabold uppercase tracking-wider", now ? "text-brand-deep" : node.look === "final" ? "text-[#5B47C2]" : node.look === "done" ? "text-[#4E6B22]" : small ? "text-[#B5461A]" : "text-ink-3")}>{node.eyebrow}</span>
            <span className={cn("max-w-full truncate font-extrabold leading-snug text-ink", small ? "text-caption" : "text-body")}>{node.title}</span>
            {node.sub && <span className={cn("max-w-full truncate text-caption font-bold", node.subTone ?? "text-ink-3")}>{node.sub}</span>}
          </Link>
          {/* The step to do now starts from its own card, instead of a bar docked over the tabs. */}
          {start && (
            <Link href={start.href} onClick={pick} aria-label={`Start: ${node.title}`}
              className="focus-ring mt-1.5 flex h-9 items-center gap-1.5 self-stretch justify-center rounded-full bg-cta px-4 text-caption font-extrabold text-white transition-transform active:scale-95">
              {start.screen ? <Phone className="size-3.5" aria-hidden="true" /> : <Mic className="size-3.5" aria-hidden="true" />}Start
            </Link>
          )}
        </div>
      )}
    </>
  );
}

/**
 * Where one practice begins on Home: after the first, a divider and a section heading (which practice, its
 * status, its name), so each road reads as its own practice, not the next stretch of one long road.
 */
function Banner({ s, i, n }: { s: Section; i: number; n: number }) {
  const st = statusOf(s.p);
  return (
    <div id={`train-${s.p.id}`} className="absolute inset-x-0 z-[5] scroll-mt-[120px] desk:scroll-mt-[64px]" style={{ top: s.bannerTop, height: i > 0 ? BH : 0 }}>
      {i > 0 && (
        <Link href={`/rep/course/${s.c.id}`} className="flex h-full flex-col justify-end gap-0.5 border-t border-hair-2 pb-1">
          <span className={cn("flex items-center gap-1.5 text-micro font-extrabold uppercase tracking-wider", st.late ? "text-danger" : "text-ink-4")}>
            Practice {i + 1} of {n}<span aria-hidden="true">·</span>{st.late && <span className="size-1.5 rounded-full bg-danger" />}{st.text}
          </span>
          <span className="flex min-w-0 items-center gap-1 text-ink"><span className="truncate text-title font-extrabold tracking-tight">{s.c.title}</span><ChevronRight className="size-4.5 shrink-0 text-ink-3" aria-hidden="true" /></span>
        </Link>
      )}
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
  const sections: Section[] = items.map((it, idx) => {
    const b = buildNodes(it.c, it.p, ctx);
    const bannerTop = y;
    /* Each practice is its own road: a section heading (after the first), its START gate, its stops, its FINISH. */
    const top = banners ? y + (idx > 0 ? BH : 0) + GAP : y + (b.cur === 0 ? HEAD + 70 : HEAD + 30);
    const pts = b.nodes.map((_, i) => ({ x: Math.round(XS[i % XS.length] * w / W), y: top + i * STEP }));
    const bottom = pts[pts.length - 1].y + TAIL;
    y = bottom;
    return { ...it, ...b, bannerTop, pts, bottom };
  });
  const height = y - (banners ? 0 : TAIL - 70);
  /* One road through it all: under each banner, then its coins. */
  /* A road per practice: it stops at the finish, and the next practice starts its own. */
  const roads = sections.map((s) => s.pts);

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
          {roads.map((r, k) => <path key={`r${k}`} d={roadPath(r)} fill="none" stroke="#ECE4DE" strokeWidth={22} strokeLinecap="round" />)}
          {roads.map((r, k) => <path key={`d${k}`} d={roadPath(r)} fill="none" stroke="#D6CAC1" strokeWidth={4} strokeLinecap="round" strokeDasharray="0 14" />)}
          <defs>
            <pattern id="gate-check" width="8" height="8" patternUnits="userSpaceOnUse">
              <rect width="8" height="8" fill="#fff" /><rect width="4" height="4" fill="#1F3A5F" /><rect x="4" y="4" width="4" height="4" fill="#1F3A5F" />
            </pattern>
          </defs>
          {sections.map((s) => {
            const doneTo = s.cur < 0 ? s.pts.length - 1 : s.cur;
            /* A side quest hangs off the road after the first coin, on a dashed trail. */
            const sy = s.side ? s.pts[0].y + SIDE_Y : 0;
            return (
              <g key={s.p.id}>

                {doneTo > 0 && <>
                  <path d={roadPath(s.pts.slice(0, doneTo + 1))} fill="none" stroke="#D9DFCF" strokeWidth={22} strokeLinecap="round" />
                  {/* The road already walked: muted, no sparkle, so the eye goes to where you are. */}
                  <path d={roadPath(s.pts.slice(0, doneTo + 1))} fill="none" stroke="#fff" strokeWidth={4} strokeLinecap="round" strokeDasharray="0 14" opacity={0.6} />
                </>}
              </g>
            );
          })}
          {/* The start gate before each practice's first stop (its screening call), the finish gate before its certificate. */}
          {sections.map((s) => {
            const ci = s.nodes.findIndex((nd) => nd.kind === "cert");
            return (
              <g key={`gates-${s.p.id}`}>
                {s.pts[0] && (() => { const g = gateAndSide(s, w); return <>
                  {/* A dotted trail from the START gate to the optional material: a side quest, off the road. */}
                  <Gate x={s.pts[0].x} y={g.gateTop} label="START" color="#2E9E4F" />
                </>; })()}
                {ci >= 0 && <Gate x={s.pts[ci].x} y={s.pts[ci].y - 82} label="FINISH" color="#D62839" />}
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
                start={!dock && i === s.cur ? (() => { const b = barFor(s); return b ? { href: b.href, screen: b.screen, sub: b.sub } : undefined; })() : undefined}
                bubble={node.kind === "cert" || i === 0 ? undefined : s.p.id === shown?.p.id ? "You're here" : s.p.state === "not_started" ? "Start here" : "Up next"} />
            ))}
            {/* Optional material: top right, level with the START gate, clear of every stop and its card. */}
            {/* v1-hidden: the optional-material point beside the road; material lives on the practice card's chip. */}
          </div>
        ))}

        {/* First visit: what the circles mean, once. */}
        {tip && sections[0] && (
          <div className="absolute left-0 right-0 z-10 flex flex-col gap-1.5 rounded-[20px] bg-ink px-4 py-3.5 text-white shadow-float" style={{ top: sections[0].pts[0].y + 70 }}>
            <span className="absolute -top-2 left-[92px] size-4 rotate-45 rounded-[3px] bg-ink" />
            <span className="text-body font-extrabold">Each circle is a step</span>
            <span className="text-caption leading-snug text-white/80">Start with a short call. It sets your baseline and opens every level. Practise each one, pass its final, and you're checked in.</span>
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

/**
 * Home's header: the practice in view, how far along, and ▾ to jump to another. One slim row in place of the
 * old chip strip and banner card, so the road gets the screen.
 */
export function PracticeSwitcher({ items, selected, onSelect, onMaterial }: { items: TrainingItem[]; selected: string; onSelect: (id: string) => void; /** Open the practice's attached material. */ onMaterial?: (courseId: string) => void }) {
  const [all, setAll] = useState(false);
  const cur = items.find((x) => x.p.id === selected) ?? items[0];
  const st = statusOf(cur.p);
  const many = items.length > 1;
  const late = items.filter((x) => isOverdue(x.p)).length;
  const at = Math.max(0, items.findIndex((x) => x.p.id === cur.p.id));
  const optMods = materialOptional(cur.c, cur.p) ? pathModules(cur.p, cur.c) : [];
  const extra = optMods.length ? { total: optMods.length, done: pathProgress(cur.p, cur.c).modulesDone } : null;
  return (
    <>
      <div className="flex flex-col gap-1 py-2.5">
        {/* Which practice this is, of how many: a dot each (the one showing is long, overdue ones red). Tap to jump. */}
        {many && (
          <div className="flex items-center gap-2">
            <span className="text-micro font-extrabold uppercase tracking-wider text-ink-4">Practice {at + 1} of {items.length}</span>
            <span className="flex items-center gap-1" role="tablist" aria-label="Your practices">
              {items.map((x, k) => (
                <button key={x.p.id} type="button" role="tab" aria-selected={k === at} aria-label={`${x.c.title}${isOverdue(x.p) ? ", overdue" : ""}`} onClick={() => onSelect(x.p.id)}
                  className={cn("h-1.5 rounded-full transition-all", k === at ? "w-5 bg-ink" : "w-1.5", k !== at && (isOverdue(x.p) ? "bg-danger" : x.pct >= 100 ? "bg-[#7FB069]" : "bg-black/20"))} />
              ))}
            </span>
            {late - (st.late ? 1 : 0) > 0 && <span className="text-micro font-bold text-danger">{late - (st.late ? 1 : 0)} {st.late ? "more " : ""}overdue</span>}
          </div>
        )}
        <div className="flex items-center gap-2">
          <button type="button" disabled={!many} onClick={() => setAll(true)} aria-label={many ? `Showing ${cur.c.title}. See all practices` : cur.c.title}
            className="flex min-w-0 flex-1 items-center gap-1 text-left disabled:cursor-default">
            <span className="truncate text-title font-extrabold tracking-tight text-ink">{cur.c.title}</span>
            {many && <ChevronDown className="size-5 shrink-0 text-ink-3" aria-hidden="true" />}
          </button>
          <span className={cn("flex shrink-0 items-center gap-1 text-caption font-extrabold", st.late ? "text-danger" : "text-ink-3")}>{st.late && <span className="size-1.5 rounded-full bg-danger" />}{st.text}</span>
        </div>
        <div className="flex items-center gap-2.5">
          <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-black/[0.07]"><span className="block h-full rounded-full bg-brand transition-[width] duration-500" style={{ width: `${cur.pct}%` }} /></span>
          <span className="shrink-0 text-micro font-extrabold tabular-nums text-ink-3">{cur.pct}% done</span>
          {/* Optional material: an attachment on the practice, not a step on the road. */}
          {extra && (
            <button type="button" onClick={() => onMaterial?.(cur.c.id)} aria-haspopup="dialog" aria-label={`Optional material: ${extra.done} of ${extra.total} read`}
              className="flex h-6 shrink-0 items-center gap-1 rounded-full bg-card px-2 text-micro font-extrabold text-ink-2 ring-1 ring-hair-2 hover:bg-subtle">
              <Paperclip className="size-3" aria-hidden="true" />{extra.total} file{extra.total === 1 ? "" : "s"}{extra.done ? ` · ${extra.done} read` : ""}
            </button>
          )}
        </div>
      </div>
      <Sheet open={all} onClose={() => setAll(false)} title="Your practices">
        <ul className="flex flex-col gap-2.5 pb-2">
          {items.map(({ p, c, pct }) => {
            const on = p.id === cur.p.id;
            const s2 = statusOf(p);
            return (
              <li key={p.id}>
                <button type="button" onClick={() => { onSelect(p.id); setAll(false); }}
                  className={cn("flex w-full items-center gap-3 rounded-[22px] p-3 text-left", on ? "ring-2 ring-ink" : s2.late ? "bg-danger-bg/60 ring-2 ring-danger/30" : "bg-subtle/70")}>
                  <Ring pct={pct} size={46} />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-body-lg font-extrabold text-ink">{c.title}</span>
                    <span className={cn("text-caption font-bold", s2.late ? "text-danger" : "text-ink-3")}>{s2.text} · {pct}%</span>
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

/** What a practice's hero card button does next, from its road: the label, and either a stop to open or a link. */
function ctaFor(c: Course, p: Progress, b: ReturnType<typeof buildNodes>): { label: string; next: string; node?: PathNode; href?: string; disabled?: boolean } {
  const r = ctaRaw(c, p, b);
  const next = r.disabled ? r.label : r.node?.kind === "screen" ? "Screening call" : r.label === "Read the material" ? "Read the material" : r.node?.kind === "ob" ? `${r.label.startsWith("Complete") ? "Final · " : r.label.startsWith("Retry") ? "Retry · " : ""}Level ${r.node.n}` : r.label;
  return { ...r, next };
}
function ctaRaw(c: Course, p: Progress, b: ReturnType<typeof buildNodes>): { label: string; node?: PathNode; href?: string; disabled?: boolean } {
  const base = `/rep/course/${c.id}`;
  if (p.state === "certified") return { label: "View practice", href: base };
  const n = b.cur >= 0 ? b.nodes[b.cur] : undefined;
  if (!n) {
    const wait = b.nodes.find((x) => x.look === "wait");
    return wait ? { label: wait.sub.replace(/^Retry from/, "Retry from"), disabled: true } : { label: "View practice", href: base };
  }
  if (n.kind === "screen") return { label: "Start screening", node: n };
  if (n.kind === "files") return { label: "Read the material", href: n.href };
  if (n.kind === "cert") return { label: "Complete the practice", href: n.href };
  if (n.look === "final") return { label: `${n.retry ? "Retry" : "Complete"} level ${n.n}`, node: n };
  return { label: n.covered ? `Practise level ${n.n}` : `Start level ${n.n}`, node: n };
}

/**
 * Home's top: a hero card per practice, side by side (swipe or tap one to show its road). Name, status,
 * how far along, its material, and one button for whatever comes next. Pinned while the road scrolls.
 */
export function HeroCarousel({ items, selected, onSelect, onPick, onMaterial }: {
  items: TrainingItem[]; selected: string; onSelect: (id: string) => void;
  /** Open a stop's sheet on Home (screening, an objective). */ onPick: (node: PathNode) => boolean;
  /** Open a practice's material sheet. */ onMaterial: (courseId: string) => void;
}) {
  const ctx = useNodeCtx();
  const router = useRouter();
  const row = useRef<HTMLDivElement>(null);
  const settle = useRef<number | undefined>(undefined);
  const sel = useRef(selected);
  sel.current = selected;
  /* The road moved on to another practice: bring its card into view. */
  useEffect(() => {
    const r = row.current, el = r?.querySelector<HTMLElement>(`[data-card="${selected}"]`);
    if (r && el) r.scrollTo({ left: el.offsetLeft - r.offsetLeft - 16, behavior: "smooth" });
  }, [selected]);
  /* A swipe that settles on another card shows that practice. */
  const onScroll = () => {
    window.clearTimeout(settle.current);
    settle.current = window.setTimeout(() => {
      const r = row.current;
      if (!r) return;
      const mid = r.getBoundingClientRect().left + r.getBoundingClientRect().width / 2;
      let best: string | null = null, gap = Infinity;
      r.querySelectorAll<HTMLElement>("[data-card]").forEach((el) => { const b = el.getBoundingClientRect(); const d = Math.abs(b.left + b.width / 2 - mid); if (d < gap) { gap = d; best = el.dataset.card ?? null; } });
      if (best && best !== sel.current) onSelect(best);
    }, 140);
  };
  return (
    <div ref={row} onScroll={onScroll} className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-3 pt-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" role="tablist" aria-label="Your practices">
      {items.map(({ p, c, pct }, i) => {
        const on = p.id === selected;
        const st = statusOf(p);
        const b = buildNodes(c, p, ctx);
        const cta = ctaFor(c, p, b);
        const mods = pathModules(p, c);
        const optional = materialOptional(c, p);
        const read = pathProgress(p, c).modulesDone;
        const go = () => { if (cta.disabled) return; if (cta.node && onPick(cta.node)) return; const href = cta.href ?? cta.node?.href; if (href) router.push(href); };
        return (
          <div key={p.id} data-card={p.id} role="tab" aria-selected={on} tabIndex={0} onClick={() => !on && onSelect(p.id)}
            className={cn("flex w-[86%] max-w-[360px] shrink-0 snap-center flex-col gap-2.5 rounded-[26px] bg-card p-4 shadow-[0_14px_30px_-18px_rgba(79,52,34,.6)] transition-all", on ? "ring-2 ring-ink" : "opacity-80 ring-1 ring-hair")}>
            <span className="flex items-center gap-2">
              <span className="text-micro font-extrabold uppercase tracking-wider text-ink-4">Practice {i + 1} of {items.length}</span>
              <span className={cn("ml-auto flex h-[22px] shrink-0 items-center gap-1 rounded-full px-2 text-micro font-extrabold", st.late ? "bg-danger-bg text-danger" : "bg-subtle text-ink-3")}>
                {st.late && <span className="size-1.5 rounded-full bg-danger" />}{st.late && p.dueAt ? `Overdue since ${fmtDate(p.dueAt)}` : st.text}
              </span>
            </span>
            <span className="line-clamp-2 text-title font-extrabold leading-tight tracking-tight text-ink">{c.title}</span>
            <span className="flex items-center gap-2.5">
              <span className="h-2 flex-1 overflow-hidden rounded-full bg-black/[0.07]"><span className="block h-full rounded-full bg-brand transition-[width] duration-500" style={{ width: `${pct}%` }} /></span>
              <span className="shrink-0 text-caption font-extrabold tabular-nums text-ink-3">{pct}% complete</span>
            </span>
            {mods.length > 0 && (
              <button type="button" onClick={(e) => { e.stopPropagation(); onMaterial(c.id); }} aria-haspopup="dialog"
                className="flex items-center gap-3 rounded-[16px] bg-subtle/80 px-3 py-2 text-left transition-colors hover:bg-subtle">
                <span className="grid size-9 shrink-0 place-items-center rounded-[12px] bg-sun-bg text-warn"><Paperclip className="size-4" aria-hidden="true" /></span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="text-body font-extrabold text-ink">Material</span>
                  <span className="text-caption font-semibold text-ink-3">{mods.length} file{mods.length === 1 ? "" : "s"} · {read} read</span>
                </span>
                <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-micro font-extrabold", optional ? "bg-card text-ink-3" : "bg-tint text-brand-deep")}>{optional ? "Optional" : "Required"}</span>
                <ChevronRight className="size-4 shrink-0 text-ink-4" aria-hidden="true" />
              </button>
            )}
            <button type="button" disabled={cta.disabled} onClick={(e) => { e.stopPropagation(); if (!on) onSelect(p.id); go(); }}
              className="focus-ring flex h-12 items-center justify-center gap-2 rounded-full bg-cta px-5 text-body-lg font-extrabold text-white transition-transform active:scale-95 disabled:bg-subtle disabled:text-ink-3">
              {cta.node?.kind === "screen" ? <Phone className="size-4" aria-hidden="true" /> : cta.disabled ? <Clock className="size-4" aria-hidden="true" /> : <Mic className="size-4" aria-hidden="true" />}{cta.label}
            </button>
          </div>
        );
      })}
    </div>
  );
}

/** Home's assigned practices, most pressing first (overdue, then soonest due). The Practice tab lists the same ones, in the same order. */
export function practiceItems(active: Progress[], courseOf: (p: Progress) => Course): TrainingItem[] {
  const due = (p: Progress) => (p.dueAt ? new Date(p.dueAt).getTime() : Infinity);
  return active.filter((p) => !opensLater(p) || isAssigned(p))
    .map((p) => ({ p, c: courseOf(p), pct: pathProgress(p, courseOf(p)).overall }))
    .sort((a, b) => Number(isOverdue(b.p)) - Number(isOverdue(a.p)) || due(a.p) - due(b.p));
}

/**
 * One practice card: progress ring, name, tags, where it stands, its material and the next step as a labelled button.
 * Home shows it in a slider (one tag, fixed height); the Practice tab stacks them and shows every tag.
 */
export function PracticeCard({ item: { p, c, pct }, on, open, onClick, onMaterial, onPick, allTags, tab, className }: {
  item: TrainingItem; on?: boolean; open?: boolean; onClick: () => void; onMaterial: () => void;
  onPick: (node: PathNode) => boolean; allTags?: boolean; tab?: boolean; className?: string;
}) {
  const ctx = useNodeCtx();
  const router = useRouter();
  const st = statusOf(p);
  const b = buildNodes(c, p, ctx);
  const cta = ctaFor(c, p, b);
  const optional = materialOptional(c, p);
  const mods = pathModules(p, c);
  const read = mods.length ? pathProgress(p, c).modulesDone : 0;
  const tags = allTags ? c.tags ?? [] : (c.tags ?? []).slice(0, 1);
  const go = () => { if (cta.disabled) return; if (cta.node && onPick(cta.node)) return; const href = cta.href ?? cta.node?.href; if (href) router.push(href); };
  const status = (
    <span className={cn("flex min-w-0 items-center gap-1 truncate text-caption font-bold", st.late ? "text-danger" : "text-ink-3")}>
      {st.late && <span className="size-1.5 shrink-0 rounded-full bg-danger" />}<span className="truncate">{st.late && p.dueAt ? `Overdue since ${fmtDate(p.dueAt)}` : st.text}</span>
    </span>
  );
  return (
    <div data-card={p.id} role={tab ? "tab" : "link"} aria-selected={tab ? on : undefined} aria-expanded={tab && on ? open : undefined} tabIndex={0}
      onClick={onClick} onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); onClick(); } }}
      className={cn("relative flex cursor-pointer flex-col justify-between gap-2.5 rounded-[22px] bg-card px-3.5 py-3 transition-shadow", className)}>
      <span className="flex items-center gap-3">
        <svg width="46" height="46" viewBox="0 0 46 46" className="shrink-0 text-ink" aria-label={`${pct}% complete`} role="img">
          <circle cx="23" cy="23" r="19" fill="none" stroke="#EDE5DF" strokeWidth="5" />
          <circle cx="23" cy="23" r="19" fill="none" stroke="var(--color-brand)" strokeWidth="5" strokeLinecap="round" strokeDasharray={2 * Math.PI * 19} strokeDashoffset={2 * Math.PI * 19 * (1 - pct / 100)} transform="rotate(-90 23 23)" />
          <text x="23" y="27" textAnchor="middle" fontSize="11" fontWeight="800" fill="currentColor">{pct}%</text>
        </svg>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className={cn("text-body-lg font-extrabold leading-tight text-ink", !allTags && "truncate")}>{c.title}</span>
          {allTags ? (
            <>
              {tags.length > 0 && <span className="flex flex-wrap gap-1" aria-label="Tags">{tags.map((t) => <span key={t} className="rounded-full bg-subtle px-2 py-0.5 text-micro font-bold text-ink-2">{t}</span>)}</span>}
              {status}
            </>
          ) : (
            <span className="flex min-w-0 items-center gap-1.5">
              {tags[0] && <span className="shrink-0 rounded-full bg-subtle px-2 py-0.5 text-micro font-bold text-ink-2">{tags[0]}</span>}
              {status}
            </span>
          )}
        </span>
        {tab ? <ChevronDown className={cn("size-4 shrink-0 text-ink-4 transition-transform", open && "rotate-180")} aria-hidden="true" />
          : <ChevronRight className="size-4 shrink-0 text-ink-4" aria-hidden="true" />}
      </span>
      <span className="flex items-center gap-2">
        {/* One width for the material chip, files or none, so the main button lines up on every card. */}
        {mods.length > 0 ? (
          <button type="button" onClick={(e) => { e.stopPropagation(); onMaterial(); }} aria-haspopup="dialog" aria-label={`${optional ? "Optional" : "Required"} material: ${read} of ${mods.length} read`}
            className={cn("flex h-9 w-[104px] shrink-0 items-center justify-center gap-1 rounded-full px-2 text-micro font-extrabold", optional ? "bg-sun-bg text-warn" : "bg-tint text-brand-deep")}>
            <Paperclip className="size-3.5 shrink-0" aria-hidden="true" />{mods.length} · {optional ? "Optional" : "Required"}
          </button>
        ) : (
          <span className="flex h-9 w-[104px] shrink-0 items-center justify-center gap-1 rounded-full bg-subtle px-2 text-micro font-bold text-ink-3">
            <Paperclip className="size-3.5 shrink-0" aria-hidden="true" />No material
          </span>
        )}
        <button type="button" disabled={cta.disabled} onClick={(e) => { e.stopPropagation(); go(); }}
          className="focus-ring flex h-9 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-full bg-cta px-3.5 text-caption font-extrabold text-white transition-transform active:scale-95 disabled:bg-subtle disabled:text-ink-3">
          {cta.disabled ? <Clock className="size-3.5 shrink-0" aria-hidden="true" /> : cta.node?.kind === "screen" ? <Phone className="size-3.5 shrink-0" aria-hidden="true" /> : /material/i.test(cta.label) ? <BookOpen className="size-3.5 shrink-0" aria-hidden="true" /> : <Play className="size-3.5 shrink-0 fill-current" aria-hidden="true" />}
          <span className="truncate">{cta.label}</span>
        </button>
      </span>
    </div>
  );
}

/**
 * The Practice tab's card: the practice at a glance (progress, name, its drug or area, how many objectives and files,
 * where it stands), and a footer inside the card naming the next step with one button to take it.
 * The card opens the practice; the footer's button runs the step.
 */
export function PracticeListCard({ item: { p, c, pct }, onOpen, onMaterial, onPick }: {
  item: TrainingItem; onOpen: () => void; onMaterial: () => void; onPick: (node: PathNode) => boolean;
}) {
  const ctx = useNodeCtx();
  const router = useRouter();
  const st = statusOf(p);
  const b = buildNodes(c, p, ctx);
  const cta = ctaFor(c, p, b);
  const mods = pathModules(p, c);
  const optional = materialOptional(c, p);
  const obs = b.nodes.filter((n) => n.kind === "ob").length;
  const now = b.cur >= 0 ? b.nodes[b.cur] : undefined;
  const go = () => { if (cta.disabled) return; if (cta.node && onPick(cta.node)) return; const href = cta.href ?? cta.node?.href; if (href) router.push(href); };
  const cert = p.state === "certified";
  /* The button's words: start the screening call, then continue whatever is next, until it's done and dusted. */
  const action: { label: string; cls: string; icon: React.ReactNode } = cert
    ? { label: "Done and dusted!", cls: "bg-sage-bg text-ok", icon: <Trophy className="size-4 shrink-0" aria-hidden="true" /> }
    : cta.disabled ? { label: cta.label, cls: "bg-subtle text-ink-3", icon: <Clock className="size-4 shrink-0" aria-hidden="true" /> }
    : now?.kind === "screen" ? { label: `${p.screeningPart?.length ? "Continue" : "Start"} Screening Call`, cls: "bg-brand text-white", icon: <Phone className="size-4 shrink-0" aria-hidden="true" /> }
    : { label: now?.kind === "files" ? "Continue Read Materials" : now?.kind === "ob" ? `${now.look === "final" && now.retry ? "Retry" : "Continue"} Level ${now.n} ${now.look === "final" ? "Assessment" : "Practice"}` : now?.kind === "cert" ? "Continue to Complete" : cta.label,
        cls: "bg-cta text-white", icon: now?.kind === "files" ? <BookOpen className="size-4 shrink-0" aria-hidden="true" /> : <Play className="size-4 shrink-0 fill-current" aria-hidden="true" /> };
  const chip = "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-micro font-bold";
  return (
    <div data-card={p.id} className={cn("overflow-hidden rounded-[22px] bg-card ring-1", st.late ? "ring-danger-line" : "ring-hair")}>
      <div role="link" tabIndex={0} onClick={onOpen} onKeyDown={(e) => { if (e.target === e.currentTarget && e.key === "Enter") onOpen(); }} className="focus-ring flex w-full cursor-pointer items-start gap-3 px-3.5 pb-3 pt-3.5 text-left">
        <span className="flex min-w-0 flex-1 flex-col gap-1.5">
          <span className="text-body-lg font-extrabold leading-tight text-ink">{c.title}</span>
          <span className="flex flex-wrap items-center gap-1">
            {(c.tags ?? []).map((t) => <span key={t} className={cn(chip, "bg-subtle text-ink-2")}>{t}</span>)}
            {obs > 0 && <span className={cn(chip, "bg-subtle text-ink-2")}><Flag className="size-3" aria-hidden="true" />{obs} level{obs === 1 ? "" : "s"}</span>}
            {mods.length > 0 && (
              <span role="button" tabIndex={0} aria-haspopup="dialog" aria-label={`${optional ? "Optional" : "Required"} material: ${mods.length} files`}
                onClick={(e) => { e.stopPropagation(); onMaterial(); }} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopPropagation(); onMaterial(); } }}
                className={cn(chip, "cursor-pointer", optional ? "bg-sun-bg text-warn" : "bg-tint text-brand-deep")}>
                <Paperclip className="size-3" aria-hidden="true" />{mods.length} file{mods.length === 1 ? "" : "s"}{optional ? "" : " · required"}
              </span>
            )}
          </span>
          <span className={cn("flex items-center gap-1 text-caption font-bold", st.late ? "text-danger" : "text-ink-3")}>
            {st.late && <span className="size-1.5 shrink-0 rounded-full bg-danger" />}{st.late && p.dueAt ? `Overdue since ${fmtDate(p.dueAt)}` : st.text}
          </span>
        </span>
        <svg width="46" height="46" viewBox="0 0 46 46" className="shrink-0 text-ink" aria-label={`${pct}% complete`} role="img">
          <circle cx="23" cy="23" r="19" fill="none" stroke="#EDE5DF" strokeWidth="5" />
          <circle cx="23" cy="23" r="19" fill="none" stroke="var(--color-brand)" strokeWidth="5" strokeLinecap="round" strokeDasharray={2 * Math.PI * 19} strokeDashoffset={2 * Math.PI * 19 * (1 - pct / 100)} transform="rotate(-90 23 23)" />
          <text x="23" y="27" textAnchor="middle" fontSize="11" fontWeight="800" fill="currentColor">{pct}%</text>
        </svg>
      </div>
      {/* One full-width button says what's next and takes it. Its colour says where you are: start (orange), continue (brown), done (green). */}
      <div className="px-3.5 pb-3.5 pt-1">
        <button type="button" onClick={cert ? onOpen : go} disabled={cta.disabled} aria-label={action.label}
          className={cn("focus-ring flex h-11 w-full min-w-0 items-center justify-center gap-2 rounded-full px-4 text-body font-extrabold transition-transform active:scale-[.98] disabled:active:scale-100", action.cls)}>
          {action.icon}<span className="truncate">{action.label}</span>
        </button>
      </div>
    </div>
  );
}

/**
 * Home's top: a pinned row of compact practice cards, all one height, side by side. Front: name, % complete, the
 * optional material (when there is any) and the next-step button. Tap the card in view to open its details below
 * the row (status, material, steps); tap again or scroll the road to close. Swipe to change practice.
 */
export function PracticeCards({ items, selected, onSelect, onPick, onMaterial }: {
  items: TrainingItem[]; selected: string; onSelect: (id: string) => void;
  onPick: (node: PathNode) => boolean; onMaterial: (courseId: string) => void;
}) {
  const ctx = useNodeCtx();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const row = useRef<HTMLDivElement>(null);
  const settle = useRef<number | undefined>(undefined);
  const sel = useRef(selected);
  sel.current = selected;
  /* The road moved on to another practice: bring its card into view. */
  useEffect(() => {
    const r = row.current, el = r?.querySelector<HTMLElement>(`[data-card="${selected}"]`);
    if (r && el) r.scrollTo({ left: el.offsetLeft - r.offsetLeft - 16, behavior: "smooth" });
  }, [selected]);
  /* Scrolling the road closes the details. */
  useEffect(() => {
    if (!open) return;
    const root = document.getElementById("rep-scroll") ?? window;
    const from = root instanceof Window ? root.scrollY : root.scrollTop;
    const onScroll = () => { const now = root instanceof Window ? root.scrollY : root.scrollTop; if (Math.abs(now - from) > 24) setOpen(false); };
    root.addEventListener("scroll", onScroll, { passive: true });
    return () => root.removeEventListener("scroll", onScroll);
  }, [open]);
  const onRowScroll = () => {
    window.clearTimeout(settle.current);
    settle.current = window.setTimeout(() => {
      const r = row.current;
      if (!r) return;
      const box = r.getBoundingClientRect(), mid = box.left + box.width / 2;
      let best: string | null = null, gap = Infinity;
      r.querySelectorAll<HTMLElement>("[data-card]").forEach((el) => { const b = el.getBoundingClientRect(); const d = Math.abs(b.left + b.width / 2 - mid); if (d < gap) { gap = d; best = el.dataset.card ?? null; } });
      if (best && best !== sel.current) { setOpen(false); onSelect(best); }
    }, 140);
  };
  const cur = items.find((x) => x.p.id === selected) ?? items[0];
  const curB = buildNodes(cur.c, cur.p, ctx);
  const curMods = pathModules(cur.p, cur.c);
  const curSt = statusOf(cur.p);

  return (
    <div className="flex flex-col">
      <div ref={row} onScroll={onRowScroll} className="-mx-4 flex snap-x snap-mandatory gap-2.5 overflow-x-auto px-4 py-2.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" role="tablist" aria-label="Your practices">
        {items.map((it) => {
          const on = it.p.id === selected;
          return (
            <PracticeCard key={it.p.id} item={it} on={on} open={on && open} onClick={() => (on ? setOpen(!open) : (setOpen(false), onSelect(it.p.id)))}
              onMaterial={() => onMaterial(it.c.id)} onPick={(nd) => { if (!on) onSelect(it.p.id); return onPick(nd); }}
              className={cn("h-[112px] w-[86%] max-w-[350px] shrink-0 snap-center", on ? "shadow-[0_10px_24px_-14px_rgba(79,52,34,.7)] ring-2 ring-ink" : "ring-1 ring-hair")} tab />
          );
        })}
      </div>

      {/* The card in view, opened: status, its material, its steps. */}
      {open && (
        <div className="mb-2 flex flex-col gap-3 rounded-[22px] bg-card p-3.5 shadow-[0_10px_24px_-16px_rgba(79,52,34,.6)] ring-1 ring-hair">
          <span className={cn("flex items-center gap-1.5 text-caption font-bold", curSt.late ? "text-danger" : "text-ink-3")}>
            {curSt.late && <span className="size-1.5 rounded-full bg-danger" />}{curSt.late && cur.p.dueAt ? `Overdue since ${fmtDate(cur.p.dueAt)}` : curSt.text}
          </span>
          {curMods.length > 0 && (
            <button type="button" onClick={() => onMaterial(cur.c.id)} aria-haspopup="dialog" className="flex items-center gap-3 rounded-[16px] bg-subtle/80 px-3 py-2.5 text-left hover:bg-subtle">
              <span className="grid size-9 shrink-0 place-items-center rounded-[12px] bg-sun-bg text-warn"><Paperclip className="size-4" aria-hidden="true" /></span>
              <span className="flex min-w-0 flex-1 flex-col"><span className="text-body font-extrabold text-ink">Material</span><span className="text-caption font-semibold text-ink-3">{curMods.length} file{curMods.length === 1 ? "" : "s"} · {pathProgress(cur.p, cur.c).modulesDone} read</span></span>
              <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-micro font-extrabold", materialOptional(cur.c, cur.p) ? "bg-card text-ink-3" : "bg-tint text-brand-deep")}>{materialOptional(cur.c, cur.p) ? "Optional" : "Required"}</span>
              <ChevronRight className="size-4 shrink-0 text-ink-4" aria-hidden="true" />
            </button>
          )}
          <div className="flex flex-col gap-1">
            <span className="text-micro font-extrabold uppercase tracking-wider text-ink-4">Steps</span>
            {curB.nodes.map((nd, k) => (
              <button key={nd.key} type="button" onClick={() => { setOpen(false); if (onPick(nd)) return; router.push(nd.href); }}
                className={cn("flex items-center gap-3 rounded-[14px] px-2 py-1.5 text-left hover:bg-subtle", k === curB.cur && "bg-tint/60")}>
                <span className={cn("grid size-7 shrink-0 place-items-center rounded-full text-micro font-extrabold",
                  nd.look === "done" || nd.look === "certDone" ? "bg-sage-bg text-ok" : nd.look === "locked" || nd.look === "out" ? "bg-subtle text-ink-4" : k === curB.cur ? "bg-brand text-white" : "bg-subtle text-ink-2")}>
                  {nd.look === "done" || nd.look === "certDone" ? <Check className="size-3.5" strokeWidth={3} aria-hidden="true" /> : nd.look === "locked" ? <Lock className="size-3" aria-hidden="true" /> : nd.kind === "cert" ? <Trophy className="size-3.5" aria-hidden="true" /> : nd.kind === "screen" ? <Phone className="size-3" aria-hidden="true" /> : nd.n ?? "•"}
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-body font-bold text-ink">{nd.kind === "ob" ? `${shortName(nd)} · ${nd.title}` : nd.kind === "cert" ? "Complete" : nd.title}</span>
                  <span className={cn("truncate text-caption font-semibold", nd.subTone ?? "text-ink-3")}>{nd.sub}</span>
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * The top of a practice's own page (it scrolls, so it can say more than Home's card): progress, status, the
 * steps at a glance, the material, the rules, and the button for what's next. The road follows below it.
 */
export function PracticeOverview({ c, p, rules, onPick, onMaterial }: { c: Course; p: Progress; rules: string[]; onPick: (node: PathNode) => boolean; onMaterial: () => void }) {
  const ctx = useNodeCtx();
  const router = useRouter();
  const b = buildNodes(c, p, ctx);
  const cta = ctaFor(c, p, b);
  const st = statusOf(p);
  const pct = pathProgress(p, c).overall;
  const done = b.nodes.filter((x) => x.look === "done" || x.look === "certDone").length;
  const obs = b.nodes.filter((x) => x.kind === "ob");
  const obsPassed = obs.filter((x) => x.look === "done").length;
  const screen = b.nodes.find((x) => x.kind === "screen");
  const files = b.nodes.find((x) => x.kind === "files");
  const mods = pathModules(p, c);
  const optional = materialOptional(c, p);
  const read = pathProgress(p, c).modulesDone;
  const go = () => { if (cta.disabled) return; if (cta.node && onPick(cta.node)) return; const href = cta.href ?? cta.node?.href; if (href) router.push(href); };
  const r = 30, full = 2 * Math.PI * r;
  const chip = (label: string, state: "done" | "now" | "todo") => (
    <span key={label} className={cn("flex items-center gap-1 rounded-full px-2.5 py-1 text-micro font-extrabold", state === "done" ? "bg-sage-bg text-ok" : state === "now" ? "bg-tint text-brand-deep" : "bg-subtle text-ink-3")}>
      {state === "done" && <Check className="size-3" strokeWidth={3} aria-hidden="true" />}{label}
    </span>
  );
  return (
    <section aria-label="Your progress" className="flex flex-col gap-3.5 rounded-[26px] bg-card p-4 shadow-[0_14px_30px_-20px_rgba(79,52,34,.6)] ring-1 ring-hair">
      <div className="flex items-center gap-4">
        <svg width="72" height="72" viewBox="0 0 72 72" className="shrink-0" aria-hidden="true">
          <circle cx="36" cy="36" r={r} fill="none" stroke="#EDE5DF" strokeWidth="7" />
          <circle cx="36" cy="36" r={r} fill="none" stroke="var(--color-brand)" strokeWidth="7" strokeLinecap="round" strokeDasharray={full} strokeDashoffset={full * (1 - pct / 100)} transform="rotate(-90 36 36)" />
          <text x="36" y="41" textAnchor="middle" fontSize="16" fontWeight="800" fill="currentColor" className="text-ink">{pct}%</text>
        </svg>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="text-title font-extrabold leading-tight text-ink">{pct}% complete</span>
          <span className="text-caption font-semibold text-ink-3">{done} of {b.nodes.length} steps done</span>
          <span className={cn("flex items-center gap-1 self-start rounded-full px-2 py-0.5 text-micro font-extrabold", st.late ? "bg-danger-bg text-danger" : "bg-subtle text-ink-3")}>
            {st.late && <span className="size-1.5 rounded-full bg-danger" />}{st.late && p.dueAt ? `Overdue since ${fmtDate(p.dueAt)}` : st.text}
          </span>
        </div>
      </div>
      {/* The steps at a glance */}
      <div className="flex flex-wrap gap-1.5">
        {screen && chip("Screening", screen.look === "done" ? "done" : "now")}
        {files && chip("Material", files.look === "done" ? "done" : b.cur >= 0 && b.nodes[b.cur] === files ? "now" : "todo")}
        {obs.length > 0 && chip(`Levels ${obsPassed}/${obs.length}`, obsPassed === obs.length ? "done" : obs.some((x) => x.look !== "locked") ? "now" : "todo")}
        {chip(p.state === "certified" ? "Completed" : "Complete", p.state === "certified" ? "done" : "todo")}
      </div>
      {mods.length > 0 && (
        <button type="button" onClick={onMaterial} aria-haspopup="dialog" className="flex items-center gap-3 rounded-[16px] bg-subtle/80 px-3 py-2.5 text-left hover:bg-subtle">
          <span className="grid size-9 shrink-0 place-items-center rounded-[12px] bg-sun-bg text-warn"><Paperclip className="size-4" aria-hidden="true" /></span>
          <span className="flex min-w-0 flex-1 flex-col"><span className="text-body font-extrabold text-ink">Material</span><span className="text-caption font-semibold text-ink-3">{mods.length} file{mods.length === 1 ? "" : "s"} · {read} read</span></span>
          <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-micro font-extrabold", optional ? "bg-card text-ink-3" : "bg-tint text-brand-deep")}>{optional ? "Optional" : "Required"}</span>
          <ChevronRight className="size-4 shrink-0 text-ink-4" aria-hidden="true" />
        </button>
      )}
      {rules.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-micro font-extrabold uppercase tracking-wider text-ink-4">Rules</span>
          {rules.map((x) => <span key={x} className="rounded-full bg-subtle px-2.5 py-1 text-micro font-bold text-ink-2">{x}</span>)}
        </div>
      )}
      <button type="button" disabled={cta.disabled} onClick={go}
        className="focus-ring flex h-12 items-center justify-center gap-2 rounded-full bg-cta px-5 text-body-lg font-extrabold text-white transition-transform active:scale-95 disabled:bg-subtle disabled:text-ink-3">
        {cta.node?.kind === "screen" ? <Phone className="size-4" aria-hidden="true" /> : cta.disabled ? <Clock className="size-4" aria-hidden="true" /> : <Mic className="size-4" aria-hidden="true" />}{cta.label}
      </button>
    </section>
  );
}

/** A practice's optional material as a small attachment chip ("📎 2 files"); opens its sheet. Nothing when there's none. */
export function FilesChip({ c, p, onOpen }: { c: Course; p: Progress; onOpen: () => void }) {
  const mods = materialOptional(c, p) ? pathModules(p, c) : [];
  if (!mods.length) return null;
  const done = pathProgress(p, c).modulesDone;
  return (
    <button type="button" onClick={onOpen} aria-haspopup="dialog" aria-label={`Optional material for ${c.title}: ${done} of ${mods.length} read`}
      className="flex h-7 shrink-0 items-center gap-1 rounded-full bg-card px-2.5 text-micro font-extrabold text-ink-2 ring-1 ring-hair-2 hover:bg-subtle">
      <Paperclip className="size-3" aria-hidden="true" />{mods.length} file{mods.length === 1 ? "" : "s"}{done ? ` · ${done} read` : ""}
    </button>
  );
}

/** Home's top strip (back again): every practice as a chip, the one showing lifted and dark. Every training on the list as a chip, the one showing lifted and dark; past three, a "+N" opens them all. */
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
      <div ref={strip} className="-mx-4 flex items-center gap-2 overflow-x-auto px-4 pb-3.5 pt-3 [&>:first-child]:ml-auto [&>:last-child]:mr-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" role="tablist" aria-label="Your practices">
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
          <button type="button" onClick={() => setAll(true)} aria-label={`All ${items.length} practices`} className="flex h-12 shrink-0 items-center rounded-[18px] bg-card/70 px-1.5 ring-1 ring-hair">
            <span className="grid size-9 place-items-center rounded-full bg-subtle text-caption font-extrabold text-ink-2">+{items.length - 3}</span>
          </button>
        )}
      </div>
      <Sheet open={all} onClose={() => setAll(false)} title="Your practices">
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
/** The two things a rep can always do: ask the AI expert, or rehearse privately. Same tiles, near the top, on every Home case. */
export function HelpTiles() {
  const launch = useCopilot((x) => x.launch);
  const asks = ["What's new on Lumora?", "The cost objection"];
  return (
    <div className="grid grid-cols-2 gap-2.5">
      {/* Ask: a little conversation, so it reads as "talk to an expert" */}
      <div role="button" tabIndex={0} onClick={() => launch({ mode: "chat" })} onKeyDown={(e) => { if (e.key === "Enter") launch({ mode: "chat" }); }}
        className="relative flex min-h-[200px] cursor-pointer flex-col justify-between gap-3 overflow-hidden rounded-[24px] bg-gradient-to-br from-[#B5A6FA] to-[#8C76E6] p-3.5 text-white shadow-soft transition-transform active:scale-[0.98]">
        <span className="pointer-events-none absolute -right-8 -top-10 size-28 rounded-full bg-white/15 blur-xl" aria-hidden="true" />
        <span className="relative flex flex-col gap-1.5" aria-hidden="true">
          <span className="self-end rounded-[14px_14px_4px_14px] bg-white px-2.5 py-1.5 text-micro font-bold text-[#5B47C2]">How do I dose it?</span>
          <span className="flex items-start gap-1.5">
            <span className="grid size-6 shrink-0 place-items-center rounded-full bg-white/25"><AgentIcon className="size-3.5" /></span>
            <span className="rounded-[4px_14px_14px_14px] bg-white/20 px-2.5 py-1.5 text-micro font-semibold leading-snug">Every 2 weeks, after the loading dose…</span>
          </span>
        </span>
        <span className="relative flex flex-col gap-1.5">
          <span className="flex flex-col"><span className="text-body-lg font-extrabold leading-tight">Ask anything</span><span className="text-micro font-semibold text-white/85">Your AI expert on your products</span></span>
          <span className="flex flex-wrap gap-1">
            {asks.map((q) => <button key={q} type="button" onClick={(e) => { e.stopPropagation(); launch({ mode: "chat", ask: q }); }} className="rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-bold">{q}</button>)}
          </span>
        </span>
      </div>
      {/* Rehearse: someone on the line, voice alive */}
      <Link href="/rep/practice" className="relative flex min-h-[200px] flex-col justify-between gap-3 overflow-hidden rounded-[24px] bg-gradient-to-br from-[#5C3D29] to-[#3C271A] p-3.5 text-white shadow-soft transition-transform active:scale-[0.98]">
        <span className="pointer-events-none absolute -right-12 -top-14 size-40 rounded-full bg-[radial-gradient(circle,rgba(232,98,44,.55),rgba(232,98,44,0)_68%)]" aria-hidden="true" />
        <span className="relative flex items-center gap-2.5" aria-hidden="true">
          <span className="relative grid size-14 shrink-0 place-items-center">
            <span className="ripple-out absolute inset-0 rounded-full border-[1.5px] border-[#FFD6C4]/60" />
            <span className="ripple-out absolute inset-0 rounded-full border-[1.5px] border-[#FFD6C4]/60" style={{ animationDelay: "1.4s" }} />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={OBI} alt="" className="size-12 rounded-full object-cover ring-2 ring-[#FF9A6E]" />
          </span>
          <span className="flex flex-col"><span className="text-micro font-extrabold">Nurse Obi</span><span className="flex items-end gap-[2px] pt-1">{[6, 10, 7, 12, 5, 9].map((h, k) => <span key={k} className="w-[3px] rounded-full bg-[#FF9A6E]" style={{ height: h }} />)}</span></span>
        </span>
        <span className="relative flex flex-col gap-1.5">
          <span className="flex flex-col"><span className="text-body-lg font-extrabold leading-tight">Private rehearsals</span><span className="text-micro font-semibold text-white/80">Rehearse a call before the real one</span></span>
          <span className="flex h-7 items-center gap-1 self-start rounded-full bg-white px-2.5 text-[10px] font-extrabold text-ink"><Mic className="size-3" aria-hidden="true" />Start a call</span>
        </span>
      </Link>
    </div>
  );
}

/** One practice as a card in a horizontal row: progress ring, name, a line under it, and one labelled button. Same card on every Home case. */
function RowCard({ title, pct, sub, subTone, badge, button }: { title: string; pct?: number; sub: string; subTone?: string; badge?: string; button: { label: string; icon: React.ReactNode; onClick?: () => void; href?: string; ghost?: boolean } }) {
  const btnCls = cn("focus-ring flex h-9 items-center justify-center gap-1.5 rounded-full px-3.5 text-caption font-extrabold transition-transform active:scale-95", button.ghost ? "bg-subtle text-ink" : "bg-cta text-white");
  return (
    <div className="relative flex h-[136px] w-[78%] max-w-[300px] shrink-0 snap-start flex-col justify-between rounded-[22px] bg-card p-3.5 shadow-hair ring-1 ring-hair">
      {badge && <span className="absolute -top-2.5 left-3.5 rounded-full bg-brand px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-white">{badge}</span>}
      <span className="flex items-center gap-3">
        {pct !== undefined ? (
          <svg width="44" height="44" viewBox="0 0 44 44" className="shrink-0 text-ink" aria-label={`${pct}% complete`} role="img">
            <circle cx="22" cy="22" r="18" fill="none" stroke="#EDE5DF" strokeWidth="5" />
            <circle cx="22" cy="22" r="18" fill="none" stroke={pct >= 100 ? "#7FB069" : "var(--color-brand)"} strokeWidth="5" strokeLinecap="round" strokeDasharray={2 * Math.PI * 18} strokeDashoffset={2 * Math.PI * 18 * (1 - pct / 100)} transform="rotate(-90 22 22)" />
            {pct >= 100 ? <path d="M15 22.5l4.5 4.5 9-10" fill="none" stroke="#5F7D33" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /> : <text x="22" y="26" textAnchor="middle" fontSize="11" fontWeight="800" fill="currentColor">{pct}%</text>}
          </svg>
        ) : <span className="grid size-11 shrink-0 place-items-center rounded-full bg-tint text-brand-deep"><BookOpen className="size-5" aria-hidden="true" /></span>}
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="line-clamp-2 text-body font-extrabold leading-tight text-ink">{title}</span>
          <span className={cn("truncate text-caption font-bold", subTone ?? "text-ink-3")}>{sub}</span>
        </span>
      </span>
      {button.href
        ? <Link href={button.href} className={btnCls}>{button.icon}{button.label}</Link>
        : <button type="button" onClick={button.onClick} className={btnCls}>{button.icon}{button.label}</button>}
    </div>
  );
}

/** A titled horizontal row of practice cards. */
function CardRow({ title, count, children, more }: { title: string; count?: number; children: React.ReactNode; more?: { label: string; href: string } }) {
  return (
    <section className="flex flex-col gap-2.5" aria-label={title}>
      <span className="flex items-baseline justify-between">
        <span className="text-micro font-extrabold uppercase tracking-wider text-ink-4">{title}{count !== undefined ? ` · ${count}` : ""}</span>
        {more && <Link href={more.href} className="text-caption font-extrabold text-brand-deep">{more.label}</Link>}
      </span>
      <div className="-mx-4 flex snap-x snap-mandatory scroll-px-4 gap-2.5 overflow-x-auto px-4 pb-2 pt-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">{children}</div>
    </section>
  );
}

/** The greeting and one line under it: the same top on every Home case. */
function HomeHead({ title, line }: { title: string; line: string }) {
  return (
    <span className="flex flex-col gap-0.5">
      <span className="text-[27px] font-extrabold leading-tight tracking-tight text-ink">{title}</span>
      <span className="text-body text-ink-3">{line}</span>
    </span>
  );
}

/** Noah's first step: the summary of what's assigned, then the one call that starts it all, with its button. */
function FirstStep({ items, onPick }: { items: TrainingItem[]; onPick: (node: PathNode) => boolean }) {
  const ctx = useNodeCtx();
  const router = useRouter();
  const top = items[0];
  const cta = ctaFor(top.c, top.p, buildNodes(top.c, top.p, ctx));
  const st = statusOf(top.p);
  const late = items.filter((x) => isOverdue(x.p)).length;
  const due = items.map((x) => x.p.dueAt).filter((d): d is string => !!d).sort()[0];
  const minutes = Math.max(3, (top.c.objectives ?? []).length);
  const go = () => { if (cta.node && onPick(cta.node)) return; const href = cta.href ?? cta.node?.href; if (href) router.push(href); };
  return (
    <section aria-label="Your first step" className="flex flex-col overflow-hidden rounded-[26px] bg-card shadow-[0_14px_30px_-20px_rgba(79,52,34,.6)] ring-1 ring-hair">
      {/* The summary */}
      <div className="grid grid-cols-3 divide-x divide-hair border-b border-hair">
        {[[String(items.length), "assigned"], ["0", "started"], [due ? fmtDate(due) : "—", late ? `${late} overdue` : "next due"]].map(([v, l], k) => (
          <span key={k} className="flex flex-col items-center py-2.5">
            <span className={cn("text-title font-extrabold tabular-nums", k === 2 && late ? "text-danger" : "text-ink")}>{v}</span>
            <span className={cn("text-micro font-bold", k === 2 && late ? "text-danger" : "text-ink-3")}>{l}</span>
          </span>
        ))}
      </div>
      {/* The first step */}
      <div className="flex flex-col gap-3 p-4">
        <div className="flex items-center gap-3.5">
          <span className="relative grid size-14 shrink-0 place-items-center" aria-hidden="true">
            <span className="ripple-out absolute inset-0 rounded-full border-[1.5px] border-brand/40" />
            <span className="grid size-12 place-items-center rounded-full bg-gradient-to-br from-[#FF9A6A] to-[#E2551F] text-white shadow-[0_8px_16px_-8px_rgba(200,70,20,.8)]"><Phone className="size-5" aria-hidden="true" /></span>
          </span>
          <span className="flex min-w-0 flex-col">
            <span className="text-micro font-extrabold uppercase tracking-wider text-brand-deep">Your first step</span>
            <span className="text-body-lg font-extrabold leading-tight text-ink">{cta.node?.kind === "screen" ? "A short screening call" : cta.label}</span>
            <span className={cn("truncate text-caption font-semibold", st.late ? "text-danger" : "text-ink-3")}>{top.c.title} · about {minutes} min</span>
          </span>
        </div>
        <button type="button" onClick={go} className="focus-ring flex h-12 items-center justify-center gap-2 rounded-full bg-cta text-body-lg font-extrabold text-white transition-transform active:scale-95">
          {cta.node?.kind === "screen" ? <Phone className="size-4" aria-hidden="true" /> : <Play className="size-4 fill-current" aria-hidden="true" />}{cta.label}
        </button>
      </div>
    </section>
  );
}

/** Practices assigned but none started yet (a first day): greeting, the two tiles, then what's waiting, the most urgent marked "Start here". */
export function NotStartedHome({ first, items, onPick }: { first: string; items: TrainingItem[]; onPick: (node: PathNode) => boolean }) {
  const ctx = useNodeCtx();
  const router = useRouter();
  return (
    <div className="flex flex-col gap-5">
      <HomeHead title={`Welcome, ${first}`} line={`${items.length} practice${items.length === 1 ? "" : "s"} to start. None started yet.`} />
      <FirstStep items={items} onPick={onPick} />
      <HelpTiles />
      <CardRow title="To start" count={items.length}>
        {items.map(({ c, p }, k) => {
          const cta = ctaFor(c, p, buildNodes(c, p, ctx));
          const st = statusOf(p);
          const go = () => { if (cta.node && onPick(cta.node)) return; const href = cta.href ?? cta.node?.href; if (href) router.push(href); };
          return <RowCard key={p.id} title={c.title} pct={0} badge={k === 0 ? "Start here" : undefined} sub={`${st.late && p.dueAt ? `Overdue since ${fmtDate(p.dueAt)}` : st.text} · ${(c.objectives ?? []).length} level${(c.objectives ?? []).length === 1 ? "" : "s"}`} subTone={st.late ? "text-danger" : undefined}
            button={{ label: cta.label, icon: cta.node?.kind === "screen" ? <Phone className="size-3.5" aria-hidden="true" /> : <Play className="size-3.5 fill-current" aria-hidden="true" />, onClick: go }} />;
        })}
      </CardRow>
    </div>
  );
}

/** Nothing assigned: greeting, the two tiles, then practices open to pick in the Library. */
export function EmptyHome({ first, library }: { first: string; streak?: number; library: Course[] }) {
  return (
    <div className="flex flex-col gap-5">
      <HomeHead title={`${greeting()}, ${first}`} line="No practices due. A good day to sharpen up." />
      <HelpTiles />
      {library.length > 0 && (
        <CardRow title="Open in the Library" count={library.length} more={{ label: "See all", href: "/rep/learn#library" }}>
          {library.slice(0, 8).map((c) => (
            <RowCard key={c.id} title={c.title} sub={`${(c.objectives ?? []).length || "Open"} ${(c.objectives ?? []).length ? ((c.objectives ?? []).length === 1 ? "level" : "levels") : "to all"}${c.tags?.length ? ` · ${c.tags[0]}` : ""}`}
              button={{ label: "Open", icon: <ChevronRight className="size-3.5" aria-hidden="true" />, href: `/rep/course/${c.id}`, ghost: true }} />
          ))}
        </CardRow>
      )}
    </div>
  );
}

/** Everything assigned is complete: greeting, the two tiles, then what's completed. */
export function DoneHome({ first, last, done = [] }: { first: string; last?: { c: Course; p: Progress }; done?: { c: Course; p: Progress }[] }) {
  const list = done.length ? done : last ? [last] : [];
  return (
    <div className="flex flex-col gap-5">
      <HomeHead title={`All caught up, ${first}`} line="Every assigned practice is complete." />
      <HelpTiles />
      {list.length > 0 && (
        <CardRow title="Completed" count={list.length}>
          {list.map(({ c, p }) => (
            <RowCard key={p.id} title={c.title} pct={100} sub={`Completed ${fmtDate(p.certifiedAt)}${p.certExpiresAt ? ` · renew by ${fmtDate(p.certExpiresAt, true)}` : ""}`}
              button={{ label: "View", icon: <ChevronRight className="size-3.5" aria-hidden="true" />, href: `/rep/course/${c.id}`, ghost: true }} />
          ))}
        </CardRow>
      )}
    </div>
  );
}

const greeting = () => { const h = new Date().getHours(); return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening"; };
