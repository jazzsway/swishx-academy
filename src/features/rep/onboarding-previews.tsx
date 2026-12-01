"use client";

import { Check, Lock, Mic, Phone, Trophy, Volume2 } from "lucide-react";
import { cn } from "@/lib/cn";
import type { ScoreView } from "@/lib/scoring";
import { LiveCall } from "./hero-visuals";

/*
 * Onboarding shows, rather than tells: each screen leads with a live preview of the real thing
 * (the path, a practice call, a scorecard), then one headline and one line.
 */

const OBI = "https://randomuser.me/api/portraits/women/65.jpg";

/** Faint doodles on a stage, in its own tint. */
function Doodles({ id, color }: { id: string; color: string }) {
  return (
    <svg className="absolute inset-0 size-full" aria-hidden="true">
      <defs>
        <pattern id={id} width="120" height="120" patternUnits="userSpaceOnUse" patternTransform="rotate(-10)">
          <g fill="none" stroke={color} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" opacity=".13">
            <path d="M12 10v9a7 7 0 0 0 14 0v-9M19 26v7a8 8 0 0 0 16 0v-3" />
            <path d="M70 30l3 6 6.5 1-4.8 4.6 1.2 6.4-5.9-3.2-5.9 3.2 1.2-6.4L60 37l6.5-1z" />
            <rect x="16" y="72" width="20" height="24" rx="3" /><path d="M21 84l3.5 3.5 7-7" />
            <path d="M78 80h9l3.5-8 5 15 3.5-7h9" />
          </g>
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${id})`} />
    </svg>
  );
}

const STAGE = "relative h-[432px] w-full overflow-hidden rounded-[36px]";

/** 1 · A training's path, floating, with the rewards around it. */
export function PathPreview() {
  return (
    <div className={cn(STAGE, "bg-[#FBE6DB]")} aria-hidden="true">
      <Doodles id="ob-p" color="#B5461A" />
      <div className="float-y absolute left-[calc(50%-118px)] top-[54px] h-[330px] w-[236px] -rotate-[4deg] rounded-[28px] bg-card p-[18px] shadow-[0_30px_50px_-24px_rgba(91,48,25,.45)]">
        <span className="block text-micro font-extrabold uppercase tracking-wider text-ink-4">Your practice</span>
        <span className="mt-0.5 block text-subhead font-extrabold text-ink">Psorivex switch</span>
        <svg width="200" height="250" viewBox="0 0 200 250" className="absolute left-[18px] top-[66px]">
          <path d="M50 26 C50 76 150 66 150 114 C150 164 56 156 56 206" fill="none" stroke="#F1EAE5" strokeWidth="16" strokeLinecap="round" />
          <path d="M50 26 C50 76 150 66 150 114 C150 164 56 156 56 206" fill="none" stroke="#DCD0C7" strokeWidth="3" strokeLinecap="round" strokeDasharray="0 11" />
          <path d="M50 26 C50 76 150 66 150 114" fill="none" stroke="#C3D79C" strokeWidth="16" strokeLinecap="round" />
          <path d="M50 26 C50 76 150 66 150 114" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeDasharray="0 11" />
          <path className="path-tw" d="M110 58l2.5 5.5 5.5 2.5-5.5 2.5-2.5 5.5-2.5-5.5-5.5-2.5 5.5-2.5z" fill="#F2B33D" />
        </svg>
        <span className="coin coin-done" style={{ left: 46, top: 70, width: 44, height: 42 }}><Check className="size-5 text-white" strokeWidth={3.2} /></span>
        <span className="absolute grid place-items-center" style={{ left: 130, top: 150, width: 76, height: 76 }}>
          <span className="path-halo bg-brand/35" />
          <svg width="76" height="76" viewBox="0 0 76 76" className="absolute inset-0">
            <circle cx="38" cy="38" r="33" fill="#FFF7F2" stroke="#F3DED2" strokeWidth="7" />
            <circle cx="38" cy="38" r="33" fill="none" stroke="#E8622C" strokeWidth="7" strokeLinecap="round" strokeDasharray="207.3" strokeDashoffset="103.7" transform="rotate(-90 38 38)" />
          </svg>
          <span className="coin coin-now relative" style={{ width: 52, height: 50 }}><Mic className="size-5 text-white" strokeWidth={2.4} /></span>
        </span>
        <span className="absolute flex h-6 items-center rounded-[10px] bg-ink px-2.5 text-micro font-extrabold text-white" style={{ left: 108, top: 118 }}>You&apos;re here</span>
        <span className="coin coin-open text-[19px]" style={{ left: 52, top: 254, width: 44, height: 42 }}>2</span>
        <span className="absolute text-caption font-extrabold text-ink-3" style={{ left: 108, top: 264 }}>Any order</span>
      </div>
      <span className="float-y absolute right-3 top-3.5 flex h-[38px] rotate-6 items-center gap-1.5 rounded-full bg-card px-3.5 text-body font-extrabold text-[#3F2E86] shadow-[0_14px_26px_-14px_rgba(91,48,25,.5)]" style={{ animationDelay: "-1.5s" }}>
        <span className="grid size-5 place-items-center rounded-full bg-lilac text-white"><Trophy className="size-3" /></span>+120 XP
      </span>
      <span className="float-y absolute bottom-[34px] left-[18px] flex h-10 -rotate-[5deg] items-center gap-1.5 rounded-full bg-ink px-3.5 text-body font-extrabold text-white shadow-[0_14px_26px_-14px_rgba(60,39,26,.8)]" style={{ animationDelay: "-3s" }}>
        <svg viewBox="0 0 24 24" className="size-4" fill="#FF9A6E"><path d="M12 2c1 3 4 5 4 9a4 4 0 0 1-8 0c0-2 1-3 1-3s0 2 2 2c0-3-1-5 1-8z" /></svg>7-day streak
      </span>
      <span className="float-y absolute bottom-[58px] right-[18px] flex h-9 rotate-[4deg] items-center gap-1.5 rounded-full bg-[#F2B33D] px-3 text-caption font-extrabold text-ink shadow-[0_14px_26px_-14px_rgba(150,95,10,.6)]" style={{ animationDelay: "-2.2s" }}>
        <Trophy className="size-3.5" />Checked in
      </span>
    </div>
  );
}

/** 2 · A practice call, the same one Practice's start card plays, with the call's controls under it. */
export function CallPreview({ initials }: { initials: string }) {
  return (
    <div className="relative isolate flex w-full flex-col gap-5 overflow-hidden rounded-[36px] bg-ink p-5 text-white shadow-[0_30px_60px_-30px_rgba(42,26,17,.9)]" aria-hidden="true">
      <LiveCall initials={initials} />
      <div className="mt-5 flex justify-center gap-4">
        <span className="grid size-[50px] place-items-center rounded-full bg-white/12"><Mic className="size-5" /></span>
        <span className="grid size-[50px] place-items-center rounded-full bg-danger shadow-[0_10px_22px_-10px_rgba(229,72,77,.9)]"><Phone className="size-5 rotate-[135deg]" /></span>
        <span className="grid size-[50px] place-items-center rounded-full bg-white/12"><Volume2 className="size-5" /></span>
      </div>
    </div>
  );
}

/** v1-hidden: the first practice-call preview, two avatars trading turns. */
export function CallPreviewClassic() {
  const wave = [0, 0.25, 0.1, 0.4, 0.18, 0.32, 0.06];
  return (
    <div className={cn(STAGE, "bg-gradient-to-b from-[#4A2F20] to-[#2A1A11] text-white shadow-[0_30px_60px_-30px_rgba(42,26,17,.9)]")} aria-hidden="true">
      <span className="drift pointer-events-none absolute -left-10 top-10 size-52 rounded-full bg-brand/45 blur-[40px]" />
      <span className="drift pointer-events-none absolute -right-12 top-28 size-56 rounded-full bg-lilac/35 blur-[40px]" style={{ animationDelay: "-6s" }} />
      <div className="absolute inset-x-5 top-5 flex items-center gap-2">
        <span className="flex h-7 items-center gap-1.5 rounded-full bg-white/10 px-3 text-caption font-extrabold"><span className="size-[7px] rounded-full bg-[#FF6B4A] shadow-[0_0_0_3px_rgba(255,107,74,.25)]" />Live rehearsal</span>
        <span className="text-caption font-extrabold tabular-nums text-white/60">01:24</span>
        <span className="ml-auto flex h-7 items-center gap-1.5 rounded-full bg-white/10 px-3 text-caption font-extrabold"><Lock className="size-3" />Only you</span>
      </div>

      {[{ who: "them", left: true }, { who: "you", left: false }].map(({ who, left }) => (
        <div key={who} className="absolute top-[82px] size-28" style={left ? { left: 34 } : { right: 34 }}>
          <span className={cn("absolute -inset-3.5 rounded-full blur-[14px]", who === "them" ? "call-a bg-[radial-gradient(circle,rgba(255,140,95,.9),rgba(255,140,95,0)_70%)]" : "call-b bg-[radial-gradient(circle,rgba(170,150,255,.9),rgba(170,150,255,0)_70%)]")} />
          <span className={cn("absolute inset-0", who === "them" ? "call-a" : "call-b")}>
            <span className={cn("ring-spin absolute inset-0 rounded-full", who === "them" ? "bg-[conic-gradient(#FF8A5C,#FFD2BD,#C9B8FF,#FF8A5C)]" : "bg-[conic-gradient(from_180deg,#C9B8FF,#fff,#FF8A5C,#C9B8FF)]")} />
          </span>
          {who === "them"
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={OBI} alt="" className="absolute inset-[5px] size-[102px] rounded-full object-cover ring-[3px] ring-[#3A2418]" />
            : <span className="absolute inset-[5px] overflow-hidden rounded-full bg-gradient-to-br from-[#B9A9FF] to-[#6F5BD3] ring-[3px] ring-[#3A2418]">
                <svg viewBox="0 0 102 102" className="absolute inset-0"><circle cx="51" cy="40" r="17" fill="#fff" opacity=".95" /><path d="M18 102c3-22 17-34 33-34s30 12 33 34z" fill="#fff" opacity=".95" /></svg>
              </span>}
        </div>
      ))}
      <span className="absolute left-5 top-[204px] flex w-[140px] flex-col items-center text-center"><span className="text-body font-extrabold">Nurse Obi</span><span className="text-micro text-white/60">Dermatology nurse</span></span>
      <span className="absolute right-5 top-[204px] flex w-[140px] flex-col items-center text-center"><span className="text-body font-extrabold">You</span><span className="text-micro text-white/60">Rep</span></span>
      <span className="voice-wave absolute left-1/2 top-[121px] flex h-[34px] -translate-x-1/2 items-center gap-[3px]">
        {wave.map((d, i) => <span key={i} className="h-[34px] w-[3px] rounded-full bg-gradient-to-b from-[#FFC2A6] to-[#C9B8FF]" style={{ animationDelay: `${d}s` }} />)}
      </span>
      <div className="absolute inset-x-5 top-[288px] h-16">
        <span className="call-a absolute inset-0 rounded-[6px_18px_18px_18px] bg-white/10 px-3.5 py-3 text-body font-semibold leading-snug backdrop-blur-sm"><b className="text-[#FFB59A]">Obi </b>What do I tell a patient who missed a dose?</span>
        <span className="call-b absolute inset-0 rounded-[18px_6px_18px_18px] bg-[#C9B8FF]/16 px-3.5 py-3 text-body font-semibold leading-snug backdrop-blur-sm"><b className="text-[#D6CBFF]">You </b>Let me give you exactly what the label says.</span>
      </div>
      <span className="call-coach absolute right-[18px] top-[250px] flex h-[30px] items-center gap-1.5 rounded-full bg-card pl-1.5 pr-3 text-caption font-extrabold text-[#3E5320] shadow-[0_10px_22px_-10px_rgba(0,0,0,.6)]">
        <span className="grid size-5 place-items-center rounded-full bg-sage"><Check className="size-3 text-white" strokeWidth={3.6} /></span>Stayed on the label
      </span>
      <div className="absolute inset-x-0 bottom-[22px] flex justify-center gap-4">
        <span className="grid size-[46px] place-items-center rounded-full bg-white/12"><Mic className="size-5" /></span>
        <span className="grid size-[46px] place-items-center rounded-full bg-danger shadow-[0_10px_22px_-10px_rgba(229,72,77,.9)]"><Phone className="size-5 rotate-[135deg]" /></span>
        <span className="grid size-[46px] place-items-center rounded-full bg-white/12"><Volume2 className="size-5" /></span>
      </div>
    </div>
  );
}

/** 3 · A scorecard, shown the way the org's scoring mode shows it. */
export function ScorePreview({ view }: { view: ScoreView }) {
  const ticks = ["Asked about patients not at goal first", "Named the patient type the label supports"];
  return (
    <div className={cn(STAGE, "bg-[#E7EFDA]")} aria-hidden="true">
      <Doodles id="ob-s" color="#4E6B22" />
      <div className="float-y absolute left-[calc(50%-140px)] top-[46px] flex w-[280px] -rotate-[3deg] flex-col gap-3.5 rounded-[28px] bg-card p-[18px] shadow-[0_30px_50px_-24px_rgba(50,70,20,.45)]">
        <span className="flex flex-col gap-0.5"><span className="text-micro font-extrabold uppercase tracking-wider text-ink-4">Your call · objective 1</span><span className="text-subhead font-extrabold leading-tight text-ink">Find the patient who isn&apos;t at goal</span></span>
        {view === "band" ? (
          <div className="flex flex-col gap-2">
            <div className="relative grid grid-cols-4 gap-1">
              <span className="h-2.5 rounded-l-full rounded-r bg-[#F6C9B6]" /><span className="h-2.5 rounded bg-[#F8DCA7]" /><span className="h-2.5 rounded bg-[#B9CF8F]" /><span className="h-2.5 rounded-l rounded-r-full bg-[#9FD3C7]" />
              <span className="band-slide absolute -top-1.5 -ml-[11px] size-[22px] rounded-full bg-ink shadow-[0_0_0_4px_#fff,0_6px_12px_-4px_rgba(0,0,0,.4)]" style={{ left: "62.5%" }} />
            </div>
            <div className="grid grid-cols-4 gap-1 text-center text-[10px] font-extrabold text-ink-4"><span>Not yet</span><span>Developing</span><span className="text-[#3E5320]">Proficient</span><span>Expert</span></div>
          </div>
        ) : view === "numeric" ? (
          <div className="flex items-center gap-3"><span className="grid size-14 place-items-center rounded-full bg-sage-bg text-title font-extrabold text-[#3E5320]">78</span><span className="text-caption font-bold text-ink-3">Pass mark 70 · a score per skill</span></div>
        ) : (
          <div className="flex items-center gap-2"><span className="rounded-full bg-sage-bg px-3 py-1 text-caption font-extrabold text-[#3E5320]">{view === "coverage" ? "Practised ✓" : "Passed"}</span><span className="text-caption font-bold text-ink-3">No grades shown</span></div>
        )}
        <div className="flex flex-col gap-2">
          {ticks.map((t) => <span key={t} className="flex items-start gap-2 text-caption font-semibold leading-snug text-ink"><span className="grid size-5 shrink-0 place-items-center rounded-full bg-sage"><Check className="size-3 text-white" strokeWidth={3.6} /></span>{t}</span>)}
          <span className="flex items-start gap-2 text-caption font-semibold text-ink-4"><span className="size-5 shrink-0 rounded-full bg-subtle" />Ask for a next step, next time</span>
        </div>
      </div>
      <span className="float-y absolute bottom-[30px] right-4 flex max-w-[220px] rotate-[4deg] items-center gap-2 rounded-[18px] bg-card px-3.5 py-2.5 text-caption font-bold leading-tight text-[#7A2A0E] shadow-[0_14px_26px_-14px_rgba(120,40,10,.45)]" style={{ animationDelay: "-2.5s" }}>
        <span className="grid size-[26px] shrink-0 place-items-center rounded-full bg-danger-bg"><svg viewBox="0 0 24 24" className="size-3.5" fill="none" stroke="#A33A14" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3 2 21h20z" /><path d="M12 10v5M12 18h.01" /></svg></span>
        An off-label claim fails any call
      </span>
    </div>
  );
}

/** What the third screen says, from the scoring mode. */
export const scoreLine = (view: ScoreView) =>
  view === "band" ? "Your team shows bands, never exact scores. Stay on label, and every call moves you up."
    : view === "numeric" ? "You'll see a score for every call and every skill. Stay on label, and watch it climb."
      : view === "coverage" ? "You'll see your progress, not grades. Practise every objective, and stay on label."
        : "You'll see passed or not yet. Your trainer sees the detail. Stay on label, always.";
