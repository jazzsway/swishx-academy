"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, Check, ChevronRight, ThumbsUp, TrendingUp } from "lucide-react";
import { cn } from "@/lib/cn";
import { scrollNear } from "@/lib/scroll";
import { BAND_LABEL, bandOf } from "@/lib/learning";
import { noScore, type ScoreView } from "@/lib/scoring";
import type { RoleplayResult } from "@/data/types";
import type { Area, CallFeedback, FeedbackLine } from "@/lib/call-feedback";
import { useRepView } from "@/components/patterns/score";
import { Ring } from "@/components/patterns/academy";
import { Segmented, SegmentedButton } from "@/components/patterns/segmented";
import { Sheet } from "@/components/ui/sheet";
import { Text } from "@/components/ui/text";
import { CallFlags } from "@/features/roleplay/scorecard";
import { SessionReplay } from "./session-replay";

const mmss = (n: number) => `${Math.floor(n / 60)}:${String(Math.floor(n % 60)).padStart(2, "0")}`;

/**
 * Any finished call, looked back on: the Summary (feedback, scorecards and how the score was made), the
 * Transcript with its recording, and the Setup where the rep hasn't seen it already (rehearsals and the
 * screening call; a level's sheet shows it before the call).
 */
export function CallReview({ result, feedback, who, setup, overall = true, lessons }: {
  result?: RoleplayResult; feedback: CallFeedback; who: string; setup?: ReactNode;
  /** The result card and flags. Off where the page already leads with its own result. */
  overall?: boolean;
  /** Where each criterion is covered in the material, by criterion. */
  lessons?: Record<string, { title: string; href: string }>;
}) {
  const [tab, setTab] = useState<"summary" | "transcript" | "setup">("summary");
  const [line, setLine] = useState<number>();
  const tabs = [["summary", "Summary"], ...(result?.transcript.length ? [["transcript", "Transcript"]] : []), ...(setup ? [["setup", "Setup"]] : [])] as [typeof tab, string][];
  const go = (n: number) => { setLine(n); setTab("transcript"); };
  return (
    <div className="flex flex-col gap-4">
      {tabs.length > 1 && (
        <Segmented role="tablist" aria-label="Call" className="self-stretch">
          {tabs.map(([k, l]) => (
            <SegmentedButton key={k} active={tab === k} role="tab" aria-pressed={undefined} aria-selected={tab === k} onClick={() => { setLine(undefined); setTab(k); }} className="flex-1">{l}</SegmentedButton>
          ))}
        </Segmented>
      )}
      {tab === "summary" && <Summary result={result} f={feedback} overall={overall} lessons={lessons} onLine={result?.transcript.length ? go : undefined} />}
      {tab === "transcript" && result && <SessionReplay r={result} who={who} line={line} />}
      {tab === "setup" && setup}
    </div>
  );
}

function Summary({ result, f, overall, lessons, onLine }: { result?: RoleplayResult; f: CallFeedback; overall: boolean; lessons?: Record<string, { title: string; href: string }>; onLine?: (n: number) => void }) {
  const view = useRepView();
  const [more, setMore] = useState<"summary" | "improve" | "well" | null>(null);
  const [picked, setPicked] = useState(f.areas[0]?.id);
  const cards = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  useEffect(() => { if (more) scrollNear(sheet.current?.querySelector(`[data-part="${more}"]`), 8, "auto"); }, [more]);
  const area = f.areas.find((a) => a.id === picked) ?? f.areas[0];
  const plain = (t: string) => t.replace(/\s?\[\d+\]/g, "");
  const tiles = [
    { key: "summary" as const, title: "Summary", text: plain(f.summary) },
    { key: "improve" as const, title: "What to improve", text: f.improve.map((x) => `${x.title}: ${plain(x.text)}`).join(" ") },
    { key: "well" as const, title: "What went well", text: f.well.map((x) => `${x.title}: ${plain(x.text)}`).join(" ") || "Nothing to credit yet. Your next call will fill this in." },
  ];
  return (
    <div className="flex flex-col gap-4">
      {overall && result && <Overall result={result} score={f.overall} view={view} />}
      {overall && result && <CallFlags result={result} mode="practice" />}

      {/* The feedback, two or three lines each; the sheet has all of it. */}
      <div className="flex flex-col gap-2.5">
        {tiles.map((t) => (
          <button key={t.key} type="button" onClick={() => setMore(t.key)} aria-haspopup="dialog" className="focus-ring flex flex-col gap-1 rounded-[20px] bg-card px-4 py-3.5 text-left shadow-hair">
            <span className="text-body font-extrabold text-ink">{t.title}</span>
            <span className={cn("text-body leading-relaxed text-ink-2", t.key === "summary" ? "line-clamp-3" : "line-clamp-2")}>{t.text}</span>
            <span className="flex items-center gap-0.5 text-caption font-bold text-brand-deep">Show more<ChevronRight className="size-3.5" aria-hidden="true" /></span>
          </button>
        ))}
      </div>

      {/* The scorecards: pick one, here or in the table, to see how it went. */}
      {area && (
        <section ref={cards} className="flex flex-col gap-3" aria-labelledby="cards-h">
          <Text as="h2" id="cards-h" size="subhead" weight="bold">Scorecards</Text>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Scorecards">
            {f.areas.map((a) => (
              <button key={a.id} type="button" aria-pressed={a.id === area.id} aria-label={`${a.name}, worth ${a.worth}`} onClick={() => setPicked(a.id)}
                className={cn("focus-ring flex min-h-9 items-center gap-1 rounded-full px-3 py-1.5 text-left text-caption font-bold transition-colors", a.id === area.id ? "bg-ink text-white" : "bg-card text-ink-2 shadow-hair hover:bg-subtle")}>
                {a.name}<span className={cn("tabular-nums", a.id === area.id ? "text-white/65" : "text-ink-4")}>({a.worth})</span>
              </button>
            ))}
          </div>
          <div className="flex flex-col gap-2.5" aria-live="polite">
            <div className="flex flex-col gap-0.5 px-1">
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-body-lg font-extrabold leading-snug text-ink">{area.name}</span>
                <AreaResult a={area} view={view} />
              </div>
              <span className="text-caption leading-relaxed text-ink-3">{area.about}</span>
            </div>
            <Side tone="ok" title="What went well"><Rich text={area.well} onLine={onLine} /></Side>
            <Side tone="warn" title="What didn't go well">
              <Rich text={area.gap} onLine={onLine} />
              {!area.met && lessons?.[area.id] && <Link href={lessons[area.id].href} className="mt-1.5 flex items-center gap-1 self-start text-caption font-bold text-brand-deep hover:underline">Covered in {lessons[area.id].title}<ArrowRight className="size-3.5" aria-hidden="true" /></Link>}
            </Side>
          </div>

          {/* How it adds up. A row picks its scorecard above. */}
          <table className="w-full overflow-hidden rounded-[20px] bg-card text-body shadow-hair">
            <caption className="sr-only">Each scorecard, what it&apos;s worth and how it went</caption>
            <thead>
              <tr className="text-micro font-bold uppercase tracking-wider text-ink-3">
                <th scope="col" className="py-2.5 pl-4 text-left">Area</th><th scope="col" className="px-2 py-2.5 text-right">Worth</th><th scope="col" className="py-2.5 pr-4 text-right">{view === "numeric" ? "Points" : view === "band" ? "Band" : "Covered"}</th>
              </tr>
            </thead>
            <tbody>
              {f.areas.map((a) => (
                <tr key={a.id} onClick={() => { setPicked(a.id); scrollNear(cards.current, 120); }} className={cn("cursor-pointer border-t border-hair transition-colors", a.id === area.id ? "bg-tint/70" : "hover:bg-subtle")}>
                  <td className="py-2.5 pl-4"><button type="button" aria-pressed={a.id === area.id} className="focus-ring text-left font-semibold leading-snug text-ink">{a.name}</button></td>
                  <td className="px-2 py-2.5 text-right tabular-nums text-ink-3">{a.worth}</td>
                  <td className="py-2.5 pr-4 text-right"><AreaResult a={a} view={view} short /></td>
                </tr>
              ))}
            </tbody>
            {!noScore(view) && (
              <tfoot><tr className="border-t border-hair font-extrabold text-ink"><td className="py-3 pl-4">Total</td><td className="px-2 py-3 text-right tabular-nums">100</td><td className="py-3 pr-4 text-right tabular-nums">{view === "numeric" ? f.overall : BAND_LABEL[bandOf(f.overall)]}</td></tr></tfoot>
            )}
          </table>
        </section>
      )}

      <Sheet open={!!more} onClose={() => setMore(null)} title="Feedback" className="h-[88%]">
        <div ref={sheet} className="flex flex-col gap-6 pb-3">
          <section data-part="summary" className="flex flex-col gap-2"><PartTitle>Summary</PartTitle><p className="text-body-lg leading-relaxed text-ink-2"><Rich text={f.summary} onLine={onLine} /></p></section>
          <section data-part="improve" className="flex flex-col gap-3"><PartTitle>What to improve</PartTitle><Lines items={f.improve} onLine={onLine} /></section>
          <section data-part="well" className="flex flex-col gap-3"><PartTitle>What went well</PartTitle>{f.well.length ? <Lines items={f.well} onLine={onLine} /> : <p className="text-body-lg text-ink-3">Nothing to credit yet. Your next call will fill this in.</p>}</section>
        </div>
      </Sheet>
    </div>
  );
}

/** The call's result, in the form the trainer chose: a score, a band, or only that it's done. */
function Overall({ result, score, view }: { result: RoleplayResult; score: number; view: ScoreView }) {
  const sub = `${mmss(result.durationSec)} · ${result.typed ? "typed" : "voice"} · private`;
  return (
    <div className="flex items-center gap-4 rounded-card bg-card p-4 shadow-hair">
      {view === "numeric"
        ? <Ring value={score} size={64} stroke={6} tone={score >= 75 ? "ok" : "brand"} label={`Score ${score} out of 100`}><Text size="title" weight="extrabold" tabular>{score}</Text></Ring>
        : <span className={cn("grid size-12 shrink-0 place-items-center rounded-full", view === "band" && score < 75 ? "bg-tint text-brand-deep" : "bg-ok-bg text-ok")}>{view === "band" && score < 75 ? <TrendingUp className="size-5" aria-hidden="true" /> : <Check className="size-5" aria-hidden="true" />}</span>}
      <div className="flex flex-col gap-0.5">
        <Text size="title" weight="bold">{view === "numeric" ? `${score} out of 100` : view === "band" ? BAND_LABEL[bandOf(score)] : "Call done"}</Text>
        <Text size="body" tone="subtle">{sub}</Text>
      </div>
    </div>
  );
}

function AreaResult({ a, view, short }: { a: Area; view: ScoreView; short?: boolean }) {
  if (view === "numeric") return <span className={cn("shrink-0 font-bold tabular-nums", a.pct >= 70 ? "text-ok" : a.pct >= 45 ? "text-warn" : "text-danger")}>{short ? a.points : `${a.points}/${a.worth}`}</span>;
  const word = view === "band" ? BAND_LABEL[bandOf(a.pct)] : a.met ? "Covered" : "Not yet";
  return <span className={cn("inline-block shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-micro font-extrabold", a.met ? "bg-sage-bg text-ok" : "bg-peach-bg text-brand-deep")}>{word}</span>;
}

function Side({ tone, title, children }: { tone: "ok" | "warn"; title: string; children: ReactNode }) {
  const I = tone === "ok" ? ThumbsUp : TrendingUp;
  return (
    <div className={cn("flex flex-col gap-1 rounded-[20px] px-4 py-3.5", tone === "ok" ? "bg-sage-bg" : "bg-peach-bg")}>
      <span className={cn("flex items-center gap-1.5 text-body font-extrabold", tone === "ok" ? "text-ok" : "text-brand-deep")}><I className="size-4" aria-hidden="true" />{title}</span>
      <div className="flex flex-col text-body leading-relaxed text-ink-2">{children}</div>
    </div>
  );
}

const PartTitle = ({ children }: { children: ReactNode }) => <h3 className="text-caption font-bold uppercase tracking-wider text-ink-3">{children}</h3>;

function Lines({ items, onLine }: { items: FeedbackLine[]; onLine?: (n: number) => void }) {
  return <>{items.map((x, i) => <p key={i} className="text-body-lg leading-relaxed text-ink-2"><strong className="font-bold text-ink">{x.title}</strong> <Rich text={x.text} onLine={onLine} /></p>)}</>;
}

/** Feedback text, with each [n] a way to that line of the transcript. */
function Rich({ text, onLine }: { text: string; onLine?: (n: number) => void }) {
  return <span>{text.split(/(\[\d+\])/).map((x, i) => {
    const n = x.match(/^\[(\d+)\]$/)?.[1];
    return !n ? x : onLine ? <button key={i} type="button" aria-label={`Go to line ${n} of the transcript`} onClick={() => onLine(Number(n))} className="font-bold text-brand-deep hover:underline">{x}</button> : null;
  })}</span>;
}
