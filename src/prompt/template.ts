// Prompt construction shared by every provider. The same system context and
// user prompt drive on-device and cloud models; only the structured-output
// mechanism differs per provider.

import type { ReviewStats, SummarizeOptions, SummaryInput } from '@/lib/types';
import { formatReviewsForPrompt } from './reduce';

const LENGTH_GUIDANCE: Record<SummarizeOptions['length'], string> = {
  short: 'Keep it tight: 1-2 sentence TL;DR and up to 3 bullets per list.',
  medium: 'Aim for a 2-3 sentence TL;DR and up to 4 bullets per list.',
  long: 'You may use a 3-4 sentence TL;DR and up to 6 bullets per list.',
};

const TONE_GUIDANCE: Record<SummarizeOptions['tone'], string> = {
  neutral: 'Use a neutral, informative tone.',
  casual: 'Use a friendly, casual tone, like a helpful older student.',
  formal: 'Use a formal, academic tone.',
};

export const SYSTEM_CONTEXT = [
  'You are RateMyProf+, summarizing real student reviews of a college professor for other students deciding whether to take their class.',
  'Base every statement ONLY on the provided reviews and statistics. Never invent facts, courses, or numbers.',
  'Favor patterns mentioned by multiple students over isolated complaints, and reflect genuine disagreement honestly.',
  'Be specific and student-focused. Do not address the professor; write about them in the third person.',
].join(' ');

export function formatStatsBlock(input: SummaryInput): string {
  const s: ReviewStats = input.stats;
  const lines = [
    `Reviews analyzed: ${s.count}`,
    s.avgQuality !== null ? `Average quality: ${s.avgQuality}/5` : null,
    s.avgDifficulty !== null ? `Average difficulty: ${s.avgDifficulty}/5` : null,
    s.wouldTakeAgainPercent !== null ? `Would take again: ${s.wouldTakeAgainPercent}%` : null,
    s.onlineCount ? `Online-class reviews: ${s.onlineCount}` : null,
    s.topTags.length
      ? `Top tags: ${s.topTags.map((t) => `${t.tag} (${t.count})`).join(', ')}`
      : null,
    s.gradeDistribution.length
      ? `Grades reported: ${s.gradeDistribution.map((g) => `${g.grade} (${g.count})`).join(', ')}`
      : null,
    s.recentTrend !== 'insufficient' ? `Recent trend: ${s.recentTrend}` : null,
    input.courseFilter ? `Filtered to course: ${input.courseFilter}` : null,
  ];
  return lines.filter(Boolean).join('\n');
}

function professorLine(input: SummaryInput): string {
  const { firstName, lastName, department } = input.professor;
  const name = `${firstName} ${lastName}`.trim() || 'This professor';
  return department ? `${name} (${department})` : name;
}

/** Full single-shot prompt that asks for the structured summary. */
export function buildUserPrompt(input: SummaryInput, options: SummarizeOptions): string {
  return [
    `Professor: ${professorLine(input)}`,
    '',
    'Statistics:',
    formatStatsBlock(input),
    '',
    `Student reviews (${input.reviews.length}):`,
    formatReviewsForPrompt(input.reviews),
    '',
    'Produce the summary as a JSON object with these keys: tldr, pros, cons, teachingStyle, difficulty, tips, bestFor, sentiment ("positive"|"mixed"|"negative"), highlightTags.',
    'highlightTags must be chosen from the listed top tags. Do not include any text outside the JSON.',
    LENGTH_GUIDANCE[options.length],
    TONE_GUIDANCE[options.tone],
  ].join('\n');
}

/** Map step: condense one chunk of reviews into neutral bullet notes. */
export function buildChunkPrompt(reviewsText: string): string {
  return [
    'Summarize the recurring points in these student reviews as short, neutral bullet notes.',
    'Cover: teaching style, strengths, weaknesses, difficulty/workload, and tips. Do not invent anything.',
    '',
    reviewsText,
  ].join('\n');
}

/** Reduce step: turn collected notes (+ stats) into the structured summary. */
export function buildReducePrompt(
  notes: string,
  input: SummaryInput,
  options: SummarizeOptions,
): string {
  return [
    `Professor: ${professorLine(input)}`,
    '',
    'Statistics:',
    formatStatsBlock(input),
    '',
    'Notes distilled from the reviews:',
    notes,
    '',
    'Using only the statistics and notes above, produce the JSON summary with keys: tldr, pros, cons, teachingStyle, difficulty, tips, bestFor, sentiment, highlightTags.',
    LENGTH_GUIDANCE[options.length],
    TONE_GUIDANCE[options.tone],
  ].join('\n');
}
