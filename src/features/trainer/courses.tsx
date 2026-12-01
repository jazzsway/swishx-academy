"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Search } from "lucide-react";
import { useApp, current, live } from "@/store/app-store";
import { counts, fmtDate, pct } from "@/store/selectors";
import { product } from "@/data/org";
import { courseMinutes } from "@/lib/learning";
import { PageHeading } from "@/components/patterns/page-heading";
import { DataTable } from "@/components/patterns/data-table";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Field } from "@/components/ui/field";
import { Text } from "@/components/ui/text";
import { VersionChip } from "@/components/patterns/academy";
import type { Course } from "@/data/types";
import { courseCardCount } from "@/lib/short-form";
import { NewCourseModal } from "./course-start";
import { useToast, Toast } from "@/components/patterns/toast";
import { TOAST_KEY } from "./course/course-frame";

const FILTERS = [
  { id: "all", label: "All" },
  { id: "live", label: "Published" },
  // v1-hidden: { id: "review", label: "In review" }, { id: "expiring", label: "Expiring soon" },
  { id: "draft", label: "Drafts" },
] as const;

export function CourseCatalogue() {
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  /* A course closed from its workspace says what happened here, where the trainer lands. */
  const { message, open, showToast } = useToast();
  useEffect(() => { try { const t = sessionStorage.getItem(TOAST_KEY); if (t) { sessionStorage.removeItem(TOAST_KEY); showToast(t); } } catch { /* storage off */ } }, [showToast]);
  const courses = useApp((s) => s.courses);
  const progress = useApp((s) => s.progress);
  const [q, setQ] = useState("");
  const [f, setF] = useState<(typeof FILTERS)[number]["id"]>("all");

  const rows = courses.filter((c) => {
    if (q && !c.title.toLowerCase().includes(q.toLowerCase())) return false;
    const st = current(c).state;
    if (f === "live") return !!live(c);
    if (f === "draft") return st !== "published";
    return true;
  });

  return (
    <div className="flex flex-col gap-6">
      <PageHeading title="Your practices" description="Everything you've built, whether it's live, and how many reps are checked in on it."
        actions={<><Button size="lg" onClick={() => setCreating(true)}><Plus className="size-4" aria-hidden="true" />Create a practice</Button><NewCourseModal open={creating} onClose={() => setCreating(false)} /></>} />
      <div className="flex flex-wrap items-center gap-3">
        <div className="w-full max-w-[320px]"><Field iconLeft={<Search className="size-4" />} placeholder="Search practices" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search practices" /></div>
        <div className="flex flex-wrap gap-2">
          {FILTERS.map((x) => <Chip key={x.id} size="lg" selected={f === x.id} onClick={() => setF(x.id)}>{x.label}</Chip>)}
        </div>
      </div>
      <DataTable<Course>
        rows={rows}
        rowKey={(c) => c.id}
        onRowClick={(c) => router.push(`/trainer/courses/${c.id}`)}
        empty="No practices match."
        columns={[
          { key: "title", header: "Practice", cell: (c) => (
            <div className="flex flex-col gap-0.5 py-1">
              <Text size="body-lg" weight="semibold">{c.title}</Text>
              <Text size="caption" tone="subtle">{product(c.productId)?.brand ?? "Company"} · {c.origin === "direct" ? `${c.objectives?.length ?? 0} objective${c.objectives?.length === 1 ? "" : "s"} · ${c.modules.length ? `${c.modules.length} file${c.modules.length === 1 ? "" : "s"} for reps, ${c.settings.materialOptional ? "optional" : "mandatory"}` : "no material for reps"}` : c.format === "short" ? `Short form · ${courseCardCount(c.modules)} cards` : `Long form · ${c.type === "personalised" ? "Personalised" : "Same for everyone"} · ${courseMinutes(c)} min`}</Text>
            </div>) },
          { key: "state", header: "Current version", cell: (c) => {
            const v = current(c);
            return <div className="flex items-center gap-2"><Text size="body" weight="semibold">v{v.version}</Text><VersionChip state={v.state} /></div>;
          } },
          { key: "live", header: "Live version", secondary: true, cell: (c) => { const lv = live(c); return lv ? <Text tone="muted">v{lv.version} · since {fmtDate(lv.publishedAt)}</Text> : <Text tone="faint">Not published</Text>; } },
          { key: "assigned", header: "Assigned", numeric: true, cell: (c) => progress.filter((p) => p.courseId === c.id).length || "—" },
          { key: "cert", header: "Checked in", numeric: true, cell: (c) => { const ps = progress.filter((p) => p.courseId === c.id); return ps.length ? `${pct(counts(ps).certified, ps.length)}%` : "—"; } },
          { key: "upd", header: "Updated", secondary: true, cell: (c) => fmtDate(c.updatedAt) },
        ]}
      />
      <Toast message={message} open={open} />
    </div>
  );
}
