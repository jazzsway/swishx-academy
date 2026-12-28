"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Pause, Play, ShieldAlert, Check } from "lucide-react";
import { cn } from "@/lib/cn";
import type { PracticeSession, RoleplayResult } from "@/data/types";
import { photoFor } from "./hero-visuals";
import { scrollNear } from "@/lib/scroll";
import { useApp } from "@/store/app-store";
import { allScenarios } from "@/data/scenarios";
import { CALL_TYPES, PLACES, callTypeOf, isScored, pushbackLabel } from "@/lib/roleplay-setup";
import { callFeedback } from "@/lib/call-feedback";
import { product, PRODUCTS } from "@/data/org";
import { CallReview, type CiteHost } from "./call-review";

const mmss = (n: number) => `${Math.floor(n / 60)}:${String(Math.floor(n % 60)).padStart(2, "0")}`;

/**
 * A past call played back: a recording player and the transcript, in step. The recording is a stand-in
 * (the prototype keeps no audio): it plays through the call's timing at 2× and lights up who's speaking.
 * Tap a line to jump to it.
 */
export function SessionReplay({ r, who, line: jump }: { r: RoleplayResult; who: string; /** Open at this line (1 is the first). */ line?: number }) {
  /* When each line starts. Calls saved earlier can have times that clash or run backwards; each one here comes after the last. */
  const times = useMemo(() => r.transcript.reduce<number[]>((a, x, i) => [...a, i ? Math.max(x.at, a[i - 1] + 1) : x.at], []), [r]);
  const dur = Math.max(1, r.durationSec, times.at(-1) ?? 0);
  const [t, setT] = useState(() => (jump ? times[jump - 1] ?? 0 : 0));
  const [playing, setPlaying] = useState(false);
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => setT((x) => { const n = x + 0.5; if (n >= dur) { setPlaying(false); return dur; } return n; }), 250);
    return () => window.clearInterval(id);
  }, [playing, dur]);
  useEffect(() => { if (jump) scrollNear(list.current?.children[jump - 1], 220, "auto"); }, [jump]);
  const cur = times.reduce((k, at, i) => (at <= t ? i : k), -1);
  useEffect(() => { if (playing && cur >= 0) list.current?.children[cur]?.scrollIntoView({ block: "nearest", behavior: "smooth" }); }, [cur, playing]);
  const seek = (sec: number) => { setT(Math.max(0, Math.min(dur, sec))); };

  return (
    <div className="flex flex-col gap-3">
      {/* The recording (a stand-in, synced to the transcript). */}
      <div className="flex items-center gap-3 rounded-[20px] bg-ink px-3 py-2.5 text-white">
        <button type="button" onClick={() => { if (t >= dur) setT(0); setPlaying(!playing); }} aria-label={playing ? "Pause the recording" : "Play the recording"}
          className="grid size-10 shrink-0 place-items-center rounded-full bg-white text-ink transition-transform active:scale-95">
          {playing ? <Pause className="size-4" aria-hidden="true" /> : <Play className="size-4 translate-x-px" aria-hidden="true" />}
        </button>
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <button type="button" aria-label="Seek" onClick={(e) => { const b = e.currentTarget.getBoundingClientRect(); seek(((e.clientX - b.left) / b.width) * dur); }}
            className="relative h-1.5 w-full overflow-hidden rounded-full bg-white/20">
            <span className="absolute inset-y-0 left-0 rounded-full bg-brand-2" style={{ width: `${(t / dur) * 100}%` }} />
          </button>
          <span className="flex justify-between text-[11px] font-semibold tabular-nums text-white/70"><span>{mmss(t)}</span><span>Recording · 2×</span><span>{mmss(dur)}</span></span>
        </div>
      </div>

      {/* No scroll box of its own: the page or sheet scrolls, and a box would clip the speaking line's ring. */}
      <ol ref={list} className="flex flex-col gap-2.5 px-0.5 pb-1" aria-label="Transcript">
        {r.transcript.map((line, i) => {
          const rep = line.speaker === "rep";
          const flag = rep ? r.flags.find((f) => f.quote === line.text) : undefined;
          const hit = rep ? r.criteria.filter((c) => c.met && c.quote && line.text.includes(c.quote)) : [];
          return (
            <li key={i} className={cn("flex flex-col gap-1", rep ? "items-end" : "items-start")}>
              <button type="button" onClick={() => seek(times[i])} className="px-1 text-[11px] font-bold text-ink-4 hover:text-ink-2">{rep ? "You" : who} · {mmss(times[i])}</button>
              <span className={cn("max-w-[88%] rounded-[18px] px-3 py-2 text-body leading-relaxed transition-colors",
                rep ? "rounded-br-[6px]" : "rounded-bl-[6px]",
                i === cur ? (rep ? "bg-cta text-white ring-2 ring-brand/50" : "bg-tint text-ink ring-2 ring-brand/40") : rep ? "bg-ink/85 text-white" : "bg-subtle text-ink",
                flag && "ring-2 ring-danger")}>{line.text}</span>
              {flag && <span className="flex max-w-[88%] items-start gap-1 px-1 text-caption font-semibold text-danger"><ShieldAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />{flag.label}</span>}
              {hit.map((c) => <span key={c.id} className="flex items-center gap-1 px-1 text-caption font-semibold text-ok"><Check className="size-3.5" aria-hidden="true" />{c.label}</span>)}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/**
 * One past practice call, the same wherever it opens (the Practice tab's call page, a level's past calls).
 * A level's call has no Setup: its sheet showed who it was with before the call.
 */
export function PracticeCallTabs({ x, host }: { x: PracticeSession; host?: CiteHost }) {
  const courses = useApp((s) => s.courses);
  const r = x.result!;
  const st = x.setup;
  const who = (st?.persona ?? x.title.split(" · ")[0]).replace(/,.*$/, "");
  const course = st?.courseId ? courses.find((c) => c.id === st.courseId) : undefined;
  /* Roleplays run on the base doctor's criteria. */
  const sc = allScenarios().find((y) => y.id === (st?.scenarioId ?? "sc-kim"));
  const type = CALL_TYPES.find((y) => y.id === callTypeOf(st))!;
  const feedback = !isScored(x) ? undefined : callFeedback({ result: r, scenarios: sc ? [sc] : [], overall: r.score, who, minutes: st?.minutes });
  return (
    <CallReview host={host} result={r} feedback={feedback} who={who} setup={st?.source === "training" ? undefined : <SetupCard who={who} role={st?.specialty} rows={[
      ["Product", PRODUCTS.find((p) => p.id === st?.productId)?.brand ?? (course ? product(course.productId)?.brand ?? "—" : "—")],
      ["Call purpose", st?.callType ?? "—"],
      ["Call type", type.label],
      ...(st?.place ? [["Where", PLACES.find((y) => y.id === st.place)!.label] as [string, string]] : []),
      ["Their mood", st?.traits.join(", ") || "—"],
      ...(type.id === "ask" ? [] : [["Pushed back on", (st?.objectionIds ?? []).map(pushbackLabel).filter(Boolean).join(", ") || "—"] as [string, string]]),
      ...(st?.situation ? [["Your situation", st.situation] as [string, string]] : []),
      ["Length", st?.minutes ? `${st.minutes} min set · ${mmss(r.durationSec)} taken` : mmss(r.durationSec)],
    ]} />} />
  );
}

/** How a call was set up: who it was with first, then the details. */
export function SetupCard({ who, role, rows }: { who: string; role?: string; rows: [string, string][] }) {
  return (
    <div className="flex flex-col rounded-card bg-card px-4 shadow-hair">
      <div className="flex items-center gap-3 border-b border-hair py-3.5">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={photoFor(who)} alt="" className="size-12 shrink-0 rounded-full object-cover" />
        <span className="flex min-w-0 flex-col">
          <span className="truncate text-body-lg font-bold text-ink">{who}</span>
          {role && <span className="truncate text-caption text-ink-3">{role}</span>}
        </span>
      </div>
      <ul className="flex flex-col divide-y divide-hair">
        {rows.map(([k, v]) => <li key={k} className="flex gap-3 py-3"><span className="w-28 shrink-0 text-caption font-semibold text-ink-3">{k}</span><span className="min-w-0 flex-1 text-body text-ink">{v}</span></li>)}
      </ul>
    </div>
  );
}
