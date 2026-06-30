// Shared types used across the content script, background worker, offscreen
// document, popup, and options pages.

// ---------------------------------------------------------------------------
// RateMyProfessors data (normalized)
// ---------------------------------------------------------------------------

/** A single normalized professor review. */
export interface Review {
  /** RMP relay node id (base64), if available. */
  id: string | null;
  /** Numeric RMP rating id. */
  legacyId: number | null;
  comment: string;
  /** Course code the review is for, e.g. "CS101". */
  className: string | null;
  /** ISO-8601 date string, or null if unparseable. */
  date: string | null;
  /** Per-review quality = mean(clarity, helpfulness) when available. 1–5. */
  quality: number | null;
  clarity: number | null;
  helpfulness: number | null;
  /** 1 (easy) – 5 (hard). */
  difficulty: number | null;
  wouldTakeAgain: boolean | null;
  /** e.g. "A", "B+", "Not sure". */
  grade: string | null;
  /** Tags such as "Tough grader", "Lecture heavy". */
  tags: string[];
  online: boolean;
  attendanceMandatory: boolean | null;
  thumbsUp: number;
  thumbsDown: number;
}

/** Aggregate metadata for a professor (from RMP's own totals). */
export interface ProfessorMeta {
  legacyId: number;
  nodeId: string;
  firstName: string;
  lastName: string;
  department: string | null;
  school: string | null;
  avgRating: number | null;
  avgDifficulty: number | null;
  numRatings: number;
  wouldTakeAgainPercent: number | null;
}

/** Everything we ingest for one professor. */
export interface ProfessorData {
  meta: ProfessorMeta;
  reviews: Review[];
  /** Where the reviews came from — useful for diagnostics and the UI. */
  source: 'graphql' | 'dom';
}

/** Locally computed statistics that ground the AI summary. */
export interface ReviewStats {
  count: number;
  avgQuality: number | null;
  avgDifficulty: number | null;
  wouldTakeAgainPercent: number | null;
  topTags: Array<{ tag: string; count: number }>;
  gradeDistribution: Array<{ grade: string; count: number }>;
  /** Histogram of quality rounded to 1–5. */
  ratingDistribution: Record<1 | 2 | 3 | 4 | 5, number>;
  onlineCount: number;
  newestDate: string | null;
  oldestDate: string | null;
  /** Trend of quality in the newest third vs. oldest third of reviews. */
  recentTrend: 'improving' | 'declining' | 'steady' | 'insufficient';
}

// ---------------------------------------------------------------------------
// AI providers + summaries
// ---------------------------------------------------------------------------

export type ProviderId = 'auto' | 'chrome' | 'anthropic' | 'openai' | 'gemini';

/** Concrete (non-"auto") providers that actually produce summaries. */
export type ConcreteProviderId = Exclude<ProviderId, 'auto'>;

export type Availability =
  'available' | 'downloadable' | 'downloading' | 'unavailable' | 'needs-key';

export type SectionKey =
  | 'tldr'
  | 'pros'
  | 'cons'
  | 'teachingStyle'
  | 'difficulty'
  | 'tips'
  | 'bestFor'
  | 'sentiment'
  | 'tags';

/** Structured summary the model returns and the card renders. */
export interface SummaryResult {
  tldr: string;
  pros: string[];
  cons: string[];
  teachingStyle: string;
  difficulty: string;
  tips: string[];
  bestFor: string;
  sentiment: 'positive' | 'mixed' | 'negative';
  /** Tags the model judged most representative (subset of stats.topTags). */
  highlightTags: string[];
}

/** The payload handed to a provider to summarize. */
export interface SummaryInput {
  professor: { firstName: string; lastName: string; department: string | null };
  stats: ReviewStats;
  reviews: Review[];
  /** Optional course filter applied upstream (for display/context). */
  courseFilter?: string | null;
}

export interface SummarizeOptions {
  length: 'short' | 'medium' | 'long';
  tone: 'neutral' | 'casual' | 'formal';
  model?: string;
  signal?: AbortSignal;
}

// ---------------------------------------------------------------------------
// Settings (persisted in chrome.storage.local)
// ---------------------------------------------------------------------------

export interface Settings {
  provider: ProviderId;
  models: Record<'anthropic' | 'openai' | 'gemini', string>;
  apiKeys: Record<'anthropic' | 'openai' | 'gemini', string>;
  length: 'short' | 'medium' | 'long';
  tone: 'neutral' | 'casual' | 'formal';
  sections: Record<SectionKey, boolean>;
  maxReviews: number;
  recencyWeighting: boolean;
  autoRun: boolean;
  cacheTtlHours: number;
}
