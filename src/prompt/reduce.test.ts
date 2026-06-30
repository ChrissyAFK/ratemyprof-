import { describe, it, expect } from 'vitest';
import { chunkByCharBudget, formatReview, prioritizeReviews } from './reduce';
import type { Review } from '@/lib/types';

function mk(p: Partial<Review>): Review {
  return {
    id: null,
    legacyId: null,
    comment: 'comment',
    className: null,
    date: null,
    quality: null,
    clarity: null,
    helpfulness: null,
    difficulty: null,
    wouldTakeAgain: null,
    grade: null,
    tags: [],
    online: false,
    attendanceMandatory: null,
    thumbsUp: 0,
    thumbsDown: 0,
    ...p,
  };
}

describe('prioritizeReviews', () => {
  it('drops empty and duplicate comments', () => {
    const out = prioritizeReviews(
      [
        mk({ comment: 'alpha' }),
        mk({ comment: 'alpha' }),
        mk({ comment: '   ' }),
        mk({ comment: 'xray' }),
      ],
      { max: 10, recencyWeighting: false },
    );
    expect(out.map((r) => r.comment)).toEqual(['alpha', 'xray']);
  });

  it('orders by recency when recencyWeighting is on', () => {
    const old = mk({ comment: 'old', date: '2020-01-01T00:00:00Z', thumbsUp: 100 });
    const recent = mk({ comment: 'new', date: '2024-01-01T00:00:00Z', thumbsUp: 0 });
    expect(prioritizeReviews([old, recent], { max: 10, recencyWeighting: true })[0].comment).toBe(
      'new',
    );
  });

  it('orders by helpfulness when recencyWeighting is off', () => {
    const old = mk({ comment: 'old', date: '2020-01-01T00:00:00Z', thumbsUp: 100 });
    const recent = mk({ comment: 'new', date: '2024-01-01T00:00:00Z', thumbsUp: 0 });
    expect(prioritizeReviews([old, recent], { max: 10, recencyWeighting: false })[0].comment).toBe(
      'old',
    );
  });

  it('caps to max', () => {
    const reviews = Array.from({ length: 5 }, (_, i) => mk({ comment: `c${i}` }));
    expect(prioritizeReviews(reviews, { max: 2, recencyWeighting: false })).toHaveLength(2);
  });
});

describe('chunkByCharBudget', () => {
  it('groups reviews under the budget', () => {
    const reviews = Array.from({ length: 3 }, (_, i) => mk({ comment: 'x'.repeat(100) + i }));
    // each review costs ~149 chars; budget 320 fits two then overflows
    const chunks = chunkByCharBudget(reviews, 320);
    expect(chunks).toHaveLength(2);
    expect(chunks[0]).toHaveLength(2);
    expect(chunks[1]).toHaveLength(1);
  });
});

describe('formatReview', () => {
  it('renders compact metadata and the comment', () => {
    const line = formatReview(
      mk({
        comment: 'Great teacher',
        className: 'CS101',
        quality: 4,
        difficulty: 3,
        grade: 'A',
        wouldTakeAgain: true,
        online: true,
      }),
      0,
    );
    expect(line).toContain('CS101');
    expect(line).toContain('quality 4/5');
    expect(line).toContain('would retake');
    expect(line).toContain('online');
    expect(line).toContain('Great teacher');
  });
});
