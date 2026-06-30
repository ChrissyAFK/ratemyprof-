// Local, deterministic statistics computed from normalized reviews. These are
// fed into the AI prompt to ground the summary (reduce hallucination) and are
// also shown in the card alongside the AI text.

import type { Review, ReviewStats } from '@/lib/types';

function round(value: number, dp = 1): number {
  const f = 10 ** dp;
  return Math.round(value * f) / f;
}

function mean(values: number[]): number | null {
  return values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
}

/** Reviews sorted newest-first; entries without a date sink to the bottom. */
export function sortByDateDesc(reviews: Review[]): Review[] {
  return [...reviews].sort((a, b) => {
    const ta = a.date ? Date.parse(a.date) : -Infinity;
    const tb = b.date ? Date.parse(b.date) : -Infinity;
    return tb - ta;
  });
}

function topCounts<T extends string>(items: T[], limit: number): Array<{ key: T; count: number }> {
  const counts = new Map<T, number>();
  for (const item of items) counts.set(item, (counts.get(item) ?? 0) + 1);
  return [...counts.entries()]
    .map(([key, count]) => ({ key, count }))
    .sort((a, b) => b.count - a.count || a.key.localeCompare(b.key))
    .slice(0, limit);
}

function computeTrend(reviews: Review[]): ReviewStats['recentTrend'] {
  const usable = sortByDateDesc(reviews.filter((r) => r.date && r.quality !== null));
  if (usable.length < 6) return 'insufficient';

  const third = Math.floor(usable.length / 3);
  const newest = mean(usable.slice(0, third).map((r) => r.quality as number));
  const oldest = mean(usable.slice(-third).map((r) => r.quality as number));
  if (newest === null || oldest === null) return 'insufficient';

  const delta = newest - oldest;
  if (delta > 0.3) return 'improving';
  if (delta < -0.3) return 'declining';
  return 'steady';
}

/** Compute aggregate statistics over a set of normalized reviews. */
export function computeStats(reviews: Review[]): ReviewStats {
  const qualities = reviews.map((r) => r.quality).filter((v): v is number => v !== null);
  const difficulties = reviews.map((r) => r.difficulty).filter((v): v is number => v !== null);

  const wtaValues = reviews.map((r) => r.wouldTakeAgain).filter((v): v is boolean => v !== null);
  const wouldTakeAgainPercent = wtaValues.length
    ? round((wtaValues.filter(Boolean).length / wtaValues.length) * 100, 0)
    : null;

  const ratingDistribution: Record<1 | 2 | 3 | 4 | 5, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  for (const q of qualities) {
    const bucket = Math.min(5, Math.max(1, Math.round(q))) as 1 | 2 | 3 | 4 | 5;
    ratingDistribution[bucket] += 1;
  }

  const dates = reviews
    .map((r) => r.date)
    .filter((d): d is string => Boolean(d))
    .sort();

  const avgQuality = mean(qualities);
  const avgDifficulty = mean(difficulties);

  return {
    count: reviews.length,
    avgQuality: avgQuality === null ? null : round(avgQuality),
    avgDifficulty: avgDifficulty === null ? null : round(avgDifficulty),
    wouldTakeAgainPercent,
    topTags: topCounts(
      reviews.flatMap((r) => r.tags),
      8,
    ).map(({ key, count }) => ({ tag: key, count })),
    gradeDistribution: topCounts(
      reviews.map((r) => r.grade).filter((g): g is string => Boolean(g)),
      8,
    ).map(({ key, count }) => ({ grade: key, count })),
    ratingDistribution,
    onlineCount: reviews.filter((r) => r.online).length,
    newestDate: dates.at(-1) ?? null,
    oldestDate: dates.at(0) ?? null,
    recentTrend: computeTrend(reviews),
  };
}
