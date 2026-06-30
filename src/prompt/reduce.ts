// Review selection + chunking helpers. Used to keep prompts inside a provider's
// context window (critical for the small on-device model) by prioritizing the
// most informative reviews and, when needed, splitting them for map-reduce.

import type { Review } from '@/lib/types';

export interface PrioritizeOptions {
  max: number;
  recencyWeighting: boolean;
}

function helpfulness(r: Review): number {
  return r.thumbsUp - r.thumbsDown;
}

function time(r: Review): number {
  return r.date ? Date.parse(r.date) : 0;
}

/**
 * Drop empty/duplicate comments, then order by recency or helpfulness and take
 * the top `max`. Deterministic so it can be unit-tested.
 */
export function prioritizeReviews(reviews: Review[], opts: PrioritizeOptions): Review[] {
  const seen = new Set<string>();
  const withComment = reviews.filter((r) => {
    const c = r.comment.trim();
    if (c.length < 2 || seen.has(c)) return false;
    seen.add(c);
    return true;
  });

  const byRecency = (a: Review, b: Review) => time(b) - time(a) || helpfulness(b) - helpfulness(a);
  const byHelpful = (a: Review, b: Review) => helpfulness(b) - helpfulness(a) || time(b) - time(a);

  return [...withComment]
    .sort(opts.recencyWeighting ? byRecency : byHelpful)
    .slice(0, Math.max(0, opts.max));
}

/** Compact, token-efficient text for one review. */
export function formatReview(r: Review, index: number): string {
  const bits: string[] = [];
  if (r.className) bits.push(r.className);
  if (r.quality !== null) bits.push(`quality ${r.quality}/5`);
  if (r.difficulty !== null) bits.push(`difficulty ${r.difficulty}/5`);
  if (r.grade) bits.push(`grade ${r.grade}`);
  if (r.wouldTakeAgain !== null) bits.push(r.wouldTakeAgain ? 'would retake' : 'would not retake');
  if (r.online) bits.push('online');
  const meta = bits.length ? ` [${bits.join(', ')}]` : '';
  return `${index + 1}.${meta} ${r.comment}`;
}

export function formatReviewsForPrompt(reviews: Review[]): string {
  return reviews.map(formatReview).join('\n');
}

/** Approximate character length one review contributes to a prompt. */
function reviewCost(r: Review): number {
  return r.comment.length + 48;
}

/** Split reviews into sequential chunks each under `charBudget` characters. */
export function chunkByCharBudget(reviews: Review[], charBudget: number): Review[][] {
  const chunks: Review[][] = [];
  let current: Review[] = [];
  let length = 0;
  for (const r of reviews) {
    const cost = reviewCost(r);
    if (length + cost > charBudget && current.length) {
      chunks.push(current);
      current = [];
      length = 0;
    }
    current.push(r);
    length += cost;
  }
  if (current.length) chunks.push(current);
  return chunks;
}
