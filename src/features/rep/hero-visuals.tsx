"use client";

import { useEffect, useRef, useState } from "react";
import { Sparkle } from "lucide-react";
import Link from "next/link";
import { Check, Mic } from "lucide-react";
import { cn } from "@/lib/cn";
import { Text } from "@/components/ui/text";

/*
 * The visuals for the rep's two big cards (Practice's start card and Home's up next): a voice that moves,
 * a ring that draws itself, and the journey as steps. All decorative motion stops for reduced motion.
 */

/** A voice, as bars that rise and fall out of step. */
export function VoiceWave({ bars = 12, className, barClass = "bg-white" }: { bars?: number; className?: string; barClass?: string }) {
  return (
    <span className={cn("voice-wave flex items-center justify-center gap-[3px]", className)} aria-hidden="true">
      {Array.from({ length: bars }, (_, i) => (
        <span key={i} className={cn("w-[3px] rounded-full", barClass)}
          style={{ height: `${30 + ((i * 37) % 70)}%`, animationDelay: `${(i * 110) % 900}ms`, animationDuration: `${900 + ((i * 53) % 500)}ms` }} />
      ))}
    </span>
  );
}

/** How far through, as a ring that draws itself in. */
export function ProgressRing({ pct, size = 68, stroke = 6, children }: { pct: number; size?: number; stroke?: number; children?: React.ReactNode }) {
  const r = (size - stroke) / 2;
  const full = 2 * Math.PI * r;
  return (
    <span className="relative grid shrink-0 place-items-center" style={{ width: size, height: size }} role="img" aria-label={`${pct}% done`}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,.14)" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="white" strokeWidth={stroke} strokeLinecap="round" className="ring-draw"
          strokeDasharray={full} strokeDashoffset={full * (1 - Math.max(0, Math.min(100, pct)) / 100)} style={{ ["--ring-full" as string]: full }} />
      </svg>
      <span className="absolute inset-0 grid place-items-center">{children}</span>
    </span>
  );
}

export type JourneyStep = { label: string; state: "done" | "now" | "todo"; sub?: string };

/** The training's steps, left to right: done ones ticked, the one you're on glowing, the rest waiting. */
export function JourneySteps({ steps }: { steps: JourneyStep[] }) {
  return (
    <ol className="flex items-start" aria-label="Where you are">
      {steps.map((s, i) => (
        <li key={s.label} className="relative flex min-w-0 flex-1 flex-col items-center gap-1.5 text-center">
          {i > 0 && <span className={cn("absolute right-1/2 top-[9px] h-[2px] w-full -translate-x-[11px]", s.state === "todo" ? "bg-white/15" : "bg-white/70")} aria-hidden="true" />}
          <span className={cn("relative z-10 grid size-5 place-items-center rounded-full",
            s.state === "done" ? "bg-white text-ink" : s.state === "now" ? "now-glow border-2 border-white bg-brand" : "border-2 border-white/25 bg-ink")}>
            {s.state === "done" && <Check className="size-3" strokeWidth={3} aria-hidden="true" />}
          </span>
          <span className={cn("max-w-full truncate px-0.5 text-[11px] font-bold leading-tight", s.state === "todo" ? "text-white/45" : "text-white")}>{s.label}</span>
          {s.sub && <span className="-mt-1 text-[10px] font-semibold text-white/55">{s.sub}</span>}
        </li>
      ))}
    </ol>
  );
}

/* Placeholder portraits for the fictional people reps talk to, steady per name. */
const MEN = /\b(Marcus|Owen|Daniel|Tom|Luis|Sam|Jon|Mark|Rivera|Jonah|Victor|Peter|Raymond|Neil|Grant|Samuel|Leon|Adrian|Karl|Theo|Walter)\b/;
export function photoFor(name: string): string {
  const n = [...name].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) % 9973, 7);
  return `https://randomuser.me/api/portraits/${MEN.test(name) ? "men" : "women"}/${(n % 70) + 10}.jpg`;
}

/* Calls the Practice card plays out, one at a time: who you're on with, what they say, your answer, and what the coach notices. */
const SCENES: { name: string; role: string; photo: string; hcp: string; rep: string; win: string }[] = [
  { name: "Dr. Rivera", role: "Dermatologist", photo: "https://randomuser.me/api/portraits/men/32.jpg", hcp: "My patients' plans fight every biologic.", rep: "That's fair. The support program handles the benefits check for you.", win: "Acknowledged the concern first" },
  { name: "Nurse Obi", role: "Dermatology nurse", photo: "https://randomuser.me/api/portraits/women/65.jpg", hcp: "What do I tell a patient who missed a dose?", rep: "Let me give you exactly what the label says.", win: "Stayed on the approved label" },
  { name: "Dr. Chen", role: "Dermatologist", photo: "https://randomuser.me/api/portraits/women/44.jpg", hcp: "Is it safe for long-term use?", rep: "Here's what the studies showed, side effects included.", win: "Kept fair balance" },
  { name: "Dana Whitfield", role: "Practice manager", photo: "https://randomuser.me/api/portraits/women/26.jpg", hcp: "Every new biologic means more prior auths.", rep: "I can't promise coverage, but the Hub preps the paperwork.", win: "Didn't promise coverage" },
];
/* The beats of one exchange: they talk (two beats), you answer (two beats), the coach ticks it, a pause. */
const BEATS = 6;

/** One side of the call: their picture, ringing while they talk, a voice wave under it. */
function Caller({ talking, name, sub, children }: { talking: boolean; name: string; sub: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-1 flex-col items-center gap-2 text-center">
      <span className="relative grid size-[84px] place-items-center">
        {talking && <span className="pulse-ring absolute inset-0 rounded-full bg-brand-light/50" />}
        <span className={cn("relative size-[84px] overflow-hidden rounded-full ring-[3px] transition-[box-shadow,transform] duration-300", talking ? "scale-105 ring-brand-light" : "ring-white/15")}>{children}</span>
      </span>
      <span className="flex min-w-0 flex-col leading-tight">
        <span className="truncate text-body font-bold">{name}</span>
        <span className="truncate text-caption text-white/55">{sub}</span>
      </span>
      <span className="grid h-5 place-items-center">
        {talking ? <VoiceWave bars={9} className="h-5 w-14" barClass="bg-brand-light" /> : <span className="text-micro font-bold text-white/35">Listening</span>}
      </span>
    </div>
  );
}

/**
 * Practice's start card: a voice call in progress. The person you're on with and you, side by side; whoever
 * is talking rings and shows their voice, with live captions under, and the coach ticks what went well.
 * Then the next person. Reduced motion shows one exchange, still.
 */
/** v1-hidden: the first version of Practice's start card, two callers side by side with a caption. */
export function PracticeHeroClassic({ initials }: { initials: string }) {
  const [tick, setTick] = useState(0);
  const [still, setStill] = useState(false);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setStill(true); return; }
    const id = window.setInterval(() => setTick((x) => x + 1), 1300);
    return () => window.clearInterval(id);
  }, []);
  const n = Math.floor(tick / BEATS) % SCENES.length;
  const scene = SCENES[n];
  const beat = still ? 4 : tick % BEATS;
  const theyTalk = beat <= 1, youTalk = beat === 2 || beat === 3;
  const secs = 14 + beat * 4 + n * 3;

  return (
    <Link href="/rep/practice/prep" className="squircle group relative overflow-hidden rounded-card bg-ink p-5 text-white shadow-float">
      <div className="drift pointer-events-none absolute -right-20 -top-24 size-64 rounded-full bg-brand/45 blur-3xl" />
      <div className="relative flex flex-col gap-4">
        {/* The call widget. */}
        <div className="flex flex-col gap-4 rounded-[28px] bg-white/[0.07] p-4 ring-1 ring-white/10" aria-hidden="true">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-caption font-bold text-white/80">
              <span className="relative grid size-2 place-items-center"><span className="pulse-ring absolute inset-0 rounded-full bg-danger" /><span className="size-2 rounded-full bg-danger" /></span>
              Roleplay
            </span>
            <span className="text-caption font-bold tabular-nums text-white/60">{Math.floor(secs / 60)}:{String(secs % 60).padStart(2, "0")}</span>
          </div>

          <div key={scene.name} className="bubble-in flex items-start gap-2">
            <Caller talking={theyTalk} name={scene.name} sub={scene.role}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={scene.photo} alt="" className="size-full object-cover" />
            </Caller>
            <Caller talking={youTalk} name="You" sub="Rep">
              <span className="grid size-full place-items-center bg-white text-display font-extrabold text-ink">{initials}</span>
            </Caller>
          </div>

          {/* Live captions: what's being said right now, then what the coach noticed. */}
          <div className="flex min-h-[64px] flex-col justify-center gap-1.5 rounded-[18px] bg-black/20 px-3.5 py-2.5">
            {beat <= 3
              ? <span key={`${tick - beat}-${youTalk}`} className="bubble-in text-body font-semibold leading-snug"><span className="text-white/50">{youTalk ? "You" : scene.name.split(" ").slice(0, 2).join(" ")}: </span>“{youTalk ? scene.rep : scene.hcp}”</span>
              : <span key={`w${tick - beat}`} className="bubble-in flex items-center gap-2 text-body font-bold text-white"><span className="grid size-6 shrink-0 place-items-center rounded-full bg-sage"><Check className="size-3.5" strokeWidth={3} /></span>{scene.win}</span>}
          </div>
        </div>

        <div className="flex flex-col gap-1">
          <Text size="display" weight="extrabold" tone="inverse" tracking="tight" className="leading-tight">Roleplay the real call</Text>
          <Text size="body" tone="inverse" className="opacity-75">Talk it out loud with someone who pushes back. A coach shows what you did well. Nothing is graded.</Text>
        </div>

        <span className="flex h-14 items-center justify-center gap-2 rounded-full bg-white text-subhead font-bold text-ink transition-transform group-active:scale-[0.98]">
          <Mic className="size-4" aria-hidden="true" />Set up the call
        </span>
      </div>
    </Link>
  );
}

/* ── Practice's start card: a call you can see ─────────────────────────────────────────────────── */

/* One exchange, in milliseconds: they speak, you answer, the coach notes it, a breath, then the next person. */
const SCENE_MS = 9600;
const THEM_END = 3400;
const YOU_END = 6900;
const COACH_END = 9200;

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
/** How loud a stretch is: rises in, holds, falls out. */
const env = (t: number, a: number, b: number) => clamp01((t - a) / 260) * clamp01((b - t) / 260);

/** The voice between you: one ribbon that swells at whoever is talking and ripples toward the one listening. */
function VoiceRibbon({ t, them, you }: { t: number; them: number; you: number }) {
  const W = 300, H = 88, mid = H / 2;
  /* Syllables: the level flutters while someone speaks, so it reads as speech, not a sine wave. */
  const flutter = 0.6 + 0.4 * Math.abs(Math.sin(t / 95) * Math.sin(t / 57 + 1));
  const lines = [
    { f: 0.07, sp: 0.011, a: 1, o: 1, w: 3 },
    { f: 0.105, sp: 0.016, a: 0.7, o: 0.6, w: 2 },
    { f: 0.048, sp: 0.008, a: 0.45, o: 0.4, w: 1.5 },
  ];
  const path = (l: (typeof lines)[number]) => {
    let d = "";
    for (let x = 0; x <= W; x += 5) {
      const gl = Math.exp(-(((x - 30) / 95) ** 2)), gr = Math.exp(-(((x - 270) / 95) ** 2));
      /* The swell sits by the speaker; the ripple travels away from them. */
      const amp = 2 + 34 * flutter * l.a * (them * gl + you * gr) + 8 * l.a * (them * gr + you * gl);
      const dir = them >= you ? 1 : -1;
      const y = mid + Math.sin(x * l.f - t * l.sp * dir) * amp * Math.sin((x / W) * Math.PI) ** 0.6;
      d += `${x ? "L" : "M"}${x} ${y.toFixed(1)}`;
    }
    return d;
  };
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="absolute inset-x-0 top-1/2 h-[88px] w-full -translate-y-1/2" aria-hidden="true">
      <defs>
        <linearGradient id="voice-ribbon" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#FFB59A" /><stop offset=".5" stopColor="#F3D9E4" /><stop offset="1" stopColor="#C9B8FF" />
        </linearGradient>
      </defs>
      {/* A soft glow under the main line, so the voice reads as light: wide faint strokes, no blur filter (cheap on phones). */}
      <path d={path(lines[0])} fill="none" stroke="url(#voice-ribbon)" strokeWidth={12} strokeLinecap="round" opacity={0.08 + 0.1 * Math.max(them, you)} vectorEffect="non-scaling-stroke" />
      <path d={path(lines[0])} fill="none" stroke="url(#voice-ribbon)" strokeWidth={6} strokeLinecap="round" opacity={0.14 + 0.16 * Math.max(them, you)} vectorEffect="non-scaling-stroke" />
      {lines.map((l, i) => <path key={i} d={path(l)} fill="none" stroke="url(#voice-ribbon)" strokeWidth={l.w} strokeLinecap="round" strokeLinejoin="round" opacity={l.o} vectorEffect="non-scaling-stroke" />)}
    </svg>
  );
}

/** A face on the call, with a halo that turns while they talk. */
function Face({ level, tint, children }: { level: number; tint: "them" | "you"; children: React.ReactNode }) {
  return (
    <span className="relative z-10 grid size-[84px] shrink-0 place-items-center">
      <span className={cn("ring-spin absolute -inset-[5px] rounded-full", tint === "them" ? "bg-[conic-gradient(#FF8A5C,#FFD2BD,#FFB59A00_60%,#FF8A5C)]" : "bg-[conic-gradient(from_180deg,#B9A9FF,#EEE8FF,#C9B8FF00_60%,#B9A9FF)]")}
        style={{ opacity: level, transform: `scale(${1 + level * 0.04})` }} />
      <span className="relative size-[84px] overflow-hidden rounded-full ring-[3px] ring-[#2E1D13]">{children}</span>
    </span>
  );
}

/**
 * A practice call playing out (Practice's start card, onboarding's practice screen). The person you're on with and you, joined by one voice
 * ribbon that swells at whoever speaks; their words light up as they're said; after your answer the coach
 * notes what worked; then the next person. With Reduce Motion on, the exchange still plays but nothing moves.
 */
export function LiveCall({ initials }: { initials: string }) {
  const [t, setT] = useState(0);
  /* Reduce Motion (a phone setting many people have on): the call still plays, but the ribbon holds still. */
  const [calm, setCalm] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setCalm(mq.matches);
    sync();
    mq.addEventListener?.("change", sync);
    /* The call's own clock: it reads the page clock each frame (a frame's timestamp isn't reliable across mobile
       browsers), advances only while the card is on screen, and never jumps more than a frame after a pause. */
    let raf = 0, prev = performance.now(), last = 0, elapsed = 0, onScreen = true;
    const io = new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; }, { threshold: 0.05 });
    if (box.current) io.observe(box.current);
    const loop = () => {
      const now = performance.now();
      if (onScreen) elapsed += Math.min(1000, Math.max(0, now - prev));
      prev = now;
      if (now - last > 30) { last = now; setT(elapsed); }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); io.disconnect(); mq.removeEventListener?.("change", sync); };
  }, []);

  const clock = Math.max(0, t);
  const n = Math.floor(clock / SCENE_MS) % SCENES.length;
  const sc = SCENES[n] ?? SCENES[0];
  const local = clock % SCENE_MS;
  const them = env(local, 0, THEM_END);
  const you = env(local, THEM_END, YOU_END);
  const youSpeaking = local >= THEM_END;
  const line = youSpeaking ? sc.rep : sc.hcp;
  const words = line.split(" ");
  /* Words light up as they're said, finishing a beat before the turn ends. */
  const said = youSpeaking ? (local - THEM_END) / (YOU_END - THEM_END - 500) : local / (THEM_END - 500);
  const lit = Math.ceil(clamp01(said) * words.length);
  const coach = local >= YOU_END && local < COACH_END;
  const fading = local >= COACH_END;
  const secs = 11 + Math.floor(local / 1000) + n * 7;
  const first = sc.name.split(" ").slice(0, 2).join(" ");

  return (
    <>
      {/* The light follows the voice: warm on their side while they talk, lilac on yours. The parent clips it. */}
      {/* Radial gradients, not blur filters: a blur repainted every frame is what phones choke on. */}
      <span className="pointer-events-none absolute -left-28 -top-24 -z-10 size-[26rem] rounded-full bg-[radial-gradient(closest-side,#FF8A5C,rgba(255,138,92,0))] [will-change:opacity]" style={{ opacity: 0.22 + them * 0.4 }} />
      <span className="pointer-events-none absolute -right-28 -top-10 -z-10 size-[26rem] rounded-full bg-[radial-gradient(closest-side,#A694F5,rgba(166,148,245,0))] [will-change:opacity]" style={{ opacity: 0.18 + you * 0.4 }} />

        <div ref={box} className="flex flex-col gap-4" aria-hidden="true">
          {/* The call's bar: it's live, how long, and which of the four people you're on with. */}
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-2 text-caption font-bold text-white/85">
              <span className="relative grid size-2 place-items-center"><span className="pulse-ring absolute inset-0 rounded-full bg-[#FF6B4A]" /><span className="size-2 rounded-full bg-[#FF6B4A]" /></span>
              Live roleplay
            </span>
            <span className="flex flex-1 gap-1">
              {SCENES.map((x, i) => (
                <span key={x.name} className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/15">
                  <span className="block h-full rounded-full bg-white/80" style={{ width: `${i < n ? 100 : i === n ? (local / SCENE_MS) * 100 : 0}%` }} />
                </span>
              ))}
            </span>
            <span className="text-caption font-bold tabular-nums text-white/60">{Math.floor(secs / 60)}:{String(secs % 60).padStart(2, "0")}</span>
          </div>

          {/* The two of you, and the voice between. */}
          <div key={sc.name} className={cn("bubble-in flex flex-col gap-2.5 transition-opacity duration-300", fading && "opacity-0")}>
            <div className="relative flex items-center justify-between">
              <VoiceRibbon t={calm ? 0 : clock} them={calm ? 0.5 : them} you={calm ? 0.5 : you} />
              <Face level={them} tint="them">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={sc.photo} alt="" className="size-full object-cover" />
              </Face>
              <Face level={you} tint="you">
                <span className="grid size-full place-items-center bg-gradient-to-br from-[#C3B5FF] to-[#6F5BD3] text-[26px] font-extrabold tracking-tight text-white">{initials}</span>
              </Face>
            </div>
            {/* Each name centred under its face; a long one may run a little past the face's edge. */}
            <div className="flex justify-between">
              {[{ name: sc.name, sub: sc.role }, { name: "You", sub: "Rep" }].map((x) => (
                <span key={x.name} className="flex w-[84px] flex-col items-center text-center">
                  <span className="whitespace-nowrap text-body font-bold">{x.name}</span>
                  <span className="whitespace-nowrap text-caption text-white/55">{x.sub}</span>
                </span>
              ))}
            </div>

            {/* What's being said, lit word by word; then the coach's note springs in. */}
            <div className="relative mt-1.5 rounded-[20px] bg-white/[0.07] px-4 pb-4 pt-3 ring-1 ring-white/10">
              <span className={cn("text-micro font-bold", youSpeaking ? "text-[#D6CBFF]" : "text-[#FFB59A]")}>{youSpeaking ? "You" : first}</span>
              <p className="mt-0.5 line-clamp-2 min-h-[44px] text-body-lg font-semibold leading-snug">
                {words.map((w, i) => <span key={i} className={cn("transition-colors duration-200", i < lit ? "text-white" : "text-white/25")}>{w}{i < words.length - 1 ? " " : ""}</span>)}
              </p>
              {coach && (
                <span className="coach-pop absolute -bottom-4 right-3 flex h-9 items-center gap-2 rounded-full bg-card pl-1.5 pr-3.5 text-caption font-extrabold text-[#3E5320] shadow-[0_12px_24px_-10px_rgba(0,0,0,.7)]">
                  <span className="relative grid size-6 place-items-center rounded-full bg-sage">
                    <Check className="size-3.5 text-white" strokeWidth={3.4} />
                    <Sparkle className="coach-spark absolute -right-2 -top-2 size-3 fill-[#F2B33D] text-[#F2B33D]" />
                  </span>
                  {sc.win}
                </span>
              )}
            </div>
          </div>
        </div>

    </>
  );
}

/** Practice's start card: the live call, then the way in. The page's own title says what this is. */
export function PracticeHero({ initials }: { initials: string }) {
  return (
    <Link href="/rep/practice/prep" className="squircle group relative isolate flex flex-col gap-5 overflow-hidden rounded-card bg-ink p-5 text-white shadow-float">
      <LiveCall initials={initials} />
      <span className="mt-3 flex h-14 items-center justify-center gap-2 rounded-full bg-white text-subhead font-bold text-ink transition-transform group-hover:scale-[1.01] group-active:scale-[0.98]">
        <Mic className="size-4" aria-hidden="true" />Set up a call
      </span>
    </Link>
  );
}
