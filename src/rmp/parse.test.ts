import { describe, it, expect } from 'vitest';
import { parseRmpDate, parseRating, parseTeacher } from './parse';
import { sampleTeacherRaw } from '../../test/fixtures/rmp';

describe('parseRmpDate', () => {
  it('parses the "+0000 UTC" format to ISO', () => {
    expect(parseRmpDate('2024-09-15 12:00:00 +0000 UTC')).toBe('2024-09-15T12:00:00.000Z');
  });

  it('falls back to a bare YYYY-MM-DD', () => {
    expect(parseRmpDate('2021-03-04')).toBe('2021-03-04T00:00:00.000Z');
  });

  it('returns null for junk', () => {
    expect(parseRmpDate('not a date')).toBeNull();
    expect(parseRmpDate(null)).toBeNull();
  });
});

describe('parseRating', () => {
  const r = parseRating(sampleTeacherRaw.ratings!.edges![0]!.node!);

  it('decodes HTML entities in the comment', () => {
    expect(r.comment).toBe('Brilliant lecturer & very clear. Tough exams though.');
  });

  it('computes per-review quality as mean(clarity, helpfulness)', () => {
    expect(r.quality).toBe(5);
    expect(r.clarity).toBe(5);
    expect(r.helpfulness).toBe(5);
  });

  it('splits rating tags', () => {
    expect(r.tags).toEqual(['Tough grader', 'Inspirational', 'Lecture heavy']);
  });

  it('normalizes wouldTakeAgain and attendance', () => {
    expect(r.wouldTakeAgain).toBe(true);
    expect(r.attendanceMandatory).toBe(true);
  });

  it('treats empty attendance and wouldTakeAgain=0 correctly', () => {
    const third = parseRating(sampleTeacherRaw.ratings!.edges![2]!.node!);
    expect(third.wouldTakeAgain).toBe(false);
    expect(third.attendanceMandatory).toBeNull();
  });
});

describe('parseTeacher', () => {
  const data = parseTeacher(sampleTeacherRaw);

  it('extracts professor metadata', () => {
    expect(data.meta.legacyId).toBe(123456);
    expect(data.meta.firstName).toBe('Ada');
    expect(data.meta.lastName).toBe('Lovelace');
    expect(data.meta.school).toBe('Analytical University');
    expect(data.meta.avgRating).toBe(4.3);
    expect(data.meta.numRatings).toBe(3);
  });

  it('parses all reviews and marks the source', () => {
    expect(data.reviews).toHaveLength(3);
    expect(data.source).toBe('graphql');
    expect(data.reviews[1].online).toBe(true);
  });
});
