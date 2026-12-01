"use client";

import { useId, useMemo, useState } from "react";
import { ChevronRight, TrendingDown, TrendingUp } from "lucide-react";
import type { Progress, User } from "@/data/types";
import { DIVISIONS } from "@/data/org";
import { Avatar, Card } from "@/components/patterns/academy";
import { Segmented, SegmentedButton } from "@/components/patterns/segmented";
import { Text } from "@/components/ui/text";
import { BAND_LABEL, bandOf } from "@/lib/learning";
import { cn } from "@/lib/cn";

/** Practice calls shown between screening and the final. */
const CALLS = 4;
const TICKS = ["Baseline", ...Array.from({ length: CALLS }, (_, i) => `Call ${i + 1}`), "Final"];
const STAGE_NAME = ["Screening", ...Array.from({ length: CALLS }, (_, i) => `Practice call ${i + 1}`), "Final"];
const TEAM_COLORS = ["#fd4816", "#2f6fdb", "#1f9d6b", "#8b5cf6", "#d97706", "#0e7490"];
const BRAND = "#fd4816";

const finalOf = (p: Progress) => p.attempts.filter((a) => a.passed).at(-1)?.overall ?? p.attempts.at(-1)?.overall;
const avg = (xs: number[]) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : 0);
/** A steady pseudo-random number in -1..1 from a string, so a rep's line doesn't jump between renders. */
const wobble = (key: string) => {
  let h = 2166136261;
  for (const ch of key) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return ((h >>> 0) % 2000) / 1000 - 1;
};

/** How a rep tends to learn: the share of their total gain reached by a point 0..1 through practice. */
const CURVES = [
  (t: number) => 1 - (1 - t) ** 2.4,           // quick starter: big jump early, then levels off
  (t: number) => t ** 2,                       // slow burner: little change, then it clicks late
  (t: number) => t,                            // steady
  (t: number) => Math.min(1, t * 1.7) * 0.85,  // stalls mid-way, the final pulls them up
  (t: number) => 0.5 - 0.5 * Math.cos(Math.PI * t), // slow, fast, slow
];

/**
 * One rep's journey: screening, each practice call, then the final.
 * Practice-call scores aren't stored per call yet, so the prototype makes up a believable run
 * per rep: each rep gets their own learning curve, their own consistency (some swing more than
 * others), and a dip on the call where they move to the next objective, since a new objective
 * starts them lower. A strong practice run can still end on a weaker final (nerves), and the
 * same rep always gets the same run.
 */
export function journeyOf(p: Progress): number[] {
  const start = p.screening!.overall;
  const end = finalOf(p)!;
  const r = (k: string) => (wobble(`${p.id}-${k}`) + 1) / 2; // 0..1, fixed per rep
  const curve = CURVES[Math.floor(r("curve") * CURVES.length) % CURVES.length];
  const swing = 2 + r("swing") * 7;                        // how much this rep varies call to call
  const switchAt = 1 + Math.floor(r("switch") * (CALLS - 1)); // the call where the next objective starts
  const switchDip = 4 + r("dip") * 9;
  const overshoot = r("nerves") > 0.75 ? 3 + r("over") * 6 : 0; // practised above their final
  const calls = Array.from({ length: CALLS }, (_, i) => {
    const t = (i + 1) / (CALLS + 1);
    const base = start + (end + overshoot - start) * curve(t);
    const noise = wobble(`${p.id}-call-${i}`) * swing;
    const dip = i === switchAt ? -switchDip : i === switchAt + 1 ? -switchDip * 0.3 : 0;
    return Math.max(0, Math.min(100, Math.round(base + noise + dip)));
  });
  return [start, ...calls, end];
}

type Line = { id: string; name: string; color: string; values: number[]; n: number; improved: number; faint?: boolean };

const lineOf = (id: string, name: string, color: string, ps: Progress[]): Line => {
  const js = ps.map(journeyOf);
  return { id, name, color, n: ps.length, values: TICKS.map((_, i) => avg(js.map((j) => j[i]))), improved: js.length ? Math.round((js.filter((j) => j.at(-1)! > j[0]).length / js.length) * 100) : 0 };
};

/** A smooth path through the points (Catmull-Rom as cubic Béziers). */
function smooth(pts: [number, number][]) {
  return pts.reduce((d, [x, y], i) => {
    if (i === 0) return `M${x},${y}`;
    const [x0, y0] = pts[i - 2] ?? pts[i - 1];
    const [x1, y1] = pts[i - 1];
    const [x3, y3] = pts[i + 1] ?? [x, y];
    const c1 = [x1 + (x - x0) / 6, y1 + (y - y0) / 6];
    const c2 = [x - (x3 - x1) / 6, y - (y3 - y1) / 6];
    return `${d} C${c1[0]},${c1[1]} ${c2[0]},${c2[1]} ${x},${y}`;
  }, "");
}

export function JourneyChart({ measured, users, mode }: {
  /** Assignments with both a screening and a final. */
  measured: Progress[];
  users: Map<string, User>;
  mode: "numeric" | "band" | "coverage";
}) {
  const gid = useId().replace(/:/g, "");
  const [view, setView] = useState<"overall" | "teams" | "person">("overall");
  const [focus, setFocus] = useState<string | null>(null);
  const [personId, setPersonId] = useState("");
  const [hover, setHover] = useState<number | null>(null);

  const teams = useMemo(() => DIVISIONS.map((d, i) => {
    const m = measured.filter((p) => users.get(p.userId)?.divisionId === d.id);
    return m.length ? lineOf(d.id, d.name, TEAM_COLORS[i % TEAM_COLORS.length], m) : null;
  }).filter(Boolean) as Line[], [measured, users]);
  const people = useMemo(() => measured.map((p) => ({ p, u: users.get(p.userId)! })).filter((x) => x.u).sort((a, b) => a.u.name.localeCompare(b.u.name)), [measured, users]);
  const picked = people.find((x) => x.p.id === personId) ?? people[0];
  const pickedTeam = picked && teams.find((t) => t.id === picked.u.divisionId);

  const everyone = useMemo(() => lineOf("all", "Everyone", BRAND, measured), [measured]);
  let lines: Line[] = [];
  if (view === "overall") lines = [everyone];
  else if (view === "teams") lines = teams;
  else if (picked) lines = [
    ...(pickedTeam ? [{ ...pickedTeam, name: `${pickedTeam.name} average`, color: "#9aa0ac", faint: true }] : []),
    { ...lineOf(picked.p.id, picked.u.name, BRAND, [picked.p]) },
  ];
  /* The line the summary describes: the focused team, else everyone (teams view), else the one solid line. */
  const main = lines.find((l) => l.id === focus) ?? (view === "teams" ? everyone : lines.find((l) => !l.faint));
  const solo = view !== "teams" || !!focus;

  const fmt = (v: number) => (mode === "band" ? BAND_LABEL[bandOf(v)] : mode === "coverage" ? `${v}%` : `${v}`);
  const delta = (d: number) => `${d >= 0 ? "+" : "−"}${Math.abs(d)}${mode === "coverage" ? " pts" : ""}`;

  /* Drawing area. */
  const W = 760, H = 280, L = 40, R = 28, T = 34, B = 34;
  const x = (i: number) => L + (i * (W - L - R)) / (TICKS.length - 1);
  const y = (v: number) => T + ((100 - v) * (H - T - B)) / 100;
  const half = (W - L - R) / (TICKS.length - 1) / 2;
  const bands = [{ from: 0, to: 50, b: "not_yet" }, { from: 50, to: 80, b: "developing" }, { from: 80, to: 95, b: "proficient" }, { from: 95, to: 100, b: "expert" }] as const;

  const v = main?.values ?? [];
  const gain = v.length ? v.at(-1)! - v[0] : 0;
  const steps = v.length ? [
    { label: "Screening", value: fmt(v[0]), sub: "Where they started" },
    { label: "Practice calls", value: `${fmt(v[1])} → ${fmt(v[CALLS])}`, sub: `${delta(v[CALLS] - v[0])} on the baseline by call ${CALLS}` },
    { label: "Final", value: fmt(v.at(-1)!), sub: view === "person" ? (picked?.p.attempts.at(-1)?.passed ? "Passed" : "Not passed yet") : `${main!.n} rep${main!.n === 1 ? "" : "s"}` },
  ] : [];

  return (
    <Card title="Screening to final" eyebrow={measured.length ? `${measured.length} reps with a screening and a final` : "Needs reps with a screening and a final"}
      actions={
        <Segmented aria-label="Show">
          {(["overall", "teams", "person"] as const).map((k) => (
            <SegmentedButton key={k} active={view === k} onClick={() => { setView(k); setFocus(null); }} className="px-3 py-1 text-caption">
              {k === "overall" ? "Overall" : k === "teams" ? "Teams" : "Person"}
            </SegmentedButton>
          ))}
        </Segmented>
      }>
      {!measured.length || !main ? <Text tone="subtle">Once reps have taken a screening and a final, their journey shows here.</Text> : <div className="flex flex-col gap-5">

        {/* Who we're looking at. */}
        {view === "person" && picked && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <Avatar initials={picked.u.initials} src={picked.u.photo} size={40} />
              <div className="flex flex-col">
                <Text size="body-lg" weight="semibold">{picked.u.name}</Text>
                <Text size="caption" tone="subtle">{pickedTeam?.name ?? "No team"} · dashed line is the team average</Text>
              </div>
            </div>
            <select aria-label="Rep" value={picked.p.id} onChange={(e) => setPersonId(e.target.value)} className="h-10 max-w-[280px] rounded-control border border-hair-2 bg-card px-3 text-body">
              {people.map(({ p, u }) => <option key={p.id} value={p.id}>{u.name}</option>)}
            </select>
          </div>
        )}

        {/* The three stages at a glance, then the gain. */}
        <div className="grid items-stretch gap-2 sm:grid-cols-[1fr_auto_1fr_auto_1fr_minmax(150px,auto)]">
          {steps.map((s, i) => (
            <div key={s.label} className="contents">
              <div className={cn("flex flex-col gap-0.5 rounded-panel border px-4 py-3", i === 1 ? "border-brand/15 bg-brand/[0.04]" : "border-hair bg-subtle")}>
                <span className="text-micro font-bold uppercase tracking-wide text-ink-3">{s.label}</span>
                <span className="text-title font-bold tabular-nums text-ink">{s.value}</span>
                <span className="text-caption text-ink-3">{s.sub}</span>
              </div>
              {i < 2 && <ChevronRight className="hidden size-4 self-center text-ink-4 sm:block" aria-hidden="true" />}
            </div>
          ))}
          <div className={cn("flex flex-col justify-center gap-0.5 rounded-panel px-4 py-3 sm:ml-2", gain >= 0 ? "bg-ok-bg text-ok" : "bg-danger-bg text-danger")}>
            <span className="flex items-center gap-1.5 text-micro font-bold uppercase tracking-wide">{gain >= 0 ? <TrendingUp className="size-3.5" aria-hidden="true" /> : <TrendingDown className="size-3.5" aria-hidden="true" />}Gain</span>
            <span className="text-title font-bold tabular-nums">{mode === "band" ? (bandOf(v.at(-1)!) === bandOf(v[0]) ? "Same band" : gain >= 0 ? "Moved up" : "Moved down") : delta(gain)}</span>
            <span className="text-caption opacity-80">{view === "person" ? `Screening to final` : `${main.improved}% of reps improved`}</span>
          </div>
        </div>

        {/* The chart. */}
        <div className="relative" onMouseLeave={() => setHover(null)}>
          <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full select-none" role="img"
            aria-label={`${main.name}: ${STAGE_NAME.map((s, i) => `${s} ${fmt(main.values[i])}`).join(", ")}`}>
            <defs>
              <linearGradient id={`${gid}-area`} x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor={main.color} stopOpacity={0.22} />
                <stop offset="100%" stopColor={main.color} stopOpacity={0} />
              </linearGradient>
            </defs>

            {/* Phases: screening, the practice stretch, the final. */}
            <rect x={x(1) - half} y={T - 26} width={x(CALLS) - x(1) + half * 2} height={H - T - B + 26} rx={14} fill={BRAND} fillOpacity={0.045} />
            {[{ i: 0, t: "Screening" }, { i: (1 + CALLS) / 2, t: "Practice calls" }, { i: TICKS.length - 1, t: "Final" }].map((p) => (
              <text key={p.t} x={x(p.i)} y={T - 12} textAnchor="middle" className="fill-ink-3 text-[10px] font-bold uppercase tracking-wider">{p.t}</text>
            ))}

            {/* Scale: band zones in band mode, gridlines otherwise. */}
            {mode === "band" ? bands.map((z) => (
              <g key={z.b}>
                <line x1={L} x2={W - R} y1={y(z.from)} y2={y(z.from)} stroke="rgba(10,13,20,.08)" strokeDasharray="3 5" />
                <text x={L - 6} y={(y(z.from) + y(z.to)) / 2 + 3} textAnchor="end" className="fill-ink-4 text-[9px] font-semibold">{BAND_LABEL[z.b]}</text>
              </g>
            )) : [0, 25, 50, 75, 100].map((g) => (
              <g key={g}>
                <line x1={L} x2={W - R} y1={y(g)} y2={y(g)} stroke="rgba(10,13,20,.08)" strokeDasharray={g ? "3 5" : undefined} />
                <text x={L - 8} y={y(g) + 3} textAnchor="end" className="fill-ink-4 text-[10px] tabular-nums">{g}</text>
              </g>
            ))}
            {TICKS.map((t, i) => (
              <text key={t} x={x(i)} y={H - 10} textAnchor="middle" className={cn("text-[11px]", hover === i ? "fill-ink font-bold" : "fill-ink-3")}>{t}</text>
            ))}

            {/* Hover guide. */}
            {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={T - 4} y2={H - B} stroke="rgba(10,13,20,.25)" strokeDasharray="2 3" />}

            {/* Area under the line in focus. */}
            {solo && <path d={`${smooth(main.values.map((val, i) => [x(i), y(val)]))} L${x(TICKS.length - 1)},${y(0)} L${x(0)},${y(0)} Z`} fill={`url(#${gid}-area)`} />}

            {lines.map((l) => {
              const dim = (focus && l.id !== focus) || l.faint;
              const on = l.id === main.id;
              return (
                <g key={l.id} opacity={dim && !l.faint ? 0.25 : 1} className={view === "teams" ? "cursor-pointer" : undefined} onClick={() => view === "teams" && setFocus(focus === l.id ? null : l.id)}>
                  <path d={smooth(l.values.map((val, i) => [x(i), y(val)]))} fill="none" stroke={l.color} strokeWidth={l.faint ? 2 : on && solo ? 3.5 : 2.5} strokeDasharray={l.faint ? "6 6" : undefined} strokeLinecap="round" />
                  {l.values.map((val, i) => {
                    const end = i === 0 || i === l.values.length - 1;
                    return <circle key={i} cx={x(i)} cy={y(val)} r={hover === i ? 6.5 : end ? 5.5 : 4.5} fill={end || hover === i ? l.color : "#fff"} stroke={end || hover === i ? "#fff" : l.color} strokeWidth={2.5} />;
                  })}
                </g>
              );
            })}

            {/* Start and end values on the line in focus. */}
            {solo && [0, TICKS.length - 1].map((i) => (
              <text key={i} x={x(i)} y={y(main.values[i]) - 13} textAnchor="middle" stroke="#fff" strokeWidth={4} paintOrder="stroke" className="fill-ink text-[12px] font-bold tabular-nums">{fmt(main.values[i])}</text>
            ))}

            {/* Hit areas, one per stage. */}
            {TICKS.map((t, i) => <rect key={t} x={x(i) - half} y={0} width={half * 2} height={H} fill="transparent" onMouseEnter={() => setHover(i)} />)}
          </svg>

          {hover !== null && (
            <div className="pointer-events-none absolute top-2 z-10 w-max min-w-[170px] -translate-x-1/2 rounded-control border border-hair bg-card px-3 py-2 shadow-lg"
              style={{ left: `${Math.min(Math.max((x(hover) / W) * 100, 14), 86)}%` }}>
              <Text size="caption" weight="bold">{STAGE_NAME[hover]}</Text>
              <div className="mt-1 flex flex-col gap-0.5">
                {lines.filter((l) => !focus || l.id === focus || l.faint).map((l) => {
                  const d = hover ? l.values[hover] - l.values[hover - 1] : 0;
                  return (
                    <div key={l.id} className="flex items-center gap-2 text-caption">
                      <span className="size-2 shrink-0 rounded-full" style={{ background: l.color }} />
                      <span className="flex-1 truncate text-ink-2">{l.name}</span>
                      <span className="font-bold tabular-nums text-ink">{fmt(l.values[hover])}</span>
                      {hover > 0 && mode !== "band" && <span className={cn("w-9 text-right tabular-nums", d >= 0 ? "text-ok" : "text-danger")}>{d >= 0 ? "+" : "−"}{Math.abs(d)}</span>}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Teams: pick one to focus. */}
        {view === "teams" && (
          <div className="flex flex-wrap gap-2">
            {lines.map((l) => {
              const g = l.values.at(-1)! - l.values[0];
              const on = focus === l.id;
              return (
                <button key={l.id} type="button" aria-pressed={on} onClick={() => setFocus(on ? null : l.id)}
                  className={cn("flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-caption transition-colors",
                    on ? "border-ink bg-ink text-white" : focus ? "border-hair text-ink-4 hover:text-ink-2" : "border-hair-2 bg-card text-ink-2 hover:border-ink-4")}>
                  <span className="size-2.5 rounded-full" style={{ background: l.color }} />
                  <span className="font-semibold">{l.name}</span>
                  <span className={cn("tabular-nums", on ? "text-white/70" : "text-ink-4")}>{l.n}</span>
                  {mode !== "band" && <span className={cn("font-bold tabular-nums", on ? "text-white" : g >= 0 ? "text-ok" : "text-danger")}>{delta(g)}</span>}
                </button>
              );
            })}
          </div>
        )}
      </div>}
    </Card>
  );
}
