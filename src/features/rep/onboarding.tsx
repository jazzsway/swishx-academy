"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Mic, ShieldCheck } from "lucide-react";
import { AgentIcon } from "@/components/ui/logo-mark";
import { cn } from "@/lib/cn";
import { useApp } from "@/store/app-store";
import { useMe } from "@/store/selectors";
import { Text } from "@/components/ui/text";
import { Button } from "@/components/ui/button";
import { BottomBar } from "@/features/shell/screen-chrome";
import { BrandMark } from "@/features/shell/brand";
import { ViewAs } from "@/features/shell/chrome";
import { useRepView } from "@/components/patterns/score";
import { CallPreview, PathPreview, ScorePreview, scoreLine } from "./onboarding-previews";

/** RH-2: three preview screens (the path, private practice, how you're scored), voice consent, mic check. */
export function RepOnboarding() {
  const router = useRouter();
  const me = useMe();
  const settings = useApp((s) => s.settings);
  const complete = useApp((s) => s.completeOnboarding);
  const setConsent = useApp((s) => s.setVoiceConsent);
  const view = useRepView();
  const [step, setStep] = useState(0);
  const [level, setLevel] = useState(0);
  const [micState, setMicState] = useState<"idle" | "on" | "blocked">("idle");
  const stream = useRef<MediaStream | null>(null);
  const raf = useRef(0);

  /* Each step starts at the top: the screens are taller than a phone, and the scroll would carry over. */
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => { top.current?.scrollIntoView({ block: "start" }); }, [step]);
  useEffect(() => () => { cancelAnimationFrame(raf.current); stream.current?.getTracks().forEach((t) => t.stop()); }, []);

  async function testMic() {
    try {
      const st = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.current = st;
      const ctx = new AudioContext();
      const an = ctx.createAnalyser();
      an.fftSize = 256;
      ctx.createMediaStreamSource(st).connect(an);
      const data = new Uint8Array(an.frequencyBinCount);
      setMicState("on");
      const tick = () => { an.getByteFrequencyData(data); setLevel(Math.min(100, Math.round((data.reduce((a, b) => a + b, 0) / data.length) * 1.6))); raf.current = requestAnimationFrame(tick); };
      tick();
    } catch { setMicState("blocked"); }
  }

  function finish() {
    complete(me.id);
    router.replace("/rep");
  }

  /* Each screen leads with a live preview of the real thing, then one headline and one line. */
  const screens = [
    { preview: <PathPreview />, eyebrow: `Welcome, ${me.first}`, title: "One path per practice", body: "A short screening call sets your baseline. Then practise each objective, in any order, until the final call opens." },
    { preview: <CallPreview initials={me.initials} />, eyebrow: "Rehearsals", title: "Rehearse out loud, in private", body: "Real voice calls with AI doctors and nurses. Unlimited, never in your record, and your trainer never hears them." },
    { preview: <ScorePreview view={view} />, eyebrow: "Scoring", title: "How you're scored", body: scoreLine(view) },
  ];
  const STEPS = screens.length + 2;

  return (
    <div ref={top} className="flex min-h-full flex-1 flex-col gap-6 px-5 pt-8">
      <div className="flex items-center gap-2"><BrandMark size={30} /><Text size="body-lg" weight="extrabold">Academy</Text>
        <div className="ml-auto flex gap-1.5">{Array.from({ length: STEPS }, (_, i) => <span key={i} className={cn("h-1.5 w-5 rounded-full", i <= step ? "bg-brand" : "bg-black/10")} />)}</div>
        {/* Onboarding hides the rep header, so the persona switcher lives here too: otherwise a presenter is stuck as the rep. */}
        <ViewAs currentRole="Rep" compact />
      </div>

      {step < screens.length && (
        <div key={step} className="rise-in -mt-2 flex flex-1 flex-col gap-5">
          {screens[step].preview}
          <div className="flex flex-col gap-2 px-1">
            <Text size="caption" weight="extrabold" className="uppercase tracking-wider text-brand-deep">{screens[step].eyebrow}</Text>
            <Text as="h1" size="hero" weight="extrabold" tracking="tight" className="leading-tight">{screens[step].title}</Text>
            <Text as="p" size="subhead" tone="muted" className="leading-relaxed">{screens[step].body}</Text>
          </div>
          <BottomBar className="flex-row">
            {step > 0 && <Button size="lg" variant="secondary" onClick={() => setStep(step - 1)}>Back</Button>}
            <Button size="lg" fullWidth className="flex-1" onClick={() => setStep(step + 1)}>{step === 0 ? "Show me how" : "Continue"}</Button>
          </BottomBar>
        </div>
      )}

      {step === screens.length && (
        <div className="rise-in flex flex-1 flex-col gap-5">
          <div className="grid size-16 place-items-center rounded-panel bg-tint text-brand-deep"><ShieldCheck className="size-7" aria-hidden="true" /></div>
          <Text as="h1" size="hero" weight="extrabold" tracking="tight" className="leading-tight">Before your first voice session</Text>
          <div className="squircle rounded-panel border border-hair bg-card p-4">
            <Text as="p" size="body-lg" tone="muted" className="leading-relaxed">{settings.consentText}</Text>
          </div>
          <BottomBar>
            <Button size="lg" fullWidth onClick={() => { setConsent(me.id, true); setStep(screens.length + 1); }}>I agree</Button>
            <Button size="lg" fullWidth variant="ghost" onClick={() => { setConsent(me.id, false); finish(); }}>Not now · I'll type instead</Button>
          </BottomBar>
        </div>
      )}

      {step === screens.length + 1 && (
        <div className="rise-in flex flex-1 flex-col gap-5">
          <div className="grid size-16 place-items-center rounded-panel bg-tint text-brand-deep"><Mic className="size-7" aria-hidden="true" /></div>
          <Text as="h1" size="hero" weight="extrabold" tracking="tight" className="leading-tight">Quick mic check</Text>
          <Text as="p" size="subhead" tone="muted">Say a few words. The bar should move.</Text>
          <div className="flex h-16 items-end gap-1.5" aria-hidden="true">
            {Array.from({ length: 24 }, (_, i) => (
              <span key={i} className={cn("w-full rounded-full transition-all", i < (level / 100) * 24 ? "bg-brand" : "bg-black/10")} style={{ height: `${20 + ((i * 37) % 60)}%` }} />
            ))}
          </div>
          {micState === "blocked" && <Text tone="warn" weight="semibold">The browser blocked the microphone. You can still type in every call.</Text>}
          <BottomBar>
            {micState !== "on" ? <Button size="lg" fullWidth onClick={testMic}><Mic className="size-4" aria-hidden="true" />Test my microphone</Button>
              : <Button size="lg" fullWidth onClick={finish}><AgentIcon className="size-4" aria-hidden="true" />Sounds good, let&apos;s go</Button>}
            <Button size="lg" fullWidth variant="ghost" onClick={finish}>Skip</Button>
          </BottomBar>
        </div>
      )}
    </div>
  );
}
