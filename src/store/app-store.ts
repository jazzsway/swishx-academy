"use client";

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import type {
  Attempt, AudienceRules, Campaign, Course, CourseSettings, CourseVersion, District, LibraryVisibility, Material, MlrComment,
  Module, Notification, PointEvent, PointKind, PracticeSession, Progress, RoleplayResult, Scenario, Source, Transition, User,
} from "@/data/types";
import { SEED_LIBRARY_VIEWS, SEED_MATERIALS, SEED_SEARCHES } from "@/data/library";
import { DEMO_TAGS, seed } from "@/data/seed";
import { TODAY, product, registerUploads } from "@/data/org";
import { registerScenarios } from "@/data/scenarios";
import { FIELD_KIT_MANAGER, FIELD_KIT_SAFETY, FIELD_KIT_OBJECTIVES, FIELD_KIT_SCENARIO, FIELD_KIT_SCREENER, FIELD_KIT_ID } from "@/data/courses/field-kit";
import { CALL_CHECK_ID, CALL_CHECK_SCENARIOS } from "@/data/courses/call-check";
import { SWITCH_ID, SWITCH_SCENARIOS } from "@/data/courses/switch-talk";
import { SWISHX_WRITTEN, defaultSettings } from "@/data/courses";
import { DIRECT_DEMO_SCENARIOS } from "@/data/courses/direct-demo";
import { DEMO_REPS } from "@/data/direct-progress";
import { PRIYA_PRACTICE } from "@/data/practice-seed";
import { buildPath } from "@/lib/learning";
import { AE_LINE } from "@/lib/roleplay-draft";
import { openingFor, spoken } from "@/lib/scenario-set";
import { POINTS, seedPoints } from "@/lib/points";
import type { ScoringSettings } from "@/lib/scoring";

/* Seeded roleplays are findable before saved state loads. */
registerScenarios([FIELD_KIT_SCREENER, FIELD_KIT_SCENARIO, FIELD_KIT_MANAGER, FIELD_KIT_SAFETY, ...CALL_CHECK_SCENARIOS, ...SWITCH_SCENARIOS, ...DIRECT_DEMO_SCENARIOS]);

/** The field structure is set up by the SwishX team; clients ask for changes rather than edit it. */
export interface StructureRequest {
  id: string;
  at: string;
  kind: string;
  text: string;
  effective?: string;
  file?: string;
  by: string;
}

/** Org-wide. The scoring fields (mode, rep visibility, gates) are optional so saved demo state keeps working; see lib/scoring.ts for defaults. */
export interface OrgSettings extends ScoringSettings {
  practiceRetentionDays: number;
  recordingRetention: string;
  consentText: string;
}

const DEFAULT_SETTINGS: OrgSettings = {
  practiceRetentionDays: 30,
  recordingRetention: "Check-in validity + 1 year",
  consentText:
    "Voice sessions are recorded and analysed by AI to score your conversation. Assessment recordings can be heard by you, your manager and your trainer, and are kept for your check-in period plus one year. Roleplay recordings are visible only to you and delete after 30 days. No voiceprint is created.",
};

type Seeded = ReturnType<typeof seed>;

export interface AppState extends Seeded {
  hydrated: boolean;
  viewAsId: string;
  onboarded: Record<string, boolean>;
  voiceConsent: Record<string, boolean>;
  streaks: Record<string, { days: number; last: string }>;
  xpBase: Record<string, number>;
  /** Points reps earned, for the monthly leaderboard. */
  points: PointEvent[];
  settings: OrgSettings;
  nudges: Record<string, string>;
  materials: Material[];
  /** Blocks a rep opened while exploring (not for credit). Carried into a for-credit path later. */
  explored: Record<string, string[]>;
  libraryViews: Record<string, number>;
  searches: { q: string; results: number; count: number }[];
  /** Presenter mode: demo shortcuts (tap-to-answer on calls). Off for pilots. */
  presenter: boolean;
  structureRequests: StructureRequest[];
  uploads: Source[];
  /** Scenarios trainers built in the roleplay builder. */
  scenarios: Scenario[];

  setHydrated: () => void;
  setPresenter: (v: boolean) => void;
  requestStructureChange: (r: Omit<StructureRequest, "id" | "at">) => void;
  addUploads: (list: Source[]) => void;
  removeUpload: (id: string) => void;
  viewAs: (userId: string) => void;
  /** Profile edits: name, email, position, picture. */
  updateUser: (userId: string, patch: Partial<Pick<User, "name" | "first" | "initials" | "email" | "title" | "photo">>) => void;
  resetDemo: () => void;
  completeOnboarding: (userId: string) => void;
  setVoiceConsent: (userId: string, v: boolean) => void;
  touchStreak: (userId: string) => void;
  /** Adds points. With a key, only once: finishing the same module twice earns once. */
  earn: (userId: string, kind: PointKind, label: string, opts?: { points?: number; key?: string }) => void;
  notify: (n: Omit<Notification, "id" | "at" | "read">) => void;
  markRead: (userId: string, id?: string) => void;

  /* Trainer: courses */
  createCourse: (c: Pick<Course, "title" | "productId" | "format" | "template" | "type" | "objective" | "audience" | "sourceIds" | "competencyIds" | "scope" | "writtenFor" | "teams"> & { visibility?: LibraryVisibility; origin?: Course["origin"]; roleplaySourceIds?: string[]; screening?: boolean }) => string;
  /** Roleplay builder: adds or replaces a trainer-built scenario and attaches it to its course. */
  saveScenario: (sc: Scenario, use: { practice: boolean; final: boolean }) => void;
  removeScenario: (id: string) => void;
  setModules: (courseId: string, modules: Module[]) => void;
  updateCourse: (courseId: string, patch: Partial<Course>) => void;
  updateSettings: (courseId: string, patch: Partial<CourseSettings>) => void;
  startNewVersion: (courseId: string) => void;
  /** Throws away the open draft: back to the live version, or the whole course if it was never published. */
  discardDraft: (courseId: string) => void;
  backToDraft: (courseId: string) => void;
  markReady: (courseId: string, acknowledged: string[]) => void;
  markSubmitted: (courseId: string, d: { date: string; vaultId?: string; note?: string }) => void;
  recordChanges: (courseId: string, comments: string[]) => void;
  resolveComment: (courseId: string, commentId: string, resolved: boolean) => void;
  recordApproval: (courseId: string, d: { docNumber: string; approvedAt: string; expiresAt: string }) => void;
  /** Publish the draft. With a plan, the people on the old version are handled group by group; otherwise by the transition. */
  publish: (courseId: string, transition: Transition, plan?: RolloutPlan) => void;
  withdraw: (courseId: string, reason: string) => void;
  assign: (courseId: string, rules: AudienceRules, type: Progress["assignType"], dueAt: string | undefined, campaignId?: string, startsAt?: string, mode?: Progress["mode"]) => number;
  /** Creates the campaign as scheduled; startCampaign assigns it. */
  createCampaign: (c: Omit<Campaign, "id" | "status" | "ownerId">) => string;
  /** Assigns the courses to everyone matching, and pulls in people who already had them. */
  startCampaign: (id: string) => { created: number; linked: number; elsewhere: number };

  /* Rep */
  startCourse: (progressId: string) => void;
  skipScreening: (progressId: string) => void;
  saveScreening: (progressId: string, d: { overall: number; scores: Record<string, number>; call?: RoleplayResult }) => void;
  completeBlock: (progressId: string, blockId: string, minutes: number) => void;
  submitAssessment: (progressId: string, attempt: Attempt) => void;
  /** One scenario of a direct training's call, scored. A retry replaces the earlier result. */
  saveScenarioRun: (progressId: string, scenarioId: string, r: { score: number; passed: boolean; call?: RoleplayResult; scores?: Record<string, number>; hints?: number }) => void;
  /** The situations drawn for a rep's next call, by objective. */
  setDraws: (progressId: string, draws: Record<string, string>) => void;
  /** A direct training's screening, one situation at a time, so stopping partway keeps what's done. */
  saveScreeningPart: (progressId: string, scenarioId: string, result: NonNullable<Progress["screeningPart"]>[number]["result"]) => void;
  attest: (progressId: string, name: string) => void;
  addPractice: (s: Omit<PracticeSession, "id" | "deletesAt">) => string;
  setPracticeShared: (id: string, shared: boolean) => void;
  deletePractice: (id: string) => void;
  markPracticeSeen: (id: string) => void;

  /* Manager */
  decideVerify: (progressId: string, d: { approve: boolean; note: string; focus: string[]; by: string; delegate?: boolean }) => void;
  nudge: (progressId: string, by: string) => boolean;
  addCoachingNote: (progressId: string, by: string, text: string) => void;

  /* Admin */
  addUser: (u: Omit<User, "id" | "initials" | "active">) => void;
  setUserActive: (id: string, active: boolean) => void;
  updateOrgSettings: (patch: Partial<OrgSettings>) => void;

  /* Library */
  markExplored: (userId: string, blockId: string) => void;
  recordView: (id: string) => void;
  recordSearch: (q: string, results: number) => void;
  selfEnroll: (courseId: string, userId: string) => string;
  addMaterial: (m: Omit<Material, "id" | "createdAt" | "ownerId">) => string;
  setMaterialVisibility: (id: string, v: LibraryVisibility) => void;
}

export const nowIso = () => {
  /* Demo clock: the fixed demo day, at the real time of day, so ordering still works. */
  const real = new Date();
  const d = new Date(TODAY);
  d.setHours(real.getHours(), real.getMinutes(), real.getSeconds());
  return d.toISOString();
};
/** How each kind of new version reads in the history. */
/**
 * What happens to the people on the live version when a new one is published, group by group. Not started
 * always move to the new version. In progress carry on where they are, or start over. Completed stay
 * certified, or recertify on the new version by a due date.
 */
export interface RolloutPlan { inProgress: "keep" | "restart"; completed: "keep" | "recertify"; recertifyDays: number }

export const TRANSITION_LABEL: Record<Transition, string> = {
  minor: "Progress carries over", restart_open: "Anyone not finished restarts", restart: "Everyone restarts", recertify: "Everyone checks in again",
};

const dayStr = (iso: string) => iso.slice(0, 10);
const addDays = (iso: string, n: number) => {
  const d = new Date(iso);
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
};
const uid = (p: string) => `${p}-${Math.random().toString(36).slice(2, 8)}`;

function initial() {
  const s = seed();
  return {
    ...s,
    viewAsId: "u-maya",
    onboarded: { "u-david": true, ...Object.fromEntries(DEMO_REPS.filter((x) => x.onboarded).map((x) => [x.id, true])) } as Record<string, boolean>,
    voiceConsent: { "u-david": true } as Record<string, boolean>,
    streaks: { "u-priya": { days: 6, last: "2026-11-05" } } as Record<string, { days: number; last: string }>,
    xpBase: { "u-priya": 940, "u-david": 1320 } as Record<string, number>,
    points: seedPoints(s.users),
    settings: DEFAULT_SETTINGS,
    nudges: {} as Record<string, string>,
    /* v1-hidden: the Library's playlists are cut from SwishX-written lessons, so they go with them. */
    materials: SWISHX_WRITTEN ? SEED_MATERIALS : [],
    /* Priya opened a few Lumora blocks from the Library while AD 101 keeps screening locked. */
    explored: { "u-priya": ["lm3-b1", "lm3-b2", "lm4-b1"] } as Record<string, string[]>,
    libraryViews: SEED_LIBRARY_VIEWS,
    searches: SEED_SEARCHES,
    presenter: false,
    structureRequests: [] as StructureRequest[],
    uploads: [] as Source[],
    /* The direct course's roleplay ships in the demo; trainers' own join it. */
    scenarios: [FIELD_KIT_SCREENER, FIELD_KIT_SCENARIO, FIELD_KIT_MANAGER, FIELD_KIT_SAFETY, ...CALL_CHECK_SCENARIOS, ...SWITCH_SCENARIOS, ...DIRECT_DEMO_SCENARIOS] as Scenario[],
  };
}

export const current = (c: Course): CourseVersion => c.versions[c.versions.length - 1];

/** Blocks explored earlier count toward a for-credit path on the same approved version. */
function withExplored(p: Progress, mods: Module[], explored: string[] = []) {
  const ids = new Set(mods.flatMap((m) => m.blocks.map((b) => b.id)));
  return [...new Set([...p.completedBlocks, ...explored.filter((b) => ids.has(b))])];
}
export const live = (c: Course): CourseVersion | undefined =>
  [...c.versions].reverse().find((v) => v.state === "published");

function mapCourse(state: AppState, id: string, fn: (c: Course) => Course): Partial<AppState> {
  return { courses: state.courses.map((c) => (c.id === id ? { ...fn(c), updatedAt: dayStr(nowIso()) } : c)) };
}

function mapCurrent(c: Course, fn: (v: CourseVersion) => CourseVersion): Course {
  return { ...c, versions: c.versions.map((v, i) => (i === c.versions.length - 1 ? fn(v) : v)) };
}

function hist(v: CourseVersion, action: string, note?: string): CourseVersion {
  return { ...v, history: [...v.history, { at: dayStr(nowIso()), by: "Maya Chen", action, note }] };
}

function matches(u: User, r: AudienceRules) {
  if (!u.active) return false;
  if (r.userIds.includes(u.id)) return true;
  if (r.roles.length && !r.roles.some((x) => u.roles.includes(x))) return false;
  if (r.divisionIds.length && !r.divisionIds.includes(u.divisionId ?? "")) return false;
  if (r.regionIds.length && !r.regionIds.includes(u.regionId ?? "")) return false;
  if (r.districtIds.length && !r.districtIds.includes(u.districtId ?? "")) return false;
  if (r.hiredWithinDays) {
    const days = (TODAY.getTime() - new Date(u.hireDate).getTime()) / 86400000;
    if (days > r.hiredWithinDays) return false;
  }
  return r.roles.length + r.divisionIds.length + r.regionIds.length + r.districtIds.length + (r.hiredWithinDays ? 1 : 0) > 0;
}

export function audienceMatches(users: User[], r: AudienceRules) {
  return users.filter((u) => matches(u, r));
}

/** v51 copy change, applied to saved state: exact old phrases to their check-in wording. */
const CHECK_IN_WORDS: [string, string][] = [
  ["Certification validity + 1 year", "Check-in validity + 1 year"],
  ["for your certification period plus one year", "for your check-in period plus one year"],
  ["annual compliance recertification", "annual compliance re-check-in"],
  ["Certificate expiring", "Check-in expiring"],
  ["Retake it to stay certified.", "Retake it to stay checked in."],
  ["You're certified on ", "You're checked in on "],
  ["You're certified", "You're checked in"],
  ["Your certificate is ready.", "You're checked in."],
  ["Time to recertify", "Time to check in again"],
  ["to stay certified.", "to stay checked in."],
  ["Certified · ", "Checked in · "],
  ["\"Recertify\"", "\"Check in again\""],
];

export const useApp = create<AppState>()(
  persist(
    (set, get) => ({
      ...initial(),
      hydrated: false,

      setHydrated: () => { registerUploads(get().uploads); registerScenarios(get().scenarios); set({ hydrated: true }); },
      addUploads: (list) => set((s) => { const uploads = [...s.uploads, ...list]; registerUploads(uploads); return { uploads }; }),
      removeUpload: (id) => set((s) => { const uploads = s.uploads.filter((u) => u.id !== id); registerUploads(uploads); return { uploads }; }),
      viewAs: (userId) => set({ viewAsId: userId }),
      updateUser: (userId, patch) => set((s) => ({ users: s.users.map((u) => (u.id === userId ? { ...u, ...patch } : u)) })),
      setPresenter: (v) => set({ presenter: v }),
      requestStructureChange: (r) => set((s) => ({ structureRequests: [{ ...r, id: uid("sr"), at: nowIso() }, ...s.structureRequests] })),
      resetDemo: () => set((s) => { registerUploads([]); registerScenarios([FIELD_KIT_SCREENER, FIELD_KIT_SCENARIO, FIELD_KIT_MANAGER, FIELD_KIT_SAFETY, ...CALL_CHECK_SCENARIOS, ...SWITCH_SCENARIOS, ...DIRECT_DEMO_SCENARIOS]); return { ...initial(), hydrated: true, presenter: s.presenter }; }),
      completeOnboarding: (userId) => set((s) => ({ onboarded: { ...s.onboarded, [userId]: true } })),
      setVoiceConsent: (userId, v) => set((s) => ({ voiceConsent: { ...s.voiceConsent, [userId]: v } })),

      touchStreak: (userId) =>
        set((s) => {
          const today = dayStr(TODAY.toISOString());
          const cur = s.streaks[userId];
          if (cur?.last === today) return {};
          const yesterday = addDays(TODAY.toISOString(), -1);
          const days = cur && cur.last === yesterday ? cur.days + 1 : 1;
          const bonus: PointEvent[] = days > 1 ? [{ id: uid("pt"), userId, at: nowIso(), kind: "streak", points: POINTS.streak.points, label: `Day ${days} of your streak` }] : [];
          return { streaks: { ...s.streaks, [userId]: { days, last: today } }, points: [...s.points, ...bonus] };
        }),

      earn: (userId, kind, label, opts) =>
        set((s) => {
          const id = opts?.key ? `pt-${opts.key}` : uid("pt");
          if (opts?.key && s.points.some((e) => e.id === id)) return {};
          return { points: [...s.points, { id, userId, at: nowIso(), kind, points: opts?.points ?? POINTS[kind].points, label }] };
        }),

      notify: (n) =>
        set((s) => ({ notifications: [{ ...n, id: uid("n"), at: nowIso(), read: false }, ...s.notifications] })),
      markRead: (userId, id) =>
        set((s) => ({
          notifications: s.notifications.map((n) => (n.userId === userId && (!id || n.id === id) ? { ...n, read: true } : n)),
        })),

      createCourse: (c) => {
        const id = uid("c");
        const direct = c.origin === "direct";
        /* Chosen under the course name at creation; on unless the trainer turned it off. Short form never screens. */
        const screens = c.format !== "short" && (c.screening ?? (c.type === "personalised" || direct));
        const { screening: _screening, ...rest } = c;
        void _screening;
        const course: Course = {
          // Roleplay doctors are product-specific; only Lumora has an approved one today. Direct courses build their own.
          ...rest, id, modules: [], items: [], scenarioIds: !direct && c.type === "personalised" && c.productId === "p-lumora" ? ["sc-kim"] : [],
          settings: {
            /* The house defaults (the demo no longer has the SwishX-written course these used to be copied from). */
            ...defaultSettings(c.type),
            /* Direct courses screen with the roleplay call alone: there are no questions to screen with. */
            screening: screens,
            screeningCall: screens && (direct || c.productId === "p-lumora"),
            assessmentCall: false,
            assessmentScenarioId: undefined,
            baseline: screens,
            finalNoHints: true,
            /* A new training with the trainer's own material: reps can go straight to the assessments; the files are there to look through (Settings can make them mandatory). */
            materialOptional: direct ? true : undefined,
            verify: "auto", // v1-hidden: was c.type === "personalised" ? "manager" : "auto" 
            /* A direct course is done when every file is seen; a final call, once attached, adds the assessment. */
            completion: direct ? { path: true, assessment: false, verify: false, attestation: false, checks: 0 }
              : c.type === "personalised"
              ? { path: true, assessment: true, verify: true, attestation: true, checks: 0 }
              : { path: true, assessment: false, verify: false, attestation: true, checks: 80 },
          },
          versions: [{ version: 1, versionId: `NEW-v1-${id.slice(-4)}`, state: "draft", comments: [], acknowledged: [], modules: [],
            history: [{ at: dayStr(nowIso()), by: "Maya Chen", action: direct ? "Created from your materials" : "Created with AI" }] }],
          ownerId: "u-maya", updatedAt: dayStr(nowIso()),
          visibility: c.visibility ?? "audience", prerequisites: [], allowExplore: true,
        };
        set((s) => ({ courses: [course, ...s.courses] }));
        return id;
      },

      saveScenario: (sc, use) =>
        set((s) => {
          const scenarios = [...s.scenarios.filter((x) => x.id !== sc.id), { ...sc, use: [...(use.final ? ["assessment" as const] : []), ...(use.practice ? ["practice" as const] : [])] }];
          registerScenarios(scenarios);
          return {
            scenarios,
            ...mapCourse(s, sc.courseId, (c) => {
              const settings = use.final
                ? { ...c.settings, assessmentCall: true, assessmentScenarioId: sc.id, completion: { ...c.settings.completion, assessment: true } }
                : c.settings.assessmentScenarioId === sc.id
                  ? { ...c.settings, assessmentCall: false, assessmentScenarioId: undefined, completion: { ...c.settings.completion, assessment: c.type === "personalised" } }
                  : c.settings;

              return { ...c, scenarioIds: c.scenarioIds.includes(sc.id) ? c.scenarioIds : [...c.scenarioIds, sc.id], settings };
            }),
          };
        }),
      removeScenario: (id) =>
        set((s) => {
          const sc = s.scenarios.find((x) => x.id === id);
          const scenarios = s.scenarios.filter((x) => x.id !== id);
          registerScenarios(scenarios);
          if (!sc) return { scenarios };
          return {
            scenarios,
            ...mapCourse(s, sc.courseId, (c) => ({
              ...c, scenarioIds: c.scenarioIds.filter((x) => x !== id),
              settings: c.settings.assessmentScenarioId === id ? { ...c.settings, assessmentCall: false, assessmentScenarioId: undefined, completion: { ...c.settings.completion, assessment: c.type === "personalised" } } : c.settings,
            })),
          };
        }),

      setModules: (courseId, modules) =>
        set((s) => mapCourse(s, courseId, (c) => mapCurrent({ ...c, modules }, (v) => (v.state === "draft" ? { ...v, modules } : v)))),

      updateCourse: (courseId, patch) => set((s) => mapCourse(s, courseId, (c) => ({ ...c, ...patch }))),

      updateSettings: (courseId, patch) =>
        set((s) => mapCourse(s, courseId, (c) => ({ ...c, settings: { ...c.settings, ...patch } }))),

      startNewVersion: (courseId) =>
        set((s) =>
          mapCourse(s, courseId, (c) => {
            const last = current(c);
            if (last.state === "draft" || last.state === "changes") return c;
            const base = live(c) ?? last;
            const v: CourseVersion = {
              version: last.version + 1, versionId: `${c.id.slice(2, 8).toUpperCase()}-v${last.version + 1}-${uid("x").slice(-4)}`,
              state: "draft", comments: [], acknowledged: [], modules: base.modules,
              history: [{ at: dayStr(nowIso()), by: "Maya Chen", action: `Draft v${last.version + 1} created from v${base.version}` }],
            };
            return { ...c, modules: base.modules, versions: [...c.versions, v] };
          }),
        ),

      discardDraft: (courseId) =>
        set((s) => {
          const c = s.courses.find((x) => x.id === courseId);
          if (!c) return {};
          const lv = live(c);
          if (!lv) return { courses: s.courses.filter((x) => x.id !== courseId), progress: s.progress.filter((p) => p.courseId !== courseId) };
          const cur = current(c);
          if (cur.state === "published") return {};
          return mapCourse(s, courseId, (x) => ({ ...x, modules: lv.modules, versions: x.versions.filter((v) => v.version !== cur.version) }));
        }),

      backToDraft: (courseId) =>
        set((s) => mapCourse(s, courseId, (c) => mapCurrent(c, (v) => (v.state === "ready" ? hist({ ...v, state: "draft", packageAt: undefined }, "Edited · package voided") : v)))),

      markReady: (courseId, acknowledged) =>
        set((s) =>
          mapCourse(s, courseId, (c) =>
            mapCurrent(c, (v) => hist({ ...v, state: "ready", modules: c.modules, acknowledged, packageAt: dayStr(nowIso()) }, "Checks passed · MLR package generated", acknowledged.length ? `${acknowledged.length} warning(s) acknowledged` : undefined)),
          ),
        ),

      markSubmitted: (courseId, d) =>
        set((s) => mapCourse(s, courseId, (c) => mapCurrent(c, (v) => hist({ ...v, state: "in_review", submittedAt: d.date, vaultId: d.vaultId }, "Marked as submitted", d.vaultId ? `Vault ${d.vaultId}` : d.note)))),

      recordChanges: (courseId, comments) =>
        set((s) =>
          mapCourse(s, courseId, (c) =>
            mapCurrent(c, (v) => hist({ ...v, state: "changes", comments: comments.map<MlrComment>((t) => ({ id: uid("mc"), text: t, resolved: false })) }, "Changes requested", `${comments.length} comment(s)`)),
          ),
        ),

      resolveComment: (courseId, commentId, resolved) =>
        set((s) => mapCourse(s, courseId, (c) => mapCurrent(c, (v) => ({ ...v, comments: v.comments.map((m) => (m.id === commentId ? { ...m, resolved } : m)) })))),

      recordApproval: (courseId, d) =>
        set((s) => mapCourse(s, courseId, (c) => mapCurrent(c, (v) => hist({ ...v, state: "approved", docNumber: d.docNumber, approvedAt: d.approvedAt, expiresAt: d.expiresAt }, "Recorded approval", d.docNumber)))),

      publish: (courseId, transition, plan) => {
        const s = get();
        const course = s.courses.find((c) => c.id === courseId)!;
        const cur = current(course);
        const prevLive = live(course);
        set((st) =>
          mapCourse(st, courseId, (c) => ({
            ...c,
            versions: c.versions.map((v) =>
              v.version === cur.version
                ? hist({ ...v, state: "published", modules: v.state === "published" ? v.modules : c.modules, publishedAt: dayStr(nowIso()), transition }, "Published", TRANSITION_LABEL[transition])
                : v.state === "published" ? hist({ ...v, state: "superseded" }, `Superseded by v${cur.version}`) : v,
            ),
          })),
        );
        if (!prevLive) return;
        if (plan) {
          const due = addDays(TODAY.toISOString(), plan.recertifyDays);
          const day = (d: string) => new Date(d).toLocaleDateString("en-US", { day: "numeric", month: "short" });
          const notes: Notification[] = [];
          const tell = (p: Progress, title: string, body: string) => notes.push({ id: uid("n"), userId: p.userId, at: nowIso(), read: false, title, body, href: `/rep/course/${courseId}` });
          const reset = { completedBlocks: [], path: undefined, screening: undefined, screeningPart: undefined, attempts: [], scenarioRuns: undefined, draws: undefined, verify: undefined };
          set((st) => ({
            progress: st.progress.map((p) => {
              if (p.courseId !== courseId || p.version !== prevLive.version) return p;
              const next = { ...p, version: cur.version };
              if (p.state === "not_started") return next;
              if (p.state === "certified") {
                if (plan.completed === "keep") return next;
                tell(p, "Check in again", `${course.title} has a new version. Practise and take its finals again by ${day(due)} to stay checked in.`);
                return { ...next, ...reset, state: "not_started" as const, startedAt: undefined, dueAt: due, assignType: "required" as const };
              }
              if (plan.inProgress === "keep") { tell(p, "Practice updated", `${course.title} has a new version. Your progress carries over.`); return next; }
              tell(p, "Start again", `${course.title} has a new version. Start it again from the beginning.`);
              return { ...next, ...reset, state: "not_started" as const, startedAt: undefined, certifiedAt: undefined, certExpiresAt: undefined };
            }),
          }));
          set((st) => ({ notifications: [...notes.slice(0, 400), ...st.notifications] }));
          return;
        }
        set((st) => ({
          progress: st.progress.map((p) => {
            if (p.courseId !== courseId || p.version !== prevLive.version) return p;
            if (transition === "minor") return { ...p, version: cur.version };
            const fresh = { ...p, version: cur.version, state: "not_started" as const, completedBlocks: [], path: undefined, screening: undefined, screeningPart: undefined, attempts: [], scenarioRuns: undefined, draws: undefined, startedAt: undefined, verify: undefined, certifiedAt: undefined, certExpiresAt: undefined };
            if (transition === "restart") return fresh;
            if (transition === "restart_open") return p.state === "certified" ? { ...p, version: cur.version } : fresh;
            return { ...p, version: cur.version, state: p.state === "certified" ? "learning" : p.state, completedBlocks: [], certifiedAt: undefined, verify: undefined, attempts: [], dueAt: addDays(TODAY.toISOString(), 14), assignType: "required" };
          }),
        }));
      },

      withdraw: (courseId, reason) =>
        set((s) => mapCourse(s, courseId, (c) => ({ ...c, versions: c.versions.map((v) => (v.state === "published" ? hist({ ...v, state: "withdrawn" }, "Withdrawn", reason) : v)) }))),

      assign: (courseId, rules, type, dueAt, campaignId, startsAt, mode) => {
        const s = get();
        const course = s.courses.find((c) => c.id === courseId)!;
        const v = live(course)?.version ?? current(course).version;
        const already = new Set(s.progress.filter((p) => p.courseId === courseId).map((p) => p.userId));
        const targets = audienceMatches(s.users, rules).filter((u) => !already.has(u.id));
        const at = dayStr(nowIso());
        const created: Progress[] = targets.map((u) => ({
          id: `p-${u.id}-${courseId}-${uid("a").slice(-4)}`, userId: u.id, courseId, version: v, state: "not_started",
          assignedAt: at, startsAt: startsAt && startsAt > at ? startsAt : undefined, dueAt, assignType: type, campaignId, completedBlocks: [], minutesSpent: 0, attempts: [], coachingNotes: [],
          mode: mode === "practice" || mode === "optional" ? mode : undefined,
        }));
        const notes: Notification[] = targets.slice(0, 400).map((u) => ({
          id: uid("n"), userId: u.id, at: nowIso(), read: false,
          title: mode === "practice" ? "Calls-only practice assigned" : type === "recommended" ? "Recommended practice" : "New practice assigned",
          body: `${course.title}${startsAt && startsAt > at ? ` · starts ${new Date(startsAt).toLocaleDateString("en-US", { day: "numeric", month: "short" })}` : ""}${dueAt ? ` · due ${new Date(dueAt).toLocaleDateString("en-US", { day: "numeric", month: "short" })}` : ""}${campaignId ? ` · ${s.campaigns.find((x) => x.id === campaignId)?.name ?? ""}` : ""}`,
          href: `/rep/course/${courseId}`,
        }));
        set((st) => ({ progress: [...st.progress, ...created], notifications: [...notes, ...st.notifications] }));
        return created.length;
      },

      createCampaign: (c) => {
        const id = uid("cmp");
        set((s) => ({ campaigns: [{ ...c, id, status: "scheduled", ownerId: "u-maya" }, ...s.campaigns] }));
        return id;
      },
      startCampaign: (id) => {
        const s = get();
        const cmp = s.campaigns.find((x) => x.id === id);
        if (!cmp) return { created: 0, linked: 0, elsewhere: 0 };
        const matched = new Set(audienceMatches(s.users, cmp.audience).map((u) => u.id));
        const activeElsewhere = new Set(s.campaigns.filter((x) => x.id !== id && x.status === "active").map((x) => x.id));
        let linked = 0;
        let elsewhere = 0;
        const notes: Notification[] = [];
        /* People who already have the course join the campaign. The earlier due date wins; certified people simply count. */
        const progress = s.progress.map((p) => {
          if (!cmp.courseIds.includes(p.courseId) || !matched.has(p.userId) || p.campaignId === id) return p;
          if (p.campaignId && activeElsewhere.has(p.campaignId)) { elsewhere++; return p; }
          linked++;
          /* Recertification means certified people take it again, the same way "publish as Recertify" does. */
          const recert = cmp.type === "annual" || cmp.type === "label_update";
          if (p.state === "certified" && !recert) return { ...p, campaignId: id };
          const restart = p.state === "certified";
          if (restart) p = { ...p, state: "learning", completedBlocks: [], attempts: [], verify: undefined, certifiedAt: undefined, dueAt: undefined };
          const dueAt = p.dueAt && p.dueAt < cmp.dueAt ? p.dueAt : cmp.dueAt;
          if (dueAt !== p.dueAt) notes.push({ id: uid("n"), userId: p.userId, at: nowIso(), read: false, title: restart ? "Time to check in again" : "New due date", body: `${s.courses.find((c) => c.id === p.courseId)?.title} · due ${new Date(dueAt).toLocaleDateString("en-US", { day: "numeric", month: "short" })} · ${cmp.name}`, href: `/rep/course/${p.courseId}` });
          return { ...p, campaignId: id, dueAt, assignType: "required" as const };
        });
        set((st) => ({ progress, notifications: [...notes, ...st.notifications], campaigns: st.campaigns.map((x) => (x.id === id ? { ...x, status: "active" as const } : x)) }));
        let created = 0;
        for (const courseId of cmp.courseIds) created += get().assign(courseId, cmp.audience, "required", cmp.dueAt, id);
        return { created, linked, elsewhere };
      },

      startCourse: (progressId) =>
        set((s) => ({
          progress: s.progress.map((p) => {
            if (p.id !== progressId || p.state !== "not_started") return p;
            const course = s.courses.find((c) => c.id === p.courseId)!;
            const startedAt = dayStr(nowIso());
            if (!course.settings.screening) {
              const mods = (live(course) ?? current(course)).modules;
              return { ...p, startedAt, state: "learning", path: buildPath(mods, {}, "full"), completedBlocks: withExplored(p, mods, s.explored[p.userId]) };
            }
            return { ...p, startedAt, state: "screening" };
          }),
        })),

      saveScenarioRun: (progressId, scenarioId, r) =>
        set((s) => ({
          progress: s.progress.map((p) => {
            if (p.id !== progressId) return p;
            const tries = (p.scenarioRuns?.[scenarioId]?.tries ?? 0) + 1;
            return { ...p, state: p.state === "certified" ? p.state : "assessment", scenarioRuns: { ...p.scenarioRuns, [scenarioId]: { ...r, at: nowIso(), tries } } };
          }),
        })),

      skipScreening: (progressId) =>
        set((s) => ({
          progress: s.progress.map((p) => {
            if (p.id !== progressId) return p;
            const course = s.courses.find((c) => c.id === p.courseId)!;
            const mods = (live(course) ?? current(course)).modules;
            return { ...p, state: "learning", startedAt: p.startedAt ?? dayStr(nowIso()), path: buildPath(mods, {}, "full"), completedBlocks: withExplored(p, mods, s.explored[p.userId]) };
          }),
        })),

      setDraws: (progressId, draws) =>
        set((s) => ({ progress: s.progress.map((p) => (p.id === progressId ? { ...p, draws: { ...p.draws, ...draws } } : p)) })),

      saveScreeningPart: (progressId, scenarioId, result) =>
        set((s) => ({
          progress: s.progress.map((p) => (p.id === progressId
            ? { ...p, state: p.state === "not_started" ? "learning" : p.state, startedAt: p.startedAt ?? dayStr(nowIso()), screeningPart: [...(p.screeningPart ?? []).filter((x) => x.scenarioId !== scenarioId), { scenarioId, result }] }
            : p)),
        })),

      saveScreening: (progressId, d) =>
        set((s) => ({
          progress: s.progress.map((p) => {
            if (p.id !== progressId) return p;
            const course = s.courses.find((c) => c.id === p.courseId)!;
            const mods = (live(course) ?? current(course)).modules;
            return {
              ...p, state: "learning", startedAt: p.startedAt ?? dayStr(nowIso()),
              screening: { at: nowIso(), ...d }, screeningPart: undefined, path: buildPath(mods, d.scores, "screening"),
              completedBlocks: withExplored(p, mods, s.explored[p.userId]),
            };
          }),
        })),

      completeBlock: (progressId, blockId, minutes) =>
        set((s) => ({
          progress: s.progress.map((p) =>
            p.id === progressId && !p.completedBlocks.includes(blockId)
              ? { ...p, completedBlocks: [...p.completedBlocks, blockId], minutesSpent: p.minutesSpent + minutes }
              : p,
          ),
        })),

      submitAssessment: (progressId, attempt) => {
        set((s) => ({
          progress: s.progress.map((p) => {
            if (p.id !== progressId) return p;
            const attempts = [...p.attempts, attempt];
            if (attempt.passed) return { ...p, attempts, state: "assessment" };
            const course = s.courses.find((c) => c.id === p.courseId)!;
            const mods = (live(course) ?? current(course)).modules;
            const failedScores: Record<string, number> = {};
            for (const [k, v] of Object.entries(attempt.competencyScores)) failedScores[k] = attempt.failedCompetencies.includes(k) ? Math.min(v, 49) : Math.max(v, 80);
            const path = buildPath(mods, failedScores, "remediation");
            /* A retake path is re-learned, so its blocks start fresh. */
            const redo = new Set(mods.filter((m) => path.moduleIds.includes(m.id)).flatMap((m) => m.blocks.map((b) => b.id)));
            return { ...p, attempts, state: "remediation", path, completedBlocks: p.completedBlocks.filter((b) => !redo.has(b)) };
          }),
        }));
        const p = get().progress.find((x) => x.id === progressId);
        const course = get().courses.find((c) => c.id === p?.courseId);
        if (attempt.passed && p) get().earn(p.userId, "assessment", `Passed the ${course?.title ?? ""} assessment`, { key: `as-${progressId}` });
      },

      attest: (progressId, name) => {
        const s = get();
        const p = s.progress.find((x) => x.id === progressId)!;
        const course = s.courses.find((c) => c.id === p.courseId)!;
        const user = s.users.find((u) => u.id === p.userId)!;
        const at = nowIso();
        const needsManager = course.settings.verify === "manager" && course.type === "personalised";
        set((st) => ({
          progress: st.progress.map((x) =>
            x.id !== progressId ? x
              : needsManager
                ? { ...x, attestedAt: at, attestName: name, state: "awaiting_verify", verify: { status: "pending", requestedAt: dayStr(at) } }
                : { ...x, attestedAt: at, attestName: name, state: "certified", certifiedAt: dayStr(at), certExpiresAt: addDays(at, course.settings.recertMonths * 30) },
          ),
        }));
        if (!needsManager) get().earn(user.id, "certified", `Checked in · ${course.title}`, { key: `cert-${progressId}` });
        if (needsManager && user.managerId) {
          get().notify({ userId: user.managerId, title: "Waiting for your sign-off", body: `${user.name} passed ${course.title}. Review the recorded call.`, href: `/manager/verify/${progressId}` });
        }
      },

      addPractice: (sess) => {
        const id = uid("ps");
        const deletesAt = addDays(nowIso(), get().settings.practiceRetentionDays);
        set((s) => ({ practice: [{ ...sess, id, deletesAt }, ...s.practice] }));
        /* Points only: what happened in the session stays private to the rep. */
        get().earn(sess.userId, "practice", sess.kind === "roleplay" ? "Roleplay" : "Roleplay quiz", { points: sess.kind === "roleplay" ? 15 : 10, key: `ps-${id}` });
        return id;
      },
      setPracticeShared: (id, shared) => {
        const s = get();
        const ps = s.practice.find((x) => x.id === id)!;
        set((st) => ({ practice: st.practice.map((x) => (x.id === id ? { ...x, shared: shared ? { at: nowIso(), seen: false } : undefined } : x)) }));
        const user = s.users.find((u) => u.id === ps.userId);
        if (shared && user?.managerId) get().notify({ userId: user.managerId, title: "A roleplay was shared with you", body: `${user.name} shared "${ps.title}" for coaching.`, href: `/manager/team/${user.id}` });
      },
      deletePractice: (id) => set((s) => ({ practice: s.practice.filter((x) => x.id !== id) })),
      markPracticeSeen: (id) => set((s) => ({ practice: s.practice.map((x) => (x.id === id && x.shared ? { ...x, shared: { ...x.shared, seen: true } } : x)) })),

      decideVerify: (progressId, d) => {
        const s = get();
        const p = s.progress.find((x) => x.id === progressId)!;
        const course = s.courses.find((c) => c.id === p.courseId)!;
        const at = nowIso();
        const mods = (live(course) ?? current(course)).modules;
        set((st) => ({
          progress: st.progress.map((x) => {
            if (x.id !== progressId) return x;
            const verify = { ...x.verify!, status: d.approve ? ("approved" as const) : ("needs_coaching" as const), by: d.by, at: dayStr(at), note: d.note, focus: d.focus, delegate: d.delegate };
            const notes = d.note ? [...x.coachingNotes, { at, by: d.by, text: d.note }] : x.coachingNotes;
            if (d.approve) return { ...x, verify, coachingNotes: notes, state: "certified", certifiedAt: dayStr(at), certExpiresAt: addDays(at, course.settings.recertMonths * 30) };
            const scores: Record<string, number> = {};
            for (const m of mods) scores[m.competency] = d.focus.includes(m.competency) ? 40 : 90;
            const path = buildPath(mods, scores, "remediation", { focus: d.focus });
            const redo = new Set(mods.filter((m) => path.moduleIds.includes(m.id) && d.focus.includes(m.competency)).flatMap((m) => m.blocks.map((b) => b.id)));
            return { ...x, verify, coachingNotes: notes, state: "needs_coaching", path, completedBlocks: x.completedBlocks.filter((b) => !redo.has(b)) };
          }),
        }));
        if (d.approve) get().earn(p.userId, "certified", `Checked in · ${course.title}`, { key: `cert-${progressId}` });
        get().notify({
          userId: p.userId,
          title: d.approve ? `You're checked in on ${course.title}` : "Your manager left coaching notes",
          body: d.approve ? "You're checked in." : `Focus areas added to your path for ${course.title}.`,
          href: d.approve ? "/rep/me" : `/rep/course/${course.id}`,
        });
      },

      nudge: (progressId, by) => {
        const s = get();
        const last = s.nudges[progressId];
        if (last && Date.now() - new Date(last).getTime() < 48 * 3600 * 1000) return false;
        const p = s.progress.find((x) => x.id === progressId)!;
        const course = s.courses.find((c) => c.id === p.courseId)!;
        const from = s.users.find((u) => u.id === by);
        set((st) => ({ nudges: { ...st.nudges, [progressId]: new Date().toISOString() } }));
        get().notify({ userId: p.userId, title: `A nudge from ${from?.first ?? "your trainer"}`, body: `Keep going on ${course.title}. You've got this.`, href: `/rep/course/${course.id}` });
        return true;
      },

      addCoachingNote: (progressId, by, text) =>
        set((s) => ({ progress: s.progress.map((p) => (p.id === progressId ? { ...p, coachingNotes: [...p.coachingNotes, { at: nowIso(), by, text }] } : p)) })),

      addUser: (u) =>
        set((s) => ({
          users: [...s.users, { ...u, id: uid("u"), initials: u.name.split(" ").map((x) => x[0]).join("").slice(0, 2).toUpperCase(), active: true }],
        })),
      setUserActive: (id, active) => set((s) => ({ users: s.users.map((u) => (u.id === id ? { ...u, active } : u)) })),
      updateOrgSettings: (patch) => set((s) => ({ settings: { ...s.settings, ...patch } })),

      markExplored: (userId, blockId) =>
        set((s) => {
          const cur = s.explored[userId] ?? [];
          if (cur.includes(blockId)) return {};
          return { explored: { ...s.explored, [userId]: [...cur, blockId] } };
        }),
      recordView: (id) => set((s) => ({ libraryViews: { ...s.libraryViews, [id]: (s.libraryViews[id] ?? 0) + 1 } })),
      recordSearch: (q, results) =>
        set((s) => {
          const key = q.trim().toLowerCase();
          if (key.length < 3) return {};
          const hit = s.searches.find((x) => x.q === key);
          return { searches: hit ? s.searches.map((x) => (x.q === key ? { ...x, count: x.count + 1, results } : x)) : [{ q: key, results, count: 1 }, ...s.searches] };
        }),
      selfEnroll: (courseId, userId) => {
        const s = get();
        const existing = s.progress.find((p) => p.userId === userId && p.courseId === courseId);
        if (existing) return existing.id;
        const course = s.courses.find((c) => c.id === courseId)!;
        const id = `p-${userId}-${courseId}-self`;
        set((st) => ({ progress: [...st.progress, { id, userId, courseId, version: (live(course) ?? current(course)).version, state: "not_started", assignedAt: dayStr(nowIso()), assignType: "self", completedBlocks: [], minutesSpent: 0, attempts: [], coachingNotes: [] }] }));
        return id;
      },
      addMaterial: (m) => {
        const id = uid("mt");
        set((s) => ({ materials: [{ ...m, id, createdAt: dayStr(nowIso()), ownerId: "u-maya" }, ...s.materials] }));
        return id;
      },
      setMaterialVisibility: (id, v) => set((s) => ({ materials: s.materials.map((m) => (m.id === id ? { ...m, visibility: v } : m)) })),
    }),
    {
      name: "swishx-academy-v1",
      /* Bump when seed content changes shape; older demo state is replaced with a fresh seed. */
      version: 52,
      /* From v29: keep everything a trainer made. To v33: give the field kit its objectives, the practice manager and assisted mode.
         To v35: the people in situations speak in their own voice: an opening written for the situation, a patient's own side-effect line, no "our product". */
      migrate: (persisted, from) => {
        if (from < 29 || from > 51) return initial() as unknown as AppState;
        let st = persisted as AppState;
        if (from <= 32) {
          const scenarios = [...st.scenarios.filter((x) => x.courseId !== FIELD_KIT_ID), FIELD_KIT_SCREENER, FIELD_KIT_SCENARIO, FIELD_KIT_MANAGER, FIELD_KIT_SAFETY];
          const courses = st.courses.map((c) => (c.id === FIELD_KIT_ID ? { ...c, settings: { ...c.settings, finalNoHints: false }, objectives: FIELD_KIT_OBJECTIVES, scenarioIds: [...new Set([...c.scenarioIds, FIELD_KIT_MANAGER.id, FIELD_KIT_SAFETY.id])] } : c));
          st = { ...st, scenarios, courses };
        }
        /* v36: the calls-only demo training (no material for reps), its scenarios and Priya's assignment. */
        if (from <= 35 && !st.courses.some((c) => c.id === CALL_CHECK_ID)) {
          const seed = initial() as unknown as AppState;
          const course = seed.courses.find((c) => c.id === CALL_CHECK_ID);
          if (course) st = {
            ...st,
            courses: [...st.courses, course],
            scenarios: [...st.scenarios.filter((x) => x.courseId !== CALL_CHECK_ID), ...CALL_CHECK_SCENARIOS, ...SWITCH_SCENARIOS, ...DIRECT_DEMO_SCENARIOS],
            progress: [...st.progress, ...seed.progress.filter((p) => p.courseId === CALL_CHECK_ID && !st.progress.some((q) => q.id === p.id))],
          };
        }
        /* v37: a full training from the trainer's own material, first in the Trainings list and on Priya's. */
        if (from <= 36 && !st.courses.some((c) => c.id === SWITCH_ID)) {
          const seed = initial() as unknown as AppState;
          const course = seed.courses.find((c) => c.id === SWITCH_ID);
          if (course) st = {
            ...st,
            courses: [course, ...st.courses],
            scenarios: [...st.scenarios.filter((x) => x.courseId !== SWITCH_ID), ...SWITCH_SCENARIOS, ...DIRECT_DEMO_SCENARIOS],
            progress: [...st.progress, ...seed.progress.filter((p) => p.courseId === SWITCH_ID && !st.progress.some((q) => q.id === p.id))],
          };
        }
        /* v38: that training rebuilt with no material for reps, six objectives and three or four situations each.
           v39: its screening call is one of those situations, not one of its own. */
        if (from === 37 || from === 38) {
          const seed = initial() as unknown as AppState;
          const course = seed.courses.find((c) => c.id === SWITCH_ID);
          if (course) st = {
            ...st,
            courses: st.courses.map((c) => (c.id === SWITCH_ID ? course : c)),
            scenarios: [...st.scenarios.filter((x) => x.courseId !== SWITCH_ID), ...SWITCH_SCENARIOS, ...DIRECT_DEMO_SCENARIOS],
            progress: [...st.progress.filter((p) => p.courseId !== SWITCH_ID), ...seed.progress.filter((p) => p.courseId === SWITCH_ID)],
          };
        }
        /* v40: the demo is only trainings built from the trainer's own material. A fresh seed, keeping the
           trainings the trainer made themselves, with their situations and whoever was assigned them. */
        if (from <= 40) {
          const seed = initial() as unknown as AppState;
          const OLD_SEED = /^c-(compliance|ad101|lumora-launch|lumora-np|cardexa|skills|lumora-short|lib-.+|fieldkit|callcheck|switch)$/;
          const mine = st.courses.filter((c) => !OLD_SEED.test(c.id) && !seed.courses.some((x) => x.id === c.id));
          const ids = new Set(mine.map((c) => c.id));
          st = {
            ...seed, presenter: st.presenter, uploads: st.uploads, voiceConsent: st.voiceConsent, onboarded: st.onboarded,
            courses: [...seed.courses, ...mine],
            scenarios: [...seed.scenarios, ...st.scenarios.filter((x) => ids.has(x.courseId))],
            progress: [...seed.progress, ...st.progress.filter((p) => ids.has(p.courseId))],
          };
        }
        /* v42–43: Priya's past practice calls, with transcripts, for the Practice tab (replaced, so they're current). */
        if (from <= 43) st = { ...st, practice: [...st.practice.filter((p) => !PRIYA_PRACTICE.some((x) => x.id === p.id)), ...PRIYA_PRACTICE] };
        /* v45: demo objectives named as one-line objectives, not "Handle …" (only where the title is still the old one). */
        if (from <= 44) {
          const RENAME: Record<string, [string, string]> = {
            "ob-lod-cost": ["Handle “it's too expensive”", "Answer cost concerns without promising coverage"],
            "ob-lod-topical": ["Handle “the topical works fine”", "Find the patients the topical isn't controlling"],
            "ob-lod-safety": ["Handle side-effect worries", "Give safety information exactly as the PI states it"],
            "ob-sw-push": ["Handle “my patients are fine on what they take”", "Keep the call going when a doctor is happy with current treatment"],
          };
          st = { ...st, courses: st.courses.map((c) => !c.objectives?.some((o) => RENAME[o.id]?.[0] === o.title) ? c
            : { ...c, objectives: c.objectives.map((o) => (RENAME[o.id]?.[0] === o.title ? { ...o, title: RENAME[o.id][1] } : o)) }) };
        }
        /* v46: Priya hasn't started Lumora call check (overdue, screening still to do); her roleplay no longer counts toward it. */
        if (from <= 45) {
          const seed = initial() as unknown as AppState;
          const fresh = seed.progress.find((p) => p.userId === "u-priya" && p.courseId === CALL_CHECK_ID);
          const n5 = seed.notifications.find((n) => n.id === "n5");
          if (fresh) st = {
            ...st,
            progress: st.progress.map((p) => (p.userId === "u-priya" && p.courseId === CALL_CHECK_ID ? fresh : p)),
            notifications: n5 ? st.notifications.map((n) => (n.id === "n5" ? { ...n5, read: false } : n)) : st.notifications,
            practice: st.practice.map((x) => (x.id === "ps-priya-kim" ? PRIYA_PRACTICE.find((y) => y.id === x.id) ?? x : x)),
          };
        }
        /* v47: no practices in Priya's Library: the Cardexa label update leaves the demo, and Colivant is recommended to her. */
        if (from <= 46) {
          st = {
            ...st,
            courses: st.courses.filter((c) => c.id !== "c-cardexa-label"),
            progress: st.progress.filter((p) => p.courseId !== "c-cardexa-label").map((p) => (p.userId === "u-priya" && p.courseId === "c-colivant" && p.assignType === "self" ? { ...p, assignType: "recommended" as const } : p)),
            scenarios: st.scenarios.filter((x) => x.courseId !== "c-cardexa-label"),
          };
        }
        /* v48: Lumora call check gets an optional file reps can see; three more reps to switch to, one per Home case. */
        if (from <= 47) {
          const seed = initial() as unknown as AppState;
          const cc = seed.courses.find((c) => c.id === CALL_CHECK_ID);
          const ids = new Set(DEMO_REPS.map((x) => x.id));
          st = {
            ...st,
            courses: cc ? st.courses.map((c) => (c.id === CALL_CHECK_ID && !c.modules.length ? { ...c, modules: cc.modules, sourceIds: cc.sourceIds, settings: { ...c.settings, materialOptional: true }, versions: c.versions.map((v) => (v.state === "published" ? { ...v, modules: cc.modules } : v)) } : c)) : st.courses,
            users: [...st.users.filter((u) => !ids.has(u.id)), ...seed.users.filter((u) => ids.has(u.id))],
            progress: [...st.progress.filter((p) => !ids.has(p.userId)), ...seed.progress.filter((p) => ids.has(p.userId))],
            onboarded: { ...st.onboarded, ...Object.fromEntries(DEMO_REPS.map((x) => [x.id, x.onboarded])) },
          };
        }
        /* v49: Lumora call check's optional material is two files, so the header shows a multi-file attachment. */
        if (from <= 48) {
          const cc = (initial() as unknown as AppState).courses.find((c) => c.id === CALL_CHECK_ID);
          if (cc) st = { ...st, courses: st.courses.map((c) => (c.id === CALL_CHECK_ID && c.modules.length < cc.modules.length ? { ...c, modules: cc.modules, sourceIds: cc.sourceIds, versions: c.versions.map((v) => (v.state === "published" ? { ...v, modules: cc.modules } : v)) } : c)) };
        }
        /* v50: the demo practices get their tags (drug, or the topic); tags a trainer already set are kept. */
        if (from <= 49) st = { ...st, courses: st.courses.map((c) => (DEMO_TAGS[c.id] && !c.tags?.length ? { ...c, tags: DEMO_TAGS[c.id] } : c)) };
        /* v51: no more certificates; saved notifications, campaign names and settings say check-in. */
        if (from <= 50) st = JSON.parse(CHECK_IN_WORDS.reduce((j, [a, b]) => j.split(a).join(b), JSON.stringify(st))) as AppState;
        /* v52: rehearsals are roleplays, in saved points and notifications too. */
        if (from <= 51) {
          const say = (t: string) => t.replace(/Rehearsal call/g, "Roleplay").replace(/rehearsal call/g, "roleplay").replace(/Rehearsal/g, "Roleplay").replace(/rehearsal/g, "roleplay");
          st = { ...st, points: st.points.map((x) => ({ ...x, label: say(x.label) })), notifications: st.notifications.map((n) => ({ ...n, title: say(n.title), body: n.body && say(n.body) })) };
        }
        return { ...st, scenarios: st.scenarios.map((sc) => ownVoice(sc, st.courses)) };
      },
      storage: createJSONStorage(() => localStorage),
      skipHydration: true,
      partialize: ({ hydrated: _h, ...rest }) => {
        void _h;
        return Object.fromEntries(Object.entries(rest).filter(([, v]) => typeof v !== "function")) as Partial<AppState>;
      },
    },
  ),
);

/** The opening lines SwishX used to write, before each situation got its own. */
const OLD_OPENING = /What would actually be different\?$|What do our patients need to know about|What does .+ mean for my front desk\?$|I've got questions before we stock it\.$|^I've got about five minutes between patients\. What's new with .+\?$/;

/** A situation's people in their own voice: an opening written for the situation, the side effect said the way they'd say it, and no "our product" in their mouth. */
function ownVoice(sc: Scenario, courses: Course[]): Scenario {
  if (!sc.custom) return sc;
  const who = sc.character ?? "doctor";
  const brand = product(courses.find((c) => c.id === sc.courseId)?.productId)?.brand;
  const voice = (t: string) => t.replace(/\b(our|your) product\b/g, spoken(brand));
  const objections = sc.custom.objections.map((o) => {
    if (o.moment === "ae" && who !== "doctor" && /a patient of mine got a rash/.test(o.line)) return { ...o, line: AE_LINE[who](spoken(brand)) };
    return { ...o, line: voice(o.line) };
  });
  const opening = OLD_OPENING.test(sc.persona.opening) ? openingFor(who, sc.title, brand) : voice(sc.persona.opening);
  return { ...sc, persona: { ...sc.persona, opening, closing: sc.persona.closing && voice(sc.persona.closing) }, custom: { ...sc.custom, objections } };
}

export type { District };
