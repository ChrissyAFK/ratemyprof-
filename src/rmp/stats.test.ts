import { describe, it, expect } from 'vitest';
import { computeStats, sortByDateDesc } from './stats';
import { parseTeacher } from './parse';
import { sampleTeacherRaw } from '../../test/fixtures/rmp';

const reviews = parseTeacher(sampleTeacherRaw).reviews;

describe('computeStats', () => {
  const stats = computeStats(reviews);

  it('counts reviews', () => {
    expect(stats.count).toBe(3);
  });

  it('averages quality and difficulty', () => {
    // qualities [5, 4, 2] -> 3.7 ; difficulties [4, 3, 2] -> 3
    expect(stats.avgQuality).toBe(3.7);
    expect(stats.avgDifficulty).toBe(3);
  });

  it('computes would-take-again percent over non-null values', () => {
    // [true, true, false] -> 67%
    expect(stats.wouldTakeAgainPercent).toBe(67);
  });

  it('tallies the most common tags', () => {
    expect(stats.topTags).toContainEqual({ tag: 'Tough grader', count: 2 });
    expect(stats.topTags).toContainEqual({ tag: 'Lecture heavy', count: 2 });
  });

  it('builds a 1-5 rating histogram', () => {
    expect(stats.ratingDistribution).toEqual({ 1: 0, 2: 1, 3: 0, 4: 1, 5: 1 });
  });

  it('counts online reviews and date range', () => {
    expect(stats.onlineCount).toBe(1);
    expect(stats.newestDate).toBe('2024-09-15T12:00:00.000Z');
    expect(stats.oldestDate).toBe('2022-05-01T12:00:00.000Z');
  });

  it('reports insufficient data for trend with few reviews', () => {
    expect(stats.recentTrend).toBe('insufficient');
  });

  it('handles an empty review set', () => {
    const empty = computeStats([]);
    expect(empty.count).toBe(0);
    expect(empty.avgQuality).toBeNull();
    expect(empty.wouldTakeAgainPercent).toBeNull();
    expect(empty.recentTrend).toBe('insufficient');
  });
});

describe('sortByDateDesc', () => {
  it('orders newest first and sinks undated reviews', () => {
    const sorted = sortByDateDesc(reviews);
    expect(sorted[0].date).toBe('2024-09-15T12:00:00.000Z');
    expect(sorted.at(-1)?.date).toBe('2022-05-01T12:00:00.000Z');
  });
});
