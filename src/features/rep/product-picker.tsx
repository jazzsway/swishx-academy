"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Pill, Search, X } from "lucide-react";
import { cn } from "@/lib/cn";
import type { Product } from "@/data/types";
import { PRODUCTS } from "@/data/org";
import { Text } from "@/components/ui/text";

const about = (p: Product) => `${p.generic} · ${p.therapyArea}`;
const matches = (p: Product, q: string) =>
  [p.brand, p.generic, ...p.therapyAreas, ...p.indications.flatMap((i) => [i.short, i.full])].some((t) => t.toLowerCase().includes(q));

/**
 * The product a roleplay is about: search by brand, generic name, therapy area or condition. The rep's own
 * products come first, then everything else. Once picked it folds to one row with Change.
 */
export function ProductPicker({ value, mine, open, onOpen, onPick }: {
  value?: string; mine: string[]; open: boolean; onOpen: () => void; onPick: (id: string) => void;
}) {
  const [q, setQ] = useState("");
  const input = useRef<HTMLInputElement>(null);
  /* Reopened with Change: ready to type. Not on arrival, so the keyboard doesn't cover the list. */
  const seen = useRef(open);
  useEffect(() => { if (open && !seen.current) input.current?.focus({ preventScroll: true }); seen.current = open; if (!open) setQ(""); }, [open]);
  const picked = PRODUCTS.find((p) => p.id === value);
  const term = q.trim().toLowerCase();
  const groups = term
    ? [{ label: "", list: PRODUCTS.filter((p) => matches(p, term)).sort((a, b) => Number(b.brand.toLowerCase().startsWith(term)) - Number(a.brand.toLowerCase().startsWith(term))) }]
    : [{ label: "Your products", list: PRODUCTS.filter((p) => mine.includes(p.id)) }, { label: mine.length ? "All other products" : "All products", list: PRODUCTS.filter((p) => !mine.includes(p.id)) }].filter((g) => g.list.length);
  const ready = (p: Product) => p.status !== "Awaiting approval";
  const none = term && !groups[0].list.length;

  if (!open && picked)
    return (
      <section className="flex flex-col gap-2" aria-label="Product">
        <Text size="label" weight="semibold" tone="muted">Product</Text>
        <div className="flex items-center gap-3 rounded-panel bg-card p-3 shadow-hair">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-tint text-brand-deep"><Pill className="size-4.5" aria-hidden="true" /></span>
          <span className="flex min-w-0 flex-1 flex-col"><Text size="body-lg" weight="bold" truncate>{picked.brand}</Text><Text size="caption" tone="subtle" truncate>{about(picked)}</Text></span>
          <button type="button" onClick={onOpen} className="focus-ring min-h-11 shrink-0 rounded-full px-3 text-body font-bold text-brand-deep hover:underline">Change</button>
        </div>
      </section>
    );

  return (
    <section className="flex flex-col gap-3" aria-label="Product">
      <label htmlFor="product-search" className="text-label font-semibold text-ink-2">Which product is it about?</label>
      <div className="relative -mt-1">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4.5 -translate-y-1/2 text-ink-4" aria-hidden="true" />
        <input ref={input} id="product-search" type="text" role="searchbox" autoComplete="off" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name or condition"
          onKeyDown={(e) => { const first = groups[0]?.list.find(ready); if (e.key === "Enter" && term && first) { e.preventDefault(); onPick(first.id); } }}
          className="squircle h-12 w-full rounded-control border border-hair-2 bg-card pl-10.5 pr-11 text-body-lg outline-none transition-colors placeholder:text-ink-4 focus:border-brand" />
        {q && <button type="button" aria-label="Clear search" onClick={() => { setQ(""); input.current?.focus(); }} className="absolute right-0.5 top-0.5 grid size-11 place-items-center rounded-full text-ink-3 hover:text-ink"><X className="size-4" aria-hidden="true" /></button>}
      </div>
      {none && <Text size="body" tone="subtle" className="py-4 text-center">No product matches “{q.trim()}”. Check the spelling, or try the condition it treats.</Text>}
      {!none && groups.map((g) => (
        <div key={g.label} className="flex flex-col gap-2">
          {g.label && <Text size="caption" weight="bold" tone="subtle">{g.label}</Text>}
          <ul className="flex flex-col divide-y divide-hair overflow-hidden rounded-panel bg-card shadow-hair">
            {g.list.map((p) => (
              <li key={p.id}>
                <button type="button" disabled={!ready(p)} aria-pressed={p.id === value} onClick={() => onPick(p.id)}
                  className={cn("flex min-h-14 w-full items-center gap-3 px-3.5 py-2.5 text-left transition-colors enabled:hover:bg-subtle disabled:opacity-55", p.id === value && "bg-tint/70")}>
                  <span className="flex min-w-0 flex-1 flex-col"><Text size="body-lg" weight="bold" truncate>{p.brand}</Text><Text size="caption" tone="subtle" truncate>{about(p)}</Text></span>
                  {!ready(p) ? <Text size="caption" tone="subtle" className="shrink-0">Not approved yet</Text> : p.id === value && <Check className="size-4.5 shrink-0 text-brand-deep" aria-label="Selected" />}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}
