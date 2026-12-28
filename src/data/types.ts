/* Domain model for the Academy prototype. Mirrors PRD §3 (core concepts). */

export type Role = "trainer" | "manager" | "rep" | "admin";

export type DomainId =
  | "disease" | "clinical" | "safety" | "competitive" | "access" | "conversation" | "compliance";

export interface Domain { id: DomainId; name: string; short: string }

export interface Competency {
  id: string;
  name: string;
  domain: DomainId;
  description: string;
}

export interface Division { id: string; name: string; therapyArea: string }
export interface Region { id: string; name: string; divisionId: string }
export interface District { id: string; name: string; regionId: string; managerId: string }

export interface User {
  id: string;
  name: string;
  first: string;
  initials: string;
  email: string;
  roles: Role[];
  title: string;
  divisionId?: string;
  regionId?: string;
  districtId?: string;
  territory?: string;
  managerId?: string;
  hireDate: string;
  active: boolean;
  /** A profile picture the person uploaded, as a small data URL. */
  photo?: string;
}

export interface Indication {
  short: string;
  full: string;
  therapyAreas: string[];
  /** Variants that carry this indication. Empty means all of them. */
  variants?: string[];
  isNew?: boolean;
}

export interface Product {
  id: string;
  brand: string;
  generic: string;
  divisionId: string;
  /** Primary therapy area; `therapyAreas` holds all of them. */
  therapyArea: string;
  therapyAreas: string[];
  form: string;
  variants: string[];
  indications: Indication[];
  piSourceId: string;
  status: "Marketed" | "Launch" | "Awaiting approval";
  gradient: string;
}

export type SourceType =
  | "Prescribing Information" | "Visual aid" | "Clinical summary" | "Objection handler" | "Payer guide" | "Policy" | "Selling model" | "Uploaded file";

export type FileFormat = "pdf" | "slides" | "doc" | "video" | "audio" | "data" | "image" | "other";

export interface Source {
  id: string;
  title: string;
  type: SourceType;
  pages: number;
  docNumber?: string;
  productId?: string;
  /** Files the trainer uploaded themselves. They have no MLR doc number until they're approved. */
  uploaded?: { fileName: string; format: FileFormat; at: string };
}

export interface Citation { sourceId: string; page: number }

export interface Para { text: string; cite?: Citation; missing?: boolean }

export type BlockType = "lesson" | "keypoints" | "flashcards" | "check" | "video" | "document" | "visualaid" | "audio" | "graphic" | "scenario" | "file";

/** A short video. Captions are the approved script; scenes drive the simulated picture in the prototype. */
/** A question that pops up when a video chapter ends. The rep answers before the video continues. */
export interface ChapterCheck { question: string; options: string[]; answer: number; rationale: string }

export interface VideoSpec {
  durationSec: number;
  /** "youtube": a public video embedded from YouTube; the rest play in the simulated player. */
  origin: "upload" | "ai" | "clip" | "youtube";
  chapters: { at: number; title: string; check?: ChapterCheck }[];
  captions: { at: number; text: string }[];
  scenes: { at: number; headline: string; sub?: string; stat?: string }[];
  clipOf?: { blockId: string; from: number; to: number; title: string };
  fileName?: string;
  /** YouTube only: the video id and who made it. */
  youtubeId?: string;
  credit?: string;
}

/** Assigned pages of an approved PDF, read in-app. */
export interface DocumentSpec { sourceId: string; pages: number[]; callouts: { page: number; text: string }[] }

/** The approved visual aid, page by page, with what to say. */
export interface VisualAidSpec { sourceId: string; pages: { page: number; say: string; avoid?: string }[] }

/** An approved one-page infographic. */
export interface GraphicSpec { headline: string; stats: { value: string; label: string }[]; points: string[]; footnote?: string; sourceId?: string }

/** A file the trainer uploaded, shown to reps exactly as it is (direct courses). */
export interface FileSpec { sourceId: string; format: FileFormat; fileName: string; pages?: number; durationSec?: number }

/** Approved text read aloud (text-to-speech). Same words, so nothing new to approve. */
export interface AudioSpec { fromBlockIds: string[]; durationSec: number }

export interface Block {
  id: string;
  type: BlockType;
  title: string;
  minutes: number;
  competencies: string[];
  paragraphs?: Para[];
  points?: Para[];
  cards?: { front: string; back: string; cite?: Citation }[];
  check?: { question: string; options: string[]; answer: number; rationale: string; cite?: Citation };
  video?: VideoSpec;
  document?: DocumentSpec;
  visualaid?: VisualAidSpec;
  audio?: AudioSpec;
  graphic?: GraphicSpec;
  file?: FileSpec;
  scenarioId?: string;
}

export interface Module {
  id: string;
  title: string;
  summary: string;
  competency: string;
  /** core = taught to anyone below proficient; reinforcement = only below 50. */
  tier: "core" | "reinforcement";
  required?: boolean;
  minutes: number;
  blocks: Block[];
}

export type Pool = "screening" | "assessment" | "practice";

export interface Item {
  id: string;
  competency: string;
  pool: Pool;
  /** The module this question tests. Without it, the first module that teaches its competency. */
  moduleId?: string;
  difficulty: 1 | 2 | 3;
  /** "open": the rep writes the answer in their own words. Otherwise it's multiple choice. */
  format?: "open";
  question: string;
  /** Multiple choice only. Open questions have none, and answer -1. */
  options: string[];
  answer: number;
  rationale: string;
  cite?: Citation;
  /** Open questions only: how SwishX marks the written answer. */
  guide?: AnswerGuide;
}

/** SwishX drafts the suggested answer and the points from the sources; the trainer's guidance overrides both. */
export interface AnswerGuide {
  suggested: string;
  /** Each point counts once if the answer mentions any of its keywords. */
  mustCover: { text: string; keywords: string[] }[];
  /** What the trainer said a right answer must (or must not) do. */
  trainerNote?: string;
}

export interface RubricCriterion {
  id: string;
  label: string;
  competency: string;
  weight: number;
  keywords: string[];
  good: string;
}

export interface ProhibitedRule {
  id: string;
  label: string;
  keywords: string[];
  /** If any of these appear in the same turn, the hit is treated as a correct refusal. */
  negations?: string[];
  critical: boolean;
  explanation: string;
  approvedRef?: { moduleId: string; label: string };
}

export interface Objection {
  id: string;
  label: string;
  competency: string;
  line: string;
  pushback: string;
  handled: string;
  keywords: string[];
  /** What a good answer sounds like: tap-to-answer lines and assisted practice use it. */
  answer?: string;
  /** Held back for the final call, so reps can't meet it in screening or practice. */
  finalOnly?: boolean;
  /** A pharma moment the rep must handle, not an objection: missing it is a critical flag. */
  moment?: "ae" | "offlabel";
}

/** How a roleplay actor works: what they draw on, how they behave, and how the call is set up. */
export interface ActorConfig {
  /** What the doctor uses each document for. */
  materials: { sourceId: string; use: string; pages?: string }[];
  /** Pages the rep may show during the call; the doctor reacts to them. */
  showPages?: { sourceId: string; pages: number[] };
  callType: string;
  place: string;
  difficulty: "easy" | "standard" | "hard";
  /** Raise only this many of the regular objections, and in a random order. */
  variety: { pick?: number; shuffle: boolean };
  /** "And the side effects?" whenever the rep gives a benefit without the safety. */
  fairBalance: boolean;
  /** The doctor stops the call: on a critical never-say claim, or a monologue with no question. */
  endEarly: { critical: boolean; monologue: boolean };
  voice: { gender: "female" | "male"; accent: string; pace: "measured" | "brisk" | "relaxed" };
  language: string;
}

export interface Persona {
  name: string;
  specialty: string;
  setting: string;
  traits: string[];
  opening: string;
  closing: string;
}

/** Who the rep meets in a scenario. One character per scenario. */
export type Character = "doctor" | "nurse" | "manager" | "pharmacist" | "patient";

/**
 * What a training wants reps to be able to do, e.g. state the label's age limit exactly. It can involve
 * several kinds of people; it's scored on its own criteria, and it's drawn from the trainer's material.
 * Example situations under it show the trainer how it gets tested on a call.
 */
export interface Objective {
  id: string;
  title: string;
  description: string;
  people: Character[];
  /** The criteria it's scored on and how much each counts, in percent. Adds up to 100. */
  weights: { competency: string; pct: number }[];
  /** Where in the trainer's material it comes from. */
  cites: { sourceId: string; page: number; quote: string }[];
  /** What good looks like on a call: what a rep who meets it says or does. */
  lookFors?: string[];
}

export interface Scenario {
  id: string;
  courseId: string;
  title: string;
  /** What happens in this scenario, in a line or two. */
  description?: string;
  /** The objective this situation is an example of. */
  objectiveId?: string;
  character?: Character;
  /** The competencies this scenario measures and how much each counts, in percent. Adds up to 100. */
  weights?: { competency: string; pct: number }[];
  persona: Persona;
  context: string;
  objective: string;
  durationMin: number;
  objectionIds: string[];
  rubric: RubricCriterion[];
  prohibitedIds: string[];
  behaviourNote: string;
  use: ("screening" | "assessment" | "practice")[];
  /** How the actor works. Older scenarios get defaults from their content. */
  config?: ActorConfig;
  /** Built by a trainer in the roleplay builder. Carries its own objections and rules. */
  custom?: {
    objections: Objection[];
    prohibited: ProhibitedRule[];
    /** The documents it was built from; the selling model sets the rubric. */
    sourceIds: string[];
    sellingModelId?: string;
    /** Where each part came from, for the cite chips: field → source and page. */
    cites: Partial<Record<"persona" | "opening" | "objections" | "rubric" | "prohibited", Citation>>;
    createdAt: string;
  };
}

export type VersionState =
  | "draft" | "ready" | "in_review" | "changes" | "approved" | "published"
  | "expired" | "withdrawn" | "superseded";

export interface MlrComment { id: string; text: string; resolved: boolean; moduleId?: string }

export interface HistoryEntry { at: string; by: string; action: string; note?: string }

export interface CourseVersion {
  version: number;
  versionId: string;
  state: VersionState;
  docNumber?: string;
  approvedAt?: string;
  expiresAt?: string;
  submittedAt?: string;
  vaultId?: string;
  publishedAt?: string;
  packageAt?: string;
  transition?: Transition;
  comments: MlrComment[];
  acknowledged: string[];
  history: HistoryEntry[];
  /** Snapshot of the content this version was approved on (published versions only). */
  modules: Module[];
}

export interface CourseSettings {
  screening: boolean;
  /** Direct trainings: the scenarios the short screening call is built from. */
  screeningIds?: string[];
  screeningCall: boolean;
  screeningScenarioId?: string;
  screeningItems: number;
  assessmentItems: number;
  assessmentCall: boolean;
  assessmentScenarioId?: string;
  passOverall: number;
  passCritical: number;
  passRoleplay: number;
  criticalCompetencies: string[];
  /** The screening score is each rep's starting point; progress is shown from it. */
  baseline?: boolean;
  /** The final test gives no hints and no prompts. */
  finalNoHints?: boolean;
  /** Direct trainings: nothing for reps to see. The files are context only (they build the calls), so the
   *  training is the screening call, the scored calls and the certificate. No lessons, nothing to publish them for. */
  callsOnly?: boolean;
  /** Direct trainings: the files reps see are optional, to look through any time, rather than a step before the assessments. Set in Settings. */
  materialOptional?: boolean;
  /** Direct trainings: how many of an objective's situations a rep is scored on. One, drawn per rep (default), or all. */
  situationsPerObjective?: "one" | "all";
  verify: "auto" | "manager";
  recertMonths: number;
  attestation: string;
  completion: { path: boolean; assessment: boolean; verify: boolean; attestation: boolean; checks: number };
}

export interface Course {
  id: string;
  title: string;
  /** Free-text tags the trainer adds beside the name (Info & material); reps see them by the name. */
  tags?: string[];
  productId?: string;
  /** direct: built only from the trainer's own files; SwishX writes nothing and adds no questions. */
  origin?: "direct" | "swishx";
  /** Direct courses: documents only the AI reads, to build roleplays. Reps never see them. */
  roleplaySourceIds?: string[];
  /** The trainer's objective brief, written at creation. The first scenarios are drafted from it. */
  brief?: string;
  /** Trainings with the trainer's own material: what reps should be able to do, each with example situations. */
  objectives?: Objective[];
  /** long: modules of videos, documents and decks. short: the same content broken into swipeable cards. */
  format: "long" | "short";
  /** Short form only: the card template SwishX writes to. */
  template?: ShortTemplate;
  type: "personalised" | "linear";
  objective: string;
  audience: string;
  sourceIds: string[];
  competencyIds: string[];
  /** Working copy. Equals the latest version's modules unless a draft is open. */
  modules: Module[];
  items: Item[];
  scenarioIds: string[];
  settings: CourseSettings;
  versions: CourseVersion[];
  ownerId: string;
  updatedAt: string;
  defaultFor?: string;
  /** The product scope picked at creation: variants, indications (short names) and therapy areas. Empty means all. */
  scope?: { variants: string[]; indications: string[]; therapyAreas: string[] };
  /** For company courses without a product: the division whose reps see it in the Library. */
  divisionId?: string;
  /** Who the content is written for; sets depth and tone. */
  writtenFor?: "reps" | "new_hires" | "managers";
  /** Field teams (division ids) it's meant for. Empty means everyone. Drives Library visibility and the default when assigning. */
  teams?: string[];
  /** Library visibility: assigned only, matching audience (division of the product), or everyone. */
  visibility: LibraryVisibility;
  /** Courses that must be certified before screening unlocks. */
  prerequisites: string[];
  /** Reps may open any module without starting for credit. */
  allowExplore: boolean;
}

export type LibraryVisibility = "assigned" | "audience" | "everyone";

export type ShortTemplate = "essentials" | "glance" | "objection" | "label" | "myth";

export type PointKind = "module" | "check" | "practice" | "assessment" | "certified" | "streak";

/** Points a rep earned, for the monthly leaderboard. */
export interface PointEvent { id: string; userId: string; at: string; kind: PointKind; points: number; label: string }

/** A standalone Library item: an approved piece published on its own, or a playlist of approved blocks. */
export interface Material {
  id: string;
  kind: "playlist" | "graphic" | "reading" | "visualaid";
  title: string;
  description: string;
  productId?: string;
  visibility: LibraryVisibility;
  block?: Block;
  items?: { courseId: string; blockId: string }[];
  docNumber?: string;
  expiresAt?: string;
  createdAt: string;
  ownerId: string;
}

/** What a new version does to the people on the old one: keep their progress, restart those who haven't finished, restart everyone, or recertify. */
export type Transition = "minor" | "restart_open" | "restart" | "recertify";

export type ProgressState =
  | "not_started" | "screening" | "learning" | "assessment" | "remediation"
  | "awaiting_verify" | "needs_coaching" | "certified";

export interface RoleplayResult {
  transcript: Turn[];
  criteria: { id: string; label: string; met: boolean; at?: number; quote?: string }[];
  flags: { ruleId: string; label: string; critical: boolean; quote: string; at: number; explanation: string }[];
  score: number;
  typed: boolean;
  durationSec: number;
}

export interface Turn { speaker: "hcp" | "rep"; text: string; at: number }

export interface Attempt {
  at: string;
  quiz: number;
  roleplay?: number;
  overall: number;
  passed: boolean;
  competencyScores: Record<string, number>;
  failedCompetencies: string[];
  call?: RoleplayResult;
  reason?: string;
}

export interface PathPlan {
  kind: "screening" | "remediation" | "full";
  moduleIds: string[];
  reasons: Record<string, string>;
  testedOut: string[];
  builtAt: string;
}

export interface Progress {
  id: string;
  userId: string;
  courseId: string;
  version: number;
  state: ProgressState;
  assignedAt: string;
  /** Assigned now, but the rep can't start until this day. */
  startsAt?: string;
  dueAt?: string;
  assignType: "default" | "required" | "recommended" | "self";
  /** practice: experienced reps skip the modules and go straight to roleplay calls and the final test. */
  /** optional: the material is there to look through, but it isn't a step; reps can go straight to the calls. */
  mode?: "learn" | "practice" | "optional";
  campaignId?: string;
  startedAt?: string;
  screening?: { at: string; overall: number; scores: Record<string, number>; call?: RoleplayResult };
  /** A screening call stopped partway: the situations already taken, so Resume picks up the rest. */
  screeningPart?: { scenarioId: string; result: RoleplayResult & { competencyScores: Record<string, number> } }[];
  path?: PathPlan;
  completedBlocks: string[];
  minutesSpent: number;
  attempts: Attempt[];
  /** Direct trainings: where the rep stands on each scenario of the call. */
  scenarioRuns?: Record<string, ScenarioRun>;
  /** "1 drawn" per objective: the situation drawn for this rep, by objective id. A retry draws again. */
  draws?: Record<string, string>;
  verify?: {
    status: "pending" | "approved" | "needs_coaching";
    requestedAt: string;
    by?: string;
    at?: string;
    note?: string;
    focus?: string[];
    delegate?: boolean;
  };
  certifiedAt?: string;
  certExpiresAt?: string;
  attestedAt?: string;
  attestName?: string;
  coachingNotes: { at: string; by: string; text: string }[];
}

export interface ScenarioRun { at: string; score: number; passed: boolean; tries: number; call?: RoleplayResult; /** Score on each criterion the scenario measures. */ scores?: Record<string, number>; /** Assisted mode: hints the rep asked for on this try. */ hints?: number }

export interface Campaign {
  id: string;
  name: string;
  type: "launch" | "label_update" | "onboarding" | "annual";
  courseIds: string[];
  audience: AudienceRules;
  startAt: string;
  dueAt: string;
  target: number;
  ownerId: string;
  status: "active" | "scheduled" | "closed";
}

export interface AudienceRules {
  divisionIds: string[];
  regionIds: string[];
  districtIds: string[];
  roles: Role[];
  hiredWithinDays?: number;
  userIds: string[];
}

export interface PracticeSession {
  id: string;
  userId: string;
  at: string;
  kind: "roleplay" | "quiz";
  title: string;
  setup?: {
    specialty: string; traits: string[]; objectionIds: string[]; callType: string; assisted?: boolean; situation?: string;
    /** Who the call was with, the product, and how long it was set for. */
    role?: Character; productId?: string; minutes?: number; persona?: string;
    /** What the rep picked on the setup screen. Older calls don't have these. */
    mood?: "friendly" | "neutral" | "skeptical" | "hostile"; mode?: "ask" | "assist" | "roleplay"; place?: "office" | "phone";
    /** A roleplay the rep set up ("rehearsal", as saved), or a situation from one of their trainings (practised, not scored for the record). */
    source?: "rehearsal" | "training"; courseId?: string; scenarioId?: string;
  };
  result?: RoleplayResult;
  quizScore?: number;
  shared?: { at: string; seen: boolean };
  deletesAt: string;
}

export interface Notification {
  id: string;
  userId: string;
  at: string;
  title: string;
  body: string;
  href: string;
  read: boolean;
}
